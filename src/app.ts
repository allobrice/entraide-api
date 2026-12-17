import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { requireUser, type AuthEnv } from './auth.ts'
import { systemClock, type Clock } from './clock.ts'
import { itemRoutes } from './routes/items.ts'
import { loanRoutes } from './routes/loans.ts'
import { userRoutes } from './routes/users.ts'
import { MemoryStore } from './store/memoryStore.ts'

export function createApp(store: MemoryStore = new MemoryStore(), clock: Clock = systemClock) {
  const app = new Hono<AuthEnv>()

  app.use('*', cors({ origin: '*', allowHeaders: ['Content-Type', 'X-User-Id'] }))

  app.get('/health', (c) => c.json({ status: 'ok' }))

  app.use('/users/*', requireUser(store))
  app.route('/users', userRoutes(store, clock))

  app.use('/items/*', requireUser(store))
  app.use('/items', requireUser(store))
  app.route('/items', itemRoutes(store, clock))

  app.use('/loans/*', requireUser(store))
  app.use('/loans', requireUser(store))
  app.route('/loans', loanRoutes(store, clock))

  return app
}
