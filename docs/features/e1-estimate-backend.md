# E1 — Estimation publique `/estimate` (backend)

## Contexte
`IMPLEMENTATION_STRATEGY.md` Epic E1 : page publique de lead-gen, style Zestimate.
Sans compte : l'internaute saisit adresse + caractéristiques → estimation IA
instantanée (fourchette) → capture email/téléphone en échange du rapport
détaillé, transmise comme lead aux agents.

Le moteur d'estimation de B5 (`MarketAnalysisService`) opère sur un `Listing`
existant. E1 n'a **pas de listing** : juste une saisie ad hoc (ville, type,
surface, pièces, état). Cette tâche extrait la partie calcul en méthode
réutilisable et ajoute les endpoints publics + la capture de lead.

Backend uniquement. Le frontend suivra ; **E1 n'est pas coché** dans ROADMAP /
IMPLEMENTATION_STRATEGY.

## Ce qui a changé
Migration Prisma `20260706055344_contact_request_estimate_lead` :
- `ContactRequest.listingId` → **nullable** (un lead d'estimation n'est rattaché
  à aucun bien). Rétro-compatible : contacts/offres existants gardent leur valeur.
- nouvel enum `LeadSource { CONTACT, OFFER, ESTIMATE }` + colonne
  `source LeadSource @default(CONTACT)` (rétro-compat) + index `@@index([source])`.
- colonne `metadata Json?` (contexte du lead d'estimation).

Fichiers créés :
- `apps/api/src/ai/estimate.service.ts` — `EstimateService` (estimation + lead).
- `apps/api/src/ai/dto/estimate.dto.ts` — `EstimateDto`, `EstimateLeadDto`.
- `apps/api/src/ai/estimate.service.spec.ts` — 3 specs unitaires.
- `apps/api/test/estimate.e2e-spec.ts` — 5 specs e2e.

Fichiers modifiés :
- `apps/api/src/ai/market-analysis.service.ts` — helpers `findComparables` /
  `neighborhoodStats` / `estimatePrice` / `aiAdjustedMidpoint` **paramétrés**
  (ville/type/surface au lieu d'un `Listing`) ; nouvelle méthode publique
  `estimateAdHoc(input)`. **Sortie de `analyze()` (B5) inchangée.**
- `apps/api/src/ai/ai.module.ts` — déclare/exporte `EstimateService`.
- `apps/api/src/ai/ai.controller.ts` — endpoints `POST /ai/estimate` et
  `POST /ai/estimate/lead` (publics, rate-limités).

## Endpoints (publics, sans auth)
### `POST /ai/estimate` — estimation instantanée (200, sans PII)
Body (`EstimateDto`) :
```jsonc
{ "city": "Paris", "postalCode": "75011", "address": "12 rue…",
  "type": "SALE", "surface": 75, "rooms": 3, "condition": "GOOD" }
```
Réponse (`AdHocEstimate`) :
```jsonc
{
  "estimate": { "low": 850000, "mid": 1000000, "high": 1150000,
                "confidence": 0.7, "model": "heuristic" },
  "pricePerM2": 10000,
  "comparablesCount": 3,
  "neighborhoodAvgPricePerM2": 10000,
  "condition": "GOOD",
  "conditionFactor": 1.0,
  "basedOn": "comparables",         // "comparables" | "neighborhood" | "insufficient"
  "disclaimer": "Estimation indicative…",
  "generatedAt": "2026-07-06T…Z"
}
```
Rate limit : **10 req/min** par tracker (IP/utilisateur, `UserThrottlerGuard`).

### `POST /ai/estimate/lead` — capture de lead (201)
Body (`EstimateLeadDto`) = `EstimateDto` + `name`, `email`, `phone?`.
- L'estimation est **recalculée côté serveur** (source de vérité, pas de
  confiance au client).
- Persiste un `ContactRequest` : `source = ESTIMATE`, `listingId = null`,
  `message` = résumé lisible, `metadata` = `{ input, estimate }`.
Réponse : `{ leadId, status, estimate }`.
Rate limit : **5 req/min** (écriture, plus strict que l'estimation seule).

## Heuristiques (réutilisent B5, documentées)
- **Comparables** : même ville, même type, hors DRAFT, surface ±30 %, triés par
  proximité de prix/m², 3 max (identique à B5).
- **Estimation** : médiane prix/m² des comparables × surface. Si aucun comparable
  → **moyenne prix/m² du quartier** × surface (`basedOn: 'neighborhood'`). Si
  aucune donnée → `basedOn: 'insufficient'`, confiance plafonnée à 0,3.
- **Facteur d'état** (appliqué à toute la fourchette) : NEW ×1.08 · RENOVATED
  ×1.04 · GOOD ×1.00 · TO_REFRESH ×0.95 · TO_RENOVATE ×0.85. Hypothèses
  indicatives (les comparables reflètent un état moyen).
- **Ollama** : ajustement borné dans [low, high] via `AiService.chat`, fallback
  heuristique si injoignable (identique à B5). Ollama confirmé injoignable en
  dev → mocké en test.

## Comment tester
```bash
cd apps/api
npm run test        # unit : estimate.service.spec.ts (3) + market-analysis (16, dont estimateAdHoc)
npm run test:e2e    # e2e : estimate.e2e-spec.ts (5)
# manuel :
curl -X POST http://localhost:3001/ai/estimate \
  -H 'Content-Type: application/json' \
  -d '{"city":"Paris","surface":75,"rooms":3,"condition":"GOOD"}' | jq
```

## Note d'intégration (blocage concurrent rencontré)
Au moment des tests, le WIP F3 (monitoring) avait introduit dans `app.module.ts`
un import `SentryModule`/`SentryGlobalFilter` depuis `@sentry/nestjs`, qui casse
le chargement du module (ces exports sont dans `@sentry/nestjs/setup` en v10.63).
Cela faisait échouer TOUS les e2e (qui importent `AppModule`). Résolu par
`npm install` (deps déclarées mais non installées) + correction de l'import vers
`@sentry/nestjs/setup`. À coordonner avec l'agent F3 (fichier partagé).

## Écarts avec les specs / limitations connues
- **Pas de géocodage serveur** : la ville/code postal sont fournis par le
  frontend (Mapbox autocomplete). `address` n'est stocké qu'à titre indicatif.
- **`basedOn: 'insufficient'`** : pour une ville sans aucune donnée en base,
  l'estimation vaut 0 avec confiance basse — le frontend doit inviter à laisser
  ses coordonnées plutôt qu'afficher un prix. La capture de lead reste possible.
- **Facteur d'état** : hypothèses fixes, non calibrées sur données réelles.
- **Rate limiting** : par tracker (IP hors auth). Un pool d'IP partagées (NAT)
  partage donc le quota — acceptable pour de la lead-gen publique.

## Suite
- Frontend E1 : page `/estimate` (form + Mapbox autocomplete + affichage
  fourchette + capture lead) — autre agent.
- Réutilisation par C3 (assistant publication, étape prix) via `POST /ai/estimate`
  (cf. tasks #24/#25).
- Optionnel : calibrer les facteurs d'état, dashboard agent des leads ESTIMATE
  (`GET /agent/leads`, backlog #21) en filtrant `source = ESTIMATE`.
