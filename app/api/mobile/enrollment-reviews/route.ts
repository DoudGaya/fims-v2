import {reviewGET,reviewPOST} from '@/lib/enrollment-review-api';
import {withMutationAudit} from '@/lib/request-audit';
export const dynamic='force-dynamic';
export const GET=reviewGET;
export const POST=withMutationAudit(reviewPOST,'/api/mobile/enrollment-reviews');
