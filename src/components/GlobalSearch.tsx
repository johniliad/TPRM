import { useEffect, useRef, useState, type JSX } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { useWorkspace } from '@/app/WorkspaceProvider';

interface SearchHit {
  key: string;
  kind: string;
  label: string;
  detail: string;
  path: string;
}

export function GlobalSearch(): JSX.Element {
  const { serviceContext } = useWorkspace();
  const navigate = useNavigate();
  const [term, setTerm] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const query = term.trim().toLowerCase();
    let cancelled = false;
    const timer = setTimeout(() => {
      if (query.length < 2 || !serviceContext) { setHits([]); return; }
      void (async () => {
        const ctx = serviceContext;
        const [suppliers, arrangements, functions, contracts, findings, evidence] = await Promise.all([
          ctx.repo.list(ctx, 'suppliers'), ctx.repo.list(ctx, 'arrangements'), ctx.repo.list(ctx, 'functions'),
          ctx.repo.list(ctx, 'contracts'), ctx.repo.list(ctx, 'findings'), ctx.repo.list(ctx, 'evidence'),
        ]);
        if (cancelled) return;
        const match = (value: string | null | undefined) => (value ?? '').toLowerCase().includes(query);
        const results: SearchHit[] = [];
        for (const s of suppliers) if (!s.archivedAt && (match(s.legalName) || match(s.identifier))) results.push({ key: `s-${s.id}`, kind: 'Supplier', label: s.legalName, detail: s.country, path: `/app/suppliers/${s.id}` });
        for (const a of arrangements) if (!a.archivedAt && match(a.name)) results.push({ key: `a-${a.id}`, kind: 'Arrangement', label: a.name, detail: `${a.serviceKind} · ${a.stage}`, path: `/app/arrangements/${a.id}` });
        for (const f of functions) if (!f.archivedAt && match(f.name)) results.push({ key: `f-${f.id}`, kind: 'Function', label: f.name, detail: f.criticality, path: '/app/functions' });
        for (const c of contracts) if (!c.archivedAt && (match(c.contractReference) || match(c.title))) results.push({ key: `c-${c.id}`, kind: 'Contract', label: c.contractReference, detail: `${c.title} · ${c.state}`, path: '/app/contracts' });
        for (const f of findings) if (!f.archivedAt && match(f.title)) results.push({ key: `fi-${f.id}`, kind: 'Finding', label: f.title, detail: `${f.severity} · ${f.state}`, path: '/app/findings' });
        for (const e of evidence) if (!e.archivedAt && match(e.title)) results.push({ key: `e-${e.id}`, kind: 'Evidence', label: e.title, detail: e.kind, path: '/app/evidence' });
        setHits(results.slice(0, 20));
      })();
    }, 200);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [term, serviceContext]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const go = (hit: SearchHit) => {
    setOpen(false);
    setTerm('');
    setHits([]);
    navigate(hit.path);
  };

  return (
    <div className="global-search" ref={boxRef}>
      <Search size={14} aria-hidden="true" className="global-search-icon" />
      <input
        type="search"
        aria-label="Quick find records"
        placeholder="Search records…"
        value={term}
        onChange={(event) => { setTerm(event.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') { setOpen(false); setTerm(''); }
          if (event.key === 'Enter' && hits.length > 0 && hits[0]) go(hits[0]);
        }}
      />
      {open && term.trim().length >= 2 ? (
        <div className="search-results" role="listbox" aria-label="Search results">
          {hits.length === 0 ? <p className="search-empty">No matching records.</p> : hits.map((hit) => (
            <button key={hit.key} type="button" role="option" aria-selected="false" className="search-hit" onClick={() => go(hit)}>
              <span className="search-hit-kind">{hit.kind}</span>
              <span className="search-hit-label">{hit.label}</span>
              <span className="search-hit-detail">{hit.detail}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
