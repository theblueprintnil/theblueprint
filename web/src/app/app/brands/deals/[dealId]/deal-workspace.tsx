'use client'

import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useRouter } from 'next/navigation'

import { Card } from '@/components/dashboard/dashboard-ui'
import { DeliverableUrlForm } from '@/components/performance/DeliverableUrlForm'
import type { BrandRole } from '@/lib/authz'
import { stageLabel } from '@/lib/deal-pipeline'
import { allowedNextStages } from '@/lib/deal-state'
import type { DealStage } from '@/lib/types'
import {
  advanceDealStage,
  decideApproval,
  requestApproval,
  saveContract,
  sendDealMessage,
} from '@/lib/actions/deals'
import { subscribeToDealMessages } from '@/lib/supabase/realtime'

export type DealWorkspaceDeal = {
  id: string
  title: string
  brandName: string
  athleteName: string
  amount: number
  stage: string
  status: string
  startDate: string
  endDate: string
}

export type DealWorkspaceMessage = {
  id: string
  authorId: string
  body: string
  createdAt: string
}

export type DealWorkspaceSubmission = {
  id: string
  platform: string
  postUrl: string
  syncStatus: string
  views: number
}

export type DealWorkspaceMilestone = {
  id: string
  label: string
  dueDate: string | null
  status: string
  requiresApproval: boolean
  submission: DealWorkspaceSubmission | null
}

export type DealWorkspaceContract = {
  id: string
  title: string
  version: number
  status: string
  createdAt: string
}

export type DealWorkspaceApproval = {
  id: string
  targetType: string
  targetId: string | null
  status: string
  note: string | null
  createdAt: string
}

export type DealWorkspaceRule = {
  id: string
  code: string
  label: string
  requiresDisclosure: boolean
}

export type DealWorkspaceAudit = {
  id: string
  action: string
  details: string | null
  createdAt: string
}

type DealWorkspaceProps = {
  deal: DealWorkspaceDeal
  messages: DealWorkspaceMessage[]
  milestones: DealWorkspaceMilestone[]
  contracts: DealWorkspaceContract[]
  approvals: DealWorkspaceApproval[]
  rules: DealWorkspaceRule[]
  audit: DealWorkspaceAudit[]
  role: BrandRole
  canSubmitDeliverables: boolean
}

const INPUT_CLASS =
  'w-full rounded-xl border border-border bg-muted/30 px-4 py-2.5 text-sm text-ink outline-none transition focus:border-brand focus:bg-white'

export function DealWorkspace({
  deal,
  messages: initialMessages,
  milestones,
  contracts,
  approvals,
  rules,
  audit,
  role,
  canSubmitDeliverables,
}: DealWorkspaceProps) {
  const router = useRouter()
  const [messages, setMessages] = useState(initialMessages)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  useEffect(() => {
    return subscribeToDealMessages(deal.id, (incoming) => {
      setMessages((current) => {
        if (current.some((message) => message.id === incoming.id)) return current
        return [
          ...current,
          {
            id: incoming.id,
            authorId: incoming.author_id,
            body: incoming.body,
            createdAt: incoming.created_at,
          },
        ]
      })
    })
  }, [deal.id])

  const nextStages = allowedNextStages(deal.stage)
  const canApprove = role === 'owner' || role === 'legal_compliance'
  const canWrite = role !== 'viewer'

  async function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft.trim()) return
    setPending(true)
    setError(null)
    const result = await sendDealMessage(deal.id, draft)
    setPending(false)
    if ('error' in result) {
      setError(result.error)
      return
    }
    setDraft('')
    router.refresh()
  }

  async function handleAdvance(toStage: string) {
    setError(null)
    const result = await advanceDealStage(deal.id, toStage)
    if ('error' in result) {
      setError(result.error)
      return
    }
    router.refresh()
  }

  async function handleRequestApproval(
    targetType: 'milestone' | 'contract' | 'disclosure',
    targetId?: string | null,
  ) {
    setError(null)
    const result = await requestApproval({
      dealId: deal.id,
      targetType,
      targetId: targetId ?? null,
    })
    if ('error' in result) {
      setError(result.error)
      return
    }
    router.refresh()
  }

  async function handleDecide(approvalId: string, decision: 'approved' | 'rejected') {
    setError(null)
    const result = await decideApproval(approvalId, decision)
    if ('error' in result) {
      setError(result.error)
      return
    }
    router.refresh()
  }

  async function handleSaveContract(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const title = String(form.get('title') ?? '')
    if (!title.trim()) return
    setError(null)
    const result = await saveContract({ dealId: deal.id, title })
    if ('error' in result) {
      setError(result.error)
      return
    }
    router.refresh()
  }

  return (
    <div className="space-y-6">
      {error && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Messages">
            <div className="space-y-4">
              {messages.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No messages yet. Start the conversation.
                </p>
              ) : (
                messages.map((message) => (
                  <div
                    key={message.id}
                    className="rounded-2xl rounded-tl-sm border border-border bg-white p-4"
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-sm font-semibold text-ink">Team member</span>
                      <span className="text-xs text-muted-foreground">
                        {formatTime(message.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                      {message.body}
                    </p>
                  </div>
                ))
              )}
            </div>
            {canWrite && (
              <form onSubmit={handleSend} className="mt-6 flex gap-3">
                <input
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder="Reply in this deal room…"
                  aria-label="Reply message"
                  className={INPUT_CLASS}
                />
                <button
                  type="submit"
                  disabled={pending}
                  className="shrink-0 rounded-full brand-gradient px-5 py-2.5 text-sm font-semibold text-white shadow-[0_8px_24px_rgba(0,127,255,0.32)] transition hover:opacity-90 disabled:opacity-60"
                >
                  {pending ? 'Sending…' : 'Send'}
                </button>
              </form>
            )}
          </Card>
          <Card title="Milestones & deliverables">
            {milestones.length === 0 ? (
              <p className="text-sm text-muted-foreground">No milestones on this deal yet.</p>
            ) : (
              <ul className="space-y-3">
                {milestones.map((milestone) => (
                  <li key={milestone.id} className="flex flex-wrap items-center gap-3">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-brand" />
                    <span className="text-sm font-semibold text-ink">{milestone.label}</span>
                    {milestone.dueDate && (
                      <span className="text-xs text-muted-foreground">
                        Due {formatDate(milestone.dueDate)}
                      </span>
                    )}
                    <span className="ml-auto rounded-full bg-muted px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
                      {milestone.status.replace(/_/g, ' ')}
                    </span>
                    {milestone.submission ? (
                      <div className="flex w-full flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <a
                          href={milestone.submission.postUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-brand hover:underline"
                        >
                          {milestone.submission.platform.toLowerCase()} post
                        </a>
                        <span className="rounded-full bg-brand-tint px-2 py-0.5 text-[10px] font-semibold text-brand">
                          {milestone.submission.syncStatus.toLowerCase()}
                        </span>
                        {milestone.submission.syncStatus === 'SYNCED' && (
                          <span>{milestone.submission.views.toLocaleString('en-US')} views</span>
                        )}
                      </div>
                    ) : canSubmitDeliverables && milestone.status === 'approved' ? (
                      <div className="w-full">
                        <DeliverableUrlForm milestoneId={milestone.id} />
                      </div>
                    ) : null}
                    {canWrite &&
                      milestone.requiresApproval &&
                      milestone.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => void handleRequestApproval('milestone', milestone.id)}
                          className="rounded-full border border-border bg-white px-3 py-1 text-xs font-semibold text-ink transition hover:border-brand/40 hover:text-brand"
                        >
                          Request approval
                        </button>
                      )}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Contracts">
            {contracts.length === 0 ? (
              <p className="text-sm text-muted-foreground">No contract versions yet.</p>
            ) : (
              <ul className="space-y-3">
                {contracts.map((contract) => (
                  <li key={contract.id} className="rounded-xl border border-border bg-muted/20 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-semibold text-ink">
                        {contract.title} — v{contract.version}
                      </span>
                      <span className="rounded-full bg-brand-tint px-2.5 py-1 text-[11px] font-semibold text-brand">
                        {contract.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-3">
                      <span className="text-xs text-muted-foreground">
                        {formatDate(contract.createdAt)}
                      </span>
                      {canWrite && contract.status === 'draft' && (
                        <button
                          type="button"
                          onClick={() => void handleRequestApproval('contract', contract.id)}
                          className="rounded-full border border-border bg-white px-3 py-1 text-xs font-semibold text-ink transition hover:border-brand/40 hover:text-brand"
                        >
                          Request review
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {canWrite && (
              <form onSubmit={handleSaveContract} className="mt-4 flex gap-3">
                <input
                  name="title"
                  placeholder="New contract title"
                  aria-label="Contract title"
                  className={INPUT_CLASS}
                />
                <button
                  type="submit"
                  className="shrink-0 rounded-full border border-border bg-white px-5 py-2.5 text-sm font-semibold text-ink transition hover:border-brand/40 hover:text-brand"
                >
                  Save draft
                </button>
              </form>
            )}
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="Deal summary">
            <dl className="space-y-3 text-sm">
              {[
                ['Athlete', deal.athleteName],
                ['Brand', deal.brandName],
                ['Value', `$${Number(deal.amount).toLocaleString('en-US')}`],
                ['Start', deal.startDate || '—'],
                ['End', deal.endDate || '—'],
                ['Stage', stageLabel(deal.stage as DealStage)],
              ].map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-4">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="font-semibold text-ink">{value}</dd>
                </div>
              ))}
            </dl>
            {canWrite && nextStages.length > 0 && (
              <div className="mt-4 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Advance stage
                </p>
                {nextStages.map((nextStage) => (
                  <button
                    key={nextStage}
                    type="button"
                    onClick={() => void handleAdvance(nextStage)}
                    className="w-full rounded-full border border-border bg-white px-4 py-2 text-sm font-semibold text-ink transition hover:border-brand/40 hover:text-brand"
                  >
                    Move to {stageLabel(nextStage)}
                  </button>
                ))}
              </div>
            )}
          </Card>

          <Card title="Approvals">
            {approvals.length === 0 ? (
              <p className="text-sm text-muted-foreground">No approval requests yet.</p>
            ) : (
              <ul className="space-y-3">
                {approvals.map((approval) => (
                  <li key={approval.id} className="rounded-xl border border-border bg-muted/20 p-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-semibold text-ink capitalize">
                        {approval.targetType}
                      </span>
                      <span className="rounded-full bg-brand-tint px-2.5 py-1 text-[11px] font-semibold text-brand">
                        {approval.status}
                      </span>
                    </div>
                    {approval.note && (
                      <p className="mt-1 text-xs text-muted-foreground">{approval.note}</p>
                    )}
                    {canApprove && approval.status === 'pending' && (
                      <div className="mt-2 flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleDecide(approval.id, 'approved')}
                          className="rounded-full brand-gradient px-3 py-1 text-xs font-semibold text-white transition hover:opacity-90"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDecide(approval.id, 'rejected')}
                          className="rounded-full border border-border bg-white px-3 py-1 text-xs font-semibold text-ink transition hover:border-brand/40 hover:text-brand"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Compliance checklist">
            {rules.length === 0 ? (
              <p className="text-sm text-muted-foreground">No compliance rules configured.</p>
            ) : (
              <ul className="space-y-2.5 text-sm text-muted-foreground">
                {rules.map((rule) => (
                  <li key={rule.id} className="flex items-center gap-2">
                    <span
                      className={
                        rule.requiresDisclosure
                          ? 'grid h-4 w-4 shrink-0 place-items-center rounded-full bg-amber-100 text-[10px] font-bold text-amber-700'
                          : 'grid h-4 w-4 shrink-0 place-items-center rounded-full bg-emerald-100 text-[10px] font-bold text-emerald-700'
                      }
                    >
                      {rule.requiresDisclosure ? '!' : '✓'}
                    </span>
                    <span className="text-ink">{rule.label}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Audit timeline">
            {audit.length === 0 ? (
              <p className="text-sm text-muted-foreground">No audit events yet.</p>
            ) : (
              <ul className="space-y-3">
                {audit.map((entry) => (
                  <li key={entry.id} className="border-l-2 border-brand/30 pl-3">
                    <p className="text-sm font-semibold text-ink">{entry.action}</p>
                    {entry.details && (
                      <p className="text-xs text-muted-foreground">{entry.details}</p>
                    )}
                    <p className="text-[11px] text-muted-foreground">
                      {formatTime(entry.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}

function formatDate(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function formatTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}
