import type {
  Item,
  ItemCategory,
  ItemId,
  LoanId,
  LoanRecord,
  Review,
  ReviewId,
  User,
  UserId,
} from '../domain/types.ts'
import { seedItems, seedUsers } from './seed.ts'

/** Stockage en mémoire : réinitialisé à chaque démarrage (et à chaque test). */
export class MemoryStore {
  private readonly users = new Map<UserId, User>()
  private readonly items = new Map<ItemId, Item>()
  private readonly loans = new Map<LoanId, LoanRecord>()
  private readonly reviews = new Map<ReviewId, Review>()
  private lastLoanNumber = 0
  private lastReviewNumber = 0

  constructor(
    users: readonly User[] = seedUsers,
    items: readonly Item[] = seedItems,
    loans: readonly LoanRecord[] = [],
    reviews: readonly Review[] = [],
  ) {
    for (const user of users) this.users.set(user.id, { ...user })
    for (const item of items) this.items.set(item.id, { ...item })
    for (const loan of loans) this.saveLoan(loan)
    for (const review of reviews) this.saveReview(review)
  }

  findUser(id: UserId): User | undefined {
    return this.users.get(id)
  }

  findItem(id: ItemId): Item | undefined {
    return this.items.get(id)
  }

  listItems(filter: { category?: ItemCategory } = {}): Item[] {
    return [...this.items.values()]
      .filter((item) => filter.category === undefined || item.category === filter.category)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }

  nextLoanId(): LoanId {
    do this.lastLoanNumber += 1
    while (this.loans.has(`l-${this.lastLoanNumber}`))
    return `l-${this.lastLoanNumber}`
  }

  saveLoan(loan: LoanRecord): void {
    this.loans.set(loan.id, { ...loan, extension: loan.extension === null ? null : { ...loan.extension } })
  }

  findLoan(id: LoanId): LoanRecord | undefined {
    return this.loans.get(id)
  }

  listLoans(filter: { lenderId?: UserId; borrowerId?: UserId; itemId?: ItemId } = {}): LoanRecord[] {
    return [...this.loans.values()].filter(
      (loan) =>
        (filter.lenderId === undefined || loan.lenderId === filter.lenderId) &&
        (filter.borrowerId === undefined || loan.borrowerId === filter.borrowerId) &&
        (filter.itemId === undefined || loan.itemId === filter.itemId),
    )
  }

  nextReviewId(): ReviewId {
    do this.lastReviewNumber += 1
    while (this.reviews.has(`r-${this.lastReviewNumber}`))
    return `r-${this.lastReviewNumber}`
  }

  saveReview(review: Review): void {
    this.reviews.set(review.id, { ...review })
  }

  listReviews(filter: { loanId?: LoanId; targetId?: UserId } = {}): Review[] {
    return [...this.reviews.values()].filter(
      (review) =>
        (filter.loanId === undefined || review.loanId === filter.loanId) &&
        (filter.targetId === undefined || review.targetId === filter.targetId),
    )
  }
}
