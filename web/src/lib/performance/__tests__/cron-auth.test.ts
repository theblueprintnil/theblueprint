import { describe, expect, it } from 'vitest'

import { verifyCronAuthorization } from '../cron-auth'

describe('verifyCronAuthorization', () => {
  const secret = 'cron-secret-value'

  it('accepts the bearer token and a bare token when the secret matches', () => {
    expect(verifyCronAuthorization(`Bearer ${secret}`, secret)).toBe(true)
    expect(verifyCronAuthorization(`bearer   ${secret}  `, secret)).toBe(true)
    expect(verifyCronAuthorization(secret, secret)).toBe(true)
  })

  it('rejects missing headers, missing secrets, and mismatches', () => {
    expect(verifyCronAuthorization(null, secret)).toBe(false)
    expect(verifyCronAuthorization(`Bearer ${secret}`, undefined)).toBe(false)
    expect(verifyCronAuthorization(`Bearer ${secret}`, '   ')).toBe(false)
    expect(verifyCronAuthorization('Bearer ', secret)).toBe(false)
    expect(verifyCronAuthorization('Bearer wrong', secret)).toBe(false)
    expect(verifyCronAuthorization(`Bearer ${secret}x`, secret)).toBe(false)
  })
})
