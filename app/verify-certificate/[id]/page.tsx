import prisma from '@/lib/prisma';
import { FileText, UserRound, MapPin } from 'lucide-react';
import { formatFullName } from '@/lib/textUtils';
import { maskIdentifier, recordLabel, registryDate } from '@/lib/registry-display';
import { AddressDetails, MissingVerification, UnavailableVerification, VerificationField, VerificationHeading, VerificationLayout, VerificationStatus } from '@/components/portal/verification';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Verify a certificate | CCSA FIMS', robots: { index: false, follow: false } };

export default async function VerifyCertificatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await prisma.certificate.findUnique({
    where: { certificateId: id.trim() },
    include: { farmer: { include: { farms: true, cluster: true } } },
  }).then(record => ({ record, available: true as const })).catch(error => {
    console.error('Certificate verification unavailable:', error);
    return { record: null, available: false as const };
  });
  if (!result.available) return <UnavailableVerification kind="certificate" />;
  const certificate = result.record;
  if (!certificate) return <MissingVerification kind="certificate" id={id} />;
  const { farmer } = certificate;
  const expired = certificate.expiryDate != null && certificate.expiryDate < new Date();
  const active = certificate.status.toLowerCase() === 'active' && !expired;
  return <VerificationLayout>
    <VerificationHeading type="Farmer certificate" title="Certificate verification" description="Check the certificate reference, holder and address against the document you received." />
    <VerificationStatus title={active ? 'Certificate record confirmed' : 'Certificate is not active'} valid={active}>
      {active ? 'This certificate reference is recorded by CCSA.' : `The recorded certificate status is ${expired ? 'Expired' : recordLabel(certificate.status)}. Contact CCSA before relying on this document.`}
    </VerificationStatus>
    <section className="verification-panel mb-5">
      <h2 className="mb-5 flex items-center gap-2 font-semibold"><FileText className="h-4 w-4 text-muted-foreground" />Certificate details</h2>
      <dl className="verification-fields sm:grid-cols-[2fr_1fr_1fr]">
        <VerificationField label="Certificate reference"><span className="verification-id">{certificate.certificateId}</span></VerificationField>
        <VerificationField label="Issued on">{registryDate(certificate.issuedDate)}</VerificationField>
        <VerificationField label="Certificate status">{expired ? 'Expired' : recordLabel(certificate.status)}</VerificationField>
      </dl>
    </section>
    <div className="grid items-start gap-5 md:grid-cols-2">
      <section className="verification-panel">
        <h2 className="mb-5 flex items-center gap-2 font-semibold"><UserRound className="h-4 w-4 text-muted-foreground" />Certificate holder</h2>
        <p className="mb-5 text-lg font-medium">{formatFullName(farmer.firstName, farmer.middleName, farmer.lastName)}</p>
        <dl className="verification-fields">
          <VerificationField label="National identity number">{maskIdentifier(farmer.nin)}</VerificationField>
          <VerificationField label="Registration status">{recordLabel(farmer.status)}</VerificationField>
          <VerificationField label="Registered on">{registryDate(farmer.registrationDate)}</VerificationField>
          <VerificationField label="Registered farms">{farmer.farms.length.toLocaleString('en-GB')}</VerificationField>
          <VerificationField label="Cluster">{farmer.cluster?.title || 'Not assigned'}</VerificationField>
        </dl>
      </section>
      <section className="verification-panel">
        <h2 className="mb-5 flex items-center gap-2 font-semibold"><MapPin className="h-4 w-4 text-muted-foreground" />Registered address</h2>
        <AddressDetails data={farmer} />
      </section>
    </div>
    <p className="mt-6 text-xs leading-5 text-muted-foreground">Certificate status and farmer registration status are separate checks. Personal identifiers are masked on this public page.</p>
  </VerificationLayout>;
}
