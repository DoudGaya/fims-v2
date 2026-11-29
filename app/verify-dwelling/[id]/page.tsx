import prisma from '@/lib/prisma';
import { MapPin, Home, Users, Zap, ExternalLink } from 'lucide-react';
import { formatFullName } from '@/lib/textUtils';
import { maskIdentifier, recordLabel, registryDate } from '@/lib/registry-display';
import { AddressDetails, MissingVerification, UnavailableVerification, VerificationField, VerificationHeading, VerificationLayout, VerificationStatus } from '@/components/portal/verification';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Verify a dwelling | CCSA FIMS', robots: { index: false, follow: false } };

export default async function VerifyDwellingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const reference = id.trim();
  const result = await prisma.household.findFirst({
    where: { OR: [{ houseNumber: reference }, { id: reference }, { offlineId: reference }] },
    include: { agent: { select: { displayName: true, firstName: true, lastName: true } } },
  }).then(record => ({ record, available: true as const })).catch(error => {
    console.error('Dwelling verification unavailable:', error);
    return { record: null, available: false as const };
  });
  if (!result.available) return <UnavailableVerification kind="dwelling" />;
  const household = result.record;
  if (!household) return <MissingVerification kind="dwelling" id={reference} />;

  const fullName = formatFullName(household.headFirstName, household.headMiddleName, household.headLastName);
  const hasCoordinates = household.latitude != null && household.longitude != null &&
    Number.isFinite(household.latitude) && Number.isFinite(household.longitude);
  const mapsUrl = hasCoordinates ? `https://www.google.com/maps?q=${household.latitude},${household.longitude}` : null;
  const agentName = household.agent?.displayName || formatFullName(household.agent?.firstName, null, household.agent?.lastName);
  return <VerificationLayout>
    <VerificationHeading type="Dwelling registry" title="Dwelling verification" description="Compare the reference and address below with your dwelling slip. This page shows the current CCSA registry record." />
    <VerificationStatus title="Registry record found">The dwelling reference matches a record captured on {registryDate(household.createdAt)}. Intervention and identity checks are listed separately below.</VerificationStatus>
    <section className="verification-panel mb-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0"><p className="text-xs text-muted-foreground">Dwelling reference</p><h2 className="verification-id mt-2 text-lg font-semibold sm:text-xl">{household.houseNumber}</h2></div>
        <span className="rounded-md border border-border bg-muted px-3 py-1.5 text-xs font-medium">{recordLabel(household.interventionStatus)}</span>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Last updated {registryDate(household.updatedAt)}</p>
    </section>
    <div className="grid items-start gap-5 md:grid-cols-2">
      <section className="verification-panel">
        <h2 className="mb-5 flex items-center gap-2 font-semibold"><MapPin className="h-4 w-4 text-muted-foreground" />Dwelling address</h2>
        <AddressDetails data={household} />
        <dl className="verification-fields mt-5 border-t border-border pt-5">
          <VerificationField label="Dwelling type">{recordLabel(household.houseType)}</VerificationField>
          <VerificationField label="GPS coordinates">{hasCoordinates ? `${household.latitude!.toFixed(6)}, ${household.longitude!.toFixed(6)}` : 'Not recorded'}</VerificationField>
        </dl>
        {mapsUrl && <a className="public-button mt-5" href={mapsUrl} target="_blank" rel="noopener noreferrer">View location on map <ExternalLink className="h-3.5 w-3.5" /></a>}
      </section>
      <section className="verification-panel">
        <h2 className="mb-5 flex items-center gap-2 font-semibold"><Home className="h-4 w-4 text-muted-foreground" />Household record</h2>
        <p className="mb-5 text-lg font-medium">{fullName}</p>
        <dl className="verification-fields">
          <VerificationField label="National identity number">{maskIdentifier(household.headNin)}</VerificationField>
          <VerificationField label="Identity check">{household.headNinVerified ? 'NIN verified' : 'Not verified'}</VerificationField>
          <VerificationField label="Phone">{maskIdentifier(household.headPhone)}</VerificationField>
          <VerificationField label="Phone check">{household.headPhoneVerified ? 'Phone validated' : 'Not validated'}</VerificationField>
          <VerificationField label="Household members">{household.totalHouseholdMembers.toLocaleString('en-GB')}</VerificationField>
          <VerificationField label="Captured by">{agentName || 'Not recorded'}</VerificationField>
        </dl>
        <p className="mt-5 border-t border-border pt-4 text-xs leading-5 text-muted-foreground">Personal identifiers are masked on this public page.</p>
      </section>
      <section className="verification-panel md:col-span-2">
        <h2 className="mb-5 flex items-center gap-2 font-semibold"><Zap className="h-4 w-4 text-muted-foreground" />Energy & connectivity</h2>
        <dl className="verification-fields sm:grid-cols-4">
          <VerificationField label="Primary energy">{household.primaryEnergySource || 'Not recorded'}</VerificationField>
          <VerificationField label="Water source">{household.waterSource || 'Not recorded'}</VerificationField>
          <VerificationField label="Network">{[household.telcoProviders.join(', '), household.networkType].filter(Boolean).join(' · ') || 'Not recorded'}</VerificationField>
          <VerificationField label="Productive energy use">{household.hasPUE ? household.pueType || 'Recorded' : 'Not recorded as a PUE adopter'}</VerificationField>
        </dl>
        {household.pueEquipment.length > 0 && <p className="mt-5 text-sm text-muted-foreground">Equipment: {household.pueEquipment.join(', ')}</p>}
      </section>
    </div>
    <p className="mt-6 flex items-start gap-2 text-xs leading-5 text-muted-foreground"><Users className="mt-0.5 h-4 w-4 shrink-0" />Registration confirms the presence of a record. It does not, by itself, confirm eligibility, approval or receipt of an intervention.</p>
  </VerificationLayout>;
}
