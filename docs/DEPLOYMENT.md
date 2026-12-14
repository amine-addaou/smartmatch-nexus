# SmartMatch Nexus — Guide de Déploiement Production (Vercel + Backend Persistant)

## Architecture recommandée

SmartMatch Nexus est un monorepo pnpm séparant clairement :

1. **Frontend Web (`apps/web`) — Déployable sur Vercel**
   - Next.js App Router, PWA et interface utilisateur complète.
   - Proxy API intégré dans `apps/web/next.config.mjs` (`API_URL` ou `NEXT_PUBLIC_API_URL`) afin de relayer `/api/v1/*` vers votre backend sans exposer de secrets côté navigateur.
   - Configuration Vercel incluse dans `apps/web/vercel.json`.

2. **Backend API & Workers (`apps/api`) — Hébergement Node.js persistant**
   - Fastify 5, routes REST, Hub Temps Réel WebSocket (`/ws`) + SSE (`/api/v1/realtime/stream`), files BullMQ et moteur d'automatisation Outbox.
   - **Important** : Ne pas déployer `apps/api` en fonctions serverless éphémères (Vercel Serverless), car les connexions WebSocket persistantes (`/ws`), BullMQ et le stockage local de documents exigent un processus Node.js persistant (ex. Render, Railway, Fly.io ou Docker VPS).

3. **Base de données & Cache**
   - **PostgreSQL 16 + pgvector** (`infrastructure/postgres/init/01_extensions.sql`, migrations Drizzle dans `packages/database/drizzle`).
   - **Redis** pour les files BullMQ (`cv-processing`, `match-computation`) — avec repli automatique in-process si Redis est absent en dev.

---

## Déploiement du Frontend sur Vercel

1. Dans Vercel, importez ce dépôt et définissez **Root Directory** = `apps/web`.
2. Vérifiez que `apps/web/vercel.json` est détecté (il compile `@smartmatch/shared` puis `@smartmatch/web` depuis la racine du monorepo).
3. Ajoutez les variables d'environnement dans Vercel :
   - `API_URL=https://votre-backend-api.exemple.com` (privée, utilisée par les rewrites Next.js côté serveur)
   - `NEXT_PUBLIC_API_URL=https://votre-backend-api.exemple.com` (optionnelle pour WebSocket direct `/ws`)
4. Aucun secret `GROQ_API_KEY`, `GEMINI_API_KEY`, `DATABASE_URL` ou `SESSION_SECRET` ne doit être configuré sur Vercel frontend.

---

## Variables d'environnement Backend (`apps/api`)

Consultez `.env.example` à la racine :

- `DATABASE_URL` (PostgreSQL 16 avec extension `vector`)
- `REDIS_URL` (optionnel en dev, recommandé en production)
- `SESSION_SECRET` (minimum 32 caractères aléatoires)
- `CORS_ORIGINS` (inclure l'URL exacte de votre site Vercel, ex. `https://smartmatch-nexus.vercel.app`)
- `FRONTEND_URL` (URL publique du frontend)
- `AI_PROVIDER` (`groq` | `gemini` | `ollama`)
- `GROQ_API_KEY` / `GEMINI_API_KEY` (uniquement côté backend)

---

## Limites connues du mode 100% gratuit

- **Fournisseurs IA gratuits (Groq, Google Gemini Free Tier, Pollinations)** : soumis aux quotas RPM/RPD de chaque fournisseur ; le `ProviderManager` bascule automatiquement vers le fournisseur suivant puis vers une analyse déterministe sans jamais bloquer l'application.
- **Recherche Web DuckDuckGo / Agrégateur d'offres** : soumis à la disponibilité des sources publiques tierces et à la limitation anti-abus réseau.
- **Hébergement public** : si le mode développement local est gratuit, l'hébergement public d'une base PostgreSQL pgvector, Redis et d'un conteneur Node.js persistant dépend des limites du plan gratuit de l'hébergeur choisi (Render, Neon, Supabase, Upstash, Vercel Hobby).

---

## Checklist de sécurité pré-production

- [ ] Rotation des clés API si elles ont déjà circulé hors de votre environnement local.
- [ ] Génération d'un `SESSION_SECRET` fort unique en production (`openssl rand -hex 32`).
- [ ] Exécution de `pnpm --filter @smartmatch/database migrate` avant démarrage de l'API.
- [ ] Vérification de `CORS_ORIGINS` avec uniquement les origines HTTPS autorisées.
- [ ] Activation du stockage S3/MinIO privé en production plutôt que le disque local éphémère.
