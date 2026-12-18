import { cn } from '@/lib/cn'

export type Swatch = {
  name: string
  hex: string
  light?: boolean
}

export function ColorPalette({ colors }: { colors: Swatch[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {colors.map((color) => (
        <div key={color.hex} className="overflow-hidden rounded-xl border border-border bg-white">
          <div
            className="flex h-20 items-end justify-end p-2"
            style={{ backgroundColor: color.hex }}
          >
            <span
              className={cn('font-display text-xs font-bold', color.light ? 'text-white' : 'text-ink')}
            >
              Aa
            </span>
          </div>
          <div className="px-3 py-2.5">
            <p className="text-sm font-medium text-ink">{color.name}</p>
            <p className="text-xs text-muted-foreground">{color.hex}</p>
          </div>
        </div>
      ))}
    </div>
  )
}
