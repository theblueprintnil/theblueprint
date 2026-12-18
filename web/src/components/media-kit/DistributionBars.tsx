export type Distribution = {
  label: string
  pct: number
}

type DistributionBarsProps = {
  title: string
  caption?: string
  items: Distribution[]
}

export function DistributionBars({ title, caption, items }: DistributionBarsProps) {
  return (
    <div className="rounded-2xl border border-border bg-white p-7">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="text-xs font-bold uppercase tracking-[0.22em] text-brand">{title}</h3>
        {caption ? <span className="text-xs text-muted-foreground">{caption}</span> : null}
      </div>
      <ul className="mt-6 space-y-4">
        {items.map((item) => (
          <li key={item.label}>
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-muted-foreground">{item.label}</span>
              <span className="font-medium text-ink">{item.pct}%</span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-brand"
                style={{ width: `${Math.min(item.pct * 2.4, 100)}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
