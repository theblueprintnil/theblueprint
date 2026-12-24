export const MINOR_UNITS_PER_MAJOR = 100

export function toMinorUnits(amount: number): number {
  if (!Number.isFinite(amount)) {
    throw new Error('Amount must be a finite number.')
  }
  const scaled = amount * MINOR_UNITS_PER_MAJOR
  const normalized = Number(scaled.toPrecision(12))
  return Math.round(normalized)
}
