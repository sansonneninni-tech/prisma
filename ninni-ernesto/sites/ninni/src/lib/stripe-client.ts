/**
 * «Vai al pagamento» della pagina carrello: manda righe e paese a /api/checkout (netlify/checkout.mts), che apre
 * una sessione Stripe Checkout; poi si va sulla pagina di Stripe. Errori: una riga sotto il bottone.
 *   503 spento  → pagamenti non ancora attivi (manca la chiave Stripe su Netlify): scrivimi per comprare
 *   409 prezzo  → un prezzo è cambiato con l'ultima pubblicazione: ricarica
 */
import { $cart, $cartCountry } from '@ne/core/cart';
import { readTranslator } from '@ne/core/ui';

export function collegaPagamento(root: HTMLElement, bottone: HTMLButtonElement, nota: HTMLElement): () => void {
  const t = readTranslator(root);
  const lang = root.dataset.lang === 'it' ? 'it' : 'en';
  const email = root.dataset.email ?? '';
  const testo = bottone.textContent ?? '';
  let occupato = false;

  const errore = (chiave: string) => {
    nota.textContent = t(chiave, { email });
    nota.hidden = false;
  };

  const onClick = async () => {
    if (occupato) return;
    const righe = $cart.get().map((l) => ({ key: l.key, quantity: l.quantity, cents: l.unitPriceCents }));
    const paese = $cartCountry.get();
    if (!righe.length) return;
    if (!paese) { root.querySelector<HTMLSelectElement>('[data-car-paese]')?.focus(); return; }
    occupato = true;
    nota.hidden = true;
    bottone.setAttribute('aria-busy', 'true');
    bottone.textContent = t('galleria.acquisto.stripe_attendi');
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lang, paese, righe }),
      });
      const dati = (await res.json().catch(() => ({}))) as { url?: string; errore?: string };
      if (res.ok && dati.url) { location.assign(dati.url); return; }
      errore(dati.errore === 'spento' || res.status === 404 ? 'galleria.acquisto.stripe_spento'
        : dati.errore === 'prezzo' ? 'galleria.acquisto.stripe_cambiato' : 'galleria.acquisto.stripe_errore');
    } catch {
      errore('galleria.acquisto.stripe_errore');
    }
    occupato = false;
    bottone.removeAttribute('aria-busy');
    bottone.textContent = testo;
  };
  // tornando indietro dalla pagina di Stripe (bfcache) il bottone torna com'era
  const onShow = (e: PageTransitionEvent) => { if (e.persisted) { occupato = false; bottone.removeAttribute('aria-busy'); bottone.textContent = testo; } };
  bottone.addEventListener('click', onClick);
  addEventListener('pageshow', onShow);
  return () => { bottone.removeEventListener('click', onClick); removeEventListener('pageshow', onShow); };
}
