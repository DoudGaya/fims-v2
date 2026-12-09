'use client';
import {useEffect,useId,useState} from 'react';
export type LocationValue={state:string;lga:string;ward:string;pollingUnit:string};
const fields=['state','lga','ward','pollingUnit'] as const;
const labels={state:'State',lga:'Local government',ward:'Ward',pollingUnit:'Polling unit'};
type Options=Record<'states'|'lgas'|'wards'|'pollingUnits',{id:string;name:string}[]>;
export function LocationFields({value,onChange,required=false}:{value:LocationValue;onChange:(value:LocationValue)=>void;required?:boolean}){
 const id=useId(),[options,setOptions]=useState<Options>({states:[],lgas:[],wards:[],pollingUnits:[]}),[error,setError]=useState(''),[retry,setRetry]=useState(0);
 useEffect(()=>{const controller=new AbortController();setError('');fetch('/api/locations/hierarchy?'+new URLSearchParams({state:value.state,lga:value.lga,ward:value.ward}),{signal:controller.signal}).then(async r=>{if(!r.ok)throw Error();setOptions(await r.json());}).catch(e=>{if(e.name!=='AbortError')setError('Location lists could not load.');});return()=>controller.abort();},[value.state,value.lga,value.ward,retry]);
 return <>{fields.map((field,index)=><label key={field} className="grid gap-1 text-xs text-muted-foreground">{labels[field]}<input list={`${id}-${field}`} required={required} disabled={index>0&&!value[fields[index-1]]} className="h-10 min-w-0 rounded-md border bg-background px-3 text-sm text-foreground disabled:opacity-50" value={value[field]} placeholder={required?'Search and choose…':'All'} onChange={e=>{const next={...value,[field]:e.target.value};fields.slice(index+1).forEach(key=>next[key]='');onChange(next);}}/><datalist id={`${id}-${field}`}>{options[(['states','lgas','wards','pollingUnits'] as const)[index]].map(option=><option key={option.id} value={option.name}/>)}</datalist></label>)}{error&&<p className="text-xs text-destructive" role="alert">{error} <button type="button" className="underline" onClick={()=>setRetry(x=>x+1)}>Retry</button></p>}</>;
}
