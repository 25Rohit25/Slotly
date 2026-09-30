'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, MapPin, Search, Stethoscope } from 'lucide-react';
import { api, Provider } from '@/lib/api';

type Result = { items: Provider[]; total: number; page: number; pages: number };
export default function ProvidersPage() {
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    api<Result>(`/providers${search ? `?q=${encodeURIComponent(search)}` : ''}`).then((value) => { if (active) setResult(value); }).catch(() => { if (active) setError('We couldn’t load providers right now. Please try again.'); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [search, attempt]);
  const submit = (event: FormEvent) => { event.preventDefault(); setSearch(query.trim()); setAttempt((count) => count + 1); };
  return <main className="page-shell"><div className="container"><div className="page-heading"><h1>Find care that fits.</h1><p>Explore providers, compare services, and choose a time that works for you.</p></div>
    <form className="toolbar" onSubmit={submit} role="search"><label className="search-field"><Search size={19} /><span className="sr-only">Search providers or specialties</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search providers or specialties" /></label><button className="button button-primary" type="submit">Search <ArrowRight size={17} /></button></form>
    {loading ? <p className="loading-line" role="status">Finding providers…</p> : error ? <div className="state-panel"><Stethoscope size={28} /><h2>Something interrupted the search.</h2><p>{error}</p><button className="ghost-button" onClick={() => setAttempt((count) => count + 1)}>Try again</button></div> : result && result.items.length ? <><div className="directory-grid">{result.items.map((provider) => <Link className="provider-card" href={`/providers/${provider.id}`} key={provider.id}><div className="provider-card-top"><span className="provider-avatar">{provider.businessName.charAt(0)}</span><ArrowUpRight size={19} /></div><h2>{provider.businessName}</h2><p className="specialty">{provider.specialty}</p><p className="city"><MapPin size={14} /> {provider.city}</p></Link>)}</div><p className="subtle-note">Showing {result.items.length} of {result.total} providers.</p></> : <div className="state-panel"><Stethoscope size={28} /><h2>No providers found yet.</h2><p>{search ? 'Try another name or specialty.' : 'Provider profiles will appear here once they are published.'}</p>{search && <button className="ghost-button" onClick={() => { setQuery(''); setSearch(''); }}>Clear search</button>}</div>}
  </div></main>;
}
