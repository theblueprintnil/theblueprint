import type { Metadata } from 'next'
import { SignIn } from '@clerk/nextjs'

import { ClerkNotConfiguredNotice } from '@/components/auth/ClerkNotConfiguredNotice'
import { hasClerkServerCredentials } from '@/lib/clerk-config'

export const metadata: Metadata = {
  title: 'Sign in',
}

type LoginPageProps = {
  searchParams: Promise<{ next?: string }>
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { next } = await searchParams
  if (!hasClerkServerCredentials) {
    return <ClerkNotConfiguredNotice action="sign in" />
  }
  const fallbackRedirectUrl = next && next.startsWith('/') ? next : '/app/dashboard'
  return <SignIn signUpUrl="/signup" fallbackRedirectUrl={fallbackRedirectUrl} />
}
