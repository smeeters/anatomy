/* i18n — dictionnaire FR/EN, détection de langue, sélecteur.
 * Anglais par défaut ; la langue du navigateur est utilisée si elle est reconnue ;
 * le choix explicite de l'utilisateur (sélecteur) est mémorisé et toujours prioritaire. */
'use strict';

export const LANGS = ['en', 'fr'];
export const DEFAULT_LANG = 'en';

const DICT = {
  en: {
    'app.title': 'The proof is in the padding',
    'nav.tools': 'Views',
    'menu.collapse': 'Collapse the window', 'menu.expand': 'Expand the window',
    'menu.output': 'Content', 'menu.settings': 'Format', 'menu.data': 'Review',
    'nav.next': 'Next', 'nav.back': 'Back', 'sum.title': 'Summary', 'sum.sections': 'Sections', 'sum.none': 'none', 'sum.board': 'Board', 'sum.replace': 'replaces the previous board', 'sum.keep': 'keeps the previous board', 'sec.elements': 'Elements', 'sum.cols': '', 'val.tiles.dark': 'Dark tiles', 'val.tiles.paper': 'Paper tiles', 'legend.size': 'size', 'draw.elements': '{n} elements', 'draw.tokens': '{n} tokens', 'draw.raw': '{n} raw values', 'draw.values': '{n} values', 'found.ratio': '{a} of {b} values use a token', 'out.board': 'Board', 'rev.data': 'Data contract',
    'lang.label': 'Language', 'lang.en.title': 'English', 'lang.fr.title': 'Français',
    'bar.empty': 'Select a component, a variant set or a board to generate its spec.',
    'gen.button': 'Generate now', 'gen.busy': 'Drawing…', 'gen.done': 'Spec drawn on the canvas · {n} elements',
    'rpc.timeout': 'Penpot took too long to answer.',

    'out.sections': 'Sections', 'out.sectionsSub': 'Select the sections to draw on the canvas.',
    'out.columns': 'Columns', 'out.more': 'Additional settings',
    'opt.overwrite': 'Overwrite previous output on each generation',
    'opt.hidden': 'Show elements/layers hidden by default',
    'sec.anatomy': 'Anatomy', 'sec.props': 'Props', 'sec.layout': 'Layout', 'sec.modes': 'Modes', 'sec.foundations': 'Foundations', 'sec.data': 'Data',
    'sec.parts': 'Subcomponents & assets', 'sec.subcomponents': 'Subcomponents', 'sec.assets': 'Assets (icon glyphs)',
    'secd.anatomy': 'Marked elements with default styling',
    'secd.props': 'Variant differences and missing combinations',
    'secd.layout': 'Direction, spacing, padding, sizing',
    'secd.modes': 'Visual differences for each token theme',
    'secd.foundations': 'Tokens, library colors, raw values',
    'secd.data': 'YAML or JSON contract for AI/LLMs',
    'spec.modesPick': 'Token themes to capture:',
    'spec.noThemes': 'No token theme in this file.',
    'spec.loading': 'Reading the component…',
    'spec.noElements': 'No marked element (empty or unpainted layers).',
    'spec.selectLayer': 'Select this layer on the canvas',
    'spec.missingN': '{n} prop combinations have no variant',
    'stat.elements': 'elements', 'stat.props': 'props', 'stat.tokens': 'tokens', 'stat.raw': 'raw values',

    'set.intro': 'Settings are remembered between sessions and apply to both the canvas output and the data.',
    'set.foundations': 'Foundations', 'set.variants': 'Variants', 'set.elements': 'Elements', 'set.format': 'Format',
    'opt.tokenFormat': 'Token format', 'opt.colorFormat': 'Color format',
    'opt.iconGlyphs': 'Icon glyphs', 'optd.iconGlyphs': 'Treat small vector layers and matching instances as icon glyphs (not expanded)',
    'ph.iconPattern': 'Name pattern, e.g. ^icon|/ic-',
    'opt.compare': 'Comparison depth',
    'opt.invalidCombos': 'Summarize missing prop combinations', 'optd.invalidCombos': 'Lists the combinations of prop values that have no variant',
    'opt.subPattern': 'Subcomponents', 'optd.subPattern': 'Pattern matched against nested component names (e.g. ^_|^\\.). Empty = every nested instance.',
    'ph.subPattern': 'Name pattern, e.g. ^_',
    'opt.collapse': 'Collapse primitive wrapper', 'optd.collapse': 'Skip containers with a single child and no styling or layout',
    'opt.expandInstances': 'Expand nested instances', 'optd.expandInstances': 'Also number the layers inside nested components',
    'opt.depth': 'Anatomy depth',
    'opt.fileFormat': 'File', 'opt.keyCase': 'Anatomy and props keys', 'opt.metadata': 'Metadata',
    'val.tokenFormat.name': 'Token name', 'val.tokenFormat.dtcg': '{ $token, $type }', 'val.tokenFormat.css': 'CSS var(--token)',
    'val.colorFormat.hex': 'HEX (#FF6600 + %)', 'val.colorFormat.hexa': 'HEXA (#FF6600FF)', 'val.colorFormat.rgba': 'RGBA',
    'val.compare.single': 'One prop at a time (vs default)', 'val.compare.all': 'All combinations',
    'val.depth.1': '1 level', 'val.depth.2': '2 levels', 'val.depth.3': '3 levels', 'val.depth.4': '4 levels', 'val.depth.5': '5 levels', 'val.depth.8': '8 levels',
    'val.fileFormat.yaml': 'YAML', 'val.fileFormat.json': 'JSON',
    'val.keyCase.camel': 'camelCase (startVisual)', 'val.keyCase.kebab': 'kebab-case (start-visual)', 'val.keyCase.snake': 'snake_case (start_visual)', 'val.keyCase.asis': 'Layer names as is',
    'val.metadata.full': 'Full', 'val.metadata.minimal': 'Minimal',

    'data.hint': 'Paste this contract into an AI/LLM chat, or download it.',
    'data.copy': 'Copy', 'data.download': 'Download', 'data.copied': 'Copied to the clipboard',
    'fmt.yaml': 'YAML', 'fmt.json': 'JSON', 'fmt.md': 'Markdown',

    'kind.variant-set': 'Variant set', 'kind.variant': 'Variant', 'kind.main': 'Main component', 'kind.copy': 'Component copy', 'kind.plain': 'Layer / board',
    'role.text': 'Text', 'role.instance': 'Instance', 'role.subcomponent': 'Subcomponent', 'role.icon': 'Icon', 'role.image': 'Image', 'role.container': 'Container', 'role.shape': 'Shape',
    'layout.none': 'Free', 'layout.flex': 'Flex', 'layout.grid': 'Grid', 'layout.absolute': 'Absolute',
    'col.element': 'Element', 'col.role': 'Role', 'col.detail': 'Detail', 'col.prop': 'Prop', 'col.values': 'Values', 'col.default': 'default',
    'col.mode': 'Mode', 'col.dir': 'direction', 'col.gap': 'gap', 'col.padding': 'padding', 'col.sizing': 'sizing', 'col.property': 'Property', 'col.token': 'Token / style', 'col.value': 'Value',
    'props.noChange': 'No visible change', 'props.missing': 'Missing combinations',
    'draw.anatomySub': '{n} marked elements, numbered in reading order.',
    'draw.propsSub': 'Each value of each prop, the others at their default.',
    'draw.layoutSub': 'Padding (pink) and gaps (blue) of the root and first-level flex containers.',
    'draw.foundationsSub': 'Tokens, library colors and raw (hard-coded) values per element.',
    'draw.modesSub': 'The component rendered under each selected token theme (images).',
    'draw.dataSub': 'The same spec as structured data.',
    'draw.changes': 'What changes', 'draw.variants': '{n} variants', 'draw.truncated': '… and {n} more',
    'sec.layoutSpacing': 'Layout and spacing', 'attr.content': 'Text',
    'props.defaultRow': 'Default', 'props.defaultHint': 'All props at their default value.',
    'val.dir.h': 'Horizontal', 'val.dir.v': 'Vertical', 'val.dir.grid': 'Grid',
    'val.al.top': 'Top', 'val.al.middle': 'Middle', 'val.al.bottom': 'Bottom', 'val.al.left': 'Left', 'val.al.center': 'Center', 'val.al.right': 'Right',
    'err.NO_SELECTION': 'Select a component first.',
    'err.MODES_FAILED': 'Could not capture the modes.',
    'err.COPY_FAILED': 'Copy failed: use Download.',
  },
  fr: {
    'app.title': 'The proof is in the padding',
    'nav.tools': 'Vues',
    'menu.collapse': 'Réduire la fenêtre', 'menu.expand': 'Agrandir la fenêtre',
    'menu.output': 'Contenu', 'menu.settings': 'Format', 'menu.data': 'Récapitulatif',
    'nav.next': 'Suivant', 'nav.back': 'Retour', 'sum.title': 'Résumé', 'sum.sections': 'Sections', 'sum.none': 'aucune', 'sum.board': 'Planche', 'sum.replace': 'remplace la planche précédente', 'sum.keep': 'garde la planche précédente', 'sec.elements': 'Éléments', 'sum.cols': '', 'val.tiles.dark': 'Tuiles sombres', 'val.tiles.paper': 'Tuiles papier', 'legend.size': 'taille', 'draw.elements': '{n} éléments', 'draw.tokens': '{n} tokens', 'draw.raw': '{n} valeurs en dur', 'draw.values': '{n} valeurs', 'found.ratio': '{a} valeurs sur {b} utilisent un token', 'out.board': 'Planche', 'rev.data': 'Contrat de données',
    'lang.label': 'Langue', 'lang.en.title': 'English', 'lang.fr.title': 'Français',
    'bar.empty': 'Sélectionne un composant, un jeu de variantes ou un board pour générer sa spec.',
    'gen.button': 'Générer maintenant', 'gen.busy': 'Tracé en cours…', 'gen.done': 'Spec dessinée sur le canvas · {n} éléments',
    'rpc.timeout': 'Penpot a mis trop de temps à répondre.',

    'out.sections': 'Sections', 'out.sectionsSub': 'Choisis les sections à dessiner sur le canvas.',
    'out.columns': 'Colonnes', 'out.more': 'Réglages supplémentaires',
    'opt.overwrite': 'Remplacer la sortie précédente à chaque génération',
    'opt.hidden': 'Afficher les éléments/calques masqués par défaut',
    'sec.anatomy': 'Anatomie', 'sec.props': 'Props', 'sec.layout': 'Layout', 'sec.modes': 'Modes', 'sec.foundations': 'Fondations', 'sec.data': 'Données',
    'sec.parts': 'Sous-composants et assets', 'sec.subcomponents': 'Sous-composants', 'sec.assets': 'Assets (icônes)',
    'secd.anatomy': 'Éléments numérotés avec leur style par défaut',
    'secd.props': 'Différences entre variantes et combinaisons manquantes',
    'secd.layout': 'Direction, espacements, padding, dimensionnement',
    'secd.modes': 'Différences visuelles pour chaque thème de tokens',
    'secd.foundations': 'Tokens, couleurs de bibliothèque, valeurs brutes',
    'secd.data': 'Contrat YAML ou JSON pour les IA/LLM',
    'spec.modesPick': 'Thèmes de tokens à capturer :',
    'spec.noThemes': 'Aucun thème de tokens dans ce fichier.',
    'spec.loading': 'Lecture du composant…',
    'spec.noElements': 'Aucun élément repéré (calques vides ou sans peinture).',
    'spec.selectLayer': 'Sélectionner ce calque sur le canvas',
    'spec.missingN': '{n} combinaisons de props n’ont pas de variante',
    'stat.elements': 'éléments', 'stat.props': 'props', 'stat.tokens': 'tokens', 'stat.raw': 'valeurs brutes',

    'set.intro': 'Les réglages sont mémorisés d’une session à l’autre et s’appliquent à la sortie sur le canvas comme aux données.',
    'set.foundations': 'Fondations', 'set.variants': 'Variantes', 'set.elements': 'Éléments', 'set.format': 'Format',
    'opt.tokenFormat': 'Format des tokens', 'opt.colorFormat': 'Format des couleurs',
    'opt.iconGlyphs': 'Icônes', 'optd.iconGlyphs': 'Traiter les petits calques vectoriels et les instances correspondantes comme des icônes (non dépliées)',
    'ph.iconPattern': 'Motif de nom, ex. ^icon|/ic-',
    'opt.compare': 'Profondeur de comparaison',
    'opt.invalidCombos': 'Résumer les combinaisons manquantes', 'optd.invalidCombos': 'Liste les combinaisons de valeurs de props sans variante',
    'opt.subPattern': 'Sous-composants', 'optd.subPattern': 'Motif comparé au nom des composants imbriqués (ex. ^_|^\\.). Vide = toutes les instances imbriquées.',
    'ph.subPattern': 'Motif de nom, ex. ^_',
    'opt.collapse': 'Ignorer les enveloppes', 'optd.collapse': 'Traverser les conteneurs à un seul enfant, sans style ni layout',
    'opt.expandInstances': 'Déplier les instances imbriquées', 'optd.expandInstances': 'Numéroter aussi les calques à l’intérieur des composants imbriqués',
    'opt.depth': 'Profondeur de l’anatomie',
    'opt.fileFormat': 'Fichier', 'opt.keyCase': 'Clés d’anatomie et de props', 'opt.metadata': 'Métadonnées',
    'val.tokenFormat.name': 'Nom du token', 'val.tokenFormat.dtcg': '{ $token, $type }', 'val.tokenFormat.css': 'CSS var(--token)',
    'val.colorFormat.hex': 'HEX (#FF6600 + %)', 'val.colorFormat.hexa': 'HEXA (#FF6600FF)', 'val.colorFormat.rgba': 'RGBA',
    'val.compare.single': 'Une prop à la fois (vs défaut)', 'val.compare.all': 'Toutes les combinaisons',
    'val.depth.1': '1 niveau', 'val.depth.2': '2 niveaux', 'val.depth.3': '3 niveaux', 'val.depth.4': '4 niveaux', 'val.depth.5': '5 niveaux', 'val.depth.8': '8 niveaux',
    'val.fileFormat.yaml': 'YAML', 'val.fileFormat.json': 'JSON',
    'val.keyCase.camel': 'camelCase (startVisual)', 'val.keyCase.kebab': 'kebab-case (start-visual)', 'val.keyCase.snake': 'snake_case (start_visual)', 'val.keyCase.asis': 'Noms des calques tels quels',
    'val.metadata.full': 'Complètes', 'val.metadata.minimal': 'Minimales',

    'data.hint': 'Colle ce contrat dans un chat IA/LLM, ou télécharge-le.',
    'data.copy': 'Copier', 'data.download': 'Télécharger', 'data.copied': 'Copié dans le presse-papiers',
    'fmt.yaml': 'YAML', 'fmt.json': 'JSON', 'fmt.md': 'Markdown',

    'kind.variant-set': 'Jeu de variantes', 'kind.variant': 'Variante', 'kind.main': 'Composant principal', 'kind.copy': 'Copie de composant', 'kind.plain': 'Calque / board',
    'role.text': 'Texte', 'role.instance': 'Instance', 'role.subcomponent': 'Sous-composant', 'role.icon': 'Icône', 'role.image': 'Image', 'role.container': 'Conteneur', 'role.shape': 'Forme',
    'layout.none': 'Libre', 'layout.flex': 'Flex', 'layout.grid': 'Grille', 'layout.absolute': 'Absolu',
    'col.element': 'Élément', 'col.role': 'Rôle', 'col.detail': 'Détail', 'col.prop': 'Prop', 'col.values': 'Valeurs', 'col.default': 'défaut',
    'col.mode': 'Mode', 'col.dir': 'direction', 'col.gap': 'espacement', 'col.padding': 'padding', 'col.sizing': 'dimensionnement', 'col.property': 'Propriété', 'col.token': 'Token / style', 'col.value': 'Valeur',
    'props.noChange': 'Aucun changement visible', 'props.missing': 'Combinaisons manquantes',
    'draw.anatomySub': '{n} éléments repérés, numérotés dans l’ordre de lecture.',
    'draw.propsSub': 'Chaque valeur de chaque prop, les autres à leur valeur par défaut.',
    'draw.layoutSub': 'Padding (rose) et espacements (bleu) de la racine et des conteneurs flex de premier niveau.',
    'draw.foundationsSub': 'Tokens, couleurs de bibliothèque et valeurs brutes (en dur) par élément.',
    'draw.modesSub': 'Le composant rendu sous chaque thème de tokens choisi (images).',
    'draw.dataSub': 'La même spec en données structurées.',
    'draw.changes': 'Ce qui change', 'draw.variants': '{n} variantes', 'draw.truncated': '… et {n} de plus',
    'sec.layoutSpacing': 'Layout et espacements',
    'props.defaultRow': 'Par défaut', 'props.defaultHint': 'Toutes les props à leur valeur par défaut.',
    'val.dir.h': 'Horizontale', 'val.dir.v': 'Verticale', 'val.dir.grid': 'Grille',
    'val.al.top': 'Haut', 'val.al.middle': 'Milieu', 'val.al.bottom': 'Bas', 'val.al.left': 'Gauche', 'val.al.center': 'Centre', 'val.al.right': 'Droite',
    'attr.width': 'Largeur', 'attr.height': 'Hauteur', 'attr.rotation': 'Rotation', 'attr.position': 'Position', 'attr.top': 'Haut', 'attr.start': 'Début',
    'attr.clipsContent': 'Masque le contenu', 'attr.cornerRadius': 'Rayon des coins', 'attr.backgroundColor': 'Couleur de fond', 'attr.textColor': 'Couleur du texte',
    'attr.borderColor': 'Couleur de bordure', 'attr.borderWidth': 'Épaisseur de bordure', 'attr.borderAlign': 'Alignement de bordure', 'attr.borderStyle': 'Style de bordure',
    'attr.opacity': 'Opacité', 'attr.shadow': 'Ombre', 'attr.layoutMode': 'Mode de layout', 'attr.layoutReverse': 'Ordre inversé', 'attr.itemSpacing': 'Espacement des éléments',
    'attr.counterAxisSpacing': 'Espacement transversal', 'attr.padding': 'Padding', 'attr.primaryAxisAlignment': 'Alignement principal', 'attr.crossAxisAlignment': 'Alignement transversal',
    'attr.wrap': 'Retour à la ligne', 'attr.grid': 'Grille', 'attr.layoutSizingHorizontal': 'Dimensionnement horizontal', 'attr.layoutSizingVertical': 'Dimensionnement vertical',
    'attr.textResizing': 'Redimensionnement du texte', 'attr.typography': 'Typographie', 'attr.textAlignHorizontal': 'Alignement du texte', 'attr.content': 'Texte',
    'attr.component': 'Composant', 'attr.variant': 'Variante', 'attr.alignment': 'Alignement', 'attr.direction': 'Direction', 'attr.verticalResizing': 'Redimensionnement vertical',
    'attr.horizontalResizing': 'Redimensionnement horizontal', 'attr.paddingTop': 'Padding haut', 'attr.paddingBottom': 'Padding bas', 'attr.paddingStart': 'Padding début', 'attr.paddingEnd': 'Padding fin', 'attr.layout': 'Layout',
    'err.NO_SELECTION': 'Sélectionne d’abord un composant.',
    'err.MODES_FAILED': 'Impossible de capturer les modes.',
    'err.COPY_FAILED': 'Copie impossible : utilise Télécharger.',
  },
};

function detectBrowserLang() {
  try {
    const langs = (typeof navigator !== 'undefined' && (navigator.languages || [navigator.language])) || [];
    for (const l of langs) {
      const base = String(l || '').slice(0, 2).toLowerCase();
      if (LANGS.includes(base)) return base;
    }
  } catch (e) { /* noop */ }
  return DEFAULT_LANG;
}

let current = null;

/** Langue effective : préférence mémorisée > langue du navigateur > anglais. `store` est un
 * accesseur {get(key),set(key,value)} optionnel (ex. penpot.localStorage côté sandbox) ; sans
 * accesseur, utilise window.localStorage si disponible. */
function makeStore(custom) {
  if (custom) return custom;
  try {
    if (typeof localStorage !== 'undefined') {
      return { get: k => localStorage.getItem(k), set: (k, v) => localStorage.setItem(k, v) };
    }
  } catch (e) { /* noop */ }
  return { get: () => null, set: () => {} };
}

export function initLang(store) {
  const s = makeStore(store);
  const saved = s.get('lang');
  current = LANGS.includes(saved) ? saved : detectBrowserLang();
  initLang._store = s;
  return current;
}

export function getLang() { return current || initLang(); }

export function setLang(lang) {
  if (!LANGS.includes(lang)) return getLang();
  current = lang;
  try { (initLang._store || makeStore()).set('lang', lang); } catch (e) { /* noop */ }
  return current;
}

/** Traduction + interpolation `{var}`. Retombe sur l'anglais puis sur la clé elle-même. */
export function t(key, vars) {
  const lang = getLang();
  let str = (DICT[lang] && DICT[lang][key]) ?? DICT.en[key] ?? key;
  if (vars) for (const k in vars) str = str.replace(new RegExp('\\{' + k + '\\}', 'g'), vars[k]);
  return str;
}

export default { LANGS, DEFAULT_LANG, initLang, getLang, setLang, t };
