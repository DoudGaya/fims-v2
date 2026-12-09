'use client';
import {use,Suspense} from 'react';
import {ClusterEditor} from '@/components/workspace/cluster-form';
export default function EditClusterPage({params}:{params:Promise<{id:string}>}){const {id}=use(params);return <Suspense fallback={<p>Loading cluster…</p>}><ClusterEditor id={id}/></Suspense>;}
