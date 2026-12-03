import { useEffect, useState, type FormEvent } from 'react';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import CheckIcon from '@mui/icons-material/Check';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import GroupIcon from '@mui/icons-material/Group';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import VerifiedUserIcon from '@mui/icons-material/VerifiedUser';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import FormControl from '@mui/material/FormControl';
import FormHelperText from '@mui/material/FormHelperText';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Select from '@mui/material/Select';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useNavigate } from 'react-router-dom';
import { BASE_FIELD_LABELS, FIELD_IDS, FORM_TYPES, INITIAL_FORM } from '../../constants/ruleflow';
import { useAppDispatch, useAppSelector } from '../../store';
import {
  useCreateSubmissionMutation,
  useGetApproversQuery,
  useGetHealthQuery,
  useGetMetaQuery,
  useGetRulesQuery,
  useValidateSubmissionMutation,
} from '../../store/api/ruleflowApi';
import { showToast } from '../../store/workspaceSlice';
import type { FieldMetadata, SubmissionPayload, ValidationResult } from '../../types/ruleflow';
import { extractErrorMessage, referencesField } from '../../utils/logicUtils';

export function NewSubmissionPage() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector((s) => s.workspace.currentUser);

  const { data: health, isError: isHealthError } = useGetHealthQuery();
  const { data: meta, isError: isMetaError } = useGetMetaQuery();
  const { data: rules = [] } = useGetRulesQuery();
  const { data: approvers = {} } = useGetApproversQuery();
  const [validateSubmission, { isLoading: isValidating }] = useValidateSubmissionMutation();
  const [createSubmission, { isLoading: isSubmitting }] = useCreateSubmissionMutation();

  const [form, setForm] = useState<SubmissionPayload>({ ...INITIAL_FORM });
  const [validation, setValidation] = useState<ValidationResult | null>(null);

  useEffect(() => {
    if (!meta?.fields) return;
    setForm((prev) => {
      const next: SubmissionPayload = { ...prev };
      Object.entries(meta.fields).forEach(([k, v]) => {
        if (!(k in next)) {
          next[k] = v.default_value ?? '';
        }
      });
      return next;
    });
  }, [meta]);

  const busy = isValidating || isSubmitting;
  const activeRules = rules.filter(
    (r) => r.enabled && (r.form_types || []).includes(FORM_TYPES[0] ?? 'Customer Master Data'),
  );

  const ruleTooltip = (fieldId: string): string => {
    const matching = rules.filter(
      (r) =>
        r.enabled &&
        (r.form_types || []).includes(form.form_type) &&
        ((r.target_field || 'requested_amount') === fieldId || referencesField(r.logic, fieldId)),
    );
    if (matching.length === 0) {
      return 'No active rule configured for this field and form type.';
    }
    return matching
      .map(
        (r) =>
          `${r.name} [${r.id}]\n` +
          `${r.description || 'No description'}\n` +
          `Applies when: ${
            r.logic?.applicability
              ? JSON.stringify(r.logic.applicability)
              : 'All submissions of selected form types'
          }\n` +
          `Must satisfy: ${JSON.stringify(r.logic?.expectation || r.logic)}\n` +
          `Outcome on failure: ${r.action} — ${r.message}\n` +
          `Priority: ${r.priority}`,
      )
      .join('\n\n');
  };

  const changeField = (key: string, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setValidation(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setValidation(null);
    try {
      const payload: SubmissionPayload = {
        ...form,
        form_type: FORM_TYPES[0] ?? 'Customer Master Data',
      };
      const check = await validateSubmission(payload).unwrap();
      setValidation(check);
      if (!check.valid) {
        dispatch(
          showToast({
            message: 'Validation failed. Review the highlighted rule results.',
            severity: 'error',
          }),
        );
        return;
      }
      const out = await createSubmission({ payload, submittedBy: currentUser }).unwrap();
      if (out.accepted) {
        dispatch(
          showToast({
            message: 'Submitted successfully and routed to approvers.',
            severity: 'success',
          }),
        );
        const resetForm: SubmissionPayload = { ...INITIAL_FORM };
        if (meta?.fields) {
          Object.entries(meta.fields).forEach(([k, v]) => {
            if (!(k in resetForm)) {
              resetForm[k] = v.default_value ?? '';
            }
          });
        }
        setForm(resetForm);
        navigate('/records');
      } else {
        setValidation(out.validation);
      }
    } catch (err) {
      dispatch(showToast({ message: extractErrorMessage(err), severity: 'error' }));
    }
  };

  const customFields: Array<[string, FieldMetadata]> = meta?.fields
    ? Object.entries(meta.fields).filter(([k]) => !FIELD_IDS.includes(k))
    : [];

  const renderFieldInput = (id: string, f: Partial<FieldMetadata>, isCustom: boolean) => {
    const label = f.label || BASE_FIELD_LABELS[id] || id;
    const rawValue = form[id] ?? f.default_value ?? '';
    const value = rawValue === null || rawValue === undefined ? '' : String(rawValue);
    const opts = f.allowed_values ?? [];
    const placeholder =
      id === 'sales_organization'
        ? 'Enter Sales Organization'
        : id === 'region_province'
          ? 'Enter region or province'
          : id === 'linked_sold_to'
            ? 'Enter existing Sold-To account'
            : isCustom && f.description
              ? f.description
              : `Enter ${label.toLowerCase()}`;

    return (
      <Box key={id}>
        <Tooltip
          title={<span style={{ whiteSpace: 'pre-line' }}>{ruleTooltip(id)}</span>}
          arrow
          placement="top-start"
        >
          <Box
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 0.5,
              mb: 0.75,
              cursor: 'help',
            }}
          >
            <Typography
              variant="caption"
              sx={{
                fontWeight: 600,
                color: '#354258',
                textDecoration: 'underline dotted rgba(91, 108, 133, 0.55)',
                textUnderlineOffset: '3px',
              }}
            >
              {label}
              {f.is_required ? ' *' : ''}
            </Typography>
            <InfoOutlinedIcon sx={{ fontSize: 13, color: '#64748b' }} />
          </Box>
        </Tooltip>

        {opts.length > 0 ? (
          <FormControl size="small" fullWidth required={Boolean(f.is_required)}>
            <Select
              displayEmpty
              value={value}
              onChange={(e) => changeField(id, e.target.value)}
            >
              <MenuItem value="">Select {label}</MenuItem>
              {opts.map((opt, idx) => (
                <MenuItem key={`${id}-${idx}`} value={String(opt)}>
                  {String(opt)}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        ) : (
          <TextField
            size="small"
            fullWidth
            required={Boolean(f.is_required)}
            type={f.type === 'number' || f.type === 'integer' ? 'number' : f.type === 'date' ? 'date' : 'text'}
            value={value}
            onChange={(e) => changeField(id, e.target.value)}
            placeholder={placeholder}
          />
        )}

        <FormHelperText sx={{ mx: 0, fontSize: 10 }}>
          {f.description || (isCustom ? 'Added dynamically in Field Management.' : '')}
        </FormHelperText>
      </Box>
    );
  };

  return (
    <Box>
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: { xs: 'flex-start', md: 'center' },
          flexDirection: { xs: 'column', md: 'row' },
          gap: 1.5,
          mb: 2.75,
        }}
      >
        <Box>
          <Typography sx={{ fontSize: 10, letterSpacing: '1.3px', color: '#6982c7', fontWeight: 700 }}>
            CUSTOMER MASTER DATA
          </Typography>
          <Typography variant="h2" sx={{ fontSize: 22, my: 0.5 }}>
            Create a customer master-data request
          </Typography>
          <Typography sx={{ fontSize: 12.5, color: '#7b8799' }}>
            Complete the available business fields. Each field is selected independently from its configured master values; published business rules validate cross-field combinations.
          </Typography>
        </Box>
        <Chip
          label={
            isHealthError
              ? 'Rules engine offline'
              : health?.status === 'ok'
                ? 'Rules engine online'
                : 'Connecting…'
          }
          size="small"
          sx={{
            bgcolor: isHealthError ? '#fff0f0' : '#ecf8f2',
            color: isHealthError ? '#c34f54' : '#25875b',
            border: isHealthError ? '1px solid #f2d5d5' : '1px solid #d7f0e2',
            fontWeight: 700,
            fontSize: 11,
          }}
        />
      </Box>

      {isMetaError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          Unable to load form field metadata from the backend API. Verify the backend server is running.
        </Alert>
      )}

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1.45fr) minmax(300px, 0.85fr)' },
          gap: 2.25,
          alignItems: 'start',
        }}
      >
        <Paper sx={{ p: 2.75, borderRadius: '13px' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2.5 }}>
            <Box>
              <Typography variant="h3" sx={{ fontSize: 15 }}>
                Customer details
              </Typography>
              <Typography sx={{ fontSize: 11, color: '#8a95a6', mt: 0.5 }}>
                Fields marked with * are required. All configured fields are available. Business rules determine whether the selected combination is valid.
              </Typography>
            </Box>
            <Typography sx={{ fontSize: 9, color: '#99a4b4', letterSpacing: 1, fontWeight: 700 }}>
              CUSTOMER MASTER FIELDS
            </Typography>
          </Box>

          <Box component="form" onSubmit={handleSubmit}>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                gap: 2,
              }}
            >
              {FIELD_IDS.map((id) => renderFieldInput(id, meta?.fields?.[id] ?? {}, false))}
              {customFields.map(([id, fieldMeta]) => renderFieldInput(id, fieldMeta, true))}
            </Box>

            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderTop: '1px solid #eef1f5',
                mt: 3,
                pt: 2,
                gap: 1.5,
                flexWrap: 'wrap',
              }}
            >
              <Typography sx={{ display: 'flex', alignItems: 'center', gap: 0.75, color: '#7c899c', fontSize: 11 }}>
                <VerifiedUserIcon sx={{ fontSize: 15 }} />
                Validated against published business rules
              </Typography>
              <Button
                type="submit"
                variant="contained"
                disabled={busy}
                endIcon={<ArrowForwardIcon />}
              >
                {busy ? 'Validating…' : 'Validate & submit'}
              </Button>
            </Box>
          </Box>
        </Paper>

        <Stack spacing={1.75}>
          <Paper sx={{ p: 2.5, borderRadius: '13px' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1.5 }}>
              <Box>
                <Typography variant="h3" sx={{ fontSize: 14, display: 'flex', alignItems: 'center', gap: 0.75 }}>
                  <AutoAwesomeIcon sx={{ fontSize: 17, color: '#4268db' }} />
                  Live rule evaluation
                </Typography>
                <Typography sx={{ fontSize: 11, color: '#8a95a6', mt: 0.25 }}>
                  Rules configured for Customer Master Data
                </Typography>
              </Box>
              <Chip
                size="small"
                label={`${activeRules.length} active`}
                sx={{ bgcolor: '#eef2ff', color: '#5873c9', fontWeight: 700, fontSize: 10 }}
              />
            </Box>

            <Stack>
              {activeRules.map((r) => (
                <Box
                  key={r.id}
                  sx={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 1.25,
                    py: 1.35,
                    borderBottom: '1px solid #f0f2f6',
                  }}
                >
                  <Box
                    sx={{
                      width: 7,
                      height: 7,
                      borderRadius: '50%',
                      mt: 0.6,
                      flexShrink: 0,
                      bgcolor: r.action === 'REVIEW' ? '#e3a54a' : '#6384eb',
                    }}
                  />
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#3d4a60' }}>
                      {r.name}
                    </Typography>
                    <Typography sx={{ fontSize: 10, color: '#97a1af', mt: 0.35 }}>
                      {r.id} · {r.description}
                    </Typography>
                  </Box>
                  <Chip
                    size="small"
                    label={
                      ('all' in (r.logic?.expectation ?? {}) &&
                        Array.isArray((r.logic.expectation as { all?: unknown[] }).all) &&
                        (r.logic.expectation as { all: unknown[] }).all.length > 1) ||
                      'any' in (r.logic?.expectation ?? {})
                        ? 'Complex'
                        : 'Simple'
                    }
                    sx={{ height: 20, fontSize: 9, bgcolor: '#f5f6f9', color: '#8591a4' }}
                  />
                </Box>
              ))}
            </Stack>

            <Button
              size="small"
              endIcon={<ArrowForwardIcon />}
              onClick={() => navigate('/rules')}
              sx={{ mt: 1.5, px: 0 }}
            >
              Manage business rules
            </Button>
          </Paper>

          <Paper sx={{ p: 2.5, borderRadius: '13px', display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <Box
              sx={{
                width: 37,
                height: 37,
                display: 'grid',
                placeItems: 'center',
                bgcolor: '#f0f3ff',
                color: '#5874d4',
                borderRadius: '9px',
              }}
            >
              <GroupIcon fontSize="small" />
            </Box>
            <Box sx={{ flex: 1 }}>
              <Typography sx={{ fontSize: 12, fontWeight: 700 }}>Approval route</Typography>
              <Typography sx={{ fontSize: 11, color: '#53627a', my: 0.25 }}>
                {(approvers[FORM_TYPES[0] ?? 'Customer Master Data'] || []).join(' → ') ||
                  'No approver configured'}
              </Typography>
              <Typography sx={{ fontSize: 10, color: '#98a2b0' }}>
                Based on Customer Master Data workflow
              </Typography>
            </Box>
            <IconButton onClick={() => navigate('/routing')} size="small">
              <ArrowForwardIcon fontSize="small" />
            </IconButton>
          </Paper>
        </Stack>
      </Box>

      {validation && (
        <Paper
          sx={{
            mt: 2.25,
            p: 2.5,
            borderRadius: '13px',
            borderColor: validation.valid ? '#cdebd9' : '#f2d5d5',
          }}
        >
          <Box sx={{ display: 'flex', gap: 1.25, alignItems: 'center' }}>
            {validation.valid ? (
              <CheckCircleOutlineIcon sx={{ color: '#2b9a68' }} />
            ) : (
              <ErrorOutlineIcon sx={{ color: '#d45d60' }} />
            )}
            <Box>
              <Typography variant="h3" sx={{ fontSize: 14 }}>
                {validation.valid ? 'Validation passed' : 'Validation requires attention'}
              </Typography>
              <Typography sx={{ fontSize: 11, color: '#8390a1' }}>
                {validation.valid
                  ? 'All blocking rules passed. The request can proceed.'
                  : 'One or more applicable business expectations were not satisfied. Correct the fields and resubmit.'}
              </Typography>
            </Box>
          </Box>

          <Stack sx={{ mt: 1.5 }}>
            {[...(validation.errors || []), ...(validation.reviews || [])].map((item, idx) => (
              <Box
                key={`${item.rule_id}-${idx}`}
                sx={{
                  display: 'flex',
                  gap: 1.25,
                  py: 1,
                  borderTop: '1px solid #f0f2f5',
                  alignItems: 'flex-start',
                }}
              >
                <Chip
                  size="small"
                  label={item.action}
                  sx={{
                    height: 20,
                    fontSize: 9,
                    fontWeight: 700,
                    bgcolor: item.action === 'REVIEW' ? '#fff6e9' : '#fff0f0',
                    color: item.action === 'REVIEW' ? '#b47b24' : '#c34d54',
                  }}
                />
                <Box>
                  <Typography sx={{ fontSize: 11, fontWeight: 700 }}>{item.rule_name}</Typography>
                  <Typography sx={{ fontSize: 11, color: '#818da0' }}>{item.message}</Typography>
                </Box>
              </Box>
            ))}

            {(validation.errors || []).length === 0 && (validation.reviews || []).length === 0 && (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, color: '#27865a', fontSize: 12, pt: 1 }}>
                <CheckIcon fontSize="small" />
                No rule violations found.
              </Box>
            )}
          </Stack>

          <Box
            sx={{
              borderTop: '1px solid #edf0f5',
              mt: 1.5,
              pt: 1.25,
              display: 'flex',
              flexWrap: 'wrap',
              gap: 1,
              alignItems: 'center',
            }}
          >
            <Typography sx={{ fontSize: 10, fontWeight: 700, color: '#7d899a', mr: 0.5 }}>
              Execution trace
            </Typography>
            {(validation.executed_rules || []).map((trace) => {
              const isNa = trace.status === 'NOT_APPLICABLE';
              const isPass = trace.passed;
              return (
                <Chip
                  key={trace.rule_id}
                  size="small"
                  label={`${isNa ? '—' : isPass ? '✓' : '!'} ${trace.rule_id} · ${trace.rule_name} · ${trace.status || (isPass ? 'PASS' : 'FAIL')}`}
                  sx={{
                    height: 24,
                    fontSize: 10,
                    bgcolor: isNa ? '#f1f4f8' : isPass ? '#edf8f2' : '#fff0f0',
                    color: isNa ? '#64748b' : isPass ? '#28835b' : '#bd5659',
                  }}
                />
              );
            })}
          </Box>
        </Paper>
      )}
    </Box>
  );
}
