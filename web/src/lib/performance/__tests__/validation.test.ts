import { describe, expect, it } from 'vitest'

import {
  emptyMetrics,
  isPrivateHost,
  normalizeMetrics,
  parseDeliverableUrl,
  toCount,
} from '../validation'

describe('parseDeliverableUrl', () => {
  it('accepts https post URLs on the matching platform host', () => {
    expect(parseDeliverableUrl('https://www.instagram.com/reel/abc/', 'instagram')).toEqual({
      ok: true,
      url: 'https://www.instagram.com/reel/abc/',
      platform: 'INSTAGRAM',
    })
    expect(parseDeliverableUrl('https://www.tiktok.com/@athlete/video/123', 'TIKTOK').ok).toBe(true)
    expect(parseDeliverableUrl('https://youtu.be/abc', 'youtube').ok).toBe(true)
    expect(parseDeliverableUrl('https://www.youtube.com/watch?v=abc', 'YOUTUBE').ok).toBe(true)
    expect(parseDeliverableUrl('https://example.com/post/1', 'other').ok).toBe(true)
  })

  it('normalizes whitespace and case and strips the hash fragment', () => {
    expect(parseDeliverableUrl('  HTTPS://INSTAGRAM.COM/p/1#section  ', ' Instagram ')).toEqual({
      ok: true,
      url: 'https://instagram.com/p/1',
      platform: 'INSTAGRAM',
    })
  })

  it('rejects unsupported platforms, empty input, and non-https schemes', () => {
    expect(parseDeliverableUrl('https://www.instagram.com/p/1', 'twitter')).toEqual({
      ok: false,
      error: 'Choose a supported platform.',
    })
    expect(parseDeliverableUrl('', 'INSTAGRAM')).toEqual({
      ok: false,
      error: 'Post URL is required.',
    })
    expect(parseDeliverableUrl('http://www.instagram.com/p/1', 'INSTAGRAM')).toEqual({
      ok: false,
      error: 'Post URL must use https.',
    })
    expect(parseDeliverableUrl('not a url', 'INSTAGRAM')).toEqual({
      ok: false,
      error: 'Post URL must be a valid URL.',
    })
  })

  it('rejects host mismatches per platform', () => {
    expect(parseDeliverableUrl('https://www.tiktok.com/@x/video/1', 'INSTAGRAM')).toEqual({
      ok: false,
      error: 'Post URL must be a link from Instagram.',
    })
    expect(parseDeliverableUrl('https://instagram.com.example.net/p/1', 'INSTAGRAM').ok).toBe(false)
  })

  it('rejects embedded credentials, private hosts, and oversized URLs', () => {
    expect(parseDeliverableUrl('https://user:pass@www.instagram.com/p/1', 'INSTAGRAM')).toEqual({
      ok: false,
      error: 'Post URL must not contain credentials.',
    })
    expect(parseDeliverableUrl('https://localhost/post', 'OTHER')).toEqual({
      ok: false,
      error: 'Post URL must point to a public host.',
    })
    expect(parseDeliverableUrl('https://192.168.1.10/post', 'OTHER').ok).toBe(false)
    expect(
      parseDeliverableUrl(`https://www.instagram.com/p/${'a'.repeat(2100)}`, 'INSTAGRAM'),
    ).toEqual({ ok: false, error: 'Post URL is too long.' })
  })
})

describe('isPrivateHost', () => {
  it('flags loopback, link-local, private, and internal names', () => {
    const privateHosts = [
      'localhost',
      '127.0.0.1',
      '10.0.0.5',
      '172.16.0.1',
      '172.31.255.1',
      '192.168.0.2',
      '169.254.1.1',
      '0.0.0.0',
      'db.local',
      'api.internal',
      '[::1]',
      'fc00::1',
    ]
    for (const host of privateHosts) expect(isPrivateHost(host)).toBe(true)
    const publicHosts = ['www.instagram.com', '172.32.0.1', '8.8.8.8', 'example.com']
    for (const host of publicHosts) expect(isPrivateHost(host)).toBe(false)
  })
})

describe('normalizeMetrics', () => {
  it('coerces arbitrary input into non-negative integer counts', () => {
    expect(
      normalizeMetrics({
        views: '1234',
        likes: -5,
        comments: 2.9,
        shares: null,
        reach: Number.NaN,
        extra: 1,
      }),
    ).toEqual({ views: 1234, likes: 0, comments: 2, shares: 0, reach: 0 })
    expect(normalizeMetrics(null)).toEqual(emptyMetrics())
    expect(normalizeMetrics('views')).toEqual(emptyMetrics())
  })

  it('caps counts at the safe integer limit', () => {
    expect(toCount(1e21)).toBe(Number.MAX_SAFE_INTEGER)
  })
})
