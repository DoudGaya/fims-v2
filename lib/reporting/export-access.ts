import { PERMISSIONS } from '../permissionConstants';
import type { DatasetId } from './catalog';

export function exportPermission(dataset:DatasetId){return ({farmers:PERMISSIONS.FARMERS_EXPORT,farms:PERMISSIONS.FARMS_EXPORT,households:PERMISSIONS.HOUSEHOLDS_EXPORT,agents:PERMISSIONS.AGENTS_EXPORT} as Partial<Record<DatasetId,string>>)[dataset]||PERMISSIONS.REPORTS_EXPORT;}
export function mayExportRecords(user:{id:string;email?:string|null},permissions:readonly string[],dataset:DatasetId,allowlist=process.env.FIMS_BULK_EXPORT_ALLOWLIST??(process.env.NODE_ENV==='production'?'':undefined)){
  if(!permissions.includes(exportPermission(dataset))&&!permissions.includes(PERMISSIONS.REPORTS_EXPORT))return false;
  // A configured allowlist further narrows permission grants; an empty list grants nobody.
  if(allowlist!==undefined){const allowed=allowlist.split(',').map(value=>value.trim().toLowerCase()).filter(Boolean);return allowed.includes(user.id.toLowerCase())||!!user.email&&allowed.includes(user.email.toLowerCase());}
  return true;
}
