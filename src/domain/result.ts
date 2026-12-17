/** Erreurs métier : le code est celui que l'API renvoie dans `{ error: { code } }`. */
export type DomainErrorCode = 'INVALID_REQUEST' | 'FORBIDDEN' | 'CONFLICT' | 'INVALID_STATE'

export interface DomainError {
  code: DomainErrorCode
  message: string
}

export interface Failure {
  ok: false
  error: DomainError
}

export type Result<T> = { ok: true; value: T } | Failure

export function ok<T>(value: T): Result<T> {
  return { ok: true, value }
}

export function fail(code: DomainErrorCode, message: string): Failure {
  return { ok: false, error: { code, message } }
}
