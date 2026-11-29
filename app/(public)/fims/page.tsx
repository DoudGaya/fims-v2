import Link from 'next/link';
import { ArrowRight, UsersRound, MapPinned, House, ChartNoAxesCombined, Sprout, Database, ScanLine, FileCheck2, BriefcaseBusiness, Code2, Fingerprint, ShieldCheck, Globe2 } from 'lucide-react';
import { publicMetadata, serializeJsonLd, siteUrl } from '@/lib/seo';

export const metadata = publicMetadata('/fims');

const modules = [
  { title: 'Farmers & farms', icon: Sprout, text: 'Organise farmer profiles, crop records, farm areas and captured boundaries.' },
  { title: 'Household interventions', icon: House, text: 'Connect dwelling records with residents, energy access and productive use.' },
  { title: 'Agents & clusters', icon: UsersRound, text: 'Coordinate field teams, assignments and registrations across locations.' },
  { title: 'Maps & geography', icon: MapPinned, text: 'Explore captured locations and farm boundaries in their geographic context.' },
  { title: 'Reports & analytics', icon: ChartNoAxesCombined, text: 'Follow registration trends, compare locations and inspect the records behind totals.' },
  { title: 'Certificates & verification', icon: FileCheck2, text: 'Check issued certificate references and dwelling records through their public links.' },
];
const capabilities = [
  { icon: MapPinned, title: 'GPS farm boundary mapping', text: 'Capture farm locations and polygon boundaries, connect parcels to their owners, and review recorded areas alongside crop and location details.' },
  { icon: Globe2, title: 'Geospatial analysis & GIS', text: 'Explore farm distribution on a map and use available spatial analysis tools to understand land coverage and support field review.' },
  { icon: Fingerprint, title: 'Identity checks', text: 'Connect farmer and household registrations with identity information and NIN verification where enabled. Keep recorded identity checks distinct from registration status.' },
  { icon: ShieldCheck, title: 'Field validation & review', text: 'Track capture, validation and verification through explicit record statuses. Supervisors can inspect individual records and follow up on information that needs attention.' },
  { icon: ChartNoAxesCombined, title: 'Programme reporting', text: 'Compare registration activity, locations, crops, agents and clusters. Use filtered reports and underlying records to understand the figures behind a programme.' },
  { icon: Code2, title: 'Scoped partner API', text: 'Approved organisations can request access to supported REST endpoints. Access scopes and documented redaction rules define the data available to each integration.' },
];
const dataScopes = [
  { scope: 'Farmer registry', description: 'Farmer registration, demographics, location and status within the approved access scope.', endpoint: '/api/v1/farmers' },
  { scope: 'Farm plots', description: 'Recorded crops, farm sizes, seasons and location information for captured parcels.', endpoint: '/api/v1/farms' },
  { scope: 'Cluster data', description: 'Organisational units connecting farmer records with programme clusters and geography.', endpoint: '/api/v1/clusters' },
  { scope: 'Aggregated analytics', description: 'Supported totals, state and crop breakdowns, registration statuses and trends.', endpoint: '/api/v1/analytics' },
];
const faqs = [
  { question: 'What is CCSA FIMS?', answer: 'FIMS is the Centre for Climate-Smart Agriculture’s information platform at Cosmopolitan University Abuja. It connects farmer and farm registrations, field teams, household records and agricultural programme reporting.' },
  { question: 'Who can request access to the FIMS API?', answer: 'Organisations, research institutions and programme partners can submit their use case through the API access request form. Access is reviewed by CCSA and limited to the approved scopes.' },
  { question: 'How do I verify a farmer certificate or dwelling slip?', answer: 'Scan the QR code on the document to open its public verification page. Compare the reference, name and address with the registry record. Record registration and intervention approval are separate checks.' },
];

export default function FimsLandingPage() {
  return <div>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd({
      '@context': 'https://schema.org', '@type': 'FAQPage', '@id': `${siteUrl}/fims#questions`,
      mainEntity: faqs.map(faq => ({ '@type': 'Question', name: faq.question, acceptedAnswer: { '@type': 'Answer', text: faq.answer } })),
    }) }} />
    <section className="relative isolate overflow-hidden bg-linear-to-br from-[#013358] via-[#014a7a] to-[#016a8a] text-white">
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-32 h-96 w-96 rounded-full bg-teal-300/10 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'radial-gradient(circle, #ffffff 1px, transparent 1px)', backgroundSize: '28px 28px' }} />
      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[1.2fr_1fr] lg:gap-16">
        <div>
          <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-[#dceaf3]"><Sprout className="h-3.5 w-3.5" />Centre for Climate-Smart Agriculture · CCSA</p>
          <h1 className="max-w-xl text-4xl font-semibold leading-[1.12] tracking-tight sm:text-5xl">Nigeria&apos;s farmer<br /><span className="text-teal-200">information platform.</span></h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-[#dceaf3]">FIMS connects farmer registration, GPS farm mapping, identity checks and field validation to support climate-smart agricultural programmes and clearer decisions.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/access" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-white px-4 py-3 text-sm font-semibold text-[#013358] transition hover:bg-[#edf3f6] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">Request API access <ArrowRight className="h-4 w-4" /></Link>
            <Link href="/docs" className="inline-flex min-h-11 items-center justify-center rounded-lg border border-white/30 bg-white/10 px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/20">View API documentation</Link>
            <Link href="/agribusiness" className="inline-flex min-h-11 items-center gap-2 px-1 py-3 text-sm font-medium text-white underline-offset-4 hover:underline">Agri-business hub <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <p className="mt-5 text-xs text-[#dceaf3]">An initiative of CCSA at Cosmopolitan University Abuja, Nigeria.</p>
        </div>
        <div className="rounded-2xl border border-white/20 bg-black/15 p-5 backdrop-blur-sm sm:p-7">
          <div className="mb-5 flex items-center justify-between border-b border-white/20 pb-4"><span className="text-sm font-semibold">From field to insight</span><Sprout className="h-5 w-5 text-teal-200" /></div>
          <div className="space-y-3">
            {[
              { icon: ScanLine, label: 'Capture in the field', text: 'People, plots and dwelling records', number: '01' },
              { icon: Database, label: 'Organise connected records', text: 'Locations, teams and programme status', number: '02' },
              { icon: ChartNoAxesCombined, label: 'Understand the bigger picture', text: 'Trends, comparisons and useful reports', number: '03' },
            ].map(({ icon: Icon, label, text, number }) => <div key={label} className="flex items-center gap-4 rounded-xl border border-white/15 bg-white/10 p-4"><Icon className="h-5 w-5 shrink-0 text-teal-200" /><div className="min-w-0 flex-1"><p className="text-sm font-medium">{label}</p><p className="mt-1 text-xs leading-5 text-[#dceaf3]">{text}</p></div><span className="text-xs tabular-nums text-[#dceaf3]">{number}</span></div>)}
          </div>
          <p className="mt-5 text-xs leading-5 text-[#dceaf3]">Field operations, connected records and programme oversight in one workspace.</p>
        </div>
      </div>
    </section>
    <section className="mx-auto grid max-w-7xl gap-10 px-5 py-14 sm:px-8 lg:grid-cols-[1.1fr_1fr]">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">About FIMS</p>
        <h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">Built for programme integrity.</h2>
        <p className="mt-4 text-sm leading-7 text-muted-foreground">The Centre for Climate-Smart Agriculture at Cosmopolitan University Abuja developed FIMS to bring agricultural field information into one connected registry. Farmer profiles, mapped farms, agent assignments and programme clusters provide context for each record.</p>
        <p className="mt-4 text-sm leading-7 text-muted-foreground">Capture and review tools help teams identify incomplete information, inspect locations and follow registration progress. Programme managers can move from a national or state summary to the records that explain it, supporting beneficiary targeting, field follow-up and impact reporting.</p>
      </div>
      <div className="rounded-xl border border-border bg-card p-6">
        <h3 className="font-semibold">A clearer path from capture to review</h3>
        <ol className="mt-5 grid gap-4 sm:grid-cols-2">{['Agent field capture', 'Identity information & checks', 'GPS location & farm boundary', 'Supervisor review', 'Record validation', 'Verification status'].map((step, i) => <li key={step} className="flex items-center gap-3 text-sm"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">{i + 1}</span>{step}</li>)}</ol>
        <p className="mt-5 border-t border-border pt-4 text-xs leading-5 text-muted-foreground">The status on an individual record shows its current stage. Captured records are not automatically verified.</p>
      </div>
    </section>
    <section className="border-y border-border bg-card">
      <div className="mx-auto max-w-7xl px-5 py-14 sm:px-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Field data & technology</p>
        <h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">From geospatial capture to useful intelligence.</h2>
        <div className="mt-8 grid gap-x-8 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
          {capabilities.map(({ icon: Icon, title, text }) => <article key={title}><Icon className="mb-4 h-5 w-5 text-chart-2" /><h3 className="font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{text}</p></article>)}
        </div>
      </div>
    </section>
    <section className="mx-auto max-w-7xl px-5 py-14 sm:px-8">
      <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">The FIMS workspace</p>
      <h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">Connected records. Practical tools.</h2>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{modules.map(({ title, icon: Icon, text }) => <article key={title} className="rounded-xl border border-border bg-card p-6"><Icon className="mb-5 h-5 w-5 text-chart-2" /><h3 className="font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{text}</p></article>)}</div>
    </section>
    <section id="api-data" className="border-y border-border bg-card">
      <div className="mx-auto max-w-7xl px-5 py-14 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-5"><div><p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">For developers & programme partners</p><h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">What data is available through the API?</h2></div><Link href="/docs" className="public-button">Read the API documentation <ArrowRight className="h-4 w-4" /></Link></div>
        <p className="mt-4 max-w-3xl text-sm leading-6 text-muted-foreground">Request access to the datasets relevant to your use case. Approved scopes determine which endpoints your organisation can use; the documentation explains field redaction and access requirements.</p>
        <div className="mt-7 grid gap-4 md:grid-cols-2">{dataScopes.map(({ scope, description, endpoint }) => <article key={scope} className="rounded-xl border border-border p-5"><h3 className="font-semibold">{scope}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p><code className="mt-4 inline-block max-w-full break-all rounded bg-muted px-2 py-1 text-xs text-primary">{endpoint}</code></article>)}</div>
      </div>
    </section>
    <section id="questions" className="mx-auto max-w-4xl px-5 py-14 sm:px-8">
      <h2 className="text-2xl font-semibold tracking-tight">Common questions</h2>
      <div className="mt-6 divide-y divide-border border-y border-border">{faqs.map(faq => <details key={faq.question} className="group py-5"><summary className="cursor-pointer font-medium focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">{faq.question}</summary><p className="mt-3 text-sm leading-7 text-muted-foreground">{faq.answer}</p></details>)}</div>
    </section>
    <section className="border-t border-border bg-card">
      <div className="mx-auto max-w-7xl px-5 py-14 sm:px-8">
        <h2 className="text-2xl font-semibold tracking-tight">Choose your next step</h2>
        <div className="mt-7 grid gap-6 md:grid-cols-3">{[
          { icon: UsersRound, title: 'Join the field team', text: 'Apply to support CCSA field operations.', label: 'Agent application', href: '/apply/agent' },
          { icon: BriefcaseBusiness, title: 'Partner with CCSA', text: 'Explore agricultural and value-chain partnerships.', label: 'Partnership opportunities', href: '/agribusiness' },
          { icon: Code2, title: 'Build with FIMS data', text: 'Tell us about your organisation and the access you need.', label: 'Request API access', href: '/access' },
        ].map(({ icon: Icon, title, text, label, href }) => <div key={title} className="border-l-2 border-border pl-5"><Icon className="mb-4 h-5 w-5 text-muted-foreground" /><h3 className="font-medium">{title}</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">{text}</p><Link href={href} className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline">{label}<ArrowRight className="h-4 w-4" /></Link></div>)}</div>
      </div>
    </section>
  </div>;
}
