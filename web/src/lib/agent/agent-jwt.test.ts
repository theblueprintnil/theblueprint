import { createVerify, generateKeyPairSync } from 'node:crypto'

import { describe, expect, it, vi } from 'vitest'

import { mintAgentJwt } from './agent-jwt'

const { publicKey, privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
})

function decodeSegment(segment: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'))
}

function mint(organizationId = 'org-1') {
  return mintAgentJwt({
    organizationId,
    privateKeyPem: privateKey,
    keyId: 'internal-web',
    ttlSeconds: 90,
  })
}

describe('mintAgentJwt', () => {
  it('mints a verifiable RS256 token with the full claim set', () => {
    const token = mint()
    const [header, payload, signature] = token.split('.')
    expect(header).toBeTruthy()
    expect(payload).toBeTruthy()
    expect(signature).toBeTruthy()
    expect(decodeSegment(header)).toEqual({ alg: 'RS256', typ: 'JWT', kid: 'internal-web' })
    const claims = decodeSegment(payload)
    expect(claims.tenant_id).toBe('org-1')
    expect(claims.org_id).toBe('org-1')
    expect(claims.agent_id).toBe('blueprint-web-dispatcher')
    expect(claims.scopes).toEqual(['a2a:read', 'a2a:task:execute'])
    expect(claims.delegation_depth).toBe(0)
    expect(typeof claims.jti).toBe('string')
    expect((claims.exp as number) - (claims.iat as number)).toBe(90)
    const verifier = createVerify('RSA-SHA256')
    verifier.update(`${header}.${payload}`)
    expect(verifier.verify(publicKey, Buffer.from(signature, 'base64url'))).toBe(true)
  })

  it('mints a fresh jti per call', () => {
    const first = decodeSegment(mint().split('.')[1])
    const second = decodeSegment(mint().split('.')[1])
    expect(first.jti).not.toBe(second.jti)
  })

  it('binds the organization to both tenant claims', () => {
    const claims = decodeSegment(mint('org-42').split('.')[1])
    expect(claims.tenant_id).toBe('org-42')
    expect(claims.org_id).toBe('org-42')
  })

  it('signs with the AGENT_INTERNAL_JWT_KEY inline PEM when no override is provided', () => {
    vi.stubEnv('AGENT_INTERNAL_JWT_KEY', privateKey)
    try {
      const [header, payload, signature] = mintAgentJwt({ organizationId: 'org-inline' }).split('.')
      const verifier = createVerify('RSA-SHA256')
      verifier.update(`${header}.${payload}`)
      expect(verifier.verify(publicKey, Buffer.from(signature, 'base64url'))).toBe(true)
      expect(decodeSegment(payload).org_id).toBe('org-inline')
    } finally {
      vi.unstubAllEnvs()
    }
  })
})

describe('mintAgentJwt inline PEM normalization', () => {
  function expectInlineKeyVerifies(key: string) {
    vi.stubEnv('AGENT_INTERNAL_JWT_KEY', key)
    try {
      const [header, payload, signature] = mintAgentJwt({ organizationId: 'org-mangled' }).split('.')
      const verifier = createVerify('RSA-SHA256')
      verifier.update(`${header}.${payload}`)
      expect(verifier.verify(publicKey, Buffer.from(signature, 'base64url'))).toBe(true)
    } finally {
      vi.unstubAllEnvs()
    }
  }

  it('signs when the inline key carries literal \\n escapes', () => {
    expectInlineKeyVerifies(privateKey.replace(/\n/g, '\\n'))
  })

  it('signs when the inline key has all newlines stripped', () => {
    expectInlineKeyVerifies(privateKey.replace(/\n/g, ''))
  })

  it('signs when the inline key joins lines with spaces', () => {
    expectInlineKeyVerifies(privateKey.replace(/\n/g, ' '))
  })

  it('signs when the inline key uses CRLF line endings', () => {
    expectInlineKeyVerifies(privateKey.replace(/\n/g, '\r\n'))
  })

  it('normalizes a mangled privateKeyPem override', () => {
    const [header, payload, signature] = mintAgentJwt({
      organizationId: 'org-override',
      privateKeyPem: privateKey.replace(/\n/g, '\\n'),
      keyId: 'internal-web',
    }).split('.')
    const verifier = createVerify('RSA-SHA256')
    verifier.update(`${header}.${payload}`)
    expect(verifier.verify(publicKey, Buffer.from(signature, 'base64url'))).toBe(true)
  })

  it('throws a descriptive error when the key value is not PEM material', () => {
    vi.stubEnv('AGENT_INTERNAL_JWT_KEY', 'not-a-pem')
    try {
      expect(() => mintAgentJwt({ organizationId: 'org-bad' })).toThrow(
        /private key PEM could not be parsed/,
      )
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('throws a descriptive error when the inline key is only a BEGIN line', () => {
    vi.stubEnv('AGENT_INTERNAL_JWT_KEY', '-----BEGIN RSA PRIVATE KEY-----')
    try {
      expect(() => mintAgentJwt({ organizationId: 'org-truncated' })).toThrow(
        /private key PEM could not be parsed \(it has a BEGIN line without an END line/,
      )
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('throws a descriptive error when the inline key is a placeholder block', () => {
    vi.stubEnv(
      'AGENT_INTERNAL_JWT_KEY',
      '-----BEGIN RSA PRIVATE KEY-----\nMIIEpAIBAABCG...(your 2048-bit private key)...\n-----END RSA PRIVATE KEY-----',
    )
    try {
      expect(() => mintAgentJwt({ organizationId: 'org-placeholder' })).toThrow(
        /private key PEM could not be parsed \(the data between its BEGIN and END lines is not base64/,
      )
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('throws a descriptive error when a privateKeyPem override is only a BEGIN line', () => {
    expect(() =>
      mintAgentJwt({
        organizationId: 'org-override-truncated',
        privateKeyPem: '-----BEGIN PRIVATE KEY-----',
      }),
    ).toThrow(/BEGIN line without an END line/)
  })
})
