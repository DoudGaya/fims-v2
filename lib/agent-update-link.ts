import { createHmac,timingSafeEqual } from 'node:crypto';
export function signAgentUpdateToken(id:string,secret:string,now=Date.now()){
 const payload=Buffer.from(JSON.stringify({id,expires:now+7*86400000,purpose:'agent-profile-update'})).toString('base64url');
 return `${payload}.${createHmac('sha256',secret).update(payload).digest('base64url')}`;
}
export function verifyAgentUpdateToken(token:string,id:string,secret:string,now=Date.now()){
 try{const [payload,signature,...extra]=token.split('.');if(extra.length||!payload||!signature||token.length>2000)return false;const expected=createHmac('sha256',secret).update(payload).digest(),actual=Buffer.from(signature,'base64url');if(actual.length!==expected.length||!timingSafeEqual(actual,expected))return false;const claims=JSON.parse(Buffer.from(payload,'base64url').toString());return claims.id===id&&claims.purpose==='agent-profile-update'&&Number.isFinite(claims.expires)&&claims.expires>now&&claims.expires<=now+7*86400000;}catch{return false;}
}
