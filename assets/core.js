/* Scratch & Tell — core: config, paywall client, templates, scratch engine, confetti, sound.
   Loaded by every page (creator, occasion pages, viewer). No dependencies. */

// ===================== CONFIG (edit here) =====================
const SITE = 'scratch';                       // sent to the Worker
const API = 'https://wheel-access.riggewheel.workers.dev';
const LINKS = { gift: 'https://buy.stripe.com/9B6dR95QEagl2CngoC7IY0i' };   // Stripe payment link for one card ($3.99)
const PRICE = '$3.99';
const SUPPORT_EMAIL = 'mosaicstudiosinfo@yahoo.com';
// Site root, computed from this script's URL so it works in a subfolder (GitHub Pages) or at a domain root.
const BASE_URL = new URL('../', (document.currentScript && document.currentScript.src) || location.href).href;
// ===============================================================

// ---------- paywall-client.js (platform reference, copied inline) ----------
function isMockPay() {
  try { return new URLSearchParams(location.search).get('mockpay') === '1'; }
  catch (e) { return false; }
}
async function _paywallPost(path, payload) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 12000);
  try {
    const r = await fetch(API + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({ site: SITE }, payload)),
      signal: ctrl.signal,
    });
    if (r.status >= 500) throw new Error('server_' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}
async function checkGift(session_id, h) {
  if (isMockPay()) return { valid: true };
  const res = await _paywallPost('/gift', { session_id, h });
  return { valid: res.valid === true };
}
function _b64urlFromBytes(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function _bytesFromB64url(str) {
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function encodeGift(obj) {
  const input = new TextEncoder().encode(JSON.stringify(obj));
  const stream = new Blob([input]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  return _b64urlFromBytes(bytes);
}
async function decodeGift(g) {
  if (typeof g !== 'string' || !/^[A-Za-z0-9_-]+$/.test(g) || g.length > 20000) throw new Error('bad_gift');
  const stream = new Blob([_bytesFromB64url(g)]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return JSON.parse(await new Response(stream).text());
}
async function hash16(g) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(g));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
}
function readGiftFragment() {
  const p = new URLSearchParams(location.hash.slice(1));
  return { g: p.get('g'), s: p.get('s') };
}
// ---------------------------------------------------------------------------

const REDUCED = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function lsGet(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

let _toastT;
function toast(msg, ms = 3200) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); document.body.appendChild(t); }
  t.textContent = msg;
  requestAnimationFrame(() => t.classList.add('show'));
  clearTimeout(_toastT); _toastT = setTimeout(() => t.classList.remove('show'), ms);
}

// ===================== THEMES / FOILS / TEMPLATES =====================
// t1/t2: revealed surface gradient, ink: message colour, acc: accent, conf: confetti colours, page: soft page tint after reveal
const THEMES = {
  blush:    { name: 'Blush pink',  t1: '#ffe3ee', t2: '#ffbfd5', ink: '#8a1446', acc: '#e64c87', page: '#ffeef4', conf: ['#ff7aa8', '#ffb3cc', '#ff4f8b', '#ffd6e5', '#ffffff', '#f7c948'] },
  sky:      { name: 'Baby blue',   t1: '#e2f1ff', t2: '#b6dbfb', ink: '#0f4a85', acc: '#3d8fe0', page: '#ecf5ff', conf: ['#5aa9e6', '#9fd0ff', '#2f7fd1', '#d6ecff', '#ffffff', '#f7c948'] },
  lemon:    { name: 'Lemon & mint',t1: '#fff8d6', t2: '#d5f3e3', ink: '#3d5a1e', acc: '#7cc49a', page: '#f6fbef', conf: ['#ffd84d', '#9be3bd', '#ffeaa0', '#5fc48f', '#ffffff', '#ff9fbf', '#8ec9ff'] },
  lilac:    { name: 'Lilac',       t1: '#f1e8ff', t2: '#d9c6fb', ink: '#4b2387', acc: '#8b5cf6', page: '#f5efff', conf: ['#a78bfa', '#d8c8ff', '#7c4ddb', '#f3e8ff', '#ffffff', '#f7c948'] },
  champagne:{ name: 'Champagne',   t1: '#fff6e5', t2: '#f3dcb2', ink: '#6b4710', acc: '#c99a3e', page: '#fff7ea', conf: ['#e6c27a', '#f8e3b5', '#c99a3e', '#fff3d6', '#ffffff', '#e8a7b8'] },
  sage:     { name: 'Sage',        t1: '#eef6ea', t2: '#cfe5c6', ink: '#2f5228', acc: '#6fa863', page: '#f1f8ee', conf: ['#8cc084', '#c8e6c0', '#5e9c55', '#f2e6b8', '#ffffff', '#f6b0c3'] },
  sunset:   { name: 'Sunset',      t1: '#ffe9dc', t2: '#ffc4a6', ink: '#8a2c0d', acc: '#f26b3a', page: '#fff0e7', conf: ['#ff8c5a', '#ffc15e', '#ff5e7e', '#ffe0c2', '#ffffff', '#b28dff'] },
  midnight: { name: 'Midnight',    t1: '#2a2350', t2: '#141130', ink: '#ffe7a6', acc: '#f2c14e', page: '#efeaf8', conf: ['#f2c14e', '#ffe7a6', '#ffffff', '#c9b6ff', '#ff9fbf'] },
};
const FOILS = {
  silver: { name: 'Silver', stops: ['#8d939b', '#e9ecf0', '#a9afb7', '#f7f8fa', '#9aa1a9', '#d9dde2', '#858b93'], ink: 'rgba(40,46,56,.55)', flake: ['#c9ced4', '#eef0f3', '#9ea4ac'] },
  gold:   { name: 'Gold',   stops: ['#9b7424', '#f3d98a', '#b98d34', '#fff0bd', '#a67b2a', '#e8c56a', '#8a6420'], ink: 'rgba(90,60,10,.55)', flake: ['#e9c970', '#fff0bd', '#b98d34'] },
  rose:   { name: 'Rose gold', stops: ['#a8676a', '#f5cdc4', '#c08482', '#ffe6df', '#b37572', '#ecb9b0', '#9a5d60'], ink: 'rgba(100,40,45,.5)', flake: ['#e9b7ae', '#ffe6df', '#c08482'] },
  holo:   { name: 'Holo',   stops: ['#a9b4c4', '#ffd6f0', '#c8f2ff', '#fff6c9', '#d6c8ff', '#c9ffe9', '#a9b4c4'], ink: 'rgba(60,50,90,.5)', flake: ['#ffd6f0', '#c8f2ff', '#fff6c9', '#d6c8ff'], holo: true },
};

const TEMPLATES = {
  gender: {
    label: 'Gender reveal', icon: '🍼',
    d: { hl: 'Boy or girl? Scratch to find out!', m: "It's a GIRL!", e: '🎀', sb: '', th: 'blush', fo: 'silver', p: 3 },
    picks: [
      { label: "It's a girl", m: "It's a GIRL!", e: '🎀', th: 'blush' },
      { label: "It's a boy", m: "It's a BOY!", e: '💙', th: 'sky' },
      { label: 'Twins!', m: "It's TWINS!", e: '👶👶', th: 'lilac' },
      { label: 'Twin girls', m: "It's twin GIRLS!", e: '🎀🎀', th: 'blush' },
      { label: 'Twin boys', m: "It's twin BOYS!", e: '💙💙', th: 'sky' },
      { label: 'Boy & girl twins', m: 'One of EACH!', e: '💙🎀', th: 'lemon' },
    ],
    emojis: ['🎀', '💙', '💗', '👶', '🍼', '🧸', '🦋', '🚙', '🌸', '⭐', '🎈', '🐣'],
  },
  pregnancy: {
    label: 'Pregnancy', icon: '🤰',
    d: { hl: 'Some news is too big for a text… scratch gently', m: "You're going to be a GRANDMA!", e: '👶', sb: 'Coming summer 2027', th: 'champagne', fo: 'gold', p: 1 },
    picks: [
      { label: 'Grandma', m: "You're going to be a GRANDMA!" },
      { label: 'Grandpa', m: "You're going to be a GRANDPA!" },
      { label: 'Grandparents', m: "You're going to be GRANDPARENTS!" },
      { label: 'Aunt', m: "You're going to be an AUNTIE!" },
      { label: 'Uncle', m: "You're going to be an UNCLE!" },
      { label: 'Big sister', m: "You're going to be a BIG SISTER!", e: '👧' },
      { label: 'Big brother', m: "You're going to be a BIG BROTHER!", e: '👦' },
      { label: 'Daddy', m: "You're going to be a DADDY!", e: '🍼' },
      { label: "We're pregnant", m: "We're PREGNANT!", e: '🤰' },
    ],
    emojis: ['👶', '🍼', '🤰', '👣', '🐣', '💛', '🧸', '🌱', '👵', '👴', '🎉', '🥹'],
  },
  bridesmaid: {
    label: 'Bridesmaid', icon: '💐',
    d: { hl: 'I have a very important question…', m: 'Will you be my BRIDESMAID?', e: '💐', sb: '', th: 'lilac', fo: 'rose', p: 1 },
    picks: [
      { label: 'Bridesmaid', m: 'Will you be my BRIDESMAID?', e: '💐' },
      { label: 'Maid of honor', m: 'Will you be my MAID OF HONOR?', e: '💐' },
      { label: 'Matron of honor', m: 'Will you be my MATRON OF HONOR?', e: '💐' },
      { label: 'Groomsman', m: 'Will you be my GROOMSMAN?', e: '🤵' },
      { label: 'Best man', m: 'Will you be my BEST MAN?', e: '🤵' },
      { label: 'Flower girl', m: 'Will you be my FLOWER GIRL?', e: '🌸' },
      { label: 'Ring bearer', m: 'Will you be my RING BEARER?', e: '💍' },
      { label: 'Officiant', m: 'Will you marry us? (as our OFFICIANT!)', e: '📜' },
    ],
    emojis: ['💐', '💍', '🥂', '👰', '🤵', '🌸', '💕', '🌷', '✨', '🍾', '💒', '🤍'],
  },
  proposal: {
    label: 'Proposal', icon: '💍',
    d: { hl: 'Scratch slowly…', m: 'Will you marry me?', e: '💍', sb: '', th: 'midnight', fo: 'gold', p: 1 },
    picks: [
      { label: 'Marry me', m: 'Will you marry me?', e: '💍', th: 'midnight' },
      { label: 'Valentine', m: 'Will you be my Valentine?', e: '💘', th: 'blush' },
      { label: 'Promposal', m: 'PROM?', e: '🌹', th: 'sunset', sb: 'Say yes 🥺' },
      { label: 'Move in', m: 'Will you move in with me?', e: '🔑', th: 'sage' },
      { label: 'Be my girlfriend', m: 'Will you be my girlfriend?', e: '💕', th: 'blush' },
    ],
    emojis: ['💍', '💘', '❤️', '🌹', '🥂', '💕', '🔑', '🥺', '✨', '💌', '🌙', '🤍'],
  },
  birthday: {
    label: 'Birthday & trips', icon: '🎂',
    d: { hl: 'Happy birthday! Your present is under here…', m: "We're going to PARIS!", e: '✈️', sb: 'Pack your bags — we leave in May', th: 'sunset', fo: 'holo', p: 1 },
    picks: [
      { label: 'Trip reveal', m: "We're going to PARIS!", e: '✈️', sb: 'Pack your bags!' },
      { label: 'Beach trip', m: "We're going to the BEACH!", e: '🏝️' },
      { label: 'Concert', m: "We're going to a CONCERT!", e: '🎤' },
      { label: 'Cruise', m: "We're going on a CRUISE!", e: '🚢' },
      { label: 'New puppy', m: "We're getting a PUPPY!", e: '🐶' },
      { label: 'Spa day', m: "You've got a SPA DAY!", e: '💆' },
      { label: 'Birthday wish', m: 'Happy Birthday!', e: '🎂', sb: 'Dinner is on me 🍰' },
    ],
    emojis: ['✈️', '🎂', '🎁', '🏝️', '🎤', '🎟️', '🐶', '🚢', '🗺️', '🧳', '🎢', '🥳'],
  },
  custom: {
    label: 'Custom', icon: '✨',
    d: { hl: 'Scratch to reveal your surprise', m: 'Surprise!', e: '🎉', sb: '', th: 'lemon', fo: 'silver', p: 1 },
    picks: [
      { label: 'Surprise!', m: 'Surprise!', e: '🎉' },
      { label: "We're engaged", m: "We're ENGAGED!", e: '💍' },
      { label: "We're getting married", m: "We're getting MARRIED!", e: '💒' },
      { label: 'New house', m: 'We bought a HOUSE!', e: '🏡' },
      { label: 'New job', m: 'I got the JOB!', e: '🎊' },
      { label: 'Godparent', m: 'Will you be our baby\u2019s GODPARENT?', e: '🕊️' },
    ],
    emojis: ['🎉', '✨', '🎊', '🏡', '💍', '🥳', '🎁', '🌟', '❤️', '🍀', '🏆', '🕊️'],
  },
};
const TEMPLATE_ORDER = ['gender', 'pregnancy', 'bridesmaid', 'proposal', 'birthday', 'custom'];

const LIMITS = { hl: 90, m: 90, e: 12, sb: 90, f: 40 };
// Turn any (possibly hostile) decoded object into a safe gift.
function normalizeGift(o) {
  o = (o && typeof o === 'object') ? o : {};
  const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').slice(0, n);
  const t = TEMPLATES[o.t] ? o.t : 'custom';
  return {
    v: 1, t,
    hl: str(o.hl, LIMITS.hl),
    m: str(o.m, LIMITS.m) || 'Surprise!',
    e: str(o.e, LIMITS.e),
    sb: str(o.sb, LIMITS.sb),
    f: str(o.f, LIMITS.f),
    th: THEMES[o.th] ? o.th : 'lemon',
    fo: FOILS[o.fo] ? o.fo : 'silver',
    p: o.p === 3 ? 3 : 1,
  };
}

// ===================== SOUND (WebAudio, off by default) =====================
const Sound = {
  on: false, ctx: null, noise: null, gain: null, src: null,
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    this.ctx = new AC();
    const len = this.ctx.sampleRate * 2, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (0.6 + 0.4 * Math.random());
    this.noise = buf;
    return true;
  },
  scratchStart() {
    if (!this.on || !this.ensure() || this.src) return;
    const c = this.ctx, src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.7;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
    const g = c.createGain(); g.gain.value = 0;
    src.connect(bp).connect(hp).connect(g).connect(c.destination); src.start();
    this.src = src; this.gain = g; this.bp = bp;
  },
  scratchMove(speed) {
    if (!this.src) return;
    const t = this.ctx.currentTime, v = Math.min(0.22, speed * 0.05);
    this.gain.gain.setTargetAtTime(v, t, 0.02);
    this.bp.frequency.setTargetAtTime(2000 + Math.min(2500, speed * 500), t, 0.05);
  },
  scratchStop() {
    if (!this.src) return;
    const src = this.src, g = this.gain, t = this.ctx.currentTime;
    g.gain.setTargetAtTime(0, t, 0.03); setTimeout(() => { try { src.stop(); } catch (e) {} }, 200);
    this.src = null;
  },
  note(f, start, dur, type = 'triangle', vol = 0.18) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, start); g.gain.exponentialRampToValueAtTime(vol, start + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g).connect(c.destination); o.start(start); o.stop(start + dur + 0.05);
  },
  chime() {
    if (!this.on || !this.ensure()) return;
    const t = this.ctx.currentTime + 0.02;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.note(f, t + i * 0.09, 0.9));
    [1568, 2093, 2637, 3136].forEach((f, i) => this.note(f, t + 0.36 + i * 0.06, 0.5, 'sine', 0.05));
  },
  pop() {
    if (!this.on || !this.ensure()) return;
    const t = this.ctx.currentTime + 0.01; this.note(880, t, 0.18, 'sine', 0.12); this.note(1320, t + 0.05, 0.22, 'sine', 0.08);
  },
};

// ===================== FX: confetti + foil flakes =====================
const FX = {
  cv: null, cx: null, parts: [], running: false, dpr: 1,
  init() {
    if (this.cv) return;
    const cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:4000';
    document.body.appendChild(cv); this.cv = cv; this.cx = cv.getContext('2d');
    const fit = () => { this.dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = innerWidth * this.dpr; cv.height = innerHeight * this.dpr; };
    fit(); addEventListener('resize', fit);
  },
  loop() {
    if (this.running) return; this.running = true;
    let last = performance.now();
    const step = (now) => {
      const dt = Math.min(0.033, (now - last) / 1000); last = now;
      const c = this.cx, d = this.dpr; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.cv.width, this.cv.height); c.setTransform(d, 0, 0, d, 0, 0);
      this.parts = this.parts.filter(p => (p.life -= dt) > 0 && p.y < innerHeight + 60);
      for (const p of this.parts) {
        p.vy += p.g * dt; p.vx *= p.drag; p.vy *= p.drag; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; p.w += dt * p.wob;
        const a = Math.min(1, p.life / 0.5);
        c.save(); c.globalAlpha = a; c.translate(p.x + Math.sin(p.w) * p.sway, p.y); c.rotate(p.r);
        if (p.kind === 'emoji') { c.font = p.s + 'px serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(p.t, 0, 0); }
        else if (p.kind === 'flake') { c.fillStyle = p.c; c.beginPath(); c.moveTo(-p.s, -p.s * .4); c.lineTo(p.s * .6, -p.s); c.lineTo(p.s, p.s * .5); c.lineTo(-p.s * .3, p.s); c.closePath(); c.fill(); }
        else if (p.kind === 'circle') { c.fillStyle = p.c; c.beginPath(); c.arc(0, 0, p.s * .5, 0, 6.283); c.fill(); }
        else { c.fillStyle = p.c; c.scale(1, Math.cos(p.w * 2)); c.fillRect(-p.s * .5, -p.s * .3, p.s, p.s * .6); }
        c.restore();
      }
      if (this.parts.length) requestAnimationFrame(step); else { this.running = false; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.cv.width, this.cv.height); }
    };
    requestAnimationFrame(step);
  },
  flake(x, y, colors) {
    if (REDUCED || this.parts.length > 400) return;
    this.init();
    this.parts.push({ kind: 'flake', x, y, vx: (Math.random() - .5) * 120, vy: -40 - Math.random() * 80, g: 900, drag: .985, r: Math.random() * 6, vr: (Math.random() - .5) * 12, w: 0, wob: 4, sway: 0, s: 1.4 + Math.random() * 2.4, c: colors[(Math.random() * colors.length) | 0], life: .9 + Math.random() * .4 });
    this.loop();
  },
  burst(colors, emoji) {
    this.init();
    const W = innerWidth, H = innerHeight;
    if (REDUCED) { // a calm, tiny sprinkle instead of an explosion
      for (let i = 0; i < 24; i++) this.parts.push(this.mk(colors, Math.random() * W, -10, 0, 60 + Math.random() * 60, 30));
      this.loop(); return;
    }
    const n = W < 600 ? 110 : 160;
    for (const side of [0, 1]) {
      for (let i = 0; i < n / 2; i++) {
        const ang = (side ? -1 : 1) * (0.35 + Math.random() * 0.55), sp = 650 + Math.random() * 650;
        this.parts.push(this.mk(colors, side ? W + 10 : -10, H * 0.78, Math.sin(ang) * sp, -Math.cos(ang) * sp * (0.9 + Math.random() * .5), 520));
      }
    }
    setTimeout(() => { for (let i = 0; i < n * .7; i++) this.parts.push(this.mk(colors, Math.random() * W, -20 - Math.random() * H * .4, (Math.random() - .5) * 80, 40 + Math.random() * 120, 260)); this.loop(); }, 260);
    const list = emoji ? segs(emoji).filter(s => s.trim() && !/^[\u200d\ufe0f]$/.test(s)) : [];
    if (list.length) for (let i = 0; i < (W < 600 ? 16 : 24); i++) {
      this.parts.push({ kind: 'emoji', t: list[i % list.length], x: Math.random() * W, y: -40 - Math.random() * H * .6, vx: (Math.random() - .5) * 40, vy: 80 + Math.random() * 120, g: 140, drag: .995, r: (Math.random() - .5) * .6, vr: (Math.random() - .5) * 1.5, w: Math.random() * 6, wob: 2, sway: 14, s: 24 + Math.random() * 18, life: 5.5 });
    }
    this.loop();
  },
  mk(colors, x, y, vx, vy, g) {
    const k = Math.random();
    return { kind: k < .62 ? 'rect' : k < .9 ? 'circle' : 'rect', x, y, vx, vy, g, drag: .987, r: Math.random() * 6, vr: (Math.random() - .5) * 10, w: Math.random() * 6, wob: 3 + Math.random() * 5, sway: 10 + Math.random() * 18, s: 7 + Math.random() * 7, c: colors[(Math.random() * colors.length) | 0], life: 4.5 + Math.random() * 1.5 };
  },
};

// ===================== FOIL PAINTING =====================
let _noiseTile;
function noiseTile() {
  if (_noiseTile) return _noiseTile;
  const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d'), id = x.createImageData(96, 96);
  for (let i = 0; i < id.data.length; i += 4) { const v = Math.random() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 40 + Math.random() * 60; }
  x.putImageData(id, 0, 0); return (_noiseTile = c);
}
function star4(ctx, x, y, r) { ctx.beginPath(); ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r); ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r); ctx.fill(); }
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function paintFoil(ctx, w, h, foilKey, opts = {}) {
  const F = FOILS[foilKey] || FOILS.silver, R = rng(opts.seed || 7);
  ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  // metallic base
  const g = ctx.createLinearGradient(0, 0, w, h * 1.1);
  F.stops.forEach((c, i) => g.addColorStop(i / (F.stops.length - 1), c));
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  if (F.holo) { // rainbow interference bands
    ctx.globalCompositeOperation = 'soft-light';
    for (let i = 0; i < 3; i++) {
      const hg = ctx.createLinearGradient(w * (R() * .3), 0, w * (0.7 + R() * .3), h);
      ['#ff7ad9', '#7af0ff', '#fff27a', '#a87aff', '#7affb8', '#ff7ad9'].forEach((c, j, a) => hg.addColorStop(j / (a.length - 1), c));
      ctx.globalAlpha = 0.55; ctx.fillStyle = hg; ctx.fillRect(0, 0, w, h);
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
  // soft vertical sheen
  const sh = ctx.createLinearGradient(0, 0, 0, h);
  sh.addColorStop(0, 'rgba(255,255,255,.35)'); sh.addColorStop(.45, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(0,0,0,.12)');
  ctx.fillStyle = sh; ctx.fillRect(0, 0, w, h);
  // brushed-metal streaks
  const k = opts.scale || 1;
  for (let i = 0; i < h / (1.6 * k); i++) {
    const y = R() * h; ctx.strokeStyle = R() > .5 ? `rgba(255,255,255,${.05 + R() * .09})` : `rgba(0,0,0,${.03 + R() * .05})`;
    ctx.lineWidth = (0.5 + R()) * k; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y + (R() - .5) * 8 * k); ctx.stroke();
  }
  // grain
  ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = .55;
  ctx.fillStyle = ctx.createPattern(noiseTile(), 'repeat'); ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  // embossed diamond pattern
  const step = Math.max(26, Math.min(w, h) / 5.5);
  for (let yy = step * .5, row = 0; yy < h + step; yy += step * .75, row++) {
    for (let xx = (row % 2 ? step * .5 : 0); xx < w + step; xx += step) {
      const r = step * .12;
      ctx.fillStyle = 'rgba(255,255,255,.32)'; star4(ctx, xx - k * .8, yy - k * .8, r);
      ctx.fillStyle = 'rgba(0,0,0,.10)'; star4(ctx, xx + k * .8, yy + k * .8, r);
    }
  }
  // label
  if (opts.label) {
    const fs = Math.max(11 * k, Math.min(w / (opts.label.length * .78), h * .13));
    ctx.font = `800 ${fs}px 'Plus Jakarta Sans', system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if ('letterSpacing' in ctx) ctx.letterSpacing = (fs * .18) + 'px';
    const cy = h / 2;
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillText(opts.label, w / 2 - k, cy - k);
    ctx.fillStyle = F.ink; ctx.fillText(opts.label, w / 2 + k * .6, cy + k * .6);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  }
  // glints
  for (let i = 0; i < Math.max(6, (w * h) / (9000 * k * k)); i++) {
    const x = R() * w, y = R() * h, r = (1.5 + R() * 3.5) * k;
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r * 3); rg.addColorStop(0, 'rgba(255,255,255,.75)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg; ctx.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
    ctx.fillStyle = 'rgba(255,255,255,.9)'; star4(ctx, x, y, r);
  }
  // bevelled edge
  ctx.lineWidth = 2 * k; ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.strokeRect(k * 2, k * 2, w - 4 * k, h - 4 * k);
  ctx.lineWidth = 1 * k; ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.strokeRect(k * 4.5, k * 4.5, w - 9 * k, h - 9 * k);
  ctx.restore();
}

// ===================== SCRATCH SURFACE =====================
class ScratchSurface {
  constructor(area, o) {
    this.area = area; this.o = Object.assign({ foil: 'silver', label: 'SCRATCH HERE', threshold: 0.6, seed: 7 }, o);
    this.done = false; this.started = false; this.pct = 0; this.down = false; this.last = null; this.lastCheck = 0; this.lastT = 0;
    const cv = this.cv = document.createElement('canvas'); cv.className = 'sc-foil';
    cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Scratch-off foil. Scratch with your finger or mouse, or press Enter to reveal.');
    area.appendChild(cv);
    this.ctx = cv.getContext('2d', { willReadFrequently: true });
    this.size(true);
    this.bindKeys();
    if ('ResizeObserver' in window) { this.ro = new ResizeObserver(() => this.size(false)); this.ro.observe(area); }
  }
  size(first) {
    const r = this.area.getBoundingClientRect(); if (!r.width || !r.height) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
    if (!first && W === this.cv.width && H === this.cv.height) return;
    let keep = null;
    if (!first && this.started && this.cv.width) { keep = document.createElement('canvas'); keep.width = this.cv.width; keep.height = this.cv.height; keep.getContext('2d').drawImage(this.cv, 0, 0); }
    this.cv.width = W; this.cv.height = H; this.dpr = dpr; this.cssW = r.width; this.cssH = r.height;
    this.paint();
    if (keep) { this.ctx.save(); this.ctx.globalCompositeOperation = 'destination-in'; this.ctx.drawImage(keep, 0, 0, W, H); this.ctx.restore(); }
    this.brush = Math.max(14, Math.min(34, Math.min(r.width, r.height) * 0.095)) * dpr;
  }
  paint() { this.area.classList.add('painted'); paintFoil(this.ctx, this.cv.width, this.cv.height, this.o.foil, { label: this.o.label, seed: this.o.seed, scale: this.dpr || 1 }); }
  repaintIfUntouched() { if (!this.started && !this.done) this.paint(); }
  // Pointer handling lives in bindScratch() so one swipe can cross several panels.
  local(cx, cy) {
    const r = this.cv.getBoundingClientRect();
    const x = (cx - r.left) * (this.cv.width / r.width), y = (cy - r.top) * (this.cv.height / r.height);
    const pad = this.brush * 0.6;
    return { x, y, inside: x > -pad && y > -pad && x < this.cv.width + pad && y < this.cv.height + pad };
  }
  strokeTo(cx, cy) {
    if (this.done) return false;
    const p = this.local(cx, cy);
    if (!p.inside) { this.last = null; return false; }
    if (!this.started) { this.started = true; this.o.onStart && this.o.onStart(); }
    if (this.last) this.line(this.last, p); else this.stamp(p.x, p.y);
    this.last = p; this.dirty = true; return true;
  }
  lift() { this.last = null; if (this.dirty) { this.dirty = false; this.check(); } }
  maybeCheck(now) { if (this.dirty && now - this.lastCheck > 110) { this.lastCheck = now; this.check(); } }
  bindKeys() {
    this.area.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && !this.done) { e.preventDefault(); if (!this.started) { this.started = true; this.o.onStart && this.o.onStart(); } this.complete(); } });
  }
  stamp(x, y) {
    const c = this.ctx, r = this.brush; c.save(); c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000';
    c.beginPath(); c.arc(x, y, r * (0.92 + Math.random() * 0.12), 0, 6.283); c.fill();
    for (let i = 0; i < 3; i++) { const a = Math.random() * 6.283, d = r * (0.75 + Math.random() * 0.35); c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * (0.18 + Math.random() * 0.22), 0, 6.283); c.fill(); }
    c.restore();
  }
  line(a, b) {
    const d = Math.hypot(b.x - a.x, b.y - a.y), step = Math.max(1, this.brush * 0.3), n = Math.ceil(d / step);
    const c = this.ctx; c.save(); c.globalCompositeOperation = 'destination-out'; c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = this.brush * 1.85;
    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); c.restore();
    for (let i = 1; i <= n; i += 2) this.stamp(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n);
  }
  check() {
    if (this.done) return;
    const W = this.cv.width, H = this.cv.height; if (!W || !H) return;
    let data; try { data = this.ctx.getImageData(0, 0, W, H).data; } catch (e) { return; }
    const stride = Math.max(3, Math.round(Math.min(W, H) / 60));
    let clear = 0, total = 0;
    const round = this.o.round, cx = W / 2, cy = H / 2, rr = Math.min(W, H) / 2 - stride;
    for (let y = (stride >> 1); y < H; y += stride) for (let x = (stride >> 1); x < W; x += stride) { if (round && Math.hypot(x - cx, y - cy) > rr) continue; total++; if (data[(y * W + x) * 4 + 3] < 128) clear++; }
    this.pct = clear / total; this.o.onProgress && this.o.onProgress(this.pct);
    if (this.pct >= this.o.threshold) this.complete();
  }
  complete() {
    if (this.done) return; this.done = true; this.down = false; Sound.scratchStop();
    this.cv.classList.add('clear'); this.cv.setAttribute('aria-hidden', 'true');
    this.o.onDone && this.o.onDone();
  }
  reset() { this.done = false; this.started = false; this.pct = 0; this.cv.classList.remove('clear'); this.cv.removeAttribute('aria-hidden'); this.size(true); }
  destroy() { this.ro && this.ro.disconnect(); this.cv.remove(); }
}

// One pointer handler for a card: routes strokes to whichever surface is under the finger/mouse.
function bindScratch(container, surfaces) {
  let down = false, lx = null, ly = null, lt = 0;
  container.style.touchAction = 'none';
  const move = (e) => {
    const evs = (e.getCoalescedEvents && e.getCoalescedEvents().length) ? e.getCoalescedEvents() : [e];
    let hit = null;
    for (const ev of evs) for (const s of surfaces) if (s.strokeTo(ev.clientX, ev.clientY)) hit = s;
    const now = performance.now();
    if (lx != null) Sound.scratchMove(Math.hypot(e.clientX - lx, e.clientY - ly) / Math.max(1, now - lt));
    lx = e.clientX; ly = e.clientY; lt = now;
    if (hit && Math.random() < 0.55) FX.flake(e.clientX, e.clientY, (FOILS[hit.o.foil] || FOILS.silver).flake);
    surfaces.forEach(s => s.maybeCheck(now));
  };
  container.addEventListener('pointerdown', (e) => {
    if (surfaces.every(s => s.done)) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault(); down = true; lx = ly = null;
    try { container.setPointerCapture(e.pointerId); } catch (_) {}
    Sound.scratchStart(); move(e);
  });
  container.addEventListener('pointermove', (e) => { if (down) { e.preventDefault(); move(e); } });
  const up = () => { if (!down) return; down = false; Sound.scratchStop(); surfaces.forEach(s => s.lift()); };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => container.addEventListener(t, up));
}

// ===================== CARD RENDERER =====================
const HAND_SVG = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M19 6.5a3.5 3.5 0 0 1 7 0V21l2-.6a3.4 3.4 0 0 1 4.2 2.4l.1.4 1.9-.4a3.3 3.3 0 0 1 3.9 2.6l1.6-.2a3 3 0 0 1 3.3 3v5.3c0 6.8-5.5 12.3-12.3 12.3h-3.4c-3.6 0-7-1.7-9.2-4.6L10.5 31.6a3.3 3.3 0 0 1 5-4.3L19 31V6.5Z" fill="#fff" stroke="#24152f" stroke-width="2.4" stroke-linejoin="round"/></svg>';
function msgClass(m) { const n = [...m].length; return n <= 14 ? 'xl' : n <= 30 ? 'lg' : 'md'; }
function segs(s) { try { return [...new Intl.Segmenter().segment(s)].map(x => x.segment); } catch (e) { return Array.from(s); } }

// renderCard(root, gift, {preview, onReveal, onStart}) -> controller
function renderCard(root, gift, opt = {}) {
  const d = normalizeGift(gift), T = THEMES[d.th];
  root.innerHTML = '';
  const el = document.createElement('div'); el.className = 'sc';
  el.style.setProperty('--t1', T.t1); el.style.setProperty('--t2', T.t2); el.style.setProperty('--tink', T.ink); el.style.setProperty('--tacc', T.acc);
  const reveal = (emojiCls = '') => `${d.e ? `<div class="sc-emoji ${emojiCls}">${esc(d.e)}</div>` : ''}<div class="sc-msg ${msgClass(d.m)}">${esc(d.m)}</div>${d.sb ? `<div class="sc-sub">${esc(d.sb)}</div>` : ''}`;
  let html = '';
  if (d.f) html += `<div class="sc-from">💌 From ${esc(d.f)}</div>`;
  if (d.hl) html += `<h2 class="sc-headline">${esc(d.hl)}</h2>`;
  html += `<div class="sc-ticket">`;
  if (d.p === 3) {
    const sym = segs(d.e || '⭐')[0] || '⭐';
    html += `<p class="sc-match">Scratch all 3</p><div class="sc-panels">` +
      [0, 1, 2].map(i => `<div class="sc-area" tabindex="0" aria-label="Scratch panel ${i + 1} of 3"><div class="sc-under" aria-hidden="true"><div class="sc-emoji">${esc(sym)}</div></div><div class="sc-sheen"></div>${i === 1 ? `<div class="sc-hint">${HAND_SVG}</div>` : ''}</div>`).join('') +
      `</div><div class="sc-result" aria-live="polite"><span class="sc-wait">✦ Match all three to reveal ✦</span><div class="sc-result-in">${reveal()}</div></div>`;
  } else {
    html += `<div class="sc-area" tabindex="0" aria-label="Scratch-off area"><div class="sc-under" aria-hidden="true">${reveal()}</div><div class="sc-sheen"></div><div class="sc-hint">${HAND_SVG}</div></div>`;
  }
  html += `</div>`;
  if (opt.preview) html += `<div class="sc-watermark" aria-hidden="true"><span>PREVIEW</span></div>`;
  html += `<p class="sc-tip">${d.p === 3 ? 'Scratch each circle with your finger' : 'Scratch the foil with your finger'}</p><button type="button" class="sc-instant">Reveal without scratching</button>`;
  el.innerHTML = html; root.appendChild(el);
  if (opt.preview) { const t = $('.sc-ticket', el), wm = $('.sc-watermark', el); requestAnimationFrame(() => { wm.style.top = t.offsetTop + 'px'; wm.style.height = t.offsetHeight + 'px'; wm.style.bottom = 'auto'; }); }

  const areas = $$('.sc-area', el), tip = $('.sc-tip', el), instant = $('.sc-instant', el);
  let revealed = false, dead = false, instantT;
  const finish = () => {
    if (revealed || dead) return; revealed = true; el.classList.add('done');
    $$('.sc-under', el).forEach(u => u.removeAttribute('aria-hidden'));
    tip.textContent = ''; instant.classList.remove('show'); clearTimeout(instantT);
    Sound.chime(); try { navigator.vibrate && navigator.vibrate([25, 40, 25]); } catch (e) {}
    FX.burst(T.conf, d.e);
    opt.onReveal && opt.onReveal(d);
  };
  const surfaces = areas.map((a, i) => new ScratchSurface(a, {
    foil: d.fo, label: d.p === 3 ? '' : 'SCRATCH HERE', seed: 11 + i * 17, round: d.p === 3,
    onStart: () => { el.classList.add('touched'); opt.onStart && opt.onStart(); },
    onDone: () => {
      $('.sc-under', a).removeAttribute('aria-hidden');
      if (dead) return;
      if (d.p === 3) { a.classList.add('ok'); if (surfaces.every(s => s.done)) setTimeout(finish, 420); else Sound.pop(); }
      else setTimeout(finish, 250);
    },
  }));
  bindScratch($('.sc-ticket', el), surfaces);
  el.classList.add('ready');
  // repaint once web fonts load (foil label), without wiping any scratching
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => surfaces.forEach(s => s.repaintIfUntouched()));
  const armInstant = () => { clearTimeout(instantT); instantT = setTimeout(() => { if (!revealed) instant.classList.add('show'); }, REDUCED ? 0 : 9000); };
  armInstant();
  instant.addEventListener('click', () => { el.classList.add('touched'); surfaces.forEach(s => s.complete()); });
  return {
    el, data: d,
    reset() { revealed = false; el.classList.remove('done', 'touched', 'peek'); $$('.sc-area', el).forEach(a => a.classList.remove('ok')); $$('.sc-under', el).forEach(u => u.setAttribute('aria-hidden', 'true')); surfaces.forEach(s => s.reset()); tip.textContent = d.p === 3 ? 'Scratch each circle with your finger' : 'Scratch the foil with your finger'; instant.classList.remove('show'); armInstant(); },
    revealAll() { surfaces.forEach(s => s.complete()); },
    peek(on) { surfaces.forEach(s => { s.cv.style.opacity = on ? '0' : ''; s.cv.style.pointerEvents = on ? 'none' : ''; }); el.classList.toggle('touched', !!on); el.classList.toggle('peek', !!on); },
    // true once any foil has been scratched or revealed (peeking doesn't count)
    get scratched() { return revealed || surfaces.some(s => s.started || s.done); },
    destroy() { dead = true; clearTimeout(instantT); Sound.scratchStop(); surfaces.forEach(s => s.destroy()); root.innerHTML = ''; },
    surfaces,
  };
}

// Viewer URL for a paid gift
function viewerUrl(g, s) { return BASE_URL + 'view/#g=' + g + (s ? '&s=' + encodeURIComponent(s) : ''); }
