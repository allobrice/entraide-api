import { describe, expect, it } from 'vitest'
import { errorCode, expectOk, list, pick, requestLoan, setup, type Api, type UserId } from './helpers.ts'

/** Mène un prêt jusqu'à returned, l'horloge réglée sur `startDate` puis sur le retour. */
async function returnedLoan(
  api: Api,
  borrower: UserId,
  lender: UserId,
  itemId: string,
  startDate: string,
  returnedAt: string,
): Promise<string> {
  api.setNow(`${startDate}T09:00:00.000Z`)
  const id = await requestLoan(api, borrower, itemId, startDate, returnedAt.slice(0, 10))
  await expectOk(api.post(`/loans/${id}/accept`, lender))
  await expectOk(api.post(`/loans/${id}/hand-over`, lender))
  api.setNow(returnedAt)
  await expectOk(api.post(`/loans/${id}/return`, lender))
  return id
}

const RETURNED_AT = '2026-12-19T10:00:00.000Z'
const WINDOW_END = '2027-01-02T10:00:00.000Z'

describe('POST /loans/{id}/reviews', () => {
  it("enregistre l'avis d'un participant sur l'autre", async () => {
    const api = setup()
    const id = await returnedLoan(api, 'u-bruno', 'u-alice', 'i-perceuse', '2026-12-17', RETURNED_AT)
    api.setNow('2026-12-20T08:00:00.000Z')
    const res = await api.post(`/loans/${id}/reviews`, 'u-bruno', { rating: 5, comment: 'Parfait' })
    expect(res.status).toBe(201)
    expect(pick(res.body, 'review')).toEqual({
      id: expect.any(String),
      loanId: id,
      authorId: 'u-bruno',
      targetId: 'u-alice',
      rating: 5,
      comment: 'Parfait',
      createdAt: '2026-12-20T08:00:00.000Z',
    })
    const byLender = await api.post(`/loans/${id}/reviews`, 'u-alice', { rating: 4 })
    expect(byLender.status).toBe(201)
    expect(pick(byLender.body, 'review')).toMatchObject({ targetId: 'u-bruno', comment: null })
  })

  it('refuse un prêt non rendu (409 INVALID_STATE)', async () => {
    const api = setup()
    const id = await requestLoan(api, 'u-bruno', 'i-perceuse', '2026-12-17', '2026-12-18')
    await expectOk(api.post(`/loans/${id}/accept`, 'u-alice'))
    await expectOk(api.post(`/loans/${id}/hand-over`, 'u-alice'))
    const res = await api.post(`/loans/${id}/reviews`, 'u-bruno', { rating: 5 })
    expect(res.status).toBe(409)
    expect(errorCode(res)).toBe('INVALID_STATE')
  })

  it('refuse un second avis de la même personne (409 INVALID_STATE)', async () => {
    const api = setup()
    const id = await returnedLoan(api, 'u-bruno', 'u-alice', 'i-perceuse', '2026-12-17', RETURNED_AT)
    expect((await api.post(`/loans/${id}/reviews`, 'u-bruno', { rating: 5 })).status).toBe(201)
    const res = await api.post(`/loans/${id}/reviews`, 'u-bruno', { rating: 3 })
    expect(res.status).toBe(409)
    expect(errorCode(res)).toBe('INVALID_STATE')
  })

  it('refuse un avis 14 jours après le retour (409 INVALID_STATE)', async () => {
    const api = setup()
    const id = await returnedLoan(api, 'u-bruno', 'u-alice', 'i-perceuse', '2026-12-17', RETURNED_AT)
    api.setNow('2027-01-02T09:59:59.000Z')
    expect((await api.post(`/loans/${id}/reviews`, 'u-bruno', { rating: 5 })).status).toBe(201)
    api.setNow(WINDOW_END)
    const res = await api.post(`/loans/${id}/reviews`, 'u-alice', { rating: 5 })
    expect(res.status).toBe(409)
    expect(errorCode(res)).toBe('INVALID_STATE')
  })

  it('refuse un non-participant (403) et un prêt inconnu (404)', async () => {
    const api = setup()
    const id = await returnedLoan(api, 'u-bruno', 'u-alice', 'i-perceuse', '2026-12-17', RETURNED_AT)
    const other = await api.post(`/loans/${id}/reviews`, 'u-chloe', { rating: 5 })
    expect(other.status).toBe(403)
    expect(errorCode(other)).toBe('FORBIDDEN')
    expect((await api.post('/loans/l-inconnu/reviews', 'u-bruno', { rating: 5 })).status).toBe(404)
  })

  it.each([
    ['note 0', { rating: 0 }],
    ['note 6', { rating: 6 }],
    ['note décimale', { rating: 4.5 }],
    ['note textuelle', { rating: '5' }],
    ['note absente', { comment: 'Bien' }],
    ['commentaire de 501 caractères', { rating: 4, comment: 'a'.repeat(501) }],
    ['commentaire non textuel', { rating: 4, comment: 12 }],
  ])('refuse %s (400 INVALID_REQUEST)', async (_label, body) => {
    const api = setup()
    const id = await returnedLoan(api, 'u-bruno', 'u-alice', 'i-perceuse', '2026-12-17', RETURNED_AT)
    const res = await api.post(`/loans/${id}/reviews`, 'u-bruno', body)
    expect(res.status).toBe(400)
    expect(errorCode(res)).toBe('INVALID_REQUEST')
  })

  it('accepte un commentaire de 500 caractères', async () => {
    const api = setup()
    const id = await returnedLoan(api, 'u-bruno', 'u-alice', 'i-perceuse', '2026-12-17', RETURNED_AT)
    const res = await api.post(`/loans/${id}/reviews`, 'u-bruno', { rating: 4, comment: 'a'.repeat(500) })
    expect(res.status).toBe(201)
  })
})

describe('visibilité des avis', () => {
  it("un avis seul reste caché, sauf pour son auteur via mine", async () => {
    const api = setup()
    const id = await returnedLoan(api, 'u-bruno', 'u-alice', 'i-perceuse', '2026-12-17', RETURNED_AT)
    await api.post(`/loans/${id}/reviews`, 'u-bruno', { rating: 5 })

    const asAuthor = await expectOk(api.get(`/loans/${id}/reviews`, 'u-bruno'))
    expect(pick(asAuthor.body, 'reviews')).toEqual([])
    expect(pick(asAuthor.body, 'mine')).toMatchObject({ authorId: 'u-bruno', rating: 5 })

    const asTarget = await expectOk(api.get(`/loans/${id}/reviews`, 'u-alice'))
    expect(asTarget.body).toEqual({ reviews: [], mine: null })

    const profile = await expectOk(api.get('/users/u-alice', 'u-chloe'))
    expect(profile.body).toMatchObject({ rating: { average: null, count: 0 }, reviews: [] })
  })

  it('les deux avis deviennent visibles quand les deux participants ont donné le leur', async () => {
    const api = setup()
    const id = await returnedLoan(api, 'u-bruno', 'u-alice', 'i-perceuse', '2026-12-17', RETURNED_AT)
    await api.post(`/loans/${id}/reviews`, 'u-bruno', { rating: 5 })
    await api.post(`/loans/${id}/reviews`, 'u-alice', { rating: 4 })
    const res = await expectOk(api.get(`/loans/${id}/reviews`, 'u-alice'))
    expect(list(res.body, 'reviews')).toHaveLength(2)
    expect(pick(res.body, 'mine', 'authorId')).toBe('u-alice')
  })

  it('un avis seul devient visible 14 jours après le retour', async () => {
    const api = setup()
    const id = await returnedLoan(api, 'u-bruno', 'u-alice', 'i-perceuse', '2026-12-17', RETURNED_AT)
    await api.post(`/loans/${id}/reviews`, 'u-bruno', { rating: 5, comment: 'Top' })

    api.setNow('2027-01-02T09:59:59.000Z')
    expect(list((await api.get(`/loans/${id}/reviews`, 'u-alice')).body, 'reviews')).toHaveLength(0)

    api.setNow(WINDOW_END)
    expect(list((await api.get(`/loans/${id}/reviews`, 'u-alice')).body, 'reviews')).toHaveLength(1)
    const profile = await expectOk(api.get('/users/u-alice', 'u-chloe'))
    expect(profile.body).toMatchObject({
      user: { id: 'u-alice' },
      rating: { average: 5, count: 1 },
      reviews: [{ authorId: 'u-bruno', comment: 'Top' }],
    })
    const item = await expectOk(api.get('/items/i-perceuse', 'u-chloe'))
    expect(pick(item.body, 'ownerRating')).toEqual({ average: 5, count: 1 })
  })

  it('GET /loans/{id}/reviews : 403 pour un non-participant, 404 pour un prêt inconnu', async () => {
    const api = setup()
    const id = await returnedLoan(api, 'u-bruno', 'u-alice', 'i-perceuse', '2026-12-17', RETURNED_AT)
    const other = await api.get(`/loans/${id}/reviews`, 'u-chloe')
    expect(other.status).toBe(403)
    expect(errorCode(other)).toBe('FORBIDDEN')
    expect((await api.get('/loans/l-inconnu/reviews', 'u-alice')).status).toBe(404)
  })
})

describe('note moyenne', () => {
  it('moyenne des avis visibles reçus, arrondie au dixième, avis récents d\'abord', async () => {
    const api = setup()
    const first = await returnedLoan(api, 'u-bruno', 'u-alice', 'i-perceuse', '2026-12-17', '2026-12-18T10:00:00.000Z')
    const second = await returnedLoan(api, 'u-chloe', 'u-alice', 'i-raclette', '2026-12-18', '2026-12-19T10:00:00.000Z')
    const third = await returnedLoan(api, 'u-bruno', 'u-alice', 'i-raclette', '2026-12-20', '2026-12-21T10:00:00.000Z')
    api.setNow('2026-12-22T10:00:00.000Z')
    await api.post(`/loans/${first}/reviews`, 'u-bruno', { rating: 5 })
    api.setNow('2026-12-22T11:00:00.000Z')
    await api.post(`/loans/${second}/reviews`, 'u-chloe', { rating: 4 })
    api.setNow('2026-12-22T12:00:00.000Z')
    await api.post(`/loans/${third}/reviews`, 'u-bruno', { rating: 4 })
    // Alice note Bruno sur le 3e prêt : ce prêt a ses deux avis, ils deviennent visibles.
    await api.post(`/loans/${third}/reviews`, 'u-alice', { rating: 1 })

    // Les avis seuls des deux premiers prêts sont encore cachés et ne comptent pas.
    const early = await expectOk(api.get('/users/u-alice', 'u-bruno'))
    expect(pick(early.body, 'rating')).toEqual({ average: 4, count: 1 })

    api.setNow('2027-01-10T10:00:00.000Z')
    const res = await expectOk(api.get('/users/u-alice', 'u-bruno'))
    expect(pick(res.body, 'rating')).toEqual({ average: 4.3, count: 3 })
    expect(list(res.body, 'reviews').map((review) => pick(review, 'loanId'))).toEqual([third, second, first])
  })

  it('GET /users/{id} : 404 pour un utilisateur inconnu', async () => {
    const api = setup()
    const res = await api.get('/users/u-inconnu', 'u-alice')
    expect(res.status).toBe(404)
    expect(errorCode(res)).toBe('NOT_FOUND')
  })
})
