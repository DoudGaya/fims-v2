export type ClusterNode={id:string;title:string;parentId:string|null;state:string|null;lga:string|null;ward:string|null;pollingUnit:string|null;locationDescription:string|null;path?:string;depth?:number;rootId?:string};
export function clusterDescendants(nodes:ClusterNode[],id:string){
  if(!nodes.some(node=>node.id===id))return [];
  const ids=new Set<string>(),pending=[id];
  while(pending.length){const current=pending.shift()!;if(ids.has(current))throw Error('Cluster hierarchy contains a cycle.');ids.add(current);pending.push(...nodes.filter(node=>node.parentId===current).map(node=>node.id));}
  return [...ids];
}
export function decorateClusterTree(nodes:ClusterNode[]){return nodes.map(node=>{const chain=[node],seen=new Set([node.id]);let parent=node.parentId;while(parent){if(seen.has(parent)||chain.length>30)throw Error('Cluster hierarchy contains a cycle or exceeds 30 levels.');const item=nodes.find(n=>n.id===parent);if(!item)throw Error('A cluster parent is missing.');chain.unshift(item);seen.add(parent);parent=item.parentId;}return {...node,path:chain.map(n=>n.title).join(' / '),depth:chain.length-1,rootId:chain[0].id};}).sort((a,b)=>a.path.localeCompare(b.path));}
export function validateParent(nodes:ClusterNode[],id:string,parentId:string|null){if(parentId===null)return;if(!nodes.some(node=>node.id===parentId))throw Error('Choose an existing parent cluster.');if(parentId===id||clusterDescendants(nodes,id).includes(parentId))throw Error('A cluster cannot be placed under itself or one of its descendants.');}
