# Changelog — ImmoVision360

## [1.2.0] — 2026-06-28 · Docker & IA

### Added
- `docker-compose.yml` — orchestration complète 4 services (ollama, ollama-init, api, tour360)
- `apps/api/Dockerfile` — build multi-stage NestJS (builder → runner)
- `apps/360/Dockerfile` — build multi-stage Next.js standalone
- `docker/ollama-init.sh` — pull automatique des modèles au premier démarrage
- `.dockerignore` pour `api` et `360`
- Healthcheck Ollama via `ollama list` (pas de curl dans l'image officielle)
- Volume Docker `immovision-ollama-models` — modèles persistants entre redémarrages

### Changed
- `NEXT_PUBLIC_API_URL` branché sur variable d'environnement (était hardcodé `localhost:3001`)
- `ARIA_API` dérivé de `API_BASE` (plus de duplication)
- Timeout Ollama porté à 120s (cold start modèles 4–5 GB)
- Timeout frontend aligné à 125s

### Fixed
- Healthcheck Docker : `curl` absent de l'image `ollama/ollama` → remplacé par `ollama list`
- Port conflit Ollama launchd : `brew services stop ollama` avant Docker

---

## [1.1.0] — 2026-06-27 · ARIA Chat & Modèles LLM

### Added
- `GET /ai/chat` — endpoint NestJS connecté à Ollama
- Support modèles : `qwen2:latest`, `llama3:latest`, `deepseek-r1:7b`
- `localFallback` supprimé — erreur propre `ARIA_UNAVAILABLE` quand Ollama indisponible
- Bulle d'erreur typée (`"error"`) avec style rouge dans le chat ARIA
- `extractNavigation()` — détection d'intention de navigation dans les messages

### Fixed
- Modèle défaut `qwen2.5:7b` → `qwen2:latest` (seul modèle installé)
- Blobs Ollama corrompus — `ollama rm` + re-pull forcé
- Serveur Ollama bloqué (bad state) — redémarrage via `brew services`
- Timeout 503 : cold start modèle > 30s → timeout porté à 120s

---

## [1.0.0] — 2026-06-26 · ImmoVision360 MVP

### Added — Frontend (apps/360)

#### Panorama 3D
- `PanoCanvas.tsx` — sphère inversée React Three Fiber avec `useTexture` (drei)
- Navigation entre 5 pièces avec transition fondu
- Prop `roomUrls?: string[]` — URLs Supabase ou fallback local
- `DEFAULT_ROOM_URLS` exporté pour les tests
- Rotation automatique configurable (`autoRotate`)

#### UI Overlay
- `#top-nav` — barre de navigation fixe avec logo IV, titre et adresse depuis l'API
- `#room-bar` — pills de navigation pièces (bottom center)
- `#mini-map` — liste verticale des pièces (bottom left)
- `#angle-ind` — indicateur d'orientation (bottom right)
- `#hs-detail` — panneau détail hotspot avec actions
- `#fp-modal` — modal plan de bien SVG interactif (touche F)
- `#ai-panel` — panneau ARIA complet (chat, suggestions, stats)

#### Hotspots 3D
- Anneau 64px or avec animation pulse
- Core 20px avec glow
- Label texte au survol
- Distinction visuelle nav (flèche) vs info (point)

#### CSS Design System
- Tokens oklch : ivoire chaud, or champagne profond, charbon
- Police display Cormorant Garamond
- Responsive : panel masqué < 1024px

### Added — Backend (apps/api)

#### Module Tours
- `ToursModule` / `ToursController` / `ToursService`
- `GET /tours/listing/:listingId` — tour complet avec rooms et hotspots
- Cast `Prisma.JsonValue → HotspotPosition` via `as unknown as`
- Cast `Decimal → Number` pour price et surfaceM2

#### Fixtures Supabase
- Listing L7 : Penthouse Trocadéro · Paris 16e · 280m² · 6.2M€ · aiScore 9.4
- Tour `TOUR360_ID` : type VirtualTour, status PUBLISHED
- 5 Rooms avec `panoramaUrl` Supabase Storage
- 11 Hotspots avec positions lon/lat réelles et `linkedRoomId` navigation

#### Stockage Supabase
- Bucket `panoramas` (public) créé
- 5 panoramas JPG uploadés via API Storage

#### Corrections pre-existantes
- `investments.service.ts` : userId→investorId, irr→expectedIrr, status string, Decimal→Number
- `listings.service.ts` : surface→surfaceM2, cast DTO
- `search.service.ts` : aiScore→aiDealScore sur Deal
- `deals.service.ts` : cast DTO `as unknown as`

### Added — Types TypeScript
- `src/types/tour.ts` — interfaces `TourData`, `RoomData`, `HotspotData`, `HotspotPosition`
- Zero `any` : `useLoader(TextureLoader)` → `useTexture()` (drei typé)
- `HotspotDetail` interface dans page.tsx

### Fixed — TypeScript
- `CreateSessionDto` : `interface` → `class` (emitDecoratorMetadata)
- `visitorProfile` : `InputJsonValue` cast
- Dual `@types/three` : `useTexture` drei élimine le conflit de types
