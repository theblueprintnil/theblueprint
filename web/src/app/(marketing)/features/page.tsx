import type { Metadata } from 'next'
import Link from 'next/link'

import { CtaBand } from '@/components/brand/CtaBand'
import { PageHero } from '@/components/brand/PageHero'

export const metadata: Metadata = {
  title: 'Features',
  description:
    'The features of The Blueprint NIL operating platform: verified athlete profiles, shareable media kits, a deal pipeline with disclosure checkpoints, brand campaign workspaces, and guardian consent flows.',
}

const FEATURE_CARDS = [
  {
    title: 'Verified athlete profiles',
    body: 'School, sport, and eligibility context on every profile so sponsors can assess fit without guessing.',
  },
  {
    title: 'Shareable media kits',
    body: 'A brand package athletes control: real audience numbers, downloadable assets, and a public page sponsors can cite.',
  },
  {
    title: 'Deal pipeline',
    body: 'Brief, negotiate, contract, and deliver — every stage tracked from inquiry to signed deal with an audit trail.',
  },
  {
    title: 'Disclosure checkpoints',
    body: 'Required-tag workflows per platform and deal stage keep posts compliant instead of afterthought fixes.',
  },
  {
    title: 'Brand campaign workspace',
    body: 'Discover athletes, brief a campaign, set a budget, and manage deliverables with compliance guardrails built in.',
  },
  {
    title: 'Guardian consent',
    body: 'Minors get a guardian portal with approval steps, so nothing moves without documented consent.',
  },
]

const WORKFLOW = [
  {
    step: '1',
    title: 'Create your profile',
    body: 'Athletes publish a verified brand profile and media kit. Brands set up a workspace with a campaign budget.',
  },
  {
    step: '2',
    title: 'Discover and connect',
    body: 'Brands search the athlete directory by sport, school, audience, and interests. Athletes review inquiries in their inbox.',
  },
  {
    step: '3',
    title: 'Deal, disclose, deliver',
    body: 'Negotiate terms, manage contracts and deliverables, and keep every disclosure audit-ready from one workspace.',
  },
]

export default function FeaturesPage() {
  return (
    <div>
      <PageHero
        eyebrow="Platform features"
        title={
          <>
            One platform for the whole
            <br />
            <span className="brand-gradient-text">NIL operating cycle.</span>
          </>
        }
        description="Athletes build verified brands, brands run compliant campaigns, and every deal moves through disclosure checkpoints with a record behind it."
      >
        <Link
          href="/signup"
          className="inline-flex items-center justify-center rounded-full brand-gradient px-7 py-3.5 text-sm font-semibold text-white shadow-[0_10px_30px_rgba(0,127,255,0.35)] transition hover:opacity-90"
        >
          Start your trial
        </Link>
        <Link
          href="/athletes"
          className="inline-flex items-center justify-center rounded-full border border-border bg-white px-7 py-3.5 text-sm font-semibold text-ink transition hover:border-brand/40 hover:text-brand"
        >
          Browse athletes
        </Link>
      </PageHero>

      <section className="mx-auto max-w-7xl px-6 py-20">
        <span className="text-xs font-bold uppercase tracking-[0.22em] text-brand">
          What&apos;s inside
        </span>
        <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-ink">
          The tools both sides of NIL need
        </h2>
        <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {FEATURE_CARDS.map((card) => (
            <div
              key={card.title}
              className="card-hover-lift rounded-2xl border border-border bg-white p-7"
            >
              <h3 className="font-display text-lg font-bold text-ink">{card.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{card.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-y border-border/70 bg-white/60">
        <div className="mx-auto max-w-7xl px-6 py-20">
          <h2 className="text-center font-display text-3xl font-bold tracking-tight text-ink">
            Up and running in minutes
          </h2>
          <div className="mt-12 grid gap-8 md:grid-cols-3">
            {WORKFLOW.map((item) => (
              <div key={item.step} className="text-center">
                <span className="mx-auto grid h-12 w-12 place-items-center rounded-full brand-gradient font-display text-lg font-extrabold text-white">
                  {item.step}
                </span>
                <h3 className="mt-4 font-display text-lg font-bold text-ink">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <CtaBand />
    </div>
  )
}
