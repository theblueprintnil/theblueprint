import { createHash, timingSafeEqual } from 'node:crypto'

function digest(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest()
}

export function verifyCronAuthorization(header: string | null, secret: string | undefined): boolean {
  if (!secret || secret.trim() === '' || !header) return false
  const provided = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : header.trim()
  if (!provided) return false
  return timingSafeEqual(digest(provided), digest(secret))
}
