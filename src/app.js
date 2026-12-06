(function () {
  'use strict';
  const CUR_KEY = 'strikingscout_currency', TAPE_KEY = 'strikingscout_tape', PREF_SZ = 'strikingscout_pref_size';
  const CURS = ['USD', 'EUR', 'GBP', 'CAD', 'AUD'];
  const SYM = { USD: '$', EUR: '€', GBP: '£', CAD: 'CA$', AUD: 'A$', THB: '฿' };
  const REGIONS = { all: null, usca: ['US', 'CA'], uk: ['GB'], eu: ['EU', 'NL', 'IT', 'ES', 'AT', 'DE', 'FR', 'PL', 'BE', 'PT', 'SE', 'NO', 'CH'], au: ['AU', 'NZ'], th: ['TH'] };
  const USE_MAP = { 'Muay Thai': 'Clinch & Kicks (Muay Thai)', Sparring: 'Partner Sparring', Bag: 'Heavy Bag & Pads', MMA: 'Open-Palm MMA', Boxing: 'All-Around Boxing' };
  const MAT_LABEL = { leather: 'Genuine Leather', microfiber: 'Pro Microfiber', synthetic: 'Synthetic PU', unknown: 'Check shop specs' };
  const MAT_RANK = { leather: 3, microfiber: 3, unknown: 2, synthetic: 1 };
  const MAT_PTS = { leather: 28, microfiber: 26, unknown: 16, synthetic: 12 };
  const rates = (window.__SS_RATES__ && window.__SS_RATES__.rates) || { EUR: 1, USD: 1.058, GBP: 0.832, CAD: 1.482, AUD: 1.628, THB: 36.45 };
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const ga = (el, k) => (el ? el.getAttribute(k) : '');
  const sa = (el, k, v) => { if (el) el.setAttribute(k, String(v)); };
  const jp = (s, d) => { try { return s ? JSON.parse(s) : d; } catch (_) { return d; } };
  const mk = (t, c, tx) => { const e = document.createElement(t); if (c) e.className = c; if (tx != null) e.textContent = tx; return e; };

  let cur = 'USD';
  try { const s = localStorage.getItem(CUR_KEY); if (s && CURS.includes(s)) cur = s; } catch (_) {}

  const conv = (a, f, t) => {
    const n = Number(a); if (!Number.isFinite(n)) return NaN;
    const fc = String(f || 'USD').toUpperCase(), tc = String(t || 'USD').toUpperCase();
    if (fc === tc) return n;
    const rf = fc === 'EUR' ? 1 : Number(rates[fc]), rt = tc === 'EUR' ? 1 : Number(rates[tc]);
    return rf && rt ? (n / rf) * rt : n;
  };

  const fmt = (a, c) => {
    const n = Number(a); if (!Number.isFinite(n)) return '';
    const cd = String(c || 'USD').toUpperCase(), sy = SYM[cd] || cd + ' ';
    return cd === 'THB' ? sy + Math.round(n).toLocaleString('en-US') : sy + (Math.round(n * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };
  const fmtUsd = (u) => fmt(conv(u, 'USD', cur), cur);
  const setPriceAttrs = (el, amt, c) => { sa(el, 'data-price-amount', amt); sa(el, 'data-price-currency', c); };

  function syncPrices() {
    $$('[data-currency-select]').forEach((s) => { if (s.value !== cur) s.value = cur; });
    $$('[data-price-amount][data-price-currency]').forEach((el) => {
      const a = parseFloat(ga(el, 'data-price-amount'));
      if (Number.isFinite(a)) el.textContent = fmt(conv(a, ga(el, 'data-price-currency'), cur), cur);
    });
    $$('[data-native-note]').forEach((el) => {
      const sc = ga(el, 'data-store-currency'), na = parseFloat(ga(el, 'data-native-amount'));
      if (sc && Number.isFinite(na)) el.textContent = sc === cur ? 'Exact checkout currency (' + sc + ')' : 'Checkout in ' + sc + ': ' + fmt(na, sc);
    });
  }

  $$('[data-currency-select]').forEach((sel) => sel.addEventListener('change', (e) => {
    const v = e.target.value;
    if (CURS.includes(v)) { cur = v; try { localStorage.setItem(CUR_KEY, v); } catch (_) {} syncPrices(); applyGridFilters(); renderTapeModal(); }
  }));

  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) return;
    const inp = $('.hero-search input, .search-box input');
    if (inp) { e.preventDefault(); inp.focus(); }
  });

  $$('.swatch-dot[data-swatch-image]').forEach((d) => {
    const src = ga(d, 'data-swatch-image'), img = src ? d.closest('.product-card')?.querySelector('.card-media img') : null;
    if (!img) return;
    const sw = () => { img.removeAttribute('srcset'); img.src = src; };
    d.addEventListener('mouseenter', sw);
    d.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); sw(); });
  });

  const tbody = $('#offers-tbody');
  if (tbody) {
    let sc = 'all', ss = 'all', sr = 'all';
    const mainImg = $('#product-main-image'), defSrc = ga(mainImg, 'data-default-src');
    const stEl = $('#pdp-filter-status'), emptyRow = $('#offers-empty-row');
    const bLbl = $('#best-price-label'), bVal = $('#best-price-value'), bSub = $('#best-price-sub'), bCta = $('#best-price-cta');

    const applyPdp = () => {
      const rows = $$('tr[data-offer-row]', tbody), allow = REGIONS[sr] || null;
      let vis = 0;
      rows.forEach((r) => {
        const hide = () => { r.style.display = 'none'; r.dataset.sortStock = '-1'; };
        if (allow && !allow.includes(ga(r, 'data-store-country'))) return hide();
        const rCur = ga(r, 'data-store-currency');
        let nat = parseFloat(ga(r, 'data-default-native')), maxNat = parseFloat(ga(r, 'data-default-max-native') || nat), usd = parseFloat(ga(r, 'data-default-usd'));
        let stk = ga(r, 'data-default-instock') === '1', szs = ga(r, 'data-default-sizes').split('|').filter(Boolean);
        let otherSzs = ga(r, 'data-default-other-sizes').split('|').filter(Boolean), cLbl = ga(r, 'data-default-color-label') || '', url = ga(r, 'data-default-url');

        if (sc !== 'all' && ss !== 'all') {
          const cell = jp(ga(r, 'data-variant-matrix'), {})[sc]?.[ss];
          if (!cell) return hide();
          nat = maxNat = cell[0]; usd = cell[1]; stk = true; szs = [ss]; otherSzs = []; url = cell[2] || url; cLbl = cell[3] || '';
        } else if (sc !== 'all') {
          const co = jp(ga(r, 'data-color-offers'), []).find((c) => c.colorKey === sc);
          if (!co) return hide();
          nat = co.minPriceNative; maxNat = co.maxPriceNative ?? nat; usd = co.minPriceUsd; stk = Boolean(co.inStock);
          szs = stk ? (co.bestPriceSizes?.length ? co.bestPriceSizes : (co.sizes || [])) : [];
          otherSzs = stk ? (co.sizes || []).filter((z) => !szs.includes(z)) : [];
          url = co.url || url; cLbl = co.colorLabel || '';
        } else if (ss !== 'all') {
          const so = jp(ga(r, 'data-size-offers'), []).find((s) => s.size === ss);
          if (!so) return hide();
          nat = maxNat = so.minPriceNative; usd = so.minPriceUsd; stk = true; szs = [ss]; otherSzs = []; url = so.url || url; cLbl = so.colorLabel || '';
        }

        const hasSpread = stk && maxNat > nat + 0.02;
        r.style.display = ''; vis++;
        Object.assign(r.dataset, { sortUsd: usd, sortStock: stk ? '1' : '0', activeNative: nat, activeMaxNative: maxNat, activeUrl: url, activeSizes: szs.join(', '), activeColor: cLbl });
        r.classList.toggle('is-oos', !stk);
        const fEl = $('[data-row-from]', r), dBtn = $('[data-row-deal]', r), zCell = $('[data-row-sizes]', r);
        if (fEl) fEl.style.display = hasSpread ? '' : 'none';
        setPriceAttrs($('[data-row-price]', r), nat, rCur);
        sa($('[data-native-note]', r), 'data-native-amount', nat);
        if (zCell) {
          zCell.textContent = '';
          if (!stk || !szs.length) zCell.appendChild(mk('span', 'offer-price-native', stk ? 'In stock' : 'Sold out'));
          else {
            const w = mk('div', 'size-tags'); szs.forEach((z) => w.appendChild(mk('span', 'size-tag', z))); zCell.appendChild(w);
            if (otherSzs.length) {
              const nt = mk('div', 'other-sizes-note', '+ ' + otherSzs.join(', '));
              if (hasSpread) { const up = mk('span'); setPriceAttrs(up, maxNat, rCur); nt.append(' (up to ', up, ')'); }
              zCell.appendChild(nt);
            }
          }
        }
        if (dBtn) { dBtn.href = url; dBtn.textContent = stk ? 'View deal →' : 'Out of stock'; dBtn.classList.toggle('oos', !stk); }
      });

      rows.sort((a, b) => (Number(b.dataset.sortStock || 0) - Number(a.dataset.sortStock || 0)) || (Number(a.dataset.sortUsd || 999999) - Number(b.dataset.sortUsd || 999999)));
      rows.forEach((r) => tbody.appendChild(r));
      if (emptyRow) { emptyRow.style.display = vis === 0 ? '' : 'none'; tbody.appendChild(emptyRow); }

      let win = null;
      rows.forEach((r) => {
        r.classList.remove('is-best'); const b = $('[data-best-badge]', r);
        if (r.style.display !== 'none' && r.dataset.sortStock === '1' && !win) { r.classList.add('is-best'); if (b) b.style.display = ''; win = r; }
        else if (b) b.style.display = 'none';
      });

      if (win && bVal && bCta && bLbl) {
        const sn = ga(win, 'data-store-name') || 'Shop', sCur = ga(win, 'data-store-currency') || 'USD';
        const iv = rows.filter((r) => r.style.display !== 'none' && r.dataset.sortStock === '1').length;
        bLbl.textContent = iv >= 2 ? 'Lowest across ' + iv + ' matching shops' : 'In stock at ' + sn;
        setPriceAttrs(bVal, win.dataset.activeNative || ga(win, 'data-default-native'), sCur);
        bCta.href = win.dataset.activeUrl || ga(win, 'data-default-url');
        bCta.textContent = 'Best deal at ' + sn + ' →'; bCta.classList.remove('oos');
        if (bSub) {
          let tx = ga(bSub, 'data-default-sub') || '';
          if (sc !== 'all' || ss !== 'all' || sr !== 'all') {
            const wSzs = win.dataset.activeSizes || '', wSpr = parseFloat(win.dataset.activeMaxNative) > parseFloat(win.dataset.activeNative) + 0.02;
            const pts = [win.dataset.activeColor || '', ss !== 'all' ? ss : (wSzs && !wSzs.includes(',') ? wSzs + ' only' : (wSpr ? wSzs : ''))].filter(Boolean);
            tx = pts.length ? 'This price: ' + pts.join(' · ') : '';
          }
          bSub.textContent = tx; bSub.style.display = tx ? '' : 'none';
        }
      } else if (bLbl && vis === 0) {
        bLbl.textContent = 'No shops match those exact filters';
        if (bSub) bSub.style.display = 'none';
      }

      if (stEl) {
        const pts = [sc !== 'all' ? sc : '', ss !== 'all' ? ss : '', sr !== 'all' ? sr.toUpperCase() : ''].filter(Boolean);
        stEl.textContent = pts.length ? ' · ' + pts.join(' + ') + ' (' + vis + ')' : '';
      }
      syncPrices();
    };

    const bindPdp = (at, cb) => $$(`[${at}]`).forEach((b) => b.addEventListener('click', () => {
      $$(`[${at}]`).forEach((x) => x.classList.remove('active')); b.classList.add('active'); cb(ga(b, at) || 'all', b); applyPdp();
    }));
    bindPdp('data-color-select', (v, b) => { sc = v; if (mainImg) { const nx = v === 'all' ? defSrc : (ga(b, 'data-color-image') || defSrc); if (nx) { mainImg.removeAttribute('srcset'); mainImg.src = nx; } } });
    bindPdp('data-size-select', (v) => { ss = v; });
    bindPdp('data-region-select', (v) => { sr = v; });
    $('#pdp-reset-filters')?.addEventListener('click', () => {
      sc = ss = sr = 'all';
      $$('[data-color-select],[data-size-select],[data-region-select]').forEach((b) => b.classList.toggle('active', (ga(b, 'data-color-select') || ga(b, 'data-size-select') || ga(b, 'data-region-select')) === 'all'));
      applyPdp();
    });
    try {
      const pref = sessionStorage.getItem(PREF_SZ);
      if (pref) {
        sessionStorage.removeItem(PREF_SZ);
        const btn = $$('[data-size-select]').find((b) => ga(b, 'data-size-select') === pref);
        if (btn) { $$('[data-size-select]').forEach((x) => x.classList.remove('active')); btn.classList.add('active'); ss = pref; applyPdp(); }
      }
    } catch (_) {}
  }

  const adv = $('[data-glove-advisor]');
  if (adv) {
    let goal = 'sparring-gloves', wt = 'mid', st = 'velcro';
    const out = $('#advisor-readout'), cta = $('#advisor-cta');
    const syncAdv = () => {
      let sz = '16 oz', msg = '', sTxt = st === 'lace-up' ? ' Lace-Up' : st === 'velcro' ? ' Velcro' : '';
      if (goal === 'mma-gloves') { sz = st === 'lace-up' ? '4 oz' : '7 oz'; msg = sz === '7 oz' ? 'Recommended: 7 oz MMA · Safe sparring & grappling' : 'Recommended: 4 oz MMA · Fight & pad speed'; }
      else if (goal === 'sparring-gloves') { sz = wt === 'light' ? '14 oz' : '16 oz'; msg = 'Recommended: ' + sz + sTxt + ' · Standard sparring spec'; }
      else if (goal === 'bag-gloves') { sz = wt === 'light' ? '10 oz' : wt === 'mid' ? '12 oz' : '14 oz'; msg = 'Recommended: ' + sz + ' · Heavy bag & pad spec'; }
      else if (goal === 'muay-thai-gloves') { sz = wt === 'light' ? '12 oz' : wt === 'mid' ? '14 oz' : '16 oz'; msg = 'Recommended: ' + sz + sTxt + ' · Clinch & kick spec'; }
      else { sz = wt === 'light' ? '12 oz' : wt === 'mid' ? '14 oz' : '16 oz'; msg = 'Recommended: ' + sz + sTxt + ' · All-around gym spec'; }
      if (out) out.textContent = msg;
      if (cta) { const p = new URLSearchParams({ size: sz }); if (goal !== 'mma-gloves' && st !== 'any') p.set('closure', st); p.set('advisor', '1'); cta.href = '/' + goal + '/?' + p.toString(); }
    };
    const bindAdv = (at, fn) => $$(`[${at}]`, adv).forEach((b) => b.addEventListener('click', () => { fn(ga(b, at)); $$(`[${at}]`, adv).forEach((x) => x.classList.remove('active')); b.classList.add('active'); syncAdv(); }));
    bindAdv('data-adv-goal', (v) => { goal = v; }); bindAdv('data-adv-weight', (v) => { wt = v; }); bindAdv('data-adv-setup', (v) => { st = v; });
    syncAdv();
  }

  const fBar = $('[data-filter-bar]'), grid = $('[data-product-grid]'), advBan = $('[data-advisor-banner]');
  const setSel = (s, v) => { if (!s || !v) return; if (!Array.from(s.options).some((o) => o.value === v)) s.appendChild(new Option(v, v)); s.value = v; };

  function applyGridFilters() {
    if (!fBar || !grid) return;
    const q = ($('[data-f-query]', fBar)?.value || '').trim().toLowerCase(), sz = $('[data-f-size]', fBar)?.value || '', cl = $('[data-f-color]', fBar)?.value || '';
    const br = $('[data-f-brand]', fBar)?.value || '', cs = $('[data-f-closure]', fBar)?.value || '', mt = $('[data-f-material]', fBar)?.value || '';
    const mx = parseFloat($('[data-f-maxprice]', fBar)?.value || ''), oc = Boolean($('[data-f-compared]', fBar)?.checked), so = $('[data-f-sort]', fBar)?.value || 'stores';
    const cards = $$('[data-product-card]', grid);
    let shown = 0;
    cards.forEach((c) => {
      let pUsd = parseFloat(ga(c, 'data-def-usd') || ga(c, 'data-price-usd') || '0');
      let pAmt = parseFloat(ga(c, 'data-def-amt') || pUsd), pCur = ga(c, 'data-def-cur') || 'USD';
      let stCnt = parseInt(ga(c, 'data-def-stores') || ga(c, 'data-stores') || '0', 10);
      let isComp = ga(c, 'data-def-compared') || ga(c, 'data-compared') || '0', showFrom = ga(c, 'data-def-from') === '1', hasSz = true;

      if (sz) {
        const hit = jp(ga(c, 'data-size-offers'), {})[sz];
        if (!hit) hasSz = false;
        else { pUsd = hit[0]; stCnt = hit[3]; pAmt = stCnt === 1 ? hit[1] : hit[0]; pCur = stCnt === 1 ? hit[2] : 'USD'; isComp = hit[4] ? '1' : (stCnt >= 2 ? '1' : '0'); showFrom = stCnt >= 2; }
      }
      sa(c, 'data-price-usd', pUsd); sa(c, 'data-stores', stCnt); sa(c, 'data-compared', isComp);
      setPriceAttrs($('.card-price [data-price-amount]', c), pAmt, pCur);
      const frEl = $('.card-price small', c), stBadge = $('.card-stores', c);
      if (frEl) frEl.style.display = showFrom ? '' : 'none';
      if (stBadge) { stBadge.textContent = stCnt >= 2 ? stCnt + ' shops' : stCnt === 1 ? '1 shop' : 'Sold out'; stBadge.classList.toggle('single', stCnt < 2); }

      const cm = ga(c, 'data-material'), pc = conv(pUsd, 'USD', cur);
      const ok = hasSz && (!q || ga(c, 'data-title').includes(q)) && (!oc || isComp === '1') &&
        (!cl || ga(c, 'data-colors').split(',').includes(cl)) && (!br || ga(c, 'data-brand') === br) && (!cs || ga(c, 'data-closure') === cs) &&
        (!mt || (mt === 'synthetic' ? ['synthetic', 'microfiber'].includes(cm) : cm === mt)) && !(Number.isFinite(mx) && mx > 0 && pc > mx);
      c.style.display = ok ? '' : 'none'; if (ok) shown++;
    });
    const gn = (e, k) => parseFloat(ga(e, k)) || 0;
    cards.sort((a, b) => so === 'price-asc' ? gn(a, 'data-price-usd') - gn(b, 'data-price-usd') : so === 'price-desc' ? gn(b, 'data-price-usd') - gn(a, 'data-price-usd') : so === 'saving' ? (gn(b, 'data-compared') - gn(a, 'data-compared')) || (gn(b, 'data-saving') - gn(a, 'data-saving')) : (gn(b, 'data-compared') - gn(a, 'data-compared')) || (gn(b, 'data-stores') - gn(a, 'data-stores')) || (gn(b, 'data-saving') - gn(a, 'data-saving')));
    cards.forEach((c) => grid.appendChild(c));
    const cnt = $('[data-filter-count]', fBar); if (cnt) cnt.textContent = shown === cards.length ? cards.length + ' gloves' : shown + ' / ' + cards.length + ' gloves';
    syncPrices();
  }

  if (grid) {
    grid.addEventListener('click', (e) => {
      if (!e.target.closest('a[href^="/p/"]')) return;
      const szSel = fBar ? $('[data-f-size]', fBar) : null, actSz = szSel ? szSel.value : ga(grid, 'data-preset-size');
      try { if (actSz) sessionStorage.setItem(PREF_SZ, actSz); else sessionStorage.removeItem(PREF_SZ); } catch (_) {}
    });
  }

  if (fBar) {
    $$('input, select', fBar).forEach((el) => { el.addEventListener('input', applyGridFilters); el.addEventListener('change', applyGridFilters); });
    const presetSz = ga(grid, 'data-preset-size');
    try {
      const sp = new URLSearchParams(window.location.search);
      if (sp.toString()) {
        const qi = $('[data-f-query]', fBar); if (qi && sp.get('q')) qi.value = sp.get('q');
        if (presetSz && !sp.get('size')) setSel($('[data-f-size]', fBar), presetSz);
        ['size', 'color', 'brand', 'closure', 'material', 'maxprice', 'sort'].forEach((k) => setSel($(`[data-f-${k}]`, fBar), sp.get(k)));
        const cc = $('[data-f-compared]', fBar); if (cc && sp.get('compared') === '1') cc.checked = true;
        if (advBan && sp.get('advisor') === '1') {
          advBan.classList.add('show');
          $('[data-advisor-reset]', advBan)?.addEventListener('click', () => {
            $$('select', fBar).forEach((s) => { if (!s.hasAttribute('data-f-sort')) s.value = ''; });
            if (qi) qi.value = ''; if (cc) cc.checked = false; advBan.classList.remove('show'); applyGridFilters();
          });
        }
        applyGridFilters();
      } else if (presetSz) setSel($('[data-f-size]', fBar), presetSz);
    } catch (_) {}
  }

  const normItem = (x) => ({
    slug: x.slug, title: x.title || x.slug, brand: x.brand || '', cat: x.cat || 'Boxing',
    usd: Number(x.usd) || 0, saving: Number(x.saving) || 0, stores: parseInt(x.stores, 10) || 0,
    beststore: x.beststore || '', besturl: x.besturl || '/p/' + x.slug + '/',
    instock: x.instock !== false && x.instock !== '0', closure: x.closure || 'velcro',
    material: String(x.material || 'unknown').toLowerCase(), sizes: x.sizes || '', img: x.img || ''
  });

  const getTape = () => { const a = jp(sessionStorage.getItem(TAPE_KEY), []); return Array.isArray(a) ? a.slice(0, 3).map(normItem) : []; };
  const setTape = (a) => { try { sessionStorage.setItem(TAPE_KEY, JSON.stringify(a.slice(0, 3))); } catch (_) {} };
  const cBar = $('#compare-bar'), cChips = $('#compare-chips'), oBtn = $('#btn-open-tape'), tBack = $('#tape-backdrop'), tGrid = $('#tape-grid'), tVerd = $('#tape-verdict');
  const dropSlug = (sl) => { setTape(getTape().filter((x) => x.slug !== sl)); syncTape(); renderTapeModal(); };

  function syncTape() {
    const items = getTape(), slugs = new Set(items.map((x) => x.slug));
    $$('[data-compare-btn]').forEach((b) => { const on = slugs.has(ga(b, 'data-compare-slug')); b.classList.toggle('active', on); b.textContent = on ? '✓ Comparing' : '+ Compare'; });
    if (!cBar || !cChips || !oBtn) return;
    if (!items.length) { cBar.classList.remove('open'); tBack?.classList.remove('open'); return; }
    cBar.classList.add('open'); cChips.textContent = '';
    items.forEach((it) => {
      const ch = mk('span', 'compare-chip'), rm = mk('button', '', '×'); rm.type = 'button'; sa(rm, 'aria-label', 'Remove ' + it.title);
      rm.addEventListener('click', () => dropSlug(it.slug));
      ch.append(mk('span', '', it.title.length > 26 ? it.title.slice(0, 25) + '…' : it.title), rm); cChips.appendChild(ch);
    });
    const wait = items.length < 2;
    if (wait) cChips.appendChild(mk('span', 'compare-hint', 'Pick 1 or 2 more gloves to see which one wins'));
    oBtn.disabled = wait; oBtn.classList.toggle('is-waiting', wait);
    oBtn.textContent = wait ? 'Select 1 more glove' : 'Compare ' + items.length + ' Gloves → See Winner';
  }

  function renderTapeModal() {
    if (!tGrid) return;
    tGrid.textContent = ''; if (tVerd) tVerd.textContent = '';
    const raw = getTape(); if (!raw.length) return;
    const pool = raw.filter((x) => x.instock && x.usd > 0), ref = pool.length ? pool : raw;
    const minUsd = Math.min(...ref.map((x) => x.usd || 9999)), maxUsd = Math.max(...ref.map((x) => x.usd || 0));

    const items = raw.map((it) => {
      const szCnt = it.sizes ? it.sizes.split(',').filter(Boolean).length : 0;
      const pts = Math.round(45 * (minUsd / Math.max(it.usd, 1))) - (it.instock ? 0 : 20) + (MAT_PTS[it.material] || 16) + Math.min(11, it.stores * 2) + Math.min(6, Math.round(szCnt * 1.5)) + Math.min(10, Math.round((it.saving || 0) / 3));
      return { ...it, score: Math.max(42, Math.min(98, pts)), matRank: MAT_RANK[it.material] || 2 };
    });

    const bestVal = [...items].sort((a, b) => b.score - a.score || (Number(b.instock) - Number(a.instock)) || a.usd - b.usd || b.stores - a.stores)[0];
    const chpSlug = [...ref].sort((a, b) => a.usd - b.usd || b.stores - a.stores)[0]?.slug;
    const cheapest = items.find((x) => x.slug === chpSlug) || items[0], multi = items.length >= 2;
    const vCard = (cls, bCls, bTxt, pTxt) => { const c = mk('div', 'verdict-card ' + cls); c.append(mk('div', 'verdict-badge ' + bCls, bTxt), mk('p', '', pTxt)); return c; };

    if (tVerd) {
      if (!multi) {
        tVerd.appendChild(vCard('', 'neutral', 'PICK 1 MORE GLOVE', 'Close this window and click "+ Compare" on another glove to see the head-to-head winner.'));
      } else if (bestVal.slug === cheapest.slug) {
        const rival = items.filter((x) => x.slug !== bestVal.slug).sort((a, b) => b.usd - a.usd)[0], diff = rival ? Math.max(0, rival.usd - bestVal.usd) : 0;
        const mNote = bestVal.material === 'leather' ? 'real leather, ' : bestVal.material === 'microfiber' ? 'pro microfiber, ' : '';
        const sfx = bestVal.stores >= 2 ? ' and in stock at ' + bestVal.stores + ' shops.' : '.';
        const msg = diff >= 0.5 ? bestVal.title + ' wins on both price (' + fmtUsd(bestVal.usd) + ') and specs: ' + mNote + 'saving you ' + fmtUsd(diff) + ' vs ' + rival.title + sfx : bestVal.title + ' takes the win (' + bestVal.score + '/100) at ' + fmtUsd(bestVal.usd) + sfx;
        tVerd.appendChild(vCard('best', 'win', '🏆 CLEAR WINNER · BEST VALUE & CHEAPEST (' + bestVal.score + '/100)', msg));
      } else {
        const vg = mk('div', 'verdict-grid'), diff = Math.max(0, bestVal.usd - cheapest.usd);
        const why = bestVal.material === 'leather' ? 'real leather' : bestVal.material === 'microfiber' ? 'pro microfiber' : 'wider shop stock';
        vg.append(
          vCard('best', 'win', '🏆 OVERALL BEST VALUE (' + bestVal.score + '/100)', bestVal.title + ' wins on value: ' + (MAT_LABEL[bestVal.material] || 'strong build').toLowerCase() + ' at ' + fmtUsd(bestVal.usd) + (bestVal.stores >= 2 ? ', in stock across ' + bestVal.stores + ' shops.' : '.')),
          vCard('cheap', 'cheap', '💰 CHEAPEST RIGHT NOW', 'Tight budget? ' + cheapest.title + ' saves you ' + fmtUsd(diff) + ' upfront (' + fmtUsd(cheapest.usd) + ' vs ' + fmtUsd(bestVal.usd) + '), though ' + bestVal.title + ' gives you ' + why + '.')
        );
        tVerd.appendChild(vg);
      }
    }

    const maxSav = Math.max(...items.map((x) => x.saving)), minSav = Math.min(...items.map((x) => x.saving));
    const maxSt = Math.max(...items.map((x) => x.stores)), minSt = Math.min(...items.map((x) => x.stores));
    const maxMat = Math.max(...items.map((x) => x.matRank)), minMat = Math.min(...items.map((x) => x.matRank));

    items.forEach((it) => {
      const isWin = multi && it.slug === bestVal.slug, isChp = multi && it.slug === cheapest.slug;
      const col = mk('div', 'tape-col' + (isWin ? ' is-winner' : '')), top = mk('div', 'tape-col-top');
      const crown = isWin ? mk('span', 'tape-crown win', '🏆 BEST VALUE · ' + it.score + '/100') : isChp ? mk('span', 'tape-crown cheap', '💰 CHEAPEST · ' + it.score + '/100') : mk('span', 'tape-crown neutral', multi ? 'Score · ' + it.score + '/100' : 'Selected');
      const rm = mk('button', 'tape-remove', 'Remove ×'); rm.type = 'button'; rm.addEventListener('click', () => dropSlug(it.slug));
      top.append(crown, rm); col.appendChild(top);
      if (it.img) { const im = mk('img'); im.src = it.img; im.alt = it.title; col.appendChild(im); }
      if (it.brand) col.appendChild(mk('div', 'card-brand', it.brand));
      const h = mk('a', 'tape-title', it.title); h.href = '/p/' + it.slug + '/'; col.appendChild(h);

      [
        ['Lowest Price', fmtUsd(it.usd), multi && isChp && (maxUsd - it.usd) >= 1 ? '✓ Save ' + fmtUsd(maxUsd - it.usd) : ''],
        ['Biggest Deal', it.saving >= 5 ? 'Up to ' + it.saving + '% off' : 'Regular price', multi && it.saving >= 5 && it.saving === maxSav && minSav < maxSav ? '✓ Best Deal' : ''],
        ['Best Used For', USE_MAP[it.cat] || 'All-Around Boxing', ''],
        ['Shell Material', MAT_LABEL[it.material] || 'Check shop specs', multi && it.matRank === 3 && it.matRank === maxMat && minMat < maxMat ? '✓ Best Material' : ''],
        ['Wrist Closure', it.closure === 'lace-up' ? 'Lace-Up (Max wrist lock)' : 'Velcro (Fast solo strap)', ''],
        ['Shops in Stock', it.stores > 0 ? it.stores + (it.stores === 1 ? ' shop' : ' shops') : 'Sold out', multi && it.stores >= 2 && it.stores === maxSt && minSt < maxSt ? '✓ Most Stock' : ''],
        ['Sizes Available', it.sizes || 'See page', '']
      ].forEach(([k, v, wTag]) => {
        const r = mk('div', 'tape-row' + (wTag ? ' is-win' : '')), vb = mk('div', 'tape-val');
        vb.appendChild(mk('strong', '', v)); if (wTag) vb.appendChild(mk('span', 'tape-win-pill', wTag));
        r.append(mk('span', 'tape-key', k), vb); col.appendChild(r);
      });

      const foot = mk('div', 'tape-foot');
      if (it.instock && it.beststore && /^https?:\/\//i.test(it.besturl)) {
        const dA = mk('a', 'tape-cta ' + (isWin ? 'primary' : 'outline'), 'Best deal at ' + it.beststore + ' →');
        dA.href = it.besturl; dA.target = '_blank'; dA.rel = 'sponsored nofollow noopener'; foot.appendChild(dA);
      } else {
        const fA = mk('a', 'tape-cta outline', 'Check stores →'); fA.href = '/p/' + it.slug + '/'; foot.appendChild(fA);
      }
      const sA = mk('a', 'tape-sublink', it.stores >= 2 ? 'All ' + it.stores + ' store prices →' : 'Full glove breakdown →');
      sA.href = '/p/' + it.slug + '/'; foot.appendChild(sA); col.appendChild(foot); tGrid.appendChild(col);
    });
  }

  const cg = (b, k) => ga(b, 'data-compare-' + k);
  $$('[data-compare-btn]').forEach((b) => b.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    const slug = cg(b, 'slug'), list = getTape();
    if (list.some((x) => x.slug === slug)) setTape(list.filter((x) => x.slug !== slug));
    else {
      if (list.length >= 3) list.shift();
      list.push(normItem({ slug, title: cg(b, 'title'), brand: cg(b, 'brand'), cat: cg(b, 'cat'), usd: cg(b, 'usd'), saving: cg(b, 'saving'), stores: cg(b, 'stores'), beststore: cg(b, 'beststore'), besturl: cg(b, 'besturl'), instock: cg(b, 'instock'), closure: cg(b, 'closure'), material: cg(b, 'material'), sizes: cg(b, 'sizes'), img: cg(b, 'img') }));
      setTape(list);
    }
    syncTape();
  }));
  oBtn?.addEventListener('click', () => { if (!oBtn.disabled) { renderTapeModal(); tBack?.classList.add('open'); } });
  $('#btn-clear-tape')?.addEventListener('click', () => { setTape([]); syncTape(); });
  $('#btn-close-tape')?.addEventListener('click', () => tBack?.classList.remove('open'));
  tBack?.addEventListener('click', (e) => { if (e.target === tBack) tBack.classList.remove('open'); });

  let idxP = null;
  $$('[data-global-search]').forEach((w) => {
    const inp = $('input', w), dd = $('[data-search-dropdown]', w);
    if (!inp || !dd) return;
    const load = () => { if (!idxP) idxP = fetch('/search-index.json').then((r) => (r.ok ? r.json() : [])).catch(() => []); return idxP; };
    const run = async () => {
      const q = inp.value.trim().toLowerCase();
      if (q.length < 2) { dd.classList.remove('open'); dd.textContent = ''; return; }
      const toks = q.split(/\s+/).filter(Boolean), hits = (await load()).filter((it) => toks.every((t) => (it.s || '').includes(t))).slice(0, 8);
      dd.textContent = '';
      if (!hits.length) dd.appendChild(mk('div', 'search-item', 'No matching gloves found.'));
      else hits.forEach((m) => {
        const a = mk('a', 'search-item'); a.href = m.u;
        if (m.i) { const im = mk('img'); im.src = m.i; im.alt = ''; im.loading = 'lazy'; a.appendChild(im); }
        const meta = mk('div', 'search-item-meta');
        meta.append(mk('div', 'search-item-title', m.t), mk('div', 'search-item-sub', m.p != null ? 'From ' + fmtUsd(m.p) + ' · ' + (m.c >= 2 ? m.c + ' shops' : m.c === 1 ? '1 shop' : 'View') : (m.k || 'Collection')));
        a.appendChild(meta); dd.appendChild(a);
      });
      dd.classList.add('open');
    };
    inp.addEventListener('focus', () => { load(); if (inp.value.trim().length >= 2) run(); });
    inp.addEventListener('input', run);
    document.addEventListener('click', (e) => { if (!w.contains(e.target)) dd.classList.remove('open'); });
  });

  syncTape(); syncPrices();
})();
