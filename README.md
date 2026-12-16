# entraide-api

API de l'app de voisinage **Entraide** (projet de démonstration) : utilisateurs et catalogue d'objets partagés entre voisins.

```sh
npm install
npm run dev        # http://localhost:3000
curl -H 'X-User-Id: u-alice' http://localhost:3000/items
```

Contrat : [`openapi.yaml`](openapi.yaml). Conventions : [`CLAUDE.md`](CLAUDE.md).
