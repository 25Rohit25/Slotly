'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, CalendarDays, Clock3, MapPin } from 'lucide-react';
import { api, appointmentDate, appointmentTime, money, Provider, Slot } from '@/lib/api';
import { useAuth } from '@/components/auth-provider';

function localDate(timezone: string) { return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }

export default function ProviderPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, token, refresh } = useAuth();
  const [provider, setProvider] = useState<Provider | null>(null);
  const [serviceId, setServiceId] = useState('');
  const [date, setDate] = useState('');
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slotId, setSlotId] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [error, setError] = useState('');
  const [bookingError, setBookingError] = useState('');
  const [booking, setBooking] = useState(false);
  const requestKey = useRef<string | null>(null);

  useEffect(() => { let active = true; api<Provider>(`/providers/${params.id}`).then((value) => { if (active) { setProvider(value); setServiceId(value.services[0]?.id || ''); setDate(localDate(value.timezone)); } }).catch(() => { if (active) setError('This provider could not be found or is not published.'); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, [params.id]);
  useEffect(() => { if (!provider || !serviceId || !date) return; let active = true; setSlotsLoading(true); setSlotId(''); setBookingError(''); requestKey.current = null; api<Slot[]>(`/slots?providerId=${provider.id}&serviceId=${serviceId}&date=${date}`).then((value) => { if (active) setSlots(value); }).catch(() => { if (active) { setSlots([]); setBookingError('Times could not be loaded. Please try another date.'); } }).finally(() => { if (active) setSlotsLoading(false); }); return () => { active = false; }; }, [provider, serviceId, date]);
  const selected = provider?.services.find((service) => service.id === serviceId);
  const reserve = async () => {
    if (!slotId || !provider) return;
    if (!user) { router.push(`/login?next=${encodeURIComponent(`/providers/${provider.id}`)}`); return; }
    if (user.role !== 'CUSTOMER') { setBookingError('Use a customer account to make an appointment.'); return; }
    setBooking(true); setBookingError('');
    if (!requestKey.current) requestKey.current = crypto.randomUUID();
    try {
      let access = token;
      if (!access) access = await refresh();
      if (!access) throw new Error('Please sign in again to book.');
      const payload = notes.trim() ? { slotId, notes: notes.trim() } : { slotId };
      await api('/bookings', { method: 'POST', headers: { 'Idempotency-Key': requestKey.current }, body: JSON.stringify(payload) }, access);
      router.push('/dashboard?booked=1');
    } catch (issue) {
      const message = issue instanceof Error ? issue.message : 'Booking failed. Please try again.';
      setBookingError(message);
      if (/no longer available|time has passed/i.test(message)) { requestKey.current = null; setSlotId(''); setSlots((current) => current.filter((slot) => slot.id !== slotId)); }
    } finally { setBooking(false); }
  };
  return <main className="page-shell"><div className="container"><Link className="back-link" href="/providers"><ArrowLeft size={16} /> All providers</Link>{loading ? <p className="loading-line">Loading provider…</p> : error || !provider ? <div className="state-panel"><h2>Provider unavailable</h2><p>{error}</p><Link className="button button-primary" href="/providers">Browse providers</Link></div> : <div className="detail-grid"><div><h1 className="detail-title">{provider.businessName}</h1><div className="detail-meta"><span><MapPin size={15} /> {provider.city}</span><span><Clock3 size={15} /> {provider.specialty}</span></div><p className="detail-bio">{provider.bio}</p><h2 className="section-title">Appointments & services</h2>{provider.services.map((service) => <div className="service-row" key={service.id}><div><strong>{service.name}</strong><p>{service.durationMinutes} minutes {service.description ? ` · ${service.description}` : ''}</p></div><span className="price">{money(service.pricePaise)}</span></div>)}{!provider.services.length && <p className="loading-line">No services are available yet.</p>}</div><aside className="booking-box" aria-label="Book an appointment"><h2>Choose your visit.</h2><p>Select a service, then pick a time.</p><label className="field"><span>Service</span><select className="input" value={serviceId} onChange={(event) => setServiceId(event.target.value)} disabled={!provider.services.length}>{provider.services.map((service) => <option key={service.id} value={service.id}>{service.name} · {money(service.pricePaise)}</option>)}</select></label><label className="field"><span>Date</span><input className="input" type="date" min={localDate(provider.timezone)} value={date} onChange={(event) => setDate(event.target.value)} /></label><span className="field-label">Available times · {provider.timezone.replace('_', ' ')}</span>{slotsLoading ? <p className="loading-line" role="status">Checking availability…</p> : slots.length ? <div className="slot-grid">{slots.map((slot) => <button className="slot-choice" type="button" aria-pressed={slotId === slot.id} key={slot.id} onClick={() => { setSlotId(slot.id); requestKey.current = null; setBookingError(''); }}>{appointmentTime(slot.startTime, provider.timezone)}</button>)}</div> : <p className="loading-line">No openings on this date. Try another day.</p>}    <label className="field"><span>Notes for the provider (optional)</span><textarea className="input" rows={2} maxLength={500} placeholder="Share anything helpful ahead of your visit." value={notes} onChange={(event) => { setNotes(event.target.value); requestKey.current = null; }} /></label>
    {bookingError && <p className="inline-error" role="alert">{bookingError}</p>}<button className="button button-primary" disabled={!slotId || booking} onClick={reserve}>{booking ? 'Confirming…' : 'Confirm appointment'} <ArrowRight size={17} /></button><p className="fine-print">{selected ? `${selected.durationMinutes} minutes · ${money(selected.pricePaise)}. ` : ''}You can cancel up to two hours before your visit.</p></aside></div>}</div></main>;
}
