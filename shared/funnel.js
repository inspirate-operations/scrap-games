// Ad-test funnel shared by both games: Meta Pixel events plus a "get it first" email sheet.
// Settings live in config.js. Nothing runs while recording (?rec).
import CFG from './config.js';

const game = document.body.dataset.game || 'game';
const NAME = { swarm: 'Scrap Swarm', merge: 'Scrap Merge' }[game] || 'this game';
const COL = { swarm: '#ff6a1a', merge: '#ffb02e' }[game] || '#ffb02e';
const OFF = new URLSearchParams(location.search).has('rec');

if (CFG.pixel && !OFF) {
  /* Meta Pixel base code */
  !function (f, b, e, v, n, t, s) { if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments) }; if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = []; t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s) }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
  fbq('init', CFG.pixel); fbq('track', 'PageView');
}

const sent = new Set();
// once = true: an event fires at most once per page load (start, play_30s, tier_6...).
export function track(ev, data = {}, once = true) {
  if (OFF || (once && sent.has(ev))) return;
  sent.add(ev);
  const d = { game, ...data };
  try { if (window.fbq) fbq('trackCustom', ev, d); } catch (e) { }
  if (CFG.debug) console.log('[funnel]', ev, d);
}

// The games skip their simulation while the sheet is open.
export const F = { open: false };

const css = `
.fx-sheet{position:absolute;left:0;right:0;bottom:0;z-index:5;padding:20px 20px calc(20px + env(safe-area-inset-bottom));background:#0d1013f2;border-top:3px solid ${COL};color:#e8ecef;font:600 16px/1.35 "Saira Extra Condensed",Impact,sans-serif;letter-spacing:.02em;transform:translateY(100%);transition:transform .32s cubic-bezier(.2,.8,.2,1);touch-action:auto}
.fx-sheet.on{transform:none}
.fx-sheet h2{margin:0 36px 4px 0;font-size:32px;line-height:1.05;font-weight:800;color:#fff}
.fx-sheet h2 b{color:${COL};font-weight:800}
.fx-sheet p{margin:0 0 14px;color:#a9b2ba;font-size:17px}
.fx-sheet form{display:flex;gap:8px}
.fx-sheet input{-webkit-user-select:text;user-select:text;flex:1;min-width:0;height:48px;border-radius:10px;border:2px solid #39414a;background:#181d22;color:#fff;padding:0 12px;font:600 17px system-ui,sans-serif}
.fx-sheet input:focus{outline:none;border-color:${COL}}
.fx-sheet button.go{height:48px;padding:0 18px;border:0;border-radius:10px;background:${COL};color:#111;font:800 22px "Saira Extra Condensed",Impact,sans-serif;letter-spacing:.03em}
.fx-sheet button.go:disabled{opacity:.6}
.fx-sheet .x{position:absolute;right:10px;top:10px;width:44px;height:44px;border:0;background:none;color:#8d979f;font:400 30px/1 system-ui,sans-serif}
.fx-sheet .msg{min-height:20px;margin:8px 0 0;font-size:16px;color:#a9b2ba}
.fx-sheet .msg.err{color:#ff7a5a}
@media (prefers-reduced-motion:reduce){.fx-sheet{transition:none}}`;

let sheet = null, done = false;
// Opens the sheet once per reason; 'dead' can open it again after a closed milestone sheet.
const shown = new Set();
export function offer(reason, { pause = false } = {}) {
  if (OFF || sheet || done || shown.has(reason)) return;
  shown.add(reason);
  if (!document.getElementById('fx-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'fx-css', textContent: css }));
  track('signup_view', { reason }, false);
  sheet = document.createElement('div'); sheet.className = 'fx-sheet';
  const form = CFG.signup
    ? `<form novalidate><input type="email" name="email" placeholder="you@email.com" autocomplete="email" inputmode="email" aria-label="Email"><button class="go" type="submit">NOTIFY ME</button></form><p class="msg" aria-live="polite"></p>`
    : `<p style="margin:0">Coming soon to iOS and Android.</p>`;
  sheet.innerHTML = `<button class="x" aria-label="Close">×</button><h2>Get <b>${NAME}</b> first</h2><p>${CFG.signup ? 'One email on launch day. Nothing else.' : 'Thanks for playing the early demo.'}</p>${form}`;
  for (const ev of ['pointerdown', 'pointerup', 'pointermove', 'click', 'keydown']) sheet.addEventListener(ev, e => e.stopPropagation());
  document.getElementById('game').append(sheet);
  F.open = pause;
  requestAnimationFrame(() => requestAnimationFrame(() => sheet && sheet.classList.add('on')));
  sheet.querySelector('.x').onclick = () => close(reason);
  const f = sheet.querySelector('form');
  if (f) f.onsubmit = e => { e.preventDefault(); submit(f, reason); };
}

function close(reason) {
  if (!sheet) return;
  track('signup_close', { reason }, false);
  const s = sheet; sheet = null; F.open = false;
  s.classList.remove('on'); setTimeout(() => s.remove(), 350);
}

async function submit(f, reason) {
  const inp = f.querySelector('input'), btn = f.querySelector('button'), msg = sheet.querySelector('.msg');
  const email = inp.value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { msg.className = 'msg err'; msg.textContent = 'That email looks off. Check it and try again.'; inp.focus(); return; }
  btn.disabled = true; msg.className = 'msg'; msg.textContent = 'Sending...';
  // url-encoded: both Formspree and Google Forms take it
  const body = new URLSearchParams(); body.append(CFG.field || 'email', email); if (CFG.gameField) body.append(CFG.gameField, game);
  let ok = false;
  try {
    // Formspree and most form services answer CORS requests, so the result can be checked.
    const r = await fetch(CFG.signup, { method: 'POST', body, headers: { Accept: 'application/json' } });
    ok = r.ok;
  } catch (e) {
    // Google Forms does not allow CORS: send it blind. The response can't be read, so a network failure is the only error we see.
    try { await fetch(CFG.signup, { method: 'POST', body, mode: 'no-cors' }); ok = true; } catch (e2) { ok = false; }
  }
  if (!ok) { btn.disabled = false; msg.className = 'msg err'; msg.textContent = "Couldn't send that. Try again in a moment."; return; }
  done = true;
  track('signup', { reason }, false);
  try { if (window.fbq) fbq('track', 'Lead', { content_name: game }); } catch (e) { }
  f.remove(); msg.remove();
  sheet.querySelector('p').textContent = "You're on the list. We'll email you on launch day.";
  setTimeout(() => close(reason), 2600);
}
