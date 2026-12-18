import { createSign, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'

export const AGENT_JWT_SCOPES = ['a2a:read', 'a2a:task:execute'] as const

export interface MintAgentJwtInput {
  organizationId: string
  privateKeyPem?: string
  keyId?: string
  issuer?: string
  audience?: string
  ttlSeconds?: number
}

const ISSUER = process.env.AGENT_JWT_ISSUER ?? 'https://agents.blueprint.local'
const AUDIENCE = process.env.AGENT_JWT_AUDIENCE ?? 'blueprint-agent-gateway'
const KEY_ID = process.env.AGENT_INTERNAL_JWT_KEY_ID ?? 'internal-web'
const AGENT_ID = process.env.AGENT_INTERNAL_AGENT_ID ?? 'blueprint-web-dispatcher'

let cachedKey: string | null = null

function toBase64Url(value: string): string {
  return Buffer.from(value, 'utf8').toString('base64url')
}

function normalizePem(value: string): string {
  const unescaped = value.replace(/\\r/g, '').replace(/\\n/g, '\n').trim()
  const match = unescaped.match(
    /-----BEGIN ([A-Z0-9 ]+)-----([A-Za-z0-9+/=\s]+)-----END ([A-Z0-9 ]+)-----/,
  )
  if (!match || match[1] !== match[3]) return unescaped
  const body = match[2].replace(/\s+/g, '')
  const lines = body.match(/.{1,64}/g) ?? []
  return `-----BEGIN ${match[1]}-----\n${lines.join('\n')}\n-----END ${match[3]}-----\n`
}

function validatedPem(pem: string): string {
  if (!/-----BEGIN [A-Z0-9 ]+-----/.test(pem)) return pem
  const block = /-----BEGIN [A-Z0-9 ]+-----([\s\S]*?)-----END [A-Z0-9 ]+-----/.exec(pem)
  if (!block) {
    throw new Error(
      'Agent JWT signing failed: the configured private key PEM could not be parsed (it has a BEGIN line without an END line; the value is truncated or a placeholder). Re-enter AGENT_INTERNAL_JWT_KEY with the full PEM, including its BEGIN and END lines.',
    )
  }
  const body = block[1] ?? ''
  if (body.trim() === '' || /[^A-Za-z0-9+/=\s]/.test(body)) {
    throw new Error(
      'Agent JWT signing failed: the configured private key PEM could not be parsed (the data between its BEGIN and END lines is not base64; the value looks like a placeholder). Re-enter AGENT_INTERNAL_JWT_KEY with the full PEM, including its BEGIN and END lines.',
    )
  }
  return pem
}

function resolvePrivateKey(override?: string): string {
  if (override) return validatedPem(normalizePem(override))
  const inlineKey = process.env.AGENT_INTERNAL_JWT_KEY?.trim()
  if (inlineKey) return validatedPem(normalizePem(inlineKey))
  const keyPath = process.env.AGENT_INTERNAL_JWT_KEY_PATH
  if (!keyPath) {
    throw new Error(
      'AGENT_INTERNAL_JWT_KEY or AGENT_INTERNAL_JWT_KEY_PATH is not configured. See web/.env.example. Shared secrets are retired.',
    )
  }
  if (cachedKey === null) {
    const loaded = readFileSync(keyPath, 'utf8')
    cachedKey = loaded
    return validatedPem(loaded)
  }
  return validatedPem(cachedKey)
}

export function mintAgentJwt(input: MintAgentJwtInput): string {
  const privateKey = resolvePrivateKey(input.privateKeyPem)
  const keyId = input.keyId ?? KEY_ID
  const now = Math.floor(Date.now() / 1000)
  const header = { alg: 'RS256', typ: 'JWT', kid: keyId }
  const claims = {
    sub: AGENT_ID,
    iss: input.issuer ?? ISSUER,
    aud: input.audience ?? AUDIENCE,
    exp: now + (input.ttlSeconds ?? 120),
    iat: now,
    jti: randomUUID(),
    tenant_id: input.organizationId,
    org_id: input.organizationId,
    agent_id: AGENT_ID,
    scopes: [...AGENT_JWT_SCOPES],
    delegation_depth: 0,
  }
  const encodedHeader = toBase64Url(JSON.stringify(header))
  const encodedClaims = toBase64Url(JSON.stringify(claims))
  const signer = createSign('RSA-SHA256')
  signer.update(`${encodedHeader}.${encodedClaims}`)
  let signature: Buffer
  try {
    signature = signer.sign(privateKey)
  } catch (error) {
    const detail = error instanceof Error ? error.message.split('\n')[0] : String(error)
    throw new Error(
      `Agent JWT signing failed: the configured private key PEM could not be parsed (${detail}). Re-enter AGENT_INTERNAL_JWT_KEY with the full PEM, including its BEGIN and END lines.`,
    )
  }
  return `${encodedHeader}.${encodedClaims}.${signature.toString('base64url')}`
}
