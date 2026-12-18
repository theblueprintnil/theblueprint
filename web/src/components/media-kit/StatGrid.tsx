export type Stat = {
  value: string
  label: string
  note?: string
}

export function StatGrid({ stats }: { stats: Stat[] }) {
  return (
    <div className="grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
      {stats.map((stat) => (
        <div key={stat.label} className="bg-white p-6">
          <p className="font-display text-3xl font-extrabold leading-none tracking-tight text-ink">
            {stat.value}
          </p>
          <p className="mt-3 text-sm font-medium text-ink">{stat.label}</p>
          {stat.note ? (
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{stat.note}</p>
          ) : null}
        </div>
      ))}
    </div>
  )
}
