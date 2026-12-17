import { describe, expect, it } from 'vitest'
import { errorCode, expectOk, list, pick, requestLoan, setup, text } from './helpers.ts'

// Horloge figée au 2026-12-17 10:00 UTC. Alice possède i-perceuse et i-raclette,
// Bruno i-tondeuse, Chloé i-tente et i-poussette.

describe('POST /items/{id}/loans', () => {
  it('crée une demande requested avec tous les champs du contrat', async () => {
    const api = setup()
    const res = await api.post('/items/i-perceuse/loans', 'u-bruno', {
      startDate: '2026-12-18',
      endDate: '2026-12-20',
      message: 'Pour monter une étagère',
    })
    expect(res.status).toBe(201)
    expect(pick(res.body, 'loan')).toEqual({
      id: expect.any(String),
      itemId: 'i-perceuse',
      lenderId: 'u-alice',
      borrowerId: 'u-bruno',
      startDate: '2026-12-18',
      endDate: '2026-12-20',
      message: 'Pour monter une étagère',
      refusalReason: null,
      status: 'requested',
      overdue: false,
      extension: null,
      createdAt: '2026-12-17T10:00:00.000Z',
      handedOverAt: null,
      returnedAt: null,
    })
  })

  it("accepte startDate = aujourd'hui, un prêt de 14 jours et un message absent", async () => {
    const api = setup()
    const res = await api.post('/items/i-perceuse/loans', 'u-bruno', {
      startDate: '2026-12-17',
      endDate: '2026-12-31',
    })
    expect(res.status).toBe(201)
    expect(pick(res.body, 'loan', 'message')).toBeNull()
  })

  it('exige X-User-Id (401)', async () => {
    const api = setup()
    const res = await api.post('/items/i-perceuse/loans', undefined, { startDate: '2026-12-18', endDate: '2026-12-19' })
    expect(res.status).toBe(401)
    expect(errorCode(res)).toBe('UNAUTHENTICATED')
  })

  it('renvoie 404 pour un objet inconnu', async () => {
    const api = setup()
    const res = await api.post('/items/i-inconnu/loans', 'u-bruno', { startDate: '2026-12-18', endDate: '2026-12-19' })
    expect(res.status).toBe(404)
    expect(errorCode(res)).toBe('NOT_FOUND')
  })

  it('refuse une demande sur son propre objet (403 FORBIDDEN)', async () => {
    const api = setup()
    const res = await api.post('/items/i-perceuse/loans', 'u-alice', { startDate: '2026-12-18', endDate: '2026-12-19' })
    expect(res.status).toBe(403)
    expect(errorCode(res)).toBe('FORBIDDEN')
  })

  it.each([
    ['startDate passée', { startDate: '2026-12-16', endDate: '2026-12-18' }],
    ['endDate avant startDate', { startDate: '2026-12-20', endDate: '2026-12-19' }],
    ['écart de 15 jours', { startDate: '2026-12-18', endDate: '2027-01-02' }],
    ['date mal formée', { startDate: '18/12/2026', endDate: '2026-12-19' }],
    ['date inexistante', { startDate: '2026-02-30', endDate: '2026-03-01' }],
    ['endDate absente', { startDate: '2026-12-18' }],
    ['message non textuel', { startDate: '2026-12-18', endDate: '2026-12-19', message: 42 }],
    ['corps non JSON', '{pas du json'],
  ])('refuse %s (400 INVALID_REQUEST)', async (_label, body) => {
    const api = setup()
    const res = await api.post('/items/i-perceuse/loans', 'u-bruno', body)
    expect(res.status).toBe(400)
    expect(errorCode(res)).toBe('INVALID_REQUEST')
  })

  it('refuse des dates qui chevauchent un prêt accepted (409 CONFLICT)', async () => {
    const api = setup()
    const id = await requestLoan(api, 'u-bruno', 'i-perceuse', '2026-12-18', '2026-12-20')
    await expectOk(api.post(`/loans/${id}/accept`, 'u-alice'))
    const res = await api.post('/items/i-perceuse/loans', 'u-chloe', { startDate: '2026-12-20', endDate: '2026-12-22' })
    expect(res.status).toBe(409)
    expect(errorCode(res)).toBe('CONFLICT')
    const after = await api.post('/items/i-perceuse/loans', 'u-chloe', { startDate: '2026-12-21', endDate: '2026-12-22' })
    expect(after.status).toBe(201)
  })

  it('refuse des dates qui chevauchent un prêt handed_over (409 CONFLICT)', async () => {
    const api = setup()
    const id = await requestLoan(api, 'u-bruno', 'i-perceuse', '2026-12-17', '2026-12-20')
    await expectOk(api.post(`/loans/${id}/accept`, 'u-alice'))
    await expectOk(api.post(`/loans/${id}/hand-over`, 'u-alice'))
    const res = await api.post('/items/i-perceuse/loans', 'u-chloe', { startDate: '2026-12-19', endDate: '2026-12-21' })
    expect(res.status).toBe(409)
    expect(errorCode(res)).toBe('CONFLICT')
  })

  it('laisse coexister des demandes requested qui se chevauchent', async () => {
    const api = setup()
    await requestLoan(api, 'u-bruno', 'i-perceuse', '2026-12-18', '2026-12-20')
    const res = await api.post('/items/i-perceuse/loans', 'u-chloe', { startDate: '2026-12-19', endDate: '2026-12-21' })
    expect(res.status).toBe(201)
  })
})

describe('POST /loans/{id}/accept', () => {
  it('accepte et refuse automatiquement les demandes qui chevauchent', async () => {
    const api = setup()
    const accepted = await requestLoan(api, 'u-bruno', 'i-perceuse', '2026-12-18', '2026-12-20')
    const overlapping = await requestLoan(api, 'u-chloe', 'i-perceuse', '2026-12-20', '2026-12-22')
    const disjoint = await requestLoan(api, 'u-chloe', 'i-perceuse', '2026-12-21', '2026-12-22')
    const otherItem = await requestLoan(api, 'u-chloe', 'i-raclette', '2026-12-18', '2026-12-20')

    const res = await expectOk(api.post(`/loans/${accepted}/accept`, 'u-alice'))
    expect(pick(res.body, 'loan', 'status')).toBe('accepted')

    const refused = await api.get(`/loans/${overlapping}`, 'u-chloe')
    expect(pick(refused.body, 'loan')).toMatchObject({
      status: 'refused',
      refusalReason: 'Objet déjà prêté sur ces dates',
    })
    expect(pick((await api.get(`/loans/${disjoint}`, 'u-chloe')).body, 'loan', 'status')).toBe('requested')
    expect(pick((await api.get(`/loans/${otherItem}`, 'u-chloe')).body, 'loan', 'status')).toBe('requested')
  })

  it("refuse l'emprunteur et un non-participant (403), un prêt inconnu (404)", async () => {
    const api = setup()
    const id = await requestLoan(api, 'u-bruno', 'i-perceuse', '2026-12-18', '2026-12-20')
    const byBorrower = await api.post(`/loans/${id}/accept`, 'u-bruno')
    expect(byBorrower.status).toBe(403)
    expect(errorCode(byBorrower)).toBe('FORBIDDEN')
    const byOther = await api.post(`/loans/${id}/accept`, 'u-chloe')
    expect(byOther.status).toBe(403)
    expect(errorCode(byOther)).toBe('FORBIDDEN')
    const unknown = await api.post('/loans/l-inconnu/accept', 'u-alice')
    expect(unknown.status).toBe(404)
    expect(errorCode(unknown)).toBe('NOT_FOUND')
  })

  it('refuse un prêt déjà accepté (409 INVALID_STATE)', async () => {
    const api = setup()
    const id = await requestLoan(api, 'u-bruno', 'i-perceuse', '2026-12-18', '2026-12-20')
    await expectOk(api.post(`/loans/${id}/accept`, 'u-alice'))
    const res = await api.post(`/loans/${id}/accept`, 'u-alice')
    expect(res.status).toBe(409)
    expect(errorCode(res)).toBe('INVALID_STATE')
  })
})

describe('POST /loans/{id}/refuse', () => {
  it('refuse avec un motif', async () => {
    const api = setup()
    const id = await requestLoan(api, 'u-bruno', 'i-perceuse', '2026-12-18', '2026-12-20')
    const res = await expectOk(api.post(`/loans/${id}/refuse`, 'u-alice', { reason: 'Je pars avec' }))
    expect(pick(res.body, 'loan')).toMatchObject({ status: 'refused', refusalReason: 'Je pars avec' })
  })

  it('refuse sans corps : refusalReason null', async () => {
    const api = setup()
    const id = await requestLoan(api, 'u-bruno', 'i-perceuse', '2026-12-18', '2026-12-20')
    const res = await expectOk(api.post(`/loans/${id}/refuse`, 'u-alice'))
    expect(pick(res.body, 'loan')).toMatchObject({ status: 'refused', refusalReason: null })
  })

  it('400 sur un motif non textuel, 403 pour l\'emprunteur, 409 après acceptation', async () => {
    const api = setup()
    const id = await requestLoan(api, 'u-bruno', 'i-perceuse', '2026-12-18', '2026-12-20')
    const invalid = await api.post(`/loans/${id}/refuse`, 'u-alice', { reason: 3 })
    expect(invalid.status).toBe(400)
    expect(errorCode(invalid)).toBe('INVALID_REQUEST')
    expect((await api.post(`/loans/${id}/refuse`, 'u-bruno')).status).toBe(403)
    await expectOk(api.post(`/loans/${id}/accept`, 'u-alice'))
    const late = await api.post(`/loans/${id}/refuse`, 'u-alice')
    expect(late.status).toBe(409)
    expect(errorCode(late)).toBe('INVALID_STATE')
  })
})

describe('POST /loans/{id}/cancel', () => {
  it("annule depuis requested puis depuis accepted (emprunteur)", async () => {
    const api = setup()
    const requested = await requestLoan(api, 'u-bruno', 'i-perceuse', '2026-12-18', '2026-12-20')
    const res = await expectOk(api.post(`/loans/${requested}/cancel`, 'u-bruno'))
    expect(pick(res.body, 'loan', 'status')).toBe('cancelled')

    const accepted = await requestLoan(api, 'u-bruno', 'i-perceuse', '2026-12-22', '2026-12-23')
    await expectOk(api.post(`/loans/${accepted}/accept`, 'u-alice'))
    const res2 = await expectOk(api.post(`/loans/${accepted}/cancel`, 'u-bruno'))
    expect(pick(res2.body, 'loan', 'status')).toBe('cancelled')
  })

  it('refuse le prêteur (403) et un prêt remis (409 INVALID_STATE)', async () => {
    const api = setup()
    const id = await requestLoan(api, 'u-bruno', 'i-perceuse', '2026-12-17', '2026-12-20')
    const byLender = await api.post(`/loans/${id}/cancel`, 'u-alice')
    expect(byLender.status).toBe(403)
    expect(errorCode(byLender)).toBe('FORBIDDEN')
    await expectOk(api.post(`/loans/${id}/accept`, 'u-alice'))
    await expectOk(api.post(`/loans/${id}/hand-over`, 'u-alice'))
    const res = await api.post(`/loans/${id}/cancel`, 'u-bruno')
    expect(res.status).toBe(409)
    expect(errorCode(res)).toBe('INVALID_STATE')
  })
})

describe('POST /loans/{id}/hand-over et /return', () => {
  it('remet à partir de startDate puis enregistre le retour', async () => {
    const api = setup()
    const id = await requestLoan(api, 'u-bruno', 'i-perceuse', '2026-12-18', '2026-12-20')
    await expectOk(api.post(`/loans/${id}/accept`, 'u-alice'))

    const early = await api.post(`/loans/${id}/hand-over`, 'u-alice')
    expect(early.status).toBe(409)
    expect(errorCode(early)).toBe('INVALID_STATE')

    api.setNow('2026-12-18T08:00:00.000Z')
    const handed = await expectOk(api.post(`/loans/${id}/hand-over`, 'u-alice'))
    expect(pick(handed.body, 'loan')).toMatchObject({
      status: 'handed_over',
      handedOverAt: '2026-12-18T08:00:00.000Z',
    })

    api.setNow('2026-12-20T17:00:00.000Z')
    const returned = await expectOk(api.post(`/loans/${id}/return`, 'u-alice'))
    expect(pick(returned.body, 'loan')).toMatchObject({
      status: 'returned',
      returnedAt: '2026-12-20T17:00:00.000Z',
    })
  })

  it("refuse l'emprunteur (403) et les mauvais états (409 INVALID_STATE)", async () => {
    const api = setup()
    const id = await requestLoan(api, 'u-bruno', 'i-perceuse', '2026-12-17', '2026-12-20')
    const notAccepted = await api.post(`/loans/${id}/hand-over`, 'u-alice')
    expect(notAccepted.status).toBe(409)
    expect(errorCode(notAccepted)).toBe('INVALID_STATE')
    const notHanded = await api.post(`/loans/${id}/return`, 'u-alice')
    expect(notHanded.status).toBe(409)
    expect(errorCode(notHanded)).toBe('INVALID_STATE')
    await expectOk(api.post(`/loans/${id}/accept`, 'u-alice'))
    expect((await api.post(`/loans/${id}/hand-over`, 'u-bruno')).status).toBe(403)
    expect((await api.post(`/loans/${id}/hand-over`, 'u-chloe')).status).toBe(403)
    await expectOk(api.post(`/loans/${id}/hand-over`, 'u-alice'))
    const byBorrower = await api.post(`/loans/${id}/return`, 'u-bruno')
    expect(byBorrower.status).toBe(403)
    expect(errorCode(byBorrower)).toBe('FORBIDDEN')
  })
})

describe('overdue', () => {
  it("vaut true pour un prêt remis dont endDate est passée, false sinon", async () => {
    const api = setup()
    const id = await requestLoan(api, 'u-bruno', 'i-perceuse', '2026-12-17', '2026-12-20')
    await expectOk(api.post(`/loans/${id}/accept`, 'u-alice'))
    await expectOk(api.post(`/loans/${id}/hand-over`, 'u-alice'))

    api.setNow('2026-12-20T23:59:00.000Z')
    expect(pick((await api.get(`/loans/${id}`, 'u-bruno')).body, 'loan', 'overdue')).toBe(false)

    api.setNow('2026-12-21T00:00:00.000Z')
    expect(pick((await api.get(`/loans/${id}`, 'u-bruno')).body, 'loan', 'overdue')).toBe(true)

    await expectOk(api.post(`/loans/${id}/return`, 'u-alice'))
    expect(pick((await api.get(`/loans/${id}`, 'u-bruno')).body, 'loan', 'overdue')).toBe(false)
  })

  it("reste false pour un prêt accepté non remis après endDate", async () => {
    const api = setup()
    const id = await requestLoan(api, 'u-bruno', 'i-perceuse', '2026-12-17', '2026-12-18')
    await expectOk(api.post(`/loans/${id}/accept`, 'u-alice'))
    api.setNow('2026-12-25T10:00:00.000Z')
    expect(pick((await api.get(`/loans/${id}`, 'u-bruno')).body, 'loan', 'overdue')).toBe(false)
  })
})

describe('GET /loans', () => {
  it('400 si role est absent ou invalide', async () => {
    const api = setup()
    for (const path of ['/loans', '/loans?role=owner']) {
      const res = await api.get(path, 'u-alice')
      expect(res.status).toBe(400)
      expect(errorCode(res)).toBe('INVALID_REQUEST')
    }
  })

  it('liste par rôle, retards d\'abord puis createdAt décroissant', async () => {
    const api = setup()
    const late = await requestLoan(api, 'u-bruno', 'i-perceuse', '2026-12-17', '2026-12-18')
    await expectOk(api.post(`/loans/${late}/accept`, 'u-alice'))
    await expectOk(api.post(`/loans/${late}/hand-over`, 'u-alice'))
    api.setNow('2026-12-17T11:00:00.000Z')
    const second = await requestLoan(api, 'u-chloe', 'i-raclette', '2026-12-20', '2026-12-21')
    api.setNow('2026-12-17T12:00:00.000Z')
    const third = await requestLoan(api, 'u-bruno', 'i-raclette', '2026-12-22', '2026-12-23')
    const mine = await requestLoan(api, 'u-alice', 'i-tente', '2026-12-22', '2026-12-23')

    api.setNow('2026-12-19T09:00:00.000Z')
    const lender = await expectOk(api.get('/loans?role=lender', 'u-alice'))
    expect(list(lender.body, 'loans').map((loan) => pick(loan, 'id'))).toEqual([late, third, second])
    expect(pick(lender.body, 'loans', 0, 'overdue')).toBe(true)

    const borrower = await expectOk(api.get('/loans?role=borrower', 'u-alice'))
    expect(list(borrower.body, 'loans').map((loan) => pick(loan, 'id'))).toEqual([mine])

    const bruno = await expectOk(api.get('/loans?role=borrower', 'u-bruno'))
    expect(list(bruno.body, 'loans').map((loan) => pick(loan, 'id'))).toEqual([late, third])
  })
})

describe('GET /loans/{id}', () => {
  it('renvoie le prêt, l\'objet et les participants', async () => {
    const api = setup()
    const id = await requestLoan(api, 'u-bruno', 'i-perceuse', '2026-12-18', '2026-12-20')
    const res = await expectOk(api.get(`/loans/${id}`, 'u-alice'))
    expect(res.body).toMatchObject({
      loan: { id, status: 'requested' },
      item: { id: 'i-perceuse' },
      lender: { id: 'u-alice' },
      borrower: { id: 'u-bruno' },
    })
  })

  it('404 pour un non-participant ou un prêt inconnu', async () => {
    const api = setup()
    const id = await requestLoan(api, 'u-bruno', 'i-perceuse', '2026-12-18', '2026-12-20')
    const other = await api.get(`/loans/${id}`, 'u-chloe')
    expect(other.status).toBe(404)
    expect(errorCode(other)).toBe('NOT_FOUND')
    expect((await api.get('/loans/l-inconnu', 'u-alice')).status).toBe(404)
  })
})

describe('prolongation', () => {
  async function handedOver(api: ReturnType<typeof setup>): Promise<string> {
    const id = await requestLoan(api, 'u-bruno', 'i-perceuse', '2026-12-17', '2026-12-20')
    await expectOk(api.post(`/loans/${id}/accept`, 'u-alice'))
    await expectOk(api.post(`/loans/${id}/hand-over`, 'u-alice'))
    return id
  }

  it("demande +7 jours, une seule fois, jusqu'au jour endDate inclus", async () => {
    const api = setup()
    const id = await handedOver(api)
    api.setNow('2026-12-20T20:00:00.000Z')
    const res = await expectOk(api.post(`/loans/${id}/extension`, 'u-bruno'))
    expect(pick(res.body, 'loan')).toMatchObject({
      endDate: '2026-12-20',
      extension: { status: 'requested', newEndDate: '2026-12-27', requestedAt: '2026-12-20T20:00:00.000Z' },
    })
    const again = await api.post(`/loans/${id}/extension`, 'u-bruno')
    expect(again.status).toBe(409)
    expect(errorCode(again)).toBe('INVALID_STATE')
  })

  it('refuse après endDate (409 INVALID_STATE), le prêteur (403), un prêt non remis (409)', async () => {
    const api = setup()
    const id = await handedOver(api)
    expect((await api.post(`/loans/${id}/extension`, 'u-alice')).status).toBe(403)
    api.setNow('2026-12-21T00:00:00.000Z')
    const late = await api.post(`/loans/${id}/extension`, 'u-bruno')
    expect(late.status).toBe(409)
    expect(errorCode(late)).toBe('INVALID_STATE')

    const accepted = await requestLoan(api, 'u-bruno', 'i-raclette', '2026-12-22', '2026-12-23')
    await expectOk(api.post(`/loans/${accepted}/accept`, 'u-alice'))
    const notHanded = await api.post(`/loans/${accepted}/extension`, 'u-bruno')
    expect(notHanded.status).toBe(409)
    expect(errorCode(notHanded)).toBe('INVALID_STATE')
  })

  it('409 CONFLICT si la prolongation chevauche un prêt accepté', async () => {
    const api = setup()
    const id = await handedOver(api)
    const next = await requestLoan(api, 'u-chloe', 'i-perceuse', '2026-12-25', '2026-12-26')
    await expectOk(api.post(`/loans/${next}/accept`, 'u-alice'))
    const res = await api.post(`/loans/${id}/extension`, 'u-bruno')
    expect(res.status).toBe(409)
    expect(errorCode(res)).toBe('CONFLICT')
  })

  it('le prêteur accepte : endDate prend newEndDate', async () => {
    const api = setup()
    const id = await handedOver(api)
    await expectOk(api.post(`/loans/${id}/extension`, 'u-bruno'))
    expect((await api.post(`/loans/${id}/extension/accept`, 'u-bruno')).status).toBe(403)
    const res = await expectOk(api.post(`/loans/${id}/extension/accept`, 'u-alice'))
    expect(pick(res.body, 'loan')).toMatchObject({
      endDate: '2026-12-27',
      extension: { status: 'accepted', newEndDate: '2026-12-27' },
    })
    const again = await api.post(`/loans/${id}/extension/accept`, 'u-alice')
    expect(again.status).toBe(409)
    expect(errorCode(again)).toBe('INVALID_STATE')
  })

  it('le prêteur refuse : endDate inchangée', async () => {
    const api = setup()
    const id = await handedOver(api)
    const none = await api.post(`/loans/${id}/extension/refuse`, 'u-alice')
    expect(none.status).toBe(409)
    expect(errorCode(none)).toBe('INVALID_STATE')
    await expectOk(api.post(`/loans/${id}/extension`, 'u-bruno'))
    const res = await expectOk(api.post(`/loans/${id}/extension/refuse`, 'u-alice'))
    expect(pick(res.body, 'loan')).toMatchObject({ endDate: '2026-12-20', extension: { status: 'refused' } })
  })

  it('une prolongation acceptée compte dans overdue', async () => {
    const api = setup()
    const id = await handedOver(api)
    await expectOk(api.post(`/loans/${id}/extension`, 'u-bruno'))
    await expectOk(api.post(`/loans/${id}/extension/accept`, 'u-alice'))
    api.setNow('2026-12-24T10:00:00.000Z')
    expect(text((await api.get(`/loans/${id}`, 'u-bruno')).body, 'loan', 'endDate')).toBe('2026-12-27')
    expect(pick((await api.get(`/loans/${id}`, 'u-bruno')).body, 'loan', 'overdue')).toBe(false)
  })
})

describe('chevauchement vérifié à l\'acceptation (décision #35)', () => {
  // Bruno a la perceuse du 17 au 20/12 ; Chloé la demande du 25 au 26/12.
  async function scenario(api: ReturnType<typeof setup>) {
    const bruno = await requestLoan(api, 'u-bruno', 'i-perceuse', '2026-12-17', '2026-12-20')
    await expectOk(api.post(`/loans/${bruno}/accept`, 'u-alice'))
    await expectOk(api.post(`/loans/${bruno}/hand-over`, 'u-alice'))
    const chloe = await requestLoan(api, 'u-chloe', 'i-perceuse', '2026-12-25', '2026-12-26')
    return { bruno, chloe }
  }

  it("409 CONFLICT sur l'acceptation d'une demande qui chevauche une prolongation acceptée", async () => {
    const api = setup()
    const { bruno, chloe } = await scenario(api)
    const other = await requestLoan(api, 'u-chloe', 'i-perceuse', '2026-12-26', '2026-12-28')
    await expectOk(api.post(`/loans/${bruno}/extension`, 'u-bruno'))
    await expectOk(api.post(`/loans/${bruno}/extension/accept`, 'u-alice'))

    const res = await api.post(`/loans/${chloe}/accept`, 'u-alice')
    expect(res.status).toBe(409)
    expect(errorCode(res)).toBe('CONFLICT')
    const after = await api.get(`/loans/${chloe}`, 'u-chloe')
    expect(pick(after.body, 'loan')).toMatchObject({ status: 'requested', refusalReason: null })
    // Aucune autre demande n'est refusée automatiquement.
    expect(pick((await api.get(`/loans/${other}`, 'u-chloe')).body, 'loan', 'status')).toBe('requested')
  })

  it("409 CONFLICT sur l'acceptation d'une prolongation qui chevauche un prêt accepté", async () => {
    const api = setup()
    const { bruno, chloe } = await scenario(api)
    await expectOk(api.post(`/loans/${bruno}/extension`, 'u-bruno'))
    await expectOk(api.post(`/loans/${chloe}/accept`, 'u-alice'))

    const res = await api.post(`/loans/${bruno}/extension/accept`, 'u-alice')
    expect(res.status).toBe(409)
    expect(errorCode(res)).toBe('CONFLICT')
    const after = await api.get(`/loans/${bruno}`, 'u-bruno')
    expect(pick(after.body, 'loan')).toMatchObject({
      status: 'handed_over',
      endDate: '2026-12-20',
      extension: { status: 'requested', newEndDate: '2026-12-27' },
    })
  })

  it('garde les autres codes avant le chevauchement : 403 puis 409 INVALID_STATE', async () => {
    const api = setup()
    const { bruno, chloe } = await scenario(api)
    await expectOk(api.post(`/loans/${bruno}/extension`, 'u-bruno'))
    await expectOk(api.post(`/loans/${bruno}/extension/accept`, 'u-alice'))
    const byBorrower = await api.post(`/loans/${chloe}/accept`, 'u-chloe')
    expect(byBorrower.status).toBe(403)
    expect(errorCode(byBorrower)).toBe('FORBIDDEN')
    await expectOk(api.post(`/loans/${chloe}/cancel`, 'u-chloe'))
    const cancelled = await api.post(`/loans/${chloe}/accept`, 'u-alice')
    expect(cancelled.status).toBe(409)
    expect(errorCode(cancelled)).toBe('INVALID_STATE')
  })

  it('accepte une prolongation dont la période touche un prêt accepté le lendemain de newEndDate', async () => {
    const api = setup()
    const bruno = await requestLoan(api, 'u-bruno', 'i-perceuse', '2026-12-17', '2026-12-20')
    await expectOk(api.post(`/loans/${bruno}/accept`, 'u-alice'))
    await expectOk(api.post(`/loans/${bruno}/hand-over`, 'u-alice'))
    await expectOk(api.post(`/loans/${bruno}/extension`, 'u-bruno'))
    const chloe = await requestLoan(api, 'u-chloe', 'i-perceuse', '2026-12-28', '2026-12-29')
    await expectOk(api.post(`/loans/${chloe}/accept`, 'u-alice'))
    const res = await expectOk(api.post(`/loans/${bruno}/extension/accept`, 'u-alice'))
    expect(pick(res.body, 'loan', 'endDate')).toBe('2026-12-27')
  })
})
