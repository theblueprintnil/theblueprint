import { describe, expect, it } from 'vitest'

import {
  POLICY_SNAPSHOT_ID,
  STUDIO_PLATFORMS,
  validateAthleteProfileInput,
  validateCampaignBriefInput,
} from '../validation'

describe('validateAthleteProfileInput', () => {
  const valid = { name: 'Jordan Carter', sport: 'Basketball', school: 'State University' }

  it('accepts a minimal valid profile', () => {
    expect(validateAthleteProfileInput(valid)).toBeNull()
  })

  it('accepts optional date of birth and bio', () => {
    expect(
      validateAthleteProfileInput({ ...valid, dateOfBirth: '2006-04-12', bio: 'Point guard.' }),
    ).toBeNull()
  })

  it('rejects short and long names', () => {
    expect(validateAthleteProfileInput({ ...valid, name: 'J' })).toBe(
      'Athlete name must be at least 2 characters.',
    )
    expect(validateAthleteProfileInput({ ...valid, name: 'x'.repeat(81) })).toBe(
      'Athlete name must be 80 characters or fewer.',
    )
  })

  it('rejects missing sport or school', () => {
    expect(validateAthleteProfileInput({ ...valid, sport: ' ' })).toBe(
      'Sport must be at least 2 characters.',
    )
    expect(validateAthleteProfileInput({ ...valid, school: '' })).toBe(
      'School must be at least 2 characters.',
    )
  })

  it('rejects an over-long bio', () => {
    expect(validateAthleteProfileInput({ ...valid, bio: 'x'.repeat(501) })).toBe(
      'Bio must be 500 characters or fewer.',
    )
  })

  it('rejects unparseable and future dates of birth', () => {
    expect(validateAthleteProfileInput({ ...valid, dateOfBirth: 'not-a-date' })).toBe(
      'Date of birth must be a valid date.',
    )
    expect(validateAthleteProfileInput({ ...valid, dateOfBirth: '2999-01-01' })).toBe(
      'Date of birth cannot be in the future.',
    )
  })
})

describe('validateCampaignBriefInput', () => {
  const valid = {
    brand: 'Apex Nutrition',
    campaignTitle: 'Apex Electrolyte Launch',
    contentGoal: 'Announce the partnership and drive awareness.',
    platforms: ['instagram', 'tiktok'],
  }

  it('accepts a valid brief', () => {
    expect(validateCampaignBriefInput(valid)).toBeNull()
  })

  it('accepts optional extras', () => {
    expect(
      validateCampaignBriefInput({
        ...valid,
        exclusivityTerms: ['gatorade', 'powerade'],
        inspiration: ['https://example.com/teaser'],
        captionCount: 3,
      }),
    ).toBeNull()
  })

  it('rejects short and long brands', () => {
    expect(validateCampaignBriefInput({ ...valid, brand: 'A' })).toBe(
      'Brand must be at least 2 characters.',
    )
    expect(validateCampaignBriefInput({ ...valid, brand: 'x'.repeat(81) })).toBe(
      'Brand must be 80 characters or fewer.',
    )
  })

  it('rejects an over-long campaign title', () => {
    expect(validateCampaignBriefInput({ ...valid, campaignTitle: 'x'.repeat(121) })).toBe(
      'Campaign title must be 120 characters or fewer.',
    )
  })

  it('rejects a short content goal', () => {
    expect(validateCampaignBriefInput({ ...valid, contentGoal: 'Go' })).toBe(
      'Content goal must be at least 4 characters.',
    )
  })

  it('rejects an empty platform list', () => {
    expect(validateCampaignBriefInput({ ...valid, platforms: [] })).toBe(
      'Choose at least one platform.',
    )
  })

  it('rejects repeated platforms', () => {
    expect(
      validateCampaignBriefInput({ ...valid, platforms: ['instagram', 'instagram'] }),
    ).toBe('Platforms cannot repeat.')
  })

  it('rejects unknown platforms', () => {
    expect(validateCampaignBriefInput({ ...valid, platforms: ['instagram', 'youtube'] })).toBe(
      'Platform must be instagram, tiktok, or x.',
    )
  })

  it('rejects more than ten exclusivity terms', () => {
    expect(
      validateCampaignBriefInput({ ...valid, exclusivityTerms: Array.from({ length: 11 }, (_, i) => `b${i}`) }),
    ).toBe('Exclusivity terms are limited to 10 entries.')
  })

  it('rejects over-long exclusivity terms', () => {
    expect(
      validateCampaignBriefInput({ ...valid, exclusivityTerms: ['x'.repeat(61)] }),
    ).toBe('Each exclusivity term must be 1 to 60 characters.')
  })

  it('rejects out-of-range caption counts', () => {
    expect(validateCampaignBriefInput({ ...valid, captionCount: 0 })).toBe(
      'Caption count must be a whole number between 1 and 6.',
    )
    expect(validateCampaignBriefInput({ ...valid, captionCount: 7 })).toBe(
      'Caption count must be a whole number between 1 and 6.',
    )
    expect(validateCampaignBriefInput({ ...valid, captionCount: 2.5 })).toBe(
      'Caption count must be a whole number between 1 and 6.',
    )
  })
})

describe('studio constants', () => {
  it('pins the documented policy snapshot literal', () => {
    expect(POLICY_SNAPSHOT_ID).toBe('ncaa-nil-v1-2026')
  })

  it('lists the supported platforms', () => {
    expect(STUDIO_PLATFORMS).toEqual(['instagram', 'tiktok', 'x'])
  })
})