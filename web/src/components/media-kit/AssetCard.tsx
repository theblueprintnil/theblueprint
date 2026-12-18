import type { ReactNode } from 'react'

import { cn } from '@/lib/cn'

import { DownloadIcon } from '@/components/media-kit/icons'

type AssetCardProps = {
  label: string
  context: string
  href?: string
  dark?: boolean
  children: ReactNode
}

export function AssetCard({
  label,
  context,
  href = '#',
  dark = false,
  children,
}: AssetCardProps) {
  return (
    <div className="card-hover-lift overflow-hidden rounded-2xl border border-border bg-white">
      <div
        className={cn('flex h-36 items-center justify-center', dark ? 'bg-ink' : 'bg-brand-tint')}
      >
        {children}
      </div>
      <div className="flex items-start justify-between gap-3 border-t border-border p-4">
        <div>
          <p className="text-sm font-medium text-ink">{label}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{context}</p>
        </div>
        <a
          href={href}
          className="mt-0.5 inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground transition hover:border-brand/40 hover:text-brand"
        >
          SVG
          <DownloadIcon className="h-3 w-3" />
        </a>
      </div>
    </div>
  )
}
