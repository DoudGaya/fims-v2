import { loadEnvConfig } from '@next/env';
import fs from 'node:fs/promises';
import prisma from '../../lib/prisma';
import { postingImportSchema,importCoordinatorPostings } from '../../lib/posting-import';
loadEnvConfig(process.cwd());
async function main(){
 const file=process.env.FIMS_POSTING_FILE,state=process.env.FIMS_POSTING_STATE;if(!file||!state)throw Error('Set FIMS_POSTING_FILE to the reviewed coordinator JSON and FIMS_POSTING_STATE to its confirmed state.');
 const inputFile=JSON.parse(await fs.readFile(file,'utf8')),clusters=await prisma.cluster.findMany({where:{title:{equals:'FundCo Ltd (Jigawa)',mode:'insensitive'}},select:{id:true}});
 if(clusters.length!==1)throw Error('Resolve the exact FundCo programme cluster before applying postings.');
 const apply=process.argv.includes('--apply');if(apply&&process.env.FIMS_POSTINGS_ACK!=='confirmed-phone-matches-only')throw Error('Review the preview first. The rollout acknowledgment must be confirmed-phone-matches-only.');
 const input=postingImportSchema.parse({clusterId:clusters[0].id,state,postings:inputFile.rows,preview:!apply}),result=await importCoordinatorPostings(input,null);
 if(process.env.FIMS_AUDIT_DIR){await fs.mkdir(process.env.FIMS_AUDIT_DIR,{recursive:true});await fs.writeFile(`${process.env.FIMS_AUDIT_DIR}/posting-${apply?'applied':'preview'}-${Date.now()}.json`,JSON.stringify(result,null,2));}
 console.log(JSON.stringify({preview:result.preview,confirmed:result.confirmed,created:result.created,alreadyAssigned:result.alreadyAssigned,needsIdentityReview:result.needsIdentityReview.length,note:result.note}));
}
main().catch(e=>{console.error(e instanceof Error?e.message:'Posting import failed');process.exitCode=1;}).finally(()=>prisma.$disconnect());
