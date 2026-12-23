'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useFieldArray, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'

import { Card, PageHeader } from '@/components/dashboard/dashboard-ui'
import { createCampaign } from '@/lib/actions/campaigns'

const DELIVERABLE_TYPES = [
  'Instagram post',
  'Instagram story pack',
  'TikTok video',
  'YouTube short',
  'Photo shoot (1 day)',
  'Appearance / event',
] as const

const COMPLIANCE_OPTIONS = [
  { tag: 'FTC_DISCLOSURE', title: 'FTC disclosure required', note: 'Athletes must clearly disclose the partnership per FTC guidelines (#ad).' },
  { tag: 'NO_ALCOHOL_TOBACCO', title: 'No alcohol / tobacco', note: 'Block any alcohol, tobacco, or vaping promotion in deliverables.' },
  { tag: 'SCHOOL_IP', title: 'School IP restricted', note: 'Cannot use school logos, uniforms, or trademarks without a license.' },
  { tag: 'PARENT_APPROVAL', title: 'Parent approval (minors)', note: 'Guardian consent is required before contracting with athletes under 18.' },
] as const

const schema = z.object({
  title: z.string().min(3, 'Campaign name must be at least 3 characters'),
  objective: z.enum(['awareness', 'launch', 'content', 'local']),
  description: z.string().max(2000).optional().or(z.literal('')),
  budget: z.number().min(0, 'Budget cannot be negative'),
  startDate: z.string().min(1, 'Start date is required'),
  endDate: z.string().min(1, 'End date is required'),
  deliverables: z
    .array(
      z.object({
        type: z.string().min(1, 'Select a deliverable type'),
        quantity: z.number().int().min(1, 'Quantity must be at least 1'),
        dueDate: z.string().optional().or(z.literal('')),
        description: z.string().optional().or(z.literal('')),
      }),
    )
    .min(1, 'Add at least one deliverable'),
  complianceTags: z.array(z.string()),
})

type FormValues = z.infer<typeof schema>

const STEPS = ['Basics', 'Budget & timeline', 'Deliverables', 'Compliance', 'Review'] as const

const INPUT =
  'w-full rounded-xl border border-border bg-muted/30 px-4 py-2.5 text-sm text-ink outline-none transition focus:border-brand focus:bg-white'
const LABEL = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground'

export function CampaignWizard() {
  const router = useRouter()
  const [step, setStep] = useState(0)
  const [submitting, setSubmitting] = useState<'draft' | 'published' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const {
    register,
    control,
    handleSubmit,
    trigger,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: '',
      objective: 'awareness',
      description: '',
      budget: 0,
      startDate: '',
      endDate: '',
      deliverables: [{ type: 'Instagram post', quantity: 1, dueDate: '', description: '' }],
      complianceTags: ['FTC_DISCLOSURE', 'PARENT_APPROVAL'],
    },
  })

  const { fields, append, remove } = useFieldArray({ control, name: 'deliverables' })
  const values = watch()

  const STEP_FIELDS: (keyof FormValues)[][] = [
    ['title', 'objective', 'description'],
    ['budget', 'startDate', 'endDate'],
    ['deliverables'],
    ['complianceTags'],
    [],
  ]

  async function goNext() {
    const valid = await trigger(STEP_FIELDS[step])
    if (valid) setStep((s) => Math.min(s + 1, STEPS.length - 1))
  }

  function goBack() {
    setStep((s) => Math.max(s - 1, 0))
  }

  async function submit(status: 'draft' | 'published') {
    setError(null)
    setSubmitting(status)
    try {
      const data = values
      const result = await createCampaign({
        title: data.title,
        objective: data.objective,
        description: data.description || null,
        status,
        budgetCents: Math.round(Number(data.budget) * 100),
        startDate: data.startDate || null,
        endDate: data.endDate || null,
        complianceTags: data.complianceTags,
        deliverables: data.deliverables.map((d) => ({
          type: d.type,
          quantity: Number(d.quantity),
          dueDate: d.dueDate || null,
          description: d.description || null,
        })),
      })
      if ('error' in result) {
        setError(result.error)
        setSubmitting(null)
        return
      }
      router.push('/app/brands')
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      setSubmitting(null)
    }
  }
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Create a campaign"
        description="Define the brief once — outreach, deals, and deliverables stay attached."
      >
        <Link
          href="/app/brands"
          className="inline-flex items-center justify-center rounded-full border border-border bg-white px-5 py-2.5 text-sm font-semibold text-ink transition hover:border-brand/40 hover:text-brand"
        >
          Cancel
        </Link>
      </PageHeader>

      <ol className="mb-6 flex flex-wrap items-center gap-2">
        {STEPS.map((label, index) => (
          <li key={label} className="flex items-center gap-2">
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                index === step
                  ? 'bg-brand text-white'
                  : index < step
                    ? 'bg-brand-tint text-brand'
                    : 'bg-muted text-muted-foreground'
              }`}
            >
              {index + 1}
            </span>
            <span
              className={`text-sm font-medium ${
                index === step ? 'text-ink' : 'text-muted-foreground'
              }`}
            >
              {label}
            </span>
            {index < STEPS.length - 1 ? <span className="text-border">/</span> : null}
          </li>
        ))}
      </ol>

      <form onSubmit={(e) => e.preventDefault()} className="space-y-6">
        {step === 0 ? (
          <Card title="Campaign basics">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className={LABEL}>Campaign name</span>
                <input {...register('title')} placeholder="e.g. Fall Hydration Ambassador" className={INPUT} />
                {errors.title ? <p className="mt-1 text-xs text-red-600">{errors.title.message}</p> : null}
              </label>
              <label className="block">
                <span className={LABEL}>Objective</span>
                <select {...register('objective')} className={INPUT}>
                  <option value="awareness">Brand awareness</option>
                  <option value="launch">Product launch</option>
                  <option value="content">Content acquisition</option>
                  <option value="local">Local engagement</option>
                </select>
              </label>
              <label className="block sm:col-span-2">
                <span className={LABEL}>Description</span>
                <textarea
                  {...register('description')}
                  rows={4}
                  placeholder="What are you asking athletes to do and why?"
                  className={`${INPUT} resize-none`}
                />
              </label>
            </div>
          </Card>
        ) : null}

        {step === 1 ? (
          <Card title="Budget & timeline">
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="block">
                <span className={LABEL}>Total budget (USD)</span>
                <input type="number" step="0.01" {...register('budget', { valueAsNumber: true })} className={INPUT} />
                {errors.budget ? <p className="mt-1 text-xs text-red-600">{errors.budget.message}</p> : null}
              </label>
              <label className="block">
                <span className={LABEL}>Start date</span>
                <input type="date" {...register('startDate')} className={INPUT} />
                {errors.startDate ? <p className="mt-1 text-xs text-red-600">{errors.startDate.message}</p> : null}
              </label>
              <label className="block">
                <span className={LABEL}>End date</span>
                <input type="date" {...register('endDate')} className={INPUT} />
                {errors.endDate ? <p className="mt-1 text-xs text-red-600">{errors.endDate.message}</p> : null}
              </label>
            </div>
          </Card>
        ) : null}


        {step === 2 ? (
          <Card
            title="Deliverables"
            action={
              <button
                type="button"
                onClick={() => append({ type: 'Instagram post', quantity: 1, dueDate: '', description: '' })}
                className="rounded-full border border-border bg-white px-4 py-1.5 text-xs font-semibold text-ink transition hover:border-brand/40 hover:text-brand"
              >
                + Add deliverable
              </button>
            }
          >
            <div className="space-y-3">
              {fields.map((field, index) => (
                <div key={field.id} className="grid gap-3 rounded-xl border border-border bg-muted/30 p-4 sm:grid-cols-12">
                  <label className="block sm:col-span-4">
                    <span className={LABEL}>Type</span>
                    <select {...register(`deliverables.${index}.type`)} className={INPUT}>
                      {DELIVERABLE_TYPES.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block sm:col-span-2">
                    <span className={LABEL}>Qty</span>
                    <input type="number" min={1} {...register(`deliverables.${index}.quantity`, { valueAsNumber: true })} className={INPUT} />
                  </label>
                  <label className="block sm:col-span-3">
                    <span className={LABEL}>Due date</span>
                    <input type="date" {...register(`deliverables.${index}.dueDate`)} className={INPUT} />
                  </label>
                  <div className="flex items-end sm:col-span-3">
                    <button
                      type="button"
                      onClick={() => (fields.length > 1 ? remove(index) : undefined)}
                      className="w-full rounded-xl border border-border bg-white px-3 py-2.5 text-xs font-semibold text-muted-foreground transition hover:border-red-300 hover:text-red-600"
                    >
                      Remove
                    </button>
                  </div>
                  <label className="block sm:col-span-12">
                    <span className={LABEL}>Notes (optional)</span>
                    <input {...register(`deliverables.${index}.description`)} placeholder="Any specific instructions" className={INPUT} />
                  </label>
                </div>
              ))}
              {errors.deliverables ? <p className="text-xs text-red-600">{errors.deliverables.message}</p> : null}
            </div>
          </Card>
        ) : null}

        {step === 3 ? (
          <Card title="Compliance & disclosure">
            <div className="grid gap-2 sm:grid-cols-2">
              {COMPLIANCE_OPTIONS.map((option) => (
                <label
                  key={option.tag}
                  className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-muted/30 px-4 py-3 transition has-[:checked]:border-brand has-[:checked]:bg-brand-tint"
                >
                  <input
                    type="checkbox"
                    value={option.tag}
                    {...register('complianceTags')}
                    className="mt-0.5 h-4 w-4 accent-[#007fff]"
                  />
                  <span>
                    <span className="block text-sm font-medium text-ink">{option.title}</span>
                    <span className="block text-xs text-muted-foreground">{option.note}</span>
                  </span>
                </label>
              ))}
            </div>
          </Card>
        ) : null}


        {step === 4 ? (
          <Card title="Review">
            <dl className="grid gap-4 sm:grid-cols-2">
              <ReviewItem label="Campaign name" value={values.title || '—'} />
              <ReviewItem label="Objective" value={values.objective} />
              <ReviewItem label="Budget" value={`$${Number(values.budget || 0).toLocaleString()}`} />
              <ReviewItem label="Timeline" value={`${values.startDate || '—'} → ${values.endDate || '—'}`} />
              <ReviewItem label="Deliverables" value={`${values.deliverables.length} line item(s)`} />
              <ReviewItem
                label="Compliance tags"
                value={values.complianceTags.length ? values.complianceTags.join(', ') : 'None'}
              />
              <div className="sm:col-span-2">
                <ReviewItem label="Description" value={values.description || '—'} />
              </div>
            </dl>
          </Card>
        ) : null}

        {error ? (
          <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
        ) : null}

        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={goBack}
            disabled={step === 0}
            className="rounded-full border border-border bg-white px-5 py-2.5 text-sm font-semibold text-ink transition hover:border-brand/40 hover:text-brand disabled:opacity-40"
          >
            Back
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleSubmit(() => submit('draft'))}
              disabled={submitting !== null}
              className="rounded-full border border-border bg-white px-5 py-2.5 text-sm font-semibold text-ink transition hover:border-brand/40 hover:text-brand disabled:opacity-50"
            >
              {submitting === 'draft' ? 'Saving…' : 'Save draft'}
            </button>
            {step < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={goNext}
                className="inline-flex items-center justify-center rounded-full brand-gradient px-6 py-2.5 text-sm font-semibold text-white shadow-[0_8px_24px_rgba(0,127,255,0.32)] transition hover:opacity-90"
              >
                Next
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmit(() => submit('published'))}
                disabled={submitting !== null}
                className="inline-flex items-center justify-center rounded-full brand-gradient px-6 py-2.5 text-sm font-semibold text-white shadow-[0_8px_24px_rgba(0,127,255,0.32)] transition hover:opacity-90 disabled:opacity-50"
              >
                {submitting === 'published' ? 'Publishing…' : 'Publish campaign'}
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  )
}

function ReviewItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-sm text-ink">{value}</dd>
    </div>
  )
}

