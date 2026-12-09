import {ReportInputError} from './reporting/periods';
/** Bounded inline media, with no device-local URIs or executable image formats. */
export function validateReviewPhoto(value:unknown){
 if(typeof value!=='string'||!value.trim())throw new ReportInputError('Capture or upload the requested photo.');
 if(value.startsWith('https://')){let url:URL;try{url=new URL(value);}catch{throw new ReportInputError('Choose a valid uploaded photo.');}if(url.username||url.password||value.length>2048)throw new ReportInputError('Choose a valid uploaded photo.');return;}
 const match=/^data:image\/(jpeg|jpg|png|webp);base64,([a-z0-9+/]+={0,2})$/i.exec(value);
 if(!match||match[2].length>2*1024*1024)throw new ReportInputError('Use a JPEG, PNG or WebP photo smaller than 1.5 MB.');
 const bytes=Buffer.from(match[2],'base64');const jpeg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255,png=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),webp=bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP';
 const mime=match[1].toLowerCase();if(!(mime.startsWith('jp')?jpeg:mime==='png'?png:webp)||bytes.length>1.5*1024*1024)throw new ReportInputError('The photo must contain a valid JPEG, PNG or WebP image.');
}
