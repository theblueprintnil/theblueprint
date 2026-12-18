export type Spec = {
  placement: string
  size: string
  format: string
}

export function SpecRows({ specs }: { specs: Spec[] }) {
  return (
    <div className="divide-y divide-border rounded-2xl border border-border bg-white">
      {specs.map((spec) => (
        <div
          key={spec.placement}
          className="grid grid-cols-1 gap-1 px-6 py-4 sm:grid-cols-3 sm:gap-4"
        >
          <p className="text-sm font-medium text-ink">{spec.placement}</p>
          <p className="text-sm text-muted-foreground">{spec.size}</p>
          <p className="text-xs text-muted-foreground">{spec.format}</p>
        </div>
      ))}
    </div>
  )
}
