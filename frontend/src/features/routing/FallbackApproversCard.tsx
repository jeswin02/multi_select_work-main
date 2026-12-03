import SaveIcon from '@mui/icons-material/Save';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Select from '@mui/material/Select';
import Typography from '@mui/material/Typography';

interface FallbackApproversCardProps {
  formTypes: readonly string[];
  approverUsers: readonly string[];
  routeForm: string;
  routeUsers: string[];
  isSaving: boolean;
  onRouteFormChange: (formType: string) => void;
  onRouteUsersChange: (users: string[]) => void;
  onSave: () => void;
}

export function FallbackApproversCard({
  formTypes,
  approverUsers,
  routeForm,
  routeUsers,
  isSaving,
  onRouteFormChange,
  onRouteUsersChange,
  onSave,
}: FallbackApproversCardProps) {
  return (
    <Paper sx={{ p: 2.5, borderRadius: '13px' }}>
      <Typography variant="h3" sx={{ fontSize: 15, mb: 0.5 }}>
        Default fallback approvers
      </Typography>
      <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 2 }}>
        Used only when no enabled conditional policy matches this form type.
      </Typography>

      <FormControl size="small" sx={{ minWidth: 260, mb: 2 }}>
        <InputLabel>Form type</InputLabel>
        <Select
          label="Form type"
          value={routeForm}
          onChange={(e) => onRouteFormChange(e.target.value)}
        >
          {formTypes.map((ft) => (
            <MenuItem key={ft} value={ft}>
              {ft}
            </MenuItem>
          ))}
        </Select>
      </FormControl>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' },
          gap: 1.25,
          mb: 2,
        }}
      >
        {approverUsers.map((username) => {
          const selected = routeUsers.includes(username);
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
                onRouteUsersChange(
                  selected
                    ? routeUsers.filter((u) => u !== username)
                    : [...routeUsers, username],
                )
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

      <Button
        variant="outlined"
        startIcon={<SaveIcon />}
        disabled={isSaving}
        onClick={onSave}
      >
        {isSaving ? 'Saving…' : 'Save fallback approvers'}
      </Button>
    </Paper>
  );
}
