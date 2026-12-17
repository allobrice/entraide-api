import { Hono } from 'hono'
import type { ItemCategory } from '../domain/types.ts'
import { requestLoan, toLoan } from '../domain/loans.ts'
import { domainErrorResponse, errorResponse, field, readJsonObject } from '../http.ts'
import type { AuthEnv } from '../auth.ts'
import type { Clock } from '../clock.ts'
import type { MemoryStore } from '../store/memoryStore.ts'
import { ratingOf } from './reviewQueries.ts'

const categories: readonly ItemCategory[] = ['tools', 'garden', 'kitchen', 'leisure', 'kids']

function isCategory(value: string): value is ItemCategory {
  return categories.some((category) => category === value)
}

export function itemRoutes(store: MemoryStore, clock: Clock) {
  const app = new Hono<AuthEnv>()

  app.get('/', (c) => {
    const category = c.req.query('category')
    if (category !== undefined && !isCategory(category)) {
      return errorResponse(c, 400, 'INVALID_REQUEST', `Catégorie inconnue : ${category}.`)
    }
    const items = store.listItems(category === undefined ? {} : { category })
    return c.json({ items })
  })

  app.get('/:id', (c) => {
    const item = store.findItem(c.req.param('id'))
    if (item === undefined) return errorResponse(c, 404, 'NOT_FOUND', 'Objet introuvable.')
    const owner = store.findUser(item.ownerId)
    if (owner === undefined) return errorResponse(c, 404, 'NOT_FOUND', 'Propriétaire introuvable.')
    return c.json({ item, owner, ownerRating: ratingOf(store, owner.id, clock()) })
  })

  app.post('/:id/loans', async (c) => {
    const item = store.findItem(c.req.param('id'))
    if (item === undefined) return errorResponse(c, 404, 'NOT_FOUND', 'Objet introuvable.')
    const body = await readJsonObject(c)
    if (body === null) return errorResponse(c, 400, 'INVALID_REQUEST', 'Corps JSON objet attendu.')
    const now = clock()
    const result = requestLoan({
      id: store.nextLoanId(),
      item,
      borrowerId: c.get('user').id,
      input: {
        startDate: field(body, 'startDate'),
        endDate: field(body, 'endDate'),
        message: field(body, 'message'),
      },
      itemLoans: store.listLoans({ itemId: item.id }),
      now,
    })
    if (!result.ok) return domainErrorResponse(c, result.error)
    store.saveLoan(result.value)
    return c.json({ loan: toLoan(result.value, now) }, 201)
  })

  return app
}
