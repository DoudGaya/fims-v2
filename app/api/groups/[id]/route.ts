import { withMutationAudit } from '@/lib/request-audit';
import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const url = req.nextUrl.clone();
  url.pathname = `/api/roles/${id}`;
  return NextResponse.redirect(url);
}

async function PUTHandler(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const url = req.nextUrl.clone();
  url.pathname = `/api/roles/${id}`;
  
  return NextResponse.json({
    message: 'Groups have been unified with roles. Please use the /api/roles endpoint.',
    newEndpoint: url.toString()
  });
}

async function DELETEHandler(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const url = req.nextUrl.clone();

  url.pathname = `/api/roles/${id}`;
  
  return NextResponse.json({
    message: 'Groups have been unified with roles. Please use the /api/roles endpoint.',
    newEndpoint: url.toString()
  });
}

export const PUT=withMutationAudit(PUTHandler,'/api/groups/[id]');

export const DELETE=withMutationAudit(DELETEHandler,'/api/groups/[id]');
