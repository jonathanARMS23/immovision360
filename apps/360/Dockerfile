# ── Stage 1: Build ──────────────────────────────────────
FROM node:22-alpine AS builder
WORKDIR /app

COPY package*.json ./
# `npm install` (et non `npm ci`) : contrairement à apps/api et apps/web,
# apps/360 n'a PAS de package-lock.json local tracké — c'est un membre du
# workspace npm racine qui s'appuie sur le lock racine. Générer un lock
# standalone ici créerait une 3ᵉ source de vérité sujette à dériver du lock
# racine. On garde donc npm install. Voir docs/features/docker-compose-full-stack.md.
RUN npm install

COPY . .

ARG NEXT_PUBLIC_API_URL=http://localhost:3001
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL

RUN npm run build

# ── Stage 2: Production ──────────────────────────────────
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3002

COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

EXPOSE 3002
CMD ["node", "server.js"]
