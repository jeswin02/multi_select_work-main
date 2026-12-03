import { lazy, Suspense } from 'react';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/AppLayout';
import { ErrorBoundary } from './components/ErrorBoundary';

const NewSubmissionPage = lazy(() =>
  import('./features/submission/NewSubmissionPage').then((m) => ({
    default: m.NewSubmissionPage,
  })),
);
const SubmissionsPage = lazy(() =>
  import('./features/submissions/SubmissionsPage').then((m) => ({
    default: m.SubmissionsPage,
  })),
);
const RuleBuilderPage = lazy(() =>
  import('./features/rules/RuleBuilderPage').then((m) => ({
    default: m.RuleBuilderPage,
  })),
);
const ApproverRoutingPage = lazy(() =>
  import('./features/routing/ApproverRoutingPage').then((m) => ({
    default: m.ApproverRoutingPage,
  })),
);
const FieldManagementPage = lazy(() =>
  import('./features/fields/FieldManagementPage').then((m) => ({
    default: m.FieldManagementPage,
  })),
);
const ExcelTemplatesPage = lazy(() =>
  import('./features/templates/ExcelTemplatesPage').then((m) => ({
    default: m.ExcelTemplatesPage,
  })),
);

function RouteFallback() {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', py: 10 }}>
      <CircularProgress size={30} />
    </Box>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <AppLayout>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/submit" element={<NewSubmissionPage />} />
            <Route path="/records" element={<SubmissionsPage />} />
            <Route path="/rules" element={<RuleBuilderPage />} />
            <Route path="/routing" element={<ApproverRoutingPage />} />
            <Route path="/fields" element={<FieldManagementPage />} />
            <Route path="/templates" element={<ExcelTemplatesPage />} />
            <Route path="/" element={<Navigate to="/submit" replace />} />
            <Route path="*" element={<Navigate to="/submit" replace />} />
          </Routes>
        </Suspense>
      </AppLayout>
    </ErrorBoundary>
  );
}
