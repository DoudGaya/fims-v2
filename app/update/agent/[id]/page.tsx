import { Metadata } from 'next';
import UpdateAgentClient from './UpdateAgentClient';

export const metadata: Metadata = {
  title: 'Update Agent Profile | CCSA',
  description: 'Update your agent profile securely',
  robots: {index:false,follow:false},
  referrer: 'no-referrer',
};

export default async function UpdateAgentPage(props: { params: Promise<{ id: string }>; searchParams:Promise<{token?:string}> }) {
  const params = await props.params;
  const {token}=await props.searchParams;
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto">
        <UpdateAgentClient id={params.id} token={token||''} />
      </div>
    </div>
  );
}
