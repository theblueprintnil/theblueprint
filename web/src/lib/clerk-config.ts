function readClerkKey(raw: string | undefined, prefix: 'pk_' | 'sk_'): string | null {
  if (!raw) return null
  const value = raw.trim().replace(/^["']|["']$/g, '')
  if (!value.startsWith(`${prefix}live_`) && !value.startsWith(`${prefix}test_`)) return null
  return value
}

export const clerkPublishableKey = readClerkKey(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
  'pk_',
)

export const hasClerkPublishableKey = clerkPublishableKey !== null

export const hasClerkServerCredentials =
  hasClerkPublishableKey && readClerkKey(process.env.CLERK_SECRET_KEY, 'sk_') !== null
