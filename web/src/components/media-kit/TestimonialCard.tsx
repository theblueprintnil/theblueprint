export type Testimonial = {
  quote: string
  name: string
  role: string
}

export function TestimonialCard({ quote, name, role }: Testimonial) {
  const initials = name
    .split(' ')
    .map((part) => part[0])
    .join('')
  return (
    <div className="card-hover-lift flex flex-col justify-between rounded-2xl border border-border bg-white p-6">
      <p className="text-sm leading-relaxed text-muted-foreground">“{quote}”</p>
      <div className="mt-6 flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-tint text-xs font-bold uppercase text-brand">
          {initials}
        </span>
        <div>
          <p className="text-sm font-medium leading-tight text-ink">{name}</p>
          <p className="text-xs text-muted-foreground">{role}</p>
        </div>
      </div>
    </div>
  )
}
