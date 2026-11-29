import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';

export function PortalBrandFooter() {
  return <footer className="border-t border-border bg-card text-muted-foreground">
    <div className="mx-auto grid max-w-7xl gap-8 px-5 py-10 sm:px-8 md:grid-cols-[1fr_auto]">
      <div className="max-w-md">
        <Image src="/ccsa-logo.png" alt="CCSA" width={100} height={38} className="mb-3 h-9 w-24 object-contain" />
        <p className="text-sm font-medium text-foreground">Centre for Climate-Smart Agriculture</p>
        <p className="mt-1 text-sm">Cosmopolitan University Abuja, Nigeria</p>
        <p className="mt-3 text-xs leading-5">Connecting field records, communities and agricultural programmes.</p>
      </div>
      <nav aria-label="Footer navigation" className="grid grid-cols-2 content-start gap-x-10 gap-y-3 text-sm">
        {([['About FIMS', '/fims'], ['Agri-business', '/agribusiness'], ['API documentation', '/docs'], ['Request access', '/access'], ['Privacy policy', '/privacy'], ['Account deletion', '/delete-account']] as const).map(([label, href]) => <Link key={href} href={href} className="inline-flex items-center gap-1.5 hover:text-foreground">{label}<ArrowUpRight className="h-3 w-3" /></Link>)}
      </nav>
    </div>
    <div className="mx-auto max-w-7xl border-t border-border px-5 py-4 text-xs sm:px-8">© {new Date().getFullYear()} CCSA · Cosmopolitan University Abuja</div>
  </footer>;
}