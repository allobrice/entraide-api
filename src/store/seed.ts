import type { Item, User } from '../domain/types.ts'

export const seedUsers: readonly User[] = [
  { id: 'u-alice', displayName: 'Alice', neighborhood: 'Croix-Rousse' },
  { id: 'u-bruno', displayName: 'Bruno', neighborhood: 'Croix-Rousse' },
  { id: 'u-chloe', displayName: 'Chloé', neighborhood: 'Guillotière' },
]

export const seedItems: readonly Item[] = [
  {
    id: 'i-perceuse',
    ownerId: 'u-alice',
    title: 'Perceuse-visseuse',
    description: 'Avec deux batteries et un coffret de mèches bois et métal.',
    category: 'tools',
    createdAt: '2026-11-02T09:00:00.000Z',
  },
  {
    id: 'i-tondeuse',
    ownerId: 'u-bruno',
    title: 'Tondeuse électrique',
    description: 'Coupe 38 cm, idéale pour un petit jardin.',
    category: 'garden',
    createdAt: '2026-11-05T14:30:00.000Z',
  },
  {
    id: 'i-raclette',
    ownerId: 'u-alice',
    title: 'Appareil à raclette',
    description: 'Huit poêlons, pour huit personnes.',
    category: 'kitchen',
    createdAt: '2026-11-10T18:15:00.000Z',
  },
  {
    id: 'i-tente',
    ownerId: 'u-chloe',
    title: 'Tente 4 places',
    description: 'Montage rapide, double toit.',
    category: 'leisure',
    createdAt: '2026-11-12T08:45:00.000Z',
  },
  {
    id: 'i-poussette',
    ownerId: 'u-chloe',
    title: 'Poussette canne',
    description: 'Légère, pliage en une main.',
    category: 'kids',
    createdAt: '2026-11-20T11:00:00.000Z',
  },
]
