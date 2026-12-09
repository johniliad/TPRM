import type { JSX } from 'react';
import { Link } from 'react-router-dom';

export default function NotFound(): JSX.Element {
  return <section><header className="page-header"><div><h1>Not found</h1><p>The requested page or record does not exist in this local workspace.</p></div></header><Link to="/app/dashboard">Return to dashboard</Link></section>;
}
