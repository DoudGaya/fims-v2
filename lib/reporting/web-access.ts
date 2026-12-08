import { AGENT_ROLES } from './catalog';
import { PERMISSIONS } from '../permissionConstants';
/** Explicit web grant changes only the web session, preserving mobile role/ownership. */
export function webReportingRole(role:string,permissions:readonly string[]){return AGENT_ROLES.includes(role.toLowerCase())&&permissions.includes(PERMISSIONS.REPORTS_ACCESS)?'report_analyst':role;}
