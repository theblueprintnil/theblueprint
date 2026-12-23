'use client'

import { createClient } from '@supabase/supabase-js'

export interface DealMessageEvent {
  id: string
  deal_id: string
  author_id: string
  body: string
  created_at: string
}

export function subscribeToDealMessages(
  dealId: string,
  onMessage: (message: DealMessageEvent) => void,
): () => void {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) return () => undefined

  const client = createClient(url, key, { auth: { persistSession: false } })
  const channel = client
    .channel(`deal-messages-${dealId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'deal_messages',
        filter: `deal_id=eq.${dealId}`,
      },
      (payload) => {
        const row = payload.new as DealMessageEvent
        if (row && row.id) onMessage(row)
      },
    )
    .subscribe()

  return () => {
    void client.removeChannel(channel)
  }
}
