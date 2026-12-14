# SmartMatch Nexus — Emplacement Officiel du Logo de Marque

Déposez ici votre logo officiel sous l'un des noms suivants :

1. **Format Vectoriel SVG (Recommandé) :**
   `apps/web/public/brand/smartmatch-nexus-logo.svg`

2. **Format Raster Haute Résolution PNG :**
   `apps/web/public/brand/smartmatch-nexus-logo.png`

---

### Caractéristiques recommandées :
- **Ratio d'aspect :** Carré (1:1) ou Rectangulaire horizontal (4:1 max).
- **Fond :** Transparent (Alpha channel).
- **Résolution PNG minimale :** 512x512 pixels pour la netteté sur écrans Retina et PWA.
- **Support des thèmes :** Le logo sera affiché sur fond sombre (`#030303`) et fond clair (`#FAFAFA`). Un fichier SVG avec des couleurs contrastées ou un contour subtil garantit une visibilité parfaite sur les deux thèmes.

---

### Déploiement automatique :
Le composant unifié `<BrandLogo />` (`apps/web/src/components/BrandLogo.tsx`) détecte automatiquement la présence du fichier dans ce dossier et l'utilise partout à travers la plateforme :
- Navbar Desktop & Mobile
- Landing Page
- Écrans d'Authentification (Login & Register)
- Espace Candidat (Intro & Dashboard)
- Espace Recruteur (Intro & Dashboard)
- Pied de page (Footer)
- Pages 404 & Erreurs
- Manifest PWA
