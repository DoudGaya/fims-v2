import type { ReactNode } from 'react';
import { CheckCircle2, FileCheck2, CircleAlert } from 'lucide-react';
import Link from 'next/link';
import { PublicHeader } from './public-header';
import { PortalBrandFooter } from './portal-brand-footer';
import { registryAddress, type RegistryAddress } from '@/lib/registry-display';

export function VerificationLayout({ children }: { children: ReactNode }) {
  return <div className="public-site min-h-screen bg-background text-foreground"><PublicHeader /><main id="main-content" className="verification-page">{children}</main><PortalBrandFooter /></div>;
}

export function VerificationHeading({ type, title, description }: { type: string; title: string; description: string }) {
  return <div className="mb-7"><p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground"><FileCheck2 className="h-4 w-4" />CCSA public verification · {type}</p><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p></div>;
}

export function VerificationStatus({ title, children, valid = true }: { title: string; children: ReactNode; valid?: boolean }) {
  const Icon = valid ? CheckCircle2 : CircleAlert;
  return <div className={`mb-6 flex items-start gap-3 rounded-xl border p-4 sm:p-5 ${valid ? 'border-status-success/20 bg-status-success-soft text-status-success' : 'border-status-warning/20 bg-status-warning-soft text-status-warning'}`}><Icon className="mt-0.5 h-5 w-5 shrink-0" /><div><h2 className="font-semibold">{title}</h2><div className="mt-1 text-sm leading-6">{children}</div></div></div>;
}

export function VerificationField({ label, children }: { label: string; children: ReactNode }) {
  return <div><dt>{label}</dt><dd>{children || 'Not recorded'}</dd></div>;
}

export function AddressDetails({ data }: { data: RegistryAddress }) {
  const address = registryAddress(data);
  return <>
    <address className="verification-address mb-5"><span className="block font-medium">{address.street || 'Street address not recorded'}</span><span className="block text-muted-foreground">{address.locality}</span></address>
    <dl className="verification-fields"><VerificationField label="Ward">{address.ward}</VerificationField><VerificationField label="Polling unit">{address.pollingUnit}</VerificationField></dl>
  </>;
}

export function MissingVerification({ kind, id }: { kind: 'dwelling' | 'certificate'; id: string }) {
  return <VerificationLayout><VerificationHeading type={kind} title="Record not found" description="We could not match this reference to a CCSA registry record." /><VerificationStatus title="Unable to confirm this record" valid={false}><p>Check the reference on your document or scan its QR code again.</p></VerificationStatus><div className="verification-panel"><p className="text-xs text-muted-foreground">Reference provided</p><p className="verification-id mt-2">{id}</p><p className="mt-5 text-sm leading-6 text-muted-foreground">A missing record does not confirm that a document is valid. If the reference is correct, contact the CCSA team that issued it.</p><Link href="/fims" className="public-button mt-5">Return to FIMS</Link></div></VerificationLayout>;
}

export function UnavailableVerification({ kind }: { kind: 'dwelling' | 'certificate' }) {
  return <VerificationLayout><VerificationHeading type={kind} title="Verification temporarily unavailable" description="We could not reach the registry to complete this check. Please try again in a moment." /><VerificationStatus title="This record has not been checked" valid={false}>A connection problem does not tell us whether a document is valid. Please wait for a successful registry check before relying on it.</VerificationStatus><Link href="/fims" className="public-button">Return to FIMS</Link></VerificationLayout>;
}
