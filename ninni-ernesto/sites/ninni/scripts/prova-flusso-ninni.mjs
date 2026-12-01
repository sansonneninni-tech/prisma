/**
 * Ninni Sansonne — prova del flusso d'acquisto: home (zero scroll, solo foto di Ninni, nome → catalogo), edizione
 * limitata (Volto) + stampa con carta e cornice (Pugno), carrello, «Vai al pagamento» verso Stripe.
 * La funzione /api/checkout qui è finta (route di Playwright): 1° giro risponde «spento» (503), 2° giro un url Stripe.
 * Uso: node scripts/prova-flusso-ninni.mjs --base http://localhost:4333 [--out DIR]
 */
const { chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
const a = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const B = a('--base', 'http://localhost:4333').replace(/\/$/, '');
const OUT = a('--out', null);
let ko = 0;
const ok = (c, m) => { if (!c) ko++; console.log(c ? '✓' : '✗', m); };
const b = await chromium.launch();
for (const [w, h] of [[1440, 900], [390, 844]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 768 });
  await ctx.addInitScript(() => { try { localStorage.setItem('galleria:cookie:v1', JSON.stringify({ necessari: true, statistici: false, marketing: false, data: 'prova' })); } catch {} });
  const p = await ctx.newPage();
  const errori = []; p.on('pageerror', (e) => errori.push(String(e))); p.on('console', (m) => m.type() === 'error' && !/api\/checkout|503/.test(m.text()) && errori.push(m.text()));
  const shot = async (n) => OUT && p.screenshot({ path: `${OUT}/${n}_${w}.png` });
  let inviato = null, risposta = 'spento';
  await p.route('**/api/checkout', async (r) => {
    inviato = JSON.parse(r.request().postData() || '{}');
    if (risposta === 'spento') return r.fulfill({ status: 503, contentType: 'application/json', body: '{"errore":"spento"}' });
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ url: `${B}/it/grazie/?s=cs_test_prova` }) });
  });
  // home
  await p.goto(B + '/it/', { waitUntil: 'networkidle' }); await p.waitForTimeout(600);
  await shot('home');
  const alt = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  ok(alt <= 0, `${w}: home senza scorrimento (${alt})`);
  const t0 = await p.locator('.mz-v').first().evaluate((e) => e.style.transform); await p.waitForTimeout(400);
  ok(t0 !== await p.locator('.mz-v').first().evaluate((e) => e.style.transform), `${w}: le foto si muovono`);
  ok(await p.locator('.mz-v').count() === 8, `${w}: 8 foto, solo di Ninni`);
  const nome = await p.locator('.mz-nome__h').innerText();
  ok(/Ninni\s+Sansonne/.test(nome), `${w}: nome «${nome.replace(/\s+/g, ' ')}»`);
  const largo = await p.evaluate(() => { const h = document.querySelector('.mz-nome__h'); return [h.scrollWidth, h.parentElement.clientWidth]; });
  ok(largo[0] <= largo[1] + 1, `${w}: il nome sta nella larghezza (${largo.join(' / ')})`);
  await p.locator('[data-what-apri]').click(); await p.waitForTimeout(300);
  const voci = await p.locator('[data-what-menu] .what__a').allInnerTexts();
  ok(voci.some((v) => /Chi sono/.test(v)), `${w}: What? apre ${voci.join(' / ')}`);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  ok(await p.locator('.hd__shop').getAttribute('href') === '/it/ninni/', `${w}: Shop porta al catalogo`);
  ok(/Ernesto/.test(await p.content()) === false, `${w}: nessun Ernesto nella home`);
  await p.locator('.mz-nome__a').click(); await p.waitForURL('**/it/ninni/');
  ok(true, `${w}: il nome apre il catalogo`);
  await shot('catalogo');
  // edizione
  await p.goto(B + '/it/ninni/volto/', { waitUntil: 'networkidle' });
  await p.locator('#sk-tab-o').click(); await p.waitForTimeout(200);
  await p.locator('[data-acq-form="o"] [data-acq-btn]').click(); await p.waitForTimeout(700);
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('ne:cart:v1') || '[]').length) === 1, `${w}: edizione nel carrello`);
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  // stampa con cornice
  await p.goto(B + '/it/ninni/pugno/', { waitUntil: 'networkidle' });
  await p.locator('[data-acq-form="s"] input[name="cornice"][value="oak"]').check({ force: true }); await p.waitForTimeout(150);
  await p.locator('[data-acq-form="s"] [data-acq-btn]').click(); await p.waitForTimeout(700);
  const righe = await p.evaluate(() => JSON.parse(localStorage.getItem('ne:cart:v1') || '[]').map((r) => r.key));
  ok(righe.length === 2 && righe.some((k) => /oak/.test(k)), `${w}: stampa con rovere nel carrello (${righe.join(', ')})`);
  // il cassetto porta alla pagina carrello
  ok(await p.locator('[data-cassetto] a.btn, .cassetto a.btn').first().getAttribute('href').catch(() => null) === '/it/carrello/', `${w}: il cassetto porta al carrello`);
  // carrello → pagamento
  await p.goto(B + '/it/carrello/', { waitUntil: 'networkidle' }); await p.waitForTimeout(300);
  await shot('carrello');
  const testo = await p.locator('main').innerText();
  ok(!/IVA|rate|Scalapay|4242/i.test(testo), `${w}: carrello senza IVA, rate né carta finta`);
  ok(/Stripe/.test(testo), `${w}: il carrello dice che si paga su Stripe`);
  await p.locator('[data-car-procedi]').click(); await p.waitForTimeout(500);
  ok(inviato?.paese === 'IT' && inviato.righe.length === 2 && inviato.righe.every((r) => r.key && r.cents > 0), `${w}: righe mandate al pagamento (${inviato?.righe.map((r) => r.key).join(', ')})`);
  const errore = await p.locator('[data-car-errore]').innerText();
  ok(/scrivimi/i.test(errore), `${w}: senza Stripe attivo dice di scrivere («${errore}»)`);
  await shot('carrello-spento');
  risposta = 'ok';
  await p.locator('[data-car-procedi]').click();
  await p.waitForURL('**/it/grazie/**', { timeout: 5000 }).catch(() => {});
  await p.waitForTimeout(500);
  ok(/grazie/.test(p.url()), `${w}: dopo il pagamento si arriva a Grazie`);
  ok(await p.evaluate(() => JSON.parse(localStorage.getItem('ne:cart:v1') || '[]').length) === 0, `${w}: carrello svuotato`);
  await shot('grazie');
  // chi sono
  await p.goto(B + '/it/chi-sono/', { waitUntil: 'networkidle' });
  const cs = await p.locator('main').innerText();
  ok(!/Ernesto|siamo/i.test(cs), `${w}: chi sono senza Ernesto`);
  await shot('chi-sono');
  ok(errori.length === 0, `${w}: console pulita ${errori.slice(0, 3).join(' | ')}`);
  await ctx.close();
}
await b.close();
console.log(ko ? `${ko} da sistemare` : 'tutto a posto');
process.exit(ko ? 1 : 0);
