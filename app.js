// Both: test demo page. TEST ACCOUNTS ONLY.
// Screens follow design/both-prototype and design/both-lanes; rules follow the demo:
// four lanes, Build/Hire/Invest share 3 yeses, Grab a drink has its own 3, all permanent,
// a match is per lane and only shared lanes are shown, nothing else is shared.
// The local server does the blockchain work from each person's own test wallet.
// Lanes are for people you've met: each person shows by name, with your own private note
// about where you met. Notes stay in this browser only: never sent to the server or the blockchain.

const MAX = 5;          // Build/Hire/Invest yeses per day
const MAX_DRINKS = 3;   // drinks for the whole event
const LANES = [
  { bit: 1, label: 'Build together', sub: 'Co-found or collaborate', pool: 'main' },
  { bit: 2, label: 'Hire or get hired', sub: 'Either direction', pool: 'main' },
  { bit: 4, label: 'Invest', sub: 'Either direction', pool: 'main' },
  { bit: 8, label: 'Grab a drink', sub: 'Its own 3 in total', pool: 'drink' },
];
// Sample private notes (made up), one per test person, as if you'd written them yourself.
// Your edits replace these, and are kept only in this browser's storage.
const SAMPLE_NOTES = {
  alice: 'met at the payments meetup',
  bob: 'met at the zk workshop',
  carol: 'sat together at the privacy panel',
  dave: 'coffee queue, day 2',
  eve: 'after-party, talked clinic software',
};
const app = document.getElementById('app');
const viewerSelect = document.getElementById('viewer');
const viewingLabel = document.getElementById('viewing');
const resetBtn = document.getElementById('reset');
const demoSkip = document.getElementById('demo-skip');
let testnetPage = false;

let people = [];
let viewer = null;          // the test account you're acting as
let me = null;              // { picksLeft: {main, drink}, swapped: [ids], yeses: [{ id, lanes, mutual }] } for the viewer
                            // (the server never sends swap secrets: only who you've swapped with, and check codes)
let flash = null;           // one-off message for the next screen: { kind, text }
const browseIndex = {};     // where each viewer is in Browse

// ---------- small helpers ----------

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const personById = (id) => people.find((p) => p.id === id);
const others = () => people.filter((p) => p.id !== viewer);
const article = (role) => (/^[aeiou]/i.test(role) ? 'an' : 'a');
const lanesIn = (mask) => LANES.filter((l) => mask & l.bit);
const laneNames = (mask) => lanesIn(mask).map((l) => l.label).join(', ');
const go = (hash) => { if (location.hash === hash) render(); else location.hash = hash; };

function remember(key, value) { try { localStorage.setItem(key, value); } catch { /* fine without it */ } }
function recall(key) { try { return localStorage.getItem(key); } catch { return null; } }
function forget(key) { try { localStorage.removeItem(key); } catch { /* fine without it */ } }

// Your private note about someone. Kept per viewer (Alice's note about Bob is hers alone),
// only in this browser. Nothing here is ever sent anywhere.
const noteKey = (about) => `both.note.${viewer}.${about}`;
const noteAbout = (about) => recall(noteKey(about)) ?? SAMPLE_NOTES[about] ?? '';
let editingNote = null;     // whose note is being edited right now

async function api(path, opts = {}) {
  const sep = path.includes('?') ? '&' : '?';
  const url = path.startsWith('/api/status') || path.startsWith('/api/reset') ? path : `${path}${sep}as=${encodeURIComponent(viewer)}`;
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opts });
  const body = await res.json().catch(() => ({}));
  if (!res.ok && !body.error) { body.error = 'http'; body.message = `Server error (${res.status}).`; }
  return body;
}

// ---------- pictures (from the prototypes) ----------

const logo = (stroke = 'var(--accent)', w = 30, h = 20, sw = 2) =>
  `<svg width="${w}" height="${h}" viewBox="0 0 30 20" fill="none" stroke="${stroke}" stroke-width="${sw}" aria-hidden="true"><circle cx="10" cy="10" r="8"/><circle cx="20" cy="10" r="8"/></svg>`;
const lock = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#9AA0AA" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/></svg>`;
const check = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M7.5 12.5l3 3 6-6.5"/></svg>`;
const info = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#9AA0AA" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/></svg>`;
const overlap = (w = 116, h = 72) => `
  <svg width="${w}" height="${h}" viewBox="0 0 160 100" role="img" aria-label="Two circles overlapping" style="align-self:center">
    <circle cx="60" cy="50" r="40" fill="none" stroke="#3A3F48" stroke-width="2"/>
    <circle cx="100" cy="50" r="40" fill="none" stroke="#3A3F48" stroke-width="2"/>
    <path d="M80 15.36 A40 40 0 0 1 80 84.64 A40 40 0 0 1 80 15.36 Z" fill="var(--accent)"/>
  </svg>`;

// A colored circle with the person's initial(s), like the conference prototype's "JL".
function avatar(p, size = 52) {
  const initials = p.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return `<span class="initials" aria-hidden="true" style="--c:${p.color};width:${size}px;height:${size}px;font-size:${Math.round(size * 0.4)}px">${esc(initials)}</span>`;
}

// ---------- pieces ----------

const brand = () => `<div class="brand">${logo()}<span>Both</span></div>`;

function yesesPill() {
  const left = me ? me.picksLeft.main : MAX;
  const drinks = me ? me.picksLeft.drink : MAX_DRINKS;
  const dots = Array.from({ length: MAX }, (_, i) => `<span class="dot${i < left ? '' : ' used'}"></span>`).join('');
  return `<div class="pill" title="Build, Hire and Invest: 5 yeses per day. Grab a drink: 3 for the whole event.">
    <span class="dots" aria-hidden="true">${dots}</span><span>${left} of ${MAX} today · ${drinks} of ${MAX_DRINKS} drinks</span>
    <span class="sr">${left} of today's ${MAX} Build/Hire/Invest yeses left, and ${drinks} of the event's ${MAX_DRINKS} drinks</span></div>`;
}

// ---------- the event: day, next reveal (times follow the network's clock) ----------
// Every time on the page is Eastern time (the event's days change at midnight Eastern), whatever the browser is set to.
const TZ = 'America/New_York';
const timeText = (t) => new Date(t * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZone: TZ });
const dayText = (t) => new Date(t * 1000).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', timeZone: TZ });
function inText(t, now) {
  const m = Math.max(0, Math.ceil((t - now) / 60));
  return m >= 60 ? `in ${Math.floor(m / 60)} h ${m % 60} min` : `in ${m} min`;
}
// A reveal time has passed, but the network hasn't proven the blocks past it yet: the round waits, so that every yes
// that landed before it counts. Usually 20-40 minutes on the testnet; past 40, say it's taking longer than usual.
function delayText(ref) {
  const m = ref.delayedMinutes || 0;
  const upTo = ref.provenTime ? ` (proven so far: up to ${timeText(ref.provenTime)} ET)` : '';
  return m > 40
    ? `Reveal delayed: the network is proving blocks more slowly than usual${upTo}. The round runs as soon as they pass the reveal time, so no yes is missed. Waiting ${m} min so far.`
    : `Reveal delayed: the round runs once the network has proven the blocks past the reveal time${upTo}, usually 20–40 minutes. Waiting ${m} min so far.`;
}
// "Day 2 of 3 · Next reveal: 12:00 AM (in 4 h 10 min)", plus the honest note.
function eventBar() {
  const e = me && me.event;
  if (!e) return '';
  let line;
  if (e.phase === 'before') line = `The event starts ${dayText(e.start)} ${timeText(e.start)}`;
  else if (e.phase === 'over') line = `The event is over. Yeses closed ${timeText(e.cutoff)}.`;
  else line = `Day ${e.day} of ${e.days}${e.day === e.days ? ` · Yeses close ${timeText(e.cutoff)}` : ''}`;
  const reveal = e.nextReveal ? ` · Next reveal: ${timeText(e.nextReveal)} ET (${inText(e.nextReveal, e.now)})${testnetPage ? ', about 20–40 min later on the testnet' : ''}` : '';
  const ref = me.referee || {};
  document.getElementById('round-now').hidden = !ref.roundNow;   // testing only, off unless switched on (red team 3, #12)
  const working = ref.working
    ? `<span class="working"><span class="spinner"></span>The referee is working on a round (about 2 seconds per pair with a yes). Answers show when it's done.</span>`
    : ref.due ? `<span class="working">A reveal time has passed: the referee is about to start the round.</span>`
    : ref.waitingForProof ? `<span class="working">${delayText(ref)}</span>` : '';
  return `<div class="eventbar"><b>${esc(line)}</b><span>${esc(reveal.replace(/^ · /, ''))}</span>${working}
    <small>Network time ${esc(dayText(e.now))} ${esc(timeText(e.now))}. At each reveal time, 3 referee nodes answer every pair with a yes${ref.lastRound ? ` (rounds so far: ${ref.lastRound})` : ''}.</small></div>`;
}

// `mutual` holds REVEALED matches only (the server never sends unrevealed ones), so every other
// lane looks the same, whether or not it's secretly mutual already.
function laneChips(mine, mutual) {
  return `<div class="tags">${lanesIn(mine).map((l) => (mutual & l.bit)
    ? `<span class="lane-chip mutual">${esc(l.label)} · Mutual</span>`
    : `<span class="lane-chip waiting">${esc(l.label)} · Waiting</span>`).join('')}</div>`;
}

// "🔒 Your note: met at the zk workshop  Edit note", or an inline editor while editing.
function noteLine(p) {
  if (!p || p.id === viewer) return '';
  if (editingNote === p.id) {
    return `<form class="note-edit" data-note-form="${p.id}">
      <label class="sr" for="note-${p.id}">Your private note about ${esc(p.name)}</label>
      <input id="note-${p.id}" name="note" maxlength="80" value="${esc(noteAbout(p.id))}" autocomplete="off">
      <button type="submit" class="mini">Save</button><button type="button" class="mini ghost" data-note-cancel>Cancel</button>
      <small>Stays in this browser only. Clearing site data or a private window resets it to the sample.</small>
    </form>`;
  }
  const note = noteAbout(p.id);
  return `<div class="note-line">${lock}<span class="grow">Your note: ${note ? esc(note) : '<em>none yet</em>'}</span>
    <button type="button" class="mini ghost" data-note-edit="${p.id}" aria-label="Edit your note about ${esc(p.name)}">Edit note</button></div>`;
}

// Name + role, with your note underneath (not on your own card).
function personHeader(p, size = 44, withNote = true) {
  return `<div class="who">${avatar(p, size)}<div class="grow"><b>${esc(p.name)}</b><small>${esc(p.role)}</small></div></div>${withNote ? noteLine(p) : ''}`;
}

function profileCard(p, { big = false, lockText = null, withNote = true } = {}) {
  return `
    <article class="card${big ? ' big' : ''}">
      ${personHeader(p, big ? 52 : 44, withNote)}
      <div class="field"><small>Experience</small><span>${esc(p.experience)}</span></div>
      <div class="field"><small>Looking for</small><span>${esc(p.lookingFor)}</span></div>
      ${big ? `<div class="field"><small>Exploring</small><span>${esc(p.exploring)}</span></div>` : ''}
      <div class="tags">${p.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>
      ${lockText ? `<div class="lockline">${lock}<span>${esc(lockText)}</span></div>` : ''}
    </article>`;
}

function nav(current) {
  const item = (hash, label, icon) =>
    `<a href="${hash}"${current === hash ? ' aria-current="page"' : ''}>${icon}${label}</a>`;
  return `<nav class="nav" aria-label="Main">
    ${item('#/swap', 'Swap', `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8V5a2 2 0 012-2h3M16 3h3a2 2 0 012 2v3M21 16v3a2 2 0 01-2 2h-3M8 21H5a2 2 0 01-2-2v-3"/><rect x="8" y="8" width="8" height="8" rx="1"/></svg>`)}
    ${item('#/discover', 'Browse', `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8M8 12h5"/></svg>`)}
    ${item('#/yeses', 'Yeses', logo('currentColor', 22, 22))}
    ${item('#/profile', 'Profile', `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0116 0"/></svg>`)}
  </nav>`;
}

function flashHtml() {
  if (!flash) return '';
  const html = `<div class="toast ${flash.kind}" role="status">${esc(flash.text)}</div>`;
  flash = null;
  return html;
}

function waiting(text) {
  app.innerHTML = `<div class="top">${brand()}</div><div class="wait"><span class="spinner"></span><p>${esc(text)}</p></div>`;
}

// ---------- screens ----------

function welcomeScreen() {
  let chosen = viewer || people[0].id;
  const playing = !!viewer;   // click-through demo: you play one person; "Start over" to choose again
  const draw = () => {
    app.innerHTML = `
      <div class="top">${brand()}<span class="step">Step 1 of 2</span></div>
      <div class="stack">
        <h1 class="xl">${playing ? `You're playing as ${esc(personById(viewer).name)}.` : 'Choose who you are.'}</h1>
        <p class="lede">${playing ? 'To play someone else, press "Start over" at the top.' : "In the real app you'd prove you're one real person over 18 with your passport. This demo skips that: pick one of five made-up test people. The other four are made up too: like in the real app, you only learn about their yeses at a reveal."}</p>
      </div>
      <section class="card">
        <h2 class="label">What this demo keeps</h2>
        <div class="row">${check}<div><b>Swap badges first</b><small>You can only pick people you've swapped badges with.</small></div></div>
        <div class="row">${check}<div><b>Four lanes</b><small>Build together, Hire or get hired, Invest, Grab a drink.</small></div></div>
        <div class="row">${check}<div><b>5 yeses a day, plus 3 drinks</b><small>Build, Hire and Invest share 5 a day (no rollover). Drinks: 3 for the whole event. All permanent.</small></div></div>
        <div class="row">${check}<div><b>Revealed at midnight</b><small>Matches show after the next reveal (9 PM on the last night).</small></div></div>
        <div class="row">${check}<div><b>Only a two-way yes in the same lane is revealed</b><small>You both see just the lanes you both picked.</small></div></div>
      </section>
      ${playing ? '' : `<div class="choices" role="group" aria-label="Test people">
        ${people.map((p) => `
          <button type="button" class="choice" data-id="${p.id}" aria-pressed="${p.id === chosen}">
            ${avatar(p, 36)}<span><b>${esc(p.name)}</b><small>${esc(p.role)}</small></span>
          </button>`).join('')}
      </div>`}
      <div class="grow"></div>
      <div class="btns">
        <button type="button" class="btn" id="continue">${playing ? 'Continue' : `Play as ${esc(personById(chosen).name)}`}</button>
        <p class="fine">Test accounts only. Never use real wallets or keys.</p>
      </div>
      <section class="card how" aria-labelledby="how-title">
        <h2 class="label" id="how-title">How the real version works</h2>
        <p>Here's what's under the hood of the real Both. When you meet someone, your two phones swap badges and create a shared secret only the two of you hold, so you can only ever say yes to people you've actually met.</p>
        <p>When you say yes, your choice never leaves your phone in readable form. The blockchain (Aztec, a privacy network built on Ethereum) gets only a sealed fingerprint, and the choice itself is split into three meaningless-looking pieces, one for each of three separate referees. At reveal time, the referees work out who matched using only those pieces, a technique called multi-party computation. No single referee ever sees a yes.</p>
        <p>The answer comes out locked so only your phone can open it, with a mathematical proof your phone checks. So nobody — not a referee, not the app's maker, not anyone watching the blockchain — learns you said yes unless the other person said yes too.</p>
        <p>The tools doing this are new enough that the versions Both runs on are still early releases: zero-knowledge proofs, and a way to compute on split-up secrets across several computers at once.</p>
        <p>One honest caveat: in today's test version, all three referees run on one laptop. The next step is putting them in the hands of three independent operators, so nobody has to be trusted on their own.</p>
      </section>`;
    app.querySelectorAll('.choice').forEach((b) => b.addEventListener('click', () => { chosen = b.dataset.id; draw(); }));
    app.querySelector('#continue').addEventListener('click', async () => {
      if (!playing) {
        const res = await api('/api/play', { method: 'POST', body: JSON.stringify({ who: chosen }) });
        if (res.error) { flash = { kind: 'bad', text: res.message }; return boot(); }
      }
      setViewer(chosen); go('#/profile');
    });
  };
  draw();
}

function profileScreen() {
  const p = personById(viewer);
  app.innerHTML = `
    <div class="top">${brand()}<span class="step">Step 2 of 2</span></div>
    <div class="stack">
      <h1 class="l">Your profile card</h1>
      <p class="sub">People you've met see your name and this card. Contact details are never shared in this demo.</p>
    </div>
    <section class="card">
      <h2 class="label">How people you've met see you</h2>
      ${profileCard(p).replace(/^\s*<article class="card">|<\/article>\s*$/g, '')}
    </section>
    <div class="grow"></div>
    <a class="btn" href="#/discover">Start browsing</a>
    ${nav('#/profile')}`;
}

// Lanes the viewer can still add for a person: not already picked, and with yeses left in that pool.
function openLanes(mine) {
  return LANES.filter((l) => !(mine & l.bit) && me.picksLeft[l.pool] > 0);
}

// People you've met = people you've swapped badges with.
const metList = () => others().filter((p) => me.swapped.includes(p.id));

async function discoverScreen() {
  if (!(await loadMe())) return;
  const list = metList();
  if (!list.length) {
    app.innerHTML = `
      <div class="top">${brand()}${yesesPill()}</div>
      ${flashHtml()}
      <div class="stack">
        <h1 class="m">People you've met</h1>
        <p class="sub">Nobody yet. You can only pick people you've swapped badges with.</p>
      </div>
      <div class="empty">Swap badges with someone first. It's like trading business cards: you both know you met.</div>
      <a class="btn" href="#/swap">Swap badges</a>
      <div class="grow"></div>
      ${nav('#/discover')}`;
    return;
  }
  const i = (browseIndex[viewer] ?? 0) % list.length;
  const p = list[i], next = list[(i + 1) % list.length];
  const y = me.yeses.find((x) => x.id === p.id);
  const mine = y ? y.lanes : 0, mutual = y ? y.mutual : 0;
  const canAdd = openLanes(mine).length > 0 && me.event.phase === 'during' && !(y && y.todayDone);
  const action = me.event.phase !== 'during'
    ? `<button type="button" class="btn" disabled>${me.event.phase === 'over' ? 'Yeses are closed' : 'Not started yet'}</button>`
    : y && y.todayDone && openLanes(mine).length
    ? `<button type="button" class="btn" disabled>Said yes today · add lanes tomorrow</button>`
    : canAdd
    ? `<a class="btn" href="#/confirm/${p.id}">${logo('#0E0F12', 20, 14, 2.4)}${mine ? 'Add a lane' : 'Say yes'}</a>`
    : `<button type="button" class="btn" disabled>${mine ? 'All your lanes picked' : 'No yeses left'}</button>`;
  app.innerHTML = `
    <div class="top">${brand()}${yesesPill()}</div>
    ${eventBar()}
    ${flashHtml()}
    <div class="stack">
      <h1 class="m">People you've met</h1>
      <p class="sub">People you've swapped badges with (made-up test profiles), ${i + 1} of ${list.length}.</p>
    </div>
    ${profileCard(p, { big: true, lockText: "People you've met: names are shown. Your note stays on this device." })}
    ${mine ? `<div class="stack"><small class="sub">Your lanes for them</small>${laneChips(mine, mutual)}</div>` : ''}
    ${list.length > 1 ? `<div class="nextup"><small>Next</small><span>${esc(next.name)} · ${esc(next.role)}</span></div>` : ''}
    <div class="grow"></div>
    <div class="btns">
      <div class="btns side">
        <button type="button" class="btn ghost" id="pass">${mine ? 'Next' : 'Pass'}</button>
        ${action}
      </div>
      <p class="fine">They'll never know you looked, or that you passed.</p>
    </div>
    ${nav('#/discover')}`;
  app.querySelector('#pass').addEventListener('click', () => { browseIndex[viewer] = i + 1; render(); });
}

// "What would you do together?" (design/both-lanes ConfLanes), as a sheet over Browse.
async function confirmScreen(id) {
  const p = personById(id);
  if (!p || id === viewer) return go('#/discover');
  if (!(await loadMe())) return;
  if (!me.swapped.includes(id)) {
    flash = { kind: 'bad', text: `Swap badges with ${p.name} first: you can only pick people you've met.` };
    return go('#/swap');
  }
  const y = me.yeses.find((x) => x.id === id);
  const mine = y ? y.lanes : 0;
  if (y && y.todayDone) {
    flash = { kind: 'bad', text: `You already said yes to ${p.name} today. One yes per person per day: you can add lanes tomorrow.` };
    return go('#/discover');
  }
  let picked = 0;
  const e = me.event;
  const open = e.phase === 'during';
  const late = open && e.minutesLeft < 15;
  // In the last 15 minutes of a day: a yes must land before the day ends, or it's dropped.
  const lateWarning = () => {
    if (!open) return `<div class="toast bad" role="status">${e.phase === 'over' ? 'Yeses are closed: the event is over.' : `The event hasn't started yet: it starts ${dayText(e.start)} ${timeText(e.start)}.`}</div>`;
    if (!late) return '';
    return `<div class="toast bad" role="status">⚠ It's ${timeText(e.now)}. A yes takes about 20 seconds to land, and it must land before ${timeText(e.dayEnd)}.
      If it doesn't, it's dropped, and you'd have to send it again ${e.day < e.days ? "tomorrow, using tomorrow's yeses" : '… but yeses close for good tonight'}.</div>`;
  };

  const draw = (msg = '') => {
    const needMain = lanesIn(picked).filter((l) => l.pool === 'main').length;
    const needDrink = lanesIn(picked).filter((l) => l.pool === 'drink').length;
    const lanesHtml = LANES.map((l) => {
      const done = !!(mine & l.bit);
      const on = done || !!(picked & l.bit);
      const poolLeft = me.picksLeft[l.pool] - (l.pool === 'main' ? needMain : needDrink);
      const blocked = !done && !on && poolLeft <= 0;
      const sub = done ? 'Already yes: can\'t be picked again'
        : l.pool === 'drink' ? `${me.picksLeft.drink} of ${MAX_DRINKS} drinks left for the event`
        : blocked ? 'No Build/Hire/Invest yeses left today' : l.sub;
      return `<button type="button" class="lane" data-bit="${l.bit}" aria-pressed="${on}" ${done || blocked ? 'disabled' : ''}>
        <span class="tick" aria-hidden="true"></span>
        <span class="grow"><b>${esc(l.label)}</b><small class="${l.pool === 'drink' && !done ? 'amber' : ''}">${esc(sub)}</small></span>
      </button>`;
    }).join('');
    const mainAfter = me.picksLeft.main - needMain, drinkAfter = me.picksLeft.drink - needDrink;
    app.innerHTML = `
      <div class="behind" aria-hidden="true">
        <h1 class="m">People you've met</h1>
        ${profileCard(p, { big: true, withNote: false })}
      </div>
      <div class="dim" aria-hidden="true"></div>
      <section class="sheet" role="dialog" aria-label="Choose lanes">
        <span class="grab" aria-hidden="true"></span>
        ${personHeader(p, 40)}
        <div class="stack">
          <h1 class="s">What would you do together?</h1>
          <p class="sub">Pick any. You'll both only ever see the lanes you both picked.</p>
        </div>
        <div class="lanes" role="group" aria-label="Lanes">${lanesHtml}</div>
        <div class="meter">
          <div class="line"><span>Today: ${mainAfter} of ${MAX} left after</span><span>Drinks: ${drinkAfter} of ${MAX_DRINKS} left after</span></div>
        </div>
        <div class="points">
          <div class="row gap"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--amber)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l9.5 17h-19z"/><path d="M12 10v4"/><path d="M12 17h.01"/></svg><span>Test accounts only. Nobody can check for your yes without saying yes too. Your yes counts for the whole event, so it still matches if they say yes on a later day. Permanent: no take-backs.</span></div>
        </div>
        ${lateWarning()}
        <div id="msg">${msg}${flashHtml()}</div>
        <div class="btns" id="actions">
          <button type="button" class="btn" id="save" ${picked && open ? '' : 'disabled'}>${late ? 'Send anyway' : 'Save, privately'}</button>
          <a class="btn text" href="#/discover">Not yet</a>
        </div>
      </section>`;
    app.querySelectorAll('.lane:not([disabled])').forEach((b) => b.addEventListener('click', () => {
      picked ^= Number(b.dataset.bit); draw();
    }));
    app.querySelector('#save').addEventListener('click', save);
  };

  const save = async () => {
    const lanes = picked;
    app.querySelector('#actions').innerHTML = `
      <button type="button" class="btn" disabled><span class="spinner"></span>Saving privately…</button>
      <div class="sending">In the real version: one private transaction, then your pieces go to 3 referee nodes. Here it's made up and stays in this browser.</div>`;
    app.querySelectorAll('.lane').forEach((b) => { b.disabled = true; });
    const who = viewer;
    const res = await api('/api/yes', { method: 'POST', body: JSON.stringify({ to: id, lanes }) });
    if (who !== viewer) return; // switched account meanwhile
    if (res.ok) {
      me = { event: res.event, picksLeft: res.picksLeft, swapped: res.swapped, yeses: res.yeses, notices: res.notices, referee: res.referee };
      const r = res.event.nextReveal;
      flash = res.unconfirmed
        ? { kind: 'good', text: `Your yes to ${p.name} was sent but isn't confirmed yet: the network node said it dropped it, but another node can still include it until ${timeText(res.unconfirmed)} ET. Its tickets stay set aside until that's settled, after proving passes that time${testnetPage ? ' (about 20–40 min later on the testnet)' : ''}; then this page says whether it landed.` }
        : res.handInRetry
        ? { kind: 'good', text: `Your yes to ${p.name} went through: ${laneNames(lanes)}. Handing your pieces to the referee didn't work yet (${res.handInRetry}); it will retry by itself in a few minutes.` }
        : { kind: 'good', text: `Saved for ${p.name}: ${laneNames(lanes)}. ${r ? `The referee answers at the next reveal, ${timeText(r)}.` : ''} If ${p.name} picks you in the same lane, today or later, you'll both see it after a reveal.` };
      return go('#/yeses');
    }
    if (res.error === 'stale') { boot(); return; }
    me = null;
    if (!(await loadMe())) return;
    picked = 0;
    draw(`<div class="toast bad" role="status">${esc(res.message || 'Something went wrong.')}</div>`);
  };

  lastDraw = () => draw();
  draw();
}

async function yesesScreen() {
  if (!(await loadMe())) return;
  const anyMutual = me.yeses.some((y) => y.mutual);
  const items = me.yeses.map((y) => {
    const p = personById(y.id);
    const answer = y.answeredRound ? `Latest referee answer: round ${y.answeredRound} (${y.answerLabel})`
      + (y.answerVerified ? ', checked on this device' : '') + (y.answerNote ? `: ${y.answerNote}` : '') : 'No referee answer yet';
    const warn = [y.warning, y.notLanded, y.unconfirmed && `Sent, not confirmed yet: it can still land until ${timeText(y.unconfirmed)} ET. Its tickets are set aside until then.`]
      .filter(Boolean).map((w) => `<small class="warn">${esc(w)}</small>`).join('');
    const inner = `${avatar(p, 36)}<span class="grow"><b>${esc(p.name)}</b><small>${esc(noteAbout(p.id) ? `Your note: ${noteAbout(p.id)}` : p.role)}</small>${laneChips(y.lanes, y.mutual)}<small>${esc(answer)}</small>${warn}</span>`;
    return y.mutual ? `<a class="item" href="#/match">${inner}</a>` : `<div class="item">${inner}</div>`;
  }).join('') + (me.notices || []).map((n) => {
    const p = personById(n.id);
    return `<div class="item">${avatar(p, 36)}<span class="grow"><b>${esc(p.name)}</b><small class="warn">${esc(n.text)}</small></span></div>`;
  }).join('');
  app.innerHTML = `
    <div class="top">${brand()}${yesesPill()}</div>
    ${eventBar()}
    ${flashHtml()}
    ${anyMutual ? `
      <a class="banner" href="#/match">
        <svg width="30" height="20" viewBox="0 0 30 20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="var(--accent)" opacity="0.55"/><circle cx="20" cy="10" r="8" fill="var(--accent)" opacity="0.55"/></svg>
        <span class="grow"><b>It's mutual.</b><small>Revealed: someone picked you in the same lane you picked them.</small></span><em>See</em>
      </a>` : ''}
    <div class="stack">
      <h1 class="m">Your yeses</h1>
      <p class="sub">Click-through version: everything here is made up and stays in this browser.</p>
    </div>
    <div class="list">${items || `<div class="empty">No yeses yet. Browse and say yes to someone in a lane.</div>`}</div>
    <div class="note">${info}<span>Waiting means waiting. Matches only show after a reveal (midnight; 9 PM on the last night), and until then every yes looks the same. "Waiting" after a reveal looks the same whether they picked other lanes or haven't said yes at all.</span></div>
    <div class="grow"></div>
    ${nav('#/yeses')}`;
}

// The reveal (design/both-lanes ConfReveal): every mutual, with the lane(s) you both picked.
async function matchScreen() {
  if (!(await loadMe())) return;
  const mutuals = me.yeses.filter((y) => y.mutual);
  if (!mutuals.length) {
    flash = { kind: 'bad', text: `No mutual lanes (yet) for ${personById(viewer).name}.` };
    return go('#/yeses');
  }
  const count = mutuals.reduce((n, y) => n + lanesIn(y.mutual).length, 0);
  const hiddenOthers = mutuals.some((y) => y.lanes & ~y.mutual) || me.yeses.some((y) => !y.mutual);
  app.innerHTML = `
    ${overlap(104, 64)}
    <div class="stack center">
      <h1 class="l">${count === 1 ? "It's mutual." : `${count} mutuals`}</h1>
      <p class="lede">These people picked the same lane you did. Right now, that's all either of you knows.</p>
    </div>
    <div class="list">
      ${mutuals.map((y) => {
        const p = personById(y.id);
        return `
          <div class="item">${avatar(p, 36)}<span class="grow"><b>${esc(p.name)}</b><small class="accent">${esc(laneNames(y.mutual))}</small><small>${esc(noteAbout(p.id) ? `Your note: ${noteAbout(p.id)}` : p.role)}</small></span>
            <a class="mini" href="#/share/${p.id}">Share details</a></div>`;
      }).join('')}
    </div>
    ${hiddenOthers ? `<div class="note">${info}<span>Your other picks weren't mutual, so the app never shows them to anyone.</span></div>` : ''}
    <div class="grow"></div>
    <a class="btn text" href="#/yeses">Back to your yeses</a>`;
}

// ---------- Sharing contact details with a match (design/both-prototype Match screen) ----------
// Offered only after a reveal shows a match, only with that person. Nothing is ticked by default.
// Mutual: you see their details only once you've both shared. The server never sends the swap
// secret or the encrypted message; it sends your own values (to choose from) and, once both have
// shared, theirs.
async function shareScreen(id, again = false) {
  const p = personById(id);
  if (!p || id === viewer) return go('#/match');
  waiting(`Checking what you and ${p.name} have shared…`);
  const who = viewer;
  const info = await api(`/api/contact?with=${encodeURIComponent(id)}`);
  if (who !== viewer) return;
  if (info.error) { flash = { kind: 'bad', text: info.message || 'Not available.' }; return go('#/match'); }
  const y = me && me.yeses.find((x) => x.id === id);
  const label = (k) => (info.fields.find((f) => f.key === k) || {}).label || k;
  let picked = new Set();

  const header = `
    ${overlap(104, 64)}
    <div class="stack center">
      <h1 class="l">It's mutual.</h1>
      <p class="lede">${esc(p.name)} said yes to you too${y && y.mutual ? ` (${esc(laneNames(y.mutual))})` : ''}. Right now, that's all either of you knows.</p>
    </div>`;

  if (info.status === 'both' && !again) {
    app.innerHTML = `${header}
      <section class="mutual-card">
        <b>${esc(p.name)}'s details</b>
        ${info.fields.filter((f) => info.theirs[f.key]).map((f) => `<span><small class="muted-label">${esc(f.label)}</small> ${esc(info.theirs[f.key])}</span>`).join('')}
        <span class="fine-left">Only you can read these. You shared: ${esc((info.iShared || []).map(label).join(', '))}.</span>
      </section>
      <div class="grow"></div>
      <button type="button" class="btn text" id="again">${esc(p.name)} didn't get your details? Share again</button>
      <a class="btn text" href="#/match">Back to your matches</a>`;
    app.querySelector('#again').addEventListener('click', () => shareScreen(id, true));
    return;
  }
  if (info.status === 'unreadable') {   // red team 5, #8: their message can't be read; they can share again
    app.innerHTML = `${header}
      <section class="mutual-card">
        <b>${esc(p.name)}'s details didn't arrive properly</b>
        <span>Their message can't be read. Ask ${esc(p.name)} to open this screen and press "Share again"; you'll see their details here once they do.</span>
        <span class="fine-left">You shared: ${esc((info.iShared || []).map(label).join(', '))}.</span>
      </section>
      <div class="grow"></div>
      <a class="btn text" href="#/match">Back to your matches</a>`;
    return;
  }
  if (info.status === 'waiting') {
    app.innerHTML = `${header}
      <section class="mutual-card">
        <b>Shared: ${(info.iShared || []).length} detail${(info.iShared || []).length === 1 ? '' : 's'}</b>
        <span>${esc((info.iShared || []).map(label).join(', '))}</span>
        <span>As soon as ${esc(p.name)} shares back, you'll both see each other's details.</span>
      </section>
      <div class="grow"></div>
      <a class="btn text" href="#/match">Back to your matches</a>`;
    return;
  }
  const draw = (msg = '') => {
    app.innerHTML = `${header}
      <section class="card">
        <h2 class="label">Choose what to share</h2>
        ${info.fields.filter((f) => info.mine[f.key]).map((f) => {
          const on = picked.has(f.key);
          return `<button type="button" class="lane share-field" data-key="${f.key}" aria-pressed="${on}">
            <span class="tick" aria-hidden="true"></span>
            <span class="grow"><b>${esc(f.label)}</b><small class="${f.key === 'linkedin' ? 'amber' : ''}">${esc(info.mine[f.key])}${f.key === 'linkedin' ? ' · shows your current employer' : ''}</small></span>
          </button>`;
        }).join('')}
        <span class="fine-left">Nothing is shared unless you tick it. ${esc(p.name)} sees your details only after they share theirs too. Encrypted with a key from your badge swap, so only ${esc(p.name)} can ever read it.</span>
      </section>
      <div id="msg">${msg}</div>
      <div class="grow"></div>
      <div class="btns">
        <button type="button" class="btn" id="share" ${picked.size ? '' : 'disabled'}>Share and say hello</button>
        <a class="btn text" href="#/match">Not now, keep it mutual only</a>
      </div>`;
    app.querySelectorAll('.share-field').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.key; if (picked.has(k)) picked.delete(k); else picked.add(k); draw();
    }));
    app.querySelector('#share').addEventListener('click', async () => {
      app.querySelector('#share').disabled = true;
      const res = await api('/api/contact', { method: 'POST', body: JSON.stringify({ with: id, fields: [...picked] }) });
      if (who !== viewer) return;
      if (res.error) return draw(`<div class="toast bad" role="status">${esc(res.message || 'That didn\'t work.')}</div>`);
      shareScreen(id);
    });
  };
  draw();
}

// ---------- data ----------

async function loadMe() {
  if (me) return true;
  const who = viewer;
  waiting('Loading…');
  const res = await api('/api/me');
  if (who !== viewer) return false;
  if (res.error === 'not-ready') { boot(); return false; }   // e.g. the network was restarted
  if (res.error) { problem(res.message); return false; }
  me = res;
  watchReferee();
  return true;
}

// While the referee runs a round, check back every 8 seconds and redraw lists (not the lane sheet).
let refereeTimer = null;
function watchReferee() {
  if (refereeTimer || !(me && me.referee && (me.referee.working || me.referee.due || me.referee.waitingForProof))) return;
  const wait = me.referee.working || me.referee.due ? 8000 : 30000;   // a delayed reveal: check every 30 s
  const who = viewer;
  refereeTimer = setTimeout(async () => {
    refereeTimer = null;
    if (who !== viewer) return;
    const screen = (location.hash || '').split('/')[1];
    if (['discover', 'yeses', 'match'].includes(screen) && editingNote === null) { me = null; render(); }
    else { const s = await api('/api/status').catch(() => null); if (s && s.referee && me) { me.referee = s.referee; watchReferee(); } }
  }, wait);
}

function problem(text) {
  app.innerHTML = `<div class="top">${brand()}</div>
    <div class="wait"><p>${esc(text)}</p><button type="button" class="btn ghost" id="retry">Try again</button></div>`;
  app.querySelector('#retry').addEventListener('click', () => boot());
}

function setViewer(id) {
  viewer = id; me = null; remember('both.viewer', id);
  viewerSelect.value = id; viewingLabel.hidden = true;   // click-through demo: no switching people
}

// ---------- private notes: edit in place (this browser only) ----------

app.addEventListener('click', (e) => {
  const edit = e.target.closest('[data-note-edit]');
  if (edit) { editingNote = edit.dataset.noteEdit; redraw(); setTimeout(() => app.querySelector('.note-edit input')?.focus(), 0); return; }
  if (e.target.closest('[data-note-cancel]')) { editingNote = null; redraw(); }
});
app.addEventListener('submit', (e) => {
  const form = e.target.closest('[data-note-form]');
  if (!form) return;
  e.preventDefault();
  const about = form.dataset.noteForm;
  const text = form.elements.note.value.trim();
  if (text) remember(noteKey(about), text); else forget(noteKey(about));
  editingNote = null;
  redraw();
});
// Re-draw the current screen without asking the server again (notes never involve it).
function redraw() {
  if (lastDraw) lastDraw(); else render();
}
let lastDraw = null;
// Leaving a screen (or switching account) closes any open note editor.
let lastRoute = null;
function editingNoteGuard() {
  const route = `${viewer}|${location.hash}`;
  if (route !== lastRoute) editingNote = null;
  lastRoute = route;
}

// ---------- Swap badges (design/both-swap ConfScan, in this app's mint) ----------
// This computer has no camera, so the page simulates the swap between the person you're
// viewing as and someone you choose, like the menu. The server keeps the swap secret; the page
// only ever gets the two check codes.
let lastSwap = null;   // { with, status, myCode, theirCode } from the most recent swap on this screen

const corners = `<svg class="scan-corners" viewBox="0 0 230 230" fill="none" stroke="var(--accent)" stroke-width="4" stroke-linecap="round" aria-hidden="true"><path d="M4 44V12a8 8 0 018-8h32"/><path d="M186 4h32a8 8 0 018 8v32"/><path d="M226 186v32a8 8 0 01-8 8h-32"/><path d="M44 226H12a8 8 0 01-8-8v-32"/></svg>`;

async function swapScreen() {
  if (!(await loadMe())) return;
  const result = lastSwap && lastSwap.viewer === viewer ? lastSwap : null;
  const metCount = me.swapped.length;
  const pick = others().map((p) => {
    const done = me.swapped.includes(p.id);
    return `<button type="button" class="choice" data-swap="${p.id}">
      ${avatar(p, 36)}<span class="grow"><b>${esc(p.name)}</b><small>${esc(p.role)}</small></span>
      <span class="status-chip ${done ? 'mutual' : 'waiting'}">${done ? 'Swapped' : 'Swap'}</span></button>`;
  }).join('');

  let resultHtml = '';
  if (result) {
    const p = personById(result.with);
    const codes = result.myCode
      ? `<div class="codes">
          <div><small>Your phone</small><b>${esc(result.myCode)}</b></div>
          <div><small>${esc(p.name)}'s phone</small><b>${esc(result.theirCode || '—')}</b></div>
        </div>
        <p class="fine">${result.myCode === result.theirCode ? '✔ The codes match, so you both hold the same secret.' : 'The codes differ: you don\'t hold the same secret.'}</p>`
      : '';
    if (result.status === 'new' || result.status === 'again') {
      resultHtml = `
        <a class="banner" href="#/confirm/${p.id}">
          ${avatar(p, 40)}
          <span class="grow"><small>${result.status === 'new' ? 'Just added' : 'Already swapped: keeping your first swap'}</small><b>${esc(p.name)} · ${esc(p.role)}</b></span>
          <em>Pick lanes</em>
        </a>
        ${codes}
        <section class="card">
          <h2 class="label">Your private note about ${esc(p.name)}</h2>
          <form class="note-edit" data-note-form="${p.id}">
            <label class="sr" for="swap-note">Where did you meet ${esc(p.name)}?</label>
            <input id="swap-note" name="note" maxlength="80" placeholder="Where did you meet? e.g. met at the zk workshop" value="${esc(noteAbout(p.id))}" autocomplete="off">
            <button type="submit" class="mini">Save</button>
            <small>Stays in this browser only. Clearing site data or a private window resets it to the sample.</small>
          </form>
        </section>`;
    } else if (result.status === 'mismatch' || result.status === 'one-sided') {
      resultHtml = `
        <div class="toast bad" role="status">${result.status === 'mismatch'
          ? `You and ${esc(p.name)} hold <b>different</b> secrets, so your yeses would never match.`
          : `Only one of your two phones has a secret for the other (for example, one was reset).`}</div>
        ${codes}
        <p class="sub">A fresh swap gives both phones a new secret. Any yeses already made between you and ${esc(p.name)} with the old one can then never match, and their tickets stay used.</p>
        <button type="button" class="btn ghost" data-fresh="${p.id}">Start a fresh swap for both</button>`;
    } else {
      resultHtml = `<div class="toast bad" role="status">${esc(result.message || 'The swap didn\'t work.')}</div>`;
    }
  }

  app.innerHTML = `
    <div class="top"><h1 class="m">Swap badges</h1><span class="pill">${metCount} met</span></div>
    ${flashHtml()}
    ${resultHtml || `
      <div class="scan" role="img" aria-label="Camera frame for scanning a badge">
        ${corners}
        <span class="scan-text">No camera here: choose who you're meeting below.</span>
      </div>`}
    <div class="choices" role="group" aria-label="Who are you meeting?">${pick}</div>
    <p class="sub">Swapping badges is like trading business cards: you both know you met. What you want from each other stays private.</p>
    <div class="grow"></div>
    <a class="btn text" href="#/discover">See everyone you've met</a>
    ${nav('#/swap')}`;

  const doSwap = async (other, fresh) => {
    const p = personById(other);
    app.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    const box = app.querySelector('.scan') || app.querySelector('.choices');
    box.insertAdjacentHTML('beforebegin', `<div class="sending"><span class="spinner wait-spin"></span>Swapping with ${esc(p.name)}: both phones pick a random number and each works out the secret on its own…</div>`);
    const who = viewer;
    const res = await api('/api/swap', { method: 'POST', body: JSON.stringify({ with: other, fresh }) });
    if (who !== viewer) return;
    lastSwap = { viewer: who, with: other, status: res.status || 'failed', myCode: res.myCode, theirCode: res.theirCode, message: res.message };
    me = null;
    swapScreen();
  };
  app.querySelectorAll('[data-swap]').forEach((b) => b.addEventListener('click', () => doSwap(b.dataset.swap, false)));
  app.querySelectorAll('[data-fresh]').forEach((b) => b.addEventListener('click', () => {
    if (confirm('Start a fresh swap? Old yeses between you two can then never match.')) doSwap(b.dataset.fresh, true);
  }));
  lastDraw = () => swapScreen();
}

// ---------- routing ----------

function render() {
  lastDraw = null;
  editingNoteGuard();
  const [, screen, arg] = (location.hash || '').split('/');
  if (!viewer && screen !== 'welcome') return go('#/welcome');
  switch (screen) {
    case 'welcome': return welcomeScreen();
    case 'profile': return profileScreen();
    case 'swap': return swapScreen();
    case 'discover': return discoverScreen();
    case 'confirm': return confirmScreen(arg);
    case 'yeses': return yesesScreen();
    case 'match': return matchScreen();
    case 'share': return shareScreen(arg);
    default: return go(viewer ? '#/discover' : '#/welcome');
  }
}

window.addEventListener('hashchange', render);
viewerSelect.addEventListener('change', () => { setViewer(viewerSelect.value); lastSwap = null; go('#/discover'); });
// DEMO ONLY: move the local test network's clock forward (never the testnet).
async function demoSkipTo(to) {
  demoSkip.querySelectorAll('button').forEach((b) => { b.disabled = true; });
  waiting('Skipping to the reveal…');
  const res = await api('/api/demo/skip', { method: 'POST', body: JSON.stringify({ to }) });
  demoSkip.querySelectorAll('button').forEach((b) => { b.disabled = false; });
  me = null;
  if (res.error) flash = { kind: 'bad', text: res.message || 'Couldn\'t skip.' };
  else flash = { kind: 'good', text: `Revealed (made up). The demo's clock is now ${dayText(res.event.now)} ${timeText(res.event.now)}${res.event.phase === 'during' ? ` (Day ${res.event.day} of ${res.event.days})` : ''}.` };
  go(viewer ? '#/yeses' : '#/welcome');
}
// TESTING ONLY: the referee runs a round now (always with a new round number).
async function roundNow() {
  const res = await api('/api/demo/round-now', { method: 'POST' });
  me = null;
  flash = res.error ? { kind: 'bad', text: res.message || 'Couldn\'t start a round.' }
    : { kind: 'good', text: 'Testing: the referee is running a round now. Answers show when it\'s done.' };
  render();
}
document.getElementById('round-now').addEventListener('click', roundNow);
document.getElementById('skip-reveal').addEventListener('click', () => demoSkipTo('reveal'));

resetBtn.addEventListener('click', async () => {
  if (!confirm('Start over? This forgets every swap, yes and match in this browser, and you choose who you are again.')) return;
  await api('/api/reset', { method: 'POST' });
  me = null; lastSwap = null;
  boot();
});

async function boot() {
  let s;   // the last status answer: used after the loop below (the reset and skip buttons, testnet or not)
  for (;;) {
    s = await api('/api/status').catch(() => ({ phase: 'offline' }));
    if (s.people) people = s.people;
    if (s.phase === 'ready') break;
    if (s.phase === 'no-network' && s.network === 'testnet') {   // a testnet node outage: keep checking
      waiting(s.message || "The testnet node isn't answering right now. Trying again…");
      await new Promise((r) => setTimeout(r, 15000));
      continue;
    }
    if (s.phase === 'no-network') {
      app.innerHTML = `<div class="top">${brand()}</div><div class="wait">
        <p>The local network isn't running.</p>
        <p>Start it in another terminal with <code>aztec start --local-network</code>, wait about a minute, then restart this page's server.</p></div>`;
      return;
    }
    if (s.phase === 'not-set-up' || s.phase === 'wrong-network') return problem(s.message);
    if (s.phase === 'stale') {
      app.innerHTML = `<div class="top">${brand()}</div><div class="wait">
        <p>${esc(s.message)}</p>
        <button type="button" class="btn" id="reset-now">Reset demo</button></div>`;
      app.querySelector('#reset-now').addEventListener('click', async () => { await api('/api/reset', { method: 'POST' }); me = null; boot(); });
      return;
    }
    if (s.phase === 'error' || s.phase === 'offline') {
      return problem(s.phase === 'offline' ? "Can't reach the page's server. Is node web/server.mjs still running?" : s.message);
    }
    waiting(s.message || 'Starting…');
    await new Promise((r) => setTimeout(r, 2000));
  }
  viewerSelect.innerHTML = people.map((p) => `<option value="${p.id}">${esc(p.name)} (${esc(p.role)})</option>`).join('');
  resetBtn.hidden = !s.canReset;     // the testnet and the rehearsal: no "Reset demo" (it would set everything up again)
  demoSkip.hidden = !s.canSkip;      // the testnet keeps real time: no skip buttons
  testnetPage = s.network === 'testnet';
  if (s.player && personById(s.player)) setViewer(s.player);   // click-through demo: the person you chose
  else { viewer = null; forget('both.viewer'); }
  me = null;
  render();
}

boot();
