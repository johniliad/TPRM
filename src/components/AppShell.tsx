import { useState, type JSX } from 'react';
import { NavLink, Outlet, Link } from 'react-router-dom';
import { Menu, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { APP_ROUTES } from '@/app/routes';
import { Button } from './ui';
import { GlobalSearch } from './GlobalSearch';

export function AppShell(): JSX.Element {
  const { workspace, workspaces, actors, actor, selectWorkspace, selectActor, refresh, now } = useWorkspace();
  const [navOpen, setNavOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const navRoutes = APP_ROUTES.filter((route) => route.nav);
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <header className="app-header">
        <Link to="/" className="brand" aria-label="TPRM home">
          <ShieldCheck aria-hidden="true" /> <span>TPRM</span>
        </Link>
        <div className="workspace-controls" aria-label="Workspace controls">
          {workspace ? <GlobalSearch /> : null}
          <label>
            <span className="visually-hidden">Workspace</span>
            <select value={workspace?.id ?? ''} onChange={(event) => void selectWorkspace(event.target.value)}>
              {workspaces.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label>
            <span className="visually-hidden">Acting as</span>
            <select value={actor?.id ?? ''} onChange={(event) => selectActor(event.target.value)}>
              {actors.map((item) => <option key={item.id} value={item.id}>{item.displayName}</option>)}
            </select>
          </label>
          <Button onClick={() => void refresh()} aria-label="Refresh workspace"><RefreshCw size={16} aria-hidden="true" /> Refresh</Button>
          <nav className="header-links" aria-label="Site">
            <Link to="/about">About</Link>
            <Link to="/about#disclaimer">Disclaimer</Link>
            <a href="https://www.iliadis.net/" target="_blank" rel="noopener noreferrer">iliadis.net</a>
          </nav>
        </div>
        <button type="button" className="nav-toggle" aria-expanded={navOpen} aria-controls="app-nav" onClick={() => setNavOpen((open) => !open)}>
          {navOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />} Menu
        </button>
      </header>
      <div className="workspace-banner" role="note">
        <strong>{workspace?.mode === 'SYNTHETIC' ? 'SYNTHETIC DEMONSTRATION' : 'LOCAL PRIVATE MODE'}</strong>
        <Link to="/about#disclaimer" className="banner-disclaimer-link">demonstration only — no real data</Link>
      </div>
      <div className="shell-body">
        <nav id="app-nav" className={`app-nav ${navOpen ? 'open' : ''}`} aria-label="Application">
          {['Home', 'Arrangements', 'Suppliers', 'Work', 'Assurance', 'Governance'].map((group) => {
            const routes = navRoutes.filter((route) => route.group === group);
            if (routes.length === 0) return null;
            const isOpen = openGroups[group] ?? true;
            return (
              <details key={group} className="nav-group" open={isOpen}>
                <summary className="nav-group-label" onClick={(event) => { event.preventDefault(); setOpenGroups((prev) => ({ ...prev, [group]: !(prev[group] ?? true) })); }}>{group}</summary>
                {routes.map((route) => (
                  <NavLink key={route.path} to={route.path} end={route.path === '/app'} onClick={() => setNavOpen(false)}>
                    <span>{route.label}</span>
                  </NavLink>
                ))}
              </details>
            );
          })}
        </nav>
        <main id="main-content" className="app-main" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
      <footer className="app-footer">
        <div className="footer-description">
          <p>TPRM — transparent third-party risk management: the full supplier-arrangement lifecycle from inherent-risk tiering through evidence-backed assessment, monitoring and audited exit. Unknowns are disclosed, never averaged away.</p>
          <p>
            <a href="https://www.iliadis.net/#john-iliadis" target="_blank" rel="noopener noreferrer">Built by Dr. John ILIADIS</a>
            {' · '}Third Party Risk Assessment{' · '}
            <Link to="/about">About this product</Link>
          </p>
          <p className="footer-disclaimer">
            <Link to="/about#disclaimer">Disclaimer</Link>: demonstration only. Browser storage is not encrypted — do not input any real data.
          </p>
        </div>
        <span>Last refresh: <time dateTime={now}>{new Date(now).toLocaleString()}</time></span>
      </footer>
    </div>
  );
}
