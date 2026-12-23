'use client'

import { Show, SignInButton, SignOutButton } from '@clerk/nextjs'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

interface AccountMenuProps {
  hasClerk: boolean
}

const MENU_ITEM_CLASS =
  'flex w-full items-center rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition hover:bg-brand-tint hover:text-brand'

export function AccountMenu({ hasClerk }: AccountMenuProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        onClick={() => setOpen((value) => !value)}
        className="grid h-10 w-10 cursor-pointer place-items-center rounded-full border border-border bg-white text-ink transition hover:border-brand/40 hover:text-brand"
      >
        <svg
          viewBox="0 0 20 20"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden
        >
          <circle cx="10" cy="6" r="3" />
          <path d="M4.2 16.4c1.1-2.5 3.3-4 5.8-4s4.7 1.5 5.8 4" strokeLinecap="round" />
        </svg>
      </button>
      {open ? (
        <div
          role="menu"
          aria-label="Account"
          className="absolute right-0 top-full z-50 mt-2 w-56 rounded-2xl border border-border bg-white p-2 shadow-[0_24px_70px_rgba(0,60,140,0.14)]"
        >
          <Link
            role="menuitem"
            href="/features"
            className={MENU_ITEM_CLASS}
            onClick={() => setOpen(false)}
          >
            Features
          </Link>
          <Link role="menuitem" href="/" className={MENU_ITEM_CLASS} onClick={() => setOpen(false)}>
            Home
          </Link>
          <div aria-hidden className="my-2 h-px bg-border" />
          {hasClerk ? (
            <Show
              when="signed-out"
              fallback={
                <div className="space-y-0.5">
                  <Link
                    role="menuitem"
                    href="/app/dashboard"
                    className={MENU_ITEM_CLASS}
                    onClick={() => setOpen(false)}
                  >
                    Go to app
                  </Link>
                  <SignOutButton signOutOptions={{ redirectUrl: '/' }}>
                    <button
                      type="button"
                      role="menuitem"
                      className={`${MENU_ITEM_CLASS} cursor-pointer text-left`}
                      onClick={() => setOpen(false)}
                    >
                      Log out
                    </button>
                  </SignOutButton>
                </div>
              }
            >
              <SignInButton>
                <button
                  type="button"
                  role="menuitem"
                  className={`${MENU_ITEM_CLASS} cursor-pointer text-left`}
                  onClick={() => setOpen(false)}
                >
                  Sign in
                </button>
              </SignInButton>
            </Show>
          ) : (
            <Link
              role="menuitem"
              href="/login"
              className={MENU_ITEM_CLASS}
              onClick={() => setOpen(false)}
            >
              Sign in
            </Link>
          )}
        </div>
      ) : null}
    </div>
  )
}
