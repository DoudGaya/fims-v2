'use client';
import {useState} from 'react';
import {EnrollmentReviewQueue} from './enrollment-reviews';
import CorrectionsClient from '@/app/(dashboard)/corrections/CorrectionsClient';
import {Button} from '@/components/ui/button';
export function CorrectionsHub(){const [view,setView]=useState('enrollments');return <div className="space-y-5"><nav aria-label="Correction workflows" className="flex flex-wrap gap-2"><Button variant={view==='enrollments'?'default':'outline'} onClick={()=>setView('enrollments')}>Returned records & agent responses</Button><Button variant={view==='legacy'?'default':'outline'} onClick={()=>setView('legacy')}>Other proposed edits & audit history</Button></nav>{view==='enrollments'?<EnrollmentReviewQueue/>:<CorrectionsClient/>}</div>;}
