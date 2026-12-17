import { areReviewsVisible, compareReviews, computeRating } from '../domain/reviews.ts'
import type { LoanRecord, Rating, Review, UserId } from '../domain/types.ts'
import type { MemoryStore } from '../store/memoryStore.ts'

/** Avis visibles d'un prêt. */
export function visibleLoanReviews(store: MemoryStore, loan: LoanRecord, now: Date): Review[] {
  const loanReviews = store.listReviews({ loanId: loan.id })
  return areReviewsVisible(loan, loanReviews, now) ? loanReviews.sort(compareReviews) : []
}

/** Avis visibles reçus par un utilisateur, du plus récent au plus ancien. */
export function visibleReceivedReviews(store: MemoryStore, userId: UserId, now: Date): Review[] {
  return store
    .listReviews({ targetId: userId })
    .filter((review) => {
      const loan = store.findLoan(review.loanId)
      return loan !== undefined && areReviewsVisible(loan, store.listReviews({ loanId: loan.id }), now)
    })
    .sort(compareReviews)
}

export function ratingOf(store: MemoryStore, userId: UserId, now: Date): Rating {
  return computeRating(visibleReceivedReviews(store, userId, now))
}
