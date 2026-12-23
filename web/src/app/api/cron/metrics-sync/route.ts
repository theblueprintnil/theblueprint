import { NextResponse } from 'next/server'

import { runCronMetricsSync } from '@/lib/performance/cron-job'
import { verifyCronAuthorization } from '@/lib/performance/cron-auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!verifyCronAuthorization(request.headers.get('authorization'), secret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: secret ? 401 : 503 })
  }
  const result = await runCronMetricsSync()
  return NextResponse.json(result)
}
