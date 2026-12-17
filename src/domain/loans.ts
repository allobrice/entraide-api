import { addDays, daysBetween, isIsoDate, todayUtc } from './dates.ts'
import { fail, ok, type DomainError, type Result } from './result.ts'
import type { Item, Loan, LoanId, LoanRecord, LoanStatus, UserId } from './types.ts'

export const MAX_LOAN_DAYS = 14
export const EXTENSION_DAYS = 7
export const AUTO_REFUSAL_REASON = 'Objet déjà prêté sur ces dates'

export type LoanRole = 'lender' | 'borrower'

interface Period {
  startDate: string
  endDate: string
}

/** Chevauchement de deux périodes, bornes incluses. */
export function overlaps(a: Period, b: Period): boolean {
  return a.startDate <= b.endDate && b.startDate <= a.endDate
}

/** Un prêt accepté ou en cours bloque ses dates pour les autres demandes. */
function blocksDates(loan: LoanRecord): boolean {
  return loan.status === 'accepted' || loan.status === 'handed_over'
}

/** Vrai si `period` chevauche un autre prêt accepted ou handed_over du même objet. */
function conflictsWithOtherLoan(loan: LoanRecord, period: Period, itemLoans: readonly LoanRecord[]): boolean {
  return itemLoans.some((other) => other.id !== loan.id && blocksDates(other) && overlaps(other, period))
}

export function isOverdue(loan: LoanRecord, today: string): boolean {
  return loan.status === 'handed_over' && loan.endDate < today
}

export function toLoan(record: LoanRecord, now: Date): Loan {
  return { ...record, overdue: isOverdue(record, todayUtc(now)) }
}

/** Retards d'abord, puis du plus récent au plus ancien. */
export function compareLoans(a: Loan, b: Loan): number {
  if (a.overdue !== b.overdue) return a.overdue ? -1 : 1
  return b.createdAt.localeCompare(a.createdAt)
}

export function roleOf(loan: LoanRecord, userId: UserId): LoanRole | null {
  if (loan.lenderId === userId) return 'lender'
  if (loan.borrowerId === userId) return 'borrower'
  return null
}

function checkRole(loan: LoanRecord, actorId: UserId, role: LoanRole): DomainError | null {
  const actual = roleOf(loan, actorId)
  if (actual === null) return { code: 'FORBIDDEN', message: 'Vous ne participez pas à ce prêt.' }
  if (actual !== role) {
    const who = role === 'lender' ? 'le prêteur' : "l'emprunteur"
    return { code: 'FORBIDDEN', message: `Seul ${who} peut faire cette action.` }
  }
  return null
}

function checkStatus(loan: LoanRecord, allowed: readonly LoanStatus[]): DomainError | null {
  if (allowed.includes(loan.status)) return null
  return {
    code: 'INVALID_STATE',
    message: `Action impossible sur un prêt à l'état ${loan.status}.`,
  }
}

function optionalText(value: unknown): { ok: true; value: string | null } | { ok: false } {
  if (value === undefined || value === null) return { ok: true, value: null }
  if (typeof value === 'string') return { ok: true, value }
  return { ok: false }
}

export interface LoanRequestInput {
  startDate: unknown
  endDate: unknown
  message: unknown
}

/** Demande de prêt sur `item` par `borrowerId`. */
export function requestLoan(params: {
  id: LoanId
  item: Item
  borrowerId: UserId
  input: LoanRequestInput
  itemLoans: readonly LoanRecord[]
  now: Date
}): Result<LoanRecord> {
  const { item, borrowerId, input, now } = params
  if (item.ownerId === borrowerId) {
    return fail('FORBIDDEN', 'Impossible de demander son propre objet.')
  }
  const { startDate, endDate } = input
  if (!isIsoDate(startDate) || !isIsoDate(endDate)) {
    return fail('INVALID_REQUEST', 'startDate et endDate sont requises au format YYYY-MM-DD.')
  }
  if (startDate < todayUtc(now)) {
    return fail('INVALID_REQUEST', "startDate ne peut pas précéder aujourd'hui.")
  }
  if (endDate < startDate) {
    return fail('INVALID_REQUEST', 'endDate ne peut pas précéder startDate.')
  }
  if (daysBetween(startDate, endDate) > MAX_LOAN_DAYS) {
    return fail('INVALID_REQUEST', `Un prêt dure au plus ${MAX_LOAN_DAYS} jours.`)
  }
  const message = optionalText(input.message)
  if (!message.ok) return fail('INVALID_REQUEST', 'message doit être une chaîne.')
  const period = { startDate, endDate }
  if (params.itemLoans.some((loan) => blocksDates(loan) && overlaps(loan, period))) {
    return fail('CONFLICT', 'Objet déjà prêté sur ces dates.')
  }
  return ok({
    id: params.id,
    itemId: item.id,
    lenderId: item.ownerId,
    borrowerId,
    startDate,
    endDate,
    message: message.value,
    refusalReason: null,
    status: 'requested',
    extension: null,
    createdAt: now.toISOString(),
    handedOverAt: null,
    returnedAt: null,
  })
}

/**
 * Le prêteur accepte, sauf si la demande chevauche un autre prêt en cours (CONFLICT) ;
 * les autres demandes du même objet qui chevauchent sont alors refusées.
 */
export function acceptLoan(
  loan: LoanRecord,
  actorId: UserId,
  itemLoans: readonly LoanRecord[],
): Result<{ loan: LoanRecord; autoRefused: LoanRecord[] }> {
  const error = checkRole(loan, actorId, 'lender') ?? checkStatus(loan, ['requested'])
  if (error !== null) return { ok: false, error }
  if (conflictsWithOtherLoan(loan, loan, itemLoans)) {
    return fail('CONFLICT', 'Objet déjà prêté sur ces dates.')
  }
  const autoRefused = itemLoans
    .filter((other) => other.id !== loan.id && other.status === 'requested' && overlaps(other, loan))
    .map((other): LoanRecord => ({ ...other, status: 'refused', refusalReason: AUTO_REFUSAL_REASON }))
  return ok({ loan: { ...loan, status: 'accepted' }, autoRefused })
}

export function refuseLoan(loan: LoanRecord, actorId: UserId, reason: unknown): Result<LoanRecord> {
  const roleError = checkRole(loan, actorId, 'lender')
  if (roleError !== null) return { ok: false, error: roleError }
  const text = optionalText(reason)
  if (!text.ok) return fail('INVALID_REQUEST', 'reason doit être une chaîne.')
  const statusError = checkStatus(loan, ['requested'])
  if (statusError !== null) return { ok: false, error: statusError }
  return ok({ ...loan, status: 'refused', refusalReason: text.value })
}

export function cancelLoan(loan: LoanRecord, actorId: UserId): Result<LoanRecord> {
  const error = checkRole(loan, actorId, 'borrower') ?? checkStatus(loan, ['requested', 'accepted'])
  if (error !== null) return { ok: false, error }
  return ok({ ...loan, status: 'cancelled' })
}

export function handOverLoan(loan: LoanRecord, actorId: UserId, now: Date): Result<LoanRecord> {
  const error = checkRole(loan, actorId, 'lender') ?? checkStatus(loan, ['accepted'])
  if (error !== null) return { ok: false, error }
  if (todayUtc(now) < loan.startDate) {
    return fail('INVALID_STATE', 'La remise est possible à partir de startDate.')
  }
  return ok({ ...loan, status: 'handed_over', handedOverAt: now.toISOString() })
}

export function returnLoan(loan: LoanRecord, actorId: UserId, now: Date): Result<LoanRecord> {
  const error = checkRole(loan, actorId, 'lender') ?? checkStatus(loan, ['handed_over'])
  if (error !== null) return { ok: false, error }
  return ok({ ...loan, status: 'returned', returnedAt: now.toISOString() })
}

/** L'emprunteur demande une prolongation de 7 jours, une seule fois, au plus tard le jour endDate. */
export function requestExtension(
  loan: LoanRecord,
  actorId: UserId,
  itemLoans: readonly LoanRecord[],
  now: Date,
): Result<LoanRecord> {
  const error = checkRole(loan, actorId, 'borrower') ?? checkStatus(loan, ['handed_over'])
  if (error !== null) return { ok: false, error }
  if (loan.extension !== null) return fail('INVALID_STATE', 'Une prolongation a déjà été demandée.')
  if (todayUtc(now) > loan.endDate) {
    return fail('INVALID_STATE', 'La prolongation se demande au plus tard le jour endDate.')
  }
  const newEndDate = addDays(loan.endDate, EXTENSION_DAYS)
  if (conflictsWithOtherLoan(loan, { startDate: loan.endDate, endDate: newEndDate }, itemLoans)) {
    return fail('CONFLICT', 'Objet déjà prêté sur ces dates.')
  }
  return ok({
    ...loan,
    extension: { status: 'requested', newEndDate, requestedAt: now.toISOString() },
  })
}

function answerExtension(
  loan: LoanRecord,
  actorId: UserId,
  answer: { accept: true; itemLoans: readonly LoanRecord[] } | { accept: false },
): Result<LoanRecord> {
  const roleError = checkRole(loan, actorId, 'lender')
  if (roleError !== null) return { ok: false, error: roleError }
  const extension = loan.extension
  if (extension === null || extension.status !== 'requested') {
    return fail('INVALID_STATE', 'Aucune prolongation en attente.')
  }
  if (!answer.accept) return ok({ ...loan, extension: { ...extension, status: 'refused' } })
  const period = { startDate: loan.endDate, endDate: extension.newEndDate }
  if (conflictsWithOtherLoan(loan, period, answer.itemLoans)) {
    return fail('CONFLICT', 'Objet déjà prêté sur les dates de la prolongation.')
  }
  return ok({
    ...loan,
    endDate: extension.newEndDate,
    extension: { ...extension, status: 'accepted' },
  })
}

/** Le prêteur accepte la prolongation, sauf si la période prolongée chevauche un autre prêt en cours. */
export function acceptExtension(
  loan: LoanRecord,
  actorId: UserId,
  itemLoans: readonly LoanRecord[],
): Result<LoanRecord> {
  return answerExtension(loan, actorId, { accept: true, itemLoans })
}

export function refuseExtension(loan: LoanRecord, actorId: UserId): Result<LoanRecord> {
  return answerExtension(loan, actorId, { accept: false })
}
