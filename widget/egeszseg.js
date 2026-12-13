// Health Centre — iPhone-widget és reggeli értesítés (Scriptable-szkript)
//
// Mit tud:
//  • widget a kezdőképernyőn: kicsi („allapot” vagy „kovetkezo” paraméterrel), közepes, nagy;
//  • reggeli értesítés + felolvasás szövege: a 7:15-ös automatizmus a „reggel” nevű példányt
//    futtatja (ugyanez a fájl „Egészség reggel” néven) — az mindig csak értesít, menü nélkül.
//    Ok: a Scriptable mai „Run Script” művelete az appban futtat, és bemenetet sem ad át, így
//    a szkript nem tudja megkülönböztetni az automatizmust attól, hogy az appban megnyitottad.
//    Ha valami az appon és a widgeten kívül futtatja, név nélkül is értesít; az „ertesites”
//    paraméter is működik.
//  • az értesítés végén, új sorban a kamra „Hamarosan lejár”-ja (GET /nutrition, ugyanazzal az
//    olvasókulccsal; ugyanaz a szabály, mint a kamra.html-ben). A widget KÉPÉN nincs kamra.
//
// Az adat a privát végpontról jön (ugyanaz, amit a dashboard olvas). A cím és az olvasókulcs a
// telefon kulcskarikájában (Keychain) van — a szkriptben NINCS titok, ezért lehet nyilvános.
// Párosítás: az első futáskor az appban bemásolod ugyanazt a linket, amivel a Safarit
// párosítottad: …/health/#api=…&key=…
//
// Reggeli vagy esti nézet: az ADAT ideje dönti el (a 20:00-s sync után esti), nem a telefon
// órája — így régi adat sosem látszik frissnek. Ha az adat nem mai, a widget és az értesítés
// ezt mondja, és nem ad régi számokból tanácsot; 7:30-tól — ha a telefon elérte a szervert, és
// ott sincs mai adat — azt is, hogy az óra nem küldött adatot (szinkronizáld a Garmin Connectben).
//
// A tiszta függvényeket a tests/widget_checks.js Node-ban, hamis Scriptable-környezettel futtatja.

const KC_API = 'healthcentre.api';
const KC_KEY = 'healthcentre.key';
const CACHE_FILE = 'healthcentre-utolso.json';
const ESTI_ORA = 17;                     // ennél későbbi (mai) adat → esti nézet
// Ettől (helyi idő) a hiányzó mai adat oka jellemzően az, hogy az óra nem szinkronizált: a
// reggeli sync addigra lefutott. Előtte a sync még várható (2026-11-18).
const ORA_GYANU = '07:30';
const ORA_SZOVEG = 'Az óra ma még nem küldött adatot — szinkronizáld a Garmin Connectben.';

const NAPOK = ['vasárnap', 'hétfő', 'kedd', 'szerda', 'csütörtök', 'péntek', 'szombat'];
const HONAPOK = ['jan.', 'febr.', 'márc.', 'ápr.', 'máj.', 'jún.', 'júl.', 'aug.', 'szept.', 'okt.', 'nov.', 'dec.'];

// ── Tiszta függvények ────────────────────────────────────────────────────────

const ket = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${ket(d.getMonth() + 1)}-${ket(d.getDate())}`;
const hm = d => `${ket(d.getHours())}:${ket(d.getMinutes())}`;
const plusNap = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const nagybetu = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

// "YYYY-MM-DD HH:MM" (a synced_at alakja) → helyi Date, vagy null.
function parseStamp(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(s == null ? '' : s));
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  return isNaN(d) || d.getMonth() !== +m[2] - 1 ? null : d;
}

// A Safari-párosító link (…/health/#api=…&key=…) → {api, key}, vagy null.
function parseLink(text) {
  const s = String(text == null ? '' : text).trim();
  const i = s.indexOf('#');
  if (i < 0) return null;
  const p = {};
  for (const part of s.slice(i + 1).split('&')) {
    const j = part.indexOf('=');
    if (j < 0) continue;
    try { p[part.slice(0, j)] = decodeURIComponent(part.slice(j + 1)); } catch (e) { return null; }
  }
  const api = String(p.api || '').replace(/\/+$/, '');
  const key = String(p.key || '');
  if (!/^https:\/\/[A-Za-z0-9.-]+(:\d+)?$/.test(api)) return null;
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(key)) return null;
  return {api, key};
}

const szam = v => (typeof v === 'number' && isFinite(v) ? v : null);
const kiir = v => (v == null ? '—' : String(v));

function alvas(h) {
  const v = szam(h);
  return v == null || v < 1 ? '—' : `${(Math.round(v * 10) / 10).toFixed(1)} ó`;
}

function napCimke(d) {
  return `${HONAPOK[d.getMonth()]} ${d.getDate()}., ${NAPOK[d.getDay()]}`;
}

// A sync napi terve (day_plan.today.recovery) → szó és hangulat. Az ismeretlen ismeretlen marad.
function szint(recovery) {
  return {high: {szo: 'Jó', tonus: 'jo'}, moderate: {szo: 'Közepes', tonus: 'figyel'},
          low: {szo: 'Pihenős', tonus: 'rossz'}}[recovery] || {szo: 'Ismeretlen', tonus: 'semleges'};
}
function edzes(recovery) {
  return {high: 'a kemény edzés is mehet', moderate: 'könnyű edzés', low: 'pihenőnap'}[recovery] || null;
}

// A teendő-összegző (tasks) a widgetnek. null (a Things nem olvasható) → ismeretlen, nem nulla.
function teendok(tasks) {
  if (!tasks || typeof tasks !== 'object') return {ismert: false, ma: null, lejart: null, nyitott: null, elso: null, lista: []};
  const tetelek = v => (tasks[v] && Array.isArray(tasks[v].tasks) ? tasks[v].tasks.filter(t => t && typeof t === 'object' && t.name) : []);
  const forras = t => ({things: 'Things', google: 'Google'})[t.source] || '';
  const lista = tetelek('overdue').map(t => ({nev: String(t.name), mikor: 'lejárt', forras: forras(t)}))
    .concat(tetelek('today').map(t => ({nev: String(t.name), mikor: 'ma', forras: forras(t)})));
  const db = v => (tasks[v] && szam(tasks[v].count) != null ? tasks[v].count : tetelek(v).length);
  return {ismert: true, ma: db('today'), lejart: db('overdue'), nyitott: db('today') + db('overdue'),
          elso: lista[0] || null, lista: lista.slice(0, 3)};
}

// A naptár (calendar[]) → időrendben, Date-tel; az egész napos esemény kezdete null.
function esemenyek(calendar) {
  const out = [];
  for (const e of Array.isArray(calendar) ? calendar : []) {
    if (!e || typeof e !== 'object' || typeof e.start_date !== 'string') continue;
    const datum = e.start_date.slice(0, 10), ido = /^\d{2}:\d{2}$/.test(e.time || '') ? e.time : '';
    const start = ido ? parseStamp(`${datum} ${ido}`) : null;
    if (ido && !start) continue;
    out.push({datum, ido, cim: String(e.title || '').trim() || 'Esemény', start, egeszNap: !ido});
  }
  return out.sort((a, b) => (a.datum + (a.ido || '00:00')).localeCompare(b.datum + (b.ido || '00:00')));
}
const kovetkezo = (ev, most) => ev.find(e => e.start && e.datum === ymd(most) && e.start >= most) || null;
const elsoAznap = (ev, datum) => ev.find(e => e.start && e.datum === datum) || null;

// Az adat frissessége a néző mostjához mérve.
function frissesseg(d, most) {
  const t = parseStamp(d && d.synced_at);
  if (!t) return {t: null, maiAdat: false, cimke: 'frissítés ideje ismeretlen'};
  const maiAdat = ymd(t) === ymd(most);
  const tegnap = ymd(t) === ymd(plusNap(most, -1));
  const cimke = 'frissült ' + (maiAdat ? hm(t) : tegnap ? `tegnap ${hm(t)}` : `${HONAPOK[t.getMonth()]} ${t.getDate()}. ${hm(t)}`);
  return {t, maiAdat, cimke};
}

// Nincs mai adat — mi lehet az oka? 7:30-tól, ha a telefon elérte a szervert (hiba nélkül), és ott
// sincs mai adat: jellemzően az óra. Ha a letöltés nem sikerült, az okot nem tudjuk — nem az órát
// hibáztatjuk.
const oraGyanus = (most, hiba) => !hiba && hm(most) >= ORA_GYANU;
function nincsMaiTanacs(most, hiba) {
  if (oraGyanus(most, hiba)) return ORA_SZOVEG;
  return hm(most) < ORA_GYANU ? 'A mai adat még nem jött meg — 7:00 után frissül.' : 'A mai adat még nem jött meg.';
}

// A widgetek és az értesítés közös nézet-modellje. hiba: a friss letöltés hibája (ilyenkor a
// helyben mentett adat jön), vagy null.
// Az elmúlt (legfeljebb) 7 éjszaka alvás-pontszáma (garmin.sleep_week) a mini oszlopokhoz.
function alvasHet(g) {
  const het = Array.isArray(g.sleep_week) ? g.sleep_week : [];
  return het.filter(x => x && szam(x.score) != null).slice(-7).map(x => Math.max(0, Math.min(100, x.score)));
}

function model(d, most, hiba) {
  d = d && typeof d === 'object' ? d : {};
  const g = d.garmin || {}, fr = frissesseg(d, most), tk = teendok(d.tasks), ev = esemenyek(d.calendar);
  const recovery = ((d.day_plan || {}).today || {}).recovery;
  const este = fr.maiAdat && fr.t.getHours() >= ESTI_ORA;
  const het = alvasHet(g);
  if (este) {
    const bb = szam(g.bb_current), holnap = elsoAznap(ev, ymd(plusNap(most, 1)));
    const sz = bb == null ? {szo: 'Ismeretlen', tonus: 'semleges'} : bb < 35 ? {szo: 'Alacsony', tonus: 'figyel'} : {szo: 'Rendben', tonus: 'jo'};
    const tanacs = bb != null && bb < 35
      ? `Lassíts: feküdj le időben${holnap ? ` — holnap ${holnap.ido}-kor ${holnap.cim}` : ''}.`
      : holnap && holnap.ido < '09:00' ? `Holnap korán kezdesz: ${holnap.ido} ${holnap.cim}.`
      : holnap ? `Holnap az első esemény: ${holnap.ido} ${holnap.cim}.` : 'Holnapra nincs időpontos esemény.';
    const lepes = szam(g.steps) == null ? '—' : String(g.steps).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return {
      este: true, fr, cimke: `Ma este · ${NAPOK[most.getDay()]}`, rovidCimke: `Ma este · ${NAPOK[most.getDay()]}`,
      paletta: bb == null ? 'ismeretlen' : bb < 35 ? 'este-alacsony' : 'este', fejIkon: 'moon.stars.fill',
      szintFelirat: bb == null ? 'Ismeretlen' : bb < 35 ? 'Alacsony\nakku' : 'Rendben', het,
      ikonSorok: [{ikon: 'figure.walk', szoveg: lepes},
                  {ikon: 'checklist', szoveg: tk.ismert ? `${tk.nyitott} nyitott` : 'ismeretlen'},
                  {ikon: 'calendar', szoveg: holnap ? `holnap ${holnap.ido}` : 'holnap szabad'}],
      tanacsWidget: tanacs,
      statok: [{ertek: kiir(bb), nev: 'body battery'},
               {ertek: szam(g.steps) == null ? '—' : String(g.steps).replace(/\B(?=(\d{3})+(?!\d))/g, ' '), nev: 'lépés'},
               {ertek: kiir(tk.nyitott), nev: 'nyitott teendő'}],
      szint: sz, tanacs, rovid: bb != null && bb < 35 ? 'Korán ágyba' : bb == null ? '—' : 'Rendben vagy',
      nagySzam: {cimke: 'Body battery', ertek: kiir(bb)},
      kov: {cimke: 'Holnap', esemeny: holnap, ures: 'Nincs időpontos esemény', teendoCimke: 'Még ma'},
      also: holnap ? `Holnap ${holnap.ido} ${holnap.cim}` : 'Holnap nincs időpontos esemény',
      tk, naptar: ev.filter(e => e.datum === ymd(plusNap(most, 1))).slice(0, 3), naptarCim: 'Holnap',
    };
  }
  const sz = fr.maiAdat ? szint(recovery) : {szo: 'Ismeretlen', tonus: 'semleges'};
  const ed = fr.maiAdat ? edzes(recovery) : null;
  const teendoResz = !tk.ismert ? null : tk.lejart > 0 ? 'kezdd a lejárt teendővel'
    : tk.ma > 0 ? `${tk.ma} mai teendő vár` : 'nincs határidős teendőd';
  const tanacs = !fr.maiAdat ? nincsMaiTanacs(most, hiba)
    : ed == null ? `Az óra adata ma hiányzik${teendoResz ? `; ${teendoResz}` : ''}.`
    : `${sz.szo} nap: ${ed}${teendoResz ? `, és ${teendoResz}` : ''}.`;
  const kov = kovetkezo(ev, most);
  const tanacsWidget = fr.maiAdat && ed != null ? `${nagybetu(ed)}${teendoResz ? `, és ${teendoResz}` : ''}.` : tanacs;
  return {
    este: false, fr, cimke: `Ma · ${napCimke(most)}`, rovidCimke: `Ma · ${NAPOK[most.getDay()]}`,
    paletta: fr.maiAdat ? ({high: 'jo', moderate: 'kozepes', low: 'piheno'}[recovery] || 'ismeretlen') : 'ismeretlen',
    fejIkon: 'sun.max.fill', het, tanacsWidget,
    szintFelirat: sz.szo === 'Ismeretlen' ? 'Nincs mai\nadat' : `${sz.szo}\nnap`,
    ikonSorok: [{ikon: 'moon.fill', szoveg: fr.maiAdat ? alvas(g.sleep_hours) : '—'},
                {ikon: 'battery.75', szoveg: fr.maiAdat ? kiir(szam(g.bb_current)) : '—'},
                {ikon: 'checklist', szoveg: !tk.ismert ? 'ismeretlen' : `${tk.nyitott}` + (tk.lejart > 0 ? ` · ${tk.lejart} lejárt` : '')}],
    statok: [{ertek: fr.maiAdat ? kiir(szam(g.readiness_score)) : '—', nev: 'readiness'},
             {ertek: fr.maiAdat ? alvas(g.sleep_hours) : '—', nev: 'alvás'},
             {ertek: fr.maiAdat ? kiir(szam(g.bb_current)) : '—', nev: 'body battery'}],
    szint: sz, tanacs, rovid: ed ? nagybetu(ed) : '—',
    nagySzam: {cimke: 'Readiness', ertek: fr.maiAdat ? kiir(szam(g.readiness_score)) : '—'},
    kov: {cimke: 'Következő', esemeny: kov, ures: 'Ma nincs több esemény', teendoCimke: 'Első teendő'},
    also: kov ? `${kov.ido} ${kov.cim}` : 'Ma nincs több esemény',
    tk, naptar: ev.filter(e => e.datum === ymd(most) && (!e.start || e.start >= most)).slice(0, 3), naptarCim: 'Naptár',
  };
}

// Kimondható idő: "10:00" → "10 órakor", "07:30" → "7 óra 30-kor".
function kimondIdo(ido) {
  const [h, m] = ido.split(':');
  return m === '00' ? `${+h} órakor` : `${+h} óra ${m}-kor`;
}

// A reggeli értesítés: cím, szöveg és felolvasható változat.
function reggeliUzenet(d, most, hiba) {
  const m = model(d, most, hiba);
  if (!m.fr.maiAdat) {
    const cim = 'Reggeli állapot — még nincs mai adat';
    if (oraGyanus(most, hiba)) {
      return {cim, szoveg: `${ORA_SZOVEG} A legutóbbi adat: ${m.fr.cimke}.`,
              beszed: 'Az óra ma még nem küldött adatot. Szinkronizáld a Garmin Connectben.'};
    }
    const uzenet = `A reggeli adat még nem frissült (${m.fr.cimke}). Nézd meg később a widgeten.`;
    return {cim, szoveg: uzenet, beszed: uzenet};
  }
  if (m.este) {
    // Este futtatva (kézzel): az esti állapot, nem a reggeli címkékkel az esti számok.
    const [bbE, , nyitott] = m.statok.map(s => s.ertek);
    const szoveg = `Body battery ${bbE} · ${nyitott} nyitott teendő. ${m.tanacs}`;
    return {cim: 'Esti állapot', szoveg, beszed: szoveg.replace(/ · /g, ', ').replace(/—/g, 'ismeretlen')};
  }
  const [r, a, bb] = m.statok.map(s => s.ertek);
  const kov = kovetkezo(esemenyek(d.calendar), most);
  const cim = m.szint.szo === 'Ismeretlen' ? 'Jó reggelt' : `Jó reggelt — ${m.szint.szo.toLowerCase()} nap`;
  const szoveg = `Readiness ${r} · alvás ${a === '—' ? '—' : a.replace(' ó', ' óra')} · body battery ${bb}. ${m.tanacs}` +
    (kov ? ` Első esemény: ${kov.ido} ${kov.cim}.` : '');
  const beszed = `Jó reggelt! Readiness ${r}, alvás ${a === '—' ? 'ismeretlen' : a.replace(' ó', ' óra').replace('.', ',')}, ` +
    `body battery ${bb}. ${m.tanacs}` + (kov ? ` Első esemény ${kimondIdo(kov.ido)}: ${kov.cim}.` : '');
  return {cim, szoveg, beszed: beszed.replace(/—/g, 'ismeretlen')};
}

// ── Kamra: „Hamarosan lejár” a reggeli értesítésbe ──────────────────────────────
// UGYANAZ a szabály és táblázat, mint a kamra.html-ben (SOON, SHELF, expiry): a lap és ez a
// szkript nem tölthet közös fájlt, ezért a tests/page_checks.js a táblázatot sorról sorra, a
// szabályt pedig egy nagy mátrixon veti össze a lap kirajzolt listájával. Ha a lapon változik,
// itt is kell — a próba szól.
const KAMRA_SOON = 3;                    // ennyi napon belül lejáró tétel (a lap SOON-ja)
const KAMRA_MAX = 4;                     // ennyi tétel fér az értesítés sorába; a többi: „és még N tétel”
const NEV_MAX = 28;                      // ennél hosszabb tételnév szóhatáron rövidül

// Felbontás utáni eltarthatóság: óvatos, általános irányelv napban — a kamra.html táblájának
// szó szerinti másolata (a magyarázat ott van). A csomag felirata (open_days) felülírja.
const NB = '(^|[^a-z0-9áéíóöőúüű])', NE = '($|[^a-z0-9áéíóöőúüű])';   // szóhatár ékezettel is
const SHELF = [
  {kind: 'sweet', hu: 'édesség', days: null, tags: ['en:chocolates', 'en:biscuits', 'en:confectioneries'], re: /csok|chocolate|keksz|biscuit|cookie|nápolyi|ostya|cukorka/},
  {kind: 'plant_milk', hu: 'növényi ital', days: 5, tags: ['en:milk-substitutes', 'en:plant-milks', 'en:plant-based-milk-alternatives', 'en:oat-based-drinks', 'en:soy-based-drinks', 'en:almond-based-drinks', 'en:rice-based-drinks', 'en:nut-based-drinks'],
   re: /(zab|szója|szoja|mandula|rizs|kesu|mogyoró|kókusz|kokusz)\s?-?\s?ital|növényi ital|\boat\b|oatly|alpro|\bsoy\b|almond/},
  {kind: 'sour_cream', hu: 'tejföl', days: 5, tags: ['en:sour-creams', 'en:fermented-creams'], re: /tejföl|tejfol|crème fraîche|creme fraiche|sour cream/},
  {kind: 'cream', hu: 'tejszín', days: 3, tags: ['en:creams', 'en:cooking-creams', 'en:whipping-creams'], re: /tejszín|tejszin|\bcream\b/},
  {kind: 'yogurt', hu: 'joghurt, kefir', days: 3, tags: ['en:yogurts', 'en:kefir', 'en:kefirs', 'en:fermented-milk-drinks', 'en:skyr'], re: /joghurt|jogurt|yogh?urt|kefir|skyr|aludttej/},
  {kind: 'fresh_cheese', hu: 'túró, friss sajt', days: 3, tags: ['en:fresh-cheeses', 'en:cottage-cheeses', 'en:cream-cheeses', 'en:mozzarella', 'en:ricotta', 'en:mascarpone', 'en:quarks'],
   re: /túró|turo|mozzarella|ricotta|mascarpone|cottage|krémsajt|kremsajt|cream cheese|tofu|feta/},
  {kind: 'hard_cheese', hu: 'kemény sajt', days: 21, tags: ['en:hard-cheeses', 'en:parmigiano-reggiano', 'en:grana-padano', 'en:pecorino'], re: /parmez|parmigiano|grana padano|pecorino|kemény sajt/},
  {kind: 'cheese', hu: 'sajt', days: 7, tags: ['en:cheeses'], re: /sajt|cheese|trappista|gouda|edami|cheddar|ementál|emmental/},
  {kind: 'milk', hu: 'friss tej', days: 3, tags: ['en:milks'], re: new RegExp(NB + '(tej|milk)' + NE)},
  {kind: 'butter', hu: 'vaj, margarin', days: 14, tags: ['en:butters', 'en:margarines'], re: /vaj\b|margarin|butter/},
  {kind: 'sliced_meat', hu: 'felvágott, sonka', days: 3, tags: ['en:hams', 'en:cooked-hams', 'en:sliced-meats', 'en:cold-cuts', 'en:sausages', 'en:salamis'],
   re: /sonka|felvágott|felvagott|párizsi|parizsi|virsli|szalámi|szalami|bacon|\bham\b|salami/},
  {kind: 'raw_meat', hu: 'nyers hús', days: 1, tags: ['en:meats', 'en:poultries', 'en:chickens'], re: /csirke|pulyka|darált|daralt|sertés|sertes|marha|hús\b|filé|chicken|beef|pork/},
  {kind: 'fish', hu: 'hal', days: 2, tags: ['en:fishes', 'en:seafood', 'en:smoked-salmons', 'en:canned-fishes', 'en:tunas'], re: /tonhal|lazac|makréla|makrela|szardínia|szardinia|hering|hal\b|salmon|tuna/},
  {kind: 'canned', hu: 'konzerv (felbontva, áttéve)', days: 3, tags: ['en:canned-foods'], re: /konzerv|kókusztej|kokusztej|coconut milk/},
  {kind: 'dip', hu: 'hummusz, krém, pástétom', days: 3, tags: ['en:hummus', 'en:dips', 'en:pates'], re: /hummus|humusz|hummusz|guacamole|tzatziki|pástétom|pastetom|májkrém|majkrem|padlizsánkrém/},
  {kind: 'juice', hu: 'gyümölcslé', days: 3, tags: ['en:fruit-juices', 'en:juices', 'en:vegetable-juices'], re: new RegExp('gyümölcslé|gyumolcsle|juice|smoothie|' + NB + 'lé' + NE)},
  {kind: 'tomato_sauce', hu: 'paradicsomszósz, pesto', days: 3, tags: ['en:tomato-sauces', 'en:pestos', 'en:pasta-sauces'], re: /passata|paradicsomszósz|paradicsom szósz|paradicsompüré|sűrített paradicsom|pesto|tésztaszósz/},
  {kind: 'bread', hu: 'kenyér, tortilla', days: 3, tags: ['en:breads', 'en:sliced-breads', 'en:tortillas', 'en:wraps'], re: /kenyér|kenyer|toast|zsemle|kifli|tortilla|\bwrap\b|bread/},
  {kind: 'condiment', hu: 'ketchup, mustár, majonéz', days: 30, tags: ['en:ketchup', 'en:mustards', 'en:mayonnaises'], re: /ketchup|mustár|mustar|majonéz|majonez|mayo/},
  {kind: 'jam', hu: 'lekvár, dzsem', days: 30, tags: ['en:jams', 'en:fruit-preserves', 'en:marmalades'], re: /lekvár|lekvar|dzsem|\bjam\b|marmalade|gyümölcskrém/},
  {kind: 'dry', hu: 'száraz áru (pehely, rizs, tészta, liszt)', days: 90, tags: ['en:cereal-flakes', 'en:rolled-oats', 'en:rices', 'en:pastas', 'en:flours', 'en:breakfast-cereals', 'en:mueslis', 'en:protein-powders'],
   re: /pehely|müzli|muzli|granola|rizs|tészta|teszta|spagetti|penne|liszt|fehérjepor|protein ?por|whey|\boats\b/},
];

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
// 'YYYY-MM-DD' → {y, m, d}, ha valódi naptári nap; különben null (a lap ymd-je).
function naptariNap(s) {
  const k = typeof s === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(s) : null;
  if (!k) return null;
  const y = +k[1], m = +k[2], d = +k[3], date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? {y, m, d} : null;
}
// Az irányelv egy termékre: a tárolt fajta, különben a név szavai; {kind, hu, days} vagy null.
function shelfGuide(p) {
  if (!isObj(p)) return null;
  let row = typeof p.kind === 'string' ? SHELF.find(r => r.kind === p.kind) : null;
  if (!row && typeof p.name === 'string') { const n = p.name.toLowerCase(); row = SHELF.find(r => r.re.test(n)) || null; }
  return row && row.days != null ? {kind: row.kind, hu: row.hu, days: row.days} : null;
}
function addDays(s, n) { const p = naptariNap(s); return p && Number.isInteger(n) ? ymd(new Date(p.y, p.m - 1, p.d + n)) : null; }
// Hány naptári nap van hátra (negatív: lejárt) — UTC-napokból, így az óraátállítás nem zavar.
function daysLeft(s, from) {
  const a = naptariNap(s), b = naptariNap(from);
  return a && b ? Math.round((Date.UTC(a.y, a.m - 1, a.d) - Date.UTC(b.y, b.m - 1, b.d)) / 864e5) : null;
}
const openDays = p => (isObj(p) && Number.isInteger(p.open_days) && p.open_days >= 1 && p.open_days <= 365 ? p.open_days : null);
// A tétel tényleges lejárata: a csomag dátuma és a felbontás + napok közül a korábbi; ha nincs
// szám (sem felirat, sem irányelv), a felbontásból NEM számolunk dátumot. from: 'printed' |
// 'opened' (irányelv) | 'label' (felirat).
function expiry(it, p) {
  if (!isObj(it)) return null;
  const printed = naptariNap(it.expires) ? it.expires : null, opened = naptariNap(it.opened) ? it.opened : null;
  if (!printed && !opened) return null;
  const label = openDays(p), guide = label == null ? shelfGuide(p) : null;
  const days = label != null ? label : guide ? guide.days : null;
  const byOpen = opened && days != null ? addDays(opened, days) : null;
  const date = printed && byOpen ? (byOpen < printed ? byOpen : printed) : printed || byOpen;
  const from = !date ? null : date === byOpen && date !== printed ? (label != null ? 'label' : 'opened') : 'printed';
  return {date, from};
}

// A /nutrition válasza → {products, pantry}, ha a lap is elfogadná (normDoc); különben null.
function kamraDok(j) {
  if (!isObj(j) || j.version !== 1 || !Number.isSafeInteger(j.rev)) return null;
  const products = j.products == null ? {} : isObj(j.products) ? j.products : null;
  const pantry = j.pantry == null ? [] : Array.isArray(j.pantry) ? j.pantry : null;
  return products && pantry ? {products, pantry} : null;
}

function rovidNev(s) {
  const t = typeof s === 'string' ? s.replace(/\s+/g, ' ').trim() : '';
  const b = Array.from(t);
  if (!b.length) return 'Névtelen tétel';
  if (b.length <= NEV_MAX) return t;
  const v = b.slice(0, NEV_MAX - 1).join(''), i = v.lastIndexOf(' ');
  return `${i >= 12 ? v.slice(0, i) : v}…`;
}

// A kamra → a KAMRA_SOON napon belül lejáró és a már lejárt tételek, dátum szerint (egyenlő
// dátumnál a kamra sorrendjében) — pontosan a lap „Hamarosan lejár”-ja. A nap a telefoné.
function lejarok(doc, most) {
  const products = doc && isObj(doc.products) ? doc.products : {};
  const prod = code => (typeof code === 'string' && Object.prototype.hasOwnProperty.call(products, code) && isObj(products[code]) ? products[code] : null);
  const ma = ymd(most);
  return (doc && Array.isArray(doc.pantry) ? doc.pantry : []).filter(isObj)
    .map(it => ({it, x: expiry(it, prod(it.code))}))
    .filter(o => o.x && o.x.date && daysLeft(o.x.date, ma) <= KAMRA_SOON)
    .sort((a, b) => (a.x.date < b.x.date ? -1 : a.x.date > b.x.date ? 1 : 0))
    .map(({it, x}) => ({nev: rovidNev(it.name), datum: x.date, n: daysLeft(x.date, ma), felbontva: x.from !== 'printed'}));
}

// Az értesítés kamra-sora: {szoveg, beszed}, vagy null (a kamrát nem kértük, vagy semmi nem
// jár le). Ha a kamra nem olvasható, azt mondja ki — nem hallgat el, és nem talál ki semmit.
function kamraSor(k, most) {
  if (!k) return null;
  if (!k.doc) return {szoveg: `Kamra: most nem olvasható (${k.hiba || 'ismeretlen hiba'}).`, beszed: 'A kamra most nem olvasható.'};
  const mind = lejarok(k.doc, most);
  if (!mind.length) return null;
  const lat = mind.slice(0, KAMRA_MAX), tobb = mind.length - lat.length;
  const lejart = lat.filter(x => x.n < 0), hamar = lat.filter(x => x.n >= 0);
  const mikor = n => (n === 0 ? 'ma' : n === 1 ? 'holnap' : `${n} nap múlva`);
  const bont = x => (x.felbontva ? ', felbontva' : '');
  const reszek = [], mondatok = [];
  if (lejart.length) {
    reszek.push(`lejárt: ${lejart.map(x => `${x.nev} (${-x.n} napja${bont(x)})`).join(', ')}`);
    mondatok.push(`lejárt: ${lejart.map(x => x.nev).join(', ')}.`);
  }
  if (hamar.length) {
    reszek.push(`hamarosan lejár: ${hamar.map(x => `${x.nev} (${mikor(x.n)}${bont(x)})`).join(', ')}`);
    mondatok.push(`hamarosan lejár: ${hamar.map(x => `${x.nev} ${mikor(x.n)}`).join(', ')}.`);
  }
  const beszed = [`A kamrában ${mondatok[0]}`].concat(mondatok.slice(1).map(nagybetu)).join(' ') + (tobb ? ` És még ${tobb} tétel.` : '');
  return {szoveg: `Kamra — ${reszek.join('; ')}${tobb ? ` — és még ${tobb} tétel` : ''}.`, beszed};
}

// Az értesítés (a 7:15-ös és az appbeli próba): a reggeli — este az esti — állapot, és új
// sorban a kamra. Ha az egészség-adat nem jött meg, a kamra-sor akkor is ott van.
function ertesites(d, hiba, most, k) {
  const u = d ? reggeliUzenet(d, most, hiba)
    : {cim: 'Reggeli állapot', szoveg: `Az adat most nem érhető el (${hiba}).`, beszed: 'Az egészség-adat most nem érhető el.'};
  const s = kamraSor(k, most);
  return s ? {cim: u.cim, szoveg: `${u.szoveg}\n${s.szoveg}`, beszed: `${u.beszed} ${s.beszed}`} : u;
}

// ── Scriptable-réteg: „hangulat-szín” (B irány, Feri választása 2026-11-17) ─────
// A widget háttere a nap állapota: zöld = jó nap, borostyán = közepes, indigó = pihenős,
// pala = nincs mai adat; este mélykék (alacsony akkunál indigó). Minden szöveg fehér — a
// színpárok fehérrel legalább 4.5:1-esek (a tests/widget_checks.js kiszámolja).

const PALETTAK = {
  jo: ['#15803d', '#166534'], kozepes: ['#c2410c', '#9a3412'], piheno: ['#4338ca', '#3730a3'],
  ismeretlen: ['#475569', '#334155'], este: ['#1e40af', '#1e3a8a'], 'este-alacsony': ['#4338ca', '#3730a3'],
};

const feher = (alfa = 1) => new Color('#ffffff', alfa);
const kerek = meret => (typeof Font.boldRoundedSystemFont === 'function' ? Font.boldRoundedSystemFont(meret) : Font.boldSystemFont(meret));

function hatter(w, paletta) {
  const [a, b] = PALETTAK[paletta] || PALETTAK.ismeretlen;
  if (typeof LinearGradient === 'function') {
    const g = new LinearGradient();
    g.colors = [new Color(a), new Color(b)];
    g.locations = [0, 1];
    g.startPoint = new Point(0, 0);
    g.endPoint = new Point(1, 1);
    w.backgroundGradient = g;
  } else {
    w.backgroundColor = new Color(a);
  }
}

function szovegbe(hol, szoveg, betu, sorok, alfa) {
  const t = hol.addText(String(szoveg));
  t.font = betu;
  t.textColor = feher(alfa);
  if (sorok) t.lineLimit = sorok;
  t.minimumScaleFactor = 0.75;
  return t;
}

// SF Symbols ikon; ha a név ismeretlen, egyszerűen kimarad (a szöveg viszi a jelentést).
function ikon(hol, nev, meret) {
  const sf = typeof SFSymbol !== 'undefined' && SFSymbol.named ? SFSymbol.named(nev) : null;
  if (!sf || !sf.image) return;
  const k = hol.addImage(sf.image);
  k.imageSize = new Size(meret, meret);
  k.tintColor = feher();
}

function cimkeSor(hol, m, szoveg, nevIkon) {
  const s = hol.addStack();
  s.layoutHorizontally();
  s.centerAlignContent();
  s.spacing = 5;
  ikon(s, nevIkon, 11);
  szovegbe(s, szoveg.toUpperCase(), Font.semiboldSystemFont(11), 1);
  return s;
}

function oszlopok(hol, het) {
  if (!het.length) return;
  const s = hol.addStack();
  s.layoutHorizontally();
  s.bottomAlignContent();
  s.spacing = 4;
  het.forEach((ertek, i) => {
    const o = s.addStack();
    o.size = new Size(9, Math.max(4, Math.round(26 * ertek / 100)));
    o.cornerRadius = 3;
    o.backgroundColor = feher(i === het.length - 1 ? 1 : 0.72);
  });
}

// A nagy szám. Ha ismeretlen („—”), fele akkora, halványabb jel áll a helyén: a nagy, kövér
// gondolatjel a telefonon hosszú fehér csíknak látszott (Feri képernyőképe, 2026-11-18).
const ismeretlen = m => m.nagySzam.ertek === '—';
function nagySzamba(hol, m, meret) {
  return ismeretlen(m) ? szovegbe(hol, '—', kerek(Math.round(meret / 2)), 1, 0.7) : szovegbe(hol, m.nagySzam.ertek, kerek(meret), 1);
}

function felsoBlokk(w, m) {
  const sor = w.addStack();
  sor.layoutHorizontally();
  const bal = sor.addStack();
  bal.layoutVertically();
  const fej = cimkeSor(bal, m, m.rovidCimke, m.fejIkon);
  fej.addSpacer();
  szovegbe(fej, m.fr.cimke, Font.systemFont(10), 1, 0.92);
  bal.addSpacer();
  const nagySor = bal.addStack();
  nagySor.layoutHorizontally();
  nagySor.centerAlignContent();
  nagySor.spacing = 8;
  nagySzamba(nagySor, m, 46);
  szovegbe(nagySor, m.szintFelirat, Font.semiboldSystemFont(14), 2);
  bal.addSpacer();
  // A kisebb helyőrző mellett egy sorral több fér el — a hosszabb „szinkronizáld” mondatnak kell.
  szovegbe(bal, m.tanacsWidget, Font.semiboldSystemFont(14), ismeretlen(m) ? 3 : 2);
  sor.addSpacer(12);
  const vonal = sor.addStack();          // függőleges elválasztó (a 0-s méret „tartalomhoz igazodik” lenne)
  vonal.size = new Size(1, 132);
  vonal.backgroundColor = feher(0.35);
  sor.addSpacer(12);
  const jobb = sor.addStack();
  jobb.layoutVertically();
  jobb.size = new Size(104, 0);
  for (const r of m.ikonSorok) {
    const s = jobb.addStack();
    s.layoutHorizontally();
    s.centerAlignContent();
    s.spacing = 6;
    ikon(s, r.ikon, 14);
    szovegbe(s, r.szoveg, Font.semiboldSystemFont(14), 1);
    jobb.addSpacer();
  }
  oszlopok(jobb, m.het);
}

function kicsiAllapot(w, m) {
  szovegbe(w, m.nagySzam.cimke.toUpperCase(), Font.semiboldSystemFont(11), 1);
  w.addSpacer();
  nagySzamba(w, m, 50);
  w.addSpacer();
  szovegbe(w, m.szintFelirat.replace('\n', ' '), Font.boldSystemFont(15), 1);
  szovegbe(w, m.rovid, Font.mediumSystemFont(13), 2);
}

function kicsiKovetkezo(w, m) {
  cimkeSor(w, m, m.kov.cimke, 'calendar');
  w.addSpacer();
  if (m.kov.esemeny) {
    szovegbe(w, m.kov.esemeny.ido, kerek(28), 1);
    szovegbe(w, m.kov.esemeny.cim, Font.semiboldSystemFont(14), 2);
  } else {
    szovegbe(w, m.kov.ures, Font.semiboldSystemFont(14), 2);
  }
  w.addSpacer();
  const vonal = w.addStack();            // vízszintes elválasztó
  vonal.size = new Size(136, 1);
  vonal.backgroundColor = feher(0.35);
  w.addSpacer(6);
  if (m.tk.elso) {
    const s = w.addStack();
    s.layoutHorizontally();
    s.setPadding(1, 6, 1, 6);
    s.cornerRadius = 6;
    s.backgroundColor = feher(0.22);
    szovegbe(s, m.tk.elso.mikor, Font.boldSystemFont(11), 1);
    szovegbe(w, m.tk.elso.nev, Font.semiboldSystemFont(13), 2);
  } else {
    szovegbe(w, m.tk.ismert ? 'Nincs határidős teendő' : 'Teendők: ismeretlen', Font.semiboldSystemFont(13), 2);
  }
}

function nagy(w, m) {
  szovegbe(w, m.cimke.toUpperCase(), Font.semiboldSystemFont(11), 1);
  w.addSpacer(8);
  felsoBlokk(w, m);
  w.addSpacer(12);
  szovegbe(w, 'TEENDŐK', Font.semiboldSystemFont(11), 1);
  w.addSpacer(4);
  if (!m.tk.ismert) szovegbe(w, 'A teendők most nem olvashatók.', Font.systemFont(14), 1);
  else if (!m.tk.lista.length) szovegbe(w, 'Nincs határidős teendő.', Font.systemFont(14), 1);
  for (const t of m.tk.lista) {
    const s = w.addStack();
    s.layoutHorizontally();
    s.spacing = 8;
    szovegbe(s, t.mikor, Font.boldSystemFont(14), 1);
    szovegbe(s, t.nev, Font.systemFont(14), 1);
    s.addSpacer();
    if (t.forras) szovegbe(s, t.forras, Font.systemFont(12), 1, 0.92);
  }
  w.addSpacer(12);
  szovegbe(w, m.naptarCim.toUpperCase(), Font.semiboldSystemFont(11), 1);
  w.addSpacer(4);
  if (!m.naptar.length) szovegbe(w, m.este ? 'Holnapra nincs esemény.' : 'Ma nincs több esemény.', Font.systemFont(14), 1);
  for (const e of m.naptar) {
    const s = w.addStack();
    s.layoutHorizontally();
    s.spacing = 10;
    szovegbe(s, e.ido || 'egész nap', Font.boldSystemFont(14), 1);
    szovegbe(s, e.cim, Font.systemFont(14), 1);
  }
  w.addSpacer();
}

function widget(m, csalad, parameter) {
  const w = new ListWidget();
  hatter(w, m.paletta);
  w.setPadding(15, 16, 15, 16);
  if (csalad === 'small') (String(parameter || '').trim() === 'kovetkezo' ? kicsiKovetkezo : kicsiAllapot)(w, m);
  else if (csalad === 'large' || csalad === 'extraLarge') nagy(w, m);
  else if (String(csalad || '').startsWith('accessory')) szovegbe(w, `${m.statok[0].ertek} · ${m.rovid}`, Font.semiboldSystemFont(12), 2);
  else felsoBlokk(w, m);
  w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);
  return w;
}

function uzenetWidget(cim, szoveg) {
  const w = new ListWidget();
  hatter(w, 'ismeretlen');
  w.setPadding(15, 16, 15, 16);
  szovegbe(w, cim, Font.semiboldSystemFont(14), 2);
  w.addSpacer(6);
  szovegbe(w, szoveg, Font.systemFont(12), 4);
  return w;
}

function beallitas() {
  if (!Keychain.contains(KC_API) || !Keychain.contains(KC_KEY)) return null;
  return {api: Keychain.get(KC_API), key: Keychain.get(KC_KEY)};
}

async function parositas() {
  const a = new Alert();
  a.title = 'Párosítás';
  a.message = 'Másold be ugyanazt a linket, amivel a Safarit párosítottad (…/health/#api=…&key=…).';
  let link = '';
  try { link = Pasteboard.pasteString() || ''; } catch (e) { link = ''; }
  a.addTextField('https://…/health/#api=…&key=…', parseLink(link) ? link : '');
  a.addAction('Mentés');
  a.addCancelAction('Mégse');
  if ((await a.presentAlert()) < 0) return null;
  const cfg = parseLink(a.textFieldValue(0));
  if (!cfg) {
    const h = new Alert();
    h.title = 'Ez nem párosító link';
    h.message = 'A helyes forma: https://…/health/#api=https://…&key=… — semmi nem lett elmentve.';
    h.addAction('Rendben');
    await h.presentAlert();
    return null;
  }
  Keychain.set(KC_API, cfg.api);
  Keychain.set(KC_KEY, cfg.key);
  return cfg;
}

function cacheUt() {
  const fm = FileManager.local();
  return {fm, ut: fm.joinPath(fm.documentsDirectory(), CACHE_FILE)};
}

// Friss adat a végpontról; hiba esetén a legutóbbi helyben mentett (a widget kiírja a korát).
async function adat(cfg) {
  const {fm, ut} = cacheUt();
  try {
    const r = new Request(`${cfg.api}/data`);
    r.headers = {Authorization: `Bearer ${cfg.key}`};
    r.timeoutInterval = 20;
    const d = await r.loadJSON();
    if (!r.response || r.response.statusCode !== 200 || !d || typeof d !== 'object' || !d.synced_at) {
      throw new Error(`a végpont ${r.response ? r.response.statusCode : '?'} választ adott`);
    }
    try { fm.writeString(ut, JSON.stringify(d)); } catch (e) { /* a mentés kiegészítés */ }
    return {d, hiba: null};
  } catch (e) {
    let d = null;
    try { if (fm.fileExists(ut)) d = JSON.parse(fm.readString(ut)); } catch (e2) { d = null; }
    return {d, hiba: (e && e.message) || String(e)};
  }
}

// A kamra-dokumentum (GET /nutrition, ugyanazzal az olvasókulccsal) — csak az értesítéshez.
// {doc, hiba}: hibánál doc null, és a hiba oka (az értesítés kiírja). Helyi mentés nincs: a
// kamráról csak friss adatból mondunk valamit.
async function kamraAdat(cfg) {
  try {
    const r = new Request(`${cfg.api}/nutrition`);
    r.headers = {Authorization: `Bearer ${cfg.key}`};
    r.timeoutInterval = 15;
    const j = await r.loadJSON();
    const st = r.response ? r.response.statusCode : null;
    if (st !== 200) throw new Error(`a végpont ${st == null ? '?' : st} választ adott`);
    const doc = kamraDok(j);
    if (!doc) throw new Error('hibás kamra-dokumentum');
    return {doc, hiba: null};
  } catch (e) {
    return {doc: null, hiba: (e && e.message) || String(e)};
  }
}

async function main() {
  const most = new Date();
  let cfg = beallitas();
  if (!cfg && config.runsInApp) cfg = await parositas();
  if (!cfg) {
    const w = uzenetWidget('Párosítás kell', 'Nyisd meg ezt a szkriptet a Scriptable appban, és másold be a párosító linket.');
    if (config.runsInWidget) Script.setWidget(w); else if (args.shortcutParameter) Script.setShortcutOutput('A widget még nincs párosítva.');
    Script.complete();
    return;
  }
  // Értesítés-mód: a Parancsok vagy Siri futtatja (se widget, se app), vagy kifejezetten kérték.
  // A „reggel” nevű példány (ugyanez a fájl más néven, a 7:15-ös automatizmusnak) mindig csak értesít:
  // a Scriptable mai „Run Script” művelete az appban futtat, és bemenetet sem ad át. Ezért 2026-12-13-ig
  // a 7:15-ös futás a menüt nyitotta, zárolt telefonon pedig hibára futott (az app nem nyílhatott meg).
  const reggeliPeldany = !config.runsInWidget && /reggel/i.test(typeof Script.name === 'function' ? String(Script.name()) : '');
  const ertesitesMod = reggeliPeldany || String(args.shortcutParameter || '').trim() === 'ertesites' || (!config.runsInWidget && !config.runsInApp);
  // A kamra csak az értesítésbe kell (a widget képe nem változik); a két kérés párhuzamosan megy.
  const [{d, hiba}, k] = await Promise.all([adat(cfg), ertesitesMod ? kamraAdat(cfg) : null]);
  if (ertesitesMod) {
    const u = ertesites(d, hiba, most, k);
    const n = new Notification();
    n.title = u.cim;
    n.body = u.szoveg;
    n.threadIdentifier = 'healthcentre';
    await n.schedule();
    Script.setShortcutOutput(u.beszed);
    Script.complete();
    return;
  }
  if (config.runsInWidget) {
    Script.setWidget(d ? widget(model(d, most, hiba), config.widgetFamily, args.widgetParameter)
                       : uzenetWidget('Nincs adat', `A végpont most nem válaszolt (${hiba}).`));
    Script.complete();
    return;
  }
  await appMenu(cfg, d, hiba, most);
  Script.complete();
}

// Az appban futtatva: előnézet minden méretben, értesítés-próba (a kamra-sorral, mint 7:15-kor),
// újrapárosítás.
async function appMenu(cfg, d, hiba, most) {
  const menu = new Alert();
  menu.title = 'Health Centre widget';
  menu.message = d ? `${frissesseg(d, most).cimke}${hiba ? ` · a frissítés most nem sikerült (${hiba})` : ''}` : `Nincs adat: ${hiba}`;
  const pontok = ['Közepes', 'Kicsi — állapot', 'Kicsi — következő', 'Nagy', 'Értesítés próba', 'Párosítás újra'];
  pontok.forEach(p => menu.addAction(p));
  menu.addCancelAction('Kész');
  const i = await menu.presentSheet();
  if (i < 0) return;
  if (pontok[i] === 'Párosítás újra') { await parositas(); return; }
  if (!d) return;
  if (pontok[i] === 'Értesítés próba') {
    const u = ertesites(d, hiba, most, await kamraAdat(cfg)), n = new Notification();
    n.title = u.cim;
    n.body = u.szoveg;
    n.threadIdentifier = 'healthcentre';
    await n.schedule();
    return;
  }
  const m = model(d, most, hiba);
  if (pontok[i] === 'Közepes') await widget(m, 'medium').presentMedium();
  else if (pontok[i] === 'Nagy') await widget(m, 'large').presentLarge();
  else await widget(m, 'small', pontok[i].endsWith('következő') ? 'kovetkezo' : 'allapot').presentSmall();
}

// A tesztkörnyezet (tests/widget_checks.js) a főprogram nélkül tölti be.
if (typeof __WIDGET_TEST__ === 'undefined') await main();
