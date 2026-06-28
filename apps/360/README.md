# ImmoVision360 — Visite Virtuelle IA

Tour virtuel 360° propulsé par IA pour biens immobiliers de prestige. Stack React Three Fiber + NestJS + Ollama.

## Lancement rapide (Docker)

```bash
docker compose up --build
```

| Service | URL |
|---------|-----|
| Tour virtuel | http://localhost:3002 |
| API NestJS | http://localhost:3001 |
| Ollama LLM | http://localhost:11434 |

> Au premier lancement, `ollama-init` télécharge automatiquement les modèles (~14 GB). Démarrage complet en 5–15 min selon la connexion.

## Lancement en développement

```bash
# Terminal 1 — API
cd apps/api && npm run start:dev

# Terminal 2 — App 360
cd apps/360 && npm run dev

# Ollama (service système)
brew services start ollama
```

## Architecture

```
apps/
├── api/          # NestJS — port 3001
│   ├── src/ai/   # ARIA chat (Ollama)
│   ├── src/tours/ # GET /tours/listing/:id
│   └── prisma/   # Supabase PostgreSQL
└── 360/          # Next.js 15 — port 3002
    └── src/
        ├── app/page.tsx          # Composant principal
        ├── components/tour/
        │   └── PanoCanvas.tsx    # Sphère 3D (R3F)
        └── types/tour.ts         # Types partagés
```

## Variables d'environnement

Copier `apps/api/.env.example` → `apps/api/.env` et renseigner :

```env
DATABASE_URL=          # Supabase PostgreSQL (pgbouncer)
DIRECT_URL=            # Supabase PostgreSQL (direct)
JWT_SECRET=            # Secret JWT
SUPABASE_URL=          # URL projet Supabase
SUPABASE_ANON_KEY=     # Clé anon Supabase
SUPABASE_SERVICE_ROLE_KEY= # Clé service Supabase
OLLAMA_URL=            # http://localhost:11434 (ou http://ollama:11434 en Docker)
OLLAMA_MODEL=          # qwen2:latest | llama3:latest | deepseek-r1:7b
```

## Modèles IA disponibles

| Modèle | Taille | Usage |
|--------|--------|-------|
| `qwen2:latest` | 4.4 GB | Défaut — réponses rapides |
| `llama3:latest` | 4.7 GB | Alternatif Meta |
| `deepseek-r1:7b` | 4.7 GB | Raisonnement approfondi |

Changer de modèle via `OLLAMA_MODEL` dans `.env`.

## Fonctionnalités

- **Panorama 360°** — 5 pièces navigables via React Three Fiber
- **ARIA** — Guide IA contextuel (Ollama local, aucune donnée envoyée en cloud)
- **Hotspots** — Marqueurs 3D avec info investissement
- **Mini-map** — Navigation rapide entre pièces
- **Plan du bien** — Modal SVG interactif (touche F)
- **Tour automatique** — Présentation guidée chronométrée
- **Stats temps réel** — Prix, €/m², score IA depuis Supabase
