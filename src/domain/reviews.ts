import { DAY_MS } from './dates.ts'
import { roleOf } from './loans.ts'
import { fail, ok, type Result } from './result.ts'
import type { LoanRecord, Rating, Review, ReviewId, UserId } from './types.ts'

export const REVIEW_WINDOW_DAYS = 14
export const MAX_COMMENT_LENGTH = 500

/** Fin de la fenêtre d'avis (ms) : 14 jours après returnedAt ; null si non rendu. */
function windowEnd(loan: LoanRecord): number | null {
  if (loan.returnedAt === null) return null
  return Date.parse(loan.returnedAt) + REVIEW_WINDOW_DAYS * DAY_MS
}

export interface ReviewInput {
  rating: unknown
  comment: unknown
}

export function createReview(params: {
  id: ReviewId
  loan: LoanRecord
  authorId: UserId
  input: ReviewInput
  loanReviews: readonly Review[]
  now: Date
}): Result<Review> {
  const { loan, authorId, input, now } = params
  const role = roleOf(loan, authorId)
  if (role === null) return fail('FORBIDDEN', 'Vous ne participez pas à ce prêt.')
  const { rating, comment } = input
  if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return fail('INVALID_REQUEST', 'rating doit être un entier de 1 à 5.')
  }
  if (comment !== undefined && comment !== null && typeof comment !== 'string') {
    return fail('INVALID_REQUEST', 'comment doit être une chaîne.')
  }
  if (typeof comment === 'string' && comment.length > MAX_COMMENT_LENGTH) {
    return fail('INVALID_REQUEST', `comment fait au plus ${MAX_COMMENT_LENGTH} caractères.`)
  }
  const end = windowEnd(loan)
  if (loan.status !== 'returned' || end === null) {
    return fail('INVALID_STATE', "Un avis se donne une fois l'objet rendu.")
  }
  if (now.getTime() >= end) {
    return fail('INVALID_STATE', `Le délai de ${REVIEW_WINDOW_DAYS} jours pour donner un avis est dépassé.`)
  }
  if (params.loanReviews.some((review) => review.authorId === authorId)) {
    return fail('INVALID_STATE', 'Vous avez déjà donné un avis sur ce prêt.')
  }
  return ok({
    id: params.id,
    loanId: loan.id,
    authorId,
    targetId: role === 'lender' ? loan.borrowerId : loan.lenderId,
    rating,
    comment: typeof comment === 'string' ? comment : null,
    createdAt: now.toISOString(),
  })
}

/** Les avis d'un prêt sont visibles quand les deux participants ont donné le leur, ou 14 jours après le retour. */
export function areReviewsVisible(loan: LoanRecord, loanReviews: readonly Review[], now: Date): boolean {
  const both =
    loanReviews.some((review) => review.authorId === loan.lenderId) &&
    loanReviews.some((review) => review.authorId === loan.borrowerId)
  if (both) return true
  const end = windowEnd(loan)
  return end !== null && now.getTime() >= end
}

export function computeRating(visibleReviews: readonly Review[]): Rating {
  const count = visibleReviews.length
  if (count === 0) return { average: null, count: 0 }
  const sum = visibleReviews.reduce((total, review) => total + review.rating, 0)
  return { average: Math.round((sum / count) * 10) / 10, count }
}

/** Du plus récent au plus ancien. */
export function compareReviews(a: Review, b: Review): number {
  return b.createdAt.localeCompare(a.createdAt)
}
