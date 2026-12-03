import { useMemo, useState } from 'react';
import AssignmentTurnedInIcon from '@mui/icons-material/AssignmentTurnedIn';
import RefreshIcon from '@mui/icons-material/Refresh';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import { EmptyState } from '../../components/EmptyState';
import { StatusChip } from '../../components/StatusChip';
import { useAppDispatch, useAppSelector } from '../../store';
import {
  useApproveSubmissionMutation,
  useGetSubmissionsQuery,
  useRejectSubmissionMutation,
} from '../../store/api/ruleflowApi';
import { showToast } from '../../store/workspaceSlice';
import type { Submission } from '../../types/ruleflow';
import { extractErrorMessage } from '../../utils/logicUtils';
import { SubmissionDetailsDialog } from './SubmissionDetailsDialog';

export function SubmissionsPage() {
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector((s) => s.workspace.currentUser);
  const isApprover = currentUser !== 'business.user';
  const { data: submissions = [], isLoading, isError, refetch } = useGetSubmissionsQuery(currentUser);
  const [approve, approveState] = useApproveSubmissionMutation();
  const [reject, rejectState] = useRejectSubmissionMutation();
  const [selected, setSelected] = useState<Submission | null>(null);
  const busy = approveState.isLoading || rejectState.isLoading;

  const stats = useMemo(
    () => ({
      total: submissions.length,
      pending: submissions.filter((s) => s.status === 'Pending Approval').length,
      approved: submissions.filter((s) => s.status === 'Approved').length,
      rejected: submissions.filter((s) => s.status === 'Rejected').length,
    }),
    [submissions],
  );

  const decide = async (submission: Submission, kind: 'approve' | 'reject', comments: string) => {
    try {
      const action = kind === 'approve' ? approve : reject;
      await action({ id: submission.id, approver: currentUser, comments }).unwrap();
      dispatch(
        showToast({
          message: `Submission ${kind === 'approve' ? 'approved' : 'rejected'}.`,
          severity: 'success',
        }),
      );
      setSelected(null);
    } catch (error) {
      dispatch(showToast({ message: extractErrorMessage(error), severity: 'error' }));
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
            WORKFLOW MANAGEMENT
          </Typography>
          <Typography variant="h2" sx={{ fontSize: 22, my: 0.5 }}>
            {isApprover ? 'Requests awaiting your decision' : 'All submitted requests'}
          </Typography>
          <Typography color="text.secondary" variant="body2">
            {isApprover
              ? 'Review requests routed to your approver account.'
              : 'Track submission outcomes across the demo workspace.'}
          </Typography>
        </Box>
        <Button variant="outlined" startIcon={<RefreshIcon />} onClick={() => void refetch()}>
          Refresh records
        </Button>
      </Box>

      {isError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          Could not load submissions. Refresh to try again.
        </Alert>
      )}

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' },
          gap: 1.5,
          mb: 2.5,
        }}
      >
        {Object.entries({
          'Total records': stats.total,
          'Pending approval': stats.pending,
          Approved: stats.approved,
          Rejected: stats.rejected,
        }).map(([label, value]) => (
          <Paper key={label} sx={{ p: 2, borderRadius: '12px' }}>
            <Typography variant="caption" color="text.secondary">
              {label}
            </Typography>
            <Typography variant="h2" sx={{ mt: 0.5, fontSize: 24 }}>
              {value}
            </Typography>
          </Paper>
        ))}
      </Box>

      <Paper sx={{ borderRadius: '13px', overflow: 'hidden' }}>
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
              {isApprover ? 'Assigned to me' : 'Submission register'}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {submissions.length} record(s) visible for {currentUser.replace('.', ' ')}
            </Typography>
          </Box>
          <Chip
            size="small"
            label="Live data"
            sx={{ bgcolor: '#eef2ff', color: '#5873c9', fontWeight: 700, fontSize: 11 }}
          />
        </Box>

        {isLoading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
            <CircularProgress size={28} />
          </Box>
        ) : submissions.length === 0 ? (
          <EmptyState
            icon={<AssignmentTurnedInIcon sx={{ fontSize: 34 }} />}
            title="No submissions yet"
            description="Submit a request from the New submission page to see it here."
          />
        ) : (
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Reference</TableCell>
                  <TableCell>Customer type</TableCell>
                  <TableCell>Business model</TableCell>
                  <TableCell>Company code</TableCell>
                  <TableCell>Submitted</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right" />
                </TableRow>
              </TableHead>
              <TableBody>
                {submissions.map((s) => (
                  <TableRow key={s.id} hover>
                    <TableCell sx={{ fontWeight: 700 }}>{s.id}</TableCell>
                    <TableCell>{s.payload.customer_type}</TableCell>
                    <TableCell>{s.payload.business_model}</TableCell>
                    <TableCell>{s.payload.company_code || 'Not maintained'}</TableCell>
                    <TableCell>{new Date(s.created_at).toLocaleDateString()}</TableCell>
                    <TableCell>
                      <StatusChip value={s.status} />
                    </TableCell>
                    <TableCell align="right">
                      <Button size="small" variant="outlined" onClick={() => setSelected(s)}>
                        {s.status === 'Pending Approval' && isApprover ? 'Review' : 'Details'}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        )}
      </Paper>

      <SubmissionDetailsDialog
        submission={selected}
        currentUser={currentUser}
        isApprover={isApprover}
        busy={busy}
        onClose={() => setSelected(null)}
        onDecision={(submission, kind, comments) => void decide(submission, kind, comments)}
      />
    </Box>
  );
}
