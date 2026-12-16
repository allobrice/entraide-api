import { createMiddleware } from 'hono/factory'
import type { User } from './domain/types.ts'
import { errorResponse } from './http.ts'
import type { MemoryStore } from './store/memoryStore.ts'

export interface AuthEnv {
  Variables: { user: User }
}

/**
 * Authentification factice : l'en-tête `X-User-Id` désigne l'utilisateur courant.
 * Suffisant pour le développement ; une vraie authentification est hors périmètre.
 */
export function requireUser(store: MemoryStore) {
  return createMiddleware<AuthEnv>(async (c, next) => {
    const userId = c.req.header('X-User-Id')
    const user = userId === undefined ? undefined : store.findUser(userId)
    if (user === undefined) {
      return errorResponse(c, 401, 'UNAUTHENTICATED', 'En-tête X-User-Id absent ou inconnu.')
    }
    c.set('user', user)
    await next()
  })
}
