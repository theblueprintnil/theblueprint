export const DELIVERABLE_PLATFORMS = ['INSTAGRAM', 'TIKTOK', 'YOUTUBE', 'OTHER'] as const

export type DeliverablePlatform = (typeof DELIVERABLE_PLATFORMS)[number]

export const PLATFORM_LABELS: Record<DeliverablePlatform, string> = {
  INSTAGRAM: 'Instagram',
  TIKTOK: 'TikTok',
  YOUTUBE: 'YouTube',
  OTHER: 'Other platform',
}

const PLATFORM_HOSTS: Record<Exclude<DeliverablePlatform, 'OTHER'>, RegExp> = {
  INSTAGRAM: /^(?:www\.)?instagram\.com$/,
  TIKTOK: /^(?:www\.)?tiktok\.com$/,
  YOUTUBE: /^(?:www\.)?(?:youtube\.com|youtu\.be)$/,
}

const MAX_URL_LENGTH = 2048

export const METRIC_KEYS = ['views', 'likes', 'comments', 'shares', 'reach'] as const

export type MetricKey = (typeof METRIC_KEYS)[number]

export type MetricSnapshot = Record<MetricKey, number>

export function emptyMetrics(): MetricSnapshot {
  return { views: 0, likes: 0, comments: 0, shares: 0, reach: 0 }
}

export function isDeliverablePlatform(value: string): value is DeliverablePlatform {
  return (DELIVERABLE_PLATFORMS as readonly string[]).includes(value)
}

export function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return true
  if (host === '::1' || host === '::' || /^f[cd][0-9a-f]{2}:/.test(host)) return true
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)
  if (!ipv4) return false
  const first = Number(ipv4[1])
  const second = Number(ipv4[2])
  if (first === 0 || first === 10 || first === 127) return true
  if (first === 169 && second === 254) return true
  if (first === 172 && second >= 16 && second <= 31) return true
  return first === 192 && second === 168
}

export type DeliverableUrlResult =
  | { ok: true; url: string; platform: DeliverablePlatform }
  | { ok: false; error: string }

export function parseDeliverableUrl(rawUrl: string, rawPlatform: string): DeliverableUrlResult {
  const platform = rawPlatform.trim().toUpperCase()
  if (!isDeliverablePlatform(platform)) return { ok: false, error: 'Choose a supported platform.' }
  const candidate = rawUrl.trim()
  if (!candidate) return { ok: false, error: 'Post URL is required.' }
  if (candidate.length > MAX_URL_LENGTH) return { ok: false, error: 'Post URL is too long.' }
  let parsed: URL
  try {
    parsed = new URL(candidate)
  } catch {
    return { ok: false, error: 'Post URL must be a valid URL.' }
  }
  if (parsed.protocol !== 'https:') return { ok: false, error: 'Post URL must use https.' }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Post URL must not contain credentials.' }
  }
  const hostname = parsed.hostname.toLowerCase()
  if (isPrivateHost(hostname)) return { ok: false, error: 'Post URL must point to a public host.' }
  if (platform !== 'OTHER' && !PLATFORM_HOSTS[platform].test(hostname)) {
    return { ok: false, error: `Post URL must be a link from ${PLATFORM_LABELS[platform]}.` }
  }
  parsed.hash = ''
  return { ok: true, url: parsed.toString(), platform }
}

export function toCount(value: unknown): number {
  const number =
    typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN
  if (!Number.isFinite(number) || number <= 0) return 0
  return Math.min(Math.floor(number), Number.MAX_SAFE_INTEGER)
}

export function normalizeMetrics(raw: unknown): MetricSnapshot {
  const source = raw !== null && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  return {
    views: toCount(source.views),
    likes: toCount(source.likes),
    comments: toCount(source.comments),
    shares: toCount(source.shares),
    reach: toCount(source.reach),
  }
}
