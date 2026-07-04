# D3 — Modal de souscription "Investir" — 2026-07-04

## Contexte
`IMPLEMENTATION_STRATEGY.md` Epic D. `POST /investments` existait déjà mais sans aucune validation métier côté serveur — n'importe quel montant, n'importe quel rôle, n'importe quel statut de deal était accepté.

## Ce qui a changé

**Backend** (`apps/api/src/investments/`) :
- `@Roles(UserRole.PE_INVESTOR)` + `RolesGuard` sur `POST /investments`.
- `amount` : `@Min(10000)` + `@IsNumber({ maxDecimalPlaces: 2 })` (évite la troncature silencieuse de fractions de centime).
- **Transaction avec verrou de ligne** (`SELECT ... FOR UPDATE`) : vérifie que le deal est `OPEN`, que `amount >= deal.minTicket` (règle par deal, distincte du plancher global 10 000€), incrémente `raisedAmount`, rejette (409) si `raisedAmount + amount > targetAmount`, clôture automatiquement le deal (`status: CLOSED`) si la capacité est atteinte exactement.

**Frontend** :
- `investmentsApi.create({ dealId, amount })` avec une classe `ApiError` propageant le status HTTP.
- `InvestModal.tsx` : validation client (montant, multiples de 1000, plafond), messages d'erreur différenciés par code (403/400/409), état de chargement/succès.
- CTA "Investir" de `/pe/[id]` activé, garde de connexion (ouvre `AuthModal` si non connecté plutôt que d'envoyer une requête vouée à un 401).

## Décisions techniques
- **Verrou `FOR UPDATE` plutôt qu'un simple read-then-write** : un flux financier ne peut pas se permettre une fenêtre de course où deux souscriptions simultanées dépasseraient la capacité d'un deal. Le verrou de ligne Postgres, dans une transaction Prisma interactive, sérialise les créations concurrentes sur le même deal — ferme la race condition plutôt que de la réduire.
- **`deal.minTicket` vérifié séparément du plancher DTO (10 000€)** : ce sont deux règles distinctes — le plancher global protège contre les tickets dérisoires sur n'importe quel deal, `minTicket` est une règle par deal qui peut être plus stricte.
- **Idempotence serveur non implémentée** (ex: header `Idempotency-Key`) : identifiée en revue comme un vrai manque pour un flux financier, mais acceptée comme dette documentée pour cette itération pré-intégration paiement (pas de Stripe branché — pas de double-débit réel possible, "juste" un double engagement contractuel enregistré, risque jugé acceptable à ce stade).
- **Q&A et engagement contractuel réel (signature, paiement)** restent hors scope : ce modal enregistre une intention/engagement en base, pas une transaction financière effective.

## Comment tester
```bash
cd apps/api && npx jest --config ./test/jest-e2e.json investments   # 10/10
```
Manuel : sur `/pe/[id]` d'un deal ouvert, cliquer "Investir" → montant < 10 000€ rejeté côté client, montant valide → succès si le deal a de la capacité.

## Écarts avec les specs / limitations connues
- **Pas d'idempotence serveur** — un retry réseau ou une double soumission API directe (hors UI, qui bloque déjà le double-clic) peut créer deux investissements identiques. Backlog.
- **Verrou `FOR UPDATE` en `READ COMMITTED`** (isolation par défaut Postgres) : suffisant pour fermer la race condition sur ce cas précis (une seule ligne deal verrouillée par transaction), mais pas un verrou global du système — acceptable pour ce volume.
- Pas de contrôle de KYC de l'investisseur avant souscription (D4, reporté).

## Suite
- D4 : flow KYC investisseur (actuellement aucun contrôle de vérification avant souscription).
- D5 : téléchargement des documents deal.
- Envisager un `Idempotency-Key` avant l'intégration d'un vrai moyen de paiement.
