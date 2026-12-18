export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export type Service = { id: string; name: string; description?: string | null; durationMinutes: number; pricePaise: number };
export type Provider = { id: string; businessName: string; specialty: string; bio: string; city: string; address?: string | null; timezone: string; services: Service[] };
export type Slot = { id: string; startTime: string; endTime: string; providerId: string; serviceId: string };
export type Booking = { id: string; status: string; amountPaise: number; notes?: string | null; slotId: string; provider: Pick<Provider, 'id' | 'businessName' | 'city' | 'timezone'>; service: Pick<Service, 'id' | 'name' | 'durationMinutes'>; slot: Pick<Slot, 'id' | 'startTime' | 'endTime'> };
export type User = { id: string; email: string; firstName: string; lastName: string; role: 'CUSTOMER' | 'PROVIDER' | 'ADMIN' };

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

export async function api<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: 'include',
    headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers },
    cache: 'no-store',
  });
  if (!response.ok) {
    let body: { error?: string; message?: string } = {};
    try { body = await response.json(); } catch { /* Network proxy returned no JSON. */ }
    throw new ApiError(response.status, body.error || 'REQUEST_FAILED', body.message || `Request failed (${response.status})`);
  }
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export function money(paise: number): string { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(paise / 100); }
export function appointmentTime(iso: string, timezone: string): string { return new Intl.DateTimeFormat('en-IN', { timeZone: timezone, hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(iso)); }
export function appointmentDate(iso: string, timezone: string): string { return new Intl.DateTimeFormat('en-IN', { timeZone: timezone, weekday: 'long', month: 'long', day: 'numeric' }).format(new Date(iso)); }
