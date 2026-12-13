import { lazy, Suspense, type JSX } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/AppShell';
import { ErrorState, LoadingState } from '@/components/ui';
import { useWorkspace } from './WorkspaceProvider';

const Landing = lazy(() => import('@/pages/Landing'));
const About = lazy(() => import('@/pages/About'));
const Dashboard = lazy(() => import('@/pages/Dashboard'));
const MyWork = lazy(() => import('@/pages/MyWork'));
const ImportPage = lazy(() => import('@/pages/Import'));
const Suppliers = lazy(() => import('@/pages/Suppliers'));
const SupplierDetail = lazy(() => import('@/pages/SupplierDetail'));
const Functions = lazy(() => import('@/pages/Functions'));
const Arrangements = lazy(() => import('@/pages/Arrangements'));
const ArrangementDetail = lazy(() => import('@/pages/ArrangementDetail'));
const AssessmentPage = lazy(() => import('@/pages/Assessment'));
const RiskPage = lazy(() => import('@/pages/Risk'));
const Decisions = lazy(() => import('@/pages/Decisions'));
const Contracts = lazy(() => import('@/pages/Contracts'));
const EvidencePage = lazy(() => import('@/pages/Evidence'));
const DependenciesPage = lazy(() => import('@/pages/Dependencies'));
const Monitoring = lazy(() => import('@/pages/Monitoring'));
const Findings = lazy(() => import('@/pages/Findings'));
const Incidents = lazy(() => import('@/pages/Incidents'));
const ExitPlans = lazy(() => import('@/pages/ExitPlans'));
const Regulatory = lazy(() => import('@/pages/Regulatory'));
const Reports = lazy(() => import('@/pages/Reports'));
const Settings = lazy(() => import('@/pages/Settings'));
const Audit = lazy(() => import('@/pages/Audit'));
const Help = lazy(() => import('@/pages/Help'));
const NotFound = lazy(() => import('@/pages/NotFound'));

function WorkspaceGate(): JSX.Element {
  const { loading, error, serviceContext, refresh } = useWorkspace();
  if (loading) return <LoadingState label="Loading browser workspace…" />;
  if (error) return <ErrorState message={error} retry={() => void refresh()} />;
  if (!serviceContext) return <LoadingState label="Preparing workspace…" />;
  return <AppShell />;
}

export default function App(): JSX.Element {
  return (
    <Suspense fallback={<LoadingState label="Loading application…" />}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/about" element={<About />} />
        <Route path="/app" element={<WorkspaceGate />}>
          <Route index element={<Dashboard />} />
          <Route path="my-work" element={<MyWork />} />
          <Route path="import" element={<ImportPage />} />
          <Route path="suppliers" element={<Suppliers />} />
          <Route path="suppliers/:id" element={<SupplierDetail />} />
          <Route path="functions" element={<Functions />} />
          <Route path="arrangements" element={<Arrangements />} />
          <Route path="arrangements/:id" element={<ArrangementDetail />} />
          <Route path="assessments/:id" element={<AssessmentPage />} />
          <Route path="risks" element={<RiskPage />} />
          <Route path="decisions" element={<Decisions />} />
          <Route path="contracts" element={<Contracts />} />
          <Route path="evidence" element={<EvidencePage />} />
          <Route path="dependencies" element={<DependenciesPage />} />
          <Route path="monitoring" element={<Monitoring />} />
          <Route path="findings" element={<Findings />} />
          <Route path="incidents" element={<Incidents />} />
          <Route path="exit" element={<ExitPlans />} />
          <Route path="regulatory" element={<Regulatory />} />
          <Route path="reports" element={<Reports />} />
          <Route path="settings" element={<Settings />} />
          <Route path="audit" element={<Audit />} />
          <Route path="help" element={<Help />} />
          <Route path="*" element={<Navigate to="/app" replace />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
