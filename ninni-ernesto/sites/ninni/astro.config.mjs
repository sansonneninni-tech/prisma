// Ninni Sansonne: negozio di stampe con le sole foto di Ninni (stesso disegno del sito foto, sites/foto).
// L'integrazione di @ne/core imposta i18n e serve le immagini di ../../assets su /assets/.
// Il catalogo è lo stesso file dati/opere.json, filtrato qui sotto: restano solo le foto con "autore": "ninni".
// Le immagini e i modelli AR delle altre foto non vengono copiati nel sito pubblicato.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import isabellaCore from '@ne/core/integration';

const soloNinni = {
  name: 'solo-ninni',
  enforce: 'pre',
  transform(code, id) {
    if (!/\/dati\/opere\.json(\?.*)?$/.test(id)) return null;
    const opere = JSON.parse(code).filter((o) => o.autore === 'ninni');
    return { code: JSON.stringify(opere), map: null };
  },
};

// spedizioni proprie (src/config/spedizioni.ts) al posto di quelle del core, solo per questo sito
const SPEDIZIONI = fileURLToPath(new URL('./src/config/spedizioni.ts', import.meta.url));
const spedizioniNinni = {
  name: 'spedizioni-ninni',
  enforce: 'pre',
  async resolveId(source, importer, options) {
    if (!/shipping\.ts$/.test(source) || !importer) return null;
    const r = await this.resolve(source, importer, { ...options, skipSelf: true });
    return r && /packages\/core\/src\/config\/shipping\.ts$/.test(r.id) ? SPEDIZIONI : null;
  },
};

// id delle foto di Ninni (01–49): tutto il resto (51+ e il ritratto a due) resta fuori
const fotoNinni = (rel) => {
  const m = /^(?:opere\/(\d+)|ar\/(\d+)-)/.exec(rel);
  if (m) return Number(m[1] ?? m[2]) < 50;
  return !rel.startsWith('foto/ninni-ernesto-ritratto');
};

export default defineConfig({
  site: process.env.URL ?? 'https://ninni-sansonne.netlify.app',
  trailingSlash: 'always',
  integrations: [isabellaCore({ assetFolders: ['opere', 'foto', 'ar'], assetFilter: fotoNinni })],
  prefetch: { prefetchAll: false, defaultStrategy: 'hover' },
  build: { inlineStylesheets: 'auto' },
  vite: { plugins: [soloNinni, spedizioniNinni] },
});
