// Both: CLICK-THROUGH DEMO. Made-up answers, all in this browser: no blockchain, no referee, no server.
// A friend plays ONE test person (chosen on the welcome screen; "Start over" to choose again). The other four are
// made up: their yeses are kept here but never answered to the page, except what a reveal shows (shared lanes only).
// The page script (app.js) asks for /api/... as it would ask the real server; this file answers instead, from a record
// kept in this browser's storage (localStorage). Nothing is ever sent anywhere: this file makes no network requests,
// and the page's own rules (index.html, connect-src 'none') forbid them anyway. Test people only; everything is made up.
(function () {
  'use strict';
  const PEOPLE = [{"id": "alice", "name": "Alice", "role": "Backend engineer", "experience": "9 years · payments infrastructure", "lookingFor": "A product and design co-founder", "exploring": "Faster, cheaper payouts for small shops", "tags": ["Fintech", "Dev tools", "Full-time in 6 months", "Boston or remote"], "shape": "half", "color": "#5CE1B5"}, {"id": "bob", "name": "Bob", "role": "Product designer", "experience": "7 years · fintech and health apps", "lookingFor": "A technical co-founder", "exploring": "Tools that make medical bills readable", "tags": ["Health", "Fintech", "Full-time now", "Boston or remote"], "shape": "square", "color": "#7AA2FF"}, {"id": "carol", "name": "Carol", "role": "Growth lead", "experience": "6 years · B2B SaaS", "lookingFor": "A technical co-founder", "exploring": "Onboarding that sells itself", "tags": ["B2B SaaS", "Go-to-market", "Full-time now", "Remote"], "shape": "triangle", "color": "#F5B66B"}, {"id": "dave", "name": "Dave", "role": "ML engineer", "experience": "5 years · search and ranking", "lookingFor": "A business co-founder", "exploring": "Search that understands messy documents", "tags": ["AI", "Dev tools", "Nights and weekends", "New York"], "shape": "diamond", "color": "#C79BFF"}, {"id": "eve", "name": "Eve", "role": "Operations lead", "experience": "8 years · logistics and marketplaces", "lookingFor": "A technical co-founder", "exploring": "Scheduling software for small clinics", "tags": ["Health", "Marketplaces", "Full-time in 3 months", "Boston"], "shape": "circle", "color": "#FF8FA3"}];
  const CONTACTS = {"alice": {"firstName": "Alice", "telegram": "@alice_demo_example", "x": "@alice_on_x_example", "signal": "alice.01 (demo)", "email": "alice.demo@example.com", "linkedin": "linkedin.example/in/alice-demo", "other": "alice-demo.example (portfolio)"}, "bob": {"firstName": "Bob", "telegram": "@bob_demo_example", "x": "@bob_on_x_example", "signal": "bob.02 (demo)", "email": "bob.demo@example.com", "linkedin": "linkedin.example/in/bob-demo", "other": "bob-demo.example (design work)"}, "carol": {"firstName": "Carol", "telegram": "@carol_demo_example", "x": "@carol_on_x_example", "signal": "carol.03 (demo)", "email": "carol.demo@example.com", "linkedin": "linkedin.example/in/carol-demo", "other": "carol-demo.example (newsletter)"}, "dave": {"firstName": "Dave", "telegram": "@dave_demo_example", "x": "@dave_on_x_example", "signal": "dave.04 (demo)", "email": "dave.demo@example.com", "linkedin": "linkedin.example/in/dave-demo", "other": "dave-demo.example (papers)"}, "eve": {"firstName": "Eve", "telegram": "@eve_demo_example", "x": "@eve_on_x_example", "signal": "eve.05 (demo)", "email": "eve.demo@example.com", "linkedin": "linkedin.example/in/eve-demo", "other": "eve-demo.example (blog)"}};
  const KEY = 'both.demo.v1';
  const DAY = 86400, DAYS = 3;
  const MAX = 5, MAX_DRINKS = 3, DRINK = 8, MAIN = 7;
  const ids = PEOPLE.map((p) => p.id);
  const bits = (m) => [1, 2, 4, 8].filter((b) => m & b).length;

  // The other test people's own yeses, made when you swap badges with them, so a match can happen (and sometimes not).
  // By where they sit in the list relative to you: next one Build together, two on Grab a drink, three no yes, four
  // Hire and Invest. So for each person, 3 of the 4 others say yes back in some lane, and 1 doesn't.
  const BACK = { 1: 1, 2: 8, 3: 0, 4: 6 };
  const backLanes = (from, to) => BACK[(ids.indexOf(to) - ids.indexOf(from) + ids.length) % ids.length] || 0;

  // Day 1 starts at midnight Eastern time today; the demo's clock starts at 10 AM on Day 1.
  function easternMidnight(ms) {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(ms)).reduce((o, p) => (o[p.type] = p.value, o), {});
    const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
    const offset = asUtc - Math.floor(ms / 1000) * 1000;            // Eastern time minus UTC
    return Math.floor((Date.UTC(+parts.year, +parts.month - 1, +parts.day) - offset) / 1000);
  }
  function fresh() {
    const start = easternMidnight(Date.now());
    return { v: 2, player: null, start, now: start + 10 * 3600, swaps: {}, yeses: [], round: 0, answers: {}, shared: {} };
  }
  let st;
  try { st = JSON.parse(localStorage.getItem(KEY)); } catch { st = null; }
  if (!st || st.v !== 2) st = fresh();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* fine without it */ } };

  const cutoff = () => st.start + (DAYS - 1) * DAY + 20 * 3600 + 45 * 60;              // yeses close 8:45 PM on the last day
  const reveals = () => [...Array(DAYS - 1)].map((_, i) => st.start + (i + 1) * DAY).concat(st.start + (DAYS - 1) * DAY + 21 * 3600);
  function event() {
    const now = st.now, day = Math.min(DAYS, Math.floor((now - st.start) / DAY) + 1);
    const phase = now < st.start ? 'before' : now >= cutoff() ? 'over' : 'during';
    const dayEnd = Math.min(st.start + day * DAY, cutoff());
    const next = reveals().find((t) => t > now) || null;
    const last = reveals().filter((t) => t <= now).pop() || null;
    return { now, day, days: DAYS, phase, start: st.start, cutoff: cutoff(), dayEnd, minutesLeft: Math.max(0, Math.floor((dayEnd - now) / 60)), nextReveal: next, lastReveal: last };
  }
  const referee = () => ({ working: null, lastRound: st.round, due: false, waitingForProof: false, nextReveal: event().nextReveal, roundNow: false, delayedMinutes: 0, provenTime: st.now });
  const pair = (a, b) => [a, b].sort().join('|');
  const swapped = (a, b) => !!st.swaps[pair(a, b)];
  const lanesFrom = (a, b, upTo = Infinity) => st.yeses.filter((y) => y.from === a && y.to === b && y.at <= upTo).reduce((m, y) => m | y.lanes, 0);
  const code = (a, b) => String((st.swaps[pair(a, b)] || 0) % 1000000).padStart(6, '0');

  function me(v) {
    const e = event();
    const mine = st.yeses.filter((y) => y.from === v && !y.auto);
    const main = Math.max(0, MAX - mine.filter((y) => y.day === e.day).reduce((n, y) => n + bits(y.lanes & MAIN), 0));
    const drink = Math.max(0, MAX_DRINKS - mine.reduce((n, y) => n + bits(y.lanes & DRINK), 0));
    const yeses = ids.filter((o) => o !== v && swapped(v, o) && lanesFrom(v, o)).map((o) => {
      const a = (st.answers[v] || {})[o];
      return { id: o, lanes: lanesFrom(v, o), todayDone: st.yeses.some((y) => y.from === v && y.to === o && y.day === e.day),
        mutual: a ? a.lanes : 0, answeredRound: a ? a.round : null, answerLabel: a ? (a.lanes ? 'a match' : 'no shared lane shown') : null,
        answerVerified: false, answerNote: null, warning: null, notLanded: null, unconfirmed: null };
    });
    return { event: e, picksLeft: { main, drink }, swapped: ids.filter((o) => o !== v && swapped(v, o)), yeses, notices: [], referee: referee() };
  }

  function swap(v, o, freshSwap) {
    if (!ids.includes(o) || o === v) return { status: 'self', message: "You can't swap badges with yourself." };
    const again = swapped(v, o) && !freshSwap;
    if (!again) {
      st.swaps[pair(v, o)] = 100000 + Math.floor(Math.random() * 900000);   // a made-up 6-digit check code
      const back = backLanes(o, v);                                          // their yes back, if they have one
      if (back && !lanesFrom(o, v)) st.yeses.push({ from: o, to: v, lanes: back, day: event().day, at: st.now, auto: true });
      save();
    }
    return { status: again ? 'again' : 'new', myCode: code(v, o), theirCode: code(v, o) };
  }

  function yes(v, to, lanes) {
    const e = event(), m = me(v);
    const fail = (message) => ({ error: 'refused', message });
    if (e.phase !== 'during') return fail(e.phase === 'over' ? 'Yeses are closed: the event is over.' : "The event hasn't started yet.");
    if (!swapped(v, to)) return fail('Swap badges first: you can only pick people you have met.');
    lanes = Number(lanes) & 15;
    if (!lanes) return fail('Choose at least one lane.');
    if (st.yeses.some((y) => y.from === v && y.to === to && y.day === e.day && !y.auto)) return fail('You already said yes to them today. You can add lanes tomorrow.');
    if (lanes & lanesFrom(v, to)) return fail('You already said yes in that lane.');
    if (bits(lanes & MAIN) > m.picksLeft.main) return fail('No Build/Hire/Invest yeses left today.');
    if (bits(lanes & DRINK) > m.picksLeft.drink) return fail('No drinks left for the event.');
    st.yeses.push({ from: v, to, lanes, day: e.day, at: st.now });
    st.now += 20;   // a yes takes a moment
    save();
    return { ok: true, day: e.day, ...me(v) };
  }

  function skip() {
    const next = event().nextReveal;
    if (!next) return { error: 'over', message: 'The event is over: every reveal has happened. "Start over" begins a new one.' };
    st.round += 1;
    // The reveal: for every yes, the lanes both people picked (only those are shown; all made up here).
    for (const v of ids) for (const o of ids) {
      if (v === o || !lanesFrom(v, o, next)) continue;
      (st.answers[v] ||= {})[o] = { round: st.round, lanes: lanesFrom(v, o, next) & lanesFrom(o, v, next) };
    }
    st.now = next + 60;
    save();
    return { ok: true, event: event(), referee: referee() };
  }

  function contact(v, o, method, body) {
    const a = (st.answers[v] || {})[o];
    if (!swapped(v, o)) return { error: 'no-swap', message: 'Swap badges first.' };
    if (!a || !a.lanes) return { error: 'not-revealed', message: 'Sharing contact details is offered only after a reveal shows a match.' };
    const fields = [{ key: 'firstName', label: 'First name' }, { key: 'telegram', label: 'Telegram' }, { key: 'x', label: 'X' }, { key: 'signal', label: 'Signal' },
      { key: 'email', label: 'Email' }, { key: 'linkedin', label: 'LinkedIn' }, { key: 'other', label: 'Other' }];
    if (method === 'POST') {
      const keys = (body.fields || []).filter((k) => fields.some((f) => f.key === k));
      if (!keys.length) return { error: 'nothing', message: 'Choose at least one detail.' };
      st.shared[`${v}>${o}`] = keys;
      st.shared[`${o}>${v}`] ||= ['firstName', 'email', 'telegram'];   // the made-up match shares back right away
      save();
      return { ok: true };
    }
    const mineShared = st.shared[`${v}>${o}`], theirsShared = st.shared[`${o}>${v}`];
    const status = !mineShared ? 'not-shared' : theirsShared ? 'both' : 'waiting';
    const theirs = status === 'both' ? Object.fromEntries(theirsShared.map((k) => [k, (CONTACTS[o] || {})[k]]).filter(([, x]) => x)) : null;
    return { status, iShared: mineShared || null, theirs, mine: CONTACTS[v] || {}, fields };
  }

  function answer(path, method, body) {
    const u = new URL(path, 'https://demo.invalid/');   // only to read the path and its ?parts; never fetched
    const v = u.searchParams.get('as'), p = u.pathname;
    if (p === '/api/status') return { phase: 'ready', people: PEOPLE, player: st.player, event: event(), referee: referee(), network: 'click-through', canSkip: true, canReset: true };
    if (p === '/api/reset' && method === 'POST') { st = fresh(); save(); return { ok: true }; }
    if (p === '/api/play' && method === 'POST') {   // who the friend plays, once per game
      if (!ids.includes(body.who)) return { error: 'who', message: 'Choose one of the test people.' };
      if (st.player && st.player !== body.who) return { error: 'playing', message: 'You are already playing someone. "Start over" to choose again.' };
      st.player = body.who; save(); return { ok: true, player: st.player };
    }
    // Only the friend's own person is ever answered for: the made-up people's views (and their yeses) stay hidden.
    if (!st.player) return { error: 'who', message: 'Choose who you are first.' };
    if (v !== st.player) return { error: 'not-you', message: 'In this demo you play one person only.' };
    if (p === '/api/me') return me(v);
    if (p === '/api/swap' && method === 'POST') return swap(v, body.with, !!body.fresh);
    if (p === '/api/yes' && method === 'POST') return yes(v, body.to, body.lanes);
    if (p === '/api/demo/skip' && method === 'POST') return skip();
    if (p === '/api/contact') return contact(v, u.searchParams.get('with') || body.with, method, body);
    return { error: 'unknown', message: 'Not part of the click-through demo.' };
  }

  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  window.fetch = async function (url, opts = {}) {
    const path = String(url), method = (opts.method || 'GET').toUpperCase();
    if (!path.startsWith('/api/')) throw new Error('The click-through demo sends nothing anywhere.');
    let body = {};
    try { body = opts.body ? JSON.parse(opts.body) : {}; } catch { body = {}; }
    if (method === 'POST') await pause(path.startsWith('/api/yes') ? 900 : 400);   // so the "working" states show briefly
    const res = answer(path, method, body);
    return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(res)) };
  };
})();
