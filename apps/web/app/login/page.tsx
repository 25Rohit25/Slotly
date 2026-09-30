'use client';

import { FormEvent, Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '@/components/auth-provider';

export default function LoginPage() { return <Suspense fallback={<main className="page-shell"><div className="container">Loading sign in…</div></main>}><LoginForm /></Suspense>; }
function LoginForm() {
  const router = useRouter(); const params = useSearchParams(); const { signIn } = useAuth();
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => { event.preventDefault(); setBusy(true); setError(''); try { await signIn(email, password); const next = params.get('next'); router.push(next?.startsWith('/') && !next.startsWith('//') ? next : '/dashboard'); } catch (issue) { setError(issue instanceof Error ? issue.message : 'Sign in failed. Please try again.'); } finally { setBusy(false); } };
  return <main className="auth-page"><div className="auth-aside"><h2>Good care starts <em>here.</em></h2><p>Your appointments, clearly organised. A little less admin, a little more ease.</p></div><div className="auth-form-wrap"><form className="auth-form" onSubmit={submit}><h1>Welcome back.</h1><p>Sign in to manage your appointments.</p><label className="field"><span>Email address</span><input className="input" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label><label className="field"><span>Password</span><input className="input" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>{error && <p className="inline-error" role="alert">{error}</p>}<button className="button button-primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'} <ArrowRight size={17} /></button><p className="auth-switch">New to Slotly? <Link href="/register">Create an account</Link></p></form></div></main>;
}
