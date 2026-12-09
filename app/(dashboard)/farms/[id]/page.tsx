'use client';

import {EnrollmentReviewPanel} from '@/components/workspace/enrollment-reviews';
import { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import * as React from 'react';

// Icons
import {
  ArrowLeftIcon,
  PencilIcon,
  TrashIcon,
  MapPinIcon,
  UserIcon,
  CalendarIcon,
  MapIcon,
  Leaf
} from 'lucide-react';

// Shadcn UI
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"

import FarmPolygonMap from '@/components/maps/FarmPolygonMap';

import { AnalysisModal } from '@/components/analysis/AnalysisModal';

interface Farm {
  id: string;
  farmSize: number;
  primaryCrop: string;
  secondaryCrop: string | string[];
  farmState: string;
  farmLocalGovernment: string;
  farmCity: string;
  farmWard?: string;
  farmPollingUnit?: string;
  farmCoordinates: any;
  farmPolygon: any;
  createdAt: string;
  updatedAt: string;

  // Additional Fields
  farmOwnership?: string;
  farmingSeason?: string;
  farmingExperience?: number;
  year?: number;
  produceCategory?: string;
  cropVariety?: string;
  soilType?: string;
  soilPH?: number;
  soilFertility?: string;
  landforms?: string;
  yieldSeason?: string;
  quantity?: number;
  farmLatitude?: number;
  farmLongitude?: number;

  household?:{id:string;houseNumber:string;headFirstName:string;headLastName:string};
  farmer: {
    id: string;
    firstName: string;
    lastName: string;
    nin: string;
    phoneNumber?: string;
    photoUrl?: string;
  };
}

export default function FarmDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;

  const [farm, setFarm] = useState<Farm | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteRequestSuccess, setDeleteRequestSuccess] = useState(false);

  const fetchFarm = useCallback(async () => {
    try {
      const res = await fetch(`/api/farms/${id}`);
      if (!res.ok) {
        throw new Error('Failed to fetch farm details');
      }
      const data = await res.json();
      setFarm(data.farm);
    } catch (err) {
      console.error(err);
      setError('Failed to load farm details');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) {
      fetchFarm();
    }
  }, [id, fetchFarm]);

  const handleDelete = async () => {
    if (!deleteReason.trim()) return;
    setIsDeleting(true);
    try {
      const res = await fetch('/api/farms/delete-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ farmId: id, reason: deleteReason.trim() }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to submit delete request');
      }

      setDeleteRequestSuccess(true);
      setDeleteDialogOpen(false);
      setDeleteReason('');
    } catch (err) {
      console.error(err);
      alert(err instanceof Error ? err.message : 'Failed to submit delete request');
    } finally {
      setIsDeleting(false);
    }
  };

  const formatSecondaryCrops = (crops: string | string[] | undefined | null) => {
    if (!crops) return 'None';
    if (Array.isArray(crops)) return crops.join(', ');
    return crops;
  };

  if (loading) return <FarmSkeleton />;
  if (error) return <ErrorState error={error} />;
  if (!farm) return <ErrorState error="Farm not found" />;

  return (
    <>
    <div className="w-full mx-auto px-1 space-y-8 animate-in fade-in duration-500">

      {/* 1. Header Section */}
      <div className="workspace-page-header">
        <div className="flex items-center gap-4">
          <div className="h-16 w-16 rounded-xl bg-status-success-soft flex items-center justify-center text-status-success shadow-none border border-green-200">
            <Leaf className="h-8 w-8" />
          </div>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-foreground tracking-tight">{farm.primaryCrop || 'Farm'}</h1>
              <Badge variant="outline" className="text-xs uppercase tracking-wider">{farm.produceCategory || 'Crop'}</Badge>
            </div>
            <div className="flex flex-wrap gap-4 mt-1">
              <p className="text-muted-foreground flex items-center gap-1.5 text-sm">
                <MapPinIcon className="size-4" /> {farm.farmLocalGovernment}, {farm.farmState}
              </p>
              <p className="text-muted-foreground flex items-center gap-1.5 text-sm">
                <CalendarIcon className="size-4" /> Season: {farm.farmingSeason || 'N/A'}
              </p>
            </div>
          </div>
        </div>

        <div className="workspace-page-actions flex-wrap">
          <Button variant="outline" asChild>
            <Link href="/farms"><ArrowLeftIcon className="mr-2 size-4" /> Back</Link>
          </Button>

          <AnalysisModal farmId={farm.id} farmName={`${farm.primaryCrop || 'Farm'} (${farm.farmSize || 0} ha)`} />

          <Button variant="secondary" asChild>
            <Link href={`/farms/${id}/edit`}>
              <PencilIcon className="mr-2 size-4" /> Edit
            </Link>
          </Button>

          {/* Success banner */}
          {deleteRequestSuccess && (
            <div className="flex items-center gap-2 text-sm text-status-warning bg-status-warning-soft border border-amber-200 rounded-md px-3 py-2">
              ✓ Deletion request submitted for review.
              <button className="text-xs underline ml-1" onClick={() => setDeleteRequestSuccess(false)}>Dismiss</button>
            </div>
          )}

          {/* Request deletion dialog */}
          <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" className="border-amber-300 text-status-warning hover:bg-status-warning-soft" disabled={deleteRequestSuccess}>
                <TrashIcon className="mr-2 size-4" /> Request Deletion
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Request Farm Deletion</DialogTitle>
                <DialogDescription>
                  This will submit a deletion request for review. An admin must approve it before the farm is permanently removed.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-2 py-2">
                <Label>Reason for deletion <span className="text-red-500">*</span></Label>
                <Textarea
                  placeholder="Describe why this farm should be deleted…"
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  rows={3}
                />
              </div>
              <DialogFooter>
                <Button variant="ghost" onClick={() => { setDeleteDialogOpen(false); setDeleteReason(''); }}>
                  Cancel
                </Button>
                <Button
                  className="bg-amber-600 hover:bg-amber-700 text-white"
                  onClick={handleDelete}
                  disabled={isDeleting || !deleteReason.trim()}
                >
                  {isDeleting ? 'Submitting…' : '📋 Submit Request'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Separator />

      {/* 2. Main Layout Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

        {/* Left Column: Details & Tabs (2/3 width) */}
        <div className="lg:col-span-2 space-y-6">

          {/* Detailed Information Tabs */}
          <Tabs defaultValue="details" className="w-full">
            <TabsList className="bg-muted p-1 rounded-lg w-full justify-start">
              <TabsTrigger value="details" className="flex-1 md:flex-none">General Details</TabsTrigger>
              <TabsTrigger value="environment" className="flex-1 md:flex-none">Soil & Environment</TabsTrigger>
              <TabsTrigger value="harvest" className="flex-1 md:flex-none">Harvest Data</TabsTrigger>
            </TabsList>

            <TabsContent value="details" className="mt-6 space-y-6"><EnrollmentReviewPanel entity="farm" recordId={id}/>
              <Card>
                <CardHeader>
                  <CardTitle>Farm Overview</CardTitle>
                  <CardDescription>General information about the farm property.</CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-y-6 gap-x-8">
                  <DetailRow label="Farm Size" value={`${farm.farmSize} Hectares`} />
                  <DetailRow label="Primary Crop" value={farm.primaryCrop} />
                  <DetailRow label="Secondary Crops" value={formatSecondaryCrops(farm.secondaryCrop)} />
                  <DetailRow label="Ownership" value={farm.farmOwnership} />
                  <DetailRow label="Year Established" value={farm.year} />
                  <DetailRow label="Experience" value={farm.farmingExperience ? `${farm.farmingExperience} Years` : null} />
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Location Details</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-y-6 gap-x-8">
                  <DetailRow label="State" value={farm.farmState} />
                  <DetailRow label="Local Government" value={farm.farmLocalGovernment} />
                  <DetailRow label="City / Town" value={farm.farmCity} />
                  <DetailRow label="Ward" value={farm.farmWard} />
                  <DetailRow label="Polling Unit" value={farm.farmPollingUnit} />
                  <DetailRow label="Coordinates"
                    value={farm.farmLatitude && farm.farmLongitude
                      ? `${farm.farmLatitude.toFixed(5)}, ${farm.farmLongitude.toFixed(5)}`
                      : 'Not set'}
                  />
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="environment" className="mt-6 space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Soil & Environmental Conditions</CardTitle>
                  <CardDescription>Physical characteristics of the land.</CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-y-6 gap-x-8">
                  <DetailRow label="Soil Type" value={farm.soilType} />
                  <DetailRow label="Soil pH" value={farm.soilPH} />
                  <DetailRow label="Soil Fertility" value={farm.soilFertility} />
                  <DetailRow label="Landforms" value={farm.landforms} />
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="harvest" className="mt-6 space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Production & Harvest</CardTitle>
                  <CardDescription>Yield data and production metrics.</CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-y-6 gap-x-8">
                  <DetailRow label="Yield Season" value={farm.yieldSeason} />
                  <DetailRow label="Recorded Quantity" value={farm.quantity ? `${farm.quantity} Kg` : null} />
                  <DetailRow label="Variety" value={farm.cropVariety} />
                  <DetailRow label="Category" value={farm.produceCategory} />
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>

        {/* Right Column: Key Summary & Map (1/3 width) */}
        <div className="space-y-6">

          {farm.farmer?<>          {/* Farmer Profile Card */}
          <Card className="border-l-4 border-l-primary">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold text-muted-foreground uppercase tracking-wider">Farmer Profile</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-4 mb-4">
                <Avatar className="h-12 w-12 border">
                  <AvatarFallback className="bg-accent text-primary font-bold">
                    {farm.farmer.firstName[0]}{farm.farmer.lastName[0]}
                  </AvatarFallback>
                  {farm.farmer.photoUrl && <AvatarImage src={farm.farmer.photoUrl} />}
                </Avatar>
                <div>
                  <h3 className="font-bold text-foreground">{farm.farmer.firstName} {farm.farmer.lastName}</h3>
                  <p className="text-xs text-muted-foreground">NIN: {farm.farmer.nin}</p>
                </div>
              </div>
              <Separator className="my-3" />
              <div className="flex flex-col gap-2">
                <Button variant="outline" className="w-full justify-start" asChild>
                  <Link href={`/farmers/${farm.farmer.id}`}>
                    <UserIcon className="mr-2 h-4 w-4" /> View Full Profile
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>

</>:<Card><CardHeader><CardTitle className="text-base">Household owner</CardTitle></CardHeader><CardContent><p>{farm.household?.headFirstName} {farm.household?.headLastName}</p><Link className="text-sm text-primary" href={`/households/${farm.household?.id}`}>{farm.household?.houseNumber} →</Link></CardContent></Card>}
          {/* Map Card */}
          <Card className="overflow-hidden">
            <CardHeader className="bg-muted border-b pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <MapIcon className="h-4 w-4" /> Farm location & boundary
                </CardTitle>
                {farm.farmSize && <Badge variant="secondary">{farm.farmSize} Ha</Badge>}
              </div>
            </CardHeader>
            <div className="h-[300px] w-full relative bg-muted">
              {/* Map Component */}
              <FarmPolygonMap polygonData={farm.farmPolygon} coordinatesData={farm.farmCoordinates} latitude={farm.farmLatitude} longitude={farm.farmLongitude} height={300} />
            </div>
            {/* Coordinates Footer */}
            {farm.farmLatitude && (
              <div className="px-4 py-3 bg-muted border-t text-xs text-center text-muted-foreground font-mono">
                {farm.farmLatitude.toFixed(6)}, {farm.farmLongitude?.toFixed(6)}
              </div>
            )}
          </Card>

          {/* Timestamps */}
          <Card>
            <CardContent className="pt-6">
              <div className="space-y-2 text-xs text-muted-foreground">
                <div className="flex justify-between">
                  <span>Created:</span>
                  <span className="font-medium text-muted-foreground">{new Date(farm.createdAt).toLocaleDateString()}</span>
                </div>
                <div className="flex justify-between">
                  <span>Last Updated:</span>
                  <span className="font-medium text-muted-foreground">{new Date(farm.updatedAt).toLocaleDateString()}</span>
                </div>
              </div>
            </CardContent>
          </Card>

        </div>
      </div>

    </div>
    </>
  );
}

// ----------------------------------------------------
// Helpers
// ----------------------------------------------------

function DetailRow({ label, value }: { label: string, value: string | number | null | undefined }) {
  return (
    <div className="col-span-1">
      <dt className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{label}</dt>
      <dd className="mt-1 text-sm font-medium text-foreground break-all">
        {value && value !== '-' ? value : <span className="text-muted-foreground italic">Not set</span>}
      </dd>
    </div>
  );
}

function FarmSkeleton() {
  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-8">
      <div className="flex gap-4">
        <Skeleton className="h-16 w-16 rounded-xl" />
        <div className="space-y-2">
          <Skeleton className="h-8 w-[200px]" />
          <Skeleton className="h-4 w-[150px]" />
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-4">
          <Skeleton className="h-[400px]" />
        </div>
        <div className="space-y-4">
          <Skeleton className="h-[200px]" />
          <Skeleton className="h-[300px]" />
        </div>
      </div>
    </div>
  )
}

function ErrorState({ error }: { error: string }) {
  return (
    <div className="max-w-7xl mx-auto px-4 py-8 flex justify-center">
      <Card className="w-full max-w-md border-red-200 bg-status-danger-soft">
        <CardContent className="pt-6 text-center">
          <h3 className="text-lg font-medium text-status-danger">Error Loading Farm</h3>
          <p className="text-status-danger mt-2">{error}</p>
          <Button variant="outline" className="mt-4 border-red-200" asChild>
            <Link href="/farms">Back to Farms List</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
