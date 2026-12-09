'use client';
import {useState} from 'react';
import {Camera} from 'lucide-react';

export function ReviewPhoto({value,recorded=false}:{value:unknown;recorded?:boolean}){
 const source=typeof value==='string'&&(/^(https:\/\/|data:image\/(jpeg|jpg|png|webp);base64,)/i.test(value))?value:null;
 return source?<img src={source} alt="Capture evidence" className="max-h-52 w-full max-w-sm rounded-lg border object-contain"/>:<span className="text-sm text-muted-foreground">{recorded?'Photo recorded; open the full record to inspect it.':'No photo recorded.'}</span>;
}
export function ReviewPhotoInput({label,value,recorded,onChange}:{label:string;value:unknown;recorded:boolean;onChange:(value:string)=>void}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const capture=async(file?:File)=>{if(!file)return;setBusy(true);setError('');let url='';try{
  if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Choose a JPEG, PNG or WebP image.');
  if(file.size>20*1024*1024)throw Error('Choose a photo smaller than 20 MB.');
  url=URL.createObjectURL(file);const img=await new Promise<HTMLImageElement>((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error('This photo could not be opened.'));image.src=url;});
  const canvas=document.createElement('canvas'),scale=Math.min(1,1536/Math.max(img.width,img.height));canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));const context=canvas.getContext('2d');if(!context)throw Error('Photo processing is not available in this browser.');context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(img,0,0,canvas.width,canvas.height);let result=canvas.toDataURL('image/jpeg',0.72);
  if(result.length>600*1024){const factor=Math.min(1,960/Math.max(img.width,img.height));canvas.width=Math.max(1,Math.round(img.width*factor));canvas.height=Math.max(1,Math.round(img.height*factor));context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(img,0,0,canvas.width,canvas.height);result=canvas.toDataURL('image/jpeg',0.5);}if(result.length>600*1024)throw Error('The photo is still too large. Choose a smaller photo.');onChange(result);
 }catch(e){setError(e instanceof Error?e.message:'Could not prepare the photo.');}finally{if(url)URL.revokeObjectURL(url);setBusy(false);}};
 return <div className="space-y-3 rounded-lg border bg-background p-4"><div className="flex items-center gap-2 text-sm font-medium"><Camera className="size-4"/>{label}</div><ReviewPhoto value={value} recorded={recorded}/><label className="grid gap-2 text-sm">{busy?'Preparing photo…':'Capture or upload a replacement'}<input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" disabled={busy} onChange={e=>void capture(e.target.files?.[0])} className="max-w-full text-xs"/></label><p className="text-xs text-muted-foreground">The replacement is submitted for approval before it updates the record.</p>{error&&<p role="alert" className="text-sm text-destructive">{error}</p>}</div>;
}
