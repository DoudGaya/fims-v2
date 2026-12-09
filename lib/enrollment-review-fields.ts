/** Public correction metadata; usable in client forms without database dependencies. */
export const REVIEW_PHOTO_FIELDS=['photoUrl','headPhotoUrl','houseFrontPhotoUrl'] as const;
export const FARM_CAPTURE_TASK='farmCapture';
const titles:Record<string,string>={farmCapture:'Capture a farm',photoUrl:'Farmer photo',houseFrontPhotoUrl:'House front capture',headPhotoUrl:'Household head photo',nin:'NIN',headNin:'Head NIN',bvn:'BVN',lga:'Local government',farmLocalGovernment:'Farm local government',whatsAppNumber:'WhatsApp number',soilPH:'Soil pH',headPhone:'Head phone number',pollingUnit:'Polling unit',farmPollingUnit:'Farm polling unit',farmSize:'Farm area (ha)'};
export const reviewFieldLabel=(field:string)=>titles[field]||field.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,c=>c.toUpperCase());
export const isReviewPhoto=(field:string)=>(REVIEW_PHOTO_FIELDS as readonly string[]).includes(field);
export type ReviewSuggestion={field:string;kind:'missing'|'invalid'|'task';required:boolean;message:string};
export function suggestReviewFields(entity:string,values:Record<string,unknown>,fields:readonly string[],farmCount=0):ReviewSuggestion[]{
 const required=new Set(entity==='farmer'?['firstName','lastName','nin','phone','gender','state','lga','ward','pollingUnit','latitude','longitude']:entity==='household'?['headFirstName','headLastName','headPhone','headGender','state','lga','ward','pollingUnit','latitude','longitude','houseFrontPhotoUrl']:['primaryCrop','farmOwnership','farmingSeason','farmState','farmLocalGovernment','farmWard','farmPollingUnit','farmSize','farmLatitude','farmLongitude']);
 const suggestions=new Map<string,ReviewSuggestion>();
 const add=(field:string,kind:ReviewSuggestion['kind'],message:string)=>{if(fields.includes(field))suggestions.set(field,{field,kind,required:required.has(field),message});};
 for(const field of fields){const v=values[field];if(v==null||typeof v==='string'&&!v.trim()||Array.isArray(v)&&!v.length)add(field,'missing',`${reviewFieldLabel(field)} is not recorded${required.has(field)?'.':' (optional).'}`);}
 const phone=entity==='household'?'headPhone':'phone',nin=entity==='household'?'headNin':'nin',email=entity==='household'?'headEmail':'email';
 if(entity!=='farm'&&values[phone]&&!/^(?:0(?:70|80|81|90|91)\d{8}|(?:\+?234)(?:70|80|81|90|91)\d{8})$/.test(String(values[phone]).replace(/[\s().-]/g,'')))add(phone,'invalid','Check the complete Nigerian phone number.');
 if(values[nin]&&!/^\d{11}$/.test(String(values[nin])))add(nin,'invalid','NIN must have 11 digits.');
 if(values[email]&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(values[email])))add(email,'invalid','Check the email address.');
 for(const [field,length] of [['accountNumber',10],['bvn',11]] as const)if(values[field]&&!new RegExp(`^\\d{${length}}$`).test(String(values[field])))add(field,'invalid',`${reviewFieldLabel(field)} must contain ${length} digits.`);
 for(const field of ['dateOfBirth','headDateOfBirth'])if(values[field]&&(!Number.isFinite(new Date(String(values[field])).getTime())||new Date(String(values[field]))>new Date()))add(field,'invalid','Check the date of birth.');
 for(const field of fields)if(/Count$/.test(field)&&values[field]!=null&&(typeof values[field]!=='number'||!Number.isSafeInteger(values[field])||Number(values[field])<0))add(field,'invalid','Use a nonnegative whole number.');
 const lat=entity==='farm'?'farmLatitude':'latitude',lng=entity==='farm'?'farmLongitude':'longitude';
 if(typeof values[lat]!=='number'||typeof values[lng]!=='number'||!Number.isFinite(values[lat])||!Number.isFinite(values[lng])||Number(values[lat])< -90||Number(values[lat])>90||Number(values[lng])< -180||Number(values[lng])>180||values[lat]===0&&values[lng]===0){add(lat,'invalid','Capture usable GPS coordinates.');add(lng,'invalid','Capture usable GPS coordinates.');}
 if(entity==='farm'&&(typeof values.farmSize!=='number'||Number(values.farmSize)<=0))add('farmSize','invalid','Record a positive farm area.');
 if(entity==='farmer'&&farmCount===0)suggestions.set(FARM_CAPTURE_TASK,{field:FARM_CAPTURE_TASK,kind:'task',required:false,message:'No farm is linked to this farmer. Request a farm capture if applicable.'});
 return [...suggestions.values()];
}
