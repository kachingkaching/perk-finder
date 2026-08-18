/* The local search engine. Pure functions, no DOM, no network.

   This is the part that has to answer in the half-second you have while
   standing at a till, so it runs on every keystroke over the whole library.

   Matching works in two directions at once. Forwards: the words you type are
   expanded through the category vocabulary, so "bus" becomes the transport
   category and finds a card that was never tagged with the word "bus".
   Backwards: a perk tagged only with a shop name is expanded through the
   merchant hints, so "herbal tea" finds Hung Fook Tong. Between them, most
   real queries land without the AI ever being asked. */

import { CATEGORIES, MERCHANT_HINTS } from './data.js';

const CJK = /[㐀-鿿豈-﫿]/;

export const norm = s => String(s || '')
  .toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .trim();

const words = s => norm(s).split(' ').filter(Boolean);

/* Does this term appear in the query?

   Chinese has no spaces, so a Chinese term is a substring test. An English
   term is matched whole-word — otherwise "bus" hits "business" — with a
   prefix allowance so "flights" finds "flight". Multi-word terms like
   "hung fook tong" are matched as a phrase. */
function hasTerm(query, tokens, rawTerm) {
  const term = norm(rawTerm);
  if (!term) return false;
  if (CJK.test(term)) return query.includes(term);

  /* A phrase is matched whole, but also by its parts: someone typing "tea"
     means the thing tagged "herbal tea", and matching only the full phrase
     would silently miss it. Words under three letters are ignored so "a" and
     "of" cannot drag a phrase in. */
  if (term.includes(' ')) {
    if (query.includes(term)) return true;
    return term.split(' ').some(word => word.length >= 3 && tokens.includes(word));
  }

  return tokens.some(t =>
    t === term || (t.length > 3 && term.length > 3 && (t.startsWith(term) || term.startsWith(t)))
  );
}

/* Which kinds of spending is this query about? */
function categoriesInQuery(query, tokens) {
  const found = new Set();
  for (const category of CATEGORIES) {
    if (category.terms.some(term => hasTerm(query, tokens, term))) found.add(category.id);
  }
  // "watsons" is not a category word, but it tells us the query is about a pharmacy.
  for (const [merchant, categories] of Object.entries(MERCHANT_HINTS)) {
    if (hasTerm(query, tokens, merchant)) categories.forEach(id => found.add(id));
  }
  return found;
}

/* The categories a perk covers, including ones implied by its merchants. */
export function categoriesOfPerk(perk) {
  const found = new Set(perk.categories || []);
  for (const merchant of perk.merchants || []) {
    for (const [name, categories] of Object.entries(MERCHANT_HINTS)) {
      if (norm(merchant) === norm(name)) categories.forEach(id => found.add(id));
    }
  }
  return found;
}

/* ---------- expiry ---------- */

export function daysUntil(expiry) {
  if (!expiry) return null;
  const then = new Date(`${expiry}T23:59:59`);
  if (Number.isNaN(then.getTime())) return null;
  return Math.ceil((then - Date.now()) / 86400000);
}

export function isExpired(perk) {
  if (perk.status === 'expired') return true;
  const left = daysUntil(perk.expiry);
  return left !== null && left < 0;
}

/* ---------- scoring ---------- */

function scorePerk(perk, query, tokens, wanted) {
  const why = [];
  let score = 0;
  /* Whether this perk matched something specific to it — a shop it names, the
     card it is on, or a word you filed it under — as opposed to merely sharing
     a category with the query. Categories are broad by design: five sections of
     one card's merchant list are all "transport". */
  let direct = false;

  // A named shop is the strongest signal there is.
  let merchantScore = 0;
  for (const merchant of perk.merchants || []) {
    const m = norm(merchant);
    if (!m) continue;
    if (m === query) merchantScore = Math.max(merchantScore, 100);
    else if (query.includes(m) || (query.length > 2 && m.includes(query))) merchantScore = Math.max(merchantScore, 85);
    else if (words(merchant).some(w => hasTerm(query, tokens, w))) merchantScore = Math.max(merchantScore, 55);
    if (merchantScore) why.push(merchant);
  }
  score += merchantScore;
  if (merchantScore) direct = true;

  // Naming the card or app itself — "what do I get with Alipay?"
  const sourceName = norm(perk.source?.name);
  if (sourceName) {
    if (query.includes(sourceName) || (query.length > 2 && sourceName.includes(query))) {
      score += 70;
      why.push(perk.source.name);
      direct = true;
    } else if (words(perk.source.name).some(w => w.length > 2 && hasTerm(query, tokens, w))) {
      score += 45;
      why.push(perk.source.name);
      direct = true;
    }
  }

  /* A perk tagged with the very thing you asked about is a direct hit, not a
     maybe — asking for "coffee" with a coffee coupon in hand should not read as
     a shrug. So one shared category already clears the "use this" line, and
     "might apply" is left to the incidental overlaps below. */
  const mine = categoriesOfPerk(perk);
  const shared = [...wanted].filter(id => mine.has(id));
  if (shared.length) {
    score += Math.min(60 + (shared.length - 1) * 8, 76);
    why.push(...shared);
  }

  /* Keywords are the words you yourself wrote down as "this is how I will look
     for it later", so a hit is worth nearly as much as a category. */
  if ((perk.keywords || []).some(k => hasTerm(query, tokens, k))) {
    score += 45;
    why.push('keyword');
    direct = true;
  }

  const prose = norm([perk.title, perk.conditions, perk.notes, perk.value].join(' '));
  if (tokens.some(t => t.length > 2 && prose.includes(t))) score += 15;

  // A perk that applies to everything is always worth a mention, never a headline.
  if (!score && mine.has('anything')) {
    score = 20;
    why.push('applies to anything');
  }

  return { score, direct, why: [...new Set(why)] };
}

/* Returns { strong, maybe, expired } — three lists of { perk, score, why }.
   An empty query returns empty lists; the caller shows its own empty state. */
export function rank(rawQuery, perks) {
  const query = norm(rawQuery);
  const empty = { strong: [], maybe: [], expired: [] };
  if (!query) return empty;

  const tokens = query.split(' ').filter(Boolean);
  const wanted = categoriesInQuery(query, tokens);

  const hits = [];
  for (const perk of perks) {
    if (perk.status === 'used') continue;
    const { score, direct, why } = scorePerk(perk, query, tokens, wanted);
    if (score > 0) hits.push({ perk, score, direct, why });
  }

  hits.sort((a, b) => b.score - a.score);

  /* What earns a place under "Use this" is a *direct* hit — a shop, a card, or
     one of your own keywords. Every direct hit in the same league as the best
     one is shown, so searching "tea" surfaces both the herbal tea voucher and
     the café list rather than only whichever scored higher.

     Category-only matches are held back whenever anything direct exists, since
     a shared category says almost nothing: name one shop on the EveryMile list
     and the other four sections would otherwise ride along. With nothing direct
     to show, they are all there is, so they are promoted instead. */
  const top = hits.length ? hits[0].score : 0;
  const anyDirect = hits.some(h => h.direct);
  const strongEnough = hit => hit.score >= 40
    && (hit.direct ? hit.score >= top * 0.4 : !anyDirect);

  const out = { strong: [], maybe: [], expired: [] };
  for (const hit of hits) {
    if (isExpired(hit.perk)) out.expired.push(hit);
    else if (strongEnough(hit)) out.strong.push(hit);
    else out.maybe.push(hit);
  }
  return out;
}

/* Whether the local answer looks thin enough to be worth asking the AI about. */
export const looksThin = results => results.strong.length === 0;

/* Browsing rather than searching: everything filed under one category, for the
   times you know roughly what you are after but not what to type. */
export function byCategory(id, perks) {
  return perks.filter(p => p.status !== 'used' && categoriesOfPerk(p).has(id));
}

/* Which categories the library actually has something in, in the order they
   are declared — a browse rail full of empty categories is worse than none. */
export function categoriesPresent(perks) {
  const counts = new Map();
  for (const perk of perks) {
    if (perk.status === 'used') continue;
    for (const id of categoriesOfPerk(perk)) counts.set(id, (counts.get(id) || 0) + 1);
  }
  return CATEGORIES.filter(c => counts.has(c.id)).map(c => ({ ...c, count: counts.get(c.id) }));
}
