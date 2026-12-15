export const POLICY_SNAPSHOT_ID = 'ncaa-nil-v1-2026'

export const STUDIO_PLATFORMS = ['instagram', 'tiktok', 'x'] as const

export type StudioPlatform = (typeof STUDIO_PLATFORMS)[number]

export interface AthleteProfileInput {
  name: string
  sport: string
  school: string
  dateOfBirth?: string | null
  bio?: string | null
}

export function validateAthleteProfileInput(input: AthleteProfileInput): string | null {
  const name = (input.name ?? '').trim()
  if (name.length < 2) return 'Athlete name must be at least 2 characters.'
  if (name.length > 80) return 'Athlete name must be 80 characters or fewer.'
  const sport = (input.sport ?? '').trim()
  if (sport.length < 2) return 'Sport must be at least 2 characters.'
  if (sport.length > 60) return 'Sport must be 60 characters or fewer.'
  const school = (input.school ?? '').trim()
  if (school.length < 2) return 'School must be at least 2 characters.'
  if (school.length > 80) return 'School must be 80 characters or fewer.'
  if ((input.bio ?? '').trim().length > 500) return 'Bio must be 500 characters or fewer.'
  const dateOfBirth = (input.dateOfBirth ?? '').trim()
  if (dateOfBirth) {
    const parsed = new Date(dateOfBirth)
    if (Number.isNaN(parsed.getTime())) return 'Date of birth must be a valid date.'
    if (parsed.getTime() > Date.now()) return 'Date of birth cannot be in the future.'
  }
  return null
}

export interface CampaignBriefInput {
  brand: string
  campaignTitle: string
  contentGoal: string
  platforms: string[]
  exclusivityTerms?: string[]
  inspiration?: string[]
  captionCount?: number
}

export function validateCampaignBriefInput(input: CampaignBriefInput): string | null {
  const brand = (input.brand ?? '').trim()
  if (brand.length < 2) return 'Brand must be at least 2 characters.'
  if (brand.length > 80) return 'Brand must be 80 characters or fewer.'
  const campaignTitle = (input.campaignTitle ?? '').trim()
  if (campaignTitle.length < 2) return 'Campaign title must be at least 2 characters.'
  if (campaignTitle.length > 120) return 'Campaign title must be 120 characters or fewer.'
  const contentGoal = (input.contentGoal ?? '').trim()
  if (contentGoal.length < 4) return 'Content goal must be at least 4 characters.'
  if (contentGoal.length > 2000) return 'Content goal must be 2000 characters or fewer.'
  const platforms = input.platforms ?? []
  if (platforms.length === 0) return 'Choose at least one platform.'
  if (new Set(platforms).size !== platforms.length) return 'Platforms cannot repeat.'
  for (const platform of platforms) {
    if (!STUDIO_PLATFORMS.includes(platform as StudioPlatform)) {
      return 'Platform must be instagram, tiktok, or x.'
    }
  }
  const exclusivityTerms = input.exclusivityTerms ?? []
  if (exclusivityTerms.length > 10) return 'Exclusivity terms are limited to 10 entries.'
  if (exclusivityTerms.some((term) => term.trim().length === 0 || term.trim().length > 60)) {
    return 'Each exclusivity term must be 1 to 60 characters.'
  }
  const inspiration = input.inspiration ?? []
  if (inspiration.length > 10) return 'Inspiration entries are limited to 10.'
  if (inspiration.some((item) => item.trim().length === 0 || item.trim().length > 200)) {
    return 'Each inspiration entry must be 1 to 200 characters.'
  }
  if (input.captionCount !== undefined) {
    if (
      !Number.isInteger(input.captionCount) ||
      input.captionCount < 1 ||
      input.captionCount > 6
    ) {
      return 'Caption count must be a whole number between 1 and 6.'
    }
  }
  return null
}