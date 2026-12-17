import { Hono, type Context } from 'hono'
import type { AuthEnv } from '../auth.ts'
import type { Clock } from '../clock.ts'
import {
  acceptExtension,
  acceptLoan,
  cancelLoan,
  compareLoans,
  handOverLoan,
  refuseExtension,
  refuseLoan,
  requestExtension,
  returnLoan,
  roleOf,
  toLoan,
} from '../domain/loans.ts'
import type { Result } from '../domain/result.ts'
import { createReview } from '../domain/reviews.ts'
import type { LoanRecord, UserId } from '../domain/types.ts'
import { domainErrorResponse, errorResponse, field, readJsonObject } from '../http.ts'
import type { MemoryStore } from '../store/memoryStore.ts'
import { visibleLoanReviews } from './reviewQueries.ts'

type Transition = (loan: LoanRecord, actorId: UserId, now: Date, body: object) => Result<LoanRecord>

export function loanRoutes(store: MemoryStore, clock: Clock) {
  const app = new Hono<AuthEnv>()

  const notFound = (c: Context) => errorResponse(c, 404, 'NOT_FOUND', 'Prêt introuvable.')

  app.get('/', (c) => {
    const role = c.req.query('role')
    if (role !== 'lender' && role !== 'borrower') {
      return errorResponse(c, 400, 'INVALID_REQUEST', 'role doit valoir lender ou borrower.')
    }
    const userId = c.get('user').id
    const now = clock()
    const records = store.listLoans(role === 'lender' ? { lenderId: userId } : { borrowerId: userId })
    const loans = records.map((loan) => toLoan(loan, now)).sort(compareLoans)
    return c.json({ loans })
  })

  app.get('/:id', (c) => {
    const loan = store.findLoan(c.req.param('id'))
    if (loan === undefined || roleOf(loan, c.get('user').id) === null) return notFound(c)
    const item = store.findItem(loan.itemId)
    const lender = store.findUser(loan.lenderId)
    const borrower = store.findUser(loan.borrowerId)
    if (item === undefined || lender === undefined || borrower === undefined) return notFound(c)
    return c.json({ loan: toLoan(loan, clock()), item, lender, borrower })
  })

  app.post('/:id/accept', (c) => {
    const loan = store.findLoan(c.req.param('id'))
    if (loan === undefined) return notFound(c)
    const result = acceptLoan(loan, c.get('user').id, store.listLoans({ itemId: loan.itemId }))
    if (!result.ok) return domainErrorResponse(c, result.error)
    store.saveLoan(result.value.loan)
    for (const refused of result.value.autoRefused) store.saveLoan(refused)
    return c.json({ loan: toLoan(result.value.loan, clock()) })
  })

  const transition = (path: string, run: Transition) => {
    app.post(path, async (c) => {
      const loan = store.findLoan(c.req.param('id') ?? '')
      if (loan === undefined) return notFound(c)
      const body = await readJsonObject(c)
      if (body === null) return errorResponse(c, 400, 'INVALID_REQUEST', 'Corps JSON objet attendu.')
      const now = clock()
      const result = run(loan, c.get('user').id, now, body)
      if (!result.ok) return domainErrorResponse(c, result.error)
      store.saveLoan(result.value)
      return c.json({ loan: toLoan(result.value, now) })
    })
  }

  transition('/:id/refuse', (loan, actorId, _now, body) => refuseLoan(loan, actorId, field(body, 'reason')))
  transition('/:id/cancel', (loan, actorId) => cancelLoan(loan, actorId))
  transition('/:id/hand-over', (loan, actorId, now) => handOverLoan(loan, actorId, now))
  transition('/:id/return', (loan, actorId, now) => returnLoan(loan, actorId, now))
  transition('/:id/extension', (loan, actorId, now) =>
    requestExtension(loan, actorId, store.listLoans({ itemId: loan.itemId }), now),
  )
  transition('/:id/extension/accept', (loan, actorId) =>
    acceptExtension(loan, actorId, store.listLoans({ itemId: loan.itemId })),
  )
  transition('/:id/extension/refuse', (loan, actorId) => refuseExtension(loan, actorId))

  app.get('/:id/reviews', (c) => {
    const loan = store.findLoan(c.req.param('id'))
    if (loan === undefined) return notFound(c)
    const userId = c.get('user').id
    if (roleOf(loan, userId) === null) {
      return errorResponse(c, 403, 'FORBIDDEN', 'Vous ne participez pas à ce prêt.')
    }
    const mine = store.listReviews({ loanId: loan.id }).find((review) => review.authorId === userId)
    return c.json({ reviews: visibleLoanReviews(store, loan, clock()), mine: mine ?? null })
  })

  app.post('/:id/reviews', async (c) => {
    const loan = store.findLoan(c.req.param('id'))
    if (loan === undefined) return notFound(c)
    const body = await readJsonObject(c)
    if (body === null) return errorResponse(c, 400, 'INVALID_REQUEST', 'Corps JSON objet attendu.')
    const result = createReview({
      id: store.nextReviewId(),
      loan,
      authorId: c.get('user').id,
      input: { rating: field(body, 'rating'), comment: field(body, 'comment') },
      loanReviews: store.listReviews({ loanId: loan.id }),
      now: clock(),
    })
    if (!result.ok) return domainErrorResponse(c, result.error)
    store.saveReview(result.value)
    return c.json({ review: result.value }, 201)
  })

  return app
}
