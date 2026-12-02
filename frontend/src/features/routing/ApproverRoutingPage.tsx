import { useEffect, useState } from 'react';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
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
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { StatusChip } from '../../components/StatusChip';
import { APPROVER_USERS, FORM_TYPES } from '../../constants/ruleflow';
import { useAppDispatch } from '../../store';
import { useDeleteApprovalPolicyMutation, useGetApproversQuery, useGetApprovalPoliciesQuery, useGetMetaQuery, useSaveApprovalPolicyMutation, useUpdateApproversMutation } from '../../store/api/ruleflowApi';
import { showToast } from '../../store/workspaceSlice';
import type { ApprovalCondition, ApprovalPolicyInput, RuleOperator } from '../../types/ruleflow';
import { extractErrorMessage } from '../../utils/logicUtils';

const blankPolicy = (formType: string): ApprovalPolicyInput => ({ name: '', form_type: formType, enabled: true, priority: 10, match_mode: 'ALL', conditions: [{ field: 'customer_type', op: 'eq', value: 'Z001' }], approvers: ['sarah.lee'] });

export function ApproverRoutingPage() {
  const dispatch = useAppDispatch();
  const { data: meta } = useGetMetaQuery();
  const { data: policies = [], isError } = useGetApprovalPoliciesQuery();
  const { data: approvers = {} } = useGetApproversQuery();
  const [savePolicy, policyState] = useSaveApprovalPolicyMutation();
  const [deletePolicy] = useDeleteApprovalPolicyMutation();
  const [updateApprovers, routeState] = useUpdateApproversMutation();
  const formType = FORM_TYPES[0] ?? 'Customer Master Data';
  const [draft, setDraft] = useState<ApprovalPolicyInput>(blankPolicy(formType));
  const [routeForm, setRouteForm] = useState(formType);
  const [routeUsers, setRouteUsers] = useState<string[]>([]);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  useEffect(() => { setRouteUsers(approvers[routeForm] ?? []); }, [approvers, routeForm]);
  const updateCondition = (index: number, patch: Partial<ApprovalCondition>) => setDraft((p) => ({ ...p, conditions: p.conditions.map((c, i) => i === index ? { ...c, ...patch } : c) }));
  const fail = (error: unknown) => dispatch(showToast({ message: extractErrorMessage(error), severity: 'error' }));
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const conditions = draft.conditions.map((c) => c.op === 'empty' || c.op === 'not_empty' ? { field: c.field, op: c.op } : { ...c, value: c.op === 'in' || c.op === 'not_in' ? (Array.isArray(c.value) ? c.value : String(c.value ?? '').split(',').map((v) => v.trim()).filter(Boolean)) : c.value });
      await savePolicy({ ...draft, conditions }).unwrap();
      dispatch(showToast({ message: 'Conditional approval policy saved.', severity: 'success' }));
      setDraft(blankPolicy(formType));
    } catch (error) { fail(error); }
  };
  const saveFallback = async () => {
    try { await updateApprovers({ form_type: routeForm, approvers: routeUsers }).unwrap(); dispatch(showToast({ message: 'Default fallback approvers updated.', severity: 'success' })); }
    catch (error) { fail(error); }
  };
  const remove = async () => {
    if (!deleteId) return;
    try { await deletePolicy(deleteId).unwrap(); dispatch(showToast({ message: 'Approval policy deleted.', severity: 'success' })); }
    catch (error) { fail(error); }
    setDeleteId(null);
  };
  const fields = meta?.fields ?? {};

  return <Box>
    <Box sx={{ mb: 2.5 }}><Typography variant="h2" sx={{ fontSize: 22 }}>Conditional approver routing</Typography><Typography color="text.secondary">Policies run in priority order. The first matching policy assigns the approvers.</Typography></Box>
    <Paper component="form" onSubmit={(e: React.FormEvent) => void save(e)} sx={{ p: 2.5, mb: 2.5, borderRadius: '13px' }}><Typography variant="h3" sx={{ mb: 2 }}>Create an approval policy</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' }, gap: 1.5 }}><TextField required label="Policy name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /><FormControl size="small"><InputLabel>Form type</InputLabel><Select label="Form type" value={draft.form_type} onChange={(e) => setDraft({ ...draft, form_type: e.target.value })}>{FORM_TYPES.map((f) => <MenuItem key={f} value={f}>{f}</MenuItem>)}</Select></FormControl><FormControl size="small"><InputLabel>Condition matching</InputLabel><Select label="Condition matching" value={draft.match_mode} onChange={(e) => setDraft({ ...draft, match_mode: e.target.value as 'ALL' | 'ANY' })}><MenuItem value="ALL">ALL conditions (AND)</MenuItem><MenuItem value="ANY">ANY condition (OR)</MenuItem></Select></FormControl><TextField type="number" label="Priority (lower runs first)" value={draft.priority} onChange={(e) => setDraft({ ...draft, priority: Number(e.target.value) })} /></Box>
      <Typography sx={{ mt: 2, mb: 1 }} fontWeight={700}>Routing conditions</Typography><Stack spacing={1.5}>{draft.conditions.map((condition, i) => { const metaField = fields[condition.field]; const ops = metaField?.allowed_operators ?? ['eq', 'neq', 'empty', 'not_empty']; return <Paper variant="outlined" key={i} sx={{ p: 1.5 }}><Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr 1.2fr auto' }, gap: 1.25, alignItems: 'center' }}><FormControl size="small"><InputLabel>Field</InputLabel><Select label="Field" value={condition.field} onChange={(e) => { const id = e.target.value; updateCondition(i, { field: id, op: (fields[id]?.allowed_operators?.[0] ?? 'eq') as RuleOperator, value: '' }); }}>{Object.entries(fields).map(([id, f]) => <MenuItem key={id} value={id}>{f.label || id}</MenuItem>)}</Select></FormControl><FormControl size="small"><InputLabel>Operator</InputLabel><Select label="Operator" value={condition.op} onChange={(e) => { const op = e.target.value as RuleOperator; const value = op === 'empty' || op === 'not_empty' ? undefined : op === 'in' || op === 'not_in' ? (Array.isArray(condition.value) ? condition.value : condition.value ? [condition.value] : []) : Array.isArray(condition.value) ? condition.value[0] ?? '' : condition.value ?? ''; updateCondition(i, { op, value }); }}>{ops.map((op) => <MenuItem key={op} value={op}>{op}</MenuItem>)}</Select></FormControl>{condition.op === 'empty' || condition.op === 'not_empty' ? <TextField size="small" disabled value="No value required" /> : metaField?.allowed_values?.length ? <FormControl size="small"><InputLabel>Value</InputLabel><Select multiple={condition.op === 'in' || condition.op === 'not_in'} label="Value" value={condition.value ?? (condition.op === 'in' || condition.op === 'not_in' ? [] : '')} onChange={(e) => updateCondition(i, { value: e.target.value as string | string[] })}>{metaField.allowed_values.map((v) => <MenuItem key={String(v)} value={v}>{String(v)}</MenuItem>)}</Select></FormControl> : <TextField size="small" label="Value" value={Array.isArray(condition.value) ? condition.value.join(', ') : condition.value ?? ''} onChange={(e) => updateCondition(i, { value: condition.op === 'in' || condition.op === 'not_in' ? e.target.value.split(',').map((v) => v.trim()).filter(Boolean) : e.target.value })} />}{draft.conditions.length > 1 && <Button color="error" onClick={() => setDraft({ ...draft, conditions: draft.conditions.filter((_, j) => i !== j) })}><DeleteOutlineIcon /></Button>}</Box></Paper>; })}</Stack>
      <Button sx={{ mt: 1 }} startIcon={<AddIcon />} onClick={() => setDraft({ ...draft, conditions: [...draft.conditions, { field: Object.keys(fields)[0] ?? 'customer_type', op: 'eq', value: '' }] })}>Add another condition</Button>
      <Typography sx={{ mt: 2 }} fontWeight={700}>Assign approvers</Typography><Stack direction="row" flexWrap="wrap">{APPROVER_USERS.map((user) => <Box key={user} sx={{ display: 'flex', alignItems: 'center', mr: 2 }}><Checkbox checked={draft.approvers.includes(user)} onChange={(e) => setDraft({ ...draft, approvers: e.target.checked ? [...draft.approvers, user] : draft.approvers.filter((u) => u !== user) })} />{user}</Box>)}</Stack>
      <Button type="submit" variant="contained" disabled={policyState.isLoading} sx={{ mt: 1 }} startIcon={<SaveIcon />}>Save conditional routing policy</Button>
    </Paper>
    <Paper sx={{ borderRadius: '13px', overflow: 'hidden', mb: 2.5 }}><Box sx={{ p: 2 }}><Typography variant="h3">Configured conditional policies</Typography><Typography variant="caption" color="text.secondary">Lower priority is evaluated first; first matching policy wins.</Typography></Box>{isError && <Typography color="error" sx={{ p: 2 }}>Could not load policies.</Typography>}<Box sx={{ overflowX: 'auto' }}><Table size="small"><TableHead><TableRow>{['Priority', 'Policy', 'Conditions', 'Approvers', 'Status', ''].map((h) => <TableCell key={h}>{h}</TableCell>)}</TableRow></TableHead><TableBody>{policies.map((p) => <TableRow key={p.id}><TableCell>{p.priority}</TableCell><TableCell>{p.name}<Typography variant="caption" display="block">{p.id}</Typography></TableCell><TableCell>{p.conditions.map((c, i) => <Typography key={`${c.field}-${i}`} variant="caption" display="block">{fields[c.field]?.label || c.field} {c.op} {Array.isArray(c.value) ? c.value.join(', ') : c.value ?? ''}</Typography>)}{p.match_mode} match</TableCell><TableCell>{p.approvers.join(', ')}</TableCell><TableCell><StatusChip value={p.enabled ? 'Active' : 'Disabled'} /></TableCell><TableCell><Button color="error" size="small" onClick={() => setDeleteId(p.id)}>Delete</Button></TableCell></TableRow>)}</TableBody></Table></Box></Paper>
    <Paper sx={{ p: 2.5, borderRadius: '13px' }}><Typography variant="h3" sx={{ mb: 1 }}>Default fallback approvers</Typography><Typography variant="caption" color="text.secondary">Used when no enabled conditional policy matches this form type.</Typography><FormControl size="small" sx={{ display: 'flex', mt: 2, maxWidth: 420 }}><InputLabel>Form type</InputLabel><Select label="Form type" value={routeForm} onChange={(e) => setRouteForm(e.target.value)}>{FORM_TYPES.map((f) => <MenuItem key={f} value={f}>{f}</MenuItem>)}</Select></FormControl><Stack direction="row" flexWrap="wrap" sx={{ my: 1 }}>{APPROVER_USERS.map((user) => <Box key={user} sx={{ display: 'flex', alignItems: 'center', mr: 2 }}><Checkbox checked={routeUsers.includes(user)} onChange={(e) => setRouteUsers(e.target.checked ? [...routeUsers, user] : routeUsers.filter((u) => u !== user))} />{user}</Box>)}</Stack><Button variant="outlined" startIcon={<SaveIcon />} disabled={routeState.isLoading} onClick={() => void saveFallback()}>Save fallback approvers</Button></Paper>
    <ConfirmDialog open={Boolean(deleteId)} title="Delete approval policy?" message="This routing policy will be removed." confirmLabel="Delete policy" onCancel={() => setDeleteId(null)} onConfirm={() => void remove()} />
  </Box>;
}
