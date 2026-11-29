'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { ArrowUpRight } from 'lucide-react';
import { ThemeToggle } from '@/components/ui/theme-toggle';

const links = [
  ['Overview', '/fims'], ['Agri-business', '/agribusiness'],
  ['API documentation', '/docs'], ['Request access', '/access'],
];

export function PublicHeader() {
  const pathname = usePathname();
  return (
    <header className="public-header border-b border-border bg-card">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:block focus:p-3">Skip to content</a>
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <Link href="/fims" aria-label="CCSA FIMS home" className="flex shrink-0 items-center gap-3">
          <Image src="/ccsa-logo.png" alt="CCSA" width={112} height={42} className="h-10 w-28 object-contain" priority />
          <span className="hidden border-l border-border pl-3 text-xs leading-5 text-muted-foreground sm:block">Field Information<br /><strong className="font-medium text-foreground">Management System</strong></span>
        </Link>
        <nav aria-label="Public navigation" className="hidden items-center gap-1 lg:flex">
          {links.map(([label, href]) => <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined} className={`rounded-md px-3 py-2 text-sm transition-colors ${pathname === href ? 'bg-accent font-medium text-accent-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}>{label}</Link>)}
        </nav>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link href="/auth/signin" className="public-button public-button-primary text-sm">Sign in <ArrowUpRight className="h-4 w-4" /></Link>
        </div>
      </div>
      <nav aria-label="Mobile public navigation" className="flex gap-1 overflow-x-auto border-t border-border px-4 py-2 lg:hidden">
        {links.map(([label, href]) => <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined} className={`shrink-0 rounded-md px-3 py-2 text-xs ${pathname === href ? 'bg-accent font-medium text-accent-foreground' : 'text-muted-foreground'}`}>{label}</Link>)}
      </nav>
    </header>
  );
}
