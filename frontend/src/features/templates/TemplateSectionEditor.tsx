import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import SubdirectoryArrowRightIcon from '@mui/icons-material/SubdirectoryArrowRight';
import TableChartOutlinedIcon from '@mui/icons-material/TableChartOutlined';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import type {
  SectionField,
  SectionMaster,
  SectionTable,
  SectionTableColumn,
} from '../../types/ruleflow';

interface TemplateSectionEditorProps {
  section: SectionMaster;
  depth?: number;
  onAddSubsection: (parentSectionId: string) => void;
  onEditSection: (section: SectionMaster) => void;
  onDeleteSection: (section: SectionMaster) => void;
  onAddField: (sectionId: string, nextSortOrder: number) => void;
  onEditField: (sectionId: string, field: SectionField) => void;
  onDeleteField: (field: SectionField) => void;
  onAddTable: (sectionId: string, nextSortOrder: number) => void;
  onEditTable: (sectionId: string, table: SectionTable) => void;
  onDeleteTable: (table: SectionTable) => void;
  onAddColumn: (tableId: string, nextSortOrder: number) => void;
  onEditColumn: (tableId: string, column: SectionTableColumn) => void;
  onDeleteColumn: (column: SectionTableColumn) => void;
}

export function TemplateSectionEditor({
  section,
  depth = 0,
  onAddSubsection,
  onEditSection,
  onDeleteSection,
  onAddField,
  onEditField,
  onDeleteField,
  onAddTable,
  onEditTable,
  onDeleteTable,
  onAddColumn,
  onEditColumn,
  onDeleteColumn,
}: TemplateSectionEditorProps) {
  const bannerBg = String(
    section.style_config?.header_bg_color ?? (depth === 0 ? '#3B6E9C' : '#C00000'),
  );
  const nextFieldOrder =
    section.fields.reduce((max, f) => Math.max(max, f.sort_order), 0) + 1;
  const nextTableOrder =
    section.tables.reduce((max, t) => Math.max(max, t.sort_order), 0) + 1;

  return (
    <Paper
      sx={{
        borderRadius: '13px',
        overflow: 'hidden',
        ml: depth > 0 ? { xs: 1.5, md: 3 } : 0,
        border: '1px solid #dce4f0',
      }}
    >
      {/* Section Banner Header */}
      <Box
        sx={{
          px: 2.25,
          py: 1.4,
          bgcolor: '#f8fafc',
          borderBottom: '1px solid #e7ebf2',
          borderLeft: `5px solid ${bannerBg}`,
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 1.5,
        }}
      >
        <Box>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            {depth > 0 && <SubdirectoryArrowRightIcon fontSize="small" color="action" />}
            <Typography variant="h3" sx={{ fontSize: 15 }}>
              {section.title}
            </Typography>
            <Chip
              size="small"
              label={depth === 0 ? 'Section' : 'Subsection'}
              sx={{
                height: 20,
                fontSize: 10,
                fontWeight: 700,
                bgcolor: bannerBg,
                color: '#fff',
              }}
            />
            <Chip
              size="small"
              label={section.code}
              variant="outlined"
              sx={{ height: 20, fontSize: 10 }}
            />
            {section.sheet_name && (
              <Chip
                size="small"
                label={`Tab: ${section.sheet_name}`}
                variant="outlined"
                sx={{ height: 20, fontSize: 10 }}
              />
            )}
            <Chip
              size="small"
              label={`Order ${section.sort_order}`}
              sx={{ height: 20, fontSize: 10, bgcolor: '#eef2f6' }}
            />
          </Stack>
          {section.description && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.35 }}>
              {section.description}
            </Typography>
          )}
        </Box>

        <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
          <Button
            size="small"
            variant="outlined"
            startIcon={<AddIcon />}
            onClick={() => onAddField(section.id, nextFieldOrder)}
          >
            Field
          </Button>
          <Button
            size="small"
            variant="outlined"
            startIcon={<TableChartOutlinedIcon />}
            onClick={() => onAddTable(section.id, nextTableOrder)}
          >
            Table
          </Button>
          <Button
            size="small"
            variant="outlined"
            startIcon={<AddIcon />}
            onClick={() => onAddSubsection(section.id)}
          >
            Subsection
          </Button>
          <Tooltip title="Edit section">
            <IconButton size="small" onClick={() => onEditSection(section)}>
              <EditOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Delete section">
            <IconButton size="small" color="error" onClick={() => onDeleteSection(section)}>
              <DeleteOutlineIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Stack>
      </Box>

      {/* Section Content */}
      <Stack spacing={2} sx={{ p: 2.25 }}>
        {/* Fields List */}
        <Box>
          <Typography
            sx={{
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: '0.8px',
              color: '#64748b',
              mb: 1,
            }}
          >
            FIELDS ({section.fields.length})
          </Typography>
          {section.fields.length === 0 ? (
            <Typography variant="caption" color="text.secondary">
              No standalone fields in this section. Click &ldquo;+ Field&rdquo; to add one.
            </Typography>
          ) : (
            <Box sx={{ overflowX: 'auto', border: '1px solid #e7ebf2', borderRadius: '9px' }}>
              <Table size="small">
                <TableHead sx={{ bgcolor: '#f8fafc' }}>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 700, fontSize: 11 }}>Order</TableCell>
                    <TableCell sx={{ fontWeight: 700, fontSize: 11 }}>Label</TableCell>
                    <TableCell sx={{ fontWeight: 700, fontSize: 11 }}>Field ID</TableCell>
                    <TableCell sx={{ fontWeight: 700, fontSize: 11 }}>Default value</TableCell>
                    <TableCell sx={{ fontWeight: 700, fontSize: 11 }}>Style</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700, fontSize: 11 }}>
                      Actions
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {section.fields.map((field) => {
                    const fillColor = String(field.excel_config?.fill_color ?? '#FFFFFF');
                    return (
                      <TableRow key={field.id} hover>
                        <TableCell sx={{ fontSize: 12 }}>{field.sort_order}</TableCell>
                        <TableCell sx={{ fontSize: 12, fontWeight: 600 }}>
                          {field.label}
                          {field.is_required && (
                            <Chip
                              size="small"
                              label="Required"
                              sx={{
                                ml: 1,
                                height: 18,
                                fontSize: 9.5,
                                bgcolor: '#fef2f2',
                                color: '#b91c1c',
                              }}
                            />
                          )}
                        </TableCell>
                        <TableCell sx={{ fontSize: 12, color: 'text.secondary' }}>
                          <code>{field.field_id}</code>
                        </TableCell>
                        <TableCell sx={{ fontSize: 12, maxWidth: 260 }}>
                          {field.default_value === null ||
                          field.default_value === undefined ||
                          field.default_value === '' ? (
                            <Typography component="span" variant="caption" color="text.disabled">
                              (blank)
                            </Typography>
                          ) : (
                            String(field.default_value)
                          )}
                        </TableCell>
                        <TableCell>
                          <Stack direction="row" spacing={0.75} alignItems="center">
                            <Box
                              sx={{
                                width: 16,
                                height: 16,
                                borderRadius: '4px',
                                bgcolor: fillColor,
                                border: '1px solid #cbd5e1',
                              }}
                            />
                            <Typography variant="caption" color="text.secondary">
                              {fillColor}
                            </Typography>
                          </Stack>
                        </TableCell>
                        <TableCell align="right">
                          <Tooltip title="Edit field">
                            <IconButton
                              size="small"
                              onClick={() => onEditField(section.id, field)}
                            >
                              <EditOutlinedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Remove field from section">
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => onDeleteField(field)}
                            >
                              <DeleteOutlineIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Box>
          )}
        </Box>

        {/* Dynamic Tables */}
        {section.tables.length > 0 && (
          <Box>
            <Typography
              sx={{
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: '0.8px',
                color: '#64748b',
                mb: 1,
              }}
            >
              DYNAMIC TABLES ({section.tables.length})
            </Typography>
            <Stack spacing={1.5}>
              {section.tables.map((table) => {
                const nextColOrder =
                  table.columns.reduce((max, c) => Math.max(max, c.sort_order), 0) + 1;
                return (
                  <Box
                    key={table.id}
                    sx={{
                      p: 1.75,
                      borderRadius: '10px',
                      bgcolor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                    }}
                  >
                    <Stack
                      direction="row"
                      justifyContent="space-between"
                      alignItems="center"
                      flexWrap="wrap"
                      gap={1}
                      sx={{ mb: 1.25 }}
                    >
                      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                        <Typography sx={{ fontSize: 13, fontWeight: 700 }}>
                          {table.title}
                        </Typography>
                        <Chip
                          size="small"
                          label={table.table_layout === 'inline_pairs' ? 'Inline pairs' : 'Columnar'}
                          sx={{ height: 20, fontSize: 10 }}
                        />
                        <Chip
                          size="small"
                          label={`${table.min_rows} row${table.min_rows === 1 ? '' : 's'}`}
                          variant="outlined"
                          sx={{ height: 20, fontSize: 10 }}
                        />
                        {table.row_label && (
                          <Typography variant="caption" color="text.secondary">
                            Row label: <strong>{table.row_label}</strong>
                          </Typography>
                        )}
                      </Stack>

                      <Stack direction="row" spacing={0.5} alignItems="center">
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={<AddIcon />}
                          onClick={() => onAddColumn(table.id, nextColOrder)}
                        >
                          Column
                        </Button>
                        <Tooltip title="Edit table">
                          <IconButton
                            size="small"
                            onClick={() => onEditTable(section.id, table)}
                          >
                            <EditOutlinedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Delete table">
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => onDeleteTable(table)}
                          >
                            <DeleteOutlineIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </Stack>
                    </Stack>

                    {table.columns.length === 0 ? (
                      <Typography variant="caption" color="text.secondary">
                        No columns yet. Click &ldquo;+ Column&rdquo; to add dynamic columns.
                      </Typography>
                    ) : (
                      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                        {table.columns.map((col) => (
                          <Chip
                            key={col.id}
                            label={`${col.header_label}${
                              col.default_value ? ` = ${String(col.default_value)}` : ''
                            }`}
                            onClick={() => onEditColumn(table.id, col)}
                            onDelete={() => onDeleteColumn(col)}
                            sx={{
                              bgcolor: '#ffffff',
                              border: '1px solid #cbd5e1',
                              fontWeight: 600,
                              fontSize: 11.5,
                            }}
                          />
                        ))}
                      </Stack>
                    )}
                  </Box>
                );
              })}
            </Stack>
          </Box>
        )}

        {/* Nested Subsections */}
        {section.subsections.length > 0 && (
          <Stack spacing={1.75} sx={{ pt: 0.5 }}>
            {section.subsections.map((sub) => (
              <TemplateSectionEditor
                key={sub.id}
                section={sub}
                depth={depth + 1}
                onAddSubsection={onAddSubsection}
                onEditSection={onEditSection}
                onDeleteSection={onDeleteSection}
                onAddField={onAddField}
                onEditField={onEditField}
                onDeleteField={onDeleteField}
                onAddTable={onAddTable}
                onEditTable={onEditTable}
                onDeleteTable={onDeleteTable}
                onAddColumn={onAddColumn}
                onEditColumn={onEditColumn}
                onDeleteColumn={onDeleteColumn}
              />
            ))}
          </Stack>
        )}
      </Stack>
    </Paper>
  );
}
