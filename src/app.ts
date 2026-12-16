import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { requireUser, type AuthEnv } from './auth.ts'
import { itemRoutes } from './routes/items.ts'
import { MemoryStore } from './store/memoryStore.ts'

export function createApp(store: MemoryStore = new MemoryStore()) {
  const app = new Hono<AuthEnv>()

  app.use('*', cors({ origin: '*', allowHeaders: ['Content-Type', 'X-User-Id'] }))

  app.get('/health', (c) => c.json({ status: 'ok' }))

  app.use('/users/*', requireUser(store))
  app.get('/users/me', (c) => c.json({ user: c.get('user') }))

  app.use('/items/*', requireUser(store))
  app.use('/items', requireUser(store))
  app.route('/items', itemRoutes(store))

  return app
}
