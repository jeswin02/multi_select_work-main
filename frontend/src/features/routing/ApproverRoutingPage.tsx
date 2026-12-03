import { useEffect, useState, type FormEvent } from 'react';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Typography from '@mui/material/Typography';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { APPROVER_USERS, FORM_TYPES } from '../../constants/ruleflow';
import { useAppDispatch } from '../../store';
import {
  useDeleteApprovalPolicyMutation,
  useGetApprovalPoliciesQuery,
  useGetApproversQuery,
  useGetMetaQuery,
  useSaveApprovalPolicyMutation,
  useUpdateApproversMutation,
} from '../../store/api/ruleflowApi';
import { showToast } from '../../store/workspaceSlice';
import type { ApprovalPolicy, ApprovalPolicyInput } from '../../types/ruleflow';
import { extractErrorMessage } from '../../utils/logicUtils';
import { ApprovalPoliciesTable } from './ApprovalPoliciesTable';
import { ApprovalPolicyForm } from './ApprovalPolicyForm';
import { FallbackApproversCard } from './FallbackApproversCard';

const blankPolicy = (formType: string): ApprovalPolicyInput => ({
  id: null,
  name: '',
  form_type: formType,
  enabled: true,
  priority: 10,
  match_mode: 'ALL',
  conditions: [{ field: 'customer_type', op: 'eq', value: 'Z001' }],
  approvers: ['sarah.lee'],
});

export function ApproverRoutingPage() {
  const dispatch = useAppDispatch();
  const { data: meta } = useGetMetaQuery();
  const { data: policies = [], isError } = useGetApprovalPoliciesQuery();
  const { data: approvers = {} } = useGetApproversQuery();

  const [savePolicy, policyState] = useSaveApprovalPolicyMutation();
  const [deletePolicy] = useDeleteApprovalPolicyMutation();
  const [updateApprovers, routeState] = useUpdateApproversMutation();

  const formTypes = meta?.form_types?.length ? meta.form_types : FORM_TYPES;
  const defaultFormType = formTypes[0] ?? 'Customer Master Data';
  const approverUsers = meta?.demo_users?.length
    ? meta.demo_users.filter((u) => u.role === 'approver').map((u) => u.username)
    : APPROVER_USERS;

  const [draft, setDraft] = useState<ApprovalPolicyInput>(() => blankPolicy(defaultFormType));
  const [routeForm, setRouteForm] = useState(defaultFormType);
  const [routeUsers, setRouteUsers] = useState<string[]>([]);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  useEffect(() => {
    setRouteUsers(approvers[routeForm] ?? []);
  }, [approvers, routeForm]);

  const notifyError = (error: unknown) =>
    dispatch(showToast({ message: extractErrorMessage(error), severity: 'error' }));

  const handleSavePolicy = async (event: FormEvent) => {
    event.preventDefault();
    try {
      const conditions = draft.conditions.map((c) => {
        if (c.op === 'empty' || c.op === 'not_empty') {
          return { field: c.field, op: c.op };
        }
        if (c.op === 'in' || c.op === 'not_in') {
          const listValue = Array.isArray(c.value)
            ? c.value
            : String(c.value ?? '')
                .split(',')
                .map((v) => v.trim())
                .filter(Boolean);
          return { field: c.field, op: c.op, value: listValue };
        }
        return { field: c.field, op: c.op, value: c.value ?? '' };
      });

      await savePolicy({ ...draft, conditions }).unwrap();
      dispatch(showToast({ message: 'Conditional approval policy saved.', severity: 'success' }));
      setDraft(blankPolicy(defaultFormType));
    } catch (error) {
      notifyError(error);
    }
  };

  const handleEditPolicy = (policy: ApprovalPolicy) => {
    setDraft({
      id: policy.id,
      name: policy.name,
      form_type: policy.form_type,
      enabled: policy.enabled,
      priority: policy.priority,
      match_mode: policy.match_mode,
      conditions: policy.conditions.length
        ? policy.conditions
        : [{ field: 'customer_type', op: 'eq', value: 'Z001' }],
      approvers: policy.approvers,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveFallback = async () => {
    try {
      await updateApprovers({ form_type: routeForm, approvers: routeUsers }).unwrap();
      dispatch(showToast({ message: 'Default fallback approvers updated.', severity: 'success' }));
    } catch (error) {
      notifyError(error);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteId) return;
    try {
      await deletePolicy(deleteId).unwrap();
      dispatch(showToast({ message: 'Approval policy deleted.', severity: 'success' }));
      if (draft.id === deleteId) {
        setDraft(blankPolicy(defaultFormType));
      }
    } catch (error) {
      notifyError(error);
    } finally {
      setDeleteId(null);
    }
  };

  const fields = meta?.fields ?? {};

  return (
    <Box>
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: { xs: 'flex-start', md: 'center' },
          flexDirection: { xs: 'column', md: 'row' },
          gap: 1.5,
          mb: 2.5,
        }}
      >
        <Box>
          <Typography
            sx={{ fontSize: 10, letterSpacing: '1.3px', color: '#6982c7', fontWeight: 700 }}
          >
            WORKFLOW CONFIGURATION
          </Typography>
          <Typography variant="h2" sx={{ fontSize: 22, my: 0.5 }}>
            Conditional approver routing
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Define routing policies using any active form field. Policies run in ascending priority; the first matching policy wins.
          </Typography>
        </Box>
        <Chip
          label="Rule-based routing enabled"
          size="small"
          sx={{
            bgcolor: '#ecf8f2',
            color: '#25875b',
            border: '1px solid #d7f0e2',
            fontWeight: 700,
            fontSize: 11,
          }}
        />
      </Box>

      <ApprovalPolicyForm
        draft={draft}
        fields={fields}
        formTypes={formTypes}
        approverUsers={approverUsers}
        isEditing={Boolean(draft.id)}
        isSaving={policyState.isLoading}
        onDraftChange={setDraft}
        onReset={() => setDraft(blankPolicy(defaultFormType))}
        onSubmit={(event) => void handleSavePolicy(event)}
      />

      <ApprovalPoliciesTable
        policies={policies}
        fields={fields}
        isError={isError}
        onEdit={handleEditPolicy}
        onRequestDelete={setDeleteId}
      />

      <FallbackApproversCard
        formTypes={formTypes}
        approverUsers={approverUsers}
        routeForm={routeForm}
        routeUsers={routeUsers}
        isSaving={routeState.isLoading}
        onRouteFormChange={setRouteForm}
        onRouteUsersChange={setRouteUsers}
        onSave={() => void handleSaveFallback()}
      />

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Delete approval policy?"
        message="This routing policy will be removed. Existing submissions keep their assigned approvers."
        confirmLabel="Delete policy"
        onCancel={() => setDeleteId(null)}
        onConfirm={() => void handleDeleteConfirm()}
      />
    </Box>
  );
}
