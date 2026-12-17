/** Dates calendaires (YYYY-MM-DD) et instants (ISO 8601 UTC), toujours en UTC. */

export const DAY_MS = 86_400_000

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/** Vrai pour une date calendaire YYYY-MM-DD qui existe (refuse 2026-02-30). */
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

/** Date du jour en UTC, YYYY-MM-DD. */
export function todayUtc(now: Date): string {
  return now.toISOString().slice(0, 10)
}

export function addDays(date: string, days: number): string {
  const start = Date.parse(`${date}T00:00:00.000Z`)
  return new Date(start + days * DAY_MS).toISOString().slice(0, 10)
}

/** Nombre de jours de `from` à `to` (négatif si `to` précède `from`). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / DAY_MS)
}
