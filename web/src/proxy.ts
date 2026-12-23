import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import type { NextFetchEvent, NextMiddleware, NextRequest } from 'next/server'

import { hasClerkServerCredentials } from '@/lib/clerk-config'

const isProtectedRoute = createRouteMatcher([
  '/app/:path*',
  '/dashboard/:path*',
  '/admin/:path*',
  '/platform-admin/:path*',
])

let cachedClerkProxy: NextMiddleware | null | undefined

function getClerkProxy(): NextMiddleware | null {
  if (cachedClerkProxy === undefined) {
    cachedClerkProxy = hasClerkServerCredentials
      ? clerkMiddleware(async (auth, req: NextRequest) => {
          const { userId } = await auth()
          if (!userId && isProtectedRoute(req)) {
            const loginUrl = new URL('/login', req.url)
            loginUrl.searchParams.set('next', req.nextUrl.pathname)
            return NextResponse.redirect(loginUrl)
          }
          return NextResponse.next()
        })
      : null
  }
  return cachedClerkProxy
}

let loggedMissingClerkConfig = false

function unconfiguredProxy(req: NextRequest): Response {
  if (!loggedMissingClerkConfig) {
    loggedMissingClerkConfig = true
    console.error(
      '[auth] Clerk is not configured: NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY must both be set. Protected routes fail closed until the keys are provided and the app is redeployed.',
    )
  }
  if (isProtectedRoute(req)) {
    const loginUrl = new URL('/login', req.url)
    loginUrl.searchParams.set('next', req.nextUrl.pathname)
    return NextResponse.redirect(loginUrl)
  }
  return NextResponse.next()
}

export default function proxy(
  req: NextRequest,
  event: NextFetchEvent,
): ReturnType<NextMiddleware> {
  const handler = getClerkProxy()
  if (!handler) return unconfiguredProxy(req)
  return handler(req, event)
}

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
    '/__clerk/:path*',
  ],
}
