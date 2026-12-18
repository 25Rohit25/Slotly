'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CalendarDays, ArrowRight } from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { api, appointmentDate, appointmentTime, Booking } from '@/lib/api';
import { ProviderDashboard } from '@/components/provider-dashboard';

export default function DashboardPage() { return <Suspense fallback={<main className="page-shell"><div className="container">Loading dashboard…</div></main>}><DashboardContent /></Suspense>; }
function DashboardContent() {
  const { user, token, ready, signOut } = useAuth();
  const router = useRouter(); const params = useSearchParams();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    if (!token || user?.role !== 'CUSTOMER') return;
    setLoading(true); setError('');
    try { setBookings(await api<Booking[]>('/bookings/mine', {}, token)); }
    catch (issue) { setError(issue instanceof Error ? issue.message : 'Appointments could not be loaded.'); }
    finally { setLoading(false); }
  }, [token, user?.role]);
  useEffect(() => { void load(); }, [load]);
  const cancel = async (id: string) => { if (!token) return; setError(''); try { await api(`/bookings/${id}/cancel`, { method: 'PATCH' }, token); await load(); } catch (issue) { setError(issue instanceof Error ? issue.message : 'Could not cancel this appointment.'); } };
  const logout = async () => { await signOut(); router.push('/'); };
  if (!ready) return <main className="page-shell"><div className="container"><p className="loading-line">Loading your account…</p></div></main>;
  if (!user) return <main className="page-shell"><div className="container"><div className="state-panel"><CalendarDays size={28} /><h2>Your appointments live here.</h2><p>Sign in to see and manage your bookings.</p><Link className="button button-primary" href="/login?next=/dashboard">Sign in <ArrowRight size={17} /></Link></div></div></main>;
  if (user.role === 'PROVIDER') return <ProviderDashboard user={user} token={token} logout={logout} />;
  return <main className="page-shell"><div className="container"><div className="dashboard-head"><div><h1>Hello, {user.firstName}.</h1><p>Here’s everything you have planned.</p></div><button className="ghost-button" onClick={logout}>Sign out</button></div>{params.get('booked') === '1' && <p className="inline-success" role="status">Your appointment is confirmed. You can find it below.</p>}{error && <p className="inline-error" role="alert">{error}</p>}<h2 className="section-title">Your appointments</h2>{loading ? <p className="loading-line">Loading appointments…</p> : bookings.length ? <div className="dashboard-list">{bookings.map((booking) => { const when = new Date(booking.slot.startTime); const canCancel = booking.status === 'CONFIRMED' && when.getTime() - Date.now() >= 2 * 60 * 60 * 1000; return <article className="booking-item" key={booking.id}><div className="booking-date"><small>{new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: booking.provider.timezone }).format(when)}</small>{new Intl.DateTimeFormat('en-IN', { day: '2-digit', timeZone: booking.provider.timezone }).format(when)}</div><div><h2>{booking.provider.businessName}</h2><p>{booking.service.name} · {appointmentDate(booking.slot.startTime, booking.provider.timezone)} at {appointmentTime(booking.slot.startTime, booking.provider.timezone)}</p>{booking.notes && <p className="fine-print">Notes: {booking.notes}</p>}</div><div className="booking-actions"><span className={`status ${booking.status}`}>{booking.status.toLowerCase()}</span>{canCancel && <button className="ghost-button" onClick={() => void cancel(booking.id)}>Cancel visit</button>}</div></article>; })}</div> : <div className="state-panel"><CalendarDays size={28} /><h2>Nothing on the calendar yet.</h2><p>Explore providers and book your first visit when you’re ready.</p><Link className="button button-primary" href="/providers">Find an appointment <ArrowRight size={17} /></Link></div>}</div></main>;
}
