import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  runCronMetricsSync: vi.fn(),
}))

vi.mock('@/lib/performance/cron-job', () => ({
  runCronMetricsSync: mocks.runCronMetricsSync,
}))

import { GET } from '../route'

const url = 'http://localhost:3000/api/cron/metrics-sync'

function cronRequest(authorization?: string): Request {
  const headers = new Headers()
  if (authorization) headers.set('authorization', authorization)
  return new Request(url, { method: 'GET', headers })
}

describe('GET /api/cron/metrics-sync', () => {
  beforeEach(() => {
    mocks.runCronMetricsSync.mockReset()
    mocks.runCronMetricsSync.mockResolvedValue({ scanned: 2, synced: 1, failed: 1 })
    process.env.CRON_SECRET = 'cron-secret'
  })

  afterEach(() => {
    delete process.env.CRON_SECRET
  })

  it('returns 503 and does nothing when the cron secret is not configured', async () => {
    delete process.env.CRON_SECRET
    const response = await GET(cronRequest('Bearer cron-secret'))
    expect(response.status).toBe(503)
    expect(mocks.runCronMetricsSync).not.toHaveBeenCalled()
  })

  it('returns 401 for missing or wrong credentials and does not sync', async () => {
    expect((await GET(cronRequest())).status).toBe(401)
    expect((await GET(cronRequest('Bearer wrong'))).status).toBe(401)
    expect(mocks.runCronMetricsSync).not.toHaveBeenCalled()
  })

  it('runs the bounded sync and reports counts for a valid token', async () => {
    const response = await GET(cronRequest('Bearer cron-secret'))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ scanned: 2, synced: 1, failed: 1 })
    expect(mocks.runCronMetricsSync).toHaveBeenCalledTimes(1)
  })
})
