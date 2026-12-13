import { useCallback, useEffect, useState, type JSX } from 'react';
import { useWorkspace } from '@/app/WorkspaceProvider';
import { Button } from '@/components/ui';
import {
  autoSyncEnabled, lastPushAt, listRemote, markPushed, probeSync, pullWorkspace, pushWorkspace, setAutoSync,
  type RemoteWorkspace, type SyncProbe,
} from '@/sync/syncClient';
import { syncCountMarkClean } from '@/sync/useAutoSync';
import { publishEnabled, setPublishEnabled, digestEnabled, digestEmail, setDigest, buildExtract, publishExtract } from '@/sync/publish';

export function SyncPanel(): JSX.Element {
  const { workspace, selectWorkspace, refresh } = useWorkspace();
  const [probe, setProbe] = useState<SyncProbe | null>(null);
  const [remote, setRemote] = useState<RemoteWorkspace[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [autoSync, setAutoSyncState] = useState(autoSyncEnabled());
  const [publish, setPublishState] = useState(publishEnabled());
  const [digest, setDigestState] = useState(digestEnabled());
  const [email, setEmail] = useState(digestEmail() ?? '');
  const [, forceRender] = useState(0);
  const [passphrase, setPassphrase] = useState(() => sessionStorage.getItem('tprm-sync-passphrase') ?? '');
  const updatePassphrase = (value: string) => {
    setPassphrase(value);
    if (value) sessionStorage.setItem('tprm-sync-passphrase', value);
    else sessionStorage.removeItem('tprm-sync-passphrase');
  };

  const load = useCallback(async () => {
    const result = await probeSync();
    setProbe(result);
    if (result.available) {
      try { setRemote(await listRemote()); } catch { setRemote([]); }
    }
  }, []);

  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);

  const act = async (action: () => Promise<string>) => {
    setBusy(true); setError(null); setMessage(null);
    try {
      setMessage(await action());
      await load();
      forceRender((n) => n + 1);
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Sync action failed');
    } finally {
      setBusy(false);
    }
  };

  if (!probe) return <section className="card"><h2>Cloud sync</h2><p className="muted">Probing sync availability…</p></section>;

  return (
    <section className="card">
      <h2>Cloud sync</h2>
      {!probe.available ? (
        <p className="muted">
          Sync unavailable: {probe.reason ?? 'not configured'}.
          The application remains fully functional — data stays in this browser. Deploy the sync API
          (see docs/DEPLOYMENT.md) to enable durable, cross-device storage.
        </p>
      ) : (
        <>
          <p>
            Connected as <strong>{probe.user ?? 'unknown user'}</strong>.
            Push writes an encrypted-transport, checksummed snapshot of the workspace to the server;
            the server stores it opaquely and cannot validate or interpret the contents.
          </p>
          <p className="muted">
            Conflict policy is honest and simple: last write wins. Pulling is never automatic —
            overwriting local data requires your explicit action here.
          </p>
          <label className="checkbox-row">
            <input type="checkbox" checked={autoSync} onChange={(event) => {
              setAutoSync(event.target.checked);
              setAutoSyncState(event.target.checked);
            }} />
            Auto-push in the background (every minute when changed, and when the tab is hidden)
          </label>
          <h3>Reporting extract and integrations</h3>
          <p className="muted">
            Optional: publish a privacy-bounded summary extract (titles, states, dates - no notes or rationales)
            after each push. This powers the read-only integration API and the weekly deadline digest email.
          </p>
          <label className="checkbox-row">
            <input type="checkbox" checked={publish} onChange={(event) => {
              setPublishEnabled(event.target.checked);
              setPublishState(event.target.checked);
            }} />
            Publish reporting extract after each sync
          </label>
          {publish ? (
            <>
              <label className="checkbox-row">
                <input type="checkbox" checked={digest} onChange={(event) => {
                  setDigest(event.target.checked, email || null);
                  setDigestState(event.target.checked);
                }} />
                Email me a weekly deadline digest (requires the digest cron - see docs/DEPLOYMENT.md)
              </label>
              {digest ? (
                <label className="checkbox-row">
                  Digest email: <input type="email" value={email} onChange={(event) => { setEmail(event.target.value); setDigest(true, event.target.value || null); }} placeholder="you@example.com" style={{ marginLeft: '0.5rem' }} />
                </label>
              ) : null}
              {workspace ? (
                <div className="button-row">
                  <Button disabled={busy} onClick={() => void act(async () => {
                    const extract = await buildExtract(workspace.id, workspace.name, new Date().toISOString(), digestEnabled(), digestEmail());
                    await publishExtract(workspace.id, extract);
                    return 'Published reporting extract - available at /api/data.php?workspace=' + workspace.id;
                  })}>Publish extract now</Button>
                </div>
              ) : null}
            </>
          ) : null}
          {workspace ? (
            <div className="encryption-setup">
              <label htmlFor="sync-passphrase"><strong>Encryption passphrase</strong> (optional - encrypts server copies end-to-end)</label>
              <input id="sync-passphrase" type="password" value={passphrase} onChange={(event) => updatePassphrase(event.target.value)} placeholder="Leave empty to sync unencrypted" autoComplete="off" style={{ maxWidth: '24rem', display: 'block', marginTop: '0.25rem' }} />
              <p className="muted" style={{ marginTop: '0.25rem' }}>
                {passphrase
                  ? 'Encryption ON: pushes are encrypted in this browser before upload - the server stores ciphertext it cannot read. The passphrase is held in memory for this browser tab only. You need the SAME passphrase to pull on any device - there is no recovery if you lose it.'
                  : 'Encryption OFF: server copies are readable by anyone with database access. Set a passphrase to encrypt end-to-end.'}
              </p>
            </div>
          ) : null}
          {workspace ? (
            <div className="button-row">
              <Button variant="primary" disabled={busy} onClick={() => void act(async () => {
                const remote = await listRemote().catch(() => []);
                const serverCopy = remote.find((row) => row.workspace === workspace.id);
                const lastPush = lastPushAt(workspace.id);
                if (serverCopy && (!lastPush || serverCopy.updatedUnix * 1000 > new Date(lastPush).getTime() + 5000)) {
                  const when = new Date(serverCopy.updatedUnix * 1000).toLocaleString();
                  if (!window.confirm(`The server copy of this workspace was updated ${when}, AFTER your last push from this browser (${lastPush ?? 'never'}). This usually means another device or browser wrote changes. Pushing now OVERWRITES those changes irreversibly. Consider pulling first. Overwrite the server copy anyway?`)) {
                    return 'Push cancelled - server copy preserved. Pull first to merge manually.';
                  }
                }
                const result = await pushWorkspace(workspace.id, passphrase || undefined);
                markPushed(workspace.id, result.pushedAt);
                await syncCountMarkClean(workspace.id);
                return `Pushed ${Math.round(result.bytes / 1024)} KB to the server.`;
              })}>Push current workspace now</Button>
              <Button disabled={busy} onClick={() => void act(async () => {
                if (!window.confirm(`Overwrite the LOCAL copy of "${workspace.name}" with the server copy? Local changes since the last push are lost.`)) return 'Cancelled.';
                await pullWorkspace(workspace.id, 'REPLACE', passphrase || undefined);
                await refresh();
                return 'Pulled server copy over the local workspace.';
              })}>Overwrite local from server</Button>
            </div>
          ) : null}
          {workspace ? <p className="muted">Last push from this browser: {lastPushAt(workspace.id) ?? 'never'}</p> : null}
          <h3>Server copies</h3>
          {remote.length === 0 ? <p className="muted">No workspaces stored on the server yet.</p> : (
            <table className="simulation-detail">
              <thead><tr><th>Workspace</th><th>Updated</th><th>Size</th><th>Action</th></tr></thead>
              <tbody>
                {remote.map((row) => {
                  const isCurrent = workspace?.id === row.workspace;
                  return (
                    <tr key={row.workspace}>
                      <td>{isCurrent ? <>{workspace?.name} <span className="status-badge">current</span></> : <code className="hash-fragment">{row.workspace.slice(0, 8)}…</code>}</td>
                      <td>{new Date(row.updatedUnix * 1000).toLocaleString()}</td>
                      <td>{Math.round(row.bytes / 1024)} KB</td>
                      <td>
                        {isCurrent ? '— use overwrite above —' : (
                          <Button disabled={busy} onClick={() => void act(async () => {
                            const result = await pullWorkspace(row.workspace, 'NEW_WORKSPACE');
                            await selectWorkspace(result.workspaceId);
                            return 'Downloaded and opened the server copy as a local workspace.';
                          })}>Download as new workspace</Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {message ? <p className="success-notice">{message}</p> : null}
          {error ? <p className="danger-notice">{error}</p> : null}
        </>
      )}
    </section>
  );
}
