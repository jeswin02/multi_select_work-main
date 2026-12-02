import { useState, type FormEvent } from 'react';
import AddIcon from '@mui/icons-material/Add';
import SaveIcon from '@mui/icons-material/Save';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Select from '@mui/material/Select';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { StatusChip } from '../../components/StatusChip';
import { FIELD_IDS } from '../../constants/ruleflow';
import { useAppDispatch } from '../../store';
import { useDeactivateFieldMutation, useGetFieldsQuery, useGetMetaQuery, useSaveFieldMutation } from '../../store/api/ruleflowApi';
import { showToast } from '../../store/workspaceSlice';
import type { FieldDataType, FieldMetadataInput } from '../../types/ruleflow';
import { extractErrorMessage } from '../../utils/logicUtils';

interface FieldDraft {
  field_id: string;
  label: string;
  data_type: FieldDataType;
  description: string;
  default_value: string;
  allowed_values: string;
  allowed_operators: string;
  is_required: boolean;
  is_active: boolean;
}

const blankField = (): FieldDraft => ({ field_id: '', label: '', data_type: 'string', description: '', default_value: '', allowed_values: '', allowed_operators: 'eq,neq,empty,not_empty', is_required: false, is_active: true });

export function FieldManagementPage() {
  const dispatch = useAppDispatch();
  const { data: meta, isLoading, isError } = useGetMetaQuery();
  const { data: fieldList = [] } = useGetFieldsQuery();
  const [saveField, saveState] = useSaveFieldMutation();
  const [deactivateField] = useDeactivateFieldMutation();
  const [draft, setDraft] = useState<FieldDraft>(blankField());
  const [deactivateId, setDeactivateId] = useState<string | null>(null);
  const fields = meta?.fields ?? {};
  const isExisting = Boolean(draft.field_id && fields[draft.field_id]);
  const notifyError = (error: unknown) => dispatch(showToast({ message: extractErrorMessage(error), severity: 'error' }));

  const edit = (id: string) => {
    const field = fields[id];
    if (!field) return;
    setDraft({ field_id: id, label: field.label, data_type: field.type, description: field.description ?? '', default_value: field.default_value === null ? '' : String(field.default_value), allowed_values: field.allowed_values.join(', '), allowed_operators: field.allowed_operators.join(','), is_required: field.is_required, is_active: true });
  };
  const save = async (event: FormEvent) => {
    event.preventDefault();
    const defaultValue = draft.default_value === '' ? null : draft.data_type === 'number' || draft.data_type === 'integer' ? Number(draft.default_value) : draft.default_value;
    const body: FieldMetadataInput = { ...draft, default_value: defaultValue, allowed_values: draft.allowed_values.split(',').map((v) => v.trim()).filter(Boolean), allowed_operators: draft.allowed_operators.split(',').map((v) => v.trim()).filter(Boolean) };
    try {
      await saveField(body).unwrap();
      dispatch(showToast({ message: 'Field metadata saved and will be included in future AI prompts.', severity: 'success' }));
      setDraft(blankField());
    } catch (error) { notifyError(error); }
  };
  const deactivate = async () => {
    if (!deactivateId) return;
    try { await deactivateField(deactivateId).unwrap(); dispatch(showToast({ message: 'Field deactivated.', severity: 'success' })); }
    catch (error) { notifyError(error); }
    setDeactivateId(null);
  };
  const setType = (dataType: FieldDataType) => setDraft((old) => ({ ...old, data_type: dataType, allowed_operators: dataType === 'string' ? 'eq,neq,contains,regex,empty,not_empty,length_gt,length_gte,length_lt,length_lte' : 'eq,neq,gt,gte,lt,lte,empty,not_empty' }));

  return <Box>
    <Box sx={{ mb: 2.5 }}><Typography variant="h2" sx={{ fontSize: 22 }}>Manage form fields</Typography><Typography color="text.secondary">Fields are available in the submission form, rule builder, AI assistant, and validation engine after saving.</Typography></Box>
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(280px, .9fr) minmax(0, 1.5fr)' }, gap: 2 }}>
      <Paper sx={{ p: 2, borderRadius: '13px' }}><Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><Box><Typography variant="h3">Configured fields</Typography><Typography variant="caption" color="text.secondary">{fieldList.length || Object.keys(fields).length} active fields</Typography></Box><Button startIcon={<AddIcon />} onClick={() => setDraft(blankField())}>Add new</Button></Box>{isLoading && <Typography sx={{ mt: 2 }}>Loading fields…</Typography>}{isError && <Typography color="error">Could not load fields.</Typography>}<Stack spacing={1.25} sx={{ mt: 1.5 }}>{Object.entries(fields).map(([id, field]) => <Paper variant="outlined" key={id} sx={{ p: 1.5 }}><Box sx={{ display: 'flex', justifyContent: 'space-between' }}><Typography fontWeight={700}>{field.label}</Typography><StatusChip value="Active" /></Box><Typography variant="caption" color="text.secondary">{id} · {field.type} · {field.is_required ? 'Required' : 'Optional'}</Typography><Typography variant="body2" sx={{ my: .5 }}>{field.description || 'No description'}</Typography><Typography variant="caption" display="block">Default: {String(field.default_value ?? '—')}</Typography><Typography variant="caption" display="block">Allowed: {field.allowed_values.join(', ') || 'Any'}</Typography><Stack direction="row" sx={{ mt: 1 }}><Button size="small" onClick={() => edit(id)}>Edit metadata</Button>{!FIELD_IDS.includes(id) && <Button size="small" color="error" onClick={() => setDeactivateId(id)}>Deactivate</Button>}</Stack></Paper>)}</Stack></Paper>
      <Paper component="form" onSubmit={(e: FormEvent) => void save(e)} sx={{ p: 2.5, borderRadius: '13px' }}><Typography variant="h3" sx={{ mb: 2 }}>{isExisting ? 'Edit field metadata' : 'Add a field'}</Typography><Stack spacing={1.5}>
        <TextField required label="Field ID" disabled={isExisting} value={draft.field_id} onChange={(e) => setDraft({ ...draft, field_id: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_') })} placeholder="annual_revenue" />
        <TextField required label="Display label" value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} />
        <FormControl size="small"><InputLabel>Data type</InputLabel><Select label="Data type" value={draft.data_type} onChange={(e) => setType(e.target.value as FieldDataType)}>{(['string', 'number', 'integer', 'boolean', 'date'] as FieldDataType[]).map((type) => <MenuItem key={type} value={type}>{type}</MenuItem>)}</Select></FormControl>
        <TextField label="Default value" value={draft.default_value} onChange={(e) => setDraft({ ...draft, default_value: e.target.value })} />
        <TextField label="Description / business meaning" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
        <TextField label="Allowed values (comma-separated; blank allows free entry)" value={draft.allowed_values} onChange={(e) => setDraft({ ...draft, allowed_values: e.target.value })} />
        <TextField label="Allowed operators (comma-separated)" value={draft.allowed_operators} onChange={(e) => setDraft({ ...draft, allowed_operators: e.target.value })} />
        <Box sx={{ display: 'flex', alignItems: 'center' }}><Checkbox checked={draft.is_required} onChange={(e) => setDraft({ ...draft, is_required: e.target.checked })} />Required field</Box>
        <Button type="submit" variant="contained" disabled={saveState.isLoading} startIcon={<SaveIcon />}>{saveState.isLoading ? 'Saving…' : 'Save field metadata'}</Button>
      </Stack></Paper>
    </Box>
    <ConfirmDialog open={Boolean(deactivateId)} title={`Deactivate field ${deactivateId ?? ''}?`} message="Existing rules that reference this field may need updating." confirmLabel="Deactivate field" onCancel={() => setDeactivateId(null)} onConfirm={() => void deactivate()} />
  </Box>;
}
