import { useEffect, useMemo, useState } from 'react';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import DownloadIcon from '@mui/icons-material/Download';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import TableViewIcon from '@mui/icons-material/TableView';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import FormControl from '@mui/material/FormControl';
import IconButton from '@mui/material/IconButton';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Select from '@mui/material/Select';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { EmptyState } from '../../components/EmptyState';
import { useAppDispatch } from '../../store';
import {
  API_BASE_URL,
  useDeleteSectionFieldMutation,
  useDeleteSectionMutation,
  useDeleteSectionTableMutation,
  useDeleteTableColumnMutation,
  useGetFieldsQuery,
  useGetTemplatesQuery,
  usePreviewTemplateRulesMutation,
  useSaveSectionFieldMutation,
  useSaveSectionMutation,
  useSaveSectionTableMutation,
  useSaveTableColumnMutation,
  useSaveTemplateMutation,
} from '../../store/api/ruleflowApi';
import { showToast } from '../../store/workspaceSlice';
import type {
  ExcelTemplate,
  ExcelTemplateInput,
  FieldValue,
  RuleResolutionPreview,
  SectionField,
  SectionFieldInput,
  SectionMaster,
  SectionMasterInput,
  SectionTable,
  SectionTableColumn,
  SectionTableColumnInput,
  SectionTableInput,
} from '../../types/ruleflow';
import { extractErrorMessage } from '../../utils/logicUtils';
import {
  SectionDialog,
  SectionFieldDialog,
  SectionTableDialog,
  TableColumnDialog,
  TemplateDialog,
} from './TemplateDialogs';
import { TemplateSectionEditor } from './TemplateSectionEditor';

function countSectionTreeStats(sections: SectionMaster[]): {
  sectionCount: number;
  fieldCount: number;
  tableCount: number;
} {
  return sections.reduce(
    (acc, sec) => {
      const sub = countSectionTreeStats(sec.subsections);
      return {
        sectionCount: acc.sectionCount + 1 + sub.sectionCount,
        fieldCount: acc.fieldCount + sec.fields.length + sub.fieldCount,
        tableCount: acc.tableCount + sec.tables.length + sub.tableCount,
      };
    },
    { sectionCount: 0, fieldCount: 0, tableCount: 0 },
  );
}

function flattenSectionOptions(
  sections: SectionMaster[],
  prefix = '',
): Array<{ id: string; title: string }> {
  return sections.flatMap((sec) => {
    const label = prefix ? `${prefix} / ${sec.title}` : sec.title;
    return [{ id: sec.id, title: label }, ...flattenSectionOptions(sec.subsections, label)];
  });
}

type ConfirmAction =
  | { kind: 'section'; item: SectionMaster }
  | { kind: 'field'; item: SectionField }
  | { kind: 'table'; item: SectionTable }
  | { kind: 'column'; item: SectionTableColumn };

export function ExcelTemplatesPage() {
  const dispatch = useAppDispatch();
  const { data: templates = [], isLoading, isError } = useGetTemplatesQuery();
  const { data: availableFields = [] } = useGetFieldsQuery();

  const [saveTemplate, saveTemplateState] = useSaveTemplateMutation();
  const [saveSection, saveSectionState] = useSaveSectionMutation();
  const [deleteSection] = useDeleteSectionMutation();
  const [saveSectionField, saveFieldState] = useSaveSectionFieldMutation();
  const [deleteSectionField] = useDeleteSectionFieldMutation();
  const [saveSectionTable, saveTableState] = useSaveSectionTableMutation();
  const [deleteSectionTable] = useDeleteSectionTableMutation();
  const [saveTableColumn, saveColumnState] = useSaveTableColumnMutation();
  const [deleteTableColumn] = useDeleteTableColumnMutation();
  const [previewTemplateRules, previewState] = usePreviewTemplateRulesMutation();

  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [downloadingCode, setDownloadingCode] = useState<string | null>(null);
  const [contextPairs, setContextPairs] = useState<Array<{ field_id: string; value: string }>>([]);
  const [rulePreview, setRulePreview] = useState<RuleResolutionPreview | null>(null);

  // Dialog states
  const [templateDialog, setTemplateDialog] = useState<{
    open: boolean;
    editing: ExcelTemplate | null;
  }>({ open: false, editing: null });

  const [sectionDialog, setSectionDialog] = useState<{
    open: boolean;
    editing: SectionMaster | null;
    defaultParentId: string | null;
  }>({ open: false, editing: null, defaultParentId: null });

  const [fieldDialog, setFieldDialog] = useState<{
    open: boolean;
    sectionId: string;
    editing: SectionField | null;
    defaultSortOrder: number;
  }>({ open: false, sectionId: '', editing: null, defaultSortOrder: 1 });

  const [tableDialog, setTableDialog] = useState<{
    open: boolean;
    sectionId: string;
    editing: SectionTable | null;
    defaultSortOrder: number;
  }>({ open: false, sectionId: '', editing: null, defaultSortOrder: 1 });

  const [columnDialog, setColumnDialog] = useState<{
    open: boolean;
    tableId: string;
    editing: SectionTableColumn | null;
    defaultSortOrder: number;
  }>({ open: false, tableId: '', editing: null, defaultSortOrder: 1 });

  const [confirmDelete, setConfirmDelete] = useState<ConfirmAction | null>(null);

  useEffect(() => {
    const first = templates[0];
    if (!first) return;
    if (!selectedTemplateId || !templates.some((t) => t.id === selectedTemplateId)) {
      setSelectedTemplateId(first.id);
    }
  }, [templates, selectedTemplateId]);

  const activeTemplate = useMemo(
    () => templates.find((t) => t.id === selectedTemplateId) ?? templates[0] ?? null,
    [templates, selectedTemplateId],
  );

  const sectionOptions = useMemo(
    () => (activeTemplate ? flattenSectionOptions(activeTemplate.sections) : []),
    [activeTemplate],
  );

  const notifyError = (error: unknown) =>
    dispatch(showToast({ message: extractErrorMessage(error), severity: 'error' }));

  const buildContextMap = (): Record<string, FieldValue> => {
    const ctx: Record<string, FieldValue> = {};
    for (const row of contextPairs) {
      if (row.field_id.trim() && row.value.trim() !== '') {
        ctx[row.field_id.trim()] = row.value.trim();
      }
    }
    return ctx;
  };

  const handlePreviewRules = async () => {
    if (!activeTemplate) return;
    try {
      const res = await previewTemplateRules({
        templateRef: activeTemplate.code,
        body: { context: buildContextMap(), apply_rules: true },
      }).unwrap();
      setRulePreview(res);
    } catch (error) {
      notifyError(error);
    }
  };

  const handleGenerate = async (code: string, name: string) => {
    setDownloadingCode(code);
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/templates/${encodeURIComponent(code)}/generate`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ context: buildContextMap(), apply_rules: true }),
        },
      );
      if (!response.ok) {
        throw new Error(`Failed to generate ${code} template (${response.status})`);
      }
      const blob = await response.blob();
      const disposition = response.headers.get('Content-Disposition') ?? '';
      const match = /filename="?([^";]+)"?/i.exec(disposition);
      const filename = match?.[1] ?? `${code}_template.xlsx`;

      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.URL.revokeObjectURL(url);

      dispatch(
        showToast({
          message: `Generated ${code} Excel template (${name}).`,
          severity: 'success',
        }),
      );
    } catch (error) {
      notifyError(error);
    } finally {
      setDownloadingCode(null);
    }
  };

  const handleSaveTemplate = async (payload: ExcelTemplateInput) => {
    try {
      const saved = await saveTemplate(payload).unwrap();
      setSelectedTemplateId(saved.id);
      setTemplateDialog({ open: false, editing: null });
      dispatch(showToast({ message: `Template ${saved.code} saved.`, severity: 'success' }));
    } catch (error) {
      notifyError(error);
    }
  };

  const handleSaveSection = async (payload: SectionMasterInput) => {
    if (!activeTemplate) return;
    try {
      await saveSection({ templateRef: activeTemplate.id, body: payload }).unwrap();
      setSectionDialog({ open: false, editing: null, defaultParentId: null });
      dispatch(showToast({ message: 'Section configuration saved.', severity: 'success' }));
    } catch (error) {
      notifyError(error);
    }
  };

  const handleSaveField = async (payload: SectionFieldInput) => {
    try {
      await saveSectionField({ sectionId: fieldDialog.sectionId, body: payload }).unwrap();
      setFieldDialog({ open: false, sectionId: '', editing: null, defaultSortOrder: 1 });
      dispatch(showToast({ message: 'Section field saved.', severity: 'success' }));
    } catch (error) {
      notifyError(error);
    }
  };

  const handleSaveTable = async (payload: SectionTableInput) => {
    try {
      await saveSectionTable({ sectionId: tableDialog.sectionId, body: payload }).unwrap();
      setTableDialog({ open: false, sectionId: '', editing: null, defaultSortOrder: 1 });
      dispatch(showToast({ message: 'Dynamic table saved.', severity: 'success' }));
    } catch (error) {
      notifyError(error);
    }
  };

  const handleSaveColumn = async (payload: SectionTableColumnInput) => {
    try {
      await saveTableColumn({ tableId: columnDialog.tableId, body: payload }).unwrap();
      setColumnDialog({ open: false, tableId: '', editing: null, defaultSortOrder: 1 });
      dispatch(showToast({ message: 'Table column saved.', severity: 'success' }));
    } catch (error) {
      notifyError(error);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    try {
      if (confirmDelete.kind === 'section') {
        await deleteSection(confirmDelete.item.id).unwrap();
        dispatch(showToast({ message: 'Section deleted.', severity: 'success' }));
      } else if (confirmDelete.kind === 'field') {
        await deleteSectionField(confirmDelete.item.id).unwrap();
        dispatch(showToast({ message: 'Field removed from section.', severity: 'success' }));
      } else if (confirmDelete.kind === 'table') {
        await deleteSectionTable(confirmDelete.item.id).unwrap();
        dispatch(showToast({ message: 'Table deleted.', severity: 'success' }));
      } else {
        await deleteTableColumn(confirmDelete.item.id).unwrap();
        dispatch(showToast({ message: 'Column removed.', severity: 'success' }));
      }
    } catch (error) {
      notifyError(error);
    } finally {
      setConfirmDelete(null);
    }
  };

  const confirmText = (() => {
    if (!confirmDelete) return { title: '', message: '' };
    switch (confirmDelete.kind) {
      case 'section':
        return {
          title: 'Delete section?',
          message: `Remove "${confirmDelete.item.title}" along with its subsections, fields, and tables?`,
        };
      case 'field':
        return {
          title: 'Remove field from section?',
          message: `Remove "${confirmDelete.item.label}" from this template section? The field remains in Field Management.`,
        };
      case 'table':
        return {
          title: 'Delete dynamic table?',
          message: `Remove table "${confirmDelete.item.title}" and all of its columns?`,
        };
      case 'column':
        return {
          title: 'Remove column?',
          message: `Remove column "${confirmDelete.item.header_label}" from this table?`,
        };
    }
  })();

  const nextTopSectionOrder =
    (activeTemplate?.sections.reduce((max, s) => Math.max(max, s.sort_order), 0) ?? 0) + 1;

  return (
    <Box>
      <Paper sx={{ p: 3, borderRadius: '14px', mb: 3 }}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'flex-start', sm: 'center' }}
          spacing={2}
        >
          <Box>
            <Typography
              sx={{ fontSize: 10, letterSpacing: '1.3px', color: '#6982c7', fontWeight: 700 }}
            >
              DYNAMIC EXCEL DESIGNER & GENERATOR
            </Typography>
            <Typography variant="h2" sx={{ fontSize: 22, my: 0.5 }}>
              Excel templates
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Configure sections, subsections, dynamic fields, and tables in the UI, then generate
              FM or MDM Excel workbooks directly from the live configuration.
            </Typography>
          </Box>
          <Button
            variant="outlined"
            startIcon={<AddIcon />}
            onClick={() => setTemplateDialog({ open: true, editing: null })}
            sx={{ flexShrink: 0 }}
          >
            New template
          </Button>
        </Stack>
      </Paper>

      {isError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          Unable to load Excel templates from the backend API.
        </Alert>
      )}

      {isLoading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
          <CircularProgress size={30} />
        </Box>
      ) : templates.length === 0 ? (
        <Paper sx={{ borderRadius: '14px' }}>
          <EmptyState
            icon={<TableViewIcon sx={{ fontSize: 36 }} />}
            title="No Excel templates configured"
            description="Create a template or run the backend seed to populate FM and MDM templates."
          />
        </Paper>
      ) : (
        <Stack spacing={3}>
          {/* Template Selector Cards + Generate Buttons */}
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', lg: 'repeat(2, minmax(0, 1fr))' },
              gap: 2.5,
            }}
          >
            {templates.map((tpl) => {
              const stats = countSectionTreeStats(tpl.sections);
              const isBusy = downloadingCode === tpl.code;
              const isSelected = activeTemplate?.id === tpl.id;

              return (
                <Paper
                  key={tpl.id}
                  onClick={() => setSelectedTemplateId(tpl.id)}
                  sx={{
                    p: 2.75,
                    borderRadius: '14px',
                    cursor: 'pointer',
                    border: isSelected ? '2px solid #4268db' : '1px solid #e7ebf2',
                    bgcolor: isSelected ? '#fbfdff' : '#ffffff',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 1.75,
                    transition: 'border-color 0.15s ease',
                  }}
                >
                  <Stack
                    direction="row"
                    justifyContent="space-between"
                    alignItems="flex-start"
                    spacing={2}
                  >
                    <Box>
                      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.75 }}>
                        <Chip
                          size="small"
                          label={tpl.code}
                          sx={{
                            bgcolor: tpl.code === 'FM' ? '#e6f4f8' : '#eef2ff',
                            color: tpl.code === 'FM' ? '#136f8a' : '#3b5bdb',
                            fontWeight: 800,
                            fontSize: 11,
                          }}
                        />
                        {isSelected && (
                          <Chip
                            size="small"
                            label="Configuring"
                            color="primary"
                            sx={{ height: 20, fontSize: 10, fontWeight: 700 }}
                          />
                        )}
                      </Stack>
                      <Typography variant="h3" sx={{ fontSize: 17 }}>
                        {tpl.name}
                      </Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                        {tpl.description}
                      </Typography>
                    </Box>

                    <Stack direction="row" spacing={0.75} alignItems="center" flexShrink={0}>
                      <Tooltip title="Edit template metadata">
                        <IconButton
                          size="small"
                          onClick={(e) => {
                            e.stopPropagation();
                            setTemplateDialog({ open: true, editing: tpl });
                          }}
                        >
                          <EditOutlinedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Button
                        variant="contained"
                        startIcon={
                          isBusy ? <CircularProgress size={16} color="inherit" /> : <DownloadIcon />
                        }
                        disabled={isBusy}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleGenerate(tpl.code, tpl.name);
                        }}
                        sx={{ px: 2, py: 0.9 }}
                      >
                        {isBusy ? 'Generating...' : `Generate ${tpl.code}`}
                      </Button>
                    </Stack>
                  </Stack>

                  <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                    <Chip
                      size="small"
                      label={`${stats.sectionCount} section${stats.sectionCount === 1 ? '' : 's'}`}
                      sx={{ bgcolor: '#f1f5f9', fontSize: 11, fontWeight: 600 }}
                    />
                    <Chip
                      size="small"
                      label={`${stats.fieldCount} dynamic field${stats.fieldCount === 1 ? '' : 's'}`}
                      sx={{ bgcolor: '#f1f5f9', fontSize: 11, fontWeight: 600 }}
                    />
                    <Chip
                      size="small"
                      label={`${stats.tableCount} dynamic table${stats.tableCount === 1 ? '' : 's'}`}
                      sx={{ bgcolor: '#f1f5f9', fontSize: 11, fontWeight: 600 }}
                    />
                  </Stack>
                </Paper>
              );
            })}
          </Box>

          {/* Dynamic Structure Configurator for Selected Template */}
          {activeTemplate && (
            <Box>
              {/* Rule-Driven Excel Generation Panel */}
              <Paper sx={{ p: 2.5, borderRadius: '14px', mb: 2 }}>
                <Stack
                  direction={{ xs: 'column', sm: 'row' }}
                  justifyContent="space-between"
                  alignItems={{ xs: 'flex-start', sm: 'center' }}
                  spacing={1.5}
                  sx={{ mb: 1.5 }}
                >
                  <Box>
                    <Typography
                      sx={{
                        fontSize: 10,
                        letterSpacing: '1.2px',
                        color: '#6982c7',
                        fontWeight: 700,
                      }}
                    >
                      RULE-DRIVEN EXCEL GENERATION · {activeTemplate.code}
                    </Typography>
                    <Typography variant="h3" sx={{ fontSize: 16 }}>
                      Generate {activeTemplate.code} with configured business rules
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Provide optional WHEN input values (e.g., Customer Type = Z001) to evaluate matching business rules and populate THEN values into the downloaded Excel workbook.
                    </Typography>
                  </Box>
                  <Stack direction="row" spacing={1} flexShrink={0}>
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<AddIcon />}
                      onClick={() =>
                        setContextPairs((old) => [
                          ...old,
                          { field_id: availableFields[0]?.field_id ?? '', value: '' },
                        ])
                      }
                    >
                      Add WHEN input
                    </Button>
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<PlayArrowIcon />}
                      disabled={previewState.isLoading}
                      onClick={() => void handlePreviewRules()}
                    >
                      {previewState.isLoading ? 'Checking…' : 'Preview rules'}
                    </Button>
                    <Button
                      size="small"
                      variant="contained"
                      startIcon={<DownloadIcon />}
                      disabled={downloadingCode === activeTemplate.code}
                      onClick={() =>
                        void handleGenerate(activeTemplate.code, activeTemplate.name)
                      }
                    >
                      Generate {activeTemplate.code} Excel
                    </Button>
                  </Stack>
                </Stack>

                {contextPairs.length > 0 && (
                  <Stack spacing={1} sx={{ mt: 1.5 }}>
                    {contextPairs.map((pair, idx) => (
                      <Stack
                        key={`${idx}-${pair.field_id}`}
                        direction={{ xs: 'column', sm: 'row' }}
                        spacing={1}
                        alignItems="center"
                      >
                        <FormControl size="small" sx={{ minWidth: 220 }} fullWidth>
                          <InputLabel>WHEN field</InputLabel>
                          <Select
                            label="WHEN field"
                            value={pair.field_id}
                            onChange={(e) =>
                              setContextPairs((old) =>
                                old.map((item, i) =>
                                  i === idx ? { ...item, field_id: e.target.value } : item,
                                ),
                              )
                            }
                          >
                            {availableFields.map((f) => (
                              <MenuItem key={f.field_id} value={f.field_id}>
                                {f.label} ({f.field_id})
                              </MenuItem>
                            ))}
                          </Select>
                        </FormControl>
                        <TextField
                          size="small"
                          label="Input value"
                          value={pair.value}
                          onChange={(e) =>
                            setContextPairs((old) =>
                              old.map((item, i) =>
                                i === idx ? { ...item, value: e.target.value } : item,
                              ),
                            )
                          }
                          fullWidth
                        />
                        <IconButton
                          size="small"
                          color="error"
                          onClick={() =>
                            setContextPairs((old) => old.filter((_, i) => i !== idx))
                          }
                        >
                          <DeleteOutlineIcon fontSize="small" />
                        </IconButton>
                      </Stack>
                    ))}
                  </Stack>
                )}

                {rulePreview && rulePreview.template_code === activeTemplate.code && (
                  <Box
                    sx={{
                      mt: 1.5,
                      p: 1.5,
                      borderRadius: '10px',
                      bgcolor: '#f8fafc',
                      border: '1px solid #e2e8f0',
                    }}
                  >
                    <Typography variant="caption" sx={{ fontWeight: 700, display: 'block', mb: 0.75 }}>
                      Matched rules ({rulePreview.matched_rules.length}) · Resolved field values (
                      {Object.keys(rulePreview.resolved_values).length})
                    </Typography>
                    {rulePreview.matched_rules.length === 0 ? (
                      <Typography variant="caption" color="text.secondary">
                        No enabled business rules matched these inputs; template defaults will be used.
                      </Typography>
                    ) : (
                      <Stack spacing={0.5}>
                        {rulePreview.matched_rules.map((mr) => (
                          <Typography key={mr.rule_id} variant="caption" color="text.secondary">
                            • <strong>{mr.rule_name}</strong> ({mr.rule_id}):{' '}
                            {Object.entries(mr.applied_values)
                              .map(([k, v]) => `${k} = ${String(v)}`)
                              .join(', ')}
                          </Typography>
                        ))}
                      </Stack>
                    )}
                  </Box>
                )}
              </Paper>

              <Paper sx={{ p: 2.5, borderRadius: '14px', mb: 2 }}>
                <Stack
                  direction={{ xs: 'column', sm: 'row' }}
                  justifyContent="space-between"
                  alignItems={{ xs: 'flex-start', sm: 'center' }}
                  spacing={1.5}
                >
                  <Box>
                    <Typography
                      sx={{
                        fontSize: 10,
                        letterSpacing: '1.2px',
                        color: '#6982c7',
                        fontWeight: 700,
                      }}
                    >
                      STRUCTURE CONFIGURATOR · {activeTemplate.code}
                    </Typography>
                    <Typography variant="h3" sx={{ fontSize: 17 }}>
                      Sections, fields & dynamic tables for {activeTemplate.name}
                    </Typography>
                  </Box>

                  <Button
                    variant="contained"
                    startIcon={<AddIcon />}
                    onClick={() =>
                      setSectionDialog({
                        open: true,
                        editing: null,
                        defaultParentId: null,
                      })
                    }
                  >
                    Add section
                  </Button>
                </Stack>
              </Paper>

              {activeTemplate.sections.length === 0 ? (
                <Paper sx={{ borderRadius: '14px' }}>
                  <EmptyState
                    icon={<TableViewIcon sx={{ fontSize: 34 }} />}
                    title="No sections yet"
                    description="Click 'Add section' above to start building this Excel template."
                  />
                </Paper>
              ) : (
                <Stack spacing={2}>
                  {activeTemplate.sections.map((section) => (
                    <TemplateSectionEditor
                      key={section.id}
                      section={section}
                      onAddSubsection={(parentSectionId) =>
                        setSectionDialog({
                          open: true,
                          editing: null,
                          defaultParentId: parentSectionId,
                        })
                      }
                      onEditSection={(sec) =>
                        setSectionDialog({
                          open: true,
                          editing: sec,
                          defaultParentId: sec.parent_section_id,
                        })
                      }
                      onDeleteSection={(sec) => setConfirmDelete({ kind: 'section', item: sec })}
                      onAddField={(sectionId, nextSort) =>
                        setFieldDialog({
                          open: true,
                          sectionId,
                          editing: null,
                          defaultSortOrder: nextSort,
                        })
                      }
                      onEditField={(sectionId, fld) =>
                        setFieldDialog({
                          open: true,
                          sectionId,
                          editing: fld,
                          defaultSortOrder: fld.sort_order,
                        })
                      }
                      onDeleteField={(fld) => setConfirmDelete({ kind: 'field', item: fld })}
                      onAddTable={(sectionId, nextSort) =>
                        setTableDialog({
                          open: true,
                          sectionId,
                          editing: null,
                          defaultSortOrder: nextSort,
                        })
                      }
                      onEditTable={(sectionId, tbl) =>
                        setTableDialog({
                          open: true,
                          sectionId,
                          editing: tbl,
                          defaultSortOrder: tbl.sort_order,
                        })
                      }
                      onDeleteTable={(tbl) => setConfirmDelete({ kind: 'table', item: tbl })}
                      onAddColumn={(tableId, nextSort) =>
                        setColumnDialog({
                          open: true,
                          tableId,
                          editing: null,
                          defaultSortOrder: nextSort,
                        })
                      }
                      onEditColumn={(tableId, col) =>
                        setColumnDialog({
                          open: true,
                          tableId,
                          editing: col,
                          defaultSortOrder: col.sort_order,
                        })
                      }
                      onDeleteColumn={(col) => setConfirmDelete({ kind: 'column', item: col })}
                    />
                  ))}
                </Stack>
              )}
            </Box>
          )}
        </Stack>
      )}

      {/* Dialogs */}
      <TemplateDialog
        open={templateDialog.open}
        editing={templateDialog.editing}
        isSaving={saveTemplateState.isLoading}
        onClose={() => setTemplateDialog({ open: false, editing: null })}
        onSubmit={handleSaveTemplate}
      />

      <SectionDialog
        open={sectionDialog.open}
        editing={sectionDialog.editing}
        defaultParentId={sectionDialog.defaultParentId}
        defaultSheetName={String(
          activeTemplate?.workbook_config?.default_sheet ?? activeTemplate?.code ?? 'Sheet1',
        )}
        defaultSortOrder={sectionDialog.editing?.sort_order ?? nextTopSectionOrder}
        allSections={sectionOptions}
        isSaving={saveSectionState.isLoading}
        onClose={() =>
          setSectionDialog({ open: false, editing: null, defaultParentId: null })
        }
        onSubmit={handleSaveSection}
      />

      <SectionFieldDialog
        open={fieldDialog.open}
        editing={fieldDialog.editing}
        availableFields={availableFields}
        defaultSortOrder={fieldDialog.defaultSortOrder}
        isSaving={saveFieldState.isLoading}
        onClose={() =>
          setFieldDialog({ open: false, sectionId: '', editing: null, defaultSortOrder: 1 })
        }
        onSubmit={handleSaveField}
      />

      <SectionTableDialog
        open={tableDialog.open}
        editing={tableDialog.editing}
        defaultSortOrder={tableDialog.defaultSortOrder}
        isSaving={saveTableState.isLoading}
        onClose={() =>
          setTableDialog({ open: false, sectionId: '', editing: null, defaultSortOrder: 1 })
        }
        onSubmit={handleSaveTable}
      />

      <TableColumnDialog
        open={columnDialog.open}
        editing={columnDialog.editing}
        availableFields={availableFields}
        defaultSortOrder={columnDialog.defaultSortOrder}
        isSaving={saveColumnState.isLoading}
        onClose={() =>
          setColumnDialog({ open: false, tableId: '', editing: null, defaultSortOrder: 1 })
        }
        onSubmit={handleSaveColumn}
      />

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={confirmText.title}
        message={confirmText.message}
        confirmLabel="Remove"
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </Box>
  );
}
