export interface AppRoute {
  path: string;
  label: string;
  description: string;
  nav: boolean;
}

export const APP_ROUTES: readonly AppRoute[] = [
  { path: '/app', label: 'Dashboard', description: 'Executive risk and governance overview', nav: true },
  { path: '/app/my-work', label: 'My work', description: 'Personal governance task queue', nav: true },
  { path: '/app/import', label: 'Import', description: 'Bulk CSV onboarding', nav: true },
  { path: '/app/suppliers', label: 'Suppliers', description: 'Supplier directory and group relationships', nav: true },
  { path: '/app/functions', label: 'Functions', description: 'Business functions, owners and tolerances', nav: true },
  { path: '/app/arrangements', label: 'Arrangements', description: 'Lifecycle inventory and gates', nav: true },
  { path: '/app/risks', label: 'Risks', description: 'Scenarios and residual risk', nav: true },
  { path: '/app/assessments/:id', label: 'Assessment', description: 'Control assessment detail', nav: false },
  { path: '/app/decisions', label: 'Decisions', description: 'Decision queue and history', nav: true },
  { path: '/app/contracts', label: 'Contracts', description: 'Clause review, SLA and sign-off evidence', nav: true },
  { path: '/app/evidence', label: 'Evidence', description: 'Evidence metadata and validation state', nav: true },
  { path: '/app/dependencies', label: 'Dependencies', description: 'Supplier chains and concentration', nav: true },
  { path: '/app/monitoring', label: 'Monitoring', description: 'SLA, reviews, tasks and changes', nav: true },
  { path: '/app/findings', label: 'Findings', description: 'Remediation ownership and verification', nav: true },
  { path: '/app/incidents', label: 'Incidents', description: 'Incident clocks and reportability', nav: true },
  { path: '/app/exit', label: 'Exit plans', description: 'Transition and exit readiness', nav: true },
  { path: '/app/regulatory', label: 'Regulatory', description: 'Source register and applicability', nav: true },
  { path: '/app/reports', label: 'Reports', description: 'Executive report and exports', nav: true },
  { path: '/app/settings', label: 'Settings', description: 'Workspace, policy, actors and backup', nav: true },
  { path: '/app/audit', label: 'Audit', description: 'Local tamper-evident event chain', nav: true },
  { path: '/app/help', label: 'Help', description: 'Methodology, lifecycle and limitations', nav: true },
  { path: '/app/suppliers/:id', label: 'Supplier detail', description: 'Supplier record and dependencies', nav: false },
  { path: '/app/arrangements/:id', label: 'Arrangement detail', description: 'Arrangement lifecycle workspace', nav: false },
];
