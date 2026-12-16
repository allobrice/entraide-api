export type UserId = string
export type ItemId = string

export interface User {
  id: UserId
  displayName: string
  neighborhood: string
}

export type ItemCategory = 'tools' | 'garden' | 'kitchen' | 'leisure' | 'kids'

export interface Item {
  id: ItemId
  ownerId: UserId
  title: string
  description: string
  category: ItemCategory
  /** Date de mise en ligne, ISO 8601 UTC. */
  createdAt: string
}
