import { useState, type FormEvent } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useAppDispatch } from '../../store';
import {
  useDeactivateFieldMutation,
  useGetFieldsQuery,
  useGetMetaQuery,
  useSaveFieldMutation,
} from '../../store/api/ruleflowApi';
import { showToast } from '../../store/workspaceSlice';
import type { FieldMetadataInput } from '../../types/ruleflow';
import { extractErrorMessage } from '../../utils/logicUtils';
import { ConfiguredFieldsPanel } from './ConfiguredFieldsPanel';
import { blankFieldDraft, FieldMetadataForm, type FieldDraft } from './FieldMetadataForm';

export function FieldManagementPage() {
  const dispatch = useAppDispatch();
  const { data: meta, isLoading, isError } = useGetMetaQuery();
  const { data: fieldList = [] } = useGetFieldsQuery();
  const [saveField, saveState] = useSaveFieldMutation();
  const [deactivateField] = useDeactivateFieldMutation();

  const [draft, setDraft] = useState<FieldDraft>(blankFieldDraft);
  const [deactivateId, setDeactivateId] = useState<string | null>(null);

  const fields = meta?.fields ?? {};
  const isExisting = Boolean(draft.field_id && fields[draft.field_id]);

  const notifyError = (error: unknown) =>
    dispatch(showToast({ message: extractErrorMessage(error), severity: 'error' }));

  const handleEdit = (id: string) => {
    const field = fields[id];
    if (!field) return;
    setDraft({
      field_id: id,
      label: field.label,
      data_type: field.type,
      description: field.description ?? '',
      default_value: field.default_value === null || field.default_value === undefined ? '' : String(field.default_value),
      allowed_values: field.allowed_values.join(', '),
      allowed_operators: field.allowed_operators.join(','),
      is_required: field.is_required,
      is_active: true,
    });
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    const isNumeric = draft.data_type === 'number' || draft.data_type === 'integer';
    const defaultValue =
      draft.default_value === ''
        ? null
        : isNumeric
          ? Number(draft.default_value)
          : draft.default_value;

    const body: FieldMetadataInput = {
      ...draft,
      default_value: defaultValue,
      allowed_values: draft.allowed_values
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean),
      allowed_operators: draft.allowed_operators
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean),
    };

    try {
      await saveField(body).unwrap();
      dispatch(
        showToast({
          message: 'Field metadata saved and will be included in future AI prompts.',
          severity: 'success',
        }),
      );
      setDraft(blankFieldDraft());
    } catch (error) {
      notifyError(error);
    }
  };

  const handleDeactivateConfirm = async () => {
    if (!deactivateId) return;
    try {
      await deactivateField(deactivateId).unwrap();
      dispatch(showToast({ message: 'Field deactivated.', severity: 'success' }));
      if (draft.field_id === deactivateId) {
        setDraft(blankFieldDraft());
      }
    } catch (error) {
      notifyError(error);
    } finally {
      setDeactivateId(null);
    }
  };

  return (
    <Box>
      <Box sx={{ mb: 2.5 }}>
        <Typography
          sx={{ fontSize: 10, letterSpacing: '1.3px', color: '#6982c7', fontWeight: 700 }}
        >
          CONFIGURATION
        </Typography>
        <Typography variant="h2" sx={{ fontSize: 22, my: 0.5 }}>
          Manage form fields
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Add or edit fields used by the submission form, visual rule builder, AI Rule Assistant, and deterministic validation engine.
        </Typography>
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: 'minmax(280px, 0.9fr) minmax(0, 1.5fr)' },
          gap: 2.25,
          alignItems: 'start',
        }}
      >
        <ConfiguredFieldsPanel
          fields={fields}
          selectedFieldId={draft.field_id}
          activeCount={fieldList.length || Object.keys(fields).length}
          isLoading={isLoading}
          isError={isError}
          onAddNew={() => setDraft(blankFieldDraft())}
          onEdit={handleEdit}
          onRequestDeactivate={setDeactivateId}
        />

        <FieldMetadataForm
          draft={draft}
          isExisting={isExisting}
          isSaving={saveState.isLoading}
          supportedOperators={meta?.field_operators ?? []}
          onDraftChange={setDraft}
          onClear={() => setDraft(blankFieldDraft())}
          onSubmit={(event) => void handleSave(event)}
        />
      </Box>

      <ConfirmDialog
        open={Boolean(deactivateId)}
        title={`Deactivate field ${deactivateId ?? ''}?`}
        message="Existing rules that reference this field may need updating."
        confirmLabel="Deactivate field"
        onCancel={() => setDeactivateId(null)}
        onConfirm={() => void handleDeactivateConfirm()}
      />
    </Box>
  );
}
