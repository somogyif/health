# Health Centre

A personal health intelligence dashboard. A scheduled sync engine pulls from seven
external services — a wearable, a strength-training log, a smart scale, a calendar and
to-do feed, a task manager, a notes workspace and a weather API — normalises them into a
single document, computes
derived metrics (recovery signals, training load, progressive overload, a daily plan),
and publishes to an authenticated endpoint that a static frontend reads. Nothing on the
dashboard is hardcoded: every value is fetched live or computed from fetched data.

**[▶ Live demo](https://somogyif.github.io/health/?demo=1)** — runs on entirely invented
data (every workout, measurement and name in it is made up), no login required. The real dashboard reads private data from an authenticated
endpoint and is not publicly accessible.

> **On how this was built.** I directed Claude Code; I don't write code by hand. What I
> own here is the product: what it should do, how it should be structured, which
> trade-offs to take, and — most of the work — verifying that what came back actually
> holds up against live APIs and adversarial input. Several sections below exist because
> the first working version was wrong in ways that only showed up under real data. Where
> that happened, I've written down what broke and why the fix is structural rather than
> local.

---

## What's in this repository

This repo holds the **static frontend only** — a single-file dashboard, a printable
brief, the demo dataset and PWA assets. The sync engine and the Cloudflare Worker live
outside it, because the sync runs on a personal machine and the data must not be public.

```
index.html            the whole dashboard: HTML + CSS + vanilla JS in one file, no build
brief.html            printable one-page brief
kamra.html            pantry, barcode scanner and macro log (Hungarian UI) — see "Kamra"
freshness.js          shared by both pages: which source is stale, measured against now
pairing.js            shared by all pages: the guarded setup links (see "Connecting a browser")
demo-data.json        invented sample data powering ?demo=1 — no real records
tests/page_checks.js  runs the pages' own scripts in Node against hostile/stale input
manifest.webmanifest  PWA — installs to an iPhone home screen
robots.txt            no effect here: crawlers only read the host root's robots.txt;
                      both pages carry <meta name="robots" content="noindex"> instead
```

## Architecture

```
seven sources → sync engine (Python, scheduled) → guards → authenticated endpoint
                                                    ↓              ↓
                                          local daily backup   static frontend
```

**Integrations (7).** A wearable platform (recovery, sleep, HRV, training load, body
battery), a strength-training API, a smart scale exporting through a cloud drive, a
calendar feed (a small Apps Script endpoint that returns every calendar of the account and
the open to-dos of its task lists, with a plain iCal feed as fallback), a local task
manager mirrored into a Notion database, and a weather API. The to-do card shows the task
manager's to-dos and the feed's to-dos as one list, each marked with its source; if the feed
does not answer, the last known list is kept and labelled with its time. Four different
authentication models: username/password with token reuse, an API key, a service-account
JWT, and a secret feed URL.

**Sync engine.** ~1,500 lines of Python, standard library plus three dependencies, run
on a schedule by `launchd`. A fetch layer (one adapter per source, each independently
failable), a builder layer that computes the derived metrics, and a set of guards that
decide whether the result is safe to publish.

**Data endpoint.** A Cloudflare Worker backed by KV. Separate read and write keys,
constant-time comparison, rate limiting on failed authentication, structured logging of
auth failures, and a health check that reveals nothing without a key. The sync writes;
the frontend reads. Roughly two dozen writes a day against a free-tier ceiling of a
thousand.

**Frontend.** One hand-written HTML file, vanilla JS, Chart.js from a CDN, no bundler
and no build step. Three tabs, a printable brief, and an installable PWA. Deliberately
no service worker: the whole point is live data, and a cache layer would serve stale
numbers. Data source resolution is demo → authenticated endpoint → fallback.

**iPhone widget and morning briefing.** A [Scriptable](https://scriptable.app) script
(`widget/egeszseg.js`) reads the same authenticated endpoint and draws a home-screen widget —
small (state, or what's next), medium or large — with one line of state and one sentence of
advice, in the morning and (after an evening sync) at night. The same script, saved a second
time under a name containing „reggel” and run by a Shortcuts automation at 07:15, posts a
notification and returns text for the phone to read aloud. The name is what makes that copy
notification-only: Scriptable's current Run Script action runs scripts inside the app and passes
no input, so the script cannot tell the automation from a tap in the app. (Until 2026-12-13 the
automation ran the main script, which then opened its menu — or, on a locked phone, failed
because the app could not be opened.) Whether it shows the morning or the evening view is
decided by the data's own timestamp, not the phone's clock, so last night's numbers are never presented as today's.
With no data for today, the big number gives way to a small, faint dash; before 07:30 the
advice says the morning sync is still to come, and from 07:30 — if the phone did reach the
endpoint and it has nothing newer either — it says the watch has not sent today's data and
asks you to sync it in Garmin Connect. If the phone could not reach the endpoint, it does not
guess the cause. The notification ends with one more line from the pantry (`GET /nutrition`, same key):
what is due within 3 days or already past, by the same rule as the pantry page, at most four
items. If the pantry cannot be read, the line says so; if nothing is due, there is no line. The
widget itself shows nothing from the pantry and does not even request it.
The endpoint address and the read key live in the phone's keychain (paired with the same
link as the browser), so the script itself holds no secret. `tests/widget_checks.js` runs it
against a fake Scriptable runtime.

**Day and night.** Every page follows the system appearance (`prefers-color-scheme`): a
warm light palette by day and the original dark one at night, so a phone set to switch
automatically at sunset switches the dashboard with it. The charts draw on a canvas, which
cannot read CSS variables, so they take their colours from the computed style when they
are drawn and are redrawn with the last data when the theme changes. Every text colour is
at least 4.5:1 against every background it sits on, in both themes — the page checks
compute this from the actual CSS. The accents proposed for the light theme (#2a9d7a,
#d97706, #3b82f6) reached only 3.2–3.7:1 on white and were darkened; the old dark
theme's secondary grey (3.96:1 on cards) and chart axis labels (1.6:1) were below the
line too and were lightened.

---

## The hard problems

The interesting work wasn't wiring up APIs. It was the places where the obvious
implementation is quietly wrong.

**Overnight metrics don't exist under today's date yet.** Sleep, HRV, body battery and
readiness are only filed under a given day *after* the watch syncs. Query "today" at
07:00 and you get an empty response — not an error, just nothing. The first version
rendered that as `0.0h` of sleep and a crashed HRV parse. Every overnight metric now
tries today, then falls back to the most recent night, and carries a type guard because
one endpoint returns an empty string rather than an object when it has no data.

**Readiness needs timestamp selection, not array position.** The platform records
several readiness readings per day as conditions change. Taking element zero of
yesterday's array — which looks perfectly reasonable — gives you a stale end-of-day
score. The dashboard showed a number less than half the current one for days before I
checked it against the live API. The fix is to query today and select the reading with
the newest timestamp, falling back a day only when today is genuinely empty.

**Progressive overload has to match on identity, not name.** To detect that you lifted
more than last time, you have to recognise the same exercise across two sessions. Names
look like the obvious key, and they're a trap: "Bent Over Row (Barbell)" and "Bent Over
Row (Dumbbell)" are different lifts at different weights, and naive normalisation
collapses them into a fictitious "improvement". Matching on the platform's stable
template ID fixes it. The same code had the comparison direction inverted, so badges
landed on the older session and the newest card was always empty — visible only if you
knew what the numbers should say.

**Partial failures are more dangerous than total ones.** A source that returns nothing
is easy to handle. A source that returns *some* fields is what quietly corrupts your
history. The guards, in order: a total fetch failure publishes nothing and leaves the
last good document in place; a partial failure backfills the missing fields from daily
snapshots, searching backwards rather than one step, because a run of degraded syncs
had already washed out the last good values; and every source carries its own freshness
timestamp, so a carried-forward value displays with the time it was actually measured
instead of masquerading as current. Both pages compare those stamps with the current
time and warn once a source is more than a day old. They first compared them with the
document's own sync time — so a pipeline that had stopped entirely, where every stamp is
equally old, looked perfectly fresh. Sleep and HRV are deliberately excluded from
carry-forward — they're night-bound, and showing last night's figure as today's would
be a lie the freshness stamp doesn't excuse.

**Every function was correct. The output was wrong.** The derived metrics — the daily
plan, the risk score, the gauges — took their inputs with an `or` fallback: if a field
was missing, substitute a plausible mid-range constant. The device that supplies those
fields does not report until it syncs, which on some mornings is after the scheduled
run. On those days the dashboard rendered a confident plan built on numbers that had
been invented, sitting next to a raw card showing the real ones. Auditing five months of
daily snapshots found three days where the two disagreed. Every one had been published.

Three separate mistakes stacked into it. The backfill that repairs missing fields ran
*after* the builders, so the builders saw the nulls it was there to remove. The nulls
were then replaced with constants rather than propagated. And the frontend repeated the
same mistake independently, coercing a missing value to zero and drawing it as a real
reading in the failure colour — so even after the backend learned to say "unknown", the
browser would have gone on inventing.

The unit tests could not have caught this. Every function was correct in isolation; they
were called with the wrong inputs. So the check now runs on the finished document, right
before it is published: the daily plan and the gauges must agree with the raw fields they
were derived from, and a critical reading may not vanish from the factor list that is
supposed to explain it. On contradiction, nothing is published and the previous document
stands. Replayed against the archive, it flags exactly the three known-bad days and
nothing else. The same check found the public demo data disagreeing with itself.

The related habit: the heartbeat that detects silent death fired after the closing log
line, which printed on every path — including the one where a guard had *declined* to
publish. A monitor that reports success when the pipeline deliberately did nothing is
worse than no monitor, because it is trusted. It now fires only when data actually left.

**A secret in a fallback path.** The calendar integration looked up a display name per
event and fell back to the feed URL when it found nothing. The name lives on the
calendar object, not on individual events, so the lookup always failed — and the feed
URL is a secret bearer token. It was published in the data file for weeks. Fixed, and
the URL rotated.

---

## Security

Three things went wrong. All are fixed; the third is the one worth reading.

**Stored XSS leading to credential theft.** Calendar event titles were interpolated into
template literals and assigned via `innerHTML` without escaping, while an API token sat
in `localStorage`. Calendar titles are attacker-influenceable: anyone who knows your
address can send an invite. I proved it with a working payload — an injected script
executed on page load and read the token — then fixed it by deep-escaping the entire
payload as the first statement of the render function rather than patching individual
call sites, because one missed site silently reinstates the whole class of bug. A
regression test executes the payload in Node and asserts it comes back inert, and the
pre-deploy check fails if the escaping is ever removed from the render entry point.

*Postscript, five days later.* That paragraph was true of the dashboard and false of the
project. A second page — a printable morning brief — escaped site by site instead, and
had missed one: the event time, rendered unescaped directly beside a correctly escaped
title. Same injection path, same page-local credential. The reasoning I had written down
turned out to be the diagnosis of a bug I hadn't found yet.

Worse was the test. A case named `test_a_brief_is_escapel` asserted that the file
contained the string `const esc` — that an escaping helper *existed*. It passed
continuously while the hole was open. A test that checks for the presence of a defence
rather than its effect is not weak coverage; it is negative coverage, because it
converts an unexamined file into a green checkmark. It has been replaced with a
behavioural check that extracts the page's own escaping code, runs a payload through it,
and asserts the markup comes back inert — and with a structural check that the
neutralisation is still wired into the render entry point. Both were verified by
mutation: the fix was removed, the tests went red, the fix was restored.

**A publicly readable data file.** The synced document sat on public static hosting at a
guessable path. Making the repository private wouldn't have fixed it — the published
site stays public either way. The data moved behind the authenticated Worker endpoint,
which had the side effect of eliminating the hourly rebuild the old push triggered.

**Rewriting git history wasn't enough.** Roughly 440 commits contained daily snapshots
of the data, including calendar titles with other people's names. An orphan branch and
a force push removed them from the browsable history — and I verified afterwards that
the old commits were **still reachable by SHA**, serving the full data file. Unreachable
is not deleted; the platform keeps orphaned objects until garbage collection. The repo
had to be deleted and recreated from a clean tree before the old content actually
returned 404. The full history is preserved in a private archive and offline.

**Standing posture.** Secrets in environment variables only, never in source. A
pre-commit hook scans staged content for credential patterns and blocks the commit. The
one external script is version-pinned with a Subresource Integrity hash, because it can
read browser storage and a compromised CDN would otherwise inherit that access. External
text is length-capped at the ingest layer, and the frontend validates the document's
shape before rendering rather than displaying a half-empty dashboard.
Separate read and write keys on the endpoint: the sync's write key never reaches a
browser. The pantry page (`kamra.html`) uses its own, third key, sent only with
`PUT /nutrition`; without it that page is read-only. Rate limiting and logging on failed authentication. The frontend's token prompt
is a convenience, not a security boundary — enforcement is server-side, and the code
says so.

**Connecting a browser.** A browser is paired once, with a setup link that carries the
endpoint and the read key *after the `#`*:

```
https://somogyif.github.io/health/#api=https://<worker-host>&key=<read key>
https://somogyif.github.io/health/brief.html#api=https://<worker-host>&key=<read key>
```

The fragment is never sent to the server, so the key stays out of the hosting provider's
request logs, and the page removes it from the address bar before doing anything else.
Both pages hand the link to one shared handler (`pairing.js`). It accepts only an
`https://` endpoint, never `data:`, `http:` or anything else. Any change asks first and
shows the host — a first endpoint, a different one, or a new key for the same one
(the host is guessable, so a link must not be able to swap the key silently). Opening
the same link again changes nothing. The older
`?api=…&key=…` form is refused, because by the time the page sees it the key has
already gone to the server; the page says to use `#` instead of `?`. Browsers that are
already paired keep working with nothing to do. Before this, the brief accepted any link
without asking, and the dashboard compared endpoints by string prefix, so a crafted link
could point a fresh browser at a `data:` URL holding its own payload.

**Kamra (pantry, barcode scanner, macro log).** `kamra.html` reads and writes one
document on the same private endpoint (`GET`/`PUT <api>/nutrition`): cached products,
the pantry, a per-day food log, and daily targets for four day types (strength, HYROX,
rest, maintenance) with a weekly schedule and per-day overrides. `?demo=1` shows invented
sample data and never writes.

- *Scanning.* Only product barcodes are decoded: EAN-13/EAN-8/UPC-A/UPC-E, no QR. The
  rear camera is asked for 1080p as an ideal, so a camera that cannot do it gives less
  instead of an error (an OverconstrainedError retries with the plain request). Where the
  browser has `BarcodeDetector`, it does the decoding. iPhone Safari has none, so there the
  page loads `@zxing/library` 0.21.3 from jsDelivr — lazily, only when a scan starts, pinned
  and with an SRI hash — and reads the frames itself: a square from the middle of the
  picture, drawn onto its own canvas at 0°, 90°, 45° or 135°, one angle per frame about
  every 60 ms, staying on the angle that worked. A barcode therefore reads at any angle.
  (The library's own `decodeFromStream` waited 500 ms after every successful read, searched
  the whole frame for QR codes too, and only saw barcodes tilted less than about 25°.)
  A code counts as a hit only after the same value is read twice in a row; codes of 8
  digits or fewer need three reads over at least half a second. On a real iPhone, ZXing
  once turned a 13-digit EAN into a wrong 8-digit one that still passed the check digit.
  A hit beeps (tapping the scan button unlocks the sound; the phone's silent switch still
  applies), vibrates where the browser can (Android; on iPhone the page clicks a hidden
  `<input type=checkbox switch>`, whose haptic only some iOS versions allow), and shows
  "✓ Beolvasva: <code>" at the bottom of the screen. A "Vaku" (torch) button appears when
  the camera reports a torch, or, if it does not say, when the browser supports the torch
  constraint. The camera stops on a hit, when the page is hidden, and after a run of decode
  errors, with a message instead of spinning silently. A typed barcode works without a
  camera.
- *Lookup.* Open Food Facts, which is user-contributed: every number is parsed
  defensively and every string is escaped on render. A missing nutriment is "—", never
  0, and a day total that includes one is shown as "legalább X" (at least X). Unknown
  barcodes and network failures fall back to a manual-entry form.
- *Estimated macros.* A product entered by hand with only a name (all four nutrition
  fields empty) gets per-100 g values from a built-in table of 54 basic foods (fresh
  vegetables and fruit, eggs, vinegar, rice, pasta, oats) when the name matches exactly one
  row: whole words in Danish, English, German or Hungarian, with or without accents. The
  values come from USDA FoodData Central (SR Legacy; each row keeps its fdcId). Carbohydrate
  is "by difference" minus fibre, as on an EU label. Leek is the exception: USDA counts its
  fructans as carbohydrate, so there it is the sugars, with energy from the EU factors. A
  word that points to a processed or mixed food (dried, juice, sauce, soup, "med" …), or a
  name that matches two rows, gives no estimate. Any filled field counts as the label, and
  then there is no estimate. An estimate is always marked: the product carries
  `estimate: "table"` (or `"claude"` when the phone Claude estimated it through the
  connector, on request). The card shows "≈ becsült" and "≈" on each value, food logged
  from it carries the mark too, and a day total that includes it says it is approximate.
- *Shopping mode (Bevásárlás).* The camera stays on; every agreed read adds one pack to
  the pantry, beeps and flashes the camera frame (an unknown product gives a second, lower
  beep), with a running list that has −1 / +1 per code. A code that stays in view is
  not counted again until it has been out of view for 1.5 s. An unknown code does not stop
  scanning: it gets a `pending` placeholder product and shows up under "Rendezendő" (to
  sort out), where "Kitöltöm" retries Open Food Facts or opens the manual form.
- *Expiry and opening.* Each pantry item can have a printed expiry date (`expires`) and an
  opening date (`opened`). "Felbontottam" splits one pack off a multi-pack item. After
  opening, a conservative built-in table (by Open Food Facts category, then name keywords)
  gives a general shelf-life guideline in days; a "use within X days of opening" figure
  from the pack (`open_days` on the product) overrides it, and an unknown product type gets
  no number at all. The effective date is the earlier of the two, and "Hamarosan lejár"
  lists everything due within 3 days or already past. The 07:15 notification repeats this
  list in one line. The table and the rule live in two places (the page and the Scriptable
  script cannot load a shared file), so `tests/page_checks.js` compares them: the table row
  by row, and the rule on a large matrix against what the page actually renders.
- *Write key.* Set once with `…/health/kamra.html#nkey=<write key>`, under the same
  rules as the read link (fragment only, removed from the address bar first, confirmation
  with the host name). It can only be attached to an already-paired endpoint, and it is
  dropped when the endpoint changes, so a link cannot redirect it to another host.
- *Saving.* The page sends the whole document with the `rev` it loaded. On `409` it
  reloads, re-applies the unsaved steps and retries once; on `429` or `503` it waits and
  retries once. If a write still fails, the step stays on the page marked "nincs mentve" with a
  manual retry button — nothing is retried in a loop and nothing is overwritten
  silently. Rapid +/− taps are batched into one write. If the document could not be
  loaded, the page writes nothing. Each step reports in a bar at the bottom of the
  screen: "… — mentés…" (saving), then "✓ … — mentve" only after the server has
  confirmed the write, or "✗ … NINCS mentve", which stays until the retry or the next
  step. A form that opens elsewhere on the page (dates, manual entry, the product card)
  is scrolled into view.
- *Checked against the real Worker.* `tests/page_checks.js` loads the Worker's own source
  (it lives in the sync repo; `HEALTH_WORKER_JS=…/worker.js` points at it) and sends every
  document a full page session would write through its `fetch()`, with an in-memory KV
  and fake keys. If the Worker source is not on the machine, those checks are reported
  as skipped (`⊘ KIHAGYVA`), never as passed.

---

## Testing and operations

**39 regression tests**, standard-library `unittest`, no new dependencies. Every test
pins a bug that actually occurred: readiness freshness, overload pairing direction,
template-ID matching, streak logic across partial weeks, the day-plan classifier, the
publish-churn guard, the carry-forward source, XSS neutralisation, and demo-data
cleanliness. The suite caught a live bug within minutes of being written — a
week-over-week comparison that reported a 100% drop every Monday morning.

**Pre-deploy check** (`preflight.sh`) — a runnable script rather than a checklist:
secret scanning across published files, the XSS invariant, a check that the demo data
shares no IDs, workouts or personal values with the real data, the test suite, syntax and JSON validity, live endpoint reachability, and known-exposure
checks. Non-zero exit blocks the deploy.

**Daily backups, and a restore that has actually been run.** The KV store is a source of
truth, not a backup, and has no export. Every successful sync writes a timestamped
snapshot to a local, backed-up folder; snapshots older than 90 days are thinned to one a
month. The snapshots also feed the carry-forward guard. A restore script exists and the
drill has been performed end to end — an old snapshot was written to the live endpoint,
read back and compared byte for byte, then the current state was restored. An untested
backup is a guess.

**Heartbeat monitoring.** The sync pings a dead-man's-switch only after a fully
successful run. A laptop-hosted schedule has three silent failure modes — lid closed,
machine off, script erroring after launch — and alert-on-absence catches all three,
where monitoring the output catches none of them.

---

## Known limitations

Honest list. These are known and deliberate, not oversights waiting to be discovered.

- **The pantry scanner has been tried on one real iPhone, briefly (2026-11-17).** Camera
  permission, the ZXing fallback and an EAN-13 lookup worked; one wrong EAN-8 read was
  seen, which led to the repeated-read rule above. That rule makes misreads rarer, not
  impossible, so when a scanned code is not found the page shows it and asks you to
  compare it with the digits under the barcode. The rule itself is checked only in a
  fake DOM so far.
- **The faster, any-angle scanner (2026-12-15) has not run on a real iPhone yet.** It is
  checked in a fake DOM, and its decoding was measured in a desktop browser with the real
  library against drawn, perfectly sharp EAN-13 images: every tested angle read within
  four frames. Real camera speed, the torch and the iPhone haptic are unmeasured; the
  last two depend on the iOS version.
- **Unsaved pantry steps live only in the open page.** Closing it loses them.
- **The to-do card is read-only and does not detect duplicates.** A to-do kept in both the
  task manager and the calendar feed's task lists shows twice; matching by title would be
  guessing. If the task manager cannot be read, the card is hidden rather than showing the
  feed's to-dos alone — that list would claim "nothing due" when there might be.

- **Notion mirroring is not implemented.** The function logs that it's skipped. It used
  to log a success tick while doing nothing, which is worse than not having it.
- **One value is hardcoded** — a fitness-age figure whose endpoint requires a browser
  session that the API client can't produce. It's marked as such in the source.
- **Single user, no auth system.** There are no accounts and no multi-tenant model.
  Adding a second user would change the threat model entirely.
- **No full WCAG audit.** Semantic landmarks, visible focus states, `aria-label`s,
  screen-reader data tables behind the canvas charts and AA text contrast in both themes
  are in place; a complete AA pass with assistive technology has not been done. The
  pastel load badges in the day plan keep their own fixed colours in both themes.
- **The installed app's status bar is untested in the light theme.** It now follows the
  theme colour (`default` style); how iOS draws it in each theme has only been checked
  in a desktop browser, not on a phone.
- **Laptop-hosted schedule.** If the machine is off at the scheduled time, that run is
  missed. The heartbeat surfaces it rather than preventing it.
- **A couple of half-finished features** remain in the codebase and stay hidden when
  their data is absent. They're noted rather than quietly shipped.

---

## Roadmap

Natural-language daily coaching via an LLM; anomaly detection over trend data;
identity-based access in front of the data endpoint (needs a custom domain); error
tracking. Nothing here is a commitment — the system is complete and running as it is.
