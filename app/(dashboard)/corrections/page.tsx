import {Metadata} from 'next';
import {CorrectionsHub} from '@/components/workspace/corrections-hub';
export const metadata:Metadata={title:'Corrections & Agent Responses',description:'Review returned farmer, farm and household records, agent responses and approved corrections.'};
export default function CorrectionsPage(){return <CorrectionsHub/>;}
