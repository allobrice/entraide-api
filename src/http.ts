import type { Context } from 'hono'

export type ErrorCode = 'UNAUTHENTICATED' | 'NOT_FOUND' | 'INVALID_REQUEST'

/** Format d'erreur unique de l'API : { error: { code, message } }. */
export function errorResponse(
  c: Context,
  status: 400 | 401 | 404,
  code: ErrorCode,
  message: string,
): Response {
  return c.json({ error: { code, message } }, status)
}
