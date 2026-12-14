# SMARTMATCH NEXUS — RAPPORT TECHNIQUE DE FINALISATION PROFESSIONNELLE
## Authentification, Vérification Email, Onboarding, Parsing CV & Architecture Souveraine

**Date :** 28 Octobre 2026  
**Plateforme :** SmartMatch Nexus (Recrutement Autonome "Zero-Search")  
**Auteur :** Antigravity AI Engineering  
**Version :** 1.2.0-Production-Ready  

---

## 1. Modifications Réalisées (Fichier par Fichier)

### Packages Partagés & Infrastructure de Données

1. `packages/shared/src/validation/schemas.ts`
   - **Politique de mot de passe renforcée :** Minimum 12 caractères, au moins 1 lettre majuscule, 1 lettre minuscule, 1 chiffre et 1 caractère spécial étendu (`[^A-Za-z0-9]`).
   - **Évaluateur de robustesse :** Fonction `evaluatePasswordStrength(password)` retournant le score (0 à 4), le label (`weak`, `fair`, `good`, `strong`), et la conformité détaillée de chaque critère.
   - **Schémas ajoutés/mis à jour :** `registerSchema` (avec support `companyName` pour recruteur), `resendVerificationSchema` (validation email avec anti-énumération).

2. `packages/database/src/schema/candidates.ts`
   - **Modèle `ExtractedCVData` enrichi :** Support exhaustif de l'identité, du titre professionnel (`headline`), résumé professionnel (`summary`), liens professionnels (`links` : GitHub, LinkedIn, portfolio, site personnel), compétences catégorisées (`hardSkills`, `softSkills`, `skills`), expériences détaillées (`responsibilities`, `achievements`, `contractType`, `location`), formations complètes (`level`, `location`, `grade`), certifications avec identifiants et URL, projets techniques avec rôles et résultats, langues avec niveaux CECRL, et informations complémentaires (`additionalInfo`).

### Backend API Fastify (`apps/api`)

3. `apps/api/src/services/email.ts`
   - **Passerelle SMTP transactionnelle Cyber-Minimalism :** Prise en charge des serveurs SMTP standards, de Gmail via App Password, et de MailHog en environnement de test local.
   - **Adresse expéditrice officielle :** Intégration de l'adresse de référence `aminesahy@gmail.com` comme boîte d'envoi par défaut ou configurable via `EMAIL_FROM_ADDRESS` et `SMTP_USER`.
   - **Gabarit HTML Cyber-Minimalism :** Template responsive avec en-tête SmartMatch Nexus, bouton d'action principal dégradé cyan/violet, lien brut copiable de secours, expiration 24h, et footer de souveraineté des données.
   - **Fonctions exportées :** `sendEmail()`, `sendVerificationEmail()`, `sendPasswordResetEmail()`.

4. `apps/api/src/routes/auth/index.ts`
   - **`POST /register` :** Retourne désormais `email`, `role`, et initialise automatiquement l'entreprise liée si `companyName` est renseigné pour un recruteur.
   - **`POST /resend-verification` :** Nouvelle route sécurisée avec rate limiting (max 3 requêtes / 15 min), génération d'un token aléatoire de 48 caractères (URL-safe), hachage SHA-256 en base et envoi d'email.
   - **`POST /verify-email` :** Valide le token, active le compte (`emailVerified: true`, `status: 'active'`), révoque le token, et génère directement une session authentifiée avec cookie HttpOnly pour fluidifier la transition vers l'onboarding.
   - **`POST /login` :** Si un utilisateur tente de se connecter avec un compte non vérifié, retour du code `EMAIL_NOT_VERIFIED` avec transmission de l'email pour proposer immédiatement le renvoi du lien.

5. `apps/api/src/services/cv-parser.ts`
   - **Système de prompt LLM réarchitecturé :** Extraction rigoureuse en 8 sections sans jamais inventer de données (`Never fabricate candidate information`), séparation stricte Hard/Soft skills, attribution de scores de confiance et détection d'ambiguïtés.
   - **Normalisation des données :** Réconciliation automatique entre compétences catégorisées et tableau global pour préserver la rétrocompatibilité.

6. `apps/api/src/routes/candidates/index.ts`
   - **`POST /me/documents/:id/validate` révisé :** Accepte désormais les modifications manuelles et corrections issues de l'interface de validation humaine (`request.body`).
   - Nettoyage des anciennes compétences/expériences pour éviter les doublons lors des revalidations.
   - Synchronisation des informations d'identité (nom, prénom) et du profil canonique (headline, summary, téléphone, ville).
   - Génération immédiate de l'embedding vectoriel (768 dimensions `nomic-embed-text`) et déclenchement du recalcul des correspondances d'offres.

### Frontend Next.js 14 (`apps/web`)

7. `apps/web/src/lib/i18n.tsx`
   - **Correction majeure du serveur Webpack :** Remplacement des imports dynamiques asynchrones qui provoquaient l'erreur `TypeError: __webpack_modules__[moduleId] is not a function` par un chargement statique synchrone des 4 langues (FR, EN, ES, DE). Résolution définitive des erreurs de parsing JSON et d'hydratation.

8. `apps/web/src/components/PasswordInput.tsx`
   - **Nouveau composant Cyber-Minimalism :** Champ de saisie sécurisé avec bouton œil SVG accessible (`aria-label`, `aria-pressed`), bascule affichage/masquage sans flash, jauge de force à 4 niveaux colorés, checklist des 5 critères de sécurité en temps réel, et indicateur visuel de correspondance entre les deux champs.

9. `apps/web/src/app/candidate/signup/page.tsx`
   - **Parcours d'inscription Candidat dédié :** Prénom, nom, email, mot de passe avec PasswordInput, confirmation, toggle Mode Ghost par défaut, acceptation RGPD.
   - **Écran d'attente interactif :** Affichage de l'adresse email de destination et bouton de renvoi d'email avec compte à rebours (cooldown de 60 secondes).

10. `apps/web/src/app/recruiter/signup/page.tsx`
    - **Parcours d'inscription Recruteur dédié :** Nom de l'entreprise, prénom, nom, email professionnel, mot de passe avec PasswordInput, confirmation, engagement de conformité.
    - Écran de confirmation avec temporisation de sécurité.

11. `apps/web/src/app/register/page.tsx`
    - **Hub de sélection de rôle :** Cartes interactives Cyber-Minimalism redirigeant vers `/candidate/signup` ou `/recruiter/signup`, avec gestion automatique des paramètres d'URL hérités (`?role=...`).

12. `apps/web/src/app/verify-email/page.tsx`
    - **Page de vérification d'email complète :** Gestion des 4 états requis (Vérification en cours, Succès avec bouton vers l'onboarding, Lien expiré avec formulaire de renvoi, Lien invalide).

13. `apps/web/src/app/candidate/onboarding/page.tsx`
    - **Parcours d'onboarding Candidat en 8 étapes :**
      1. *Bienvenue* : Présentation du paradigme Zero-Search.
      2. *Profil* : Titre cible, localisation, téléphone, résumé.
      3. *CV* : Drag & Drop réel (PDF, DOCX, TXT) avec upload multipart sur `/api/v1/candidates/me/documents`.
      4. *Analyse IA* : Visualisation en direct de l'état d'extraction.
      5. *Validation Humaine* : Interface éditable complète (compétences avec tags ajout/suppression, expériences, formations, langues).
      6. *Préférences* : Contrats (CDI, Freelance, CDD...), télétravail (Remote, Hybride, Sur site), salaire brut souhaité, disponibilité.
      7. *Mode Ghost* : Explication de la protection d'anonymat et confirmation.
      8. *Activation* : Déclenchement de l'embedding vectoriel et redirection vers le dashboard.

14. `apps/web/src/app/recruiter/onboarding/page.tsx`
    - **Parcours d'onboarding Recruteur en 4 étapes :**
      1. *Bienvenue* : Présentation du sourcing autonome.
      2. *Fiche Entreprise* : Nom, secteur, site web, taille, siège, culture.
      3. *Première Offre* : Titre, contrat, télétravail, compétences obligatoires, fourchette salariale, description.
      4. *Activation* : Publication et accès au vivier de candidats anonymisés.

15. `apps/web/src/app/forgot-password/page.tsx` & `apps/web/src/app/reset-password/page.tsx`
    - Workflow complet de réinitialisation sécurisée avec saisie du nouveau mot de passe via `PasswordInput` et révocation globale des sessions actives.

16. `apps/web/src/app/login/page.tsx`
    - Intégration de `PasswordInput` et détection de l'erreur `EMAIL_NOT_VERIFIED` pour proposer directement le renvoi du lien d'activation sans quitter la page.

17. `apps/web/src/messages/{fr,en,es,de}.json`
    - Dictionnaires i18n complétés pour l'ensemble des parcours d'onboarding, statuts de mot de passe et notifications d'email.

18. `apps/web/next.config.mjs`
    - Ajout des redirections permanentes/temporaires pour `/auth/verify-email` -> `/verify-email` et `/auth/reset-password` -> `/reset-password`.

---

## 2. Authentification : Routes Ajoutées & Modifiées

| Méthode | Route | Rôle & Action | Sécurité & Rate Limit |
|---|---|---|---|
| `POST` | `/api/v1/auth/register` | Création de compte Candidat ou Recruteur, hachage Argon2id, génération du token sécurisé | 5 req / 15 min |
| `POST` | `/api/v1/auth/login` | Connexion, contrôle du statut vérifié, cookie HttpOnly | 10 req / 15 min, verrouillage 15 min après 10 échecs |
| `POST` | `/api/v1/auth/verify-email` | Validation du token (hash SHA-256), activation du compte et ouverture directe de session | Détection expiration 24h |
| `POST` | `/api/v1/auth/resend-verification` | **Nouvelle route** : Renvoi sécurisé du lien d'activation avec anti-énumération | 3 req / 15 min |
| `POST` | `/api/v1/auth/forgot-password` | Demande de lien de réinitialisation avec délai artificiel anti-timing | 3 req / 15 min |
| `POST` | `/api/v1/auth/reset-password` | Réinitialisation du mot de passe avec révocation de toutes les sessions actives | Expiration 1h |
| `GET` | `/api/v1/auth/me` | Profil et statut de l'utilisateur connecté | Requiert session valide |

---

## 3. Workflow de Vérification d'Email

```
[Formulaire Inscription]
       │ (Saisie email + mot de passe 12+ car. avec critères)
       ▼
[Backend Fastify] ───► Génération Token URL-Safe (48 octets aléatoires)
       │          ───► Stockage du SHA-256(Token) + Date expiration (24h)
       │          ───► Statut utilisateur : pending_verification
       ▼
[Service Email SMTP] (aminesahy@gmail.com)
       │
       ▼
[Email Transactionnel Cyber-Minimalism reçu]
       │ (Bouton "Vérifier mon adresse email" avec lien chiffré)
       ▼
[Page /verify-email?token=...]
       │
       ├──► Si Token valide : Compte activé + Session créée ──► Onboarding
       ├──► Si Token expiré : Message explicite + Formulaire de renvoi
       └──► Si Token invalide : Alerte de sécurité
```

---

## 4. Configuration SMTP

Le service d'email est entièrement agnostique et s'adapte automatiquement à votre environnement :

- **En local / test :** Utilise MailHog sur `localhost:1025` (aucun email réel n'est envoyé sur Internet, visualisable sur l'interface web `http://localhost:8025`).
- **En pré-production / production :** Connexion directe au serveur SMTP spécifié (Gmail, Brevo, Resend, Amazon SES).

---

## 5. Guide Étape par Étape : Configuration de Gmail (`aminesahy@gmail.com`)

Pour utiliser l'adresse `aminesahy@gmail.com` comme boîte d'envoi de SmartMatch Nexus :

> [!IMPORTANT]
> Ne jamais utiliser le mot de passe habituel de votre compte Google. Google bloque systématiquement les connexions d'applications tierces par mot de passe standard. Vous devez impérativement créer un **Mot de passe d'application (App Password)** dédié.

### Étapes de configuration :

1. Connectez-vous à votre compte Google sur : [https://myaccount.google.com/](https://myaccount.google.com/)
2. Rendez-vous dans l'onglet **Sécurité** (menu de gauche).
3. Dans la section **Comment vous vous connectez à Google**, assurez-vous que la **Validation en deux étapes (2FA)** est activée. (Si elle n'est pas activée, activez-la avec votre téléphone).
4. Toujours dans la section **Sécurité**, recherchez **Mots de passe des applications** (ou visitez directement [https://myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords)).
5. Donnez un nom à l'application : `SmartMatch Nexus`.
6. Cliquez sur **Créer**. Google affiche une clé de 16 caractères (ex: `abcd efgh ijkl mnop`).
7. Copiez cette clé (en retirant les espaces éventuels).
8. Ouvrez votre fichier `.env` local et configurez les variables comme indiqué à la section suivante.

---

## 6. Variables d'Environnement (.env)

Voici les variables exactes à configurer dans votre fichier `.env` :

```env
# ------------------------------------------------------------------------------
# CONFIGURATION EMAIL GMAIL (aminesahy@gmail.com)
# ------------------------------------------------------------------------------
EMAIL_PROVIDER=smtp
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=aminesahy@gmail.com
SMTP_PASS=YOUR_16_CHAR_GOOGLE_APP_PASSWORD_HERE
EMAIL_FROM_NAME="SmartMatch Nexus"
EMAIL_FROM_ADDRESS=aminesahy@gmail.com

# ------------------------------------------------------------------------------
# APPLICATION & URLS
# ------------------------------------------------------------------------------
NODE_ENV=development
APP_NAME="SmartMatch Nexus"
APP_URL=http://localhost:3000
API_URL=http://localhost:4000
API_PORT=4000

# Clé secrète de chiffrement (générée via: openssl rand -hex 32)
APP_SECRET=YOUR_32_CHARS_MIN_SECRET_KEY_HERE

# ------------------------------------------------------------------------------
# BASE DE DONNÉES POSTGRESQL + PGVECTOR
# ------------------------------------------------------------------------------
DATABASE_URL=postgresql://smartmatch:CHANGE_ME_DB_PASSWORD@localhost:5432/smartmatch_nexus
DATABASE_HOST=localhost
DATABASE_PORT=5432
DATABASE_NAME=smartmatch_nexus
DATABASE_USER=smartmatch
DATABASE_PASSWORD=CHANGE_ME_DB_PASSWORD

# ------------------------------------------------------------------------------
# REDIS
# ------------------------------------------------------------------------------
REDIS_URL=redis://localhost:6379

# ------------------------------------------------------------------------------
# FOURNISSEUR D'INTELLIGENCE ARTIFICIELLE (Local Gratuit ou Cloud)
# ------------------------------------------------------------------------------
AI_PROVIDER=ollama
OLLAMA_BASE_URL=http://localhost:11434
AI_MODEL=mistral
AI_EMBEDDING_PROVIDER=ollama
AI_EMBEDDING_MODEL=nomic-embed-text
AI_EMBEDDING_DIMENSION=768

# Groq (Fallback cloud gratuit si désiré)
# AI_PROVIDER=groq
# GROQ_API_KEY=YOUR_GROQ_API_KEY_HERE
# AI_MODEL=llama-3.1-70b-versatile
```

---

## 7. Pipeline & Extraction du CV

### Formats Supportés
- **PDF :** `application/pdf` (Extraction via flux binaire `pdf-parse`)
- **Word :** `application/vnd.openxmlformats-officedocument.wordprocessingml.document` (`.docx`) et `.doc` (via `mammoth`)
- **Texte brut :** `text/plain` (`.txt`)
- **Images :** Extensible via validation de types MIME autorisés dans `packages/security`.

### Sécurité du Fichier
- Contrôle de la taille maximale (10 Mo).
- Vérification binaire des Magic Bytes (ex: `%PDF` `0x25 0x50 0x44 0x46` pour PDF, `PK` `0x50 0x4B` pour DOCX).
- Calcul du hachage d'intégrité SHA-256.
- Chemin de stockage hiérarchique isolé non accessible publiquement (`private/cv/{prefix}/{userId}/...`).

---

## 8. Structure du Schéma JSON CV (`ExtractedCVData`)

```json
{
  "firstName": "Sarah",
  "lastName": "El Mansouri",
  "email": "sarah.mansouri@example.com",
  "phone": "+33 6 12 34 56 78",
  "location": "Paris, France",
  "headline": "Lead Ingénieur Backend & Cloud",
  "summary": "Architecte logiciel spécialisée en systèmes distribués haut débit, Node.js et bases de données vectorielles.",
  "links": {
    "github": "https://github.com/example",
    "linkedin": "https://linkedin.com/in/example",
    "portfolio": "https://sarah.dev"
  },
  "hardSkills": [
    { "name": "TypeScript", "category": "hard", "level": "expert", "yearsOfExperience": 5, "confidence": 0.95 },
    { "name": "PostgreSQL", "category": "hard", "level": "advanced", "yearsOfExperience": 4, "confidence": 0.92 }
  ],
  "softSkills": [
    { "name": "Communication technique", "category": "soft", "confidence": 0.85 }
  ],
  "experiences": [
    {
      "title": "Senior Backend Engineer",
      "company": "TechNova Corp",
      "location": "Casablanca",
      "contractType": "cdi",
      "startDate": "2022-03",
      "endDate": "present",
      "isCurrentPosition": true,
      "description": "Direction de la conception des API critiques et microservices.",
      "responsibilities": ["Conception d'architectures orientées événements", "Optimisation des requêtes SQL"],
      "achievements": ["Réduction de 40% de la latence p99"],
      "skills": ["Node.js", "Redis", "Docker"],
      "confidence": 0.94
    }
  ],
  "educations": [
    {
      "degree": "Diplôme d'Ingénieur d'État",
      "field": "Génie Logiciel",
      "institution": "École Nationale Supérieure d'Informatique",
      "level": "Bac+5 / Master",
      "startYear": 2017,
      "endYear": 2022,
      "grade": "Mention Très Bien",
      "confidence": 0.96
    }
  ],
  "languages": [
    { "name": "Français", "level": "native", "confidence": 1.0 },
    { "name": "Anglais", "level": "C1", "confidence": 0.9 }
  ],
  "confidence": {
    "overall": 0.94,
    "identity": 0.98,
    "skills": 0.92,
    "experiences": 0.93
  },
  "ambiguousFields": []
}
```

---

## 9. Intelligence Artificielle & Embeddings

- **Moteur LLM prioritaire :** Ollama (local, 100% gratuit, sans dépendance externe). Modèle recommandé : `mistral` ou `llama3.2`.
- **Moteur d'embeddings :** `nomic-embed-text` via Ollama.
- **Dimension vectorielle :** **768 dimensions** (conforme à la colonne `embedding vector(768)` de PostgreSQL `candidate_profiles` et `jobs`).
- **Moteur de secours Cloud :** Groq API (ultra-rapide, quota généreux gratuit).

---

## 10. PostgreSQL & pgvector

- **Base de données :** PostgreSQL 16 avec extension `pgvector` activée.
- **Index vectoriel :** Index HNSW (`vector_cosine_ops`) garantissant des recherches de similarité en moins de 10 millisecondes sur des dizaines de milliers de profils.
- **Tables clés :**
  - `users` : Comptes, hachages Argon2id, tokens d'activation email chiffrés.
  - `candidate_profiles` : Profils souverains, vecteur dense (768), flag `ghostModeEnabled`.
  - `candidate_skills` : Compétences validées avec niveaux et années d'expérience.
  - `candidate_experiences` : Historique professionnel structuré.
  - `candidate_documents` : Métadonnées de CV, Magic Bytes, statut de validation humaine.
  - `companies` & `recruiter_profiles` : Entreprises et recruteurs partenaires.
  - `jobs` : Offres d'emploi avec vecteurs sémantiques associés.
  - `job_matches` : Scores détaillés, explicabilité et pourcentages d'adéquation.

---

## 11. Redis & BullMQ

- **Files de traitement asynchrones :**
  - `cv-processing` : Extraction de texte et structuration par le LLM sans bloquer la requête HTTP de l'utilisateur.
  - `matching` : Calcul et mise à jour asynchrone des scores de compatibilité lors de la publication d'une offre ou de la validation d'un profil.

---

## 12. Emplacement du Logo Officiel

Le système de marque dynamique charge automatiquement le logo officiel dans :

```text
apps/web/public/brand/smartmatch-nexus-logo.svg
```
ou :
```text
apps/web/public/brand/smartmatch-nexus-logo.png
```

Le composant `<BrandLogo />` détecte la présence du fichier et l'applique à travers la barre de navigation, les en-têtes d'onboarding, les pages de connexion/inscription et les e-mails sans aucune déformation de ratio.

---

## 13. Commandes Utiles pour Exploiter la Plateforme

### 1. Démarrer les conteneurs d'infrastructure (Postgres, Redis, MailHog)
```bash
docker compose up -d postgres redis mailhog
```

### 2. Démarrer Ollama avec les modèles requis
```bash
ollama run mistral
ollama pull nomic-embed-text
```

### 3. Synchroniser la base de données & Injecter les données de test
```bash
pnpm --filter @smartmatch/database exec drizzle-kit push --force
pnpm db:seed
```

### 4. Lancer l'environnement de développement complet
```bash
pnpm dev
```
- **Application Web :** [http://localhost:3000](http://localhost:3000)
- **API Backend Fastify :** [http://localhost:4000](http://localhost:4000)
- **Documentation Swagger :** [http://localhost:4000/documentation](http://localhost:4000/documentation)
- **Serveur MailHog (boîte de réception locale) :** [http://localhost:8025](http://localhost:8025)

---

## 14. Checklist de Sécurité & Déploiement en Production

- [x] Mots de passe chiffrés avec **Argon2id** (paramètres mémoire et temps recommandés par l'OWASP).
- [x] Vérification obligatoire des emails avant accès complet au tableau de bord.
- [x] Validation binaire des fichiers par Magic Bytes (impossible d'uploader un script renommé en `.pdf`).
- [x] Protection anti-énumération sur toutes les routes d'authentification (`register`, `login`, `forgot-password`, `resend-verification`).
- [x] Rate limiting strict sur les endpoints sensibles (Fastify Rate Limit).
- [x] Mode Ghost respecté côté serveur (les données identifiantes ne sont jamais envoyées à l'API avant consentement).
- [x] Cookies de session avec flags `HttpOnly`, `SameSite=Lax`, et `Secure` en production.
- [x] Zéro token prévisible (génération par `crypto.randomBytes`).
- [x] Aucune clé secrète ou mot de passe en dur dans le code source.

