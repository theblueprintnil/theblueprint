import { cn } from '@/lib/cn'

import { KitButton } from '@/components/media-kit/KitButton'
import { CheckIcon } from '@/components/media-kit/icons'

export type Package = {
  name: string
  price: string
  period: string
  description: string
  features: string[]
  cta: string
  href: string
  featured?: boolean
}

export function PackageCard({
  name,
  price,
  period,
  description,
  features,
  cta,
  href,
  featured = false,
}: Package) {
  return (
    <div
      className={cn(
        'relative flex flex-col rounded-2xl border p-7 transition',
        featured
          ? 'border-ink bg-ink text-white shadow-[0_16px_40px_-16px_rgba(11,18,32,0.6)]'
          : 'card-hover-lift border-border bg-white',
      )}
    >
      {featured ? (
        <span className="absolute -top-2.5 left-7 rounded-full bg-brand px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-white">
          Most popular
        </span>
      ) : null}
      <p
        className={cn(
          'text-xs font-bold uppercase tracking-[0.18em]',
          featured ? 'text-white/60' : 'text-muted-foreground',
        )}
      >
        {name}
      </p>
      <div className="mt-4 flex items-baseline gap-2">
        <span className="font-display text-4xl font-extrabold tracking-tight">{price}</span>
        <span className={cn('text-xs', featured ? 'text-white/60' : 'text-muted-foreground')}>
          {period}
        </span>
      </div>
      <p
        className={cn(
          'mt-3 text-sm leading-relaxed',
          featured ? 'text-white/70' : 'text-muted-foreground',
        )}
      >
        {description}
      </p>
      <ul className="mt-5 space-y-2.5">
        {features.map((feature) => (
          <li
            key={feature}
            className={cn(
              'flex items-start gap-2.5 text-sm leading-relaxed',
              featured ? 'text-white/85' : 'text-muted-foreground',
            )}
          >
            <span className={cn('mt-0.5', featured ? 'text-cyan' : 'text-brand')}>
              <CheckIcon />
            </span>
            {feature}
          </li>
        ))}
      </ul>
      <div className="mt-auto pt-6">
        <KitButton href={href} variant={featured ? 'onDark' : 'secondary'} className="w-full">
          {cta}
        </KitButton>
      </div>
    </div>
  )
}
