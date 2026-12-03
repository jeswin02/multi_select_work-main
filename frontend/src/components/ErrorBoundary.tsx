import { Component, type ErrorInfo, type ReactNode } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/** Catches unexpected rendering errors and provides a recovery action. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected application error occurred.',
    };
  }

  override componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('RuleFlow UI error:', error, errorInfo);
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <Box
          sx={{
            minHeight: '100vh',
            display: 'grid',
            placeItems: 'center',
            bgcolor: 'background.default',
            p: 3,
          }}
        >
          <Paper sx={{ maxWidth: 480, width: '100%', p: 3.5, borderRadius: '13px' }}>
            <Typography variant="h3" sx={{ fontSize: 18, mb: 1 }}>
              Something went wrong
            </Typography>
            <Alert severity="error" sx={{ mb: 2 }}>
              {this.state.message}
            </Alert>
            <Button variant="contained" onClick={this.handleReload}>
              Reload application
            </Button>
          </Paper>
        </Box>
      );
    }

    return this.props.children;
  }
}
