import { canonicalProviders } from '../telco';
import prisma from '../prisma';
import { householdClusterWhere,householdProgram } from '../household-program';
import { Prisma } from '@prisma/client';
import { clusterScope } from '../cluster-hierarchy';
import { HOUSEHOLD_OPERATION_SELECT } from './operations-service';
import { livestockGroups,type CapturedHousehold } from './operations';
import type { ExportDocument } from './export-model';
export async function clusterInsights(id:string,includeSubclusters=true,cutoff=new Date()){
  const scope=await clusterScope(id),ids=includeSubclusters?scope.ids:[id];
  return prisma.$transaction(async db=>{
    const program=await householdProgram(db),where=await householdClusterWhere(ids,scope.ready,db),programIncluded=!!program&&ids.includes(program.clusterId);
    const farmScope:Prisma.FarmWhereInput={createdAt:{lt:cutoff},OR:[{farmer:{clusterId:{in:ids},createdAt:{lt:cutoff}}},{household:{AND:[where,{createdAt:{lt:cutoff}}]}}]};
    const [farmerCount,farmerWithFarms,farmCount,farmArea,households,unattributedHouseholds]=await Promise.all([
      db.farmer.count({where:{clusterId:{in:ids},createdAt:{lt:cutoff}}}),db.farmer.count({where:{clusterId:{in:ids},createdAt:{lt:cutoff},farms:{some:{createdAt:{lt:cutoff}}}}}),db.farm.count({where:farmScope}),db.farm.aggregate({where:farmScope,_sum:{farmSize:true}}),
      db.household.findMany({where:{AND:[where,{createdAt:{lt:cutoff}}]},select:HOUSEHOLD_OPERATION_SELECT}),
      db.household.count({where:{createdAt:{lt:cutoff},...(scope.ready?{clusterAttribution:null}:{}),...(program?{agentId:null}:{})}})
    ]);
    const rows=households as CapturedHousehold[]|null;
    const totals=rows?rows.reduce((a,h)=>{const g=livestockGroups(h);a.households++;a.wives+=h.wivesCount;a.children+=h.childrenCount;a.members+=h.totalHouseholdMembers;a.smallRuminants+=g.smallRuminants;a.largeRuminants+=g.largeRuminants;a.equines+=g.equines;a.birds+=g.birds;a.otherAnimals+=g.otherAnimals;return a;},{households:0,wives:0,children:0,members:0,smallRuminants:0,largeRuminants:0,equines:0,birds:0,otherAnimals:0}):null;
    const counts=(values:string[])=>Object.entries(values.reduce((a,v)=>{a[v||'Not recorded']=(a[v||'Not recorded']||0)+1;return a;},{} as Record<string,number>)).map(([name,value])=>({name,value})).sort((a,b)=>b.value-a.value);
    const networks=rows?counts(rows.map(h=>h.networkType||'')):[],providers=rows?counts(rows.flatMap(h=>h.telcoProviders.length?canonicalProviders(h.telcoProviders):['Not recorded'])):[];
    const bands=(field:'childrenCount'|'wivesCount'|'otherDependentsCount')=>rows?counts(rows.map(h=>{const n=h[field];return n<=2?'0–2':n<=5?'3–5':n<=10?'6–10':n<=20?'11–20':'21+';})):[];
    const childrenBands=bands('childrenCount'),wivesBands=bands('wivesCount'),dependantBands=bands('otherDependentsCount');
    const cluster=scope.nodes.find(n=>n.id===id)!;
    const notes=['Includes each record once across the selected cluster and descendants. Farm counts include explicit farmer or household ownership and count each physical farm ID once.',programIncluded?'Households use saved links plus the administrator-confirmed programme ownership rule. Existing explicit links are preserved.':'Households use saved cluster attribution. Current agent postings do not relabel history.',`${unattributedHouseholds.toLocaleString()} households across FIMS remain outside saved or confirmed programme attribution.`, 'Provider selections overlap when a household reports multiple networks.'];
    const document:ExportDocument={title:`${cluster.title} · cluster report`,generatedAt:cutoff.toISOString(),scope:[`Cluster: ${cluster.path||cluster.title}`,`Descendants: ${includeSubclusters?'Included':'Excluded'}`,`Household attribution: ${programIncluded?'Confirmed programme ownership':scope.ready?'Saved record links':'Database update pending'}`],tables:[{title:'Farmer and farm coverage',columns:[{key:'name',label:'Measure'},{key:'value',label:'Count',kind:'number'}],rows:[{name:'Farmers',value:farmerCount},{name:'Farmers with farms',value:farmerWithFarms},{name:'Farmers without farms',value:farmerCount-farmerWithFarms},{name:'Farm records',value:farmCount},{name:'Hectares',value:farmArea._sum.farmSize||0}],notes},...(totals?[{title:'Attributed households and animals',columns:[{key:'name',label:'Measure'},{key:'value',label:'Count',kind:'number' as const}],rows:Object.entries(totals).map(([name,value])=>({name,value}))},{title:'Reported network coverage',columns:[{key:'name',label:'Network'},{key:'value',label:'Households',kind:'number' as const}],rows:networks},{title:'Reported providers · multi-select',columns:[{key:'name',label:'Provider'},{key:'value',label:'Households',kind:'number' as const}],rows:providers},...([['Children per household',childrenBands],['Wives per household',wivesBands],['Other dependants per household',dependantBands]] as const).map(([title,rows])=>({title,columns:[{key:'name',label:'Count band'},{key:'value',label:'Households',kind:'number' as const}],rows}))]:[])]};
    return {generatedAt:cutoff.toISOString(),ready:scope.ready,programIncluded,attributionBasis:programIncluded?`Confirmed programme: ${program?.title}`:'Saved cluster links',cluster,clusterIds:ids,farmerCount,farmerWithFarms,farmCount,hectares:farmArea._sum.farmSize||0,totals,networks,providers,childrenBands,wivesBands,dependantBands,unattributedHouseholds,document};
  },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead,timeout:60000});
}
