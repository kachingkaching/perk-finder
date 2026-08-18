/* Boot and wiring. All the state this app has lives in the `state` object
   below — there is not enough of it to justify anything cleverer. */

import * as store from './store.js';
import * as images from './images.js';
import * as ai from './ai.js';
import { byCategory, categoriesOfPerk, rank } from './search.js';
import * as views from './views.js';

const $ = sel => document.querySelector(sel);

/* Enough for a coupon's front and back plus a few pages of terms, without
   sending a payload that will time out on a phone connection. */
const MAX_SHOTS = 6;

const state = {
  screen: 'search',
  query: '',
  perks: [],
  results: { strong: [], maybe: [], expired: [] },
  ai: null,          // null until asked; then { matches, note } or { error }
  aiBusy: false,
  category: '',      // browsing a category instead of searching; '' means neither
  perkFilter: { kind: '', category: '' },   // narrows the Perks page only
  editingId: '',     // '' means the form is adding rather than editing
  /* Photographs on the Add screen, in the order they will be shown. A photo is
     either one just picked ({ file }) or one already saved ({ id }); keeping
     both in one list means the strip, the AI call and saving all treat "the
     pictures for this perk" as a single thing. */
  shots: []
};

/* ---------- screens ---------- */

function show(screen) {
  state.screen = screen;
  for (const section of document.querySelectorAll('.screen')) {
    section.hidden = section.id !== `screen-${screen}`;
  }
  for (const tab of document.querySelectorAll('.tabs button')) {
    tab.classList.toggle('active', tab.dataset.screen === screen);
  }
  if (screen === 'library') drawLibrary();
  if (screen === 'search') {
    $('#q').focus({ preventScroll: true });
    /* The search rail may have been drawn while this screen was hidden, where it
       measures zero wide and cannot tell whether anything overflows. Now that it
       is on screen, ask again. */
    views.updateRailHints($('#cat-rail'));
  }
}

/* ---------- search ---------- */

function drawSearch() {
  views.renderCategoryRail(state.perks, state.category);

  if (state.category) {
    views.renderBrowse(state.category, byCategory(state.category, state.perks));
    return;
  }

  views.renderSearch({
    query: state.query,
    results: state.results,
    perks: state.perks,
    ai: state.ai,
    aiBusy: state.aiBusy,
    aiAvailable: ai.hasKey()
  });
}

function runSearch(query) {
  state.query = query;
  state.category = '';       // typing is a different question from browsing
  state.ai = null;           // and a new question deserves a fresh answer
  state.aiBusy = false;
  state.results = rank(query, state.perks);
  $('#q-clear').hidden = !query;
  drawSearch();
}

/* Tapping the category you are already in backs out of it. */
function browseCategory(id) {
  state.category = state.category === id ? '' : id;
  if (state.category) {
    $('#q').value = '';
    state.query = '';
    state.results = rank('', state.perks);
    $('#q-clear').hidden = true;
  }
  drawSearch();
  $('#screen-search .scroll').scrollTop = 0;
}

async function askAI() {
  state.aiBusy = true;
  drawSearch();
  try {
    state.ai = await ai.askAI(state.query, state.perks);
  } catch (err) {
    state.ai = { error: err.message, matches: [] };
  }
  state.aiBusy = false;
  drawSearch();
}

/* ---------- library ---------- */

function reload() {
  state.perks = store.allPerks();
  state.results = rank(state.query, state.perks);
}

function drawLibrary() {
  const { kind, category } = state.perkFilter;
  const shown = state.perks.filter(p =>
    (!kind || p.kind === kind)
    && (!category || categoriesOfPerk(p).has(category)));

  views.renderPerkFilters(state.perks, state.perkFilter);
  views.renderLibrary(shown, Boolean(kind || category));
}

/* Chips toggle: tapping the one already on turns it off, so there is always a
   way back without hunting for "Show all". */
function togglePerkFilter(type, value) {
  if (type === 'clear') state.perkFilter = { kind: '', category: '' };
  else state.perkFilter[type] = state.perkFilter[type] === value ? '' : value;
  drawLibrary();
  $('#screen-library .scroll').scrollTop = 0;
}

/* ---------- the form ---------- */

function openDetail(id) {
  const perk = store.getPerk(id);
  if (perk) views.renderDetail(perk);
}

/* Spending a one-off coupon should not mean opening the edit form and hunting
   for a dropdown. Used perks drop out of search but stay in the library. */
function markUsed(id) {
  const perk = store.getPerk(id);
  if (!perk) return;
  store.savePerk({ ...perk, status: perk.status === 'used' ? 'active' : 'used' });
  reload();
  views.closeDetail();
  drawSearch();
  if (state.screen === 'library') drawLibrary();
}

function openForm(perk) {
  const editing = Boolean(perk?.id);
  state.editingId = editing ? perk.id : '';
  views.fillForm(perk || store.blank());

  $('#form-heading').textContent = editing ? 'Edit perk' : 'Add a perk';
  $('#form-delete').hidden = !editing;
  $('#form-cancel').hidden = !editing;

  // Reading an offer into a blank form is for new perks; the photographs
  // themselves stay available either way, so they can be seen and changed.
  $('#intake').hidden = editing;
  $('#ai-fill').hidden = editing;
  $('#photos-hint').textContent = editing
    ? 'Photos of this offer. Tap ✕ to remove one, or add another.'
    : 'Photograph the offer. Add more than one if the terms are on the back.';

  clearShots();
  if (editing) loadSavedShots(perk);

  views.say('#form-status', '');
  views.say('#intake-status', '');
  show('add');
  $('#screen-add .scroll').scrollTop = 0;
}

/* One object URL per photograph, created once and revoked only when that
   photograph actually leaves the list. Revoking on every redraw instead would
   race the browser: it can still be fetching a thumbnail when the next redraw
   pulls the URL out from under it, and the image comes up broken. */
const shotUrls = new Map();      // shot object -> object URL

function shotUrl(shot) {
  if (!shotUrls.has(shot) && shot.file) shotUrls.set(shot, URL.createObjectURL(shot.file));
  return shotUrls.get(shot) || '';
}

function drawShots() {
  const host = $('#shot-preview');
  host.hidden = state.shots.length === 0;
  host.innerHTML = state.shots.map((shot, i) => `
    <div class="shot">
      <img src="${shotUrl(shot)}" alt="Photo ${i + 1} of the offer">
      <button type="button" class="shot-x" data-shot="${i}" aria-label="Remove photo ${i + 1}">✕</button>
      <span class="shot-n">${i + 1}</span>
    </div>`).join('');

  /* Released only after the new markup is in place and a tick has passed: a
     thumbnail that is being removed may still be mid-fetch, and pulling its URL
     away in the same breath aborts that fetch noisily. */
  setTimeout(() => {
    for (const [shot, url] of shotUrls) {
      if (!state.shots.includes(shot)) {
        URL.revokeObjectURL(url);
        shotUrls.delete(shot);
      }
    }
  }, 0);
}

/* Photographs already saved against a perk, pulled back out so they can be
   seen and removed while editing. */
async function loadSavedShots(perk) {
  const blobs = await images.getMany(perk.images || []);
  const found = (perk.images || [])
    .map((id, i) => (blobs[i] ? { id, file: blobs[i] } : null))
    .filter(Boolean);

  // The perk may have been closed and another opened while this was loading.
  if (state.editingId !== perk.id) return;
  state.shots = found;
  drawShots();
}

function clearShots() {
  state.shots = [];
  $('#shot').value = '';
  drawShots();
}

async function aiFill() {
  const text = $('#paste').value;
  if (!text.trim() && !state.shots.length) {
    views.say('#intake-status', 'Add a photo or paste the text first.', 'error');
    return;
  }
  if (!ai.hasKey()) {
    views.say('#intake-status', 'Add a Gemini key in Settings, or fill the form in by hand.', 'error');
    return;
  }

  const button = $('#ai-fill');
  button.disabled = true;
  const n = state.shots.length;
  views.say('#intake-status', n > 1 ? `Reading ${n} photos…` : 'Reading the offer…');

  try {
    const draft = await ai.parsePromo({ text, images: state.shots.map(s => s.file) });
    views.fillForm(draft);
    // Most of what it worked out lives under More details — open it so the
    // answers can actually be checked before saving.
    $('#more-details').open = true;
    views.say('#intake-status', 'Filled in — have a look before saving.', 'good');
  } catch (err) {
    views.say('#intake-status', err.message, 'error');
  } finally {
    button.disabled = false;
  }
}

async function saveForm(event) {
  event.preventDefault();
  const perk = views.readForm(state.editingId);
  if (!perk.title || !perk.source.name) {
    views.say('#form-status', 'It needs at least an offer and where it comes from.', 'error');
    return;
  }

  const button = $('#perk-form button[type="submit"]');
  button.disabled = true;

  try {
    /* Store any newly picked photographs, keep the ids of ones already saved,
       and drop the ids of any removed here. A photograph that fails to store
       must not lose you the perk, so that failure is reported and stepped over. */
    const kept = [];
    let photoTrouble = false;

    for (const shot of state.shots) {
      if (shot.id) { kept.push(shot.id); continue; }
      try {
        kept.push(await images.put(shot.file));
      } catch {
        photoTrouble = true;
      }
    }

    const before = store.getPerk(state.editingId)?.images || [];
    perk.images = kept;

    /* Sampled once, here, rather than on every render of every tile. */
    const cover = state.shots[0]?.file || (kept[0] ? await images.get(kept[0]) : null);
    perk.tint = cover ? await images.dominantColour(cover) : '';

    const saved = store.savePerk(perk);
    await images.removeMany(before.filter(id => !kept.includes(id)));

    reload();
    state.editingId = saved.id;
    $('#paste').value = '';
    clearShots();

    /* Landing back on the form you just filled in gives you no sign it worked.
       Show the saved perk instead — the thing you were making. */
    if (photoTrouble) {
      views.say('#form-status', 'Saved, but a photo could not be stored.', 'error');
    } else {
      views.say('#form-status', '');
      show('library');
      drawLibrary();
      openDetail(saved.id);
    }
  } catch (err) {
    views.say('#form-status', err.message, 'error');
  } finally {
    button.disabled = false;
  }
}

async function deleteCurrent() {
  if (!state.editingId) return;
  const perk = store.getPerk(state.editingId);
  if (!confirm(`Delete “${perk?.title || 'this perk'}”? This cannot be undone.`)) return;

  store.deletePerk(state.editingId);
  await images.removeMany(perk?.images || []);
  clearShots();
  reload();
  drawSearch();
  show('library');
}

/* ---------- settings ---------- */

function loadSettings() {
  const s = ai.settings();
  $('#api-key').value = s.apiKey;
  $('#model').value = s.model;
}

function saveSettings() {
  store.saveSettings({ apiKey: $('#api-key').value.trim(), model: $('#model').value.trim() });
  loadSettings();       // show the tidied-up model name back
  views.say('#settings-status', ai.hasKey() ? 'Saved. The AI is available now.' : 'Saved.', 'good');
  drawSearch();
}

/* "That model name was not recognised" is only actionable if you can see the
   list. Ask the key what it can reach, and let a tap pick one. */
async function checkModels() {
  const button = $('#check-models');
  button.disabled = true;
  $('#model-list').innerHTML = '';
  views.say('#settings-status', 'Asking Google…');

  try {
    const models = await ai.listModels();
    if (!models.length) {
      views.say('#settings-status', 'That key reported no models at all.', 'error');
      return;
    }
    views.say('#settings-status', `${models.length} models available. Tap one to use it.`, 'good');
    $('#model-list').innerHTML = models
      .map(m => `<button type="button" class="chip" data-model="${views.esc(m)}">${views.esc(m)}</button>`)
      .join('');
  } catch (err) {
    views.say('#settings-status', err.message, 'error');
  } finally {
    button.disabled = false;
  }
}

/* ---------- wiring ---------- */

function wire() {
  for (const tab of document.querySelectorAll('.tabs button')) {
    tab.addEventListener('click', () => {
      if (tab.dataset.screen === 'add') openForm(null);
      else show(tab.dataset.screen);
    });
  }

  $('#q').addEventListener('input', e => runSearch(e.target.value));
  $('#q-clear').addEventListener('click', () => {
    $('#q').value = '';
    runSearch('');
    $('#q').focus();
  });

  // One listener for the whole results area: example chips, category tiles,
  // perk cards, Ask AI.
  $('#search-results').addEventListener('click', event => {
    const example = event.target.closest('[data-example]');
    if (example) {
      $('#q').value = example.dataset.example;
      runSearch(example.dataset.example);
      return;
    }
    const browse = event.target.closest('[data-cat-browse]');
    if (browse) { browseCategory(browse.dataset.catBrowse); return; }
    if (event.target.closest('#ask-ai')) { askAI(); return; }
    const card = event.target.closest('[data-perk]');
    if (card) openDetail(card.dataset.perk);
  });

  $('#cat-rail').addEventListener('click', event => {
    const chip = event.target.closest('[data-cat-browse]');
    if (chip) browseCategory(chip.dataset.catBrowse);
  });

  $('#perk-filters').addEventListener('click', event => {
    const chip = event.target.closest('[data-filter]');
    if (chip) togglePerkFilter(chip.dataset.filter, chip.dataset.value);
  });

  $('#library-list').addEventListener('click', event => {
    const card = event.target.closest('[data-perk]');
    if (card) openDetail(card.dataset.perk);
  });

  // The sheet: the backdrop and Escape close it; Edit hands over to the form.
  $('#detail-close').addEventListener('click', views.closeDetail);
  $('#detail').addEventListener('click', event => {
    if (event.target.id === 'detail') views.closeDetail();
    const edit = event.target.closest('#detail-edit');
    if (edit) {
      views.closeDetail();
      openForm(store.getPerk(edit.dataset.perk));
      return;
    }
    const used = event.target.closest('#detail-used');
    if (used) markUsed(used.dataset.perk);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !$('#detail').hidden) views.closeDetail();
  });

  $('#category-chips').addEventListener('click', event => {
    const chip = event.target.closest('.chip');
    if (!chip) return;
    chip.setAttribute('aria-pressed', chip.getAttribute('aria-pressed') === 'true' ? 'false' : 'true');
  });

  // Appends rather than replaces, so the front and the back of a coupon can be
  // picked in two goes — iOS only lets you choose from one album at a time.
  $('#shot').addEventListener('change', event => {
    const picked = [...(event.target.files || [])];
    event.target.value = '';
    if (!picked.length) return;

    state.shots = [...state.shots, ...picked.map(file => ({ file }))].slice(0, MAX_SHOTS);
    drawShots();
    views.say('#intake-status',
      state.shots.length === MAX_SHOTS
        ? `${MAX_SHOTS} photos is the limit — press AI fill.`
        : `${state.shots.length} photo${state.shots.length === 1 ? '' : 's'} ready — add another, or press AI fill.`);
  });

  $('#shot-preview').addEventListener('click', event => {
    const x = event.target.closest('[data-shot]');
    if (!x) return;
    state.shots.splice(Number(x.dataset.shot), 1);
    drawShots();
  });
  $('#ai-fill').addEventListener('click', aiFill);
  $('#perk-form').addEventListener('submit', saveForm);
  $('#form-delete').addEventListener('click', deleteCurrent);
  $('#form-cancel').addEventListener('click', () => show('library'));

  $('#save-settings').addEventListener('click', saveSettings);
  $('#check-models').addEventListener('click', checkModels);
  $('#model-list').addEventListener('click', event => {
    const chip = event.target.closest('[data-model]');
    if (!chip) return;
    $('#model').value = chip.dataset.model;
    saveSettings();
  });

  /* A file is the honest unit for a backup: it survives being emailed to
     yourself, it can be handed straight back to "Restore from a file", and it
     does not ask anyone to select 200 lines of JSON on a phone. Copying as text
     stays available for people who want it. */
  $('#export-file').addEventListener('click', () => {
    const stamp = new Date().toISOString().slice(0, 10);
    const blob = new Blob([store.exportJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `perk-finder-${stamp}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    views.say('#backup-status',
      `Saved ${state.perks.length} perk${state.perks.length === 1 ? '' : 's'} to your downloads. Email it to yourself to keep it safe.`, 'good');
  });

  $('#restore-file').addEventListener('change', async event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      const { added, updated } = store.importJson(await file.text());
      reload();
      drawSearch();
      if (state.screen === 'library') drawLibrary();
      views.say('#backup-status',
        `Brought back ${added} perk${added === 1 ? '' : 's'}${updated ? `, and updated ${updated}` : ''}.`, 'good');
    } catch (err) {
      views.say('#backup-status', `${file.name} could not be read — ${err.message}`, 'error');
    }
  });

  $('#export').addEventListener('click', async () => {
    const box = $('#backup');
    box.value = store.exportJson();

    /* Put it on the clipboard if we can, so "email this to yourself" is one
       paste. The clipboard API needs a secure context, which http:// over the
       home network is not — hence selecting the text as the fallback. */
    try {
      await navigator.clipboard.writeText(box.value);
      views.say('#backup-status', `Copied — ${state.perks.length} perks. Paste them into an email to yourself.`, 'good');
    } catch {
      box.focus();
      box.select();
      views.say('#backup-status', `${state.perks.length} perks, selected below. Copy them and paste into an email to yourself.`, 'good');
    }
  });

  $('#import').addEventListener('click', () => {
    if (!$('#backup').value.trim()) {
      views.say('#backup-status', 'Paste your saved perks into the box first, or use “Restore from a file”.', 'error');
      return;
    }
    try {
      const { added, updated } = store.importJson($('#backup').value);
      reload();
      drawSearch();
      if (state.screen === 'library') drawLibrary();
      views.say('#backup-status',
        `Brought back ${added} perk${added === 1 ? '' : 's'}${updated ? `, and updated ${updated}` : ''}.`, 'good');
    } catch (err) {
      views.say('#backup-status', err.message, 'error');
    }
  });
}

/* ---------- go ---------- */

store.seedIfEmpty();
reload();
views.buildFormOptions();
loadSettings();
wire();
drawSearch();
show('search');
