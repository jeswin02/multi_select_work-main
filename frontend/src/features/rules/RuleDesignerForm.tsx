import { useMemo, useState, type FormEvent } from 'react';
import AddIcon from '@mui/icons-material/Add';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import CodeIcon from '@mui/icons-material/Code';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import SaveIcon from '@mui/icons-material/Save';
import SettingsIcon from '@mui/icons-material/Settings';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import FormControl from '@mui/material/FormControl';
import FormControlLabel from '@mui/material/FormControlLabel';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Select from '@mui/material/Select';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { RuleLogicEditor } from '../../components/RuleLogicEditor';
import type {
  ExcelTemplate,
  FieldMetadata,
  LogicNode,
  RuleInput,
  RuleLogicEnvelope,
} from '../../types/ruleflow';
import { makeLeaf } from '../../utils/logicUtils';

interface RuleDesignerFormProps {
  draft: RuleInput;
  editingId: string | null;
  fields: Record<string, FieldMetadata>;
  templates: ExcelTemplate[];
  formTypes: readonly string[];
  isSaving: boolean;
  onDraftChange: (updater: (current: RuleInput) => RuleInput) => void;
  onSave: (event: FormEvent) => void;
}

export function RuleDesignerForm({
  draft,
  editingId,
  fields,
  templates,
  formTypes,
  isSaving,
  onDraftChange,
  onSave,
}: RuleDesignerFormProps) {
  const [fieldFilter, setFieldFilter] = useState<'ALL' | string>('ALL');

  const scopedFields = useMemo(() => {
    const entries = Object.entries(fields).filter(([, meta]) => {
      if (fieldFilter === 'ALL') return true;
      const codes = meta.template_codes ?? [];
      return codes.includes(fieldFilter);
    });
    // Always keep any fields already referenced by the current rule visible
    const result: Record<string, FieldMetadata> = Object.fromEntries(entries);
    for (const [id, meta] of Object.entries(fields)) {
      if (!(id in result) && JSON.stringify(draft.logic).includes(`"${id}"`)) {
        result[id] = meta;
      }
    }
    return Object.keys(result).length > 0 ? result : fields;
  }, [fields, fieldFilter, draft.logic]);

  const updateLogic = (nextLogic: RuleLogicEnvelope) => {
    onDraftChange((old) => ({ ...old, logic: nextLogic }));
  };

  const selectedTemplateCodes = draft.template_codes ?? [];
  const generatedJson = useMemo(() => JSON.stringify(draft.logic, null, 2), [draft.logic]);

  const preferredWhenField = useMemo(() => {
    const first = Object.keys(scopedFields)[0];
    return 'customer_type' in scopedFields ? 'customer_type' : (first ?? '');
  }, [scopedFields]);

  const preferredThenField = useMemo(() => {
    if (draft.target_field && draft.target_field in scopedFields) {
      return draft.target_field;
    }
    return Object.keys(scopedFields)[0] ?? '';
  }, [draft.target_field, scopedFields]);

  return (
    <Paper component="form" onSubmit={onSave} sx={{ p: 2.5, borderRadius: '13px' }}>
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 1.5,
          mb: 2.25,
        }}
      >
        <Box>
          <Typography variant="h3" sx={{ fontSize: 16 }}>
            {editingId ? 'Edit business rule' : 'WHEN → THEN Business Rule Builder'}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Configure WHEN conditions and THEN expected values using your Field Management fields.
            The JSON rule structure is generated automatically.
          </Typography>
        </Box>
        <Chip
          size="small"
          icon={<AutoAwesomeIcon sx={{ fontSize: 13 }} />}
          label="No-code WHEN-THEN"
          sx={{ bgcolor: '#f2efff', color: '#6b58c8', fontWeight: 700, fontSize: 11 }}
        />
      </Box>

      <Stack spacing={2.25}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
          <TextField
            required
            size="small"
            label="Rule name"
            placeholder="e.g. PCH West ALB RX defaults"
            value={draft.name}
            onChange={(e) => onDraftChange((old) => ({ ...old, name: e.target.value }))}
            fullWidth
          />
          <TextField
            size="small"
            label="Description"
            placeholder="What business policy does this rule enforce?"
            value={draft.description}
            onChange={(e) => onDraftChange((old) => ({ ...old, description: e.target.value }))}
            fullWidth
          />
        </Stack>

        {/* Template Scope + Field Dropdown Filter */}
        <Box
          sx={{
            p: 1.5,
            borderRadius: '10px',
            bgcolor: '#f8fafc',
            border: '1px solid #e7ebf2',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 1.5,
          }}
        >
          <Box>
            <Typography variant="caption" sx={{ fontWeight: 700, color: '#354258', display: 'block' }}>
              Applicable Excel templates
            </Typography>
            <Stack direction="row" flexWrap="wrap" spacing={1}>
              {templates.map((tpl) => (
                <FormControlLabel
                  key={tpl.id}
                  control={
                    <Checkbox
                      size="small"
                      checked={selectedTemplateCodes.includes(tpl.code)}
                      onChange={(e) => {
                        const nextCodes = e.target.checked
                          ? [...selectedTemplateCodes, tpl.code]
                          : selectedTemplateCodes.filter((c) => c !== tpl.code);
                        onDraftChange((old) => ({ ...old, template_codes: nextCodes }));
                        if (e.target.checked && nextCodes.length === 1) {
                          setFieldFilter(tpl.code);
                        } else if (nextCodes.length === 0) {
                          setFieldFilter('ALL');
                        }
                      }}
                    />
                  }
                  label={
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {tpl.code}
                    </Typography>
                  }
                />
              ))}
              {selectedTemplateCodes.length === 0 && (
                <Typography variant="caption" color="text.secondary" sx={{ alignSelf: 'center' }}>
                  (Applies to all templates if none checked)
                </Typography>
              )}
            </Stack>
          </Box>

          <FormControl size="small" sx={{ minWidth: 190 }}>
            <InputLabel>Filter field dropdown</InputLabel>
            <Select
              label="Filter field dropdown"
              value={fieldFilter}
              onChange={(e) => setFieldFilter(e.target.value)}
            >
              <MenuItem value="ALL">All Field Management fields</MenuItem>
              {templates.map((tpl) => (
                <MenuItem key={tpl.id} value={tpl.code}>
                  {tpl.code} template fields
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>

        {/* WHEN Section */}
        <Box>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.5 }}>
            <Chip
              size="small"
              label="WHEN"
              sx={{ bgcolor: '#dbeafe', color: '#1e40af', fontWeight: 800, fontSize: 11 }}
            />
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              Applicability Conditions
            </Typography>
          </Stack>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
            Specify when this rule applies (e.g., Customer Type = Z001, GRP = A). Leave empty to apply to all records.
          </Typography>

          {draft.logic.applicability ? (
            <Box>
              <RuleLogicEditor
                value={draft.logic.applicability}
                fields={scopedFields}
                preferredField={preferredWhenField}
                onChange={(applicability: LogicNode) =>
                  updateLogic({ ...draft.logic, applicability })
                }
              />
              <Button
                size="small"
                variant="outlined"
                onClick={() => updateLogic({ ...draft.logic, applicability: null })}
              >
                Clear WHEN conditions (apply to all)
              </Button>
            </Box>
          ) : (
            <Paper
              variant="outlined"
              sx={{
                p: 1.75,
                bgcolor: '#f8fafc',
                borderStyle: 'dashed',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1.5,
                flexWrap: 'wrap',
              }}
            >
              <Typography variant="caption" color="text.secondary">
                No WHEN filter configured — this rule applies to all records.
              </Typography>
              <Button
                size="small"
                variant="outlined"
                startIcon={<AddIcon />}
                onClick={() =>
                  updateLogic({
                    ...draft.logic,
                    applicability: { all: [makeLeaf(scopedFields, preferredWhenField)] },
                  })
                }
              >
                Add WHEN condition
              </Button>
            </Paper>
          )}
        </Box>

        {/* THEN Section */}
        <Box>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.5 }}>
            <Chip
              size="small"
              label="THEN"
              sx={{ bgcolor: '#dcfce7', color: '#166534', fontWeight: 800, fontSize: 11 }}
            />
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              Expected Field Values
            </Typography>
          </Stack>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75 }}>
            Define one or more expected field values when the WHEN conditions match (used for validation and Excel generation).
          </Typography>
          <RuleLogicEditor
            value={draft.logic.expectation}
            fields={scopedFields}
            preferredField={preferredThenField}
            onChange={(expectation: LogicNode) => updateLogic({ ...draft.logic, expectation })}
          />
        </Box>

        {/* Rule Metadata & Outcome */}
        <Box>
          <Typography
            variant="subtitle2"
            sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 0.75, mb: 1.25 }}
          >
            <SettingsIcon sx={{ fontSize: 16, color: 'primary.main' }} />
            Rule Settings &amp; Outcome
          </Typography>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
              gap: 1.5,
            }}
          >
            <FormControl size="small" fullWidth>
              <InputLabel>Failure action</InputLabel>
              <Select
                label="Failure action"
                value={draft.action}
                onChange={(e) => onDraftChange((old) => ({ ...old, action: e.target.value }))}
              >
                <MenuItem value="REJECT">Reject submission</MenuItem>
                <MenuItem value="REVIEW">Route for manual review</MenuItem>
              </Select>
            </FormControl>

            <FormControl size="small" fullWidth>
              <InputLabel>Severity</InputLabel>
              <Select
                label="Severity"
                value={draft.severity}
                onChange={(e) => onDraftChange((old) => ({ ...old, severity: e.target.value }))}
              >
                <MenuItem value="error">Blocking error</MenuItem>
                <MenuItem value="warning">Warning</MenuItem>
              </Select>
            </FormControl>

            <TextField
              size="small"
              label="Validation message (optional)"
              placeholder="Auto-generated if left blank"
              value={draft.message}
              onChange={(e) => onDraftChange((old) => ({ ...old, message: e.target.value }))}
              sx={{ gridColumn: { sm: '1 / -1' } }}
            />

            <TextField
              size="small"
              type="number"
              label="Priority (lower runs first)"
              value={draft.priority}
              onChange={(e) =>
                onDraftChange((old) => ({ ...old, priority: Number(e.target.value) || 0 }))
              }
            />

            <FormControl size="small" fullWidth>
              <InputLabel>Rule status</InputLabel>
              <Select
                label="Rule status"
                value={draft.enabled ? 'true' : 'false'}
                onChange={(e) =>
                  onDraftChange((old) => ({ ...old, enabled: e.target.value === 'true' }))
                }
              >
                <MenuItem value="true">Active</MenuItem>
                <MenuItem value="false">Disabled</MenuItem>
              </Select>
            </FormControl>
          </Box>

          {formTypes.length > 1 && (
            <Stack direction="row" flexWrap="wrap" spacing={1} sx={{ mt: 1 }}>
              {formTypes.map((ft) => (
                <FormControlLabel
                  key={ft}
                  control={
                    <Checkbox
                      size="small"
                      checked={draft.form_types.includes(ft)}
                      onChange={(e) =>
                        onDraftChange((old) => ({
                          ...old,
                          form_types: e.target.checked
                            ? [...old.form_types, ft]
                            : old.form_types.filter((item) => item !== ft),
                        }))
                      }
                    />
                  }
                  label={<Typography variant="body2">{ft}</Typography>}
                />
              ))}
            </Stack>
          )}
        </Box>

        {/* Read-only Generated JSON Preview */}
        <Accordion
          variant="outlined"
          sx={{ borderRadius: '10px !important', '&::before': { display: 'none' } }}
        >
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <CodeIcon fontSize="small" color="action" />
              <Typography variant="body2" fontWeight={600}>
                Auto-generated rule JSON preview (read-only)
              </Typography>
            </Box>
          </AccordionSummary>
          <AccordionDetails>
            <Box
              component="pre"
              sx={{
                m: 0,
                p: 1.5,
                borderRadius: '8px',
                bgcolor: '#0f172a',
                color: '#e2e8f0',
                fontSize: 12,
                overflowX: 'auto',
              }}
            >
              {generatedJson}
            </Box>
          </AccordionDetails>
        </Accordion>

        <Box sx={{ display: 'flex', justifyContent: 'flex-end', pt: 1 }}>
          <Button type="submit" variant="contained" disabled={isSaving} startIcon={<SaveIcon />}>
            {isSaving ? 'Saving…' : `Save ${editingId ? 'rule version' : 'business rule'}`}
          </Button>
        </Box>
      </Stack>
    </Paper>
  );
}
