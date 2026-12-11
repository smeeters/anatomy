import { defineConfig } from 'vite';

// GitHub Pages sert ce dépôt depuis le dossier docs/ de la branche main
// (https://smeeters.github.io/anatomy/manifest.json) : la sortie du build
// doit impérativement atterrir là, avec manifest.json/icon.png/polices
// recopiés tels quels depuis public/ (comportement par défaut de Vite).
//
// Ce config ne construit QUE l'interface (index.html, chargée dans une iframe
// classique : les modules ES y sont supportés). Le code sandbox (src/plugin.js)
// est construit à part par vite.plugin.config.js : Penpot l'exécute via un
// eval restreint qui refuse tout `import`/`export` — il doit donc être un
// script autonome sans aucun import, jamais un module ES (voir ce fichier).
export default defineConfig({
  base: './',
  build: {
    outDir: 'docs',
    emptyOutDir: true,
    rolldownOptions: {
      input: { index: './index.html' },
      output: { entryFileNames: '[name].js' },
    },
  },
});
