import {Suspense} from 'react';
import {ClusterEditor} from '@/components/workspace/cluster-form';
export default function CreateClusterPage(){return <Suspense fallback={<p>Loading cluster form…</p>}><ClusterEditor/></Suspense>;}
