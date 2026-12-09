'use client';

import {LocationFields} from '@/components/workspace/location-fields';
import { FormSectionNav, PageHeader } from '@/components/workspace/patterns';
import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface Farmer {
  id: string;
  firstName: string;
  lastName: string;
  nin: string;
}

function CreateFarmForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const householdId=searchParams.get('householdId');
  const preselectedFarmerId = searchParams.get('farmerId');

  const [offlineId]=useState(()=>crypto.randomUUID());
  const [owner,setOwner]=useState<{houseNumber:string;headFirstName:string;headLastName:string}|null>(null);
  useEffect(()=>{if(!householdId)return;const controller=new AbortController();fetch(`/api/households/${householdId}`,{signal:controller.signal}).then(r=>r.json()).then(d=>setOwner(d.household||d)).catch(()=>{});return()=>controller.abort();},[householdId]);
  const [loading, setLoading] = useState(false);
  const [farmers, setFarmers] = useState<Farmer[]>([]);
  const [error, setError] = useState('');
  const [formData, setFormData] = useState({
    farmerId: preselectedFarmerId || '',
    farmSize: '',
    primaryCrop: '',
    secondaryCrop: '',
    cropVariety: '',
    produceCategory: '',
    farmOwnership: '',
    farmState: '',
    farmLocalGovernment: '',
    farmCity: '',
    farmWard: '',
    farmPollingUnit: '',
    farmingSeason: '',
    farmingExperience: '',
    year: '',
    farmLatitude: '',
    farmLongitude: '',
    soilType: '',
    soilPH: '',
    soilFertility: '',
    landforms: '',
    yieldSeason: '',
    quantity: '',
    farmPolygon: '',
  });

  useEffect(() => {
    const fetchFarmers = async () => {
      try {
        const res = await fetch('/api/farmers?limit=200');
        if (res.ok) {
          const data = await res.json();
          let options:Farmer[]=data.farmers;
          if(preselectedFarmerId&&!options.some(f=>f.id===preselectedFarmerId)){const selected=await fetch(`/api/farmers/${encodeURIComponent(preselectedFarmerId)}`);if(selected.ok){const result=await selected.json();const farmer=result.farmer||result;options=[farmer,...options];}}
          setFarmers(options);
        }
      } catch (err) {
        console.error('Failed to fetch farmers', err);
      }
    };
    fetchFarmers();
  }, []);

  const set = (name: string, value: string) =>
    setFormData(prev => ({ ...prev, [name]: value }));

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    set(e.target.name, e.target.value);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      if (!formData.farmerId&&!householdId) throw new Error('Please select a farmer');

      let farmPolygon: any[] | undefined;
      if (formData.farmPolygon.trim()) {
        try {
          farmPolygon = JSON.parse(formData.farmPolygon);
        } catch {
          throw new Error('GPS Boundary must be valid JSON. Leave empty or fix the JSON array.');
        }
      }

      const payload: Record<string, any> = {
        farmerId: householdId?undefined:formData.farmerId,
        householdId:householdId||undefined,
        offlineId,
        primaryCrop: formData.primaryCrop,
        farmOwnership: formData.farmOwnership,
        farmState: formData.farmState,
        farmLocalGovernment: formData.farmLocalGovernment,
        farmWard: formData.farmWard,
        farmPollingUnit: formData.farmPollingUnit,
        farmingSeason: formData.farmingSeason,
      };

      if (formData.farmSize) payload.farmSize = parseFloat(formData.farmSize);
      if (formData.secondaryCrop) payload.secondaryCrop = formData.secondaryCrop;
      if (formData.farmingExperience) payload.farmingExperience = parseInt(formData.farmingExperience);
      if (formData.farmLatitude) payload.farmLatitude = parseFloat(formData.farmLatitude);
      if (formData.farmLongitude) payload.farmLongitude = parseFloat(formData.farmLongitude);
      if (formData.cropVariety) payload.cropVariety = formData.cropVariety;
      if (formData.produceCategory) payload.produceCategory = formData.produceCategory;
      if (formData.farmCity) payload.farmCity = formData.farmCity;
      if (formData.year) payload.year = parseInt(formData.year);
      if (formData.soilType) payload.soilType = formData.soilType;
      if (formData.soilPH) payload.soilPH = parseFloat(formData.soilPH);
      if (formData.soilFertility) payload.soilFertility = formData.soilFertility;
      if (formData.landforms) payload.landforms = formData.landforms;
      if (formData.yieldSeason) payload.yieldSeason = formData.yieldSeason;
      if (formData.quantity) payload.quantity = parseFloat(formData.quantity);
      if (farmPolygon) payload.farmPolygon = farmPolygon;

      const res = await fetch('/api/farms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to create farm');
      }

      const { farm } = await res.json();
      router.push(householdId?`/households/${householdId}`:`/farmers/${farm.farmerId}`);
      router.refresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto py-6 space-y-6">
      <PageHeader title="Register farm" description="Capture location, crops, soil and boundaries for a farmer or household. Required fields are marked *." back={{href: '/farms', label: 'Farms'}}/>

      {error && (
        <div className="p-4 rounded-md bg-status-danger-soft dark:bg-red-900/20 border border-red-200 dark:border-red-500/30 text-status-danger dark:text-red-400 text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
<FormSectionNav sections={[{"id":"section-farmer","label":householdId?"Household":"Farmer"},{"id":"section-crop-farm-details","label":"Crop & Farm Details"},{"id":"section-farm-location","label":"Farm Location"},{"id":"section-soil-information","label":"Soil Information"},{"id":"section-harvest-yield","label":"Harvest & Yield"},{"id":"section-gps-boundary","label":"GPS Boundary"}]}/>

        {/* Farmer */}
        {householdId?<div id="section-farmer" className="rounded-xl border bg-card p-5 text-sm">Household owner: {owner?`${owner.headFirstName} ${owner.headLastName} · ${owner.houseNumber}`:"Loading household…"}. <Link className="text-primary" href={`/households/${householdId}`}>View household</Link></div>:<Card id="section-farmer">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Farmer</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <Label htmlFor="farmerId">Select Farmer <span className="text-red-500">*</span></Label>
              <Select value={formData.farmerId} onValueChange={(v) => set('farmerId', v)}>
                <SelectTrigger id="farmerId">
                  <SelectValue placeholder="— Select a Farmer —" />
                </SelectTrigger>
                <SelectContent>
                  {farmers.map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      {f.firstName} {f.lastName} — {f.nin}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>}

        {/* Crop & Farm Details */}
        <Card id="section-crop-farm-details">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Crop & Farm Details</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="primaryCrop">Primary Crop <span className="text-red-500">*</span></Label>
              <Input id="primaryCrop" name="primaryCrop" value={formData.primaryCrop} onChange={handleChange} placeholder="e.g. Rice" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="secondaryCrop">Secondary Crops</Label>
              <Input id="secondaryCrop" name="secondaryCrop" value={formData.secondaryCrop} onChange={handleChange} placeholder="e.g. Maize, Beans" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cropVariety">Crop Variety</Label>
              <Input id="cropVariety" name="cropVariety" value={formData.cropVariety} onChange={handleChange} placeholder="e.g. FARO 44" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="produceCategory">Produce Category</Label>
              <Select value={formData.produceCategory} onValueChange={(v) => set('produceCategory', v)}>
                <SelectTrigger id="produceCategory"><SelectValue placeholder="Select category" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Grain">Grain</SelectItem>
                  <SelectItem value="Vegetable">Vegetable</SelectItem>
                  <SelectItem value="Fruit">Fruit</SelectItem>
                  <SelectItem value="Tuber">Tuber</SelectItem>
                  <SelectItem value="Legume">Legume</SelectItem>
                  <SelectItem value="Cash Crop">Cash Crop</SelectItem>
                  <SelectItem value="Spice">Spice</SelectItem>
                  <SelectItem value="Other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="farmSize">Farm Size (hectares) *</Label>
              <Input id="farmSize" required min="0.000001" name="farmSize" type="number" step="any" value={formData.farmSize} onChange={handleChange} placeholder="e.g. 2.5" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="farmOwnership">Farm Ownership <span className="text-red-500">*</span></Label>
              <Select value={formData.farmOwnership} onValueChange={(v) => set('farmOwnership', v)}>
                <SelectTrigger id="farmOwnership"><SelectValue placeholder="Select type" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Owner">Owner</SelectItem>
                  <SelectItem value="Tenant">Tenant</SelectItem>
                  <SelectItem value="Leasehold">Leasehold</SelectItem>
                  <SelectItem value="Family Land">Family Land</SelectItem>
                  <SelectItem value="Communal">Communal</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="farmingSeason">Farming Season <span className="text-red-500">*</span></Label>
              <Select value={formData.farmingSeason} onValueChange={(v) => set('farmingSeason', v)}>
                <SelectTrigger id="farmingSeason"><SelectValue placeholder="Select season" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Wet Season">Wet Season</SelectItem>
                  <SelectItem value="Dry Season">Dry Season</SelectItem>
                  <SelectItem value="Year Round">Year Round</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="farmingExperience">Farming Experience (years)</Label>
              <Input id="farmingExperience" name="farmingExperience" type="number" min="0" value={formData.farmingExperience} onChange={handleChange} placeholder="e.g. 5" />
            </div>
          </CardContent>
        </Card>

        {/* Location */}
        <Card id="section-farm-location">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Farm Location</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <LocationFields required value={{state:formData.farmState,lga:formData.farmLocalGovernment,ward:formData.farmWard,pollingUnit:formData.farmPollingUnit}} onChange={next=>setFormData(prev=>({...prev,farmState:next.state,farmLocalGovernment:next.lga,farmWard:next.ward,farmPollingUnit:next.pollingUnit}))}/>

            <div className="space-y-2">
              <Label htmlFor="farmCity">City / Town</Label>
              <Input id="farmCity" name="farmCity" value={formData.farmCity} onChange={handleChange} placeholder="e.g. Kano" />
            </div>


            <div className="space-y-2">
              <Label htmlFor="farmLatitude">Latitude (GPS) *</Label>
              <Input id="farmLatitude" required min="-90" max="90" name="farmLatitude" type="number" step="any" value={formData.farmLatitude} onChange={handleChange} placeholder="e.g. 11.9964" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="farmLongitude">Longitude (GPS) *</Label>
              <Input id="farmLongitude" required min="-180" max="180" name="farmLongitude" type="number" step="any" value={formData.farmLongitude} onChange={handleChange} placeholder="e.g. 8.5172" />
            </div>
          </CardContent>
        </Card>

        {/* Soil */}
        <Card id="section-soil-information">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Soil Information <span className="text-xs font-normal text-muted-foreground">(optional)</span></CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="landforms">Landforms</Label>
              <Select value={formData.landforms} onValueChange={(v) => set('landforms', v)}>
                <SelectTrigger id="landforms"><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Lowland">Lowland</SelectItem>
                  <SelectItem value="Highland">Highland</SelectItem>
                  <SelectItem value="Valley">Valley</SelectItem>
                  <SelectItem value="Plateau">Plateau</SelectItem>
                  <SelectItem value="Floodplain">Floodplain</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="soilType">Soil Type</Label>
              <Select value={formData.soilType} onValueChange={(v) => set('soilType', v)}>
                <SelectTrigger id="soilType"><SelectValue placeholder="Select type" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Clay">Clay</SelectItem>
                  <SelectItem value="Sandy">Sandy</SelectItem>
                  <SelectItem value="Loam">Loam</SelectItem>
                  <SelectItem value="Sandy Loam">Sandy Loam</SelectItem>
                  <SelectItem value="Clay Loam">Clay Loam</SelectItem>
                  <SelectItem value="Silt">Silt</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="soilFertility">Soil Fertility</Label>
              <Select value={formData.soilFertility} onValueChange={(v) => set('soilFertility', v)}>
                <SelectTrigger id="soilFertility"><SelectValue placeholder="Select level" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="High">High</SelectItem>
                  <SelectItem value="Medium">Medium</SelectItem>
                  <SelectItem value="Low">Low</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="soilPH">Soil pH</Label>
              <Input id="soilPH" name="soilPH" type="number" step="0.1" min="0" max="14" value={formData.soilPH} onChange={handleChange} placeholder="e.g. 6.5" />
            </div>
          </CardContent>
        </Card>

        {/* Harvest & Yield */}
        <Card id="section-harvest-yield">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Harvest &amp; Yield <span className="text-xs font-normal text-muted-foreground">(optional)</span></CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="year">Year Established</Label>
              <Input id="year" name="year" type="number" min="1900" max="2100" value={formData.year} onChange={handleChange} placeholder={new Date().getFullYear().toString()} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="yieldSeason">Yield Season</Label>
              <Select value={formData.yieldSeason} onValueChange={(v) => set('yieldSeason', v)}>
                <SelectTrigger id="yieldSeason"><SelectValue placeholder="Select season" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="First Season (March–July)">First Season (March–July)</SelectItem>
                  <SelectItem value="Second Season (Aug–Dec)">Second Season (Aug–Dec)</SelectItem>
                  <SelectItem value="Year Round">Year Round</SelectItem>
                  <SelectItem value="Dry Season">Dry Season</SelectItem>
                  <SelectItem value="Wet Season">Wet Season</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="quantity">Recorded Quantity (Kg)</Label>
              <Input id="quantity" name="quantity" type="number" step="0.1" min="0" value={formData.quantity} onChange={handleChange} placeholder="e.g. 500" />
            </div>
          </CardContent>
        </Card>

        {/* GPS Boundary */}
        <Card id="section-gps-boundary">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">GPS Boundary <span className="text-xs font-normal text-muted-foreground">(optional)</span></CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <Label htmlFor="farmPolygon">Polygon Coordinates (JSON array)</Label>
              <Textarea
                id="farmPolygon"
                name="farmPolygon"
                value={formData.farmPolygon}
                onChange={handleChange}
                rows={4}
                placeholder={'[{"latitude": 11.99, "longitude": 8.51}, {"latitude": 12.00, "longitude": 8.52}, {"latitude": 11.98, "longitude": 8.53}]'}
                className="font-mono text-xs"
              />
              <p className="text-xs text-muted-foreground">Paste at least 3 coordinate points as a JSON array. Leave empty if not available.</p>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" asChild>
            <Link href="/farms">Cancel</Link>
          </Button>
          <Button type="submit" disabled={loading || (!formData.farmerId&&!householdId)}>
            {loading ? 'Saving...' : 'Register Farm'}
          </Button>
        </div>
      </form>
    </div>
  );
}

export default function CreateFarmPage() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <CreateFarmForm />
    </Suspense>
  );
}
