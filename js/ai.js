/* The two AI operations, over Gemini.

   Nothing here runs unless a key is saved in Settings, and both operations are
   written so their caller can carry on without them: search falls back to the
   local engine, and the Add form falls back to being typed by hand.

   The provider adapter in ./providers/gemini.js was copied verbatim from the
   Skincare Library, where its request shape was verified against Google's docs.
   This API is not the models/{id}:generateContent one — do not "correct" it
   from memory. */

import * as gemini from './providers/gemini.js';
import * as store from './store.js';
import { CATEGORIES, CATEGORY_LABEL, KINDS, SOURCE_TYPES } from './data.js';
import { isExpired } from './search.js';

const CATEGORY_IDS = CATEGORIES.map(c => c.id);

/* Model ids are hyphenated and lower case. Typing "Gemini 2.5 Flash Lite" is
   the obvious thing to do and produces a 404 that reads like the model does not
   exist, so fix the shape here rather than making that your problem. */
const tidyModel = m => String(m || '').trim().toLowerCase().replace(/\s+/g, '-');

export function settings() {
  const raw = store.getSettings();
  return { apiKey: raw.apiKey || '', model: tidyModel(raw.model) || gemini.MODELS.standard };
}

/* Which models this key can actually reach, so "that model was not recognised"
   is answerable without guessing. Returns the ids the API reports. */
export async function listModels() {
  const { apiKey } = requireKey();
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
    headers: { 'x-goog-api-key': apiKey }
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const first = Array.isArray(body) ? body[0] : body;
    throw new Error(first?.error?.message || `Google returned ${response.status}.`);
  }

  const data = await response.json();
  return (data.models || [])
    .map(m => String(m.name || '').replace(/^models\//, ''))
    .filter(Boolean)
    .sort();
}

export const hasKey = () => Boolean(settings().apiKey);

function requireKey() {
  const { apiKey, model } = settings();
  if (!apiKey) throw new Error('Add a Gemini API key in Settings first.');
  return { apiKey, model };
}

/* ---------- 1. ask the AI to search the library ---------- */

/* One line per perk, ids included, so the model can only ever point at
   something that really exists. Expired perks are labelled rather than hidden —
   "you had one but it ran out" is a useful answer. */
export function digest(perks) {
  if (!perks.length) return 'The library is empty.';
  return perks.map(p => {
    const bits = [
      `id:${p.id}`,
      `${p.source?.name || 'unknown source'} (${p.source?.type || 'other'})`,
      p.title
    ];
    if (p.value) bits.push(`worth: ${p.value}`);
    if (p.cost != null && p.faceValue != null) bits.push(`pay ${p.cost} for ${p.faceValue}`);
    if (p.merchants?.length) bits.push(`at: ${p.merchants.join(', ')}`);
    if (p.categories?.length) bits.push(`for: ${p.categories.map(c => CATEGORY_LABEL[c] || c).join(', ')}`);
    if (p.keywords?.length) bits.push(`also: ${p.keywords.join(', ')}`);
    if (p.minSpend != null) bits.push(`min spend ${p.minSpend}`);
    if (p.conditions) bits.push(`conditions: ${p.conditions}`);
    if (p.expiry) bits.push(`${isExpired(p) ? 'EXPIRED' : 'expires'} ${p.expiry}`);
    return `- ${bits.join(' | ')}`;
  }).join('\n');
}

const SEARCH_SYSTEM = `You help someone in Hong Kong work out, at the moment of paying, which of their own discounts applies to what they are about to buy.

Rules you must hold to:
- Recommend only from the perks you are given, by their exact id. Never invent a perk, a merchant, or a term that was not in the list.
- Judge fit honestly. A card that earns miles on all spending is a weak match for a specific shop, not a strong one — say so rather than padding the answer.
- If nothing in the list genuinely applies, return an empty list. A wrong "yes" costs them money at the till; an honest "no" costs nothing.
- Say plainly if a perk is expired or needs something bought in advance.
- Be brief and concrete. "why" is one short sentence. "howToUse" is the action to take right now, in one short sentence.`;

export async function askAI(query, perks, signal) {
  const { apiKey, model } = requireKey();

  const schema = {
    type: 'object',
    properties: {
      matches: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            why: { type: 'string' },
            howToUse: { type: 'string' },
            confidence: { type: 'string', enum: ['strong', 'partial'] }
          },
          required: ['id', 'why', 'howToUse', 'confidence']
        }
      },
      note: { type: 'string' }
    },
    required: ['matches', 'note']
  };

  const { text } = await gemini.generate({
    apiKey,
    model,
    system: SEARCH_SYSTEM,
    turns: [gemini.userTurn(
      `They are about to buy: "${query}"\n\nTheir perks:\n${digest(perks)}\n\n`
      + 'Which of these apply? Order them best first. If none apply, return an empty list and use "note" to say so in one sentence.'
    )],
    schema,
    signal
  });

  const parsed = gemini.parseJson(text);
  const byId = new Map(perks.map(p => [p.id, p]));

  // Trust nothing: drop any id the model made up.
  const matches = (Array.isArray(parsed.matches) ? parsed.matches : [])
    .filter(m => byId.has(m.id))
    .map(m => ({
      perk: byId.get(m.id),
      why: m.why || '',
      howToUse: m.howToUse || '',
      confidence: m.confidence === 'strong' ? 'strong' : 'partial'
    }));

  return { matches, note: parsed.note || '' };
}

/* ---------- 2. read a promo and fill in the form ---------- */

const PARSE_SYSTEM = `You read Hong Kong promotional material — a screenshot from a banking or payment app, or pasted marketing text — and turn it into one structured record.

Rules you must hold to:
- Transcribe what is actually there. Never invent an expiry date, a discount rate, or a condition that is not stated. Leave a field empty rather than guessing.
- Amounts are in Hong Kong dollars unless the material says otherwise. Record numbers as plain numbers, without currency symbols.
- For a voucher sold at a discount, "cost" is what they pay and "faceValue" is what it is worth.
- "conditions" is the fine print that decides whether the offer actually fires: which card must be used, minimum spend, whether it must be bought in the app first, in-store only, new customers only.
- Chinese material stays meaningful: keep the shop's Chinese name in "merchants" alongside any English one.
- Write "title" as the offer in a few words, the way they would recognise it in a list.`;

function parseSchema() {
  return {
    type: 'object',
    properties: {
      sourceType: { type: 'string', enum: SOURCE_TYPES.map(s => s.id) },
      sourceName: { type: 'string' },
      title: { type: 'string' },
      kind: { type: 'string', enum: KINDS.map(k => k.id) },
      merchants: { type: 'array', items: { type: 'string' } },
      categories: { type: 'array', items: { type: 'string', enum: CATEGORY_IDS } },
      keywords: { type: 'array', items: { type: 'string' } },
      value: { type: 'string' },
      cost: { type: 'number' },
      faceValue: { type: 'number' },
      minSpend: { type: 'number' },
      cap: { type: 'string' },
      conditions: { type: 'string' },
      expiry: { type: 'string' },
      notes: { type: 'string' }
    },
    required: ['sourceType', 'sourceName', 'title', 'kind', 'merchants', 'categories', 'keywords', 'value', 'conditions', 'expiry']
  };
}

/* gemini.userTurn carries a single image. A paper coupon has terms on the back,
   so this builds the same turn shape with as many as were handed over. */
async function turnWithImages(text, images) {
  const content = [];
  if (text) content.push({ type: 'text', text });
  for (const file of images) {
    content.push({
      type: 'image',
      data: await gemini.blobToBase64(file),
      mime_type: file.type || 'image/jpeg'
    });
  }
  return { type: 'user_input', content };
}

const ASK = `Read this offer and record it.

Fill in every field you can support from what is in front of you. Use an empty string or empty list for anything the material does not say — an empty expiry is better than an invented one.

"expiry" must be YYYY-MM-DD, or empty if no end date is stated.
"categories" must come from this list, and should describe what the offer can be spent on: ${CATEGORY_IDS.join(', ')}.
"keywords" are the words this person might type when looking for it later, including Chinese ones.`;

/* Takes photographs, pasted text, or both. Returns a draft perk for the form —
   never saved directly, always confirmed by a human first. */
export async function parsePromo({ text, images = [], signal }) {
  const { apiKey, model } = requireKey();
  const shots = [...images].filter(Boolean);
  if (!text?.trim() && !shots.length) throw new Error('Give it a photo or some text first.');

  let prompt = ASK;
  if (shots.length > 1) {
    prompt += `\n\nThere are ${shots.length} photographs. They are pieces of ONE offer — typically the front of a coupon and the terms printed on its back — so read them together and return a single record. Take the fine print from whichever photograph carries it.`;
  }
  if (text?.trim()) {
    prompt += `\n\nThe offer, as text:\n"""\n${text.trim()}\n"""`;
  }

  const { text: reply } = await gemini.generate({
    apiKey,
    model,
    system: PARSE_SYSTEM,
    turns: [await turnWithImages(prompt, shots)],
    schema: parseSchema(),
    signal
  });

  const parsed = gemini.parseJson(reply);
  const list = v => (Array.isArray(v) ? v.filter(Boolean).map(String) : []);
  const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);

  return {
    ...store.blank(),
    source: {
      type: SOURCE_TYPES.some(s => s.id === parsed.sourceType) ? parsed.sourceType : 'card',
      name: parsed.sourceName || ''
    },
    title: parsed.title || '',
    kind: KINDS.some(k => k.id === parsed.kind) ? parsed.kind : 'discount',
    merchants: list(parsed.merchants),
    categories: list(parsed.categories).filter(c => CATEGORY_IDS.includes(c)),
    keywords: list(parsed.keywords),
    value: parsed.value || '',
    cost: num(parsed.cost),
    faceValue: num(parsed.faceValue),
    minSpend: num(parsed.minSpend),
    cap: parsed.cap || '',
    conditions: parsed.conditions || '',
    expiry: /^\d{4}-\d{2}-\d{2}$/.test(parsed.expiry || '') ? parsed.expiry : '',
    notes: parsed.notes || ''
  };
}
