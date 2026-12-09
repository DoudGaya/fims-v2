'use client';
import {useEffect,useId,useRef,useState} from 'react';
import {Check,ChevronDown,Search} from 'lucide-react';
import {Popover,PopoverContent,PopoverTrigger} from '@/components/ui/popover';
export type LocationValue={state:string;lga:string;ward:string;pollingUnit:string};
type Option={id:string;name:string};
type Options=Record<'states'|'lgas'|'wards'|'pollingUnits',Option[]>;
const fields=['state','lga','ward','pollingUnit'] as const,keys=['states','lgas','wards','pollingUnits'] as const;
const labels={state:'State',lga:'Local government',ward:'Ward',pollingUnit:'Polling unit'};
const empty:Options={states:[],lgas:[],wards:[],pollingUnits:[]};
const normalized=(value:string)=>value.toLowerCase().replace(/[^a-z0-9]/g,'');

function LocationSelect({id,label,value,options,disabled,loading,required,onChange}:{id:string;label:string;value:string;options:Option[];disabled:boolean;loading:boolean;required:boolean;onChange:(value:string)=>void}){
 const [open,setOpen]=useState(false),[search,setSearch]=useState(''),[active,setActive]=useState(0);
 const trigger=useRef<HTMLButtonElement>(null),list=useRef<HTMLDivElement>(null);
 const matches=options.filter(o=>!search||normalized(o.name).includes(normalized(search)));
 const all=label==='Local government'?'All local governments':label==='State'?'All states':label==='Ward'?'All wards':'All polling units';
 const visible=[...(!required&&(!search||normalized(all).includes(normalized(search)))?[{id:'all',name:all,value:''}]:[]),...matches.slice(0,150).map(o=>({...o,value:o.name}))];
 const current=options.find(o=>normalized(o.name)===normalized(value))?.name||value;
 useEffect(()=>{setActive(0);},[search,options]);
 useEffect(()=>{list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({block:'nearest'});},[active]);
 const choose=(next:string)=>{onChange(next);setOpen(false);setSearch('');};
 return <div className="min-w-0 space-y-1"><label htmlFor={id} className="block text-xs text-muted-foreground">{label}{required?' *':''}</label>
  <Popover open={open} onOpenChange={next=>{setOpen(next);if(next)setSearch('');}}>
   <PopoverTrigger asChild><button ref={trigger} id={id} type="button" role="combobox" aria-label={label} aria-expanded={open} aria-controls={`${id}-list`} aria-required={required} disabled={disabled} className="flex h-10 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-background px-3 text-left text-sm text-foreground shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"><span className={current?'truncate':'truncate text-muted-foreground'}>{current||(loading?'Loading locations…':required?`Choose ${label.toLowerCase()}`:all)}</span><ChevronDown className="size-4 shrink-0 text-muted-foreground"/></button></PopoverTrigger>
   <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-64 max-w-[calc(100vw-2rem)] p-0">
    <div className="flex items-center gap-2 border-b px-3"><Search className="size-4 text-muted-foreground"/><input autoFocus role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls={`${id}-list`} aria-activedescendant={visible[active]?`${id}-option-${active}`:undefined} aria-label={`Search ${label.toLowerCase()}`} className="h-11 w-full min-w-0 bg-transparent text-sm outline-none" placeholder={`Search ${label.toLowerCase()}…`} value={search} onChange={e=>setSearch(e.target.value)} onKeyDown={e=>{if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();setActive(i=>e.key==='Home'?0:e.key==='End'?visible.length-1:Math.max(0,Math.min(visible.length-1,i+(e.key==='ArrowDown'?1:-1))));}if(e.key==='Enter'){e.preventDefault();if(visible[active])choose(visible[active].value);}}}/></div>
    <div ref={list} id={`${id}-list`} role="listbox" aria-label={label} className="max-h-64 overflow-y-auto p-1">{visible.map((o,i)=><button key={o.id} id={`${id}-option-${i}`} type="button" role="option" aria-selected={normalized(value)===normalized(o.value)} data-index={i} tabIndex={-1} className={`flex w-full items-start gap-2 rounded-sm px-2 py-2 text-left text-sm ${i===active?'bg-accent text-accent-foreground':'hover:bg-accent'}`} onMouseMove={()=>setActive(i)} onClick={()=>choose(o.value)}><Check className={`mt-0.5 size-4 shrink-0 ${normalized(value)===normalized(o.value)?'opacity-100':'opacity-0'}`}/><span>{o.name}</span></button>)}{!matches.length&&<p className="p-3 text-sm text-muted-foreground">{loading?'Loading locations…':'No matching locations in this parent.'}</p>}</div>
    {matches.length>150&&<p className="border-t px-3 py-2 text-xs text-muted-foreground">Search to narrow {matches.length.toLocaleString()} locations.</p>}
   </PopoverContent>
  </Popover>
  {required&&<input tabIndex={-1} aria-hidden="true" className="sr-only" value={value} onChange={()=>{}} required disabled={disabled} onInvalid={e=>{e.preventDefault();trigger.current?.focus();setOpen(true);}}/>}
 </div>;
}
export function LocationFields({value,onChange,required=false}:{value:LocationValue;onChange:(value:LocationValue)=>void;required?:boolean}){
 const id=useId(),[options,setOptions]=useState<Options>(empty),[error,setError]=useState(''),[retry,setRetry]=useState(0),[loading,setLoading]=useState(true);
 const state=value.state==='all'?'':value.state,lga=value.lga==='all'?'':value.lga,ward=value.ward==='all'?'':value.ward;
 useEffect(()=>{const controller=new AbortController();setError('');setLoading(true);fetch('/api/locations/hierarchy?'+new URLSearchParams({state,lga,ward}),{signal:controller.signal}).then(async r=>{const data=await r.json();if(!r.ok)throw Error(data.error||'Location lists could not load.');if(!controller.signal.aborted)setOptions(data);}).catch(e=>{if(e.name!=='AbortError')setError(e.message||'Location lists could not load.');}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});return()=>controller.abort();},[state,lga,ward,retry]);
 return <>{fields.map((field,index)=><LocationSelect key={field} id={`${id}-${field}`} label={labels[field]} value={value[field]==='all'?'':value[field]} options={options[keys[index]]} required={required} loading={loading} disabled={index>0&&(!value[fields[index-1]]||value[fields[index-1]]==='all'||loading)} onChange={selected=>{const next={state,lga,ward,pollingUnit:value.pollingUnit,[field]:selected};fields.slice(index+1).forEach(key=>next[key]='');setOptions(previous=>({...previous,...Object.fromEntries(keys.slice(index+1).map(key=>[key,[]]))}));onChange(next);}}/>)}{error&&<p className="col-span-full text-xs text-destructive" role="alert">{error} <button type="button" className="underline" onClick={()=>setRetry(x=>x+1)}>Retry location lists</button></p>}</>;
}
