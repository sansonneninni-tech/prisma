/**
 * Pagamento con Stripe Checkout (sito Ninni Sansonne).
 *
 * Il browser manda le righe del carrello (chiave + quantità + prezzo visto) e il paese; qui i prezzi si rileggono dal
 * listino generato a ogni build (dist/listino.json, copiato accanto a questo file da scripts/netlify-build.sh), si
 * calcola la spedizione della zona e si apre una sessione Stripe Checkout. Risposta: { url } della pagina Stripe.
 *
 * Variabile d'ambiente su Netlify: STRIPE_SECRET_KEY (sk_test_… per provare, sk_live_… per vendere davvero).
 * Senza chiave risponde 503 e il sito dice di scrivere per comprare.
 * Nessuna libreria: una sola chiamata HTTPS all'API di Stripe.
 */
import listino from './listino.json' with { type: 'json' };

type Lang = 'it' | 'en';
type Zona = 'italy' | 'eu' | 'uk-ch' | 'asia' | 'world';
interface Riga { cents: number; kind: 'original' | 'print'; lato: number; nome: Record<Lang, string>; det: Record<Lang, string>; img: string | null }
interface Tariffe {
  original: { perItemCents: number; insuranceRate: number; insuranceMinCents: number; oversizeSurchargeCents: number };
  print: { firstItemCents: number; additionalItemCents: number; freeAboveCents: number | null };
  deliveryDays: { min: number; max: number };
}
const RIGHE = listino.righe as Record<string, Riga>;
const TARIFFE = listino.spedizioni as Record<Zona, Tariffe>;
const ZONE = listino.zone as Record<Exclude<Zona, 'world'>, string[]>;
const PAESI = listino.paesi as string[];
const OVERSIZE_CM = 150;

const NOMI_ZONA: Record<Zona, Record<Lang, string>> = {
  italy: { it: 'Spedizione in Italia', en: 'Shipping to Italy' },
  eu: { it: 'Spedizione in Europa', en: 'Shipping to Europe' },
  'uk-ch': { it: 'Spedizione Regno Unito, Svizzera, Norvegia', en: 'Shipping to UK, Switzerland, Norway' },
  asia: { it: 'Spedizione in Asia', en: 'Shipping to Asia' },
  world: { it: 'Spedizione internazionale', en: 'International shipping' },
};

function zonaDi(paese: string): Zona {
  for (const [z, lista] of Object.entries(ZONE) as [Exclude<Zona, 'world'>, string[]][]) if (lista.includes(paese)) return z;
  return 'world';
}
/** Paesi della stessa zona fra quelli serviti: Stripe fa scegliere l'indirizzo solo lì, così la spedizione è giusta. */
function paesiZona(z: Zona): string[] {
  return PAESI.filter((p) => zonaDi(p) === z);
}

/** Stessa regola di @ne/core pricing/shipping.ts (calculateShipping). */
function spedizione(righe: { r: Riga; q: number }[], z: Zona): number {
  const t = TARIFFE[z];
  let orig = 0, stampe = 0, nStampe = 0;
  for (const { r, q } of righe) {
    if (r.kind === 'original') {
      orig += t.original.perItemCents * q;
      if (r.lato > OVERSIZE_CM) orig += t.original.oversizeSurchargeCents * q;
      orig += Math.max(Math.round(r.cents * t.original.insuranceRate), t.original.insuranceMinCents) * q;
    } else { nStampe += q; stampe += r.cents * q; }
  }
  let sp = 0;
  if (nStampe > 0) {
    const gratis = t.print.freeAboveCents !== null && stampe >= t.print.freeAboveCents;
    sp = gratis ? 0 : t.print.firstItemCents + t.print.additionalItemCents * (nStampe - 1);
  }
  return orig + sp;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export default async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') return json(405, { errore: 'metodo' });
  const chiave = Netlify.env.get('STRIPE_SECRET_KEY');
  if (!chiave) return json(503, { errore: 'spento' });

  let corpo: { lang?: string; paese?: string; righe?: { key?: string; quantity?: number; cents?: number }[] };
  try { corpo = await req.json(); } catch { return json(400, { errore: 'corpo' }); }
  const lang: Lang = corpo.lang === 'it' ? 'it' : 'en';
  const paese = String(corpo.paese ?? '').toUpperCase();
  if (!PAESI.includes(paese)) return json(400, { errore: 'paese' });
  const zona = zonaDi(paese);
  const lista = Array.isArray(corpo.righe) ? corpo.righe.slice(0, 30) : [];
  if (!lista.length) return json(400, { errore: 'vuoto' });

  const righe: { key: string; r: Riga; q: number }[] = [];
  const viste = new Set<string>();
  for (const x of lista) {
    const key = String(x.key ?? '');
    const r = RIGHE[key];
    if (!r || viste.has(key)) return json(409, { errore: 'prezzo', key });
    viste.add(key);
    const max = r.kind === 'original' ? 1 : listino.maxStampe;
    const q = Math.floor(Number(x.quantity));
    if (!(q >= 1 && q <= max)) return json(400, { errore: 'quantita', key });
    // il prezzo che il cliente ha visto deve essere quello del listino: se è cambiato, si ricarica la pagina
    if (Number(x.cents) !== r.cents) return json(409, { errore: 'prezzo', key });
    righe.push({ key, r, q });
  }

  const origine = new URL(req.url).origin;
  const sp = spedizione(righe, zona);
  const tar = TARIFFE[zona];
  const prep = Math.max(...righe.map(({ r }) => (r.kind === 'original' ? listino.preparazione.original : listino.preparazione.print)));

  const f = new URLSearchParams();
  f.set('mode', 'payment');
  f.set('locale', lang);
  f.set('success_url', `${origine}/${lang}/grazie/?s={CHECKOUT_SESSION_ID}`);
  f.set('cancel_url', `${origine}/${lang}/carrello/?annullato=1`);
  f.set('billing_address_collection', 'auto');
  f.set('phone_number_collection[enabled]', 'true');
  paesiZona(zona).forEach((p, i) => f.set(`shipping_address_collection[allowed_countries][${i}]`, p));
  f.set('shipping_options[0][shipping_rate_data][type]', 'fixed_amount');
  f.set('shipping_options[0][shipping_rate_data][display_name]', NOMI_ZONA[zona][lang]);
  f.set('shipping_options[0][shipping_rate_data][fixed_amount][amount]', String(sp));
  f.set('shipping_options[0][shipping_rate_data][fixed_amount][currency]', 'eur');
  f.set('shipping_options[0][shipping_rate_data][delivery_estimate][minimum][unit]', 'business_day');
  f.set('shipping_options[0][shipping_rate_data][delivery_estimate][minimum][value]', String(prep + tar.deliveryDays.min));
  f.set('shipping_options[0][shipping_rate_data][delivery_estimate][maximum][unit]', 'business_day');
  f.set('shipping_options[0][shipping_rate_data][delivery_estimate][maximum][value]', String(prep + tar.deliveryDays.max));
  righe.forEach(({ r, q }, i) => {
    const b = `line_items[${i}]`;
    f.set(`${b}[quantity]`, String(q));
    f.set(`${b}[price_data][currency]`, 'eur');
    f.set(`${b}[price_data][unit_amount]`, String(r.cents));
    f.set(`${b}[price_data][product_data][name]`, r.nome[lang]);
    f.set(`${b}[price_data][product_data][description]`, r.det[lang]);
    if (r.img) f.set(`${b}[price_data][product_data][images][0]`, r.img);
  });
  // per ritrovare l'ordine nella dashboard: le righe con le loro chiavi (formato, carta, cornice)
  f.set('metadata[righe]', righe.map(({ key, q }) => `${q}× ${key}`).join(', ').slice(0, 500));
  f.set('metadata[paese_carrello]', paese);
  f.set('payment_intent_data[description]', righe.map(({ r, q }) => `${q}× ${r.nome.it}`).join(', ').slice(0, 500));

  const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${chiave}`, 'Content-Type': 'application/x-www-form-urlencoded', 'Stripe-Version': '2024-06-20' },
    body: f,
  });
  const dati = (await res.json().catch(() => ({}))) as { url?: string; error?: { message?: string } };
  if (!res.ok || !dati.url) {
    console.error('Stripe:', res.status, dati.error?.message);
    return json(502, { errore: 'stripe' });
  }
  return json(200, { url: dati.url });
};

export const config = { path: '/api/checkout' };
