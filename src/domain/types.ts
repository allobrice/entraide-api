export type UserId = string
export type ItemId = string

export interface User {
  id: UserId
  displayName: string
  neighborhood: string
}

export type ItemCategory = 'tools' | 'garden' | 'kitchen' | 'leisure' | 'kids'

export interface Item {
  id: ItemId
  ownerId: UserId
  title: string
  description: string
  category: ItemCategory
  /** Date de mise en ligne, ISO 8601 UTC. */
  createdAt: string
}

export type LoanId = string
export type ReviewId = string

export type LoanStatus = 'requested' | 'accepted' | 'refused' | 'cancelled' | 'handed_over' | 'returned'

export type LoanExtensionStatus = 'requested' | 'accepted' | 'refused'

export interface LoanExtension {
  status: LoanExtensionStatus
  /** Date de fin demandée, YYYY-MM-DD. */
  newEndDate: string
  /** ISO 8601 UTC. */
  requestedAt: string
}

/** Prêt tel qu'il est stocké : `overdue` est calculé à la lecture (voir `toLoan`). */
export interface LoanRecord {
  id: LoanId
  itemId: ItemId
  lenderId: UserId
  borrowerId: UserId
  /** YYYY-MM-DD. */
  startDate: string
  /** YYYY-MM-DD, inclut la prolongation acceptée. */
  endDate: string
  message: string | null
  refusalReason: string | null
  status: LoanStatus
  extension: LoanExtension | null
  /** ISO 8601 UTC. */
  createdAt: string
  handedOverAt: string | null
  returnedAt: string | null
}

/** Prêt tel que l'API le renvoie. */
export interface Loan extends LoanRecord {
  overdue: boolean
}

export interface Review {
  id: ReviewId
  loanId: LoanId
  authorId: UserId
  targetId: UserId
  /** Entier de 1 à 5. */
  rating: number
  comment: string | null
  /** ISO 8601 UTC. */
  createdAt: string
}

export interface Rating {
  /** Moyenne des avis visibles, arrondie au dixième ; null sans avis visible. */
  average: number | null
  count: number
}
