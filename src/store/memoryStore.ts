import type { Item, ItemCategory, ItemId, User, UserId } from '../domain/types.ts'
import { seedItems, seedUsers } from './seed.ts'

/** Stockage en mémoire : réinitialisé à chaque démarrage (et à chaque test). */
export class MemoryStore {
  private readonly users = new Map<UserId, User>()
  private readonly items = new Map<ItemId, Item>()

  constructor(users: readonly User[] = seedUsers, items: readonly Item[] = seedItems) {
    for (const user of users) this.users.set(user.id, { ...user })
    for (const item of items) this.items.set(item.id, { ...item })
  }

  findUser(id: UserId): User | undefined {
    return this.users.get(id)
  }

  findItem(id: ItemId): Item | undefined {
    return this.items.get(id)
  }

  listItems(filter: { category?: ItemCategory } = {}): Item[] {
    return [...this.items.values()]
      .filter((item) => filter.category === undefined || item.category === filter.category)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }
}
