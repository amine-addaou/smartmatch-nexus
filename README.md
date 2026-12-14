# SmartMatch Nexus ⚡
### Plateforme Intelligente de Recrutement Autonome, Éthique & Omnicanale

SmartMatch Nexus est une plateforme de recrutement de nouvelle génération propulsée par l'intelligence artificielle souveraine et le matching sémantique vectoriel explicable, conçue avec une stricte conformité **RGPD** et les meilleures pratiques de sécurité **OWASP**.

---

## 🌟 Points Forts & Piliers Fondateurs

1. **Matching Hybride Explicable v1.2** :
   - Combinaison de **PostgreSQL pgvector** (distance cosinus vectorielle sur embeddings 768-dim) et de critères métiers stricts (compétences obligatoires vs bonus, contrats souhaités, mobilité, télétravail, salaire).
   - Score de 0 à 100 entièrement transparent, sans effet boîte noire, avec audit détaillé des critères validés et manquants.

2. **Mode Ghost Protecteur (Anti-Biais)** :
   - Anonymisation stricte **côté serveur** de l'identité du candidat (nom, prénom, coordonnées, employeur actuel).
   - Les recruteurs évaluent le candidat sur ses compétences pures. Les coordonnées ne sont révélées qu'après accord explicite du candidat via une demande formelle.

3. **Extraction & Validation Humaine Assistée par IA** :
   - Analyse multiformat (PDF, DOCX, TXT) via LLM (`@smartmatch/ai` avec support local gratuit via **Ollama** et cloud via **Groq**).
   - Chaque champ extrait possède un indice de confiance et signale les ambiguïtés.
   - Le candidat garde la maîtrise totale et valide son profil avant toute mise en relation.

4. **Omnicanal & Autonome** :
   - Application Web & PWA moderne (Next.js 14 App Router, Vanilla CSS tokens, Glassmorphism).
   - Notifications et alertes temps réel via **Telegram Bot & Mini Apps** et **WhatsApp Cloud API**.

5. **Sécurité Maximale & Conformité RGPD** :
   - Hachage de mots de passe **Argon2id** (paramètres mémoire et parallélisme recommandés par l'OWASP).
   - Validation des fichiers téléversés par signatures magiques binaires (*magic numbers*) avec stockage hors de la racine web.
   - Registre d'audit complet, droit à la portabilité (Export JSON Art. 20) et droit à l'effacement (Art. 17).

---

## 🏗️ Architecture du Monorepo

```
Nodejs/
├── apps/
│   ├── api/                 # Serveur Fastify 5 (REST, BullMQ, WebSocket, Swagger)
│   └── web/                 # Application Next.js 14 (PWA, Espace Candidat, Espace Recruteur)
├── packages/
│   ├── database/            # Drizzle ORM, schémas PostgreSQL, pgvector & script de seed
│   ├── security/            # Argon2id, tokens sécurisés, validation magic numbers
│   ├── shared/              # Schémas Zod, types API partagés, codes d'erreurs
│   └── ai/                  # Couche d'abstraction multi-fournisseurs (Ollama, Groq)
├── infrastructure/          # Configurations PostgreSQL et scripts d'initialisation
├── docker-compose.yml       # Stack locale (PostgreSQL 16, Redis 7.4, MinIO, MailHog, Ollama)
└── .github/workflows/ci.yml # Pipeline d'intégration continue CI/CD
```

---

## 🚀 Démarrage Rapide

### Prérequis
- **Node.js** >= 20.0.0
- **pnpm** >= 9.0.0
- **Docker** & **Docker Compose**

### 1. Démarrer l'infrastructure conteneurisée
```bash
docker compose up -d
```
Les services suivants sont instantanément démarrés :
- PostgreSQL + pgvector sur `localhost:5432`
- Redis sur `localhost:6379`
- MailHog (SMTP local) sur `localhost:1025` (Interface Web sur `localhost:8025`)
- MinIO (Stockage S3) sur `localhost:9000` (Console sur `localhost:9001`)

### 2. Installer les dépendances
```bash
pnpm install
```

### 3. Initialiser la base de données & générer les données de démonstration
```bash
# Générer le schéma et injecter des utilisateurs, offres et profils de test
pnpm db:seed
```

Comptes de test pré-configurés :
- **Administrateur Plateforme** : `admin@smartmatch-nexus.com` / `AdminPassword123!`
- **Recruteur (TechNova Solutions - Gold)** : `recruteur@technova.example.com` / `AdminPassword123!`
- **Candidat (Ingénieure Fullstack Senior)** : `candidat@example.com` / `AdminPassword123!`

### 4. Lancer l'environnement de développement complet
```bash
pnpm dev
```
- **Application Web (Next.js)** : [http://localhost:3000](http://localhost:3000)
- **API Backend (Fastify)** : [http://localhost:4000](http://localhost:4000)
- **Documentation OpenAPI / Swagger** : [http://localhost:4000/api/docs](http://localhost:4000/api/docs)

---

## 🧪 Tests & Qualité de Code

Exécuter la suite complète de tests unitaires et d'intégration :
```bash
pnpm test
```

Vérifier la compilation de l'ensemble du monorepo :
```bash
pnpm build
```

---

## 📜 Licences & Crédits
Développé avec passion pour SmartMatch Nexus — La référence du recrutement autonome et responsable.
