const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
// Matches North American (555-234-8910, (555) 234-8910) and international/Indian (+91 98765 43210, 9876543210)
const PHONE_REGEX =
  /(?:\+\d{1,3}[\s.-]?)?(?:\(\d{3}\)[\s.-]?\d{3}[\s.-]?\d{4}|\b\d{3}[\s.-]\d{3}[\s.-]\d{4}\b|\b\d{5}[\s.-]\d{5}\b|\b[6-9]\d{9}\b|\b\d{10}\b)/g;
const SSN_REGEX = /\b\d{3}-\d{2}-\d{4}\b/g;
const ACCOUNT_REGEX = /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g;

export function maskName(fullName: string): string {
  const cleaned = fullName.trim();
  if (!cleaned) return 'Anonymous Reporter';
  return cleaned
    .split(/\s+/)
    .map((part) => {
      if (part.length <= 2) return `${part[0] ?? '*'}*`;
      return `${part[0]}${'*'.repeat(Math.min(part.length - 2, 4))}${part[part.length - 1]}`;
    })
    .join(' ');
}

export function maskEmail(email: string): string {
  const cleaned = email.trim();
  const atIndex = cleaned.indexOf('@');
  if (atIndex <= 0) return '***@protected';
  const local = cleaned.slice(0, atIndex);
  const domain = cleaned.slice(atIndex + 1);
  const visibleLocal = local.slice(0, Math.min(2, local.length));
  return `${visibleLocal}***@${domain}`;
}

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '***-****';
  const lastFour = digits.slice(-4);
  return `***-***-${lastFour}`;
}

export function redactPII(text: string): string {
  if (!text) return '';
  return text
    .replace(EMAIL_REGEX, '[REDACTED_EMAIL]')
    .replace(ACCOUNT_REGEX, '[REDACTED_ACCOUNT]')
    .replace(SSN_REGEX, '[REDACTED_ID]')
    .replace(PHONE_REGEX, '[REDACTED_PHONE]');
}

export function detectPIIInText(text: string): string[] {
  const findings: string[] = [];
  if (!text) return findings;
  if (new RegExp(EMAIL_REGEX.source).test(text)) findings.push('Email address');
  if (new RegExp(ACCOUNT_REGEX.source).test(text)) findings.push('Account / card number');
  if (new RegExp(SSN_REGEX.source).test(text)) findings.push('Government ID pattern');
  // Strip account & SSN patterns first so 16-digit cards aren't double-flagged as phones
  const withoutAccountsAndSsn = text
    .replace(ACCOUNT_REGEX, ' ')
    .replace(SSN_REGEX, ' ');
  if (new RegExp(PHONE_REGEX.source).test(withoutAccountsAndSsn)) findings.push('Phone number');
  return findings;
}

export function sanitizeCsvCell(value: string): string {
  const str = String(value ?? '');
  // Prevent CSV formula injection including leading tabs or carriage returns
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}
