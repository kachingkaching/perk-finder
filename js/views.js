/* Rendering. Everything that turns a perk into something you can read, plus the
   two-way mapping between the Add form and a perk record.

   Cards are written to answer the question you actually have at the till, in
   order: what do I get, where does it work, what do I have to do to make it
   fire, and how long have I got. */

import { CATEGORIES, CATEGORY_ICON, CATEGORY_LABEL, KINDS, MERCHANT_HINTS, SOURCE_TYPES,
         logoFor, perkLogo } from './data.js';
import { categoriesPresent, daysUntil, isExpired } from './search.js';
import * as images from './images.js';

const $ = sel => document.querySelector(sel);

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const sourceIcon = type => SOURCE_TYPES.find(s => s.id === type)?.icon || '🏷️';

const money = n => `HK$${Number(n) % 1 === 0 ? n : Number(n).toFixed(2)}`;

/* "2026-09-02" is a database field, not a date. */
export function prettyDate(iso) {
  const date = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/* A listing card's price block, doing the same job here: strike through what
   the thing is worth, put what you actually pay next to it, and let the gap
   between them speak. Perks with no two numbers to compare just state what
   they give you. */
function priceBlock(perk) {
  const { cost, faceValue } = perk;
  if (cost != null && faceValue != null && faceValue > cost) {
    const off = Math.round((1 - cost / faceValue) * 100);
    return `<div class="price">
      <span class="was">${esc(money(faceValue))}</span>
      <span class="now">${esc(money(cost))}</span>
      ${off > 0 ? `<span class="off">${off}% off</span>` : ''}
    </div>`;
  }
  if (perk.value) return `<div class="price"><span class="plain">${esc(perk.value)}</span></div>`;
  return '';
}

function whereLine(perk) {
  if (perk.merchants?.length) return `At ${perk.merchants.join(', ')}`;
  const cats = (perk.categories || []).map(c => CATEGORY_LABEL[c] || c);
  if (cats.length) return `For ${cats.join(', ').toLowerCase()}`;
  return 'Anywhere';
}

const clock = '<svg aria-hidden="true"><use href="#i-clock"/></svg>';

/* The loudest thing on the tile, deliberately. If a perk has a real percentage
   behind it, that number is the reason you would tap it. */
function discountBadge(perk) {
  const { cost, faceValue } = perk;
  if (cost == null || faceValue == null || faceValue <= cost) return '';
  const off = Math.round((1 - cost / faceValue) * 100);
  return off > 0 ? `<span class="off-badge">${off}%<small>OFF</small></span>` : '';
}

function expiryTag(perk) {
  const left = daysUntil(perk.expiry);
  if (left === null) {
    if (perk.status === 'expired') return '<span class="tag gone">Expired</span>';
    return '<span class="tag ok">No expiry</span>';
  }
  if (left < 0) return `<span class="tag gone">Expired ${esc(prettyDate(perk.expiry))}</span>`;
  if (left === 0) return `<span class="tag soon">${clock}Last day</span>`;
  if (left <= 14) return `<span class="tag soon">${clock}${left} day${left === 1 ? '' : 's'} left</span>`;
  return `<span class="tag">${clock}Until ${esc(prettyDate(perk.expiry))}</span>`;
}

/* ---------- what sits at the top of a tile ----------

   In order of preference: your own photograph of the offer, then the shop's
   logo, then the coloured band with a source icon. The photograph is filled in
   after the tile is on screen (see hydrateArt), because reading it out of
   IndexedDB is asynchronous and no grid should wait on it. Until then the tile
   shows the colour sampled from that same photograph, so the gap reads as part
   of the design rather than as a blank. */
const ticketClass = perk => (perk.source?.type === 'physical' ? 'ticket' : '');

/* Set on the card itself. Custom properties inherit downwards only, so a value
   put on the thumbnail would be invisible to the text beside it. */
const tintStyle = perk => (perk.tint ? ` style="--tint:${esc(perk.tint)}"` : '');

function tileArt(perk) {
  const type = esc(perk.source?.type || 'card');
  const hasPhoto = (perk.images || []).length > 0;
  const logo = hasPhoto ? '' : perkLogo(perk);

  const inner = hasPhoto
    ? `<img class="tile-photo" alt="" data-photo="${esc(perk.images[0])}">`
    : logo
      ? `<span class="logo-chip"><img class="tile-logo" alt="" src="${esc(logo)}"
             referrerpolicy="no-referrer"
             onload="if(this.naturalWidth<64)this.classList.add('lowres')"
             onerror="this.closest('.logo-chip').remove()"></span>`
      : `<span class="glyph">${sourceIcon(perk.source?.type)}</span>`;

  return `<div class="thumb${hasPhoto ? ' has-photo' : ''}" data-type="${type}">
      ${inner}
      ${discountBadge(perk)}
    </div>`;
}

/* One compact figure for the tile's second row: what you pay if the perk is
   something you buy, otherwise what it gives you. The struck-through original
   and the percentage are not repeated here — the corner badge already carries
   the saving, and the sheet carries the detail. */
function tilePrice(perk) {
  if (perk.cost != null) return money(perk.cost);
  return perk.value || '';
}

/* Photographs for tiles already on screen. The blob URLs are cached for the
   session rather than revoked per render: the same handful of photographs is
   re-shown constantly as you search, and re-creating them each time is what
   caused broken thumbnails before. */
const artUrls = new Map();

export async function hydrateArt(host) {
  for (const img of host.querySelectorAll('img[data-photo]')) {
    const id = img.dataset.photo;
    delete img.dataset.photo;

    if (!artUrls.has(id)) {
      const blob = await images.get(id);
      if (!blob) continue;
      artUrls.set(id, URL.createObjectURL(blob));
    }
    img.src = artUrls.get(id);
  }
}

/* `extra` carries anything the caller knows that the perk itself does not —
   the AI's reasoning, mostly. */
export function perkCard(perk, extra = {}) {
  /* The library is a place to see what you own, not to read the fine print —
     so its tiles carry only the headline and the benefit, and everything else
     waits for the detail sheet. */
  if (extra.compact) {
    /* A sum of money is short enough to sit opposite the source name; "1 Asia
       Mile / HK$2" is not, and squeezed into that slot it wraps three deep and
       crushes the name beside it. Anything longer takes its own line. */
    const figure = tilePrice(perk);
    const short = figure.length <= 10;
    return `
      <button class="perk compact ${ticketClass(perk)} ${extra.faded ? 'faded' : ''}" data-perk="${esc(perk.id)}"${tintStyle(perk)}>
        ${tileArt(perk)}
        <div class="body">
          <div class="title">${esc(perk.title)}</div>
          <div class="meta">
            <span class="eyebrow">${esc(perk.source?.name || 'Unknown')}</span>
            ${short ? `<span class="tile-price">${esc(figure)}</span>` : ''}
          </div>
          ${figure && !short ? `<div class="tile-price long">${esc(figure)}</div>` : ''}
          ${extra.showExpiry || perk.status === 'used' ? `<div class="tags">${
            perk.status === 'used' ? '<span class="tag">Used</span>' : expiryTag(perk)
          }</div>` : ''}
        </div>
      </button>`;
  }

  const tags = [
    extra.ai ? '<span class="tag ai">AI</span>' : '',
    expiryTag(perk),
    perk.minSpend != null ? `<span class="tag">Min ${esc(money(perk.minSpend))}</span>` : '',
    perk.cap ? `<span class="tag">Cap ${esc(perk.cap)}</span>` : '',
    perk.status === 'used' ? '<span class="tag">Used</span>' : ''
  ].filter(Boolean).join('');

  return `
    <button class="perk ${ticketClass(perk)} ${extra.strong ? 'strong' : ''} ${extra.faded ? 'faded' : ''}" data-perk="${esc(perk.id)}"${tintStyle(perk)}>
      ${tileArt(perk)}
      <div class="body">
        <div class="eyebrow">${esc(perk.source?.name || 'Unknown')}</div>
        <div class="title">${esc(perk.title)}</div>
        <div class="where">${esc(whereLine(perk))}</div>
        ${priceBlock(perk)}
        ${extra.why ? `<div class="why">${esc(extra.why)}</div>` : ''}
        ${extra.howToUse ? `<div class="fine">→ ${esc(extra.howToUse)}</div>` : ''}
        ${!extra.howToUse && perk.conditions ? `<div class="fine">${esc(perk.conditions)}</div>` : ''}
        ${tags ? `<div class="tags">${tags}</div>` : ''}
      </div>
    </button>`;
}

/* ---------- "there is more along here" ----------

   A chip sliced by the edge of the screen reads as a clipping bug rather than
   an invitation. These put a soft fade and a chevron over whichever end still
   has something past it, so the cut looks deliberate — and they disappear once
   you reach that end, which is what tells you the row has finished. The hint
   sits on a wrapper because a mask or overlay on the scroller itself would
   travel with the chips. */
export function updateRailHints(rail) {
  const wrap = rail?.parentElement;
  if (!wrap || !wrap.classList.contains('rail')) return;

  const slack = rail.scrollWidth - rail.clientWidth;
  wrap.classList.toggle('more-left', rail.scrollLeft > 4);
  wrap.classList.toggle('more-right', slack > 4 && rail.scrollLeft < slack - 4);

  if (!rail.dataset.hinted) {
    rail.dataset.hinted = '1';
    rail.addEventListener('scroll', () => updateRailHints(rail), { passive: true });
    window.addEventListener('resize', () => updateRailHints(rail));
  }
}

/* ---------- browsing by category ---------- */

/* A rail of only the categories the library actually covers. Rendered into the
   bar under the search field, so browsing and searching sit together. */
export function renderCategoryRail(perks, active) {
  const rail = $('#cat-rail');
  const present = categoriesPresent(perks);

  if (!present.length) {
    rail.parentElement.hidden = true;
    rail.innerHTML = '';
    return;
  }

  rail.parentElement.hidden = false;
  rail.innerHTML = present.map(c => `
    <button class="cat-chip" data-cat-browse="${esc(c.id)}" aria-pressed="${active === c.id}">
      <span aria-hidden="true">${CATEGORY_ICON[c.id] || '🏷️'}</span>${esc(c.label)}
      <span class="n">${c.count}</span>
    </button>`).join('');

  // The chip you are browsing may be well off the right edge of the rail.
  rail.querySelector('[aria-pressed="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  updateRailHints(rail);
}

export function renderBrowse(categoryId, perks) {
  const live = perks.filter(p => !isExpired(p));
  const dead = perks.filter(p => isExpired(p));
  const parts = [
    `<div class="group-label">${CATEGORY_ICON[categoryId] || ''} ${esc(CATEGORY_LABEL[categoryId] || categoryId)}</div>`
  ];

  if (!live.length && !dead.length) {
    parts.push('<div class="empty"><p>Nothing filed under that yet.</p></div>');
  }
  parts.push(...live.map(p => perkCard(p, { strong: true })));
  if (dead.length) {
    parts.push('<div class="group-label">Expired</div>');
    parts.push(...dead.map(p => perkCard(p, { faded: true })));
  }

  $('#search-results').innerHTML = parts.join('');
  hydrateArt($('#search-results'));
}

/* ---------- search screen ---------- */

const EXAMPLES = ['bus', 'herbal tea', 'coffee', 'supermarket', 'flight to Tokyo'];

function emptySearch(perks) {
  if (!perks.length) {
    return `<div class="empty">
      <h2>Nothing in your library yet</h2>
      <p>Add a perk and it will show up here.</p>
    </div>`;
  }

  const present = categoriesPresent(perks);
  return `
    <div class="empty">
      <h2>Never pay full price by accident</h2>
      <p>Type a shop, or just what you are buying — “bus”, “herbal tea”, “dinner in Causeway Bay”.</p>
      <div class="examples">${EXAMPLES.map(e => `<button data-example="${esc(e)}">${esc(e)}</button>`).join('')}</div>
    </div>
    ${present.length ? `
      <div class="group-label">Browse what you have</div>
      <div class="cat-grid">
        ${present.map(c => `
          <button class="cat-tile" data-cat-browse="${esc(c.id)}">
            <span class="ico" aria-hidden="true">${CATEGORY_ICON[c.id] || '🏷️'}</span>
            <span class="lbl">${esc(c.label)}</span>
            <span class="n">${c.count}</span>
          </button>`).join('')}
      </div>` : ''}`;
}

/* `ai` is null until the AI has been asked; then { matches, note } or { error }. */
export function renderSearch({ query, results, perks, ai, aiBusy, aiAvailable }) {
  const host = $('#search-results');

  if (!query.trim()) {
    host.innerHTML = emptySearch(perks);
    return;
  }

  const parts = [];

  if (ai?.matches?.length) {
    parts.push('<div class="group-label">The AI reckons</div>');
    parts.push(...ai.matches.map(m => perkCard(m.perk, {
      ai: true,
      strong: m.confidence === 'strong',
      why: m.why,
      howToUse: m.howToUse
    })));
  }

  if (results.strong.length) {
    parts.push('<div class="group-label">Use this</div>');
    parts.push(...results.strong.map(h => perkCard(h.perk, { strong: true })));
  }

  if (results.maybe.length) {
    parts.push('<div class="group-label">Might apply</div>');
    parts.push(...results.maybe.map(h => perkCard(h.perk)));
  }

  const nothingLocal = !results.strong.length && !results.maybe.length;

  // The AI is offered when the local answer looks thin — but only once, and
  // never in place of results that are already good.
  if (!ai && !aiBusy && !results.strong.length) {
    parts.push(`
      <div class="ask-ai">
        <p>${nothingLocal ? 'Nothing here matches that.' : 'Nothing looks like a strong fit.'}</p>
        ${aiAvailable
          ? '<button id="ask-ai" class="primary">Ask the AI to look</button>'
          : '<p>Add a Gemini key in Settings and the AI can take a second look.</p>'}
      </div>`);
  }

  if (aiBusy) parts.push('<div class="ask-ai"><p>Asking the AI…</p></div>');
  if (ai?.error) parts.push(`<div class="ask-ai"><p class="status error">${esc(ai.error)}</p></div>`);
  if (ai && !ai.error && !ai.matches?.length) {
    parts.push(`<div class="ask-ai"><p>${esc(ai.note || 'The AI could not find anything either.')}</p></div>`);
  }

  if (results.expired.length) {
    parts.push('<div class="group-label">Expired</div>');
    parts.push(...results.expired.map(h => perkCard(h.perk, { faded: true })));
  }

  if (!parts.length) {
    parts.push('<div class="empty"><p>Nothing in your library matches that.</p></div>');
  }

  host.innerHTML = parts.join('');
  hydrateArt(host);
}

/* ---------- library screen ---------- */

/* ---------- narrowing the library ----------

   Four things could group a perk: what you are buying, how urgent it is, what
   form the benefit takes, and which card it sits on. Making all four into
   headings would show the same perk three times, so only one gets to be the
   spine — urgency, because it is the only one that changes on its own and the
   only one that answers "what needs me today". Kind and subject narrow the page
   instead, and which card it came from stays as the fallback grouping. */
export function renderPerkFilters(perks, active) {
  const rail = $('#perk-filters');

  const kinds = KINDS
    .map(k => ({ ...k, count: perks.filter(p => p.kind === k.id).length }))
    .filter(k => k.count > 0);
  const cats = categoriesPresent(perks);

  if (kinds.length < 2 && cats.length < 2) {   // nothing worth narrowing yet
    rail.parentElement.hidden = true;
    rail.innerHTML = '';
    return;
  }
  rail.parentElement.hidden = false;

  const chip = (type, id, icon, label, count, on) => `
    <button class="cat-chip" data-filter="${type}" data-value="${esc(id)}" aria-pressed="${on}">
      <span aria-hidden="true">${icon}</span>${esc(label)}
      <span class="n">${count}</span>
    </button>`;

  rail.innerHTML = [
    (active.kind || active.category)
      ? '<button class="cat-chip clear" data-filter="clear">Show all</button>' : '',
    ...kinds.map(k => chip('kind', k.id, k.icon, k.plural, k.count, active.kind === k.id)),
    kinds.length && cats.length ? '<span class="rail-split" aria-hidden="true"></span>' : '',
    ...cats.map(c => chip('category', c.id, CATEGORY_ICON[c.id] || '\u{1F3F7}\u{FE0F}', c.label, c.count, active.category === c.id))
  ].join('');

  rail.querySelector('[aria-pressed="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  updateRailHints(rail);
}

export function renderLibrary(perks, filtered = false) {
  const host = $('#library-list');
  $('#library-count').textContent = perks.length ? `${perks.length} saved` : '';

  if (!perks.length) {
    host.innerHTML = filtered
      ? `<div class="empty">
           <h2>Nothing matches that</h2>
           <p>Tap “Show all” above to see everything again.</p>
         </div>`
      : `<div class="empty">
           <h2>Nothing saved yet</h2>
           <p>Tap ＋ to add your first card, app voucher or paper coupon.</p>
         </div>`;
    return;
  }

  /* Four bands across the top answer the questions you open this page with —
     what have I just put in, what is about to be wasted, what is already dead,
     what have I spent. Each perk lands in exactly one of them, most urgent
     first, and whatever is left is filed under the card or app it came from. */
  const NEW_DAYS = 14;
  const isNew = p => {
    if (!p.createdAt) return false;
    return (Date.now() - new Date(p.createdAt)) / 86400000 <= NEW_DAYS;
  };

  const taken = new Set();
  const claim = list => list.filter(p => !taken.has(p.id)).map(p => (taken.add(p.id), p));

  const expiringSoon = claim(perks
    .filter(p => p.status !== 'used' && !isExpired(p))
    .filter(p => { const d = daysUntil(p.expiry); return d !== null && d <= 14; })
    .sort((a, b) => daysUntil(a.expiry) - daysUntil(b.expiry)));

  const expired = claim(perks.filter(p => p.status !== 'used' && isExpired(p)));

  const brandNew = claim(perks
    .filter(p => p.status !== 'used' && isNew(p))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));

  const used = claim(perks.filter(p => p.status === 'used'));

  const parts = [];
  const band = (label, list, extra) => {
    if (!list.length) return;
    parts.push(`<div class="group-label">${label} <span class="group-n">${list.length}</span></div>`);
    parts.push(...list.map(p => perkCard(p, { compact: true, ...extra })));
  };

  band('Just added', brandNew, {});
  band('Expiring soon', expiringSoon, { showExpiry: true });
  band('Expired', expired, { faded: true, showExpiry: true });

  for (const type of SOURCE_TYPES) {
    const group = perks.filter(p => p.source?.type === type.id && !taken.has(p.id));
    if (!group.length) continue;
    parts.push(`<div class="group-label">${esc(type.label)} <span class="group-n">${group.length}</span></div>`);
    parts.push(...group.map(p => perkCard(p, { compact: true })));
  }

  band('Already used', used, { faded: true });

  host.innerHTML = parts.join('');
  hydrateArt(host);
}

/* ---------- the detail sheet ----------

   Opened by tapping a perk anywhere. Reading order is deliberate: who it comes
   from, what the offer is, then the benefit in the largest type on the page,
   then where it works, and only then the fine print — which stays folded away
   until asked for, because it is the one thing you never need in a hurry. */

const KIND_LABEL = Object.fromEntries(KINDS.map(k => [k.id, k.label]));

function benefitBlock(perk) {
  const { cost, faceValue } = perk;

  if (cost != null && faceValue != null && faceValue > cost) {
    const off = Math.round((1 - cost / faceValue) * 100);
    const saved = Math.round((faceValue - cost) * 100) / 100;
    return `
      <div class="benefit">
        <div class="benefit-label">You pay</div>
        <div class="benefit-row">
          <span class="benefit-now">${esc(money(cost))}</span>
          <span class="benefit-was">${esc(money(faceValue))}</span>
          ${off > 0 ? `<span class="off">${off}% off</span>` : ''}
        </div>
        <div class="benefit-sub">Worth ${esc(money(faceValue))} — you come out ${esc(money(saved))} ahead.</div>
      </div>`;
  }

  /* A price is a few characters; "1 mile / HK$2 (2.5% RewardCash)" is not, and
     at headline size it swamps the sheet. Step the type down as it lengthens. */
  const stated = perk.value || KIND_LABEL[perk.kind] || 'A discount';
  const size = stated.length > 26 ? ' small' : stated.length > 15 ? ' medium' : '';

  return `
    <div class="benefit">
      <div class="benefit-label">What you get</div>
      <div class="benefit-row">
        <span class="benefit-now${size}">${esc(stated)}</span>
      </div>
      ${perk.value && KIND_LABEL[perk.kind] ? `<div class="benefit-sub">${esc(KIND_LABEL[perk.kind])}</div>` : ''}
    </div>`;
}

/* Merchants grouped by what kind of shop they are, where that is known. A perk
   whose merchants all sell the same thing collapses to a single group — that is
   the right answer for it, not a failure to group. */
const HAS_CJK = /[㐀-鿿豈-﫿]/;

/* "Starbucks Coffee" followed by "星巴克咖啡" is one shop written twice, and
   showing them as two chips reads like two shops. Where a Chinese name follows
   a Latin one, they are joined into a single entry. */
function pairNames(merchants) {
  const out = [];
  for (let i = 0; i < merchants.length; i += 1) {
    const name = merchants[i];
    const next = merchants[i + 1];
    if (next && !HAS_CJK.test(name) && HAS_CJK.test(next)) {
      out.push(`${name} · ${next}`);
      i += 1;
    } else {
      out.push(name);
    }
  }
  return out;
}

function groupMerchants(perk) {
  const label = id => CATEGORY_LABEL[id] || id;
  const fallback = label((perk.categories || [])[0]) || 'Merchants';
  const groups = new Map();

  for (const merchant of perk.merchants || []) {
    const hint = MERCHANT_HINTS[String(merchant).toLowerCase().trim()];
    const key = hint?.length ? label(hint[0]) : fallback;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(merchant);
  }
  return [...groups.entries()].map(([name, list]) => [name, pairNames(list)]);
}

function termBullets(perk) {
  // Split on sentence ends without lookbehind, which older Safari lacks.
  const bullets = (String(perk.conditions || '').match(/[^.。!?\n]+[.。!?]?/g) || [])
    .map(s => s.trim())
    .filter(Boolean);

  if (perk.minSpend != null) bullets.push(`Minimum spend of ${money(perk.minSpend)}.`);
  if (perk.cap) bullets.push(`Capped at ${perk.cap}.`);

  const left = daysUntil(perk.expiry);
  if (perk.expiry) bullets.push(left >= 0
    ? `You can use it until ${prettyDate(perk.expiry)}.`
    : `It ran out on ${prettyDate(perk.expiry)}.`);
  else bullets.push('No end date recorded.');

  if (perk.status === 'used') bullets.push('You have marked this as used up.');
  return bullets;
}

export function renderDetail(perk) {
  const groups = groupMerchants(perk);
  const cats = (perk.categories || []).map(c => `${CATEGORY_ICON[c] || ''} ${CATEGORY_LABEL[c] || c}`);
  const bullets = termBullets(perk);
  const photoCount = (perk.images || []).length;

  $('#detail-body').innerHTML = `
    <div class="sheet-head">
      <div class="eyebrow">${sourceIcon(perk.source?.type)} ${esc(perk.source?.name || 'Unknown')}</div>
      <h2 id="detail-title">${esc(perk.title)}</h2>
    </div>

    ${benefitBlock(perk)}

    <section class="sheet-section">
      <h3>Where it works</h3>
      ${groups.length
        ? groups.map(([name, list]) => `
            <div class="merchant-group">
              ${groups.length > 1 ? `<h4>${esc(name)}</h4>` : ''}
              <ul class="merchant-list">${list.map(m => {
                const logo = logoFor(m.split(' · ')[0]);
                return `<li>${logo
                  ? `<img class="merchant-logo" alt="" src="${esc(logo)}" referrerpolicy="no-referrer" onerror="this.remove()">`
                  : ''}${esc(m)}</li>`;
              }).join('')}</ul>
            </div>`).join('')
        : `<p class="sheet-p">Anywhere${cats.length ? `, for ${esc(cats.join(', ').toLowerCase())}` : ''}.</p>`}
      ${cats.length ? `<div class="tags">${cats.map(c => `<span class="tag">${esc(c)}</span>`).join('')}</div>` : ''}
    </section>

    <details class="terms">
      <summary>Terms &amp; conditions${bullets.length ? ` (${bullets.length})` : ''}</summary>
      <ul>${bullets.map(b => `<li>${esc(b)}</li>`).join('')}</ul>
      ${perk.notes ? `<p class="sheet-note">${esc(perk.notes)}</p>` : ''}
    </details>

    ${photoCount ? `
      <details class="terms">
        <summary>The original ${photoCount === 1 ? 'photo' : `photos (${photoCount})`}</summary>
        <div class="photo-stack" id="detail-photos">
          <p class="sheet-note">Loading…</p>
        </div>
      </details>` : ''}

    <div class="actions">
      <button type="button" class="primary" id="detail-used" data-perk="${esc(perk.id)}">
        ${perk.status === 'used' ? 'I have not used it' : 'I used it'}
      </button>
      <button type="button" class="ghost" id="detail-edit" data-perk="${esc(perk.id)}">Edit</button>
    </div>`;

  const sheet = $('#detail');
  sheet.hidden = false;
  $('#detail-body').scrollTop = 0;
  $('#detail-close').focus();

  if (photoCount) showPhotos(perk);
}

/* Photographs are read out of IndexedDB after the sheet is already on screen,
   so opening a perk never waits on them. */
let photoUrls = [];

async function showPhotos(perk) {
  const blobs = await images.getMany(perk.images);
  const host = $('#detail-photos');

  // The sheet may have been closed, or another perk opened, while this loaded.
  if (!host || $('#detail').hidden) return;

  releasePhotos();
  photoUrls = blobs.filter(Boolean).map(b => URL.createObjectURL(b));

  host.innerHTML = photoUrls.length
    ? photoUrls.map((url, i) => `<img class="photo" src="${url}" alt="Photo ${i + 1} of the offer">`).join('')
    : '<p class="sheet-note">Those photos are no longer stored on this device.</p>';
}

function releasePhotos() {
  for (const url of photoUrls) URL.revokeObjectURL(url);
  photoUrls = [];
}

export function closeDetail() {
  $('#detail').hidden = true;
  releasePhotos();
}

/* ---------- the form ---------- */

export function buildFormOptions() {
  const fill = (sel, items) => {
    $(sel).innerHTML = items.map(i => `<option value="${esc(i.id)}">${esc(i.label)}</option>`).join('');
  };
  fill('[name="sourceType"]', SOURCE_TYPES);
  fill('[name="kind"]', KINDS);

  $('#category-chips').innerHTML = CATEGORIES
    .map(c => `<button type="button" class="chip" data-cat="${esc(c.id)}" aria-pressed="false">${esc(c.label)}</button>`)
    .join('');
}

const listToText = list => (list || []).join(', ');
const textToList = text => String(text || '').split(',').map(s => s.trim()).filter(Boolean);
const numOrNull = v => (String(v).trim() === '' ? null : Number(v));

/* Always through `form.elements`. Reaching for `form.title` directly would
   collide with HTMLElement's own `title` property. */
const field = name => $('#perk-form').elements[name];

export function fillForm(perk) {
  const set = (name, value) => { field(name).value = value; };
  set('title', perk.title || '');
  set('sourceType', perk.source?.type || 'card');
  set('sourceName', perk.source?.name || '');
  set('kind', perk.kind || 'discount');
  set('value', perk.value || '');
  set('cost', perk.cost ?? '');
  set('faceValue', perk.faceValue ?? '');
  set('merchants', listToText(perk.merchants));
  set('keywords', listToText(perk.keywords));
  set('minSpend', perk.minSpend ?? '');
  set('cap', perk.cap || '');
  set('conditions', perk.conditions || '');
  set('expiry', perk.expiry || '');
  set('status', perk.status || 'active');
  set('notes', perk.notes || '');

  const chosen = new Set(perk.categories || []);
  for (const chip of document.querySelectorAll('#category-chips .chip')) {
    chip.setAttribute('aria-pressed', chosen.has(chip.dataset.cat) ? 'true' : 'false');
  }
}

export function readForm(id) {
  const get = name => field(name).value;
  return {
    id: id || '',
    source: { type: get('sourceType'), name: get('sourceName').trim() },
    title: get('title').trim(),
    kind: get('kind'),
    value: get('value').trim(),
    cost: numOrNull(get('cost')),
    faceValue: numOrNull(get('faceValue')),
    merchants: textToList(get('merchants')),
    keywords: textToList(get('keywords')),
    categories: [...document.querySelectorAll('#category-chips .chip[aria-pressed="true"]')].map(c => c.dataset.cat),
    minSpend: numOrNull(get('minSpend')),
    cap: get('cap').trim(),
    conditions: get('conditions').trim(),
    expiry: get('expiry'),
    status: get('status'),
    notes: get('notes').trim()
  };
}

export function say(selector, message, tone = '') {
  const el = $(selector);
  el.textContent = message;
  el.className = `status ${tone}`;
}
