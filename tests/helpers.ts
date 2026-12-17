import { createApp } from '../src/app.ts'
import { MemoryStore } from '../src/store/memoryStore.ts'

export type UserId = 'u-alice' | 'u-bruno' | 'u-chloe'

export interface ApiResult {
  status: number
  body: unknown
}

/** Application avec une horloge figée, déplaçable par `setNow`. */
export function setup(now = '2026-12-17T10:00:00.000Z') {
  let current = new Date(now)
  const app = createApp(new MemoryStore(), () => current)

  async function call(method: string, path: string, user?: UserId, body?: unknown): Promise<ApiResult> {
    const headers: Record<string, string> = {}
    if (user !== undefined) headers['X-User-Id'] = user
    const init: RequestInit = { method, headers }
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json'
      init.body = typeof body === 'string' ? body : JSON.stringify(body)
    }
    const res = await app.request(path, init)
    return { status: res.status, body: await res.json() }
  }

  return {
    setNow(iso: string) {
      current = new Date(iso)
    },
    get: (path: string, user?: UserId) => call('GET', path, user),
    post: (path: string, user?: UserId, body?: unknown) => call('POST', path, user, body),
  }
}

export type Api = ReturnType<typeof setup>

/** Lit `value[path[0]][path[1]]…` sans assertion de type. */
export function pick(value: unknown, ...path: (string | number)[]): unknown {
  let current = value
  for (const key of path) {
    if (typeof current !== 'object' || current === null) return undefined
    current = Reflect.get(current, key)
  }
  return current
}

export function text(value: unknown, ...path: (string | number)[]): string {
  const found = pick(value, ...path)
  if (typeof found !== 'string') throw new Error(`Chaîne attendue en ${path.join('.')}`)
  return found
}

export function list(value: unknown, ...path: (string | number)[]): unknown[] {
  const found = pick(value, ...path)
  if (!Array.isArray(found)) throw new Error(`Tableau attendu en ${path.join('.')}`)
  return found
}

export function errorCode(result: ApiResult): unknown {
  return pick(result.body, 'error', 'code')
}

/** Crée une demande de prêt et renvoie son id. */
export async function requestLoan(
  api: Api,
  borrower: UserId,
  itemId: string,
  startDate: string,
  endDate: string,
): Promise<string> {
  const res = await api.post(`/items/${itemId}/loans`, borrower, { startDate, endDate })
  if (res.status !== 201) throw new Error(`Demande refusée : ${JSON.stringify(res.body)}`)
  return text(res.body, 'loan', 'id')
}

export async function expectOk(promise: Promise<ApiResult>): Promise<ApiResult> {
  const res = await promise
  if (res.status !== 200) throw new Error(`200 attendu, reçu ${res.status} : ${JSON.stringify(res.body)}`)
  return res
}
