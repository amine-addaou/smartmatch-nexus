# 🌟 SMARTMATCH NEXUS — RAPPORT TECHNIQUE & GUIDE COMPLET DES CONNEXIONS API

---

## 1. INVENTAIRE TECHNIQUE EXHAUSTIF DU PROJET

SmartMatch Nexus est une plateforme autonome de recrutement intelligent, éthique et souveraine. L'architecture est un monorepo pnpm moderne, haute performance et modulaire.

```
Nodejs (Monorepo)
├── apps/
│   ├── api/          # Backend Fastify 5 haute performance + WebSocket
│   └── web/          # Frontend Next.js 14 App Router, PWA & i18n
├── packages/
│   ├── ai/           # Connecteurs IA (OpenAI, Mistral) & Embeddings pgvector
│   ├── database/     # Drizzle ORM, PostgreSQL 16 + extension pgvector (HNSW)
│   ├── security/     # Argon2id, Chiffrement AES-256-GCM, Magic Bytes validation
│   └── shared/       # Schémas Zod, typages stricts, DTOs partagés
└── infrastructure/   # Docker Compose (Postgres+pgvector, Redis 7, MinIO S3)
```

### Ce qui est 100% développé et fonctionnel :
1. **Moteur de Matching Hybride v1.2 (`calculateMatchDetails`)** :
   - Recherche vectorielle cosinus (pgvector) + scoring de compétences pondérées + validation de mobilité géographique & télétravail.
   - Algorithme 100% explicable avec métriques détaillées.
2. **Mode Ghost & Protection des Données** :
   - Anonymisation stricte des candidats lors des phases de découverte recruteur (suppression nom, photo, coordonnées, etc.).
   - Dé-anonymisation uniquement sur consentement explicite mutuel.
3. **Sécurité Cryptographique & Fichiers** :
   - Hachage de mot de passe par **Argon2id**.
   - Tokens cryptographiques aléatoires sécurisés pour vérification d'email et réinitialisation de mot de passe.
   - Contrôle d'upload de CV par **Signatures Magiques (Magic Bytes)** pour interdire les exécutables déguisés en PDF/DOCX.
4. **Interface Web Next.js & PWA** :
   - Design System Premium "Cyber-Minimalism" (Dual Mode Dark/Light).
   - Espace Candidat, Espace Recruteur, Exploration d'Offres, Authentification.
   - Système i18n sans dépendance externe supportant **Français (FR), Anglais (EN), Espagnol (ES), Allemand (DE)**.
   - Progressive Web App avec **Service Worker (`sw.js`)**, fallback hors-ligne (`offline.html`), bannières d'installation et notifications Web Push.
5. **Assurance Qualité & Tests** :
   - Tests automatisés Vitest validés à 100% sur l'ensemble des modules (`security`, `shared`, `api`).
   - Compilation Next.js production build validée avec succès sur les 15 routes.

---

## 2. GUIDE DES SERVICES & API TIERCES À CONNECTER

Voici la liste de toutes les clés et services que vous devez configurer dans votre fichier `.env` pour activer les fonctionnalités en production.

---

### 1. Base de données PostgreSQL + pgvector
* **Rôle** : Stockage relationnel principal et indexation vectorielle des compétences & offres (recherche sémantique HNSW).
* **Où l'obtenir** :
  - **Local (Gratuit)** : Lancez le conteneur Docker fourni avec `pnpm docker:up`.
  - **Cloud Recommandé** : [Supabase](https://supabase.com) (extension vector gratuite en 1 clic) ou [Neon](https://neon.tech).
* **Variables `.env`** :
  ```env
  DATABASE_URL=postgresql://smartmatch:smartmatch_secret@localhost:5432/smartmatch_nexus
  ```
* **Comment tester** :
  ```bash
  pnpm db:push
  pnpm db:seed
  ```

---

### 2. File d'attente Redis 7 & BullMQ
* **Rôle** : Traitement asynchrone des analyses de CV, calculs de matching par lots et webhooks omnicanaux.
* **Où l'obtenir** :
  - **Local** : Déjà configuré dans le `docker-compose.yml` (`pnpm docker:up`).
  - **Cloud Recommandé** : [Upstash Redis](https://upstash.com) (offre gratuite généreuse) ou [Redis Cloud](https://redis.io).
* **Variables `.env`** :
  ```env
  REDIS_URL=redis://localhost:6379
  ```

---

### 3. OpenAI API (Extraction CV & Embeddings)
* **Rôle** : Génération des embeddings sémantiques 1536-dimensions (`text-embedding-3-small`) et extraction structurée de CV PDF/Word (`gpt-4o`).
* **Où l'obtenir** :
  1. Créez un compte sur [OpenAI Platform](https://platform.openai.com).
  2. Rendez-vous dans **API Keys** -> **Create new secret key**.
* **Variables `.env`** :
  ```env
  OPENAI_API_KEY=sk-proj-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
  OPENAI_EMBEDDING_MODEL=text-embedding-3-small
  OPENAI_CHAT_MODEL=gpt-4o
  ```

---

### 4. Mistral AI (Alternative IA Souveraine Européenne)
* **Rôle** : Alternative 100% conforme RGPD/UE pour le traitement des données sensibles de recrutement sans transfert hors UE.
* **Où l'obtenir** :
  1. Créez un compte sur [Mistral Console](https://console.mistral.ai).
  2. Créez une clé d'API dans la section **API Keys**.
* **Variables `.env`** :
  ```env
  MISTRAL_API_KEY=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
  AI_PROVIDER=openai  # ou 'mistral'
  ```

---

### 5. Service d'Email Transactionnel (Resend / SendGrid / SMTP)
* **Rôle** : Envoi des emails de bienvenue, confirmation de compte, notifications de match, invitations aux entretiens.
* **Où l'obtenir** :
  - [Resend](https://resend.com) (Recommandé, simple et rapide) ou [SendGrid](https://sendgrid.com).
* **Variables `.env`** :
  ```env
  EMAIL_PROVIDER=resend
  RESEND_API_KEY=re_xxxxxxxxxxxxxxxxxxxx
  EMAIL_FROM="SmartMatch Nexus <notifications@smartmatch-nexus.com>"
  ```

---

### 6. Stockage de Fichiers S3 / MinIO (Stockage CV & Documents)
* **Rôle** : Hébergement privé et sécurisé des CV (PDF/DOCX) téléversés par les candidats.
* **Où l'obtenir** :
  - **Local** : MinIO préconfiguré dans Docker Compose (`http://localhost:9000`).
  - **Cloud** : AWS S3, Cloudflare R2 ou Scaleway Object Storage.
* **Variables `.env`** :
  ```env
  S3_ENDPOINT=http://localhost:9000
  S3_BUCKET=smartmatch-documents
  S3_ACCESS_KEY=minioadmin
  S3_SECRET_KEY=minioadmin
  S3_REGION=us-east-1
  ```

---

### 7. WhatsApp Cloud API (Omnicanalité Mobile)
* **Rôle** : Permettre aux candidats d'interagir avec SmartMatch Nexus directement via WhatsApp (réception de nouvelles offres, validation d'entretien).
* **Où l'obtenir** :
  1. Créez un compte sur [Meta for Developers](https://developers.facebook.com).
  2. Créez une application de type **Business** et ajoutez le produit **WhatsApp**.
  3. Obtenez votre `Phone Number ID` et votre `Access Token`.
  4. Configurez l'URL Webhook vers votre domaine : `https://votre-domaine.com/api/v1/webhooks/whatsapp`.
* **Variables `.env`** :
  ```env
  WHATSAPP_API_TOKEN=EAAxxxxxxxxxxxxxxxx
  WHATSAPP_PHONE_NUMBER_ID=1234567890
  WHATSAPP_WEBHOOK_VERIFY_TOKEN=votre_jeton_secret_de_verification
  ```

---

### 8. Telegram Bot API (Omnicanalité Messagerie)
* **Rôle** : Alertes instantanées de recrutement pour candidats et recruteurs.
* **Où l'obtenir** :
  1. Ouvrez Telegram et lancez une conversation avec `@BotFather`.
  2. Envoyez la commande `/newbot` et suivez les instructions pour nommer votre robot.
  3. Copiez le token HTTP API fourni.
* **Variables `.env`** :
  ```env
  TELEGRAM_BOT_TOKEN=123456789:ABCdefGHIjklMNOpqrSTUvwxYZ
  TELEGRAM_WEBHOOK_SECRET=votre_cle_secrete_webhook
  ```

---

### 9. OAuth Réseaux Professionnels (LinkedIn & GitHub)
* **Rôle** : Connexion rapide en 1 clic et importation automatique du profil professionnel.
* **Où l'obtenir** :
  - **LinkedIn** : [LinkedIn Developer Portal](https://www.linkedin.com/developers/apps) -> Activer "Sign In with LinkedIn using OpenID Connect".
  - **GitHub** : GitHub -> Settings -> Developer settings -> OAuth Apps -> New OAuth App.
* **Variables `.env`** :
  ```env
  LINKEDIN_CLIENT_ID=xxxxxxxxxxxx
  LINKEDIN_CLIENT_SECRET=xxxxxxxxxxxx
  GITHUB_CLIENT_ID=xxxxxxxxxxxx
  GITHUB_CLIENT_SECRET=xxxxxxxxxxxx
  ```

---

### 10. Calendly / Cal.com API (Planification d'Entretiens)
* **Rôle** : Prise de rendez-vous automatique entre recruteurs et candidats dès qu'un match dépasse le seuil de compatibilité.
* **Où l'obtenir** :
  - Compte [Calendly](https://calendly.com) -> Intégrations -> API & Webhooks -> Personal Access Token.
* **Variables `.env`** :
  ```env
  CALENDLY_API_TOKEN=cal_token_xxxxxxxxxxxx
  ```

---

### 11. Stripe (Monétisation & Abonnements Recruteurs B2B)
* **Rôle** : Facturation des abonnements recruteurs (plans Starter, Growth, Enterprise) et gestion des crédits de matching.
* **Où l'obtenir** :
  - Tableau de bord [Stripe](https://dashboard.stripe.com/apikeys).
* **Variables `.env`** :
  ```env
  STRIPE_SECRET_KEY=sk_test_xxxxxxxxxxxx
  STRIPE_WEBHOOK_SECRET=whsec_xxxxxxxxxxxx
  ```

---

## 3. CHECKLIST RAPIDE POUR DÉMARRER EN DÉVELOPPEMENT LOCAL

Pour exécuter immédiatement la plateforme sur votre machine :

1. **Lancer les conteneurs d'infrastructure (Postgres + pgvector, Redis, MinIO)** :
   ```bash
   pnpm docker:up
   ```
2. **Appliquer les migrations et insérer les données d'essai** :
   ```bash
   pnpm db:push
   pnpm db:seed
   ```
3. **Lancer simultanément le Backend Fastify et le Frontend Next.js** :
   ```bash
   pnpm dev
   ```
4. **Accéder aux interfaces** :
   - Application Web & PWA : `http://localhost:3000`
   - API REST & Documentation Swagger : `http://localhost:3001/documentation`
   - MinIO Console : `http://localhost:9001` (user: `minioadmin`, pass: `minioadmin`)

---
SmartMatch Nexus est prêt pour la production.
