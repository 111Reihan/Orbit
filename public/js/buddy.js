// Orbit Buddy: a small cat in the bottom-right corner. Click it to chat about careers, skills and the app.
// The student can drag it, nudge it with the arrow keys, pick a corner and pick a size. Choices are remembered in this browser.
// Answers come from Claude when the server has a key and the student is signed in; otherwise from simple rules (labelled).
(function (g) {
  'use strict';
  const O = g.Orbit;
  if (!O || document.getElementById('buddy')) return;
  const { esc } = O;
  const PREFS = 'orbit.buddy', CHAT = 'orbit.buddy.chat', OPEN = 'orbit.buddy.open';
  const SIZES = { s: ['Small', 44], m: ['Medium', 60], l: ['Large', 76] };
  const MARGIN = 12, CLEAR = 8;
  const read = (store, k, d) => { try { const v = JSON.parse(store.getItem(k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } };
  const write = (store, k, v) => { try { store.setItem(k, JSON.stringify(v)); } catch (e) { /* storage may be blocked */ } };

  const prefs = Object.assign({ size: 'm', right: 20, bottom: 20 }, read(localStorage, PREFS, {}));
  if (!SIZES[prefs.size]) prefs.size = 'm';
  let history = read(sessionStorage, CHAT, []);
  if (!Array.isArray(history)) history = [];
  history = history.filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string').slice(-30);
  let busy = false, dragMoved = false, mode = { ai: false, signedIn: false };

  const CAT = `<svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true" focusable="false">
    <circle cx="32" cy="32" r="31" fill="#5b4bd6"/>
    <polygon points="13,28 15,9 31,19" fill="#f6b26b"/><polygon points="51,28 49,9 33,19" fill="#f6b26b"/>
    <polygon points="17,24 18,14 26,19" fill="#f4a3b6"/><polygon points="47,24 46,14 38,19" fill="#f4a3b6"/>
    <ellipse cx="32" cy="37" rx="20" ry="17" fill="#f6b26b"/>
    <path d="M28 22 v5 M32 21 v6 M36 22 v5" stroke="#d98a3d" stroke-width="2" stroke-linecap="round" fill="none"/>
    <ellipse cx="24" cy="35" rx="3" ry="3.8" fill="#1f2335"/><ellipse cx="40" cy="35" rx="3" ry="3.8" fill="#1f2335"/>
    <circle cx="25" cy="33.5" r="1.1" fill="#fff"/><circle cx="41" cy="33.5" r="1.1" fill="#fff"/>
    <polygon points="29,42 35,42 32,46" fill="#e0708c"/>
    <path d="M32 46 q-3 4 -7 2 M32 46 q3 4 7 2" stroke="#1f2335" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <path d="M10 40 h9 M10 45 l9 -2 M54 40 h-9 M54 45 l-9 -2" stroke="#fff" stroke-width="1.4" stroke-linecap="round" fill="none"/>
  </svg>`;

  const root = document.createElement('div');
  root.id = 'buddy';
  root.innerHTML = `
    <section id="bdPanel" class="bd-panel" role="dialog" aria-label="Orbit Buddy chat" hidden>
      <header class="bd-head">
        <span class="bd-mini" aria-hidden="true">${CAT}</span>
        <span class="bd-title"><b>Orbit Buddy</b><span id="bdMode" class="badge demo">Checking…</span></span>
        <button id="bdGear" class="bd-ib" type="button" aria-expanded="false" aria-controls="bdSettings" aria-label="Buddy settings">Settings</button>
        <button id="bdClose" class="bd-ib" type="button" aria-label="Close chat">Close</button>
      </header>
      <div id="bdSettings" class="bd-set" hidden>
        <div class="bd-row"><span id="bdSizeLbl">Size</span><span class="bd-seg" role="group" aria-labelledby="bdSizeLbl">${Object.entries(SIZES).map(([k, v]) => `<button type="button" data-size="${k}">${v[0]}</button>`).join('')}</span></div>
        <div class="bd-row"><span id="bdPosLbl">Corner</span><span class="bd-seg" role="group" aria-labelledby="bdPosLbl"><button type="button" data-corner="tl">Top left</button><button type="button" data-corner="tr">Top right</button><button type="button" data-corner="bl">Bottom left</button><button type="button" data-corner="br">Bottom right</button></span></div>
        <p class="muted small u-m0">You can also drag the cat, or focus it and use the arrow keys.</p>
        <button id="bdClear" class="btn sm ghost" type="button">Clear chat</button>
      </div>
      <div id="bdLog" class="bd-log" role="log" aria-live="polite" aria-label="Chat messages" tabindex="0"></div>
      <div id="bdChips" class="bd-chips"></div>
      <form id="bdForm" class="bd-form" autocomplete="off">
        <label for="bdInput" class="sr-only">Ask Orbit Buddy a question</label>
        <input id="bdInput" type="text" maxlength="500" placeholder="Ask about careers, skills or Orbit">
        <button class="btn sm" type="submit">Send</button>
      </form>
    </section>
    <button id="bdCat" class="bd-cat" type="button" aria-expanded="false" aria-controls="bdPanel" aria-label="Chat with Orbit Buddy, the cat helper">${CAT}</button>`;
  document.body.appendChild(root);

  const $ = (s) => root.querySelector(s);
  const panel = $('#bdPanel'), cat = $('#bdCat'), log = $('#bdLog'), chips = $('#bdChips'), input = $('#bdInput'), form = $('#bdForm');

  // ----- position and size -----
  const catPx = () => SIZES[prefs.size][1];
  function clampPos() {
    const w = catPx(), maxR = Math.max(MARGIN, innerWidth - w - MARGIN), maxB = Math.max(MARGIN, innerHeight - w - MARGIN);
    prefs.right = Math.min(maxR, Math.max(MARGIN, Math.round(prefs.right)));
    prefs.bottom = Math.min(maxB, Math.max(MARGIN, Math.round(prefs.bottom)));
  }
  function place() {
    clampPos();
    root.className = 'bd-' + prefs.size;
    root.style.right = prefs.right + 'px'; root.style.bottom = prefs.bottom + 'px';
    root.querySelectorAll('[data-size]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.size === prefs.size)));
    // open the panel toward the free side of the screen
    const left = innerWidth - prefs.right - catPx() < innerWidth / 2, down = innerHeight - prefs.bottom - catPx() < innerHeight / 2;
    root.classList.toggle('bd-left', left); root.classList.toggle('bd-down', down);
  }
  const save = () => write(localStorage, PREFS, prefs);
  function corner(c) {
    const w = catPx();
    prefs.right = c[1] === 'r' ? 20 : innerWidth - w - 20; prefs.bottom = c[0] === 'b' ? 20 : innerHeight - w - 20;
    place(); save();
  }

  let drag = null;
  cat.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, right: prefs.right, bottom: prefs.bottom, id: e.pointerId }; dragMoved = false;
    try { cat.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  cat.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!dragMoved && Math.hypot(dx, dy) < 6) return;
    dragMoved = true; root.classList.add('bd-dragging');
    prefs.right = drag.right - dx; prefs.bottom = drag.bottom - dy; place();
  });
  const endDrag = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    drag = null; root.classList.remove('bd-dragging');
    if (dragMoved) save();
  };
  cat.addEventListener('pointerup', endDrag); cat.addEventListener('pointercancel', endDrag);
  cat.addEventListener('click', () => { if (dragMoved) { dragMoved = false; return; } setOpen(panel.hidden); });
  cat.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 60 : 20, d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault(); prefs.right -= d[0] * step; prefs.bottom -= d[1] * step; place(); save();
  });
  addEventListener('resize', place);

  // ----- chat -----
  function addMsg(role, text, src) {
    const m = document.createElement('div');
    m.className = 'bd-msg ' + (role === 'user' ? 'me' : 'bot');
    const t = document.createElement('p'); t.textContent = text; m.appendChild(t); // text only: never HTML
    if (role !== 'user' && src) { const s = document.createElement('small'); s.className = 'bd-src'; s.textContent = src === 'ai' ? 'Claude (AI)' : 'Rule-based, not AI'; m.appendChild(s); }
    log.appendChild(m); log.scrollTop = log.scrollHeight;
    return m;
  }
  function showChips(list) {
    chips.innerHTML = (list || []).slice(0, 4).map((c) => `<button type="button" class="bd-chip">${esc(c)}</button>`).join('');
    log.scrollTop = log.scrollHeight; // the chip row changes the log's height, so keep the newest message in view
  }
  const GREETING = 'Meow! I am Orbit Buddy. Ask me about your careers, skills, roadmap or how Orbit works.';
  const START_CHIPS = ['What should I do next?', 'Which career fits me?', 'Which skills should I develop?', 'How is readiness calculated?'];
  function render() {
    log.innerHTML = '';
    addMsg('assistant', GREETING, mode.ai && mode.signedIn ? 'ai' : 'demo');
    history.forEach((m) => addMsg(m.role, m.content, m.src));
    showChips(history.length ? [] : START_CHIPS);
  }
  async function ask(text) {
    text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 500);
    if (!text || busy) return;
    busy = true; input.value = ''; showChips([]);
    history.push({ role: 'user', content: text }); addMsg('user', text);
    const wait = addMsg('assistant', 'Thinking…'); wait.setAttribute('aria-busy', 'true'); form.querySelector('button').disabled = true;
    let r;
    try { r = await O.buddy(history.map(({ role, content }) => ({ role, content }))); } catch (e) { r = { source: 'demo', text: 'Something went wrong. Please try again.', chips: [] }; }
    wait.remove();
    const note = r.note ? ' ' + r.note : '';
    history.push({ role: 'assistant', content: r.text, src: r.source });
    addMsg('assistant', r.text, r.source);
    if (note.trim()) { const n = document.createElement('p'); n.className = 'muted small bd-note'; n.textContent = r.note; log.lastChild.appendChild(n); }
    history = history.slice(-30); write(sessionStorage, CHAT, history);
    showChips(r.chips); busy = false; form.querySelector('button').disabled = false; input.focus();
  }

  function setOpen(on) {
    panel.hidden = !on; cat.setAttribute('aria-expanded', String(on));
    write(sessionStorage, OPEN, on);
    if (on) { place(); log.scrollTop = log.scrollHeight; setTimeout(() => input.focus(), 0); }
  }

  form.addEventListener('submit', (e) => { e.preventDefault(); ask(input.value); });
  chips.addEventListener('click', (e) => { const b = e.target.closest('.bd-chip'); if (b) ask(b.textContent); });
  $('#bdClose').addEventListener('click', () => { setOpen(false); cat.focus(); });
  $('#bdGear').addEventListener('click', (e) => { const s = $('#bdSettings'); s.hidden = !s.hidden; e.currentTarget.setAttribute('aria-expanded', String(!s.hidden)); });
  $('#bdClear').addEventListener('click', () => { history = []; write(sessionStorage, CHAT, history); render(); });
  root.querySelectorAll('[data-size]').forEach((b) => b.addEventListener('click', () => { prefs.size = b.dataset.size; place(); save(); }));
  root.querySelectorAll('[data-corner]').forEach((b) => b.addEventListener('click', () => corner(b.dataset.corner)));
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) { setOpen(false); cat.focus(); } });

  place(); render();
  if (read(sessionStorage, OPEN, false)) { panel.hidden = false; cat.setAttribute('aria-expanded', 'true'); place(); }
  O.ready.then(() => O.status()).then((s) => {
    mode = { ai: Boolean(s.ai), signedIn: Boolean(O.user) };
    const b = $('#bdMode'), on = mode.ai && mode.signedIn;
    b.textContent = on ? 'AI: Claude' : mode.ai ? 'AI: sign in' : 'Demo mode';
    b.className = 'badge ' + (on ? 'ai' : 'demo');
    b.title = on ? 'Answers come from Claude.' : mode.ai ? 'Sign in to chat with the AI. Until then answers come from simple rules, not AI.' : 'No AI key on this server. Answers come from simple rules, not AI.';
    if (!history.length) render();
  });
})(window);
