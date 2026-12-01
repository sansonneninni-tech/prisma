/**
 * Listino per il pagamento Stripe (netlify/checkout.mts): ogni riga che il carrello può contenere, con il prezzo
 * vero, più la tabella delle spedizioni. Si genera a ogni build dagli stessi dati del sito (core) e la funzione
 * lo legge dal suo pacchetto: il prezzo pagato è sempre questo, mai quello mandato dal browser.
 */
import type { APIRoute } from 'astro';
import { getArtworks, getPrintOptions, toCartProduct, toPrintCartProduct, getArtworkImage } from '@ne/core/catalog';
import { lineKey } from '@ne/core/cart';
import { SHIPPING_RATES, ZONE_COUNTRIES, SHIPPABLE_COUNTRIES, MAX_PRINT_QUANTITY, PREPARATION_BUSINESS_DAYS } from '@ne/core';
import type { FrameId, PrintMaterial } from '@ne/core';
import { useT } from '../lib/i18n';

const MATERIALI: PrintMaterial[] = ['rag', 'baryta', 'washi'];
const CORNICI: FrameId[] = ['none', 'alu', 'oak', 'walnut'];

export const GET: APIRoute = ({ site }) => {
  const it = useT('it');
  const en = useT('en');
  const righe: Record<string, { cents: number; kind: 'original' | 'print'; lato: number; nome: { it: string; en: string }; det: { it: string; en: string }; img: string | null }> = {};
  for (const art of getArtworks()) {
    let img: string | null = null;
    try {
      const src = getArtworkImage(art.id, 'thumbnail', { fallbackWidth: 'original' }).src;
      img = /\.jpe?g$/i.test(src) && site ? new URL(src, site).href : null;
    } catch { img = null; }
    const titolo = { it: art.title, en: art.titleEn ?? art.title };
    const ed = art.edition;
    const orig = toCartProduct(art, 'it');
    if (orig && ed) {
      const n = ed.nextNumber ?? 0;
      righe[lineKey(orig)] = {
        cents: orig.unitPriceCents, kind: 'original', lato: orig.longestSideCm ?? 0, nome: titolo, img,
        det: {
          it: `Edizione limitata, copia n° ${n} di ${ed.size}, ${ed.dimensions.widthCm} × ${ed.dimensions.heightCm} cm, firmata e numerata`,
          en: `Limited edition, copy no. ${n} of ${ed.size}, ${ed.dimensions.widthCm} × ${ed.dimensions.heightCm} cm, signed and numbered`,
        },
      };
    }
    const opz = getPrintOptions(art, { formats: 'all' });
    if (!opz) continue;
    for (const f of opz.formats) for (const m of MATERIALI) for (const c of CORNICI) {
      const p = toPrintCartProduct(art, f.id, m, 'it', {}, c);
      if (!p) continue;
      const det = (t: typeof it, cm: string) => [
        `${cm} ${f.widthCm} × ${f.heightCm} cm`, t(`carte.${m}.breve`), t(`cornici.${c}.breve`),
      ].join(', ');
      righe[lineKey(p)] = {
        cents: p.unitPriceCents, kind: 'print', lato: Math.max(f.widthCm, f.heightCm), nome: titolo, img,
        det: { it: det(it, 'Stampa'), en: det(en, 'Print') },
      };
    }
  }
  const listino = {
    generato: new Date().toISOString(),
    righe,
    maxStampe: MAX_PRINT_QUANTITY,
    preparazione: PREPARATION_BUSINESS_DAYS,
    spedizioni: SHIPPING_RATES,
    zone: ZONE_COUNTRIES,
    paesi: SHIPPABLE_COUNTRIES,
  };
  return new Response(JSON.stringify(listino), { headers: { 'Content-Type': 'application/json' } });
};
