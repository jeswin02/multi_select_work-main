import { useEffect, useState, type FormEvent } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControl from '@mui/material/FormControl';
import FormControlLabel from '@mui/material/FormControlLabel';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import type {
  ExcelTemplate,
  ExcelTemplateInput,
  FieldDataType,
  FieldMetadataListItem,
  SectionField,
  SectionFieldInput,
  SectionMaster,
  SectionMasterInput,
  SectionTable,
  SectionTableColumn,
  SectionTableColumnInput,
  SectionTableInput,
} from '../../types/ruleflow';

function slugifyCode(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

const FILL_COLOR_PRESETS = [
  { label: 'White', value: '#FFFFFF' },
  { label: 'Teal (FM Highlight)', value: '#9BC2CE' },
  { label: 'Yellow (FM Note)', value: '#FFF2B2' },
  { label: 'Sage Green (MDM)', value: '#C4D79B' },
  { label: 'Soft Blue', value: '#D9E1F2' },
];

const BANNER_COLOR_PRESETS = [
  { label: 'Blue (Main Section)', value: '#3B6E9C' },
  { label: 'Red (MDM Subsection)', value: '#C00000' },
  { label: 'Navy (Platform)', value: '#182943' },
  { label: 'Slate', value: '#475569' },
];

/* -------------------------------- Template Dialog -------------------------------- */

interface TemplateDialogProps {
  open: boolean;
  editing: ExcelTemplate | null;
  isSaving: boolean;
  onClose: () => void;
  onSubmit: (payload: ExcelTemplateInput) => void;
}

export function TemplateDialog({
  open,
  editing,
  isSaving,
  onClose,
  onSubmit,
}: TemplateDialogProps) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [formType, setFormType] = useState('Customer Master Data');
  const [defaultSheet, setDefaultSheet] = useState('Sheet1');

  useEffect(() => {
    if (!open) return;
    setCode(editing?.code ?? '');
    setName(editing?.name ?? '');
    setDescription(editing?.description ?? '');
    setFormType(editing?.form_type ?? 'Customer Master Data');
    setDefaultSheet(String(editing?.workbook_config?.default_sheet ?? 'Sheet1'));
  }, [open, editing]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit({
      id: editing?.id ?? null,
      code: code.trim().toUpperCase(),
      name: name.trim(),
      description: description.trim(),
      form_type: formType.trim() || 'Customer Master Data',
      workbook_config: {
        ...(editing?.workbook_config ?? {}),
        default_sheet: defaultSheet.trim() || 'Sheet1',
        font_family: String(editing?.workbook_config?.font_family ?? 'Arial'),
        font_size: Number(editing?.workbook_config?.font_size ?? 10),
      },
    });
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <Box component="form" onSubmit={handleSubmit}>
        <DialogTitle sx={{ fontWeight: 700 }}>
          {editing ? `Edit ${editing.code} template` : 'Create Excel template'}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                label="Template code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                required
                disabled={Boolean(editing)}
                placeholder="e.g. FM, MDM, ZU11"
                fullWidth
                size="small"
              />
              <TextField
                label="Default worksheet name"
                value={defaultSheet}
                onChange={(e) => setDefaultSheet(e.target.value)}
                placeholder="e.g. FM Form"
                fullWidth
                size="small"
              />
            </Stack>
            <TextField
              label="Template name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder="e.g. PCH DC560 AB RX Master National FM Form"
              fullWidth
              size="small"
            />
            <TextField
              label="Form type"
              value={formType}
              onChange={(e) => setFormType(e.target.value)}
              fullWidth
              size="small"
            />
            <TextField
              label="Description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              multiline
              minRows={2}
              fullWidth
              size="small"
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} color="inherit">
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={isSaving}>
            {isSaving ? 'Saving...' : 'Save template'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

/* -------------------------------- Section Dialog -------------------------------- */

interface SectionDialogProps {
  open: boolean;
  editing: SectionMaster | null;
  defaultParentId: string | null;
  defaultSheetName: string;
  defaultSortOrder: number;
  allSections: Array<{ id: string; title: string }>;
  isSaving: boolean;
  onClose: () => void;
  onSubmit: (payload: SectionMasterInput) => void;
}

export function SectionDialog({
  open,
  editing,
  defaultParentId,
  defaultSheetName,
  defaultSortOrder,
  allSections,
  isSaving,
  onClose,
  onSubmit,
}: SectionDialogProps) {
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [codeEditedManually, setCodeEditedManually] = useState(false);
  const [parentSectionId, setParentSectionId] = useState<string>('');
  const [sheetName, setSheetName] = useState('');
  const [sectionType, setSectionType] = useState('form');
  const [layoutMode, setLayoutMode] = useState('vertical_kv');
  const [sortOrder, setSortOrder] = useState(1);
  const [headerBgColor, setHeaderBgColor] = useState('#3B6E9C');
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (!open) return;
    setTitle(editing?.title ?? '');
    setCode(editing?.code ?? '');
    setCodeEditedManually(Boolean(editing));
    setParentSectionId(editing?.parent_section_id ?? defaultParentId ?? '');
    setSheetName(editing?.sheet_name ?? defaultSheetName);
    setSectionType(editing?.section_type ?? (defaultParentId ? 'composite' : 'form'));
    setLayoutMode(editing?.layout_mode ?? (defaultParentId ? 'grid' : 'vertical_kv'));
    setSortOrder(editing?.sort_order ?? defaultSortOrder);
    setHeaderBgColor(
      String(
        editing?.style_config?.header_bg_color ?? (defaultParentId ? '#C00000' : '#3B6E9C'),
      ),
    );
    setDescription(editing?.description ?? '');
  }, [open, editing, defaultParentId, defaultSheetName, defaultSortOrder]);

  const handleTitleChange = (value: string) => {
    setTitle(value);
    if (!codeEditedManually) {
      setCode(slugifyCode(value));
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit({
      id: editing?.id ?? null,
      parent_section_id: parentSectionId || null,
      code: code.trim(),
      title: title.trim(),
      description: description.trim(),
      sheet_name: sheetName.trim() || null,
      section_type: sectionType,
      layout_mode: layoutMode,
      sort_order: Number(sortOrder) || 1,
      is_repeatable: editing?.is_repeatable ?? false,
      style_config: {
        ...(editing?.style_config ?? {}),
        header_bg_color: headerBgColor,
        header_text_color: '#FFFFFF',
      },
    });
  };

  const availableParents = allSections.filter((s) => s.id !== editing?.id);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <Box component="form" onSubmit={handleSubmit}>
        <DialogTitle sx={{ fontWeight: 700 }}>
          {editing
            ? 'Edit section'
            : defaultParentId
              ? 'Add subsection'
              : 'Add section'}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField
              label="Section title"
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
              required
              placeholder="e.g. Main Section, MDM SECTION ONLY"
              fullWidth
              size="small"
            />
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                label="Section code"
                value={code}
                onChange={(e) => {
                  setCodeEditedManually(true);
                  setCode(e.target.value);
                }}
                required
                placeholder="e.g. main_section"
                fullWidth
                size="small"
              />
              <TextField
                label="Worksheet tab name"
                value={sheetName}
                onChange={(e) => setSheetName(e.target.value)}
                placeholder="e.g. FORM - FORMULAIRE New"
                fullWidth
                size="small"
              />
            </Stack>

            <FormControl size="small" fullWidth>
              <InputLabel>Parent section (optional)</InputLabel>
              <Select
                label="Parent section (optional)"
                value={parentSectionId}
                onChange={(e) => setParentSectionId(e.target.value)}
              >
                <MenuItem value="">None (Top-level section)</MenuItem>
                {availableParents.map((sec) => (
                  <MenuItem key={sec.id} value={sec.id}>
                    {sec.title}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <FormControl size="small" fullWidth>
                <InputLabel>Section type</InputLabel>
                <Select
                  label="Section type"
                  value={sectionType}
                  onChange={(e) => setSectionType(e.target.value)}
                >
                  <MenuItem value="form">Form (fields)</MenuItem>
                  <MenuItem value="composite">Composite (subsections + tables)</MenuItem>
                  <MenuItem value="table">Table</MenuItem>
                </Select>
              </FormControl>
              <FormControl size="small" fullWidth>
                <InputLabel>Excel layout mode</InputLabel>
                <Select
                  label="Excel layout mode"
                  value={layoutMode}
                  onChange={(e) => setLayoutMode(e.target.value)}
                >
                  <MenuItem value="vertical_kv">Vertical key-value (FM style)</MenuItem>
                  <MenuItem value="grid">Grid / Banner (MDM style)</MenuItem>
                  <MenuItem value="tabular">Tabular</MenuItem>
                </Select>
              </FormControl>
            </Stack>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <FormControl size="small" fullWidth>
                <InputLabel>Banner color</InputLabel>
                <Select
                  label="Banner color"
                  value={headerBgColor}
                  onChange={(e) => setHeaderBgColor(e.target.value)}
                >
                  {BANNER_COLOR_PRESETS.map((c) => (
                    <MenuItem key={c.value} value={c.value}>
                      <Stack direction="row" spacing={1} alignItems="center">
                        <Box
                          sx={{
                            width: 14,
                            height: 14,
                            borderRadius: '3px',
                            bgcolor: c.value,
                            border: '1px solid #cbd5e1',
                          }}
                        />
                        <span>{c.label}</span>
                      </Stack>
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <TextField
                label="Sort order"
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value))}
                fullWidth
                size="small"
              />
            </Stack>

            <TextField
              label="Description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              multiline
              minRows={2}
              fullWidth
              size="small"
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} color="inherit">
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={isSaving}>
            {isSaving ? 'Saving...' : 'Save section'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

/* ----------------------------- Section Field Dialog ----------------------------- */

interface SectionFieldDialogProps {
  open: boolean;
  editing: SectionField | null;
  availableFields: FieldMetadataListItem[];
  defaultSortOrder: number;
  isSaving: boolean;
  onClose: () => void;
  onSubmit: (payload: SectionFieldInput) => void;
}

export function SectionFieldDialog({
  open,
  editing,
  availableFields,
  defaultSortOrder,
  isSaving,
  onClose,
  onSubmit,
}: SectionFieldDialogProps) {
  const [createNewField, setCreateNewField] = useState(false);
  const [fieldId, setFieldId] = useState('');
  const [labelOverride, setLabelOverride] = useState('');
  const [defaultValue, setDefaultValue] = useState('');
  const [dataType, setDataType] = useState<FieldDataType>('string');
  const [isRequired, setIsRequired] = useState(false);
  const [sortOrder, setSortOrder] = useState(1);
  const [fillColor, setFillColor] = useState('#9BC2CE');

  useEffect(() => {
    if (!open) return;
    setCreateNewField(false);
    setFieldId(editing?.field_id ?? availableFields[0]?.field_id ?? '');
    setLabelOverride(editing?.label_override ?? editing?.label ?? '');
    const def = editing?.default_value_override ?? editing?.default_value;
    setDefaultValue(def === null || def === undefined ? '' : String(def));
    setDataType((editing?.data_type as FieldDataType) ?? 'string');
    setIsRequired(editing?.is_required_override ?? editing?.is_required ?? false);
    setSortOrder(editing?.sort_order ?? defaultSortOrder);
    setFillColor(String(editing?.excel_config?.fill_color ?? '#9BC2CE'));
  }, [open, editing, availableFields, defaultSortOrder]);

  const handleSelectExisting = (selectedId: string) => {
    setFieldId(selectedId);
    const meta = availableFields.find((f) => f.field_id === selectedId);
    if (meta && !editing) {
      setLabelOverride(meta.label);
      setDefaultValue(
        meta.default_value === null || meta.default_value === undefined
          ? ''
          : String(meta.default_value),
      );
      setIsRequired(meta.is_required);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit({
      id: editing?.id ?? null,
      field_id: fieldId.trim().toLowerCase(),
      label_override: labelOverride.trim() || null,
      default_value_override: defaultValue,
      is_required_override: isRequired,
      sort_order: Number(sortOrder) || 1,
      excel_config: {
        ...(editing?.excel_config ?? {}),
        fill_color: fillColor,
      },
      create_field_if_missing: createNewField,
      data_type: dataType,
    });
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <Box component="form" onSubmit={handleSubmit}>
        <DialogTitle sx={{ fontWeight: 700 }}>
          {editing ? `Edit field "${editing.label}"` : 'Add field to section'}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {!editing && (
              <FormControlLabel
                control={
                  <Switch
                    checked={createNewField}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setCreateNewField(next);
                      if (next) {
                        setFieldId('');
                        setLabelOverride('');
                        setDefaultValue('');
                      } else {
                        handleSelectExisting(availableFields[0]?.field_id ?? '');
                      }
                    }}
                  />
                }
                label="Create a brand-new dynamic field (also registers it in Field Management)"
              />
            )}

            {createNewField ? (
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField
                  label="New Field ID"
                  value={fieldId}
                  onChange={(e) => setFieldId(slugifyCode(e.target.value))}
                  required
                  placeholder="e.g. grp_tier"
                  helperText="Lowercase letters, numbers, underscores"
                  fullWidth
                  size="small"
                />
                <FormControl size="small" fullWidth>
                  <InputLabel>Data type</InputLabel>
                  <Select
                    label="Data type"
                    value={dataType}
                    onChange={(e) => setDataType(e.target.value as FieldDataType)}
                  >
                    <MenuItem value="string">String</MenuItem>
                    <MenuItem value="number">Number</MenuItem>
                    <MenuItem value="integer">Integer</MenuItem>
                    <MenuItem value="boolean">Boolean</MenuItem>
                    <MenuItem value="date">Date</MenuItem>
                  </Select>
                </FormControl>
              </Stack>
            ) : (
              <FormControl size="small" fullWidth>
                <InputLabel>Field</InputLabel>
                <Select
                  label="Field"
                  value={fieldId}
                  disabled={Boolean(editing)}
                  onChange={(e) => handleSelectExisting(e.target.value)}
                >
                  {availableFields.map((f) => (
                    <MenuItem key={f.field_id} value={f.field_id}>
                      {f.label} ({f.field_id})
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            )}

            <TextField
              label="Display label in Excel / UI"
              value={labelOverride}
              onChange={(e) => setLabelOverride(e.target.value)}
              required
              placeholder="e.g. GRP:"
              fullWidth
              size="small"
            />
            <TextField
              label="Default value"
              value={defaultValue}
              onChange={(e) => setDefaultValue(e.target.value)}
              placeholder="e.g. A"
              fullWidth
              size="small"
            />

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <FormControl size="small" fullWidth>
                <InputLabel>Cell highlight color</InputLabel>
                <Select
                  label="Cell highlight color"
                  value={fillColor}
                  onChange={(e) => setFillColor(e.target.value)}
                >
                  {FILL_COLOR_PRESETS.map((c) => (
                    <MenuItem key={c.value} value={c.value}>
                      <Stack direction="row" spacing={1} alignItems="center">
                        <Box
                          sx={{
                            width: 14,
                            height: 14,
                            borderRadius: '3px',
                            bgcolor: c.value,
                            border: '1px solid #cbd5e1',
                          }}
                        />
                        <span>{c.label}</span>
                      </Stack>
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <TextField
                label="Sort order"
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value))}
                fullWidth
                size="small"
              />
            </Stack>

            <FormControlLabel
              control={
                <Checkbox
                  checked={isRequired}
                  onChange={(e) => setIsRequired(e.target.checked)}
                />
              }
              label="Required field in this section"
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} color="inherit">
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={isSaving || !fieldId.trim()}>
            {isSaving ? 'Saving...' : 'Save field'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

/* ----------------------------- Section Table Dialog ----------------------------- */

interface SectionTableDialogProps {
  open: boolean;
  editing: SectionTable | null;
  defaultSortOrder: number;
  isSaving: boolean;
  onClose: () => void;
  onSubmit: (payload: SectionTableInput) => void;
}

export function SectionTableDialog({
  open,
  editing,
  defaultSortOrder,
  isSaving,
  onClose,
  onSubmit,
}: SectionTableDialogProps) {
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [codeEdited, setCodeEdited] = useState(false);
  const [rowLabel, setRowLabel] = useState('');
  const [tableLayout, setTableLayout] = useState('columnar');
  const [minRows, setMinRows] = useState(1);
  const [allowAddRows, setAllowAddRows] = useState(true);
  const [sortOrder, setSortOrder] = useState(1);

  useEffect(() => {
    if (!open) return;
    setTitle(editing?.title ?? '');
    setCode(editing?.code ?? '');
    setCodeEdited(Boolean(editing));
    setRowLabel(editing?.row_label ?? '');
    setTableLayout(editing?.table_layout ?? 'columnar');
    setMinRows(editing?.min_rows ?? 3);
    setAllowAddRows(editing?.allow_add_rows ?? true);
    setSortOrder(editing?.sort_order ?? defaultSortOrder);
  }, [open, editing, defaultSortOrder]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit({
      id: editing?.id ?? null,
      code: code.trim(),
      title: title.trim(),
      row_label: rowLabel.trim() || null,
      table_layout: tableLayout,
      min_rows: Math.max(Number(minRows) || 1, 1),
      max_rows: editing?.max_rows ?? null,
      allow_add_rows: allowAddRows,
      sort_order: Number(sortOrder) || 1,
      layout_config: editing?.layout_config ?? { header_bg_color: '#8FAADC', fill_color: '#C4D79B' },
    });
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <Box component="form" onSubmit={handleSubmit}>
        <DialogTitle sx={{ fontWeight: 700 }}>
          {editing ? `Edit table "${editing.title}"` : 'Add dynamic table to section'}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField
              label="Table title"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (!codeEdited) setCode(slugifyCode(e.target.value));
              }}
              required
              placeholder="e.g. Sales Area"
              fullWidth
              size="small"
            />
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                label="Table code"
                value={code}
                onChange={(e) => {
                  setCodeEdited(true);
                  setCode(e.target.value);
                }}
                required
                placeholder="e.g. sales_area"
                fullWidth
                size="small"
              />
              <TextField
                label="Row label prefix (optional)"
                value={rowLabel}
                onChange={(e) => setRowLabel(e.target.value)}
                placeholder="e.g. SALES AREA / NIVEAU VENTES :"
                fullWidth
                size="small"
              />
            </Stack>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <FormControl size="small" fullWidth>
                <InputLabel>Table layout</InputLabel>
                <Select
                  label="Table layout"
                  value={tableLayout}
                  onChange={(e) => setTableLayout(e.target.value)}
                >
                  <MenuItem value="columnar">Columnar (headers on top)</MenuItem>
                  <MenuItem value="inline_pairs">Inline pairs (Label: Value per cell)</MenuItem>
                </Select>
              </FormControl>
              <TextField
                label="Default row count"
                type="number"
                value={minRows}
                onChange={(e) => setMinRows(Number(e.target.value))}
                slotProps={{ htmlInput: { min: 1 } }}
                fullWidth
                size="small"
              />
              <TextField
                label="Sort order"
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value))}
                fullWidth
                size="small"
              />
            </Stack>
            <FormControlLabel
              control={
                <Checkbox
                  checked={allowAddRows}
                  onChange={(e) => setAllowAddRows(e.target.checked)}
                />
              }
              label="Allow adding/removing rows dynamically in UI"
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} color="inherit">
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={isSaving}>
            {isSaving ? 'Saving...' : 'Save table'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

/* ----------------------------- Table Column Dialog ----------------------------- */

interface TableColumnDialogProps {
  open: boolean;
  editing: SectionTableColumn | null;
  availableFields: FieldMetadataListItem[];
  defaultSortOrder: number;
  isSaving: boolean;
  onClose: () => void;
  onSubmit: (payload: SectionTableColumnInput) => void;
}

export function TableColumnDialog({
  open,
  editing,
  availableFields,
  defaultSortOrder,
  isSaving,
  onClose,
  onSubmit,
}: TableColumnDialogProps) {
  const [headerLabel, setHeaderLabel] = useState('');
  const [columnKey, setColumnKey] = useState('');
  const [keyEdited, setKeyEdited] = useState(false);
  const [linkedFieldId, setLinkedFieldId] = useState('');
  const [dataType, setDataType] = useState('string');
  const [defaultValue, setDefaultValue] = useState('');
  const [isRequired, setIsRequired] = useState(false);
  const [sortOrder, setSortOrder] = useState(1);
  const [fillColor, setFillColor] = useState('#C4D79B');

  useEffect(() => {
    if (!open) return;
    setHeaderLabel(editing?.header_label ?? '');
    setColumnKey(editing?.column_key ?? '');
    setKeyEdited(Boolean(editing));
    setLinkedFieldId(editing?.field_id ?? '');
    setDataType(editing?.data_type ?? 'string');
    setDefaultValue(
      editing?.default_value === null || editing?.default_value === undefined
        ? ''
        : String(editing.default_value),
    );
    setIsRequired(editing?.is_required ?? false);
    setSortOrder(editing?.sort_order ?? defaultSortOrder);
    setFillColor(String(editing?.excel_config?.fill_color ?? '#C4D79B'));
  }, [open, editing, defaultSortOrder]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit({
      id: editing?.id ?? null,
      field_id: linkedFieldId || null,
      column_key: columnKey.trim(),
      header_label: headerLabel.trim(),
      data_type: dataType,
      default_value: defaultValue,
      allowed_values: editing?.allowed_values ?? [],
      is_required: isRequired,
      is_readonly: editing?.is_readonly ?? false,
      sort_order: Number(sortOrder) || 1,
      excel_config: {
        ...(editing?.excel_config ?? { width: 16 }),
        fill_color: fillColor,
      },
    });
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <Box component="form" onSubmit={handleSubmit}>
        <DialogTitle sx={{ fontWeight: 700 }}>
          {editing ? `Edit column "${editing.header_label}"` : 'Add dynamic column'}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                label="Header label"
                value={headerLabel}
                onChange={(e) => {
                  setHeaderLabel(e.target.value);
                  if (!keyEdited) setColumnKey(slugifyCode(e.target.value));
                }}
                required
                placeholder="e.g. Sales Org."
                fullWidth
                size="small"
              />
              <TextField
                label="Column key"
                value={columnKey}
                onChange={(e) => {
                  setKeyEdited(true);
                  setColumnKey(e.target.value);
                }}
                required
                placeholder="e.g. sales_org"
                fullWidth
                size="small"
              />
            </Stack>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <FormControl size="small" fullWidth>
                <InputLabel>Link to master field (optional)</InputLabel>
                <Select
                  label="Link to master field (optional)"
                  value={linkedFieldId}
                  onChange={(e) => setLinkedFieldId(e.target.value)}
                >
                  <MenuItem value="">None (Standalone column)</MenuItem>
                  {availableFields.map((f) => (
                    <MenuItem key={f.field_id} value={f.field_id}>
                      {f.label} ({f.field_id})
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <FormControl size="small" fullWidth>
                <InputLabel>Data type</InputLabel>
                <Select
                  label="Data type"
                  value={dataType}
                  onChange={(e) => setDataType(e.target.value)}
                >
                  <MenuItem value="string">String</MenuItem>
                  <MenuItem value="number">Number</MenuItem>
                  <MenuItem value="integer">Integer</MenuItem>
                  <MenuItem value="boolean">Boolean</MenuItem>
                  <MenuItem value="date">Date</MenuItem>
                </Select>
              </FormControl>
            </Stack>

            <TextField
              label="Default value (first row)"
              value={defaultValue}
              onChange={(e) => setDefaultValue(e.target.value)}
              placeholder="e.g. 3020"
              fullWidth
              size="small"
            />

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <FormControl size="small" fullWidth>
                <InputLabel>Cell fill color</InputLabel>
                <Select
                  label="Cell fill color"
                  value={fillColor}
                  onChange={(e) => setFillColor(e.target.value)}
                >
                  {FILL_COLOR_PRESETS.map((c) => (
                    <MenuItem key={c.value} value={c.value}>
                      <Stack direction="row" spacing={1} alignItems="center">
                        <Box
                          sx={{
                            width: 14,
                            height: 14,
                            borderRadius: '3px',
                            bgcolor: c.value,
                            border: '1px solid #cbd5e1',
                          }}
                        />
                        <span>{c.label}</span>
                      </Stack>
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <TextField
                label="Sort order"
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value))}
                fullWidth
                size="small"
              />
            </Stack>

            <FormControlLabel
              control={
                <Checkbox
                  checked={isRequired}
                  onChange={(e) => setIsRequired(e.target.checked)}
                />
              }
              label="Required column"
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} color="inherit">
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={isSaving}>
            {isSaving ? 'Saving...' : 'Save column'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
