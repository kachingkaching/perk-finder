/* Photographs of the offers, kept in IndexedDB.

   Everything else this app stores is small text and lives in localStorage. That
   will not do for photographs: localStorage holds strings, so a picture has to
   be base64-encoded — a third larger than the file — against a budget of about
   five megabytes for the whole origin. One photograph off a phone would eat
   most of it. IndexedDB holds Blobs as they are, with room to spare.

   Photographs are shrunk before they are stored. A coupon needs to be readable,
   not archival, and 1600px along the long edge is plenty for reading small
   print while being roughly a tenth of what the camera produced. */

const DB_NAME = 'perkfinder-images';
const DB_VERSION = 1;
const STORE = 'images';

const MAX_EDGE = 1600;
const QUALITY = 0.72;

let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open the photo store.'));
  });
  return dbPromise;
}

function run(mode, work) {
  return openDB().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = work(tx.objectStore(STORE));
    tx.onabort = () => reject(tx.error);
    tx.onerror = () => reject(tx.error);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }));
}

const newId = () => `img_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

/* Re-encode at a sensible size. Any failure here — an unreadable file, a
   browser without createImageBitmap — falls back to storing what we were
   given, because a large photograph beats a lost one. */
async function shrink(file) {
  try {
    // `from-image` applies the EXIF rotation, so photographs taken sideways are
    // stored the right way up rather than needing correcting on every display.
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));

    if (scale === 1 && file.size < 400_000) {
      bitmap.close?.();
      return file;
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();

    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', QUALITY));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}

export async function put(file) {
  const blob = await shrink(file);
  const id = newId();
  await run('readwrite', store => store.put(blob, id));
  return id;
}

export async function putMany(files) {
  const ids = [];
  for (const file of files) ids.push(await put(file));
  return ids;
}

export async function get(id) {
  try {
    return (await run('readonly', store => store.get(id))) || null;
  } catch {
    return null;
  }
}

/* Missing photographs are returned as nulls rather than throwing: a perk whose
   picture has been cleared is still a perk, and should still open. */
export async function getMany(ids = []) {
  const out = [];
  for (const id of ids) out.push(await get(id));
  return out;
}

/* The dominant colour of a photograph, for tinting its tile.

   A flat average turns everything the same muddy beige, because most of a
   coupon photograph is paper and desk. So the pixels are bucketed by hue and
   the fullest-coloured bucket wins, with near-white and near-black thrown out
   first — what is left is the colour a person would say the coupon "is".
   Reading pixels is only possible at all because the photograph came from our
   own IndexedDB via a blob: URL; a cross-origin logo would taint the canvas. */
export async function dominantColour(blob) {
  try {
    const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
    const size = 48;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bitmap, 0, 0, size, size);
    bitmap.close?.();

    const { data } = ctx.getImageData(0, 0, size, size);
    const buckets = new Map();

    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
      if (a < 200) continue;

      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      if (max > 240 && min > 220) continue;          // paper
      if (max < 32) continue;                        // shadow
      const saturation = max === 0 ? 0 : (max - min) / max;

      const key = `${r >> 5}|${g >> 5}|${b >> 5}`;   // 32-level buckets
      const bucket = buckets.get(key) || { r: 0, g: 0, b: 0, n: 0, weight: 0 };
      bucket.r += r; bucket.g += g; bucket.b += b; bucket.n += 1;
      bucket.weight += 1 + saturation * 3;           // colour beats grey
      buckets.set(key, bucket);
    }

    let best = null;
    for (const bucket of buckets.values()) {
      if (!best || bucket.weight > best.weight) best = bucket;
    }
    if (!best) return '';

    const hex = n => Math.round(n / best.n).toString(16).padStart(2, '0');
    return `#${hex(best.r)}${hex(best.g)}${hex(best.b)}`;
  } catch {
    return '';
  }
}

export async function removeMany(ids = []) {
  for (const id of ids) {
    try {
      await run('readwrite', store => store.delete(id));
    } catch {
      /* Nothing useful to do — the perk is already gone. */
    }
  }
}
