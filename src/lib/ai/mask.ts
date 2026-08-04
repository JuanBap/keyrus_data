/**
 * PII masking for anything that leaves the browser. The profile is aggregate by
 * nature; sample rows are not — so emails and phone-like numbers are masked
 * before they reach the API. Client data stays client data.
 */
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const PHONE_RE = /^[+()\s.-]*(?:\d[()\s.-]*){9,15}$/

export function maskValue(raw: string): string {
  const v = raw.trim()
  if (v === '') return raw
  if (EMAIL_RE.test(v)) {
    const [user, domain] = v.split('@')
    const tld = domain.includes('.') ? domain.slice(domain.lastIndexOf('.')) : ''
    return `${user[0]}***@${domain[0]}***${tld}`
  }
  if (PHONE_RE.test(v) && /\d{4}/.test(v.replace(/\D/g, ''))) {
    const digits = v.replace(/\D/g, '')
    return `***${digits.slice(-4)}`
  }
  return raw
}

export const maskRow = (row: string[]): string[] => row.map(maskValue)
