import { cn } from '@/lib/cn'

export function KitMark({ className = 'h-12 w-12' }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'relative grid place-items-center overflow-hidden rounded-xl brand-gradient shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_6px_18px_rgba(0,127,255,0.35)]',
        className,
      )}
    >
      <svg
        viewBox="0 0 24 24"
        className="relative z-10 h-1/2 w-1/2 text-white"
        fill="currentColor"
        aria-hidden
      >
        <path d="M6 2h7.2a4.8 4.8 0 1 1 0 9.6H9.6v4.4H6.6V2h-.6zm3 3v3.6h3a1.8 1.8 0 1 0 0-3.6H9z" />
        <rect x="3.4" y="18.2" width="17.2" height="3.4" rx="1.1" />
      </svg>
      <span className="absolute bottom-[10%] left-1/2 h-[2px] w-[38%] -translate-x-1/2 rounded-full bg-cyan" />
    </span>
  )
}
