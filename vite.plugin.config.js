import { defineConfig } from 'vite';

// Build séparé pour le code sandbox (src/plugin.js, référencé par public/manifest.json
// comme "code": "plugin.js"). Penpot l'exécute via un eval restreint — PAS comme un
// module ES : la sortie doit être un script autonome, sans le moindre import/export,
// avec core.js entièrement inliné (d'où le format "iife" en mode lib). Ne vide jamais
// docs/ (emptyOutDir: false) : le build de l'interface (vite.config.js) l'a déjà rempli.
export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'docs',
    emptyOutDir: false,
    lib: {
      entry: 'src/plugin.js',
      formats: ['iife'],
      name: 'AnatomyPlugin',
      fileName: () => 'plugin.js',
    },
  },
});
