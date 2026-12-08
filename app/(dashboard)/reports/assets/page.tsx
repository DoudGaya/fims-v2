import { Suspense } from 'react';
import { AssetWorkspace } from '@/components/reporting/asset-workspace';
export default function Page(){return <Suspense fallback={<p>Preparing asset review…</p>}><AssetWorkspace/></Suspense>;}
