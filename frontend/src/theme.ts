import { createTheme } from '@mui/material/styles';

export const ruleflowTheme = createTheme({
  palette: {
    mode: 'light',
    primary: {
      main: '#4268db',
      dark: '#3158cc',
      light: '#6e91ff',
    },
    secondary: {
      main: '#6955cb',
    },
    background: {
      default: '#f5f7fb',
      paper: '#ffffff',
    },
    text: {
      primary: '#202a3a',
      secondary: '#64748b',
    },
    divider: '#e7ebf2',
    success: {
      main: '#25875b',
    },
    warning: {
      main: '#b9832e',
    },
    error: {
      main: '#c34f54',
    },
  },
  typography: {
    fontFamily: "'DM Sans', sans-serif",
    h1: {
      fontFamily: "'Manrope', sans-serif",
      fontWeight: 700,
    },
    h2: {
      fontFamily: "'Manrope', sans-serif",
      fontWeight: 700,
    },
    h3: {
      fontFamily: "'Manrope', sans-serif",
      fontWeight: 700,
    },
    h4: {
      fontFamily: "'Manrope', sans-serif",
      fontWeight: 700,
    },
    button: {
      textTransform: 'none',
      fontWeight: 700,
    },
  },
  shape: {
    borderRadius: 10,
  },
  components: {
    MuiPaper: {
      defaultProps: {
        elevation: 0,
      },
      styleOverrides: {
        root: {
          border: '1px solid #e7ebf2',
          boxShadow: '0 2px 7px rgba(27, 43, 73, 0.025)',
        },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: 7,
          fontSize: '0.8rem',
        },
      },
    },
  },
});
