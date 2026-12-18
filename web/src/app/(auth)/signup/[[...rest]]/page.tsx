import type { Metadata } from 'next'
import { SignUp } from '@clerk/nextjs'

import { ClerkNotConfiguredNotice } from '@/components/auth/ClerkNotConfiguredNotice'
import { hasClerkServerCredentials } from '@/lib/clerk-config'

export const metadata: Metadata = {
  title: 'Create your account',
}

export default function SignUpPage() {
  if (!hasClerkServerCredentials) {
    return <ClerkNotConfiguredNotice action="create an account" />
  }
  return <SignUp signInUrl="/login" fallbackRedirectUrl="/onboarding" />
}
