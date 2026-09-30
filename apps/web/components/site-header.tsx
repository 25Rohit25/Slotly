'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from './auth-provider';

export function SiteHeader() {
  const pathname = usePathname();
  const { user, ready } = useAuth();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return <header className="site-header"><div className="container header-inner">
    <Link className="brand" href="/" onClick={close} aria-label="Slotly home"><span className="brand-mark" aria-hidden="true"><span /></span>Slotly</Link>
    <button className="mobile-menu" type="button" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X size={22} /> : <Menu size={22} />}</button>
    <nav className={`header-nav ${open ? 'is-open' : ''}`} aria-label="Main navigation">
      <Link onClick={close} aria-current={pathname === '/providers' ? 'page' : undefined} href="/providers">Find care</Link>
      <Link onClick={close} href="/register?role=PROVIDER">For providers</Link>
      {ready && user ? <Link onClick={close} href="/dashboard">My appointments <ArrowUpRight size={16} /></Link> : <Link onClick={close} href="/login">Sign in <ArrowUpRight size={16} /></Link>}
    </nav>
  </div></header>;
}
