import type { Context } from 'hono'
import type { DomainError } from './domain/result.ts'

export type ErrorCode =
  | 'UNAUTHENTICATED'
  | 'NOT_FOUND'
  | 'INVALID_REQUEST'
  | 'FORBIDDEN'
  | 'CONFLICT'
  | 'INVALID_STATE'

export type ErrorStatus = 400 | 401 | 403 | 404 | 409

/** Format d'erreur unique de l'API : { error: { code, message } }. */
export function errorResponse(
  c: Context,
  status: ErrorStatus,
  code: ErrorCode,
  message: string,
): Response {
  return c.json({ error: { code, message } }, status)
}

const domainStatus = {
  INVALID_REQUEST: 400,
  FORBIDDEN: 403,
  CONFLICT: 409,
  INVALID_STATE: 409,
} satisfies Record<DomainError['code'], ErrorStatus>

export function domainErrorResponse(c: Context, error: DomainError): Response {
  return errorResponse(c, domainStatus[error.code], error.code, error.message)
}

/**
 * Corps JSON objet de la requête : `{}` si le corps est vide, `null` s'il n'est
 * pas un objet JSON valide.
 */
export async function readJsonObject(c: Context): Promise<object | null> {
  const text = await c.req.text()
  if (text.trim() === '') return {}
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return null
  }
  return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? parsed : null
}

export function field(body: object, key: string): unknown {
  return Object.hasOwn(body, key) ? Reflect.get(body, key) : undefined
}
