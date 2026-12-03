import type { FormEvent } from 'react';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import GroupIcon from '@mui/icons-material/Group';
import SaveIcon from '@mui/icons-material/Save';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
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
import { MultiValuePicker } from '../../components/MultiValuePicker';
import { OP_LABELS } from '../../constants/ruleflow';
import type {
  ApprovalCondition,
  ApprovalPolicyInput,
  FieldMetadata,
  MatchMode,
  RuleOperator,
} from '../../types/ruleflow';

interface ApprovalPolicyFormProps {
  draft: ApprovalPolicyInput;
  fields: Record<string, FieldMetadata>;
  formTypes: readonly string[];
  approverUsers: readonly string[];
  isEditing: boolean;
  isSaving: boolean;
  onDraftChange: (updater: (current: ApprovalPolicyInput) => ApprovalPolicyInput) => void;
  onReset: () => void;
  onSubmit: (event: FormEvent) => void;
}

export function ApprovalPolicyForm({
  draft,
  fields,
  formTypes,
  approverUsers,
  isEditing,
  isSaving,
  onDraftChange,
  onReset,
  onSubmit,
}: ApprovalPolicyFormProps) {
  const updateCondition = (index: number, patch: Partial<ApprovalCondition>) => {
    onDraftChange((prev) => ({
      ...prev,
      conditions: prev.conditions.map((c, i) => (i === index ? { ...c, ...patch } : c)),
    }));
  };

  return (
    <Paper component="form" onSubmit={onSubmit} sx={{ p: 2.5, mb: 2.5, borderRadius: '13px' }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
        <Box>
          <Typography variant="h3" sx={{ fontSize: 16 }}>
            {isEditing ? 'Edit approval policy' : 'Create an approval policy'}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Route submissions using Customer Type, Business Model, Company Code, Sales Organization, Region / Province, or any custom field.
          </Typography>
        </Box>
        <GroupIcon sx={{ color: 'text.secondary' }} />
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' },
          gap: 1.5,
        }}
      >
        <TextField
          required
          size="small"
          label="Policy name"
          placeholder="e.g. Z001 customer approval"
          value={draft.name}
          onChange={(e) => onDraftChange((p) => ({ ...p, name: e.target.value }))}
        />

        <FormControl size="small" fullWidth>
          <InputLabel>Form type</InputLabel>
          <Select
            label="Form type"
            value={draft.form_type}
            onChange={(e) => onDraftChange((p) => ({ ...p, form_type: e.target.value }))}
          >
            {formTypes.map((ft) => (
              <MenuItem key={ft} value={ft}>
                {ft}
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        <FormControl size="small" fullWidth>
          <InputLabel>Condition matching</InputLabel>
          <Select
            label="Condition matching"
            value={draft.match_mode}
            onChange={(e) =>
              onDraftChange((p) => ({ ...p, match_mode: e.target.value as MatchMode }))
            }
          >
            <MenuItem value="ALL">ALL conditions (AND)</MenuItem>
            <MenuItem value="ANY">ANY condition (OR)</MenuItem>
          </Select>
        </FormControl>

        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
          <TextField
            size="small"
            type="number"
            label="Priority (lower runs first)"
            value={draft.priority}
            onChange={(e) =>
              onDraftChange((p) => ({ ...p, priority: Number(e.target.value) || 0 }))
            }
          />
          <FormControl size="small" fullWidth>
            <InputLabel>Status</InputLabel>
            <Select
              label="Status"
              value={draft.enabled ? 'true' : 'false'}
              onChange={(e) =>
                onDraftChange((p) => ({ ...p, enabled: e.target.value === 'true' }))
              }
            >
              <MenuItem value="true">Active</MenuItem>
              <MenuItem value="false">Disabled</MenuItem>
            </Select>
          </FormControl>
        </Box>
      </Box>

      <Box sx={{ mt: 2.5, mb: 1.25 }}>
        <Typography variant="subtitle2" fontWeight={700}>
          Routing conditions
        </Typography>
        <Typography variant="caption" color="text.secondary">
          Evaluated using the same condition engine as business rules.
        </Typography>
      </Box>

      <Stack spacing={1.5}>
        {draft.conditions.map((condition, index) => {
          const metaField = fields[condition.field];
          const ops: RuleOperator[] = metaField?.allowed_operators ?? [
            'eq',
            'neq',
            'empty',
            'not_empty',
          ];
          const noValue = condition.op === 'empty' || condition.op === 'not_empty';
          const multiValue = condition.op === 'in' || condition.op === 'not_in';
          const allowed = metaField?.allowed_values ?? [];

          return (
            <Paper variant="outlined" key={index} sx={{ p: 1.5, bgcolor: '#fafbfd' }}>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: {
                    xs: '1fr',
                    md: 'minmax(150px, 0.9fr) minmax(155px, 0.9fr) minmax(260px, 1.7fr) 36px',
                  },
                  gap: 1.25,
                  alignItems: 'center',
                }}
              >
                <FormControl size="small" fullWidth>
                  <InputLabel>Field</InputLabel>
                  <Select
                    label="Field"
                    value={condition.field}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      const nextOp = (fields[nextId]?.allowed_operators?.[0] ?? 'eq') as RuleOperator;
                      updateCondition(index, {
                        field: nextId,
                        op: nextOp,
                        value: nextOp === 'empty' || nextOp === 'not_empty' ? undefined : '',
                      });
                    }}
                  >
                    {Object.entries(fields).map(([id, field]) => (
                      <MenuItem key={id} value={id}>
                        {field.label || id}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>

                <FormControl size="small" fullWidth>
                  <InputLabel>Operator</InputLabel>
                  <Select
                    label="Operator"
                    value={condition.op}
                    onChange={(e) => {
                      const nextOp = e.target.value as RuleOperator;
                      const nextValue =
                        nextOp === 'empty' || nextOp === 'not_empty'
                          ? undefined
                          : nextOp === 'in' || nextOp === 'not_in'
                            ? Array.isArray(condition.value)
                              ? condition.value
                              : condition.value !== undefined && condition.value !== ''
                                ? [condition.value]
                                : []
                            : Array.isArray(condition.value)
                              ? (condition.value[0] ?? '')
                              : (condition.value ?? '');
                      updateCondition(index, { op: nextOp, value: nextValue });
                    }}
                  >
                    {ops.map((op) => (
                      <MenuItem key={op} value={op}>
                        {OP_LABELS[op] || op}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>

                <Box sx={{ minWidth: 0 }}>
                  {noValue ? (
                    <TextField
                      size="small"
                      fullWidth
                      disabled
                      label="Value"
                      value="Not required for this operator"
                    />
                  ) : multiValue ? (
                    <Box>
                      <Typography
                        variant="caption"
                        sx={{ display: 'block', mb: 0.5, color: '#526076', fontWeight: 600 }}
                      >
                        Values (select all that apply)
                      </Typography>
                      <MultiValuePicker
                        values={condition.value}
                        options={allowed}
                        onChange={(value) => updateCondition(index, { value })}
                      />
                    </Box>
                  ) : allowed.length > 0 ? (
                    <FormControl size="small" fullWidth>
                      <InputLabel>Value</InputLabel>
                      <Select
                        label="Value"
                        value={
                          condition.value !== undefined && condition.value !== null
                            ? String(condition.value)
                            : ''
                        }
                        onChange={(e) => updateCondition(index, { value: e.target.value })}
                      >
                        <MenuItem value="">Select value</MenuItem>
                        {allowed.map((val, idx) => (
                          <MenuItem key={`${idx}-${String(val)}`} value={String(val)}>
                            {String(val)}
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  ) : (
                    <TextField
                      size="small"
                      fullWidth
                      label="Value"
                      placeholder="Enter routing value"
                      value={
                        condition.value !== undefined && condition.value !== null
                          ? String(condition.value)
                          : ''
                      }
                      onChange={(e) => updateCondition(index, { value: e.target.value })}
                    />
                  )}
                </Box>

                {draft.conditions.length > 1 && (
                  <Tooltip title="Remove condition">
                    <IconButton
                      size="small"
                      color="error"
                      onClick={() =>
                        onDraftChange((p) => ({
                          ...p,
                          conditions: p.conditions.filter((_, j) => j !== index),
                        }))
                      }
                    >
                      <DeleteOutlineIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                )}
              </Box>
            </Paper>
          );
        })}
      </Stack>

      <Button
        size="small"
        variant="outlined"
        sx={{ mt: 1.25 }}
        startIcon={<AddIcon />}
        onClick={() =>
          onDraftChange((p) => ({
            ...p,
            conditions: [
              ...p.conditions,
              {
                field: Object.keys(fields)[0] ?? 'customer_type',
                op: 'eq',
                value: '',
              },
            ],
          }))
        }
      >
        Add another condition
      </Button>

      <Box sx={{ mt: 2.5, mb: 1 }}>
        <Typography variant="subtitle2" fontWeight={700}>
          Assign approver(s)
        </Typography>
        <Typography variant="caption" color="text.secondary">
          Every selected approver can view and action submissions matched to this policy.
        </Typography>
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' },
          gap: 1.25,
          mb: 2.25,
        }}
      >
        {approverUsers.map((username) => {
          const selected = draft.approvers.includes(username);
          const initials = username
            .split('.')
            .map((part) => part[0] ?? '')
            .join('')
            .slice(0, 2)
            .toUpperCase();

          return (
            <Paper
              key={username}
              variant="outlined"
              onClick={() =>
                onDraftChange((p) => ({
                  ...p,
                  approvers: selected
                    ? p.approvers.filter((u) => u !== username)
                    : [...p.approvers, username],
                }))
              }
              sx={{
                p: 1.25,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                borderColor: selected ? 'primary.main' : 'divider',
                bgcolor: selected ? '#f6f8ff' : 'background.paper',
              }}
            >
              <Checkbox size="small" checked={selected} sx={{ p: 0 }} />
              <Avatar
                sx={{
                  width: 28,
                  height: 28,
                  bgcolor: '#e8edff',
                  color: '#4264cb',
                  fontSize: 11,
                  fontWeight: 700,
                }}
              >
                {initials}
              </Avatar>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" fontWeight={700} noWrap>
                  {username.replace('.', ' ')}
                </Typography>
                <Typography variant="caption" color="text.secondary" noWrap display="block">
                  {username}
                </Typography>
              </Box>
            </Paper>
          );
        })}
      </Box>

      <Stack direction="row" spacing={1.25} justifyContent="flex-end">
        {isEditing && (
          <Button variant="outlined" color="inherit" onClick={onReset}>
            Cancel edit
          </Button>
        )}
        <Button type="submit" variant="contained" disabled={isSaving} startIcon={<SaveIcon />}>
          {isSaving ? 'Saving…' : isEditing ? 'Update routing policy' : 'Save conditional routing policy'}
        </Button>
      </Stack>
    </Paper>
  );
}
