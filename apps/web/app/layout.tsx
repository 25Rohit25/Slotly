import type { Metadata } from 'next';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/newsreader';
import { AuthProvider } from '@/components/auth-provider';
import { SiteHeader } from '@/components/site-header';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Slotly — Care, on your calendar', template: '%s | Slotly' },
  description: 'A clearer way to find a provider and book a time that works.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><AuthProvider><SiteHeader />{children}<footer className="site-footer"><div className="container footer-inner"><div><span className="brand brand-footer"><span className="brand-mark" aria-hidden="true"><span /></span>Slotly</span><p>Good care starts with a little clarity.</p></div><div className="footer-links"><a href="/providers">Find care</a><a href="/register?role=PROVIDER">For providers</a><a href="/dashboard">Your account</a></div></div><div className="container footer-bottom"><span>© {new Date().getFullYear()} Slotly</span><span>Demo platform · Not for medical emergencies</span></div></footer></AuthProvider></body></html>;
}
