import io
import re
import zipfile
from dataclasses import dataclass
from typing import Any
from xml.sax.saxutils import escape


def _col_letter(index: int) -> str:
    """Convert 1-based column index to Excel column letters (1 -> A, 27 -> AA)."""
    letters = []
    while index > 0:
        index, rem = divmod(index - 1, 26)
        letters.append(chr(65 + rem))
    return "".join(reversed(letters))


def _sanitize_sheet_name(name: str) -> str:
    cleaned = re.sub(r"[\\/*?:\[\]]", "-", name).strip()
    return (cleaned or "Template")[:31]


def _normalize_argb(hex_color: str | None, fallback: str = "FFFFFFFF") -> str:
    if not hex_color:
        return fallback
    raw = hex_color.strip().lstrip("#").upper()
    if len(raw) == 6 and re.fullmatch(r"[0-9A-F]{6}", raw):
        return f"FF{raw}"
    if len(raw) == 8 and re.fullmatch(r"[0-9A-F]{8}", raw):
        return raw
    return fallback


@dataclass
class _CellEntry:
    row: int
    col: int
    value: str
    style_idx: int


class _StyleRegistry:
    """Dynamically registers OOXML fonts, fills, and cellXfs for Excel generation."""

    def __init__(self, font_family: str = "Arial", font_size: int = 10) -> None:
        self.font_family = font_family
        self.font_size = font_size
        # Each font: (bold, argb_color, size)
        self.fonts: list[tuple[bool, str, int]] = [
            (False, "FF1E293B", font_size),
            (True, "FFFFFFFF", font_size),
            (True, "FF111827", font_size),
            (True, "FF991B1B", font_size),
        ]
        # Each fill: argb_color (or None for patternType="none")
        self.fills: list[str | None] = [None, "GRAY125"]
        # Each xf: (font_idx, fill_idx, align_h, wrap_text, border)
        self.xfs: list[tuple[int, int, str, bool, bool]] = [(0, 0, "left", True, False)]
        self._cache: dict[tuple[bool, str, str | None, str, bool, bool], int] = {}

    def get_style(
        self,
        *,
        bold: bool = False,
        text_color: str = "#1E293B",
        fill_color: str | None = None,
        align: str = "left",
        wrap_text: bool = True,
        border: bool = True,
    ) -> int:
        key = (bold, text_color, fill_color, align, wrap_text, border)
        if key in self._cache:
            return self._cache[key]

        text_argb = _normalize_argb(text_color, "FF1E293B")
        font_spec = (bold, text_argb, self.font_size)
        if font_spec not in self.fonts:
            self.fonts.append(font_spec)
        font_idx = self.fonts.index(font_spec)

        if fill_color:
            fill_argb = _normalize_argb(fill_color, "FFFFFFFF")
            if fill_argb not in self.fills:
                self.fills.append(fill_argb)
            fill_idx = self.fills.index(fill_argb)
        else:
            fill_idx = 0

        xf_spec = (font_idx, fill_idx, align, wrap_text, border)
        self.xfs.append(xf_spec)
        idx = len(self.xfs) - 1
        self._cache[key] = idx
        return idx

    def to_xml(self) -> str:
        fonts_xml = "".join(
            f'<font>{"<b/>" if bold else ""}<sz val="{size}"/>'
            f'<color rgb="{color}"/><name val="{escape(self.font_family)}"/></font>'
            for bold, color, size in self.fonts
        )
        fills_parts = []
        for fill in self.fills:
            if fill is None:
                fills_parts.append('<fill><patternFill patternType="none"/></fill>')
            elif fill == "GRAY125":
                fills_parts.append('<fill><patternFill patternType="gray125"/></fill>')
            else:
                fills_parts.append(
                    f'<fill><patternFill patternType="solid">'
                    f'<fgColor rgb="{fill}"/></patternFill></fill>'
                )
        fills_xml = "".join(fills_parts)
        borders_xml = (
            "<border><left/><right/><top/><bottom/><diagonal/></border>"
            "<border>"
            '<left style="thin"><color rgb="FF94A3B8"/></left>'
            '<right style="thin"><color rgb="FF94A3B8"/></right>'
            '<top style="thin"><color rgb="FF94A3B8"/></top>'
            '<bottom style="thin"><color rgb="FF94A3B8"/></bottom>'
            "<diagonal/>"
            "</border>"
        )
        xfs_xml = "".join(
            f'<xf numFmtId="0" fontId="{font_idx}" fillId="{fill_idx}" '
            f'borderId="{1 if border else 0}" xfId="0" '
            f'applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">'
            f'<alignment horizontal="{align}" vertical="center" '
            f'wrapText="{"1" if wrap else "0"}"/></xf>'
            for font_idx, fill_idx, align, wrap, border in self.xfs
        )
        return (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            f'<fonts count="{len(self.fonts)}">{fonts_xml}</fonts>'
            f'<fills count="{len(self.fills)}">{fills_xml}</fills>'
            f'<borders count="2">{borders_xml}</borders>'
            '<cellStyleXfs count="1">'
            '<xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>'
            "</cellStyleXfs>"
            f'<cellXfs count="{len(self.xfs)}">{xfs_xml}</cellXfs>'
            "</styleSheet>"
        )


class _SheetBuilder:
    """Collects rows, styled cells, merged ranges, and column widths for one sheet."""

    def __init__(self, name: str, styles: _StyleRegistry) -> None:
        self.name = _sanitize_sheet_name(name)
        self.styles = styles
        self.cells: dict[tuple[int, int], _CellEntry] = {}
        self.merges: list[tuple[int, int, int, int]] = []
        self.col_widths: dict[int, float] = {}
        self.cursor_row = 1

    def set_cell(self, row: int, col: int, value: Any, style_idx: int) -> None:
        text = "" if value is None else str(value)
        self.cells[(row, col)] = _CellEntry(row=row, col=col, value=text, style_idx=style_idx)

    def merge(self, start_row: int, start_col: int, end_row: int, end_col: int) -> None:
        if end_row > start_row or end_col > start_col:
            self.merges.append((start_row, start_col, end_row, end_col))

    def ensure_width(self, col: int, width: float) -> None:
        current = self.col_widths.get(col, 14.0)
        if width > current:
            self.col_widths[col] = width

    def add_banner(
        self,
        title: str,
        *,
        span_cols: int,
        bg_color: str,
        text_color: str,
    ) -> None:
        style = self.styles.get_style(
            bold=True,
            text_color=text_color,
            fill_color=bg_color,
            align="center",
        )
        for col in range(1, span_cols + 1):
            self.set_cell(self.cursor_row, col, title if col == 1 else "", style)
        self.merge(self.cursor_row, 1, self.cursor_row, span_cols)
        self.cursor_row += 1

    def render_section(self, section: dict[str, Any], *, is_root: bool) -> None:
        layout_mode = section.get("layout_mode", "vertical_kv")
        style_cfg = section.get("style_config") or {}

        if layout_mode == "vertical_kv":
            self._render_vertical_kv(section)
            return

        span_cols = max(self._estimate_section_width(section), 6)
        bg = str(style_cfg.get("header_bg_color") or ("#3B6E9C" if is_root else "#C00000"))
        fg = str(style_cfg.get("header_text_color") or "#FFFFFF")
        self.add_banner(str(section["title"]), span_cols=span_cols, bg_color=bg, text_color=fg)

        fields = section.get("fields", [])
        if fields:
            self._render_grid_fields(fields)

        for table in section.get("tables", []):
            self._render_table(table)

        for subsection in section.get("subsections", []):
            self.cursor_row += 1
            self.render_section(subsection, is_root=False)

    def _estimate_section_width(self, section: dict[str, Any]) -> int:
        width = 2
        for table in section.get("tables", []):
            col_count = len(table.get("columns", []))
            if table.get("table_layout") == "inline_pairs":
                width = max(width, col_count * 2)
            else:
                width = max(width, col_count + (1 if table.get("row_label") else 0))
        for sub in section.get("subsections", []):
            width = max(width, self._estimate_section_width(sub))
        return width

    def _render_vertical_kv(self, section: dict[str, Any]) -> None:
        self.ensure_width(1, 28)
        self.ensure_width(2, 54)
        label_style = self.styles.get_style(
            bold=False,
            text_color="#1E293B",
            fill_color="#F1F5F9",
            align="left",
        )
        for field in section.get("fields", []):
            excel_cfg = field.get("excel_config") or {}
            fill = str(excel_cfg.get("fill_color") or "#FFFFFF")
            val_style = self.styles.get_style(
                bold=True,
                text_color="#0F172A",
                fill_color=fill,
                align="center",
            )
            self.set_cell(self.cursor_row, 1, field.get("label", ""), label_style)
            self.set_cell(self.cursor_row, 2, field.get("default_value", ""), val_style)
            self.cursor_row += 1

    def _render_grid_fields(self, fields: list[dict[str, Any]]) -> None:
        label_style = self.styles.get_style(
            bold=True,
            text_color="#991B1B",
            fill_color="#FFFFFF",
            align="left",
        )
        col_cursor = 1
        for field in fields:
            excel_cfg = field.get("excel_config") or {}
            fill = str(excel_cfg.get("fill_color") or "#FFFFFF")
            val_style = self.styles.get_style(
                bold=True,
                text_color="#0F172A",
                fill_color=fill,
                align="center",
            )
            self.ensure_width(col_cursor, 28)
            self.ensure_width(col_cursor + 1, 26)
            self.set_cell(self.cursor_row, col_cursor, field.get("label", ""), label_style)
            self.set_cell(
                self.cursor_row,
                col_cursor + 1,
                field.get("default_value", ""),
                val_style,
            )
            col_cursor += 2
            if col_cursor > 6:
                self.cursor_row += 1
                col_cursor = 1
        if col_cursor != 1:
            self.cursor_row += 1

    def _render_table(self, table: dict[str, Any]) -> None:
        columns = table.get("columns", [])
        if not columns:
            return
        self.cursor_row += 1
        table_layout = table.get("table_layout", "columnar")
        min_rows = max(int(table.get("min_rows") or 1), 1)
        row_label = table.get("row_label")
        layout_cfg = table.get("layout_config") or {}
        default_fill = str(layout_cfg.get("fill_color") or "#C4D79B")

        inline_label_style = self.styles.get_style(
            bold=True,
            text_color="#991B1B",
            fill_color="#FFFFFF",
            align="left",
        )
        header_style = self.styles.get_style(
            bold=True,
            text_color="#0F172A",
            fill_color=str(layout_cfg.get("header_bg_color") or "#D9E1F2"),
            align="center",
        )

        if table_layout == "inline_pairs":
            for r_idx in range(min_rows):
                col_pos = 1
                for col_def in columns:
                    col_excel = col_def.get("excel_config") or {}
                    val_style = self.styles.get_style(
                        bold=True,
                        text_color="#0F172A",
                        fill_color=str(col_excel.get("fill_color") or default_fill),
                        align="center",
                    )
                    self.ensure_width(col_pos, 18)
                    self.ensure_width(col_pos + 1, float(col_excel.get("width") or 16))
                    self.set_cell(
                        self.cursor_row,
                        col_pos,
                        col_def.get("header_label", ""),
                        inline_label_style,
                    )
                    cell_val = col_def.get("default_value", "") if r_idx == 0 else ""
                    self.set_cell(self.cursor_row, col_pos + 1, cell_val, val_style)
                    col_pos += 2
                self.cursor_row += 1
            return

        # Columnar table (e.g., Sales Area: Sales Org., DC, Division)
        start_col = 2 if row_label else 1
        if row_label:
            self.ensure_width(1, 30)
            self.set_cell(self.cursor_row, 1, "", header_style)
        for idx, col_def in enumerate(columns):
            col_excel = col_def.get("excel_config") or {}
            self.ensure_width(start_col + idx, float(col_excel.get("width") or 16))
            self.set_cell(
                self.cursor_row,
                start_col + idx,
                col_def.get("header_label", ""),
                header_style,
            )
        self.cursor_row += 1

        for r_idx in range(min_rows):
            if row_label:
                self.set_cell(self.cursor_row, 1, row_label, inline_label_style)
            for idx, col_def in enumerate(columns):
                col_excel = col_def.get("excel_config") or {}
                val_style = self.styles.get_style(
                    bold=True,
                    text_color="#0F172A",
                    fill_color=str(col_excel.get("fill_color") or default_fill),
                    align="center",
                )
                cell_val = col_def.get("default_value", "") if r_idx == 0 else ""
                self.set_cell(self.cursor_row, start_col + idx, cell_val, val_style)
            self.cursor_row += 1

    def to_xml(self) -> str:
        cols_xml = ""
        if self.col_widths:
            col_tags = "".join(
                f'<col min="{col}" max="{col}" width="{width:.1f}" customWidth="1"/>'
                for col, width in sorted(self.col_widths.items())
            )
            cols_xml = f"<cols>{col_tags}</cols>"

        rows_map: dict[int, list[_CellEntry]] = {}
        for entry in self.cells.values():
            rows_map.setdefault(entry.row, []).append(entry)

        rows_xml_parts: list[str] = []
        for row_num in sorted(rows_map):
            entries = sorted(rows_map[row_num], key=lambda e: e.col)
            cells_xml = "".join(
                f'<c r="{_col_letter(e.col)}{e.row}" s="{e.style_idx}" t="inlineStr">'
                f'<is><t xml:space="preserve">{escape(e.value)}</t></is></c>'
                for e in entries
            )
            rows_xml_parts.append(f'<row r="{row_num}">{cells_xml}</row>')

        merges_xml = ""
        if self.merges:
            merge_tags = "".join(
                f'<mergeCell ref="{_col_letter(sc)}{sr}:{_col_letter(ec)}{er}"/>'
                for sr, sc, er, ec in self.merges
            )
            merges_xml = f'<mergeCells count="{len(self.merges)}">{merge_tags}</mergeCells>'

        return (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            f"{cols_xml}"
            f'<sheetData>{"".join(rows_xml_parts)}</sheetData>'
            f"{merges_xml}"
            "</worksheet>"
        )


def build_template_xlsx(template_data: dict[str, Any]) -> tuple[str, bytes]:
    """Generate a styled .xlsx workbook dynamically from a serialized ExcelTemplate."""
    wb_cfg = template_data.get("workbook_config") or {}
    styles = _StyleRegistry(
        font_family=str(wb_cfg.get("font_family") or "Arial"),
        font_size=int(wb_cfg.get("font_size") or 10),
    )
    default_sheet = str(wb_cfg.get("default_sheet") or template_data.get("code") or "Template")

    sheets_by_name: dict[str, _SheetBuilder] = {}
    for section in template_data.get("sections", []):
        sheet_key = str(section.get("sheet_name") or default_sheet)
        if sheet_key not in sheets_by_name:
            sheets_by_name[sheet_key] = _SheetBuilder(sheet_key, styles)
        builder = sheets_by_name[sheet_key]
        if builder.cursor_row > 1:
            builder.cursor_row += 1
        builder.render_section(section, is_root=True)

    if not sheets_by_name:
        sheets_by_name[default_sheet] = _SheetBuilder(default_sheet, styles)

    sheets = list(sheets_by_name.values())

    content_overrides = "".join(
        f'<Override PartName="/xl/worksheets/sheet{idx}.xml" '
        'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
        for idx in range(1, len(sheets) + 1)
    )
    content_types_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" '
        'ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        '<Override PartName="/xl/workbook.xml" '
        'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
        '<Override PartName="/xl/styles.xml" '
        'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
        f"{content_overrides}"
        "</Types>"
    )

    root_rels_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" '
        'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" '
        'Target="xl/workbook.xml"/>'
        "</Relationships>"
    )

    sheet_entries = "".join(
        f'<sheet name="{escape(sheet.name)}" sheetId="{idx}" r:id="rId{idx}"/>'
        for idx, sheet in enumerate(sheets, start=1)
    )
    workbook_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
        f"<sheets>{sheet_entries}</sheets>"
        "</workbook>"
    )

    sheet_rels = "".join(
        f'<Relationship Id="rId{idx}" '
        'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" '
        f'Target="worksheets/sheet{idx}.xml"/>'
        for idx in range(1, len(sheets) + 1)
    )
    styles_rel_id = len(sheets) + 1
    wb_rels_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        f"{sheet_rels}"
        f'<Relationship Id="rId{styles_rel_id}" '
        'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" '
        'Target="styles.xml"/>'
        "</Relationships>"
    )

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", content_types_xml)
        zf.writestr("_rels/.rels", root_rels_xml)
        zf.writestr("xl/workbook.xml", workbook_xml)
        zf.writestr("xl/_rels/workbook.xml.rels", wb_rels_xml)
        zf.writestr("xl/styles.xml", styles.to_xml())
        for idx, sheet in enumerate(sheets, start=1):
            zf.writestr(f"xl/worksheets/sheet{idx}.xml", sheet.to_xml())

    code = re.sub(r"[^A-Za-z0-9_-]+", "_", str(template_data.get("code") or "template"))
    filename = f"{code}_template.xlsx"
    return filename, buf.getvalue()
