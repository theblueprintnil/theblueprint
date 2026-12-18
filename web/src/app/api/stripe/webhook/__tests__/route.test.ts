import { beforeEach, describe, expect, it, vi } from 'vitest'
import { subscriptionCreatedEvent } from '@/lib/billing/__tests__/fixtures'

const mocks = vi.hoisted(() => ({
  constructEvent: vi.fn(),
  stripeWebhookSecret: vi.fn(() => 'whsec_test'),
  processStripeEvent: vi.fn(),
}))

vi.mock('@/lib/billing/stripe', () => ({
  getStripe: () => ({
    webhooks: {
      constructEvent: mocks.constructEvent,
    },
  }),
  stripeWebhookSecret: mocks.stripeWebhookSecret,
}))

vi.mock('@/lib/billing/webhook', () => ({
  processStripeEvent: mocks.processStripeEvent,
}))

import { POST } from '../route'

const url = 'http://localhost:3000/api/stripe/webhook'

function webhookRequest(signature?: string): Request {
  const headers = new Headers({ 'content-type': 'application/json' })
  if (signature) headers.set('stripe-signature', signature)
  return new Request(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ id: 'evt_test_sub_created' }),
  })
}

beforeEach(() => {
  mocks.constructEvent.mockReset()
  mocks.processStripeEvent.mockReset()
  mocks.stripeWebhookSecret.mockClear()
  mocks.processStripeEvent.mockResolvedValue({
    received: true,
    action: 'subscription_synced',
    organizationId: 'org-1',
  })
})

describe('POST /api/stripe/webhook', () => {
  it('rejects requests without a stripe-signature header and does not process events', async () => {
    const response = await POST(webhookRequest())
    expect(response.status).toBe(400)
    expect(mocks.constructEvent).not.toHaveBeenCalled()
    expect(mocks.processStripeEvent).not.toHaveBeenCalled()
  })

  it('rejects requests with an invalid signature and does not process events', async () => {
    mocks.constructEvent.mockImplementation(() => {
      throw new Error('No signatures found matching the expected signature for payload')
    })
    const response = await POST(webhookRequest('t=1,v1=invalid'))
    expect(response.status).toBe(400)
    expect(mocks.constructEvent).toHaveBeenCalledTimes(1)
    expect(mocks.constructEvent.mock.calls[0][1]).toBe('t=1,v1=invalid')
    expect(mocks.constructEvent.mock.calls[0][2]).toBe('whsec_test')
    expect(mocks.processStripeEvent).not.toHaveBeenCalled()
  })

  it('verifies the signature against the raw body and processes the verified event once', async () => {
    const event = subscriptionCreatedEvent()
    mocks.constructEvent.mockReturnValue(event)
    const response = await POST(webhookRequest('t=1,v1=valid'))
    expect(response.status).toBe(200)
    expect(mocks.constructEvent).toHaveBeenCalledTimes(1)
    expect(typeof mocks.constructEvent.mock.calls[0][0]).toBe('string')
    expect(mocks.processStripeEvent).toHaveBeenCalledTimes(1)
    expect(mocks.processStripeEvent).toHaveBeenCalledWith({
      id: event.id,
      type: event.type,
      data: { object: event.data.object },
    })
    await expect(response.json()).resolves.toEqual({
      received: true,
      action: 'subscription_synced',
      organizationId: 'org-1',
    })
  })

  it('returns the duplicate result when the event id was already processed', async () => {
    const event = subscriptionCreatedEvent()
    mocks.constructEvent.mockReturnValue(event)
    mocks.processStripeEvent.mockResolvedValue({
      received: true,
      action: 'duplicate',
      organizationId: null,
    })
    const response = await POST(webhookRequest('t=1,v1=valid'))
    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({
      received: true,
      action: 'duplicate',
      organizationId: null,
    })
  })
})
