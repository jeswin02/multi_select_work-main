import { useState, type FormEvent } from 'react';
import AddIcon from '@mui/icons-material/Add';
import DownloadIcon from '@mui/icons-material/Download';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { FORM_TYPES } from '../../constants/ruleflow';
import { useAppDispatch } from '../../store';
import {
  API_BASE_URL,
  useDisableRuleMutation,
  useDraftRuleWithAiMutation,
  useGetAiStatusQuery,
  useGetFieldsQuery,
  useGetMetaQuery,
  useGetRulesQuery,
  useGetTemplatesQuery,
  useSaveRuleMutation,
  useTestAiConnectivityMutation,
} from '../../store/api/ruleflowApi';
import { showToast } from '../../store/workspaceSlice';
import type { LogicNode, Rule, RuleInput } from '../../types/ruleflow';
import { extractErrorMessage } from '../../utils/logicUtils';
import { AiRuleAssistantCard } from './AiRuleAssistantCard';
import { RuleCatalogPanel } from './RuleCatalogPanel';
import { RuleDesignerForm } from './RuleDesignerForm';

const emptyRule = (): RuleInput => ({
  id: null,
  target_field: '',
  name: '',
  description: '',
  form_types: [...FORM_TYPES],
  template_codes: [],
  severity: 'error',
  enabled: true,
  logic: { applicability: null, expectation: { all: [] } },
  message: '',
  action: 'REJECT',
  priority: 100,
});

function hasCondition(node: LogicNode | null | undefined): boolean {
  if (!node || typeof node !== 'object') return false;
  if ('field' in node) return Boolean(node.field);
  if ('not' in node) return hasCondition(node.not);
  if ('all' in node && Array.isArray(node.all)) return node.all.some(hasCondition);
  if ('any' in node && Array.isArray(node.any)) return node.any.some(hasCondition);
  return false;
}

export function RuleBuilderPage() {
  const dispatch = useAppDispatch();
  const { data: rules = [], isLoading, isError } = useGetRulesQuery();
  const { data: meta } = useGetMetaQuery();
  const { data: templates = [] } = useGetTemplatesQuery();
  const { data: aiStatus } = useGetAiStatusQuery();
  useGetFieldsQuery();

  const [saveRule, saveState] = useSaveRuleMutation();
  const [draftWithAi, aiState] = useDraftRuleWithAiMutation();
  const [testAi, testState] = useTestAiConnectivityMutation();
  const [disableRule] = useDisableRuleMutation();

  const [draft, setDraft] = useState<RuleInput>(emptyRule);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [prompt, setPrompt] = useState('');
  const [aiModeLabel, setAiModeLabel] = useState('');
  const [assumptions, setAssumptions] = useState('');
  const [confirmDisableId, setConfirmDisableId] = useState<string | null>(null);
  const [generatingTemplate, setGeneratingTemplate] = useState<string | null>(null);

  const fields = meta?.fields ?? {};
  const formTypes = meta?.form_types?.length ? meta.form_types : FORM_TYPES;

  const notifyError = (error: unknown) =>
    dispatch(showToast({ message: extractErrorMessage(error), severity: 'error' }));

  const handleStartNew = () => {
    setDraft(emptyRule());
    setEditingId(null);
    setPrompt('');
    setAiModeLabel('');
    setAssumptions('');
  };

  const handleEdit = (rule: Rule) => {
    const normalized = rule.logic?.expectation
      ? rule.logic
      : { applicability: null, expectation: { not: rule.logic as unknown as LogicNode } };
    setEditingId(rule.id);
    setDraft({
      ...rule,
      template_codes: rule.template_codes ?? [],
      logic: normalized,
    });
    setPrompt('');
    setAiModeLabel('');
    setAssumptions('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGenerate = async () => {
    try {
      const result = await draftWithAi({
        prompt,
        target_field: null,
        form_types: draft.form_types.length > 0 ? draft.form_types : [...formTypes],
        template_codes: draft.template_codes ?? [],
        existing_rule: editingId ? draft : null,
      }).unwrap();

      const nextLogic = result.logic ?? { applicability: null, expectation: { all: [] } };
      setDraft((old) => ({
        ...old,
        ...result,
        id: editingId,
        target_field: result.target_field || old.target_field,
        template_codes: result.template_codes ?? old.template_codes ?? [],
        enabled: true,
        logic: nextLogic,
      }));
      setAiModeLabel(
        result.ai_mode === 'openai'
          ? 'Generated with OpenAI'
          : 'Generated with WHEN-THEN drafter',
      );
      setAssumptions(result.assumptions ?? '');
      dispatch(
        showToast({
          message: 'AI populated WHEN and THEN conditions below. Edit or save when ready.',
          severity: 'success',
        }),
      );
    } catch (error) {
      notifyError(error);
    }
  };

  const handleTestAi = async () => {
    try {
      const res = await testAi().unwrap();
      dispatch(
        showToast({
          message: `OpenAI connected (${res.model}, ${res.latency_ms}ms).`,
          severity: 'success',
        }),
      );
    } catch (error) {
      notifyError(error);
    }
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    if (!hasCondition(draft.logic.expectation)) {
      dispatch(
        showToast({
          message: 'Add at least one THEN expectation before saving.',
          severity: 'error',
        }),
      );
      return;
    }

    const payload: RuleInput = {
      ...draft,
      target_field: null,
      form_types: draft.form_types.length > 0 ? draft.form_types : [...formTypes],
    };

    try {
      const saved = await saveRule(payload).unwrap();
      setEditingId(saved.id);
      setDraft({ ...saved, template_codes: saved.template_codes ?? [], logic: saved.logic });
      dispatch(
        showToast({
          message: `Rule ${saved.id} saved as version ${saved.version}.`,
          severity: 'success',
        }),
      );
    } catch (error) {
      notifyError(error);
    }
  };

  const handleDisableConfirm = async () => {
    if (!confirmDisableId) return;
    try {
      await disableRule(confirmDisableId).unwrap();
      dispatch(showToast({ message: 'Rule disabled.', severity: 'success' }));
    } catch (error) {
      notifyError(error);
    } finally {
      setConfirmDisableId(null);
    }
  };

  const handleGenerateExcel = async (templateCode: string) => {
    setGeneratingTemplate(templateCode);
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/templates/${encodeURIComponent(templateCode)}/generate`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ apply_rules: true, context: {} }),
        },
      );
      if (!response.ok) {
        throw new Error(`Failed to generate ${templateCode} Excel (${response.status})`);
      }
      const blob = await response.blob();
      const disposition = response.headers.get('Content-Disposition') ?? '';
      const match = /filename="?([^";]+)"?/i.exec(disposition);
      const filename = match?.[1] ?? `${templateCode}_template.xlsx`;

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
          message: `Generated ${templateCode} Excel workbook using configured business rules.`,
          severity: 'success',
        }),
      );
    } catch (error) {
      notifyError(error);
    } finally {
      setGeneratingTemplate(null);
    }
  };

  return (
    <Box>
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: { xs: 'flex-start', sm: 'center' },
          flexDirection: { xs: 'column', sm: 'row' },
          gap: 1.5,
          mb: 2.5,
        }}
      >
        <Box>
          <Typography
            sx={{ fontSize: 10, letterSpacing: '1.3px', color: '#6982c7', fontWeight: 700 }}
          >
            BUSINESS RULE MANAGEMENT
          </Typography>
          <Typography variant="h2" sx={{ fontSize: 22, my: 0.5 }}>
            WHEN → THEN business rules
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Draft rules with AI or configure WHEN conditions and THEN expectations visually, then
            generate FM or MDM Excel templates.
          </Typography>
        </Box>

        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {templates.map((tpl) => {
            const busy = generatingTemplate === tpl.code;
            return (
              <Button
                key={tpl.id}
                variant="outlined"
                startIcon={
                  busy ? <CircularProgress size={15} color="inherit" /> : <DownloadIcon />
                }
                disabled={busy}
                onClick={() => void handleGenerateExcel(tpl.code)}
              >
                {busy ? 'Generating…' : `Generate ${tpl.code} Excel`}
              </Button>
            );
          })}
          <Button startIcon={<AddIcon />} variant="contained" onClick={handleStartNew}>
            New business rule
          </Button>
        </Stack>
      </Box>

      <AiRuleAssistantCard
        templates={templates}
        selectedTemplateCodes={draft.template_codes ?? []}
        prompt={prompt}
        aiStatus={aiStatus}
        aiModeLabel={aiModeLabel}
        assumptions={assumptions}
        isDrafting={aiState.isLoading}
        isTesting={testState.isLoading}
        onTemplateCodesChange={(template_codes) =>
          setDraft((old) => ({ ...old, template_codes }))
        }
        onPromptChange={setPrompt}
        onGenerate={() => void handleGenerate()}
        onTestConnectivity={() => void handleTestAi()}
      />

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: 'minmax(280px, 0.85fr) minmax(0, 1.85fr)' },
          gap: 2.25,
          alignItems: 'start',
        }}
      >
        <RuleCatalogPanel
          rules={rules}
          fields={fields}
          editingId={editingId}
          isLoading={isLoading}
          isError={isError}
          onEdit={handleEdit}
          onRequestDisable={setConfirmDisableId}
        />

        <RuleDesignerForm
          draft={draft}
          editingId={editingId}
          fields={fields}
          templates={templates}
          formTypes={formTypes}
          isSaving={saveState.isLoading}
          onDraftChange={setDraft}
          onSave={(event) => void handleSave(event)}
        />
      </Box>

      <ConfirmDialog
        open={Boolean(confirmDisableId)}
        title="Disable rule?"
        message="Existing submissions will retain their execution history."
        confirmLabel="Disable rule"
        onCancel={() => setConfirmDisableId(null)}
        onConfirm={() => void handleDisableConfirm()}
      />
    </Box>
  );
}
