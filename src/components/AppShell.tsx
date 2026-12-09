import { useState, type JSX } from 'react';
import { NavLink, Outlet, Link } from 'react-router-dom';
import { Menu, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { APP_ROUTES } from '@/app/routes';
import { Button } from './ui';
import { GlobalSearch } from './GlobalSearch';

export function AppShell(): JSX.Element {
  const { workspace, workspaces, actors, actor, selectWorkspace, selectActor, refresh, now, disclaimer } = useWorkspace();
  const [navOpen, setNavOpen] = useState(false);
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
            <span className="visually-hidden">Simulated actor</span>
            <select value={actor?.id ?? ''} onChange={(event) => selectActor(event.target.value)}>
              {actors.map((item) => <option key={item.id} value={item.id}>{item.displayName}</option>)}
            </select>
          </label>
          <Button onClick={() => void refresh()} aria-label="Refresh workspace"><RefreshCw size={16} aria-hidden="true" /> Refresh</Button>
        </div>
        <button type="button" className="nav-toggle" aria-expanded={navOpen} aria-controls="app-nav" onClick={() => setNavOpen((open) => !open)}>
          {navOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />} Menu
        </button>
      </header>
      <div className="workspace-banner" role="note">
        <strong>{workspace?.mode === 'SYNTHETIC' ? 'SYNTHETIC DEMONSTRATION' : 'LOCAL PRIVATE MODE'}</strong>
        <span>{disclaimer}</span>
      </div>
      <div className="shell-body">
        <nav id="app-nav" className={`app-nav ${navOpen ? 'open' : ''}`} aria-label="Application">
          {navRoutes.map((route) => (
            <NavLink key={route.path} to={route.path} end={route.path === '/app'} onClick={() => setNavOpen(false)}>
              <span>{route.label}</span>
              <small>{route.description}</small>
            </NavLink>
          ))}
        </nav>
        <main id="main-content" className="app-main" tabIndex={-1}>
          <Outlet />
        </main>
      </div>
      <footer className="app-footer">
        <span>Provisional theme — brand verification pending.</span>
        <span>Last refresh: <time dateTime={now}>{new Date(now).toLocaleString()}</time></span>
        <a href="https://www.iliadis.net/" target="_blank" rel="noopener noreferrer">iliadis.net</a>
      </footer>
    </div>
  );
}
