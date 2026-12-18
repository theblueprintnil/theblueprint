export type TeamMember = {
  initials: string
  name: string
  role: string
  bio: string
}

export function TeamProfileCard({ initials, name, role, bio }: TeamMember) {
  return (
    <div className="card-hover-lift rounded-2xl border border-border bg-white p-6">
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-ink text-xs font-bold uppercase text-white">
        {initials}
      </span>
      <p className="mt-4 text-base font-medium text-ink">{name}</p>
      <p className="mt-0.5 text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        {role}
      </p>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{bio}</p>
    </div>
  )
}
