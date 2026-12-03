import AccountTreeIcon from '@mui/icons-material/AccountTree';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import { EmptyState } from '../../components/EmptyState';
import { StatusChip } from '../../components/StatusChip';
import { OP_LABELS } from '../../constants/ruleflow';
import type { ApprovalPolicy, FieldMetadata } from '../../types/ruleflow';

interface ApprovalPoliciesTableProps {
  policies: ApprovalPolicy[];
  fields: Record<string, FieldMetadata>;
  isError: boolean;
  onEdit: (policy: ApprovalPolicy) => void;
  onRequestDelete: (policyId: string) => void;
}

export function ApprovalPoliciesTable({
  policies,
  fields,
  isError,
  onEdit,
  onRequestDelete,
}: ApprovalPoliciesTableProps) {
  return (
    <Paper sx={{ borderRadius: '13px', overflow: 'hidden', mb: 2.5 }}>
      <Box
        sx={{
          p: 2.25,
          borderBottom: '1px solid #edf0f5',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <Box>
          <Typography variant="h3" sx={{ fontSize: 15 }}>
            Configured conditional policies
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Lower priority number is evaluated first. First matching policy wins.
          </Typography>
        </Box>
        <Chip
          size="small"
          label={`${policies.length} ${policies.length === 1 ? 'policy' : 'policies'}`}
          sx={{ bgcolor: '#eef2ff', color: '#5873c9', fontWeight: 700, fontSize: 11 }}
        />
      </Box>

      {isError && (
        <Alert severity="error" sx={{ m: 2 }}>
          Could not load approval policies.
        </Alert>
      )}

      {policies.length === 0 ? (
        <EmptyState
          icon={<AccountTreeIcon sx={{ fontSize: 34 }} />}
          title="No conditional policies yet"
          description="Create a policy above. The form-type default route remains active as a fallback."
        />
      ) : (
        <Box sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Priority</TableCell>
                <TableCell>Policy</TableCell>
                <TableCell>Conditions</TableCell>
                <TableCell>Approvers</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {policies.map((policy) => (
                <TableRow key={policy.id} hover>
                  <TableCell sx={{ fontWeight: 700 }}>{policy.priority}</TableCell>
                  <TableCell>
                    <Typography variant="body2" fontWeight={700}>
                      {policy.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {policy.id} · {policy.form_type}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    {policy.conditions.map((c, idx) => (
                      <Typography key={`${c.field}-${idx}`} variant="caption" display="block">
                        <strong>{fields[c.field]?.label || c.field}</strong>{' '}
                        {OP_LABELS[c.op] || c.op}{' '}
                        {Array.isArray(c.value) ? c.value.join(', ') : String(c.value ?? '')}
                      </Typography>
                    ))}
                    <Typography variant="caption" color="text.secondary">
                      {policy.match_mode} match
                    </Typography>
                  </TableCell>
                  <TableCell>{policy.approvers.join(', ')}</TableCell>
                  <TableCell>
                    <StatusChip value={policy.enabled ? 'Active' : 'Disabled'} />
                  </TableCell>
                  <TableCell align="right">
                    <Stack direction="row" spacing={1} justifyContent="flex-end">
                      <Button size="small" onClick={() => onEdit(policy)}>
                        Edit
                      </Button>
                      <Button
                        size="small"
                        color="error"
                        onClick={() => onRequestDelete(policy.id)}
                      >
                        Delete
                      </Button>
                    </Stack>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      )}
    </Paper>
  );
}
