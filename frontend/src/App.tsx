import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/AppLayout';
import { FieldManagementPage } from './features/fields/FieldManagementPage';
import { ApproverRoutingPage } from './features/routing/ApproverRoutingPage';
import { RuleBuilderPage } from './features/rules/RuleBuilderPage';
import { NewSubmissionPage } from './features/submission/NewSubmissionPage';
import { SubmissionsPage } from './features/submissions/SubmissionsPage';

export function App() {
  return (
    <AppLayout>
      <Routes>
        <Route path="/submit" element={<NewSubmissionPage />} />
        <Route path="/records" element={<SubmissionsPage />} />
        <Route path="/rules" element={<RuleBuilderPage />} />
        <Route path="/routing" element={<ApproverRoutingPage />} />
        <Route path="/fields" element={<FieldManagementPage />} />
        <Route path="/" element={<Navigate to="/submit" replace />} />
        <Route path="*" element={<Navigate to="/submit" replace />} />
      </Routes>
    </AppLayout>
  );
}
