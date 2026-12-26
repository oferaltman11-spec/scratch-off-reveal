/* Scratch & Tell — creator UI. Needs core.js. Renders into <div id="maker">.
   Template preselect: <body data-template="gender"> or ?t=gender */
(function () {
  const root = document.getElementById('maker');
  if (!root) return;

  const qs = new URLSearchParams(location.search);
  const pageTpl = TEMPLATES[qs.get('t')] ? qs.get('t') : (TEMPLATES[document.body.dataset.template] ? document.body.dataset.template : 'gender');
  const wip = lsGet('scratch_wip', null);
  let data = (wip && wip.t === pageTpl) ? normalizeGift(wip) : fresh(pageTpl, '');
  let card = null, peek = false, lastPaidJSON = null, renderT = null, coverT = null;

  function fresh(t, from) { return normalizeGift(Object.assign({ t, f: from || '' }, TEMPLATES[t].d)); }

  // ---------- markup ----------
  const occ = TEMPLATE_ORDER.map(k => `<button type="button" class="occ" data-t="${k}" aria-pressed="false"><span aria-hidden="true">${TEMPLATES[k].icon}</span>${TEMPLATES[k].label}</button>`).join('');
  const sw = Object.entries(THEMES).map(([k, t]) => `<button type="button" class="sw" data-th="${k}" aria-pressed="false" title="${t.name}" aria-label="${t.name} theme" style="background:linear-gradient(135deg,${t.t1},${t.t2})"></button>`).join('');
  const fo = Object.entries(FOILS).map(([k, f]) => `<button type="button" class="foil-opt" data-fo="${k}" aria-pressed="false"><i style="background:linear-gradient(120deg,${f.stops.join(',')})"></i>${f.name}</button>`).join('');
  root.innerHTML = `
  <div class="mk">
    <div class="mk-occ" aria-label="Choose an occasion">${occ}</div>
    <div class="mk-grid">
      <section class="mk-stage" aria-label="Live preview">
        <div class="mk-stage-inner">
          <span class="mk-badge">Live preview</span>
          <div id="stage"></div>
          <div class="mk-stage-tools">
            <button type="button" class="btn btn-sm btn-reset" id="b-reset" aria-controls="stage" title="Put the foil back on the preview">↺ Reset scratch-off</button>
            <button type="button" class="btn btn-soft btn-sm" id="b-peek" aria-pressed="false">👁 Peek under foil</button>
            <button type="button" class="btn btn-soft btn-sm" id="b-full">⛶ Full preview</button>
          </div>
        </div>
      </section>
      <form class="mk-form" id="mk-form" autocomplete="off" onsubmit="return false">
        <div class="card">
          <div class="ch"><b>1</b> The surprise</div>
          <div class="field"><span class="lbl">Quick picks</span><div class="chips" id="picks"></div></div>
          <div class="field"><label for="f-m">Hidden message <small>under the foil</small></label><input class="inp" id="f-m" maxlength="${LIMITS.m}" required></div>
          <div class="field"><span class="lbl" id="emo-l">Big emoji</span>
            <div class="emoji-row" role="group" aria-labelledby="emo-l"><input class="inp" id="f-e" maxlength="${LIMITS.e}" aria-label="Emoji (type or paste any)"><span id="emos" class="emoji-row"></span></div></div>
          <div class="field"><label for="f-sb">Small line under it <small>optional</small></label><input class="inp" id="f-sb" maxlength="${LIMITS.sb}" placeholder="e.g. Due June 2027"></div>
        </div>
        <div class="card">
          <div class="ch"><b>2</b> Around the card</div>
          <div class="field"><label for="f-hl">Headline above the card</label><input class="inp" id="f-hl" maxlength="${LIMITS.hl}"></div>
          <div class="field"><label for="f-f">From <small>optional</small></label><input class="inp" id="f-f" maxlength="${LIMITS.f}" placeholder="e.g. Sam & Alex"></div>
        </div>
        <div class="card">
          <div class="ch"><b>3</b> The look</div>
          <div class="field"><span class="lbl">Reveal colours <small>only seen after scratching</small></span><div class="swatches" id="sws">${sw}</div></div>
          <div class="field"><span class="lbl">Foil</span><div class="foils" id="fos">${fo}</div></div>
          <div class="field"><span class="lbl">Scratch style</span><div class="seg" id="seg">
            <button type="button" data-p="1" aria-pressed="false">One big card<small>classic reveal</small></button>
            <button type="button" data-p="3" aria-pressed="false">3 circles<small>match-3 lottery style</small></button></div></div>
        </div>
        <div class="card buy" id="buycard">
          <div class="ch">Send it</div>
          <div class="edit-warn" id="editwarn">You've changed the card since paying. Your paid link still shows the earlier version — edits after paying need a new link.</div>
          <div class="price"><strong>${PRICE}</strong><span>per card · one-time</span></div>
          <ul><li>Private link you can text, email or WhatsApp</li><li>Realistic foil, confetti &amp; celebration</li><li>No app or sign-up for them — or you</li><li>Link previews never spoil the surprise</li></ul>
          <div class="buy-actions">
            <button type="button" class="btn btn-primary" id="b-buy">Get my link <small>· ${PRICE}</small></button>
            <button type="button" class="btn btn-ghost" id="b-full2">Preview as recipient</button>
          </div>
          <p class="fine">Free to design and preview · Secure checkout by Stripe</p>
        </div>
        <div class="card mycards" id="mycards" hidden><div class="ch">Your cards on this device</div><ul></ul></div>
      </form>
    </div>
  </div>
  <div class="mbar" id="mbar"><button type="button" class="btn btn-ghost" id="m-prev">Preview</button><button type="button" class="btn btn-primary" id="m-buy">Get my link · ${PRICE}</button></div>
  <div class="modal" id="modal" role="dialog" aria-modal="true" aria-labelledby="mtitle"><div class="dialog" id="dialog"></div></div>
  <div class="pv" id="pv" aria-modal="true" role="dialog" aria-label="Recipient preview"></div>`;

  const stage = $('#stage'), F = id => document.getElementById(id);

  // ---------- form <-> data ----------
  function fillForm() {
    F('f-m').value = data.m; F('f-e').value = data.e; F('f-sb').value = data.sb; F('f-hl').value = data.hl; F('f-f').value = data.f;
    $$('.occ', root).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === data.t)));
    const T = TEMPLATES[data.t];
    F('picks').innerHTML = T.picks.map((p, i) => `<button type="button" class="chip" data-i="${i}">${esc(p.label)}</button>`).join('');
    F('emos').innerHTML = T.emojis.map(e => `<button type="button" class="emo" data-e="${e}" aria-label="Use ${e}">${e}</button>`).join('');
    syncPressed();
  }
  function syncPressed() {
    $$('#sws .sw').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.th === data.th)));
    $$('#fos .foil-opt').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.fo === data.fo)));
    $$('#seg button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.p === data.p)));
    const T = TEMPLATES[data.t];
    $$('#picks .chip').forEach(b => b.classList.toggle('on', T.picks[+b.dataset.i].m === data.m));
    $$('#emos .emo').forEach(b => b.classList.toggle('on', b.dataset.e === data.e));
  }
  function changed(opts = {}) {
    data = normalizeGift(Object.assign({}, data, { m: data.m || '' }));
    lsSet('scratch_wip', data);
    syncPressed();
    F('editwarn').classList.toggle('show', !!lastPaidJSON && JSON.stringify(data) !== lastPaidJSON);
    if (opts.peek !== undefined) setPeek(opts.peek, true);
    if (opts.cover) return resetScratch();            // new card content: foil goes fully back on, right away
    if (opts.skipRender) return;
    clearTimeout(renderT); renderT = setTimeout(renderPreview, opts.now ? 0 : 160);
  }
  function renderPreview() {
    clearTimeout(renderT); renderT = null;
    if (card) card.destroy();
    card = renderCard(stage, data, { preview: true });
    if (peek) card.peek(true);
  }
  // Fully re-cover the live preview (also clears peek). Instant: the foil is painted synchronously.
  function resetScratch() { clearTimeout(coverT); coverT = null; setPeek(false, true); renderPreview(); }
  const isScratched = () => !!(card && card.scratched);
  // Headline / "from" edits are patched in place so they never wipe the foil mid-scratch.
  function patchText(cls, txt, prefix) {
    if (!card) return false;
    const n = $('.' + cls, card.el);
    if (!txt || !n) return false;
    n.textContent = prefix + txt; return true;
  }
  function setPeek(on, silent) {
    peek = on; F('b-peek').setAttribute('aria-pressed', String(on)); F('b-peek').textContent = on ? '✨ Show foil' : '👁 Peek under foil';
    if (!silent && card) { if (on) card.peek(true); else renderPreview(); }
  }

  // Hidden content (message / emoji / small line): once the user has scratched, put the foil back on
  // after they pause typing (debounced so it doesn't flicker on every keystroke).
  const bindHidden = (id, key) => F(id).addEventListener('input', e => {
    data[key] = e.target.value;
    if (isScratched()) { changed({ now: false, skipRender: true }); clearTimeout(renderT); clearTimeout(coverT); coverT = setTimeout(resetScratch, 450); }
    else changed();
  });
  const bindAround = (id, key, cls, prefix) => F(id).addEventListener('input', e => {
    data[key] = e.target.value;
    if (isScratched() && patchText(cls, normalizeGift(data)[key], prefix)) changed({ skipRender: true });
    else changed();
  });
  bindHidden('f-m', 'm'); bindHidden('f-e', 'e'); bindHidden('f-sb', 'sb');
  bindAround('f-hl', 'hl', 'sc-headline', ''); bindAround('f-f', 'f', 'sc-from', '💌 From ');
  F('f-m').addEventListener('blur', () => { if (!F('f-m').value.trim()) { F('f-m').value = data.m; } });

  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.classList.contains('occ')) { data = fresh(b.dataset.t, data.f); fillForm(); changed({ cover: true }); b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: REDUCED ? 'auto' : 'smooth' }); }
    else if (b.classList.contains('chip')) { const p = TEMPLATES[data.t].picks[+b.dataset.i]; ['m', 'e', 'th', 'sb', 'hl'].forEach(k => { if (p[k] !== undefined) data[k] = p[k]; }); fillForm(); changed({ cover: true }); }
    else if (b.classList.contains('emo')) { const was = data.e; data.e = b.dataset.e; F('f-e').value = data.e; changed(isScratched() || was !== data.e ? { cover: true } : {}); }
    else if (b.dataset.th) {
      data.th = b.dataset.th;
      if (isScratched()) { const T = THEMES[data.th]; [['--t1', T.t1], ['--t2', T.t2], ['--tink', T.ink], ['--tacc', T.acc]].forEach(([k, v]) => card.el.style.setProperty(k, v)); changed({ skipRender: true }); }  // recolour in place, keep the scratching
      else changed({ peek: true });  // nothing scratched yet: peek so the new colours are visible
    }
    else if (b.dataset.fo) { data.fo = b.dataset.fo; changed({ cover: true }); }
    else if (b.dataset.p) { data.p = +b.dataset.p; changed({ cover: true }); }
  });
  F('b-reset').addEventListener('click', () => { resetScratch(); F('stage').classList.remove('reset-pop'); void F('stage').offsetWidth; F('stage').classList.add('reset-pop'); });
  F('b-peek').addEventListener('click', () => setPeek(!peek));
  [F('b-full'), F('b-full2'), F('m-prev')].forEach(b => b.addEventListener('click', openFullPreview));
  [F('b-buy'), F('m-buy')].forEach(b => b.addEventListener('click', buy));

  // ---------- full-screen recipient preview (the real viewer in an iframe) ----------
  async function openFullPreview() {
    if (renderT || coverT) resetScratch();          // flush pending edits so preview & full screen match
    let g; try { g = await encodeGift(normalizeGift(data)); } catch (e) { toast('Please update your browser to preview cards.'); return; }
    const pv = F('pv');
    pv.innerHTML = `<iframe title="Recipient preview" src="${BASE_URL}view/?preview=1#g=${g}" allow="autoplay"></iframe>`;
    pv.classList.add('open'); document.documentElement.style.overflow = 'hidden';
  }
  function closeFullPreview() { const pv = F('pv'); pv.classList.remove('open'); pv.innerHTML = ''; document.documentElement.style.overflow = ''; }
  addEventListener('message', (e) => {
    if (e.origin !== location.origin) return;
    if (e.data === 'scratch:close') closeFullPreview();
    if (e.data === 'scratch:buy') { closeFullPreview(); buy(); }
  });

  // ---------- modal ----------
  let lastFocus = null;
  function modal(html) {
    const m = F('modal'); F('dialog').innerHTML = `<button type="button" class="x" aria-label="Close" data-close>×</button>` + html;
    if (!m.classList.contains('open')) lastFocus = document.activeElement;
    m.classList.add('open'); setTimeout(() => { const f = $('[data-focus]', m) || $('.x', m); f && f.focus(); }, 30);
  }
  function closeModal() { F('modal').classList.remove('open'); lastFocus && lastFocus.focus && lastFocus.focus(); }
  F('modal').addEventListener('click', e => { if (e.target.id === 'modal' || e.target.closest('[data-close]')) closeModal(); });
  addEventListener('keydown', e => { if (e.key === 'Escape') { if (F('pv').classList.contains('open')) closeFullPreview(); else if (F('modal').classList.contains('open')) closeModal(); } });

  // ---------- pay ----------
  async function buy() {
    if (!data.m.trim()) { toast('Add a hidden message first'); F('f-m').focus(); return; }
    let clean, g, h;
    try { clean = normalizeGift(data); g = await encodeGift(clean); h = await hash16(g); }
    catch (e) { toast('Your browser is too old to create cards. Please update it and try again.'); return; }
    const drafts = lsGet('scratch_drafts', []).filter(x => x.h !== h);
    drafts.unshift({ d: clean, g, h, ts: Date.now() }); lsSet('scratch_drafts', drafts.slice(0, 6));
    if (isMockPay()) { handleReturn('cs_test_mock_' + Math.random().toString(36).slice(2, 12)); return; }
    if (!LINKS.gift || LINKS.gift.startsWith('TODO')) { toast('Checkout opens soon! Your card is saved on this device.'); return; }
    location.href = LINKS.gift + (LINKS.gift.includes('?') ? '&' : '?') + 'client_reference_id=' + h;
  }

  async function handleReturn(sid) {
    const drafts = lsGet('scratch_drafts', []);
    modal(`<div class="spinner" aria-hidden="true"></div><h3 id="mtitle">Confirming your payment…</h3><p>Hang tight, this takes a second.</p>`);
    if (!drafts.length) {
      modal(`<div class="big" aria-hidden="true">🧐</div><h3 id="mtitle">We couldn't find your card</h3><p>Thanks for your purchase! Your card design is saved in the browser you made it in. Please open this site in that same browser, or email <a href="mailto:${SUPPORT_EMAIL}?subject=Scratch%20card%20link">${SUPPORT_EMAIL}</a> with your receipt and we'll sort it out quickly.</p>`);
      return;
    }
    let networkFail = false;
    for (const dr of drafts) {
      try { const r = await checkGift(sid, dr.h); if (r.valid) return paid(dr, sid, false); }
      catch (e) { networkFail = true; break; }
    }
    if (networkFail) return paid(drafts[0], sid, true); // the viewer re-checks later; never strand a paying customer
    modal(`<div class="big" aria-hidden="true">🤔</div><h3 id="mtitle">We couldn't confirm that payment</h3><p>If you were charged, don't worry — tap retry, or email <a href="mailto:${SUPPORT_EMAIL}?subject=Scratch%20card%20payment">${SUPPORT_EMAIL}</a> with your receipt.</p><div class="share-grid"><button class="btn btn-primary wide" id="m-retry" data-focus>Try again</button></div>`);
    F('m-retry').addEventListener('click', () => handleReturn(sid));
  }

  function paid(dr, sid, unverified) {
    data = normalizeGift(dr.d); lsSet('scratch_wip', data); fillForm(); setPeek(false, true); renderPreview();
    lastPaidJSON = JSON.stringify(data); F('editwarn').classList.remove('show');
    lsSet('scratch_drafts', lsGet('scratch_drafts', []).filter(x => x.h !== dr.h));
    const url = viewerUrl(dr.g, sid);
    const cards = lsGet('scratch_cards', []).filter(c => c.h !== dr.h);
    cards.unshift({ h: dr.h, url, m: data.m, e: data.e, ts: Date.now() }); lsSet('scratch_cards', cards.slice(0, 30));
    renderMyCards(); showShare(url, unverified);
  }

  function showShare(url, unverified) {
    const text = 'I made you something 💌 Scratch it to reveal:';
    modal(`<div class="big" aria-hidden="true">🎉</div><h3 id="mtitle">Your card is ready!</h3>
      <p>Text this private link. The surprise stays hidden until they scratch it.</p>
      <div class="linkbox"><input id="m-url" readonly value="${esc(url)}" aria-label="Your card link"><button class="btn btn-primary btn-sm" id="m-copy" data-focus>Copy</button></div>
      <div class="share-grid">
        ${navigator.share ? `<button class="btn btn-ghost wide" id="m-share">📤 Share…</button>` : ''}
        <a class="btn btn-ghost" href="sms:?&body=${encodeURIComponent(text + ' ' + url)}">💬 Text it</a>
        <a class="btn btn-ghost" href="https://wa.me/?text=${encodeURIComponent(text + ' ' + url)}" target="_blank" rel="noopener">WhatsApp</a>
        <a class="btn btn-soft wide" href="${esc(url)}" target="_blank" rel="noopener">👀 Open as recipient</a>
      </div>
      <p class="tiny">Link previews never spoil the surprise. Edits after paying need a new link.${unverified ? ' (We couldn’t reach our server to double-check the payment just now; the link will confirm itself when opened.)' : ''}</p>`);
    F('m-url').addEventListener('focus', e => e.target.select());
    F('m-copy').addEventListener('click', () => copy(url, F('m-copy')));
    const s = F('m-share'); if (s) s.addEventListener('click', () => navigator.share({ title: 'A scratch-off card for you', text, url }).catch(() => {}));
  }
  async function copy(url, btn) {
    try { await navigator.clipboard.writeText(url); } catch (e) { const i = F('m-url'); if (i) { i.select(); document.execCommand && document.execCommand('copy'); } }
    if (btn) { btn.textContent = 'Copied!'; setTimeout(() => (btn.textContent = 'Copy'), 1600); } else toast('Link copied');
  }

  function renderMyCards() {
    const cards = lsGet('scratch_cards', []), box = F('mycards');
    box.hidden = !cards.length; if (!cards.length) return;
    $('ul', box).innerHTML = cards.slice(0, 8).map((c, i) => `<li><span>${esc(c.e || '🎁')} ${esc(c.m)}</span><span style="display:flex;gap:6px;flex:none"><button type="button" class="btn btn-soft btn-sm" data-copy="${i}">Copy link</button><a class="btn btn-soft btn-sm" href="${esc(c.url)}" target="_blank" rel="noopener">Open</a></span></li>`).join('');
  }
  F('mycards').addEventListener('click', e => { const b = e.target.closest('[data-copy]'); if (!b) return; const c = lsGet('scratch_cards', [])[+b.dataset.copy]; if (c) copy(c.url, null); });

  // ---------- mobile sticky bar ----------
  document.body.classList.add('has-bar');
  if ('IntersectionObserver' in window) {
    const vis = { buy: false, stage: true };
    const upd = () => F('mbar').classList.toggle('show', !vis.buy && !vis.stage);
    const io = new IntersectionObserver(es => { es.forEach(en => { vis[en.target.id === 'buycard' ? 'buy' : 'stage'] = en.isIntersecting; }); upd(); }, { threshold: 0.15 });
    io.observe(F('buycard')); io.observe($('.mk-stage', root));
  } else F('mbar').classList.add('show');

  // ---------- go ----------
  fillForm(); renderPreview(); renderMyCards();
  const sid = qs.get('session_id');
  if (sid) {
    const clean = new URL(location.href); clean.searchParams.delete('session_id');
    history.replaceState(null, '', clean.pathname + clean.search + clean.hash);
    handleReturn(sid);
  }
})();
