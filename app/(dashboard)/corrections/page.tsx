import { Metadata } from 'next';
import CorrectionsClient from './CorrectionsClient';

export const metadata: Metadata = {
  title: 'Correction Audit Log | CCSA',
  description: 'View farmer record corrections made by field agents',
};

export default function CorrectionsPage() {
  return <><a href="/corrections/enrollments" className="mb-5 inline-flex rounded-md border bg-card px-4 py-3 text-sm font-medium text-primary">Enrollment corrections → Returned farmers, farms & households</a><CorrectionsClient /></>;
}
