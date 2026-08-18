# Perk Finder

A searchable library of your own discounts — credit card bonuses, payment-app
vouchers, paper coupons — built to answer one question at the moment of paying:
*do I have something for this?*

## Running it

```
python3 serve.py
```

Then `http://localhost:8932` on the Mac. Use `serve.py` rather than
`python3 -m http.server`: it sends `Cache-Control: no-store`, so the browser
can't serve you a stale module after an edit.

## Deploying

Pushing to `main` redeploys — no build step, same as the Skincare Library.
GitHub Pages serves from `main` / root. Every path in `index.html` is relative,
so the app works from a project subfolder as happily as from a domain root.

Editing stays local: work against `serve.py`, push when a batch is worth
shipping.

## Installing it on a phone

Open the Pages URL in Safari and use Share → **Add to Home Screen**. This is
worth doing for a reason beyond convenience: Safari caps script-writable storage
(localStorage *and* IndexedDB) at seven days of no interaction for sites that
are merely visited, and exempts ones that are installed. Uninstalled, a library
left alone for a fortnight can simply be gone.

`manifest.json` supplies the name, colours and icons; `make_icons.py` renders
them all from one mark with no imaging library, in two shapes — rounded with
transparent corners for Safari, and full-bleed inset and marked `maskable` for
Android, which crops to its own shape and would otherwise clip a rounded icon
twice. Run it only when the mark changes; the PNGs are committed.

The installed app is a **different origin** from `localhost`, so it starts with
an empty library. Settings → Keep a copy → Save to a file on one, Restore from a
file on the other.

Still to come: a service worker, which is what makes it open with no signal at
all. Deliberately deferred — a cached shell is exactly the "I edited it and
nothing changed" trap, and it is not worth carrying while the app is changing
daily.

## How search works

Two vocabularies in `js/data.js` do the work, and they run in opposite
directions:

- **Forwards** — the words you type expand through `CATEGORIES` into kinds of
  spending, so "bus" becomes `transport` and finds a card never tagged "bus".
- **Backwards** — a perk tagged only with a shop name expands through
  `MERCHANT_HINTS`, so "herbal tea" finds Hung Fook Tong.

Chinese terms are matched as substrings (no word boundaries); English terms are
matched whole-word with a prefix allowance, so "bus" doesn't hit "business".

Scoring lives in `js/search.js`. A named merchant scores highest, then the
card's own name, then a category you explicitly asked about, then your own
keywords, then incidental prose overlap.

What earns a place under "Use this" is a **direct** hit — a shop the perk names,
the card it sits on, or one of your own keywords — not merely sharing a category
with the query. Category-only matches are held back whenever anything direct
exists, and promoted when nothing else is there. This matters as soon as several
perks share a category: the five sections of the EveryMile merchant list are all
`transport`, so "mtr" would otherwise promote the fuel and cross-border entries
alongside the right one. Every direct hit in the same league as the best one is
shown, so "tea" surfaces both the herbal tea voucher and the café list.

Phrases are matched whole *and* by their parts, so typing "tea" finds something
tagged only "herbal tea". Words under three letters are ignored, so "of" cannot
drag a phrase in. Expired perks are shown dimmed rather than hidden — "you had
one but it ran out" is a useful answer.

## Reading a perk

Library tiles carry only the headline and the benefit. Tapping any perk, on
either screen, opens the detail sheet (`renderDetail` in `js/views.js`) rather
than the edit form — editing is a button inside it. The sheet's reading order is
deliberate: source, title, then the benefit in the largest type on the page,
then where it works (merchants grouped by kind of shop where `MERCHANT_HINTS`
knows it), and the terms folded away at the bottom as bullets, since the fine
print is the one thing never needed in a hurry.

## Photographs

The Add screen takes up to six, appended across separate picks — iOS only offers
one album at a time, and a paper coupon usually needs its back photographed too.
They go to Gemini as one turn carrying several image blocks (`turnWithImages` in
`js/ai.js`, since the provider's own `userTurn` carries a single image), with a
prompt saying they are pieces of one offer. Nothing is stored: the files live in
memory until the model has read them.

Object URLs are created once per file and released a tick after the DOM updates.
Revoking them on every redraw races the browser's own fetch of the thumbnail and
logs a broken image.

## Importing a card's merchant list

`hsbc-everymile-import.json` is the EveryMile designated-merchant leaflet as
five perks, one per section, each with its own exclusions. Load it with
Settings → Keep a copy → **Restore from a file**. Ids are stable, so restoring it
again updates those five rather than duplicating them — which makes the file a
safe thing to edit and re-apply, and a safe thing to keep around as a reset.

Adding a category or a shop is an edit to `js/data.js`, nothing else.

## Browsing

For when you don't know what to type, the rail under the search field and the
grid on the empty state both list categories — but only the ones your library
actually has something in (`categoriesPresent` in `js/search.js`), with counts.
Tapping one browses it; tapping it again backs out. Typing anything cancels the
browse, since searching and browsing are different questions.

## Legibility

Colours are measured, not eyeballed, and every pair carrying text clears WCAG AA
(4.5:1) in both schemes — checked by walking every rendered text node on all four
screens. GetYourGuide's `#ff5533` only manages 3.18:1 on white, so it survives as
`--brand-bright` for borders and focus rings, while `--brand` (`#d63f1f`) carries
anything with text on or beside it. `--brand-text` flips light in dark mode,
because orange *text* on navy wants the opposite treatment to orange *fills*.
Nothing that is a word renders below 12px, and tap targets are ≥44px.

Two false alarms to expect if you re-run a contrast audit: emoji report terrible
ratios because the check reads `color` while they draw their own, and children of
a closed `<details>` keep stale non-zero rects in Chromium, so "is it visible"
has to be judged some other way.

## Four facets, one spine

A perk can be grouped four ways: what you are buying (category), how urgent it
is (state), what form the benefit takes (kind), and which card it sits on
(source). Turning all four into headings shows the same perk three times and
makes a page nobody finishes scrolling. So:

- **State is the spine of Perks** — Just added, Expiring soon, Expired, Already
  used. It is the only facet that changes on its own, and the only one that
  answers "what needs me today". Each perk lands in exactly one band.
- **Kind and category are filter chips** in the bar under the heading, kinds
  first, then a divider, then categories. They narrow the page; the bands stay
  as the structure inside whatever is left. One active of each, combined.
- **Category is the spine of Search**, where the rail already lives — "dining"
  is the question you ask in a shop, not at home.
- **Source is the fallback grouping** for perks no state band claimed. Asking
  "what does my HSBC card give me" is a search, not a heading.

Only kinds and categories the library actually contains are offered, so the bar
never shows a chip that leads nowhere.

Both chip rails sit in a `.rail` wrapper that fades and shows a chevron over
whichever end still has something past it — a chip sliced by the screen edge
otherwise reads as a clipping bug rather than an invitation, and the hint
*disappearing* is what tells you the row has ended. The hint lives on the
wrapper because anything painted on the scroller itself travels with the chips,
and it is `pointer-events: none` so it can never swallow a tap.

`updateRailHints` is also called when a screen is shown, not only when its rail
is drawn: a rail rendered while its screen is hidden measures zero wide and
cannot tell whether anything overflows.

## What a tile looks like

Three fallbacks, best first: **your own photograph** of the offer, then the
**shop's logo**, then the coloured band with a source icon. The photograph wins
because it needs no network, carries no licence question, and is a picture of
the actual coupon.

Logos come from Google's favicon service and are shown straight from the network
as `<img>`, never stored. That is not a choice — none of the logo services
(Google, gstatic, Clearbit, DuckDuckGo) send CORS headers, so the page may
*display* the image but cannot read it, and therefore cannot cache it. Logos are
a nicety that appears online and is quietly absent offline; nothing depends on
one arriving. The service also returns whatever favicon a site happens to have —
sometimes 128px, sometimes 16 — so the mark is never scaled up past its natural
size, only down.

`--tint` is the dominant colour of the first photograph, sampled once at save
time by `dominantColour` in `js/images.js` and stored on the perk. It is set on
the **card**, not the thumbnail: custom properties inherit downwards only, so a
value on the thumbnail is invisible to the text beside it.

Paper coupons get `.ticket` — two notches bitten out of the sides where the
picture meets the text, drawn as circles of the page colour rather than by
clipping, because clipping a grid item is what collapsed the rows before.

## Design

Borrowed from two places. The palette and type are GetYourGuide's language:
navy on white, one hot orange kept for actions, soft-shadowed cards on a faintly
blue-grey ground. The layout is Groupon's: a two-up deal grid rather than a
list, category browsing, and a loud percentage badge on the corner of anything
with a real discount behind it.

Two layout traps are already paid for, both commented in `style.css`:
`overflow: hidden` on a stretched grid item stops it contributing its content
height to the row, and `flex: 1` in a column resolves to `flex-basis: 0%`, which
does the same thing. Either one silently clips every tile to the height of its
thumbnail band.

## AI

Optional. Search, adding, and editing all work with no key at all.

A Gemini key in Settings adds two things: **Ask the AI** on a search that found
nothing strong, and **AI fill**, which reads a screenshot of an offer (or pasted
promo text) into the form for you to confirm. Nothing is ever saved without you
seeing it first, and the AI can only return perks that already exist — invented
ids are dropped in `js/ai.js`.

`js/providers/gemini.js` was copied verbatim from the Skincare Library, where
its request shape was verified against Google's docs. It targets
`/v1beta/interactions`, **not** `models/{id}:generateContent`. Do not "correct"
it from memory — check `ai.google.dev` first.

## Storage

Perks are text and live in localStorage as one JSON blob (`js/store.js`).
Photographs cannot: localStorage holds strings, so a picture must be base64'd —
a third larger than the file — against roughly 5MB for the whole origin, and one
phone photo would eat most of that. Photographs therefore live in IndexedDB as
Blobs (`js/images.js`), downscaled to 1600px on the long edge, with each perk
holding only their ids. EXIF rotation is applied at that point, so sideways
photographs are stored upright rather than corrected on every display.

This means **your phone and your Mac hold separate libraries**, and clearing
site data wipes one. Settings → Keep a copy saves a dated `.json` file and
restores one through a file picker; copying and pasting the text is still there,
folded away, for anyone who wants it. Restoring merges by id rather than
overwriting, so bringing a phone backup onto the Mac never drops what only
exists on the Mac, and re-restoring the same file changes nothing. **The export carries perks, not photographs** —
base64-ing six pictures into a blob of text you are meant to copy and paste
would make it unusable. Ids travel, so photos reattach on the same device.

## Files

| | |
|---|---|
| `js/data.js` | categories, synonyms, merchant hints, the two seed perks |
| `js/search.js` | scoring engine — pure functions, no DOM |
| `js/store.js` | localStorage, export/import |
| `js/ai.js` | the two Gemini operations |
| `js/views.js` | rendering, and the form ↔ record mapping |
| `js/app.js` | state, screens, event wiring |
