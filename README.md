# The proof is in the padding

Plugin Penpot qui dessine la spec complète d'un composant sur le canvas. Disponible en français et en anglais ([read in English](README.en.md)).

## Installation

- [ ] Dans Penpot : `Ctrl + Alt + P` → coller `https://smeeters.github.io/anatomy/manifest.json` → Installer
- [ ] Docker self-hosted : si le gestionnaire de plugins n'apparaît pas, ajouter `enable-plugins` à `PENPOT_FLAGS` (frontend)

## Utilisation

- [ ] Sélectionner un composant principal, une copie, un jeu de variantes ou un simple board
- [ ] Étape **Contenu** : choisir les sections à décrire
- [ ] Étape **Format** : tuiles de la planche (sombres ou papier), formats de tokens et de couleurs, réglages
- [ ] Cliquer sur **Générer maintenant** (disponible à chaque étape) → la spec est dessinée à droite du composant
- [ ] Bouton en haut à droite : réduit la fenêtre à sa première ligne
- [ ] Étape **Récapitulatif** : copier le contrat YAML/JSON (pour un chat IA) ou le télécharger (YAML, JSON, Markdown)

## Sections dessinées

| Section | Contenu |
|---|---|
| Anatomie | Panneau gris avec l'artwork, repères numérotés qui rayonnent vers l'extérieur ; à droite, chaque élément avec ses attributs (dimensions, couleurs, rayon, layout, typographie, texte) |
| Props | Valeurs de chaque prop, un exemple par valeur (les autres props à leur défaut) avec ce qui change ; combinaisons manquantes |
| Layout et espacements | Padding (vert) et espacements (bleu) annotés sur l'artwork ; alignement, direction, redimensionnement, padding, espacement |
| Modes | Le composant capturé sous chaque thème de tokens choisi (les sets actifs sont restaurés ensuite) |
| Fondations | Tableau élément / propriété / token ou style / valeur ; sous-composants et icônes |
| Données | Le contrat YAML ou JSON, dessiné en texte |

## Réglages (mémorisés)

- Fondations : format des tokens (nom, `{ $token, $type }`, `var(--token)`), format des couleurs (HEX, HEXA, RGBA), détection des icônes (+ motif de nom)
- Variantes : une prop à la fois ou toutes les combinaisons ; résumé des combinaisons manquantes
- Éléments : motif des sous-composants, enveloppes ignorées, instances dépliées, profondeur
- Format : YAML ou JSON, convention des clés (camelCase, kebab-case, snake_case, noms tels quels), métadonnées complètes ou minimales
- Remplacer la sortie précédente : la spec précédente du même composant est supprimée et redessinée au même endroit

## Limites connues

- Pas d'équivalent Penpot pour les props booléennes, les slots et les bindings : seules les props de variantes sont documentées.
- Modes : la capture bascule réellement les sets de tokens actifs le temps de l'export (visible furtivement en multi-utilisateur).
- Police du bloc Données : Roboto Mono (Google Fonts) ; si elle n'est pas disponible sur l'instance, Penpot garde la police par défaut.
- Au-delà de 40 éléments, l'anatomie est tronquée ; au-delà de 200 lignes, le tableau des fondations aussi.

## Développement

- [ ] Node.js ≥ 18, `npm install`
- [ ] Modifier `src/` (`plugin.js` = sandbox/API, `main.js` = interface, `core.js` = fonctions pures, `i18n.js` = textes FR/EN)
- [ ] `npm run build` → tout est reconstruit dans `docs/` (servi par GitHub Pages)
- [ ] `npm test` → tests des fonctions pures

## Version

1.6.0 — format de manifeste `2`.
