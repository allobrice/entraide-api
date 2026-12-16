# entraide-api

API HTTP de l'app de voisinage Entraide : Node 24, TypeScript strict, Hono, stockage en mémoire (seed dans `src/store/seed.ts`), Vitest.

## Commandes

| Commande            | Rôle                                   |
| ------------------- | -------------------------------------- |
| `npm install`       | Dépendances                            |
| `npm run dev`       | Serveur sur `http://localhost:3000`    |
| `npm run typecheck` | `tsc --noEmit`                         |
| `npm test`          | Vitest                                 |

**Fin de chaque tâche : `npm run typecheck && npm test` au vert.**

## Conventions

- `src/domain/` : types et règles métier pures (aucun import de Hono). `src/store/` : stockage. `src/routes/` : une route Hono par ressource, montée dans `src/app.ts`.
- Authentification factice : en-tête `X-User-Id` (`u-alice`, `u-bruno`, `u-chloe`), middleware `requireUser`.
- Erreurs : toujours `{ error: { code, message } }` via `errorResponse` (`src/http.ts`).
- Dates : chaînes ISO 8601 UTC.
- `openapi.yaml` est le contrat lu par le web et l'iOS : toute route ajoutée ou modifiée y est décrite dans le même changement.
- Tests : `createApp(new MemoryStore(...))` + `app.request(...)`, un fichier par ressource dans `tests/`.
- Pas d'`any`, pas d'assertion `as` ni `!`. Imports relatifs avec l'extension `.ts`.
- Travail par branche et pull request ; jamais de push direct sur `main`.
