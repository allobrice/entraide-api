import { Hono } from 'hono'
import type { ItemCategory } from '../domain/types.ts'
import { errorResponse } from '../http.ts'
import type { AuthEnv } from '../auth.ts'
import type { MemoryStore } from '../store/memoryStore.ts'

const categories: readonly ItemCategory[] = ['tools', 'garden', 'kitchen', 'leisure', 'kids']

function isCategory(value: string): value is ItemCategory {
  return categories.some((category) => category === value)
}

export function itemRoutes(store: MemoryStore) {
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
    return c.json({ item, owner })
  })

  return app
}
