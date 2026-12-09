import prisma from './prisma';
import {hierarchyReady} from './cluster-hierarchy';
import {locationKey} from './location-hierarchy';
import {captureOwner,type ReviewEntity,enrollmentRecord} from './enrollment-review';
/** Review cues are evidence for a human decision, never automatic rejection or relocation. */
export async function enrollmentReviewHints(entity:ReviewEntity,record:Awaited<ReturnType<typeof enrollmentRecord>>){
 const r=record as unknown as Record<string,any>,farm=entity==='farm',warnings:string[]=[],lat=r[farm?'farmLatitude':'latitude'],lng=r[farm?'farmLongitude':'longitude'];
 if(typeof lat!=='number'||typeof lng!=='number'||lat===0&&lng===0)warnings.push('GPS coordinates are missing or unusable.');
 else if(lat<3||lat>15||lng<2||lng>15.5)warnings.push('Recorded GPS is outside the broad Nigeria map extent. Verify the capture location; this is not a polling-unit boundary check.');
 if(r.accuracy>100)warnings.push('Recorded GPS accuracy exceeds 100 metres. Check whether the location needs recapturing.');
 const owner=captureOwner(record);
 if(owner&&await hierarchyReady()){
 const assignments=await prisma.agentClusterAssignment.findMany({where:{userId:owner,startsAt:{lte:record.createdAt},OR:[{endsAt:null},{endsAt:{gt:record.createdAt}}]},include:{cluster:{select:{placement:true}}}});
 const location={state:r[farm?'farmState':'state'],lga:r[farm?'farmLocalGovernment':'lga'],ward:r[farm?'farmWard':'ward'],pollingUnit:r[farm?'farmPollingUnit':'pollingUnit']};
 if(assignments.length&&!assignments.some(a=>(['state','lga','ward','pollingUnit'] as const).every(key=>{const assigned=a[key]||a.cluster.placement?.[key];return !assigned||!!location[key]&&locationKey(assigned)===locationKey(location[key]);})))warnings.push('Capture location differs from the posting recorded for this agent at capture time. Confirm posting history and field evidence.');
 }
 return warnings;
}
