import { ArrowIcon } from '@/components/media-kit/icons'

export type Coverage = {
  quote: string
  outlet: string
  href: string
}

export function CoverageQuote({ quote, outlet, href }: Coverage) {
  return (
    <div className="card-hover-lift flex flex-col justify-between rounded-2xl border border-border bg-white p-6">
      <p className="font-display text-lg font-bold leading-snug text-ink">“{quote}”</p>
      <a
        href={href}
        className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground transition hover:text-brand"
      >
        {outlet}
        <ArrowIcon className="h-3 w-3" />
      </a>
    </div>
  )
}
