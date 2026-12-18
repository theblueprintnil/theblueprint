import type { Metadata } from 'next'
import type { ReactNode } from 'react'

import { Logo } from '@/components/brand/Logo'
import { PageHero } from '@/components/brand/PageHero'
import { AssetCard } from '@/components/media-kit/AssetCard'
import { ColorPalette } from '@/components/media-kit/ColorPalette'
import { CoverageQuote } from '@/components/media-kit/CoverageQuote'
import { DistributionBars } from '@/components/media-kit/DistributionBars'
import { ArrowIcon, DownloadIcon } from '@/components/media-kit/icons'
import { KitButton } from '@/components/media-kit/KitButton'
import { KitMark } from '@/components/media-kit/KitMark'
import { LogoWall } from '@/components/media-kit/LogoWall'
import { PackageCard } from '@/components/media-kit/PackageCard'
import { SpecRows } from '@/components/media-kit/SpecRows'
import { StatGrid } from '@/components/media-kit/StatGrid'
import { TeamProfileCard } from '@/components/media-kit/TeamProfileCard'
import { TestimonialCard } from '@/components/media-kit/TestimonialCard'

export const metadata: Metadata = {
  title: 'Media Kit',
  description:
    'Platform data, brand assets, partnership options, and press contacts for covering The Blueprint — the NIL operating platform for athletes, agencies, and brands.',
}

const brand = {
  founded: '2025',
  hq: 'Columbus, Ohio',
  platform: 'Web app + public marketplace',
  model: 'Subscription + marketplace',
  pressEmail: 'press@theblueprint.co',
  partnerEmail: 'partnerships@theblueprint.co',
}

const heroStats = [
  { value: '2,400+', label: 'Verified athletes' },
  { value: '180+', label: 'Brand partners' },
  { value: '90+', label: 'Agencies & collectives' },
  { value: '41', label: 'States with active deals' },
]

const fastFacts = [
  { term: 'Founded', value: brand.founded },
  { term: 'Headquarters', value: brand.hq },
  { term: 'Platform', value: brand.platform },
  { term: 'Model', value: brand.model },
]

const audienceStats = [
  {
    value: '2,400+',
    label: 'Verified athletes',
    note: 'Identity and roster verified before listing',
  },
  {
    value: '180+',
    label: 'Brand partners',
    note: 'From local businesses to national campaigns',
  },
  {
    value: '90+',
    label: 'Agencies & collectives',
    note: 'Managing rosters inside the platform',
  },
  {
    value: '41',
    label: 'States with active deals',
    note: 'Compliance rules tracked per state and school',
  },
]

const userTypes = [
  { label: 'Athletes', pct: 58 },
  { label: 'Agencies & collectives', pct: 22 },
  { label: 'Brands & sponsors', pct: 14 },
  { label: 'Guardians & support', pct: 6 },
]

const sports = [
  { label: 'Football', pct: 26 },
  { label: 'Basketball', pct: 21 },
  { label: 'Soccer', pct: 14 },
  { label: 'All other sports', pct: 39 },
]

const palette = [
  { name: 'Brand', hex: '#007fff', light: true },
  { name: 'Brand Deep', hex: '#0057c0', light: true },
  { name: 'Brand Dark', hex: '#06233e', light: true },
  { name: 'Ink', hex: '#0b1220', light: true },
  { name: 'Brand Tint', hex: '#e8f4ff' },
  { name: 'Cyan', hex: '#00ffff' },
]

const packages = [
  {
    name: 'Newsletter sponsor',
    price: '$1,200',
    period: 'per issue',
    description: 'A single placement in the weekly athlete newsletter.',
    features: [
      '60-word listing with one link',
      'Runs in one weekly edition',
      'Listed in the permanent archive',
    ],
    cta: 'Book a slot',
    href: `mailto:${brand.partnerEmail}?subject=${encodeURIComponent('Newsletter sponsor — partnership inquiry')}`,
    featured: false,
  },
  {
    name: 'Marketplace spotlight',
    price: '$4,800',
    period: 'per placement',
    description: 'Top-of-marketplace placement with a dedicated feature.',
    features: [
      'Logo and feature above the fold',
      'One dedicated social post',
      'Audience report within seven days',
      'Two weeks in the spotlight rotation',
      'First right of refusal on your date',
    ],
    cta: 'Reserve a date',
    href: `mailto:${brand.partnerEmail}?subject=${encodeURIComponent('Marketplace spotlight — partnership inquiry')}`,
    featured: true,
  },
  {
    name: 'Annual partner',
    price: '$16,000',
    period: 'per year',
    description: 'A sustained presence across marketplace, newsletter, and events.',
    features: [
      'Twelve sponsored placements',
      'Co-branded campaign slot',
      'Quarterly audience deep-dive',
      'Category exclusivity',
      'Dedicated account lead',
    ],
    cta: 'Request rates',
    href: `mailto:${brand.partnerEmail}?subject=${encodeURIComponent('Annual partner — partnership inquiry')}`,
    featured: false,
  },
]

const specs = [
  { placement: 'Marketplace spotlight', size: '1200 × 628 px', format: 'PNG or JPG, under 1 MB' },
  { placement: 'Newsletter sponsor', size: '320 × 80 px', format: 'PNG, SVG, or plain text' },
  { placement: 'Social amplification', size: '1080 × 1350 px', format: 'PNG or MP4' },
]

const coverageOutlets = [
  'SportTech Journal',
  'Recruiting Insider',
  'The Foundry',
  'Athletic Business Review',
  'Northwind',
]

const coverage = [
  {
    quote: 'The compliance layer NIL has been missing — every deal is review-ready by default.',
    outlet: 'SportTech Journal',
    href: '#',
  },
  {
    quote: 'Athletes finally get a professional storefront for their brand, not a link tree.',
    outlet: 'Recruiting Insider',
    href: '#',
  },
  {
    quote: 'Quietly one of the most useful marketplaces in college sports.',
    outlet: 'Athletic Business Review',
    href: '#',
  },
]

const testimonials = [
  {
    quote:
      'We listed our son’s profile and had two local sponsorships within a month. The guardian consent flow made it painless.',
    name: 'Dana Whitmore',
    role: 'Guardian, DI football',
  },
  {
    quote:
      'The Blueprint’s athletes don’t browse — we posted a campaign brief and had verified applications within an hour.',
    name: 'Marcus Bell',
    role: 'Founder, Slate & Pine',
  },
  {
    quote:
      'Working with the team felt like a partnership, not a transaction. They rewrote our brief and it performed twice as well.',
    name: 'Priya Raman',
    role: 'VP Marketing, Hatchline',
  },
]

const team = [
  {
    initials: 'EM',
    name: 'Elena Marsh',
    role: 'Founder & CEO',
    bio: 'Former design editor. Started The Blueprint from a Columbus studio in 2025.',
  },
  {
    initials: 'JO',
    name: 'Joel Okonkwo',
    role: 'Partnerships Lead',
    bio: 'Works with partners on fit, timing, and creative. Replies within a day.',
  },
  {
    initials: 'SF',
    name: 'Sam Ferreira',
    role: 'Design Director',
    bio: 'Runs the visual system and every custom partner layout.',
  },
]

const socials = ['X / Twitter', 'LinkedIn', 'Instagram']

const boilerplate =
  'The Blueprint is the two-sided NIL operating platform: an athlete brand studio, a public marketplace, and a brand campaign workspace for compliant deals. Founded in 2025, it connects verified athletes, agencies, and brands across 41 states with compliance built into every engagement.'

function Section({
  eyebrow,
  title,
  intro,
  children,
}: {
  eyebrow: string
  title: string
  intro?: string
  children: ReactNode
}) {
  return (
    <section className="mx-auto max-w-7xl px-6 py-16 lg:py-20">
      <div className="max-w-2xl">
        <span className="text-xs font-bold uppercase tracking-[0.22em] text-brand">{eyebrow}</span>
        <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-ink">{title}</h2>
        {intro ? <p className="mt-4 leading-relaxed text-muted-foreground">{intro}</p> : null}
      </div>
      <div className="mt-10">{children}</div>
    </section>
  )
}

export default function MediaKitPage() {
  return (
    <div>
      <PageHero
        eyebrow="Media kit · 2026"
        title="Everything you need to cover The Blueprint."
        description="The Blueprint is the two-sided NIL operating platform. This kit contains our platform data, brand assets, partnership options, and press contacts — all in one place."
      >
        <KitButton href="/press/the-blueprint-media-kit.pdf">
          <DownloadIcon />
          Download press kit (PDF)
        </KitButton>
        <KitButton href="#contact" variant="secondary">
          Contact press team
          <ArrowIcon />
        </KitButton>
      </PageHero>

      <section className="border-b border-border/70 bg-white/60">
        <div className="mx-auto max-w-7xl px-6 py-10">
          <StatGrid stats={heroStats} />
        </div>
      </section>

      <Section eyebrow="01 · About" title="An operating system for name, image, and likeness.">
        <div className="grid gap-10 lg:grid-cols-5">
          <div className="space-y-5 leading-relaxed text-muted-foreground lg:col-span-3">
            <p>
              The Blueprint gives athletes a professional brand studio, agencies an operating
              workspace, and brands a compliant path to NIL campaigns — one platform instead of
              spreadsheets, group chats, and PDFs.
            </p>
            <p>
              Every athlete is identity-verified before listing. Every deal carries disclosure
              tracking, state and school rule context, and a full audit trail. Sponsorship never
              buys coverage or placement in platform content.
            </p>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-5 border-t border-border pt-6 sm:grid-cols-4">
              {fastFacts.map((fact) => (
                <div key={fact.term}>
                  <dt className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    {fact.term}
                  </dt>
                  <dd className="mt-1.5 text-sm font-medium text-ink">{fact.value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="rounded-2xl border border-border bg-white p-7 lg:col-span-2">
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-brand">
              Official boilerplate
            </p>
            <p className="mt-4 font-display text-lg font-bold leading-relaxed text-ink">
              “{boilerplate}”
            </p>
            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
              Approved for reproduction in full. For edits, contact{' '}
              <a
                href={`mailto:${brand.pressEmail}`}
                className="text-brand underline decoration-brand/30 underline-offset-2 hover:decoration-brand"
              >
                {brand.pressEmail}
              </a>
              .
            </p>
          </div>
        </div>
      </Section>

      <Section
        eyebrow="02 · Audience"
        title="A concentrated network of athletes, agencies, and brands."
        intro="Figures are sample data pending verified platform analytics."
      >
        <StatGrid stats={audienceStats} />
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <DistributionBars title="By user type" caption="Share of accounts" items={userTypes} />
          <DistributionBars title="By sport" caption="Share of athletes" items={sports} />
        </div>
      </Section>

      <Section
        eyebrow="03 · Brand assets"
        title="Logos, color, and type — ready to use."
        intro="Use these files without alteration. Keep clear space equal to the height of the mark on all sides."
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <AssetCard
            label="Primary wordmark"
            context="On light backgrounds"
            href="/brand/primary-wordmark.svg"
          >
            <Logo size="sm" />
          </AssetCard>
          <AssetCard
            label="Reversed wordmark"
            context="On dark or imagery"
            href="/brand/reversed-wordmark.svg"
            dark
          >
            <Logo size="sm" tone="light" />
          </AssetCard>
          <AssetCard
            label="App mark"
            context="Avatars and small spaces"
            href="/brand/app-mark.svg"
          >
            <KitMark className="h-12 w-12" />
          </AssetCard>
        </div>

        <div className="mt-10">
          <h3 className="text-xs font-bold uppercase tracking-[0.22em] text-brand">Color</h3>
          <div className="mt-4">
            <ColorPalette colors={palette} />
          </div>
        </div>

        <div className="mt-10">
          <h3 className="text-xs font-bold uppercase tracking-[0.22em] text-brand">Typography</h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-border bg-white p-6">
              <p className="font-display text-4xl font-extrabold tracking-tight text-ink">Aa</p>
              <p className="mt-4 text-sm font-medium text-ink">Manrope</p>
              <p className="mt-0.5 text-xs text-muted-foreground">Headlines and interface</p>
            </div>
            <div className="rounded-2xl border border-border bg-white p-6">
              <p className="font-body text-4xl font-bold tracking-tight text-ink">Aa</p>
              <p className="mt-4 text-sm font-medium text-ink">Inter</p>
              <p className="mt-0.5 text-xs text-muted-foreground">Body copy</p>
            </div>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-4 rounded-2xl border border-border bg-white p-6 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-medium text-ink">Need the full identity suite?</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Every logo lockup, color token, and type specimen in one archive.
            </p>
          </div>
          <KitButton href="/brand/the-blueprint-brand-kit.zip" variant="secondary">
            <DownloadIcon />
            Download brand kit
          </KitButton>
        </div>
      </Section>

      <Section
        eyebrow="04 · Partnerships"
        title="Reach the NIL market at the moment it’s deciding."
        intro="All placements are limited to one partner per slot and disclosed in context. Rates below are placeholders for illustration."
      >
        <div className="grid gap-4 lg:grid-cols-3">
          {packages.map((pkg) => (
            <PackageCard key={pkg.name} {...pkg} />
          ))}
        </div>
        <div className="mt-10">
          <h3 className="text-xs font-bold uppercase tracking-[0.22em] text-brand">
            Specs &amp; formats
          </h3>
          <div className="mt-4">
            <SpecRows specs={specs} />
          </div>
        </div>
      </Section>

      <Section eyebrow="05 · Coverage" title="What the press says.">
        <LogoWall names={coverageOutlets} />
        <div className="mt-6 grid gap-4 lg:grid-cols-3">
          {coverage.map((item) => (
            <CoverageQuote key={item.outlet} {...item} />
          ))}
        </div>
      </Section>

      <Section eyebrow="06 · Testimonials" title="From the partners we work with.">
        <div className="grid gap-4 lg:grid-cols-3">
          {testimonials.map((item) => (
            <TestimonialCard key={item.name} {...item} />
          ))}
        </div>
      </Section>

      <Section eyebrow="07 · Team" title="Who you’ll work with.">
        <div className="grid gap-4 sm:grid-cols-3">
          {team.map((person) => (
            <TeamProfileCard key={person.name} {...person} />
          ))}
        </div>
      </Section>

      <section id="contact" className="mx-auto max-w-7xl scroll-mt-24 px-6 pb-20">
        <div className="relative overflow-hidden rounded-[2rem] bg-ink px-8 py-14 text-white sm:px-12 sm:py-16">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[0.12]"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(255,255,255,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.35) 1px, transparent 1px)',
              backgroundSize: '56px 56px',
              maskImage: 'radial-gradient(ellipse 70% 100% at 80% 0%, black, transparent 70%)',
              WebkitMaskImage:
                'radial-gradient(ellipse 70% 100% at 80% 0%, black, transparent 70%)',
            }}
          />
          <div className="relative">
            <span className="text-xs font-bold uppercase tracking-[0.22em] text-cyan">
              08 · Contact
            </span>
            <h2 className="mt-5 max-w-xl font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
              Let’s work together.
            </h2>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-white/60">
              For interviews, data requests, or partnership conversations, reach the team directly.
              We reply within one business day.
            </p>
            <div className="mt-10 grid gap-8 border-t border-white/10 pt-8 sm:grid-cols-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/40">
                  Press &amp; media
                </p>
                <a
                  href={`mailto:${brand.pressEmail}`}
                  className="mt-2 block text-sm text-white underline decoration-white/20 underline-offset-4 transition hover:decoration-white"
                >
                  {brand.pressEmail}
                </a>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/40">
                  Partnerships
                </p>
                <a
                  href={`mailto:${brand.partnerEmail}`}
                  className="mt-2 block text-sm text-white underline decoration-white/20 underline-offset-4 transition hover:decoration-white"
                >
                  {brand.partnerEmail}
                </a>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/40">
                  Social
                </p>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                  {socials.map((social) => (
                    <a
                      key={social}
                      href="#"
                      className="text-sm text-white/60 transition hover:text-white"
                    >
                      {social}
                    </a>
                  ))}
                </div>
              </div>
            </div>
            <div className="mt-10 flex flex-wrap items-center justify-between gap-6">
              <p className="text-xs text-white/40">
                Sample figures and copy throughout — replace with verified data before publishing.
              </p>
              <KitButton href="/press/the-blueprint-media-kit.pdf" variant="onDark">
                <DownloadIcon />
                Download press kit
              </KitButton>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}






