import { useEffect, useState } from 'react';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import type { Submission } from '../../types/ruleflow';

interface SubmissionDetailsDialogProps {
  submission: Submission | null;
  currentUser: string;
  isApprover: boolean;
  busy: boolean;
  onClose: () => void;
  onDecision: (submission: Submission, kind: 'approve' | 'reject', comments: string) => void;
}

export function SubmissionDetailsDialog({
  submission,
  currentUser,
  isApprover,
  busy,
  onClose,
  onDecision,
}: SubmissionDetailsDialogProps) {
  const [comments, setComments] = useState('');

  useEffect(() => {
    setComments('');
  }, [submission?.id]);

  if (!submission) {
    return null;
  }

  const canAct =
    submission.status === 'Pending Approval' &&
    isApprover &&
    submission.assigned_approver.includes(currentUser);

  const handleClose = () => {
    setComments('');
    onClose();
  };

  return (
    <Dialog open={Boolean(submission)} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Box>
          <Typography sx={{ fontSize: 10, letterSpacing: '1.3px', color: '#6982c7', fontWeight: 700 }}>
            {submission.id}
          </Typography>
          <Typography variant="h3" sx={{ fontSize: 18, mt: 0.25 }}>
            Request details
          </Typography>
        </Box>
        <IconButton onClick={handleClose} size="small">
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 1.5,
            bgcolor: '#f7f8fb',
            p: 1.75,
            borderRadius: '9px',
          }}
        >
          {Object.entries(submission.payload).map(([key, val]) => (
            <Box key={key}>
              <Typography
                sx={{
                  fontSize: 10,
                  color: '#909bac',
                  textTransform: 'capitalize',
                  mb: 0.25,
                }}
              >
                {key.replace(/_/g, ' ')}
              </Typography>
              <Typography sx={{ fontSize: 12, fontWeight: 700 }}>
                {key === 'requested_amount'
                  ? `$${Number(val ?? 0).toLocaleString()}`
                  : String(val ?? '')}
              </Typography>
            </Box>
          ))}
        </Box>

        <Typography sx={{ fontSize: 12, fontWeight: 700, mt: 2.25, mb: 1 }}>
          Approval routing
        </Typography>
        <Box sx={{ p: 1.5, bgcolor: '#f5f7fa', borderRadius: '8px', fontSize: 11, color: '#68758a' }}>
          {submission.approval_routing?.policy_name || 'Legacy / form-type default route'} · Assigned to:{' '}
          {submission.assigned_approver.join(', ')}
        </Box>

        <Typography sx={{ fontSize: 12, fontWeight: 700, mt: 2.25, mb: 1 }}>
          Rule execution
        </Typography>
        <Stack>
          {submission.validation.executed_rules.map((trace) => {
            const isNa = trace.status === 'NOT_APPLICABLE';
            const isPass = trace.passed;
            return (
              <Box
                key={trace.rule_id}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1.25,
                  py: 1,
                  borderBottom: '1px solid #f0f2f5',
                }}
              >
                <Chip
                  size="small"
                  label={trace.status || (isPass ? 'Passed' : 'Failed')}
                  sx={{
                    height: 22,
                    fontSize: 10,
                    bgcolor: isNa ? '#f1f4f8' : isPass ? '#edf8f2' : '#fff0f0',
                    color: isNa ? '#64748b' : isPass ? '#28835b' : '#bd5659',
                  }}
                />
                <Typography sx={{ fontSize: 11, fontWeight: 700, flex: 1 }}>
                  {trace.rule_name}
                </Typography>
                <Typography sx={{ fontSize: 10, color: '#929cac' }}>
                  {trace.rule_id} · v{trace.version}
                </Typography>
              </Box>
            );
          })}
        </Stack>

        {canAct && (
          <Box sx={{ mt: 2 }}>
            <TextField
              fullWidth
              multiline
              minRows={3}
              label="Decision comments"
              placeholder="Add an optional approval note…"
              value={comments}
              onChange={(e) => setComments(e.target.value)}
            />
          </Box>
        )}

        {submission.status !== 'Pending Approval' && (
          <Box sx={{ mt: 2, p: 1.5, bgcolor: '#f5f7fa', borderRadius: '8px', fontSize: 11, color: '#68758a' }}>
            {submission.status}
            {submission.decision_by ? ` by ${submission.decision_by}` : ''}
            {submission.comments ? ` — ${submission.comments}` : ''}
          </Box>
        )}
      </DialogContent>

      {canAct && (
        <DialogActions sx={{ px: 3, py: 1.75 }}>
          <Button
            color="error"
            variant="outlined"
            disabled={busy}
            onClick={() => onDecision(submission, 'reject', comments)}
          >
            Reject
          </Button>
          <Button
            variant="contained"
            disabled={busy}
            endIcon={<CheckIcon />}
            onClick={() => onDecision(submission, 'approve', comments)}
          >
            Approve
          </Button>
        </DialogActions>
      )}
    </Dialog>
  );
}
