import { formatLocation, formatPollingUnit } from './textUtils';

export interface RegistryAddress {
  address?: string | null;
  ward?: string | null;
  lga?: string | null;
  state?: string | null;
  pollingUnit?: string | null;
}

/** Keep captured addresses separate from administrative and polling-unit data. */
export function registryAddress(data: RegistryAddress) {
  const street = data.address?.trim().replace(/\s+/g, ' ').split(',')
    .map(part => part.trim()).filter(Boolean)
    .filter((part, index, parts) => index === 0 || part.toLowerCase() !== parts[index - 1].toLowerCase())
    .join(', ') || null;
  const locality = [formatLocation(data.lga), formatLocation(data.state)].filter(Boolean).join(', ');
  return {
    street,
    locality: locality || 'Location not recorded',
    ward: formatLocation(data.ward) || 'Not recorded',
    pollingUnit: data.pollingUnit?.trim() ? formatPollingUnit(data.pollingUnit) : 'Not recorded',
    lines: [street, locality].filter((line): line is string => Boolean(line)),
  };
}

export function recordLabel(value?: string | null) {
  if (!value?.trim()) return 'Not recorded';
  const words = value.trim().replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function maskIdentifier(value?: string | null) {
  const clean = value?.trim();
  return clean ? `•••• ${clean.slice(-4)}` : 'Not recorded';
}

export function registryDate(value: Date | string) {
  return new Date(value).toLocaleDateString('en-GB', {
    day: '2-digit', month: 'long', year: 'numeric', timeZone: 'Africa/Lagos',
  });
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]!);
}

export function verificationUrl(baseUrl: string, kind: 'dwelling' | 'certificate', id: string) {
  return `${baseUrl.replace(/\/+$/, '')}/verify-${kind}/${encodeURIComponent(id)}`;
}

/** Use the public request host, including when Next runs behind a reverse proxy. */
export function documentBaseUrl(request: { url: string; headers: Headers }) {
  const url = new URL(request.url);
  const host = (request.headers.get('x-forwarded-host') || request.headers.get('host'))?.split(',')[0].trim();
  const protocol = request.headers.get('x-forwarded-proto')?.split(',')[0].trim();
  const scheme = protocol === 'http' || protocol === 'https' ? protocol : url.protocol.slice(0, -1);
  return new URL(`${scheme}://${host || url.host}`).origin;
}
