# FROG Coffee Club — Spécification Logo A & Standards Responsive (Mobile + Desktop)

**Dernière mise à jour :** 2026-12-02  
**Règle absolue (`D001`) :** Utiliser **uniquement le Logo A original** (la grenouille verte *Unbothered Frog* + wordmark `FROG`). Ne jamais redessiner, vectoriser approximativement par IA, déformer le ratio ou remplacer la mascotte.

---

## 1. État actuel dans le dépôt

- **Fichier présent :** [clipboard.png](file:///Users/admin/git/frog/docs/design/clipboard.png)
  - Format : `PNG` RGBA (fond transparent)
  - Dimensions : `1600 × 1322 px` (haute résolution, utilisable immédiatement en `@1x` / `@2x` / `@3x` Retina via `next/image` sans perte de netteté).
  - Composition : **Empilée** (tête de grenouille Vert Forêt `#294936` + yeux/bouche Crème `#F5F0E6` + texte `FROG` en dessous).

---

## 2. Formats idéaux recommandés pour un rendu parfait Mobile & Desktop

### A. Les fichiers sources idéaux à fournir par le designer (si disponibles)
Un fichier **`.svg` vectoriel original** suffit à couvrir toutes les tailles d'écran (du petit iPhone SE `320px` à l'écran desktop 4K `2560px+`) avec un poids minuscule (~3–5 Ko) et une netteté infinie :

| Fichier idéal (`public/brand/`) | Usage Mobile & Desktop | Priorité |
|---|---|---|
| `frog-logo-stacked.svg` *(ou `.png` ≥ 1600px)* | Logo complet empilé (tête + `FROG`) : cartes hero, page `/register`, badges encadrés, sections éditoriales. | ✅ Déjà dispo en PNG HD (`clipboard.png`), `.svg` idéal |
| `frog-icon-head.svg` *(ou `.png` ≥ 1024×1024)* | **Tête seule** sans le mot `FROG` : navbar mobile (`32–36px`), header desktop (à côté de *FROG COFFEE CLUB*), centre du QR code, favicon & icône PWA. | ⭐ Très utile (sinon découpe exacte sans retouche depuis `clipboard.png`) |
| `frog-wordmark.svg` *(optionnel)* | Mot `FROG` seul si utilisé séparément dans le header ou sur le merch. | Optionnel |
| Variante claire / inversée *(optionnelle)* | Crème `#F5F0E6` sur fond Vert Forêt `#294936` pour les zones sombres (sinon posé dans un badge Crème encadré comme sur les maquettes Stitch `v2.1`). | Optionnel |

### B. Les formats techniques générés pour le navigateur, iOS, Android & Réseaux Sociaux
À partir du fichier source (sans jamais redessiner l'illustration), l'application doit exposer :

| Fichier généré | Dimensions | Format | Rôle |
|---|---|---|---|
| `app/icon.png` & `app/favicon.ico` | `32×32` & `48×48` | PNG / ICO | Onglet navigateur Desktop & Mobile |
| `app/apple-icon.png` | `180×180` | PNG (fond `#F5F0E6` ou `#294936`) | Icône écran d'accueil iPhone / iPad |
| `public/icons/icon-192.png` | `192×192` | PNG | Installation PWA Android / Tablette comptoir |
| `public/icons/icon-512.png` | `512×512` | PNG | Splash screen PWA & haute densité |
| `app/opengraph-image.png` | `1200×630` | PNG | Aperçu partage WhatsApp / Instagram / iMessage / X |

---

## 3. Exigence obligatoire : Responsive Mobile-First & Desktop

Toutes les pages et tous les composants de **FROG Coffee Club** doivent fonctionner et être vérifiés visuellement sur **Mobile ET Desktop** (jamais un seul des deux).

### Breakpoints cibles à tester systématiquement
| Appareil | Largeur cible | Contexte d'usage FROG |
|---|---|---|
| **Petit Mobile** | `320 px` | Pas de débordement horizontal, boutons et textes lisibles |
| **Mobile Standard (Référence Stitch)** | `390 × 844 px` | Clients au café (carte QR `/club/card`, wallet `/club/wallet`, menu `/menu`, landing mobile) |
| **Tablette / Comptoir** | `768 px` – `1024 px` | Tablette barista (`/staff/scan`) et navigation hybride |
| **Desktop Standard (Référence Stitch)** | `1440 × 900 px` | Landing desktop éditoriale, inscription split-screen `/register`, dashboard `/admin` |

### Règles d'adaptation Mobile ↔ Desktop
1. **Navigation adaptative :**
   - **Public :** Header desktop complet (`Our Story`, `The Club`, `Menu`, `Events`, `Merch`, bouton `JOIN THE CLUB`) ↔ Header mobile compact avec menu `Sheet` / tiroir accessible.
   - **Membre (`/club`) :** Barre d'onglets fixe en bas sur mobile (`Home`, `Menu`, `Wallet`, `Events`, `Merch`, zones tactiles `≥ 44×44 px`) ↔ Navigation latérale ou barre supérieure aérée sur desktop.
   - **Admin (`/admin`) & Staff (`/staff`) :** Sidebar fixe sur desktop (`1440px`) ↔ Barre supérieure + tiroir mobile/tablette pour le comptoir.
2. **Logo responsive :**
   - Respect strict du ratio d'origine (`width` / `height` explicites, zéro étirement CSS).
   - Utilisation de `next/image` (`sizes` adaptés + `priority` uniquement dans le header visible au-dessus de la ligne de flottaison) ou du `.svg` natif si fourni.
3. **Vérification obligatoire à chaque phase UI :**
   - Capture et inspection via `chrome-devtools-mcp` / Playwright en **`390×844` (Mobile)** ET **`1440×900` (Desktop)** comparées aux maquettes Stitch `v2.1`.
