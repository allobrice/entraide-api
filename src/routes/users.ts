import { Hono } from 'hono'
import type { AuthEnv } from '../auth.ts'
import type { Clock } from '../clock.ts'
import { errorResponse } from '../http.ts'
import type { MemoryStore } from '../store/memoryStore.ts'
import { computeRating } from '../domain/reviews.ts'
import { visibleReceivedReviews } from './reviewQueries.ts'

export function userRoutes(store: MemoryStore, clock: Clock) {
  const app = new Hono<AuthEnv>()

  app.get('/me', (c) => c.json({ user: c.get('user') }))

  app.get('/:id', (c) => {
    const user = store.findUser(c.req.param('id'))
    if (user === undefined) return errorResponse(c, 404, 'NOT_FOUND', 'Utilisateur introuvable.')
    const reviews = visibleReceivedReviews(store, user.id, clock())
    return c.json({ user, rating: computeRating(reviews), reviews })
  })

  return app
}
