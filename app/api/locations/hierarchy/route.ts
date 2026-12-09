import {NextRequest,NextResponse} from 'next/server';
import {locationOptions} from '@/lib/location-hierarchy';
export async function GET(request:NextRequest){try{
 const values=Object.fromEntries(['state','lga','ward','pollingUnit'].map(key=>[key,request.nextUrl.searchParams.get(key)?.slice(0,300)||'']));
 const {selected,...options}=await locationOptions(values);
 return NextResponse.json(options,{headers:{'Cache-Control':'public, max-age=300'}});
}catch{return NextResponse.json({error:'Location lists could not load. Retry to continue.'},{status:503});}}
