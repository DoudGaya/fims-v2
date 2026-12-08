export interface NormalizedPhone {
  raw: string;
  local: string | null; // 11-digit 080...
  intl: string | null;  // 23480...
  validFormat: boolean;
}

const VALID_NG_PREFIXES = /^0(70|80|81|90|91)\d{8}$/;

export function normalizeNigerianPhone(phone?: string | null): NormalizedPhone {
  const raw = (phone || '').trim();
  const digits = raw.replace(/\D/g, '');

  let local: string | null = null;
  if (digits.length === 11 && digits.startsWith('0')) {
    local = digits;
  } else if (digits.length === 13 && digits.startsWith('234')) {
    local = '0' + digits.slice(3);
  } else if (digits.length === 10 && /^[789][01]\d{8}$/.test(digits)) {
    local = '0' + digits;
  }

  const validFormat = Boolean(local && /^[+\d\s().-]+$/.test(raw) && VALID_NG_PREFIXES.test(local));
  const intl = local ? '234' + local.slice(1) : null;

  return { raw, local, intl, validFormat };
}

/** Capture accepts an explicit local or +234 number; missing digits need human correction. */
export function capturePhone(phone: string): string | null {
  const digits=phone.trim().replace(/[\s().-]/g,'');
  if(!/^(?:0\d{10}|\+?234\d{10})$/.test(digits))return null;
  const normalized=normalizeNigerianPhone(digits);
  return normalized.validFormat?normalized.local:null;
}

export async function checkTermiiNumberStatus(phone: string): Promise<{
  active: boolean;
  network?: string;
  dnd?: boolean;
  reason?: string;
}> {
  const apiKey = process.env.TERMII_API_KEY;
  const baseUrl = process.env.TERMII_BASE_URL || 'https://v3.api.termii.com';
  if (!apiKey) {
    throw new Error('TERMII_API_KEY is not configured');
  }

  const norm = normalizeNigerianPhone(phone);
  if (!norm.validFormat || !norm.intl) {
    return { active: false, reason: 'Invalid Nigerian GSM format' };
  }

  const url = `${baseUrl}/api/insight/number/query?api_key=${encodeURIComponent(apiKey)}&phone_number=${encodeURIComponent(norm.intl)}`;
  const res = await fetch(url, { method: 'GET' });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Termii status HTTP ${res.status}: ${errText.slice(0, 120)}`);
  }

  const data = await res.json();
  const entry = Array.isArray(data?.result) ? data.result[0] : data?.result || data;
  const statusStr = String(entry?.status || entry?.routeDetail?.status || '').toLowerCase();
  const network = entry?.network || entry?.routeDetail?.network || entry?.operator;
  const dnd = Boolean(entry?.dnd_active ?? entry?.dnd);

  // Termii returns status: "Valid" or number is reachable on an active operator
  const active =
    statusStr === 'valid' ||
    statusStr === 'active' ||
    statusStr === '200' ||
    (Boolean(network) && !statusStr.includes('invalid') && !statusStr.includes('absent'));

  return {
    active,
    network: network ? String(network) : undefined,
    dnd,
    reason: active ? undefined : `Termii status: ${statusStr || 'Unknown'}`,
  };
}
