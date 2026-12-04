import Link from 'next/link'

type ClerkNotConfiguredNoticeProps = {
  action: string
}

export function ClerkNotConfiguredNotice({ action }: ClerkNotConfiguredNoticeProps) {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold text-ink">Authentication is not configured</h1>
      <p className="text-sm text-muted-foreground">
        This deployment cannot {action} because the Clerk credentials are missing. An administrator
        must set{' '}
        <code className="rounded bg-muted px-1.5 py-0.5 text-xs text-ink">
          NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
        </code>{' '}
        and{' '}
        <code className="rounded bg-muted px-1.5 py-0.5 text-xs text-ink">CLERK_SECRET_KEY</code> in
        the hosting environment, then redeploy so the publishable key is inlined at build time.
      </p>
      <p className="text-sm text-muted-foreground">
        Public pages stay available while authentication is offline.
      </p>
      <Link
        href="/"
        className="inline-flex rounded-full bg-brand px-4 py-2 text-sm font-semibold text-brand-foreground transition hover:bg-brand-deep"
      >
        Back to home
      </Link>
    </div>
  )
}
