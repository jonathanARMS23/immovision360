# #21 — `GET /agent/leads` + KPIs leads du dashboard agent

## Contexte
Le dashboard agent `/agent` (C2) affichait 3 KPIs adossés à des données réelles
(annonces actives, brouillons, vues cumulées) mais **omettait** volontairement
« Leads reçus » et « Taux de réponse » faute d'endpoint agrégeant les leads
(règle « aucune fausse donnée »). Cette tâche crée l'endpoint backend et débloque
les 2 KPIs + une table des leads.

## Backend — `GET /agent/leads`
RBAC **AGENT|ADMIN** (module agent existant). Rattachement : un lead
(`ContactRequest`) appartient à l'agent si `listing.ownerId = agent`.

Réponse :
```jsonc
{
  "data": [
    { "id": "…", "name": "…", "email": "…", "phone": null,
      "source": "CONTACT|OFFER|ESTIMATE", "status": "NEW|CONTACTED|CONVERTED|CLOSED",
      "offerAmount": 480000, "createdAt": "…", "listing": { "id": "…", "title": "…" } }
  ],
  "meta": { "total": 12, "page": 1, "limit": 20, "totalPages": 1 },
  "stats": {
    "total": 12,
    "byStatus": { "NEW": 5, "CONTACTED": 4, "CONVERTED": 2, "CLOSED": 1 },
    "bySource": { "CONTACT": 8, "OFFER": 4, "ESTIMATE": 0 },
    "responseRatePct": 58.3
  }
}
```

Fichiers :
- `apps/api/src/agent/agent.service.ts` — `AgentService.getLeads(agentId, page, limit)`.
- `apps/api/src/agent/dto/agent-leads-query.dto.ts` — pagination `page`/`limit`.
- `apps/api/src/agent/agent.controller.ts` — endpoint (guards + `@Roles`).
- `apps/api/src/agent/agent.module.ts` — provider `AgentService`.

### Définition du taux de réponse
`responseRatePct = (leads non-NEW / total) × 100`. Un lead reste `NEW` tant que
l'agent ne l'a pas pris en charge ; dès qu'il passe `CONTACTED`/`CONVERTED`/
`CLOSED` il est compté comme « répondu ». `0` si aucun lead.

### Performance
Agrégats calculés **en base** (`prisma.contactRequest.groupBy` sur `status` puis
`source`, + `count`), pas en ramenant tous les leads. La liste paginée est une
requête séparée (`findMany` avec `select` restreint + `listing {id,title}`).

### Leads d'estimation (E1) non attribués
Les leads `source = ESTIMATE` (page publique `/ai/estimate`, `listingId = null`)
ne sont rattachés à **aucune** annonce, donc à aucun agent : ils n'apparaissent
pas dans `/agent/leads` (`bySource.ESTIMATE = 0` pour un agent). C'est cohérent
avec le rattachement par propriété d'annonce ; leur routing éventuel vers un agent
est hors scope de #21.

## Frontend — `/agent`
- `agentApi.getLeads()` ajouté à `apps/web/src/lib/api.ts` (+ types `AgentLead`,
  `AgentLeadsStats`, `AgentLeadsResponse`, `LeadStatus`, `LeadSource`).
- 2 KPIs débloqués : **Leads reçus** (`stats.total`) et **Taux de réponse**
  (`stats.responseRatePct` en %). Grille passée à 5 colonnes en `lg`.
- Nouvelle section **« Mes leads »** : table (contact nom/email, bien, source,
  statut badgé, date). `EmptyState` (`illustration="search"`) si aucun lead.
- Chargement dérivé (pas de `setState` synchrone dans l'effet) → conforme au lint
  bloquant.

## Comment tester
```bash
cd apps/api && npm test         # agent.service.spec (5)
cd apps/api && npm run test:e2e # agent-leads.e2e (4 : 401/403/agrégats+isolation/2e agent)
cd apps/web && npm test         # app/agent/__tests__/page.test.tsx (11)
# manuel : se connecter AGENT → /agent → KPIs « Leads reçus »/« Taux de réponse »
# + table des leads (ou empty state).
```

## Écarts / limitations connues
- Pagination exposée par l'API (`meta`) mais le front charge la 1ʳᵉ page (20
  leads) sans pagination UI — suffisant pour le dashboard ; à étendre si besoin.
- Pas de mutation de statut de lead depuis le dashboard (lecture seule) — un
  `PATCH /agent/leads/:id/status` serait la suite naturelle pour faire évoluer le
  taux de réponse depuis l'UI.
- Leads ESTIMATE non attribués (cf. ci-dessus).

## Suite
- Éventuel `PATCH` de statut de lead + pagination UI.
- Routing des leads ESTIMATE vers un agent (attribution géographique/secteur).
