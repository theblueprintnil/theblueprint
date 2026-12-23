import { prismaAuth } from '@/lib/db'

export type AgeTier = '8-12' | '13-17' | '18-24'

export function computeAgeTier(dateOfBirth: Date | null, at: Date = new Date()): AgeTier {
  if (!dateOfBirth) return '8-12'
  const dobTime = dateOfBirth.getTime()
  if (Number.isNaN(dobTime) || dobTime > at.getTime()) return '8-12'
  let age = at.getUTCFullYear() - dateOfBirth.getUTCFullYear()
  const monthDiff = at.getUTCMonth() - dateOfBirth.getUTCMonth()
  if (monthDiff < 0 || (monthDiff === 0 && at.getUTCDate() < dateOfBirth.getUTCDate())) {
    age -= 1
  }
  if (age < 13) return '8-12'
  if (age < 18) return '13-17'
  return '18-24'
}

export async function resolveAthleteTier(athleteId: string, at: Date = new Date()): Promise<{ tier: AgeTier; dateOfBirth: Date | null }> {
  const athlete = await prismaAuth.athlete.findUnique({
    where: { id: athleteId },
    select: { dateOfBirth: true },
  })
  if (!athlete) throw new Error('Athlete not found')
  return { tier: computeAgeTier(athlete.dateOfBirth, at), dateOfBirth: athlete.dateOfBirth }
}

export function requiresGuardianApproval(tier: AgeTier): boolean {
  return tier === '8-12' || tier === '13-17'
}

export function requiresDualSign(tier: AgeTier): boolean {
  return tier === '13-17'
}

export function blocksPublishExport(tier: AgeTier): boolean {
  return tier === '8-12'
}