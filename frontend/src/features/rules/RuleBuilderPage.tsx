import { useState } from 'react';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import AddIcon from '@mui/icons-material/Add';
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
import { RuleLogicEditor } from '../../components/RuleLogicEditor';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { FORM_TYPES } from '../../constants/ruleflow';
import { useAppDispatch } from '../../store';
import { useDisableRuleMutation, useDraftRuleWithAiMutation, useGetFieldsQuery, useGetMetaQuery, useGetRulesQuery, useSaveRuleMutation } from '../../store/api/ruleflowApi';
import { showToast } from '../../store/workspaceSlice';
import type { LogicNode, Rule, RuleInput } from '../../types/ruleflow';
import { extractErrorMessage } from '../../utils/logicUtils';

const emptyRule = (): RuleInput => ({ id: null, target_field: '', name: '', description: '', form_types: [], severity: 'error', enabled: true, logic: { applicability: null, expectation: { all: [] } }, message: '', action: 'REJECT', priority: 100 });

function hasCondition(node: LogicNode): boolean {
  if ('field' in node) return Boolean(node.field);
  if ('not' in node) return hasCondition(node.not);
  return ('all' in node ? node.all : node.any).some(hasCondition);
}

export function RuleBuilderPage() {
  const dispatch = useAppDispatch();
  const { data: rules = [], isLoading, isError } = useGetRulesQuery();
  const { data: meta } = useGetMetaQuery();
  useGetFieldsQuery();
  const [saveRule, saveState] = useSaveRuleMutation();
  const [draftWithAi, aiState] = useDraftRuleWithAiMutation();
  const [disableRule] = useDisableRuleMutation();
  const [draft, setDraft] = useState<RuleInput>(emptyRule());
  const [editing, setEditing] = useState<string | null>(null);
  const [prompt, setPrompt] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const fields = meta?.fields ?? {};
  const updateLogic = (patch: Partial<RuleInput['logic']>) => setDraft((old) => ({ ...old, logic: { ...old.logic, ...patch } }));
  const startNew = () => { setDraft(emptyRule()); setEditing(null); setPrompt(''); };
  const edit = (rule: Rule) => {
    setEditing(rule.id);
    const logic = rule.logic?.expectation ? rule.logic : { applicability: null, expectation: { not: rule.logic as unknown as LogicNode } };
    setDraft({ ...rule, logic });
    setPrompt('');
  };
  const notifyError = (error: unknown) => dispatch(showToast({ message: extractErrorMessage(error), severity: 'error' }));
  const generate = async () => {
    try {
      const result = await draftWithAi({ prompt, target_field: draft.target_field, form_types: draft.form_types, existing_rule: editing ? draft : null }).unwrap();
      setDraft((old) => ({ ...old, ...result, id: editing, target_field: result.target_field || old.target_field, enabled: true }));
      dispatch(showToast({ message: `Draft generated in ${result.ai_mode === 'openai' ? 'OpenAI' : 'demo'} mode. Review it before saving.`, severity: 'success' }));
    } catch (error) { notifyError(error); }
  };
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft.target_field || !draft.form_types.length || !hasCondition(draft.logic.expectation)) {
      dispatch(showToast({ message: 'Select a field and at least one form type, and add an expectation condition.', severity: 'error' })); return;
    }
    try {
      const saved = await saveRule(draft).unwrap();
      setEditing(saved.id); setDraft({ ...saved, logic: saved.logic });
      dispatch(showToast({ message: `Rule ${saved.id} saved as version ${saved.version}.`, severity: 'success' }));
    } catch (error) { notifyError(error); }
  };
  const deactivate = async () => {
    if (!confirmId) return;
    try { await disableRule(confirmId).unwrap(); dispatch(showToast({ message: 'Rule disabled.', severity: 'success' })); }
    catch (error) { notifyError(error); }
    setConfirmId(null);
  };

  return <Box>
    <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2.5 }}><Box><Typography variant="h2" sx={{ fontSize: 22 }}>Configure business rules</Typography><Typography color="text.secondary">Draft rules with AI, refine their conditions, then publish a version.</Typography></Box><Button startIcon={<AddIcon />} variant="contained" onClick={startNew}>New field rule</Button></Box>
    <Paper sx={{ p: 2.5, mb: 2.5, borderRadius: '13px' }}><Typography variant="h3" sx={{ mb: 1.5 }}><AutoAwesomeIcon sx={{ mr: 1, verticalAlign: 'middle' }} />AI Rule Assistant</Typography><Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 2fr auto' }, gap: 1.5, alignItems: 'start' }}><FormControl size="small"><InputLabel>Field to validate</InputLabel><Select label="Field to validate" value={draft.target_field} onChange={(e) => setDraft({ ...draft, target_field: e.target.value })}><MenuItem value="">Select a field</MenuItem>{Object.entries(fields).map(([id, f]) => <MenuItem key={id} value={id}>{f.label || id}</MenuItem>)}</Select></FormControl><TextField size="small" multiline minRows={2} label="Describe the rule" value={prompt} onChange={(e) => setPrompt(e.target.value)} /><Button disabled={aiState.isLoading || !prompt.trim() || !draft.target_field} onClick={() => void generate()} variant="contained">{aiState.isLoading ? 'Generating…' : 'Generate draft'}</Button></Box></Paper>
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(260px, .8fr) minmax(0, 2fr)' }, gap: 2 }}>
      <Paper sx={{ p: 2, borderRadius: '13px' }}><Typography variant="h3">Rule catalogue ({rules.length})</Typography>{isError && <Typography color="error">Could not load rules.</Typography>}{isLoading && <Typography>Loading…</Typography>}<Stack spacing={1.25} sx={{ mt: 1.5 }}>{rules.map((rule) => <Paper variant="outlined" key={rule.id} sx={{ p: 1.5 }}><Typography fontWeight={700}>{rule.name}</Typography><Typography variant="caption" color="text.secondary">{rule.id} · v{rule.version} · {rule.enabled ? 'Active' : 'Disabled'}</Typography><Typography variant="body2" sx={{ my: .75 }}>{rule.description}</Typography><Stack direction="row"><Button size="small" onClick={() => edit(rule)}>Edit</Button><Button size="small" color="error" disabled={!rule.enabled} onClick={() => setConfirmId(rule.id)}>Disable</Button></Stack></Paper>)}</Stack></Paper>
      <Paper component="form" onSubmit={(e: React.FormEvent) => void save(e)} sx={{ p: 2.5, borderRadius: '13px' }}><Typography variant="h3" sx={{ mb: 2 }}>{editing ? 'Edit field rule' : 'Rule designer'}</Typography><Stack spacing={1.5}>
        <FormControl size="small" fullWidth><InputLabel>Field to validate</InputLabel><Select required label="Field to validate" value={draft.target_field} onChange={(e) => setDraft({ ...draft, target_field: e.target.value })}><MenuItem value="">Select a field</MenuItem>{Object.entries(fields).map(([id, f]) => <MenuItem key={id} value={id}>{f.label || id}</MenuItem>)}</Select></FormControl>
        <TextField required label="Rule name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        <TextField label="Description" value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
        <Box><Typography variant="caption">Applicable form types</Typography>{FORM_TYPES.map((form) => <Box key={form} sx={{ display: 'flex', alignItems: 'center' }}><Checkbox checked={draft.form_types.includes(form)} onChange={(e) => setDraft({ ...draft, form_types: e.target.checked ? [...draft.form_types, form] : draft.form_types.filter((f) => f !== form) })} />{form}</Box>)}</Box>
        <Typography fontWeight={700}>Applicability (optional)</Typography>{draft.logic.applicability ? <><RuleLogicEditor value={draft.logic.applicability} fields={fields} preferredField="customer_type" onChange={(applicability) => updateLogic({ applicability })} /><Button size="small" onClick={() => updateLogic({ applicability: null })}>Apply to all selected form types</Button></> : <Button startIcon={<AddIcon />} onClick={() => updateLogic({ applicability: { all: [] } })}>Add applicability condition</Button>}
        <Typography fontWeight={700}>Business expectations</Typography><RuleLogicEditor value={draft.logic.expectation} fields={fields} preferredField={draft.target_field} onChange={(expectation) => updateLogic({ expectation })} />
        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}><FormControl size="small"><InputLabel>Failure action</InputLabel><Select label="Failure action" value={draft.action} onChange={(e) => setDraft({ ...draft, action: e.target.value })}><MenuItem value="REJECT">Reject submission</MenuItem><MenuItem value="REVIEW">Route for review</MenuItem></Select></FormControl><FormControl size="small"><InputLabel>Severity</InputLabel><Select label="Severity" value={draft.severity} onChange={(e) => setDraft({ ...draft, severity: e.target.value })}><MenuItem value="error">Blocking error</MenuItem><MenuItem value="warning">Warning</MenuItem></Select></FormControl><TextField required label="User-facing message" value={draft.message} onChange={(e) => setDraft({ ...draft, message: e.target.value })} /><TextField type="number" label="Priority (lower runs first)" value={draft.priority} onChange={(e) => setDraft({ ...draft, priority: Number(e.target.value) })} /></Box>
        <Button type="submit" variant="contained" disabled={saveState.isLoading}>{saveState.isLoading ? 'Saving…' : `Save ${editing ? 'rule version' : 'field rule'}`}</Button>
      </Stack></Paper>
    </Box><ConfirmDialog open={Boolean(confirmId)} title="Disable rule?" message="Existing submissions will retain their execution history." confirmLabel="Disable rule" onCancel={() => setConfirmId(null)} onConfirm={() => void deactivate()} />
  </Box>;
}
