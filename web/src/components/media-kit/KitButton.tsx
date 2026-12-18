import Link from 'next/link'
import type { ReactNode } from 'react'

import { cn } from '@/lib/cn'

type KitButtonProps = {
  children: ReactNode
  href: string
  variant?: 'primary' | 'secondary' | 'onDark'
  className?: string
}

export function KitButton({ children, href, variant = 'primary', className }: KitButtonProps) {
  const styles = {
    primary:
      'brand-gradient text-white shadow-[0_10px_30px_rgba(0,127,255,0.35)] hover:opacity-90',
    secondary: 'border border-border bg-white text-ink hover:border-brand/40 hover:text-brand',
    onDark: 'bg-white text-brand shadow-[0_10px_30px_rgba(0,20,60,0.25)] hover:opacity-90',
  } as const
  const classes = cn(
    'inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold transition',
    styles[variant],
    className,
  )
  const isInternalRoute = href.startsWith('/') && !/\.[a-z0-9]+$/i.test(href)
  if (isInternalRoute) {
    return (
      <Link href={href} className={classes}>
        {children}
      </Link>
    )
  }
  return (
    <a href={href} className={classes}>
      {children}
    </a>
  )
}
