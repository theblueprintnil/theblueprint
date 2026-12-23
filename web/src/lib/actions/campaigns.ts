'use server'

import { withOrgContext, prismaAuth } from '@/lib/db'
import { requireRole } from '@/lib/authz'

export type CampaignFormData = {
  title: string
  objective: 'awareness' | 'launch' | 'content' | 'local'
  description: string | null
  status: 'draft' | 'published'
  budgetCents: number
  startDate: string | null
  endDate: string | null
  complianceTags: string[]
  deliverables: Array<{
    type: string
    quantity: number
    dueDate: string | null
    description: string | null
  }>
}

type ActionResult =
  | { success: true; campaignId: string }
  | { error: string }

type CampaignTx = {
  campaign: {
    create: (args: { data: Record<string, unknown> }) => Promise<{ id: string }>
  }
  campaignDeliverable: {
    createMany: (args: { data: Record<string, unknown>[] }) => Promise<unknown>
  }
}

export async function createCampaign(data: CampaignFormData): Promise<ActionResult> {
  let orgId: string | null = null
  let userId: string
  try {
    const auth = await requireRole(null, ['owner', 'campaign_manager'])
    orgId = auth.organizationId
    userId = auth.userId
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Unauthorized' }
  }

  if (!orgId) {
    return { error: 'No active organization' }
  }

  const campaignId = await withOrgContext(userId!, orgId, async (tx) => {
    const db = tx as unknown as CampaignTx
    const campaign = await db.campaign.create({
      data: {
        title: data.title,
        objective: data.objective,
        description: data.description,
        status: data.status,
        budgetCents: data.budgetCents,
        startDate: data.startDate ? new Date(data.startDate) : null,
        endDate: data.endDate ? new Date(data.endDate) : null,
        complianceTags: data.complianceTags,
        createdBy: userId!,
        organizationId: orgId!,
      },
    })

    if (data.deliverables.length > 0) {
      await db.campaignDeliverable.createMany({
        data: data.deliverables.map((d) => ({
          campaignId: campaign.id,
          type: d.type,
          quantity: d.quantity,
          dueDate: d.dueDate ? new Date(d.dueDate) : null,
          description: d.description,
        })),
      })
    }

    await prismaAuth.auditLog
      .create({
        data: {
          organizationId: orgId!,
          actorId: userId!,
          action: data.status === 'published' ? 'campaign.published' : 'campaign.draft.created',
          entityType: 'campaign',
          entityId: campaign.id,
        },
      })
      .catch(() => undefined)

    return campaign.id
  })

  return { success: true, campaignId }
}