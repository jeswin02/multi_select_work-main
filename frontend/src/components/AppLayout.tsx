import type { ReactNode } from 'react';
import AccountTreeIcon from '@mui/icons-material/AccountTree';
import AssignmentTurnedInIcon from '@mui/icons-material/AssignmentTurnedIn';
import GroupIcon from '@mui/icons-material/Group';
import NoteAddIcon from '@mui/icons-material/NoteAdd';
import RefreshIcon from '@mui/icons-material/Refresh';
import SettingsIcon from '@mui/icons-material/Settings';
import TableViewIcon from '@mui/icons-material/TableView';
import VerifiedUserIcon from '@mui/icons-material/VerifiedUser';
import Alert from '@mui/material/Alert';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { USERS } from '../constants/ruleflow';
import { useAppDispatch, useAppSelector } from '../store';
import { ruleflowApi, useGetSubmissionsQuery } from '../store/api/ruleflowApi';
import { clearToast, setCurrentUser } from '../store/workspaceSlice';

interface NavItemConfig {
  path: string;
  label: string;
  icon: ReactNode;
}

const NAV_ITEMS: NavItemConfig[] = [
  { path: '/submit', label: 'New submission', icon: <NoteAddIcon fontSize="small" /> },
  { path: '/records', label: 'Submissions', icon: <AssignmentTurnedInIcon fontSize="small" /> },
  { path: '/rules', label: 'Rule builder', icon: <AccountTreeIcon fontSize="small" /> },
  { path: '/routing', label: 'Approver routing', icon: <GroupIcon fontSize="small" /> },
  { path: '/fields', label: 'Field management', icon: <SettingsIcon fontSize="small" /> },
  { path: '/templates', label: 'Excel templates', icon: <TableViewIcon fontSize="small" /> },
];

interface AppLayoutProps {
  children: ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector((s) => s.workspace.currentUser);
  const toastMessage = useAppSelector((s) => s.workspace.toastMessage);
  const toastSeverity = useAppSelector((s) => s.workspace.toastSeverity);

  const isApprover = currentUser !== 'business.user';
  const { data: submissions = [] } = useGetSubmissionsQuery(currentUser);
  const pendingCount = submissions.filter((s) => s.status === 'Pending Approval').length;

  const activeNav = NAV_ITEMS.find((n) => location.pathname.startsWith(n.path)) ?? NAV_ITEMS[0];

  const pageTitle = (() => {
    switch (activeNav?.path) {
      case '/submit':
        return 'Business request';
      case '/records':
        return isApprover ? 'My approval queue' : 'Submission register';
      case '/rules':
        return 'AI rule builder';
      case '/fields':
        return 'Field management';
      case '/routing':
        return 'Approver configuration';
      case '/templates':
        return 'Excel templates';
      default:
        return 'Business request';
    }
  })();

  const initials = currentUser
    .split('.')
    .map((x) => x[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleRefresh = () => {
    dispatch(
      ruleflowApi.util.invalidateTags([
        'Meta',
        'Fields',
        'Rules',
        'Submissions',
        'Policies',
        'Approvers',
        'AiStatus',
        'Templates',
      ]),
    );
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: { xs: 'column', md: 'row' },
        bgcolor: 'background.default',
      }}
    >
      <Box
        component="aside"
        sx={{
          width: { xs: '100%', md: 248 },
          bgcolor: '#111d32',
          color: '#d8e1f0',
          display: 'flex',
          flexDirection: 'column',
          p: '25px 16px',
          position: { xs: 'relative', md: 'fixed' },
          inset: { md: '0 auto 0 0' },
          zIndex: 10,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.4, px: 1.25, pb: 4 }}>
          <Box
            sx={{
              width: 38,
              height: 38,
              borderRadius: '12px',
              background: 'linear-gradient(135deg,#527cf3,#3159c8)',
              display: 'grid',
              placeItems: 'center',
              color: '#fff',
            }}
          >
            <VerifiedUserIcon fontSize="small" />
          </Box>
          <Box>
            <Typography
              sx={{
                fontFamily: 'Manrope, sans-serif',
                fontWeight: 800,
                fontSize: 18,
                color: '#fff',
                lineHeight: 1.1,
              }}
            >
              RuleFlow
            </Typography>
            <Typography sx={{ fontSize: 9, letterSpacing: '1.4px', color: '#8293b0' }}>
              DECISION PLATFORM
            </Typography>
          </Box>
        </Box>

        <Typography
          sx={{
            fontSize: 10,
            letterSpacing: '1.3px',
            color: '#71819c',
            px: 1.5,
            pb: 1.5,
            fontWeight: 700,
          }}
        >
          WORKSPACE
        </Typography>

        <Stack component="nav" spacing={0.6}>
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              style={({ isActive }) => ({
                textDecoration: 'none',
                color: isActive ? '#fff' : '#aebbd0',
                background: isActive ? '#243756' : 'transparent',
                boxShadow: isActive ? 'inset 3px 0 #6e91ff' : 'none',
                padding: '11px 13px',
                borderRadius: '9px',
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                fontSize: '13px',
                fontWeight: 600,
              })}
            >
              {item.icon}
              <span>{item.label}</span>
              {item.path === '/records' && isApprover && pendingCount > 0 && (
                <Chip
                  size="small"
                  label={pendingCount}
                  sx={{
                    ml: 'auto',
                    height: 20,
                    bgcolor: '#456de0',
                    color: '#fff',
                    fontSize: 10,
                    fontWeight: 700,
                  }}
                />
              )}
            </NavLink>
          ))}
        </Stack>

        <Box sx={{ mt: 'auto', display: { xs: 'none', md: 'block' } }}>
          <Box
            sx={{
              display: 'flex',
              gap: 1.25,
              alignItems: 'center',
              bgcolor: '#1c2c47',
              border: '1px solid #2b3d5a',
              p: 1.5,
              borderRadius: '10px',
              color: '#8eafff',
            }}
          >
            <VerifiedUserIcon fontSize="small" />
            <Box>
              <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#e0e8f5' }}>
                Governed decisions
              </Typography>
              <Typography sx={{ fontSize: 9, color: '#8799b6', mt: 0.25 }}>
                Versioned · Auditable · Testable
              </Typography>
            </Box>
          </Box>
          <Typography
            sx={{
              display: 'block',
              textAlign: 'center',
              mt: 2.5,
              color: '#657793',
              fontSize: 9,
              letterSpacing: '1.1px',
            }}
          >
            CLIENT DEMO · v2.0
          </Typography>
        </Box>
      </Box>

      <Box
        component="main"
        sx={{
          ml: { md: '248px' },
          width: { xs: '100%', md: 'calc(100% - 248px)' },
          minHeight: '100vh',
        }}
      >
        <Box
          component="header"
          sx={{
            height: 91,
            bgcolor: '#fff',
            borderBottom: '1px solid #e8edf4',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            px: { xs: 2, md: 4.75 },
          }}
        >
          <Box>
            <Typography sx={{ fontSize: 11, color: '#8b97aa', mb: 0.5 }}>
              Workspace <span style={{ padding: '0 6px', color: '#c3cad5' }}>/</span>{' '}
              {activeNav?.label}
            </Typography>
            <Typography variant="h1" sx={{ fontSize: 20, letterSpacing: '-0.4px' }}>
              {pageTitle}
            </Typography>
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <Tooltip title="Refresh">
              <IconButton
                onClick={handleRefresh}
                sx={{
                  border: '1px solid #e6eaf1',
                  borderRadius: '8px',
                  width: 35,
                  height: 35,
                }}
              >
                <RefreshIcon fontSize="small" />
              </IconButton>
            </Tooltip>

            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                border: '1px solid #e6eaf1',
                px: 1.25,
                py: 0.5,
                borderRadius: '9px',
              }}
            >
              <Avatar
                sx={{
                  width: 30,
                  height: 30,
                  bgcolor: '#e8edff',
                  color: '#4264cb',
                  fontSize: 11,
                  fontWeight: 700,
                }}
              >
                {initials}
              </Avatar>
              <Select
                variant="standard"
                disableUnderline
                value={currentUser}
                onChange={(e) => {
                  const next = e.target.value;
                  dispatch(setCurrentUser(next));
                  navigate(next === 'business.user' ? '/submit' : '/records');
                }}
                sx={{ fontSize: 12, fontWeight: 600, color: '#27354a' }}
              >
                {USERS.map((u) => (
                  <MenuItem key={u} value={u}>
                    {u.replace('.', ' ')}
                  </MenuItem>
                ))}
              </Select>
            </Box>
          </Box>
        </Box>

        <Box sx={{ maxWidth: 1440, mx: 'auto', px: { xs: 2, md: 4.75 }, pt: 3.75, pb: 7.5 }}>
          {children}
        </Box>
      </Box>

      <Snackbar
        open={Boolean(toastMessage)}
        autoHideDuration={3500}
        onClose={() => dispatch(clearToast())}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert
          onClose={() => dispatch(clearToast())}
          severity={toastSeverity}
          variant="filled"
          sx={{ bgcolor: toastSeverity === 'error' ? undefined : '#182943', color: '#fff' }}
        >
          {toastMessage}
        </Alert>
      </Snackbar>
    </Box>
  );
}
