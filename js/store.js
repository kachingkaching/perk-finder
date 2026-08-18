/* Persistence. Everything the app keeps goes through here.

   localStorage rather than IndexedDB: perks are small text records, and there
   are tens of them rather than thousands, so the whole library is a single JSON
   blob — which is also what makes export/import a handful of lines. The
   photographs are the exception and live in js/images.js; a perk holds only
   their ids and the colour sampled from the first of them.

   Caveat worth knowing: localStorage is per-browser. Your phone and your Mac
   keep separate libraries, and clearing site data wipes one. Export is the
   bridge and the backup. */

import { SEED_PERKS } from './data.js';

const PERKS_KEY = 'perkfinder.perks';
const SETTINGS_KEY = 'perkfinder.settings';
const SEEDED_KEY = 'perkfinder.seeded';

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

const now = () => new Date().toISOString();

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    // Quota is the only realistic failure here, and silently losing an edit is
    // worse than an ugly alert.
    console.error('Could not save', err);
    throw new Error('Could not save — the browser refused to store more data.');
  }
}

/* ---------- perks ---------- */

/* A perk always comes back with every field present, so nothing downstream has
   to guard against undefined. */
export function blank() {
  return {
    id: '',
    source: { type: 'card', name: '' },
    title: '',
    kind: 'discount',
    merchants: [],
    categories: [],
    keywords: [],
    value: '',
    cost: null,
    faceValue: null,
    minSpend: null,
    cap: '',
    conditions: '',
    expiry: '',
    status: 'active',
    notes: '',
    images: [],        // ids into js/images.js, not the pictures themselves
    tint: '',          // dominant colour of the first photo, for its tile
    createdAt: '',
    updatedAt: ''
  };
}

const normalise = perk => ({
  ...blank(),
  ...perk,
  source: { type: 'card', name: '', ...(perk.source || {}) },
  merchants: (perk.merchants || []).filter(Boolean),
  categories: (perk.categories || []).filter(Boolean),
  keywords: (perk.keywords || []).filter(Boolean),
  images: (perk.images || []).filter(Boolean)
});

export function allPerks() {
  return read(PERKS_KEY, []).map(normalise);
}

export function getPerk(id) {
  return allPerks().find(p => p.id === id) || null;
}

export function savePerk(perk) {
  const perks = allPerks();
  const record = normalise(perk);
  const index = perks.findIndex(p => p.id === record.id && record.id);

  if (index === -1) {
    record.id = record.id || uid();
    record.createdAt = record.createdAt || now();
    record.updatedAt = now();
    perks.push(record);
  } else {
    record.createdAt = perks[index].createdAt || now();
    record.updatedAt = now();
    perks[index] = record;
  }

  write(PERKS_KEY, perks);
  return record;
}

export function deletePerk(id) {
  write(PERKS_KEY, allPerks().filter(p => p.id !== id));
}

export function replaceAll(perks) {
  write(PERKS_KEY, perks.map(normalise));
}

/* ---------- settings ---------- */

export function getSettings() {
  return { apiKey: '', model: '', ...read(SETTINGS_KEY, {}) };
}

export function saveSettings(patch) {
  write(SETTINGS_KEY, { ...getSettings(), ...patch });
}

/* ---------- first run ---------- */

/* Seeded once, and remembered separately from the perks themselves — so that
   deleting both examples does not bring them back on the next reload. */
export function seedIfEmpty() {
  if (localStorage.getItem(SEEDED_KEY)) return;
  if (allPerks().length === 0) SEED_PERKS.forEach(savePerk);
  localStorage.setItem(SEEDED_KEY, now());
}

/* ---------- backup ---------- */

/* Photographs are deliberately left out: they live in IndexedDB as binary, and
   base64-ing half a dozen of them into a file you are meant to copy and paste
   would make the export unusable. The ids travel, so a perk restored on the
   same device finds its pictures again. */
export function exportJson() {
  return JSON.stringify({ version: 1, exportedAt: now(), perks: allPerks() }, null, 2);
}

/* Accepts either a full export file or a bare array of perks, and merges by id
   rather than overwriting — importing a phone backup onto the Mac should not
   silently drop what is only on the Mac. */
export function importJson(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('That is not valid JSON.');
  }

  const incoming = Array.isArray(parsed) ? parsed : parsed.perks;
  if (!Array.isArray(incoming)) throw new Error('No perks found in that file.');

  const byId = new Map(allPerks().map(p => [p.id, p]));
  let added = 0;
  let updated = 0;

  for (const raw of incoming) {
    const perk = normalise(raw);
    perk.id = perk.id || uid();
    if (byId.has(perk.id)) updated += 1; else added += 1;
    byId.set(perk.id, perk);
  }

  write(PERKS_KEY, [...byId.values()]);
  return { added, updated };
}
