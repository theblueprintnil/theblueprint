export function LogoWall({ names }: { names: string[] }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-4 border-y border-border/70 py-6">
      {names.map((name) => (
        <span
          key={name}
          className="font-display text-lg font-bold tracking-tight text-muted-foreground"
        >
          {name}
        </span>
      ))}
    </div>
  )
}
