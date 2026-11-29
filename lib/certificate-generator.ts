import { jsPDF } from 'jspdf';
import * as QRCode from 'qrcode';
import type { Farmer, Farm, Cluster } from '@prisma/client';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { formatFullName, formatCropName } from './textUtils';
import { registryAddress, registryDate, recordLabel, verificationUrl } from './registry-display';

export interface CertificateOptions {
  certificateId?: string;
  issuedDate?: Date;
  baseUrl?: string;
  preview?: boolean;
}

type Point = { lat: number; lng: number };
const ink: [number, number, number] = [20, 46, 61];
const brand: [number, number, number] = [5, 47, 74];
const muted: [number, number, number] = [81, 103, 116];
const border: [number, number, number] = [216, 227, 233];
const teal: [number, number, number] = [15, 118, 110];

/** Read only document renderer. Issuance and stored certificate status stay in the API. */
export class CertificateGenerator {
  private readonly left = 18;
  private readonly width = 174;

  private text(pdf: jsPDF, value: string, x: number, y: number, size = 10, bold = false, color = ink) {
    pdf.setFont('helvetica', bold ? 'bold' : 'normal');
    pdf.setFontSize(size);
    pdf.setTextColor(...color);
    pdf.text(value, x, y);
  }

  private async header(pdf: jsPDF) {
    pdf.setDrawColor(...teal);
    pdf.setLineWidth(1.1);
    pdf.line(this.left, 16, 192, 16);
    const logo = await readFile(path.join(process.cwd(), 'public', 'ccsa-logo.png')).catch(() => null);
    if (logo) pdf.addImage(logo.toString('base64'), 'PNG', this.left, 22, 36, 14);
    else this.text(pdf, 'CCSA', this.left, 32, 20, true, brand);
    this.text(pdf, 'CENTRE FOR CLIMATE-SMART AGRICULTURE', 62, 26, 10, true);
    this.text(pdf, 'Cosmopolitan University Abuja, Nigeria', 62, 32, 9, false, muted);
    this.text(pdf, 'Field Information Management System', 62, 37, 8, false, muted);
    pdf.setDrawColor(...border);
    pdf.setLineWidth(.25);
    pdf.line(this.left, 43, 192, 43);
  }

  private footer(pdf: jsPDF, reference: string, page: number) {
    pdf.setDrawColor(...border);
    pdf.line(this.left, 280, 192, 280);
    this.text(pdf, 'CCSA | Cosmopolitan University Abuja', this.left, 286, 7, false, muted);
    this.text(pdf, reference, 96, 286, 7, false, muted);
    this.text(pdf, String(page), 188, 286, 7, false, muted);
  }

  async generateFarmerCertificate(farmer: Farmer & { farms: Farm[] }, cluster: Cluster | null, options: CertificateOptions = {}): Promise<ArrayBuffer> {
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const issued = options.issuedDate || new Date();
    const reference = options.certificateId || `CCSA-${issued.getFullYear()}-${farmer.id.slice(-6).toUpperCase()}`;
    const url = verificationUrl(options.baseUrl || process.env.NEXT_PUBLIC_APP_URL || 'https://fims.cosmopolitan.edu.ng', 'certificate', reference);
    pdf.setProperties({ title: `Farmer registration certificate - ${reference}`, author: 'CCSA, Cosmopolitan University Abuja', subject: 'FIMS farmer registry record' });
    await this.header(pdf);

    this.text(pdf, options.preview ? 'DOCUMENT PREVIEW' : 'OFFICIAL REGISTRY DOCUMENT', 18, 53, 8, true, muted);
    this.text(pdf, 'Farmer registration certificate', 18, 65, 23, true, brand);
    this.text(pdf, reference, 18, 74, 10, true, muted);
    this.text(pdf, 'This document records the registration of', 18, 87, 10, false, muted);
    const name = formatFullName(farmer.firstName, farmer.middleName, farmer.lastName);
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(21);
    const nameLines = pdf.splitTextToSize(name, this.width);
    pdf.setTextColor(...ink); pdf.text(nameLines, 18, 98);
    let y = 98 + (nameLines.length - 1) * 8 + 10;
    this.text(pdf, 'in the CCSA Field Information Management System.', 18, y, 10, false, muted);
    y += 8;

    // Each field wraps, and additional pages are created before the verification footer.
    const ensure = async (height: number) => {
      if (y + height <= 240) return;
      this.footer(pdf, reference, pdf.getNumberOfPages());
      pdf.addPage(); await this.header(pdf); y = 54;
    };
    const fields = async (items: { label: string; value: string }[], columns = 2) => {
      const colWidth = this.width / columns;
      for (let row = 0; row < items.length; row += columns) {
        const cells = items.slice(row, row + columns).map(item => {
          pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10);
          return { ...item, lines: pdf.splitTextToSize(item.value, colWidth - 8) as string[] };
        });
        // Split extremely long values into readable continuation rows.
        const maxLines = Math.max(...cells.map(cell => cell.lines.length));
        for (let line = 0; line < maxLines; line += 20) {
          const count = Math.min(20, maxLines - line);
          const height = 11 + count * 4.7;
          await ensure(height);
          cells.forEach((cell, column) => {
            const x = this.left + column * colWidth;
            this.text(pdf, cell.label + (line ? ' (continued)' : ''), x, y + 5, 8, true, muted);
            pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(...ink);
            pdf.text(cell.lines.slice(line, line + 20), x, y + 11);
          });
          y += height;
          pdf.setDrawColor(...border); pdf.line(18, y - 2, 192, y - 2);
        }
      }
    };
    const address = registryAddress(farmer);
    await fields([
      { label: 'REGISTRATION STATUS', value: recordLabel(farmer.status) },
      { label: 'REGISTERED ON', value: registryDate(farmer.registrationDate) },
      { label: 'NATIONAL IDENTITY NUMBER (NIN)', value: farmer.nin?.trim() || 'Not recorded' },
      { label: 'CERTIFICATE DATE', value: registryDate(issued) },
    ]);
    await fields([{ label: 'REGISTERED ADDRESS', value: [address.street || 'Street address not recorded', address.locality].join('\n') }], 1);
    await fields([
      { label: 'WARD', value: address.ward },
      { label: 'POLLING UNIT', value: address.pollingUnit },
      { label: 'AGRICULTURAL CLUSTER', value: cluster?.title || 'Not assigned' },
      { label: 'REGISTERED FARMS', value: String(farmer.farms.length) },
    ]);
    const totalArea = farmer.farms.reduce((sum, farm) => sum + (farm.farmSize ?? 0), 0);
    const knownAreas = farmer.farms.filter(farm => farm.farmSize != null).length;
    await fields([
      { label: 'RECORDED FARM AREA', value: knownAreas ? `${totalArea.toLocaleString('en-GB', { maximumFractionDigits: 2 })} ha${knownAreas < farmer.farms.length ? ' (partial)' : ''}` : 'Not recorded' },
      { label: 'CLUSTER LEAD', value: cluster ? formatFullName(cluster.clusterLeadFirstName, null, cluster.clusterLeadLastName) || 'Not assigned' : 'Not assigned' },
    ]);

    if (y > 224) { this.footer(pdf, reference, pdf.getNumberOfPages()); pdf.addPage(); await this.header(pdf); y = 60; }
    y = Math.max(y + 8, 225);
    const qr = await QRCode.toDataURL(url, { width: 320, margin: 4, color: { dark: '#052f4a', light: '#ffffff' } });
    pdf.addImage(qr, 'PNG', 18, y, 30, 30);
    this.text(pdf, 'Verify this certificate', 55, y + 5, 10, true);
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8);
    pdf.setTextColor(...muted);
    pdf.text(pdf.splitTextToSize(options.preview
      ? 'Preview only. A new certificate reference becomes verifiable after issuance.'
      : 'Scan the QR code and compare this reference with the current CCSA registry.', 130), 55, y + 11);
    pdf.setFontSize(7);
    pdf.textWithLink('Open public verification', 55, y + 24, { url });
    this.text(pdf, 'Registration and certificate issuance do not confirm intervention eligibility or payment.', 18, 271, 8, false, muted);
    this.footer(pdf, reference, pdf.getNumberOfPages());

    for (const [index, farm] of farmer.farms.entries()) {
      pdf.addPage(); await this.header(pdf);
      this.text(pdf, `Farm record ${index + 1} of ${farmer.farms.length}`, 18, 57, 20, true, brand);
      this.text(pdf, `Parcel reference: ${farm.id}`, 18, 66, 8, false, muted);
      const location = registryAddress({ state: farm.farmState, lga: farm.farmLocalGovernment, ward: farm.farmWard, pollingUnit: farm.farmPollingUnit });
      const details = [
        ['Primary crop', formatCropName(farm.primaryCrop) || 'Not recorded'],
        ['Recorded area', farm.farmSize == null ? 'Not recorded' : `${farm.farmSize} ha`],
        ['Location', location.locality], ['Soil type', farm.soilType || 'Not recorded'],
        ['Ward', location.ward], ['Polling unit', location.pollingUnit],
        ['Secondary crops', (farm.secondaryCrop || []).map(formatCropName).join(', ') || 'Not recorded'],
        ['Farming experience', farm.farmingExperience == null ? 'Not recorded' : `${farm.farmingExperience} years`],
      ];
      let rowY = 77;
      for (let i = 0; i < details.length; i += 2) {
        pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9);
        const lines = details.slice(i, i + 2).map(([, value]) => pdf.splitTextToSize(value, 78) as string[]);
        const rowHeight = Math.max(...lines.map(part => part.length)) * 4 + 13;
        if (rowY + rowHeight > 215) {
          this.footer(pdf, reference, pdf.getNumberOfPages());
          pdf.addPage(); await this.header(pdf); rowY = 58;
        }
        details.slice(i, i + 2).forEach(([label], col) => {
          this.text(pdf, label.toUpperCase(), 18 + col * 87, rowY, 7, true, muted);
          pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); pdf.setTextColor(...ink); pdf.text(lines[col], 18 + col * 87, rowY + 6);
        });
        rowY += rowHeight;
      }
      if (rowY > 195) {
        this.footer(pdf, reference, pdf.getNumberOfPages());
        pdf.addPage(); await this.header(pdf); rowY = 58;
      }
      this.map(pdf, farm, Math.max(rowY, 137));
      this.footer(pdf, reference, pdf.getNumberOfPages());
    }
    return pdf.output('arraybuffer');
  }

  private map(pdf: jsPDF, farm: Farm, y: number) {
    const height = Math.max(50, 255 - y);
    this.text(pdf, 'CAPTURED FARM BOUNDARY', 18, y, 8, true, muted);
    y += 6;
    pdf.setDrawColor(...border); pdf.setFillColor(245, 248, 250);
    pdf.rect(18, y, 174, height, 'FD');
    let points: Point[] = [];
    for (const source of [farm.farmCoordinates, farm.farmPolygon]) {
      try {
        const raw: unknown = typeof source === 'string' ? JSON.parse(source) : source;
        if (Array.isArray(raw)) points = raw.flatMap(value => {
          if (!value || typeof value !== 'object') return [];
          const lat = value.lat ?? value.latitude, lng = value.lng ?? value.longitude;
          return typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) ? [{ lat, lng }] : [];
        });
      } catch { points = []; }
      if (points.length > 2) break;
    }
    if (points.length < 3) {
      this.text(pdf, 'No polygon boundary recorded for this parcel.', 30, y + height / 2, 10, false, muted); return;
    }
    const minLat = Math.min(...points.map(p => p.lat)), maxLat = Math.max(...points.map(p => p.lat));
    const minLng = Math.min(...points.map(p => p.lng)), maxLng = Math.max(...points.map(p => p.lng));
    const scale = Math.min(140 / (maxLng - minLng || .0001), (height - 32) / (maxLat - minLat || .0001));
    const offsetX = 18 + (174 - (maxLng - minLng) * scale) / 2;
    const offsetY = y + (height - (maxLat - minLat) * scale) / 2;
    pdf.setDrawColor(...teal); pdf.setLineWidth(.7);
    points.forEach((point, i) => {
      const next = points[(i + 1) % points.length];
      pdf.line(offsetX + (point.lng - minLng) * scale, offsetY + (maxLat - point.lat) * scale, offsetX + (next.lng - minLng) * scale, offsetY + (maxLat - next.lat) * scale);
      pdf.setFillColor(...brand); pdf.circle(offsetX + (point.lng - minLng) * scale, offsetY + (maxLat - point.lat) * scale, 1, 'F');
      this.text(pdf, `P${i + 1}`, offsetX + (point.lng - minLng) * scale + 2, offsetY + (maxLat - point.lat) * scale - 2, 7, false, muted);
    });
    this.text(pdf, 'N', 182, y + 9, 8, true, muted);
    pdf.setDrawColor(...muted); pdf.line(183, y + 12, 183, y + 20);
    this.text(pdf, `${points.length} captured vertices | Boundary sketch, not a cadastral survey`, 23, y + height - 5, 7, false, muted);
  }
}
