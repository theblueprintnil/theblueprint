import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

const snakeNames = ['organizations','profiles','athletes','organization_members','campaigns','campaign_deliverables','deals','deal_messages','deal_contracts','deal_milestones','deal_approvals','compliance_rules','payouts','ledger_entries','deliverable_metrics','verification_documents','brand_interests','guardian_links','guardian_consents','approval_requests','approval_decisions']

const prismaNames = ['Campaign','CampaignDeliverable','DealMessage','DealContract','DealMilestone','DealApproval','ComplianceRule','Payout','LedgerEntry','DeliverableMetric','GuardianLink','GuardianConsent','ApprovalRequest','ApprovalDecision']

async function main() {
  const role = await prisma.$queryRaw<{ current_user: string; rolsuper: boolean; rolbypassrls: boolean }[]>`
    SELECT current_user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`
  console.log('ROLE ' + JSON.stringify(role[0]))

  const fns = await prisma.$queryRaw<{ proname: string }[]>`
    SELECT proname FROM pg_proc
    WHERE pronamespace = 'public'::regnamespace
      AND proname = ANY(${['is_member', 'member_role', 'app_user_role_in', 'set_updated_at']})
    ORDER BY proname`
  console.log('FUNCTIONS ' + fns.map((f) => f.proname).join(', '))

  const snake = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename = ANY(${snakeNames})
    ORDER BY tablename`
  console.log('SNAKE_TABLES ' + snake.map((t) => t.tablename).join(', '))

  const camel = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename = ANY(${prismaNames})
    ORDER BY tablename`
  console.log('PRISMA_TABLES ' + camel.map((t) => t.tablename).join(', '))

  const enums = await prisma.$queryRaw<{ typname: string; enumlabel: string }[]>`
    SELECT t.typname, e.enumlabel
    FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = ANY(${['membership_role', 'MembershipRole']})
    ORDER BY t.typname, e.enumsortorder`
  console.log('ENUMS ' + enums.map((e) => e.typname + ':' + e.enumlabel).join(', '))

  const policies = await prisma.$queryRaw<{ count: bigint }[]>`
    SELECT count(*) AS count FROM pg_policies`
  console.log('POLICY_COUNT ' + String(policies[0].count))

  const grants = await prisma.$queryRaw<{ table_name: string; privilege_type: string }[]>`
    SELECT table_name, privilege_type
    FROM information_schema.role_table_grants
    WHERE grantee = 'app_user' AND table_schema = 'public' AND table_name = ANY(${prismaNames})
    ORDER BY table_name, privilege_type`
  console.log('APP_USER_GRANTS ' + grants.map((g) => g.table_name + ':' + g.privilege_type).join(', '))

  const tables = await prisma.$queryRaw<{ count: bigint }[]>`
    SELECT count(*) AS count FROM pg_tables WHERE schemaname = 'public'`
  console.log('PUBLIC_TABLE_COUNT ' + String(tables[0].count))

  const migrations = await prisma.$queryRaw<{ reg: string | null }[]>`
    SELECT to_regclass('public._prisma_migrations')::text AS reg`
  console.log('PRISMA_MIGRATIONS_TABLE ' + String(migrations[0].reg))

  const rlsTables = ['AuditLog', ...prismaNames]
  const rls = await prisma.$queryRaw<{ relname: string; relrowsecurity: boolean; relforcerowsecurity: boolean }[]>`
    SELECT relname, relrowsecurity, relforcerowsecurity
    FROM pg_class
    WHERE relnamespace = 'public'::regnamespace AND relname = ANY(${rlsTables})
    ORDER BY relname`
  console.log(
    'RLS ' + rls.map((r) => r.relname + ':' + (r.relrowsecurity ? 'on' : 'off') + '/' + (r.relforcerowsecurity ? 'forced' : 'unforced')).join(', ')
  )

  const policyCounts = await prisma.$queryRaw<{ tablename: string; count: bigint }[]>`
    SELECT tablename, count(*) AS count
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = ANY(${rlsTables})
    GROUP BY tablename
    ORDER BY tablename`
  console.log('POLICIES ' + policyCounts.map((p) => p.tablename + ':' + String(p.count)).join(', '))
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
