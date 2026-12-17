import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.ts'
import { list, pick } from './helpers.ts'

const asAlice = { headers: { 'X-User-Id': 'u-alice' } }

describe('API du socle', () => {
  it('répond au health check sans authentification', async () => {
    const res = await createApp().request('/health')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ status: 'ok' })
  })

  it("refuse une requête sans X-User-Id", async () => {
    const res = await createApp().request('/items')
    expect(res.status).toBe(401)
    expect(await res.json()).toMatchObject({ error: { code: 'UNAUTHENTICATED' } })
  })

  it("renvoie l'utilisateur courant", async () => {
    const res = await createApp().request('/users/me', asAlice)
    expect(await res.json()).toMatchObject({ user: { id: 'u-alice', displayName: 'Alice' } })
  })

  it('liste les objets du plus récent au plus ancien', async () => {
    const res = await createApp().request('/items', asAlice)
    const body: unknown = await res.json()
    expect(list(body, 'items').map((item) => pick(item, 'id'))).toEqual([
      'i-poussette',
      'i-tente',
      'i-raclette',
      'i-tondeuse',
      'i-perceuse',
    ])
  })

  it('filtre par catégorie et refuse une catégorie inconnue', async () => {
    const app = createApp()
    const ok = await app.request('/items?category=garden', asAlice)
    expect(list(await ok.json(), 'items')).toHaveLength(1)
    const ko = await app.request('/items?category=cars', asAlice)
    expect(ko.status).toBe(400)
  })

  it("renvoie la fiche d'un objet avec son propriétaire et sa note, 404 sinon", async () => {
    const app = createApp()
    const res = await app.request('/items/i-tente', asAlice)
    expect(await res.json()).toMatchObject({
      item: { id: 'i-tente', ownerId: 'u-chloe' },
      owner: { displayName: 'Chloé' },
      ownerRating: { average: null, count: 0 },
    })
    expect((await app.request('/items/i-inconnu', asAlice)).status).toBe(404)
  })
})
