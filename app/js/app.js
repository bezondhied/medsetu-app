/* MedSetu storefront: catalogue, cart, checkout, tracking, partners. Hindi and English. */
(function () {
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const inr = n => '₹' + Math.round(+n || 0).toLocaleString('en-IN');
  const API = window.MS_API, CFG = window.MS_CONFIG || {};
  const LS = 'medsetu_app_v1';

  const st = { lang: 'en', cart: {}, meta: {}, coupon: '', rx: null, user: '', pin: '211001 · Prayagraj', member: { active: false }, delivery: 'Standard', cat: 'All', q: '', sort: 'rel', spec: 'All', orders: [] };
  try { Object.assign(st, JSON.parse(localStorage.getItem(LS) || '{}')); const sl = localStorage.getItem('medsetu_site_lang'); if (sl === 'hi' || sl === 'en') st.lang = sl; } catch (e) { }
  try { const ql = new URLSearchParams(location.search).get('lang'); if (ql === 'hi' || ql === 'en') st.lang = ql; } catch (e) { }
  const save = () => { try { localStorage.setItem('medsetu_site_lang', st.lang); localStorage.setItem(LS, JSON.stringify({ lang: st.lang, cart: st.cart, meta: st.meta, user: st.user, pin: st.pin, plan: st.plan })); } catch (e) { } };
  const t = k => (window.MS_I18N[st.lang] && window.MS_I18N[st.lang][k]) || window.MS_I18N.en[k] || k;
  const nm = x => (st.lang === 'hi' && x.name_hi) ? x.name_hi : x.name;
  const catName = p => (st.lang === 'hi' && p.category_hi) ? p.category_hi : p.category;
  const pk = p => (st.lang === 'hi' && p.pack_hi) ? p.pack_hi : p.pack;
  const errMsg = e => { const m = String(e && e.message || e); const k = m.split(':')[0]; const tx = window.MS_I18N.en['e_' + k] ? t('e_' + k) : t('e_generic'); return k === 'out_of_stock' ? tx + ' ' + m.slice(13) : tx; };
  window.MS = { $, esc, inr, t, st, errMsg, toast, openM, close, save };
  /* Health records vault: kept only on this phone */
  const RK = 'medsetu_records_v1';
  const recs = () => { try { return JSON.parse(localStorage.getItem(RK) || '[]'); } catch (e) { return []; } };
  function saveRec(r) { let a = recs().filter(x => !(x.name === r.name && x.size === r.size)); a.unshift(Object.assign({ id: Date.now(), date: new Date().toISOString() }, r)); a = a.slice(0, 12); for (;;) { try { localStorage.setItem(RK, JSON.stringify(a)); return true; } catch (e) { if (a.length <= 1) return false; a.pop(); } } }
  async function loadPlan() { if (!st.user) { st.member = { active: false }; return; } try { st.member = await API.planStatus(st.user) || { active: false }; } catch (e) { st.member = { active: false }; } }

  function toast(m) { const el = $('#toast'); el.textContent = m; el.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('on'), 2600); }
  function openM(h) { $('#md').innerHTML = '<button class="x" data-close aria-label="Close">×</button>' + h; $('#md').classList.add('on'); $('#ov').classList.add('on'); const f = $('#md').querySelector('input,select,textarea'); f && f.focus(); }
  function close() { $('#drw').classList.remove('on'); $('#md').classList.remove('on'); $('#ov').classList.remove('on'); }
  const ALL = () => { const m = {}; API.cat.products.forEach(p => m[p.id] = Object.assign({ kind: 'med' }, p)); API.cat.labs.forEach(l => m[l.id] = Object.assign({}, l, { kind: 'lab' })); API.cat.doctors.forEach(d => m[d.id] = Object.assign({}, d, { kind: 'doc', price: d.fee, mrp: d.fee })); return m; };
  let IDX = {};

  const icon = (tp, c) => {
    if (tp === 'strip') return `<svg width="96" height="60" viewBox="0 0 96 60"><rect width="96" height="60" rx="10" fill="${c}"/>${[0, 1, 2, 3].map(i => `<circle cx="${16 + i * 21}" cy="20" r="7" fill="#fff"/><circle cx="${16 + i * 21}" cy="42" r="7" fill="#fff"/>`).join('')}</svg>`;
    if (tp === 'bottle') return `<svg width="60" height="84" viewBox="0 0 60 84"><rect x="16" y="0" width="28" height="14" rx="3" fill="#0f273e"/><rect x="6" y="14" width="48" height="70" rx="10" fill="${c}"/><rect x="12" y="34" width="36" height="28" rx="4" fill="#fff"/><path d="M26 48h8M30 44v8" stroke="${c}" stroke-width="3"/></svg>`;
    if (tp === 'tube') return `<svg width="96" height="54" viewBox="0 0 96 54"><path d="M8 6h66l14 21-14 21H8z" fill="${c}"/><rect x="76" y="20" width="18" height="14" rx="3" fill="#0f273e"/><rect x="18" y="18" width="40" height="18" rx="3" fill="#fff"/></svg>`;
    if (tp === 'box') return `<svg width="80" height="76" viewBox="0 0 80 76"><rect y="10" width="80" height="66" rx="8" fill="${c}"/><rect y="10" width="80" height="18" rx="8" fill="#0f273e33"/><circle cx="40" cy="50" r="13" fill="#fff"/></svg>`;
    return `<svg width="70" height="80" viewBox="0 0 70 80"><path d="M35 4C15 30 10 44 10 54a25 25 0 0 0 50 0c0-10-5-24-25-50z" fill="${c}"/></svg>`;
  };
  const offPct = p => Math.round((1 - p.price / p.mrp) * 100);
  // Cheaper generic with the same salt and pack (Truemeds-style substitution)
  const subOf = x => x && x.kind === 'med' && !x.is_generic && x.salt ? API.cat.products.filter(g => g.is_generic && g.salt === x.salt && g.pack === x.pack && g.price < x.price && g.stock > 0).sort((a, b) => a.price - b.price)[0] || null : null;
  const savePct = (x, g) => Math.round((1 - g.price / x.price) * 100);

  /* ---------- views ---------- */
  const VIEWS = ['medicines', 'lab-tests', 'doctors', 'ayurveda', 'care-plan', 'orders', 'records', 'partner', 'chemist', 'admin'];
  const NAVK = { medicines: 'nav_medicines', 'lab-tests': 'nav_labs', doctors: 'nav_doctors', ayurveda: 'nav_ayurveda', 'care-plan': 'nav_plan', orders: 'nav_orders', records: 'nav_records', partner: 'nav_partner', chemist: 'nav_chemist', admin: 'nav_admin' };
  const HIDDEN = ['chemist', 'admin'];
  // Partner app build (MedSetu Partner): opens straight into the chemist app, store hidden
  const PARTNER = !!window.MS_PARTNER; if (PARTNER) document.documentElement.classList.add('partner');
  const view = () => PARTNER ? (location.hash === '#admin' ? 'admin' : 'chemist') : VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'medicines';

  function ctrl(x) {
    const q = st.cart[x.id] || 0;
    if (x.kind === 'med' && !q && x.stock <= 0) return `<button class="btn add" disabled>${t('outOfStock')}</button>`;
    return q ? `<div class="step"><button data-dec="${x.id}" aria-label="−">−</button><b>${q}</b><button data-inc="${x.id}" aria-label="+">+</button></div>` : `<button class="btn add" data-inc="${x.id}">${t('add')}</button>`;
  }
  const card = x => { const g = subOf(x); return `<div class="pc">${x.rx ? '<span class="rx">Rx</span>' : ''}${x.is_generic ? `<span class="gtag">${t('generic')}</span>` : ''}<div class="img" data-info="${x.id}">${icon(x.icon, x.color)}</div><h3 data-info="${x.id}">${esc(nm(x))}</h3><div class="pk">${esc(pk(x))}</div><div class="price"><b>${inr(x.price)}</b><s>${t('mrp')} ${inr(x.mrp)}</s><span class="off">${offPct(x)}% ${t('off')}</span></div>${g ? `<button class="gen" data-info="${x.id}">${t('genericFrom')} ${inr(g.price)} · ${t('save')} ${savePct(x, g)}%</button>` : ''}${ctrl(x)}</div>`; };

  function vMedicines() {
    const P = API.cat.products.map(p => IDX[p.id]);
    const cats = ['All', ...new Set(P.filter(p => p.kind === 'med').map(p => p.category))];
    const q = st.q.toLowerCase();
    let r = P.filter(p => (q ? (p.name + ' ' + (p.name_hi || '') + ' ' + (p.salt || '') + ' ' + p.category).toLowerCase().includes(q) : p.kind === 'med') && (st.cat === 'All' || p.category === st.cat));
    if (st.sort === 'lo') r.sort((a, b) => a.price - b.price); if (st.sort === 'hi') r.sort((a, b) => b.price - a.price); if (st.sort === 'off') r.sort((a, b) => offPct(b) - offPct(a));
    const catLbl = c => c === 'All' ? t('all') : esc(st.lang === 'hi' ? (P.find(p => p.category === c) || {}).category_hi || c : c);
    return `<section class="sec" id="shop"><div class="w"><h2>${q ? '“' + esc(st.q) + '”' : t('shopTitle')}</h2><p class="sub">${t('sample')}</p>
      <div class="cats">${cats.map(c => `<button class="cat${c === st.cat ? ' on' : ''}" data-cat="${esc(c)}">${catLbl(c)}</button>`).join('')}</div>
      <div class="bar"><span class="note">${r.length} ${t('products')}</span><select id="sort" aria-label="Sort">${[['rel', 'sortRel'], ['lo', 'sortLo'], ['hi', 'sortHi'], ['off', 'sortOff']].map(o => `<option value="${o[0]}"${st.sort === o[0] ? ' selected' : ''}>${t(o[1])}</option>`).join('')}</select></div>
      <div class="grid">${r.length ? r.map(card).join('') : `<div class="empty">${t('noMatch')}</div>`}</div>
      <div class="up"><svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#09a696" stroke-width="1.6"><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h4"/></svg>
      <div><h3 style="font-size:20px">${t('haveRx')}</h3><p class="note" style="margin:4px 0 0">${t('haveRxText')}</p>${st.rx ? `<p class="note" style="color:var(--ok);font-weight:700;margin:4px 0 0">${t('attached')}: ${esc(st.rx.name)}</p>` : ''}</div>
      <button class="btn" data-uprx>${t('upload')}</button></div></div></section>`;
  }
  function vLabs() {
    return `<section class="sec"><div class="w"><h2>${t('labTitle')}</h2><p class="sub">${t('labSub')}</p>
      <div class="how">${[1, 2, 3, 4].map(i => `<div><b>${t('how' + i)}</b>${t('how' + i + 's')}</div>`).join('')}</div>
      <div class="lab">${API.cat.labs.map(l => `<div class="lc"><span class="tag">${esc(l.tag)}</span><h3 style="font-size:19px">${esc(nm(l))}</h3><div class="note">${esc(l.params)}</div><ul>${(l.includes || []).map(i => `<li>${esc(i)}</li>`).join('')}</ul><div class="price"><b>${inr(l.price)}</b><s>${inr(l.mrp)}</s><span class="off">${offPct(l)}% ${t('off')}</span></div>${st.cart[l.id] ? `<button class="btn o" data-rm="${l.id}">${t('added')} ✓ ${t('remove')}</button>` : `<button class="btn" data-inc="${l.id}">${t('bookNow')}</button>`}</div>`).join('')}</div></div></section>`;
  }
  function vDoctors() {
    const D = API.cat.doctors, sp = ['All', ...new Set(D.map(d => d.specialty))];
    const spl = s => s === 'All' ? t('all') : esc(st.lang === 'hi' ? (D.find(d => d.specialty === s) || {}).specialty_hi || s : s);
    return `<section class="sec"><div class="w"><h2>${t('docTitle')}</h2><p class="sub">${t('docSub')}</p>
      <div class="cats" style="margin-bottom:16px">${sp.map(s => `<button class="cat${s === st.spec ? ' on' : ''}" data-spec="${esc(s)}">${spl(s)}</button>`).join('')}</div>
      <div class="docs">${D.filter(d => st.spec === 'All' || d.specialty === st.spec).map(d => `<div class="dc"><div class="av" style="background:${esc(d.color)}">${esc(d.name.split(' ').slice(1).map(w => w[0]).join(''))}</div><div><h3 style="font-size:17px">${esc(d.name)}</h3><div class="note">${spl(d.specialty)} · ${esc(d.experience)}</div><div class="note">${esc(d.quals)}</div><div class="note">${t('speaks')}: ${esc(d.languages)}</div><b>${inr(d.fee)}</b> <span class="note">${t('perConsult')}</span></div><button class="btn" data-doc="${d.id}">${t('consultNow')}</button></div>`).join('')}</div></div></section>`;
  }
  const vAyur = () => `<section class="sec"><div class="w"><h2>${t('ayurTitle')}</h2><p class="sub">${t('ayurSub')}</p><div class="grid">${API.cat.products.filter(p => p.kind === 'ayur').map(p => card(IDX[p.id])).join('')}</div></div></section>`;
  const vPlan = () => { const m = st.member || {}; const dt = m.valid_until ? new Date(m.valid_until).toLocaleDateString(st.lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    return `<section class="sec"><div class="w"><div class="plan"><div><h2 style="font-size:clamp(28px,4vw,44px)">${t('planTitle')}</h2><ul>${[1, 2, 3, 4].map(i => `<li>${t('plan' + i)}</li>`).join('')}</ul><p style="opacity:.85;font-size:14px;margin-top:10px">${t('planHow')}</p></div>
      <div style="text-align:center"><div class="pr">₹165</div><p>${t('planFor')}</p>${m.active ? `<p style="font-weight:700">✓ ${t('planMember')}</p><p style="font-size:14px">${t('validTill')} ${esc(dt)}${m.free_consult ? '<br>' + t('freeConsultLeft') : ''}${m.fee_due ? '<br>' + t('planFeeNext') : ''}</p>` : `<button class="btn y" data-plan>${t('joinPlan')}</button>`}</div></div>
      <div class="how" style="margin-top:22px">${[1, 2, 3, 4].map(i => `<div><b>${t('why' + i)}</b>${t('why' + i + 's')}</div>`).join('')}</div></div></section>`; };
  function vOrders() {
    if (!st.user) return `<section class="sec"><div class="w"><h2>${t('ordersTitle')}</h2><p class="sub">${t('ordersSub')}</p><button class="btn" data-login>${t('login')}</button></div></section>`;
    const STG = ['Placed', 'Verified', 'Packed', 'Out for delivery', 'Delivered'];
    const body = st.orders.length ? st.orders.map(o => {
      const bad = o.status === 'Cancelled' || o.status === 'Rx rejected'; const i = bad ? -1 : Math.max(0, STG.indexOf(o.status === 'Rx pending' ? 'Placed' : o.status));
      return `<div class="ord"><div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px"><b>${t('order')} ${esc(o.id)}</b><span class="note">${new Date(o.created_at).toLocaleString(st.lang === 'hi' ? 'hi-IN' : 'en-IN')}</span></div>
        <div class="note">${(o.items || []).map(x => esc(x.name) + ' × ' + x.qty).join(', ')}</div><div style="margin-top:6px"><b>${inr(o.total)}</b> · ${esc(o.payment)} · ${esc(o.city)} ${esc(o.pincode)}${o.delivery_mode === 'Express' ? ` · <span class="pill">${t('express')}</span>` : ''}</div>
        ${o.chemist ? `<div class="note">${t('packedBy')}: ${esc(o.chemist)}</div>` : ''}
        ${bad ? `<p class="err" style="margin-top:8px">${t('st_' + o.status)}</p>` : `<div class="trk">${STG.map((s, k) => `<div class="${k <= i ? 'd' : ''}">${t('st_' + s)}</div>`).join('')}</div>`}
        ${o.status === 'Rx pending' ? `<p class="note">${t('rxChecking')}</p>` : ''}${(o.items || []).some(x => x.kind === 'med' && IDX[x.item_id]) ? `<button class="btn o" style="margin-top:10px" data-reorder="${esc(o.id)}">↻ ${t('orderAgain')}</button>` : ''}</div>`;
    }).join('') : `<div class="empty">${t('noOrders')}</div>`;
    return `<section class="sec"><div class="w"><h2>${t('ordersTitle')}</h2><p class="sub">+91 ${esc(st.user)}</p><div id="ordersList">${body}</div></div></section>`;
  }
  function vRecords() {
    const R = recs(), B = (st.orders || []).flatMap(o => (o.items || []).filter(i => i.kind !== 'med').map(i => ({ o, i })));
    return `<section class="sec"><div class="w"><h2>${t('recTitle')}</h2><p class="sub">${t('recSub')}</p>
      <div class="bar"><span class="note">${R.length} ${t('recCount')}</span><button class="btn" data-addrec>+ ${t('recAdd')}</button></div>
      <div class="recs">${R.length ? R.map(r => `<div class="rec"><div class="rth" data-viewrec="${r.id}">${r.data && r.data.startsWith('data:image') ? `<img src="${r.data}" alt="">` : '📄'}</div><div><b>${esc(r.name)}</b><div class="note">${t(r.type === 'report' ? 'recReport' : 'recRx')} · ${new Date(r.date).toLocaleDateString(st.lang === 'hi' ? 'hi-IN' : 'en-IN')}</div><button class="note" style="color:var(--bad)" data-delrec="${r.id}">${t('remove')}</button></div></div>`).join('') : `<div class="empty">${t('recEmpty')}</div>`}</div>
      <h3 style="margin-top:26px">${t('recBookings')}</h3>${!st.user ? `<p class="note">${t('ordersSub')}</p><button class="btn" data-login>${t('login')}</button>` : B.length ? B.map(({ o, i }) => `<div class="ord"><b>${esc(i.name)}</b><div class="note">${i.kind === 'lab' ? t('homeSample') : t('nav_doctors')} · ${esc(o.id)} · ${t('st_' + o.status)}</div></div>`).join('') : `<p class="note">${t('recNoBookings')}</p>`}</div></section>`;
  }
  function vPartner() {
    const dist = ['Prayagraj', 'Varanasi', 'Pratapgarh', 'Kaushambi', 'Mirzapur', 'Jaunpur', 'Fatehpur'];
    const form = k => `<form class="f" data-partner="${k}"><label>${t(k === 'chemist' ? 'fShop' : 'fName')}<input name="name" required></label><label>${t('fPhone')}<input name="phone" inputmode="numeric" maxlength="10" required></label>
      <div class="two"><label>${t('fPlace')}<input name="place" required></label><label>${t('fDistrict')}<select name="district">${dist.map(d => `<option>${d}</option>`).join('')}</select></label></div>
      <label>${t('fDetails')}<textarea name="details" rows="2"></textarea></label><p class="err"></p><button class="btn">${t('apply')}</button></form>`;
    return `<section class="sec"><div class="w"><h2>${t('partnerTitle')}</h2><p class="sub">${t('partnerSub')}</p><div class="two">
      <div class="card"><h3>${t('chemistCard')}</h3><p class="note">${t('chemistText')}</p>${form('chemist')}</div>
      <div class="card"><h3>${t('doctorCard')}</h3><p class="note">${t('doctorText')}</p>${form('doctor')}</div></div>
      <div class="card" style="margin-top:18px;display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap"><div><h3>${t('chemAppTitle')}</h3><p class="note" style="margin:4px 0 0">${t('chemAppText')}</p></div><a class="btn" href="#chemist">${t('chemAppOpen')}</a></div></div></section>`;
  }

  async function render() {
    const v = view();
    $('#nav').innerHTML = VIEWS.filter(k => PARTNER ? k === v : (!HIDDEN.includes(k) || v === k)).map(k => `<a href="#${k}" class="${k === v ? 'on' : ''}">${t(NAVK[k])}</a>`).join('');
    $('#hero').hidden = !['medicines', 'ayurveda'].includes(v);
    const M = $('#main');
    if (v === 'admin') { M.innerHTML = '<div id="adminRoot"></div>'; window.MS_ADMIN && window.MS_ADMIN.render(); return; }
    if (v === 'chemist') { M.innerHTML = '<div id="chemRoot"></div>'; window.MS_CHEM && window.MS_CHEM.render(); return; }
    if ((v === 'orders' || v === 'records') && st.user) { try { st.orders = await API.track(st.user); } catch (e) { st.orders = []; } }
    M.innerHTML = ({ medicines: vMedicines, 'lab-tests': vLabs, doctors: vDoctors, ayurveda: vAyur, 'care-plan': vPlan, orders: vOrders, records: vRecords, partner: vPartner })[v]();
  }

  function applyLang() {
    document.documentElement.lang = st.lang === 'hi' ? 'hi' : 'en-IN';
    document.querySelectorAll('[data-i18n]').forEach(el => el.textContent = t(el.dataset.i18n));
    document.querySelectorAll('[data-i18n-ph]').forEach(el => el.placeholder = t(el.dataset.i18nPh));
    $('#langBtn').textContent = t('lang');
    $('#userTxt').textContent = st.user ? '+91 ••••' + st.user.slice(-4) : t('login');
    $('#pinTxt').textContent = st.pin;
    $('#helpline').textContent = CFG.SUPPORT_PHONE ? t('helpline') + ' ' + CFG.SUPPORT_PHONE : t('phoneSoon');
    const b = $('#modeBanner'); b.hidden = API.mode !== 'demo'; b.textContent = t('demoBanner');
  }

  /* ---------- cart ---------- */
  function totals() {
    const it = Object.entries(st.cart).map(([id, q]) => IDX[id] && Object.assign({}, IDX[id], { q })).filter(Boolean);
    const mrp = it.reduce((s, x) => s + x.mrp * x.q, 0), sub = it.reduce((s, x) => s + x.price * x.q, 0);
    const c = API.cat.coupons.find(x => x.code === st.coupon); const cd = c && sub >= c.min_order ? Math.min(c.max_off, Math.round(sub * c.pct)) : 0;
    const med = it.some(x => x.kind === 'med'), m = st.member && st.member.active ? st.member : null;
    let pd = 0, pf = 0, del = 0;
    if (m) { const ms = it.filter(x => x.kind === 'med').reduce((s, x) => s + x.price * x.q, 0), ls = it.filter(x => x.kind === 'lab').reduce((s, x) => s + x.price, 0), d = it.find(x => x.kind === 'doc');
      pd = Math.min(500, Math.round(ms * 0.05)) + Math.round(ls * 0.10) + (m.free_consult && d ? d.price : 0); if (m.fee_due) pf = 165; }
    else if (med && sub < (CFG.FREE_DELIVERY_ABOVE || 499)) del = CFG.DELIVERY_FEE || 49;
    const ex = st.delivery === 'Express' && med ? 29 : 0;
    const genSave = it.reduce((s, x) => { const g = subOf(x); return s + (g ? (x.price - g.price) * x.q : 0); }, 0);
    return { it, mrp, sub, cd, pd, pf, del, ex, med, genSave, total: Math.max(0, sub - cd - pd + del + ex + pf), needRx: it.some(x => x.rx) };
  }
  function renderCart() {
    const T = totals(); $('#cnt').textContent = T.it.reduce((s, x) => s + x.q, 0);
    if (!T.it.length) { $('#cartBody').innerHTML = `<div class="empty">${t('emptyCart')}<br><br><button class="btn" data-close>${t('startShopping')}</button></div>`; $('#cartFoot').innerHTML = ''; return; }
    $('#cartBody').innerHTML = T.it.map(x => `<div class="ci"><div><b>${esc(nm(x))}</b><div class="note">${x.kind === 'doc' ? esc((st.meta[x.id] || {}).slot || '') : x.kind === 'lab' ? t('homeSample') : esc(pk(x))}</div>${x.rx ? `<div class="note" style="color:var(--bad)">${t('rxReq')}</div>` : ''}</div>
      <div style="text-align:right"><b>${inr(x.price * x.q)}</b>${x.mrp > x.price ? `<div class="note"><s>${inr(x.mrp * x.q)}</s></div>` : ''}</div>
      ${x.kind === 'med' ? `<div class="step"><button data-dec="${x.id}">−</button><b>${x.q}</b><button data-inc="${x.id}">+</button></div>` : `<button class="note" data-rm="${x.id}" style="text-align:left;color:var(--bad)">${t('remove')}</button>`}
      ${subOf(x) ? `<button class="gen" style="grid-column:1/-1" data-swap="${x.id}">${t('switchGeneric')} · ${t('save')} ${inr((x.price - subOf(x).price) * x.q)}</button>` : ''}</div>`).join('')
      + (T.genSave > 0 ? `<div class="gbox"><b>${t('genBoxTitle')} ${inr(T.genSave)}</b><div class="note">${t('genBoxText')}</div><button class="btn o" data-swapall style="margin-top:8px">${t('switchAll')}</button></div>` : '')
      + (!(st.member && st.member.active) && T.med ? `<a class="gbox" href="#care-plan" data-close style="display:block;text-decoration:none"><b>${t('planNudge')}</b><div class="note">${t('planNudgeText')}</div></a>` : '')
      + `<div class="cp"><input id="cpIn" placeholder="${t('coupon')}" value="${esc(st.coupon)}"><button class="btn o" id="cpBtn">${st.coupon ? t('remove') : t('apply2')}</button></div><p class="note" style="margin-top:-4px">${t('try')}</p>`
      + (T.needRx ? `<p class="note" style="color:${st.rx ? 'var(--ok)' : 'var(--bad)'};font-weight:700">${st.rx ? t('attached') + ': ' + esc(st.rx.name) : t('rxNeeded')}</p>` : '')
      + `<div class="bill"><div><span>${t('itemTotal')}</span><span>${inr(T.mrp)}</span></div><div><span>${t('priceDisc')}</span><span style="color:var(--ok)">−${inr(T.mrp - T.sub)}</span></div>${T.cd ? `<div><span>${t('couponDisc')} ${esc(st.coupon)}</span><span style="color:var(--ok)">−${inr(T.cd)}</span></div>` : ''}${T.pd ? `<div><span>${t('planSave')}</span><span style="color:var(--ok)">−${inr(T.pd)}</span></div>` : ''}<div><span>${t('delivery')}</span><span>${T.del ? inr(T.del) : t('free')}</span></div>${T.ex ? `<div><span>${t('expressFee')}</span><span>${inr(T.ex)}</span></div>` : ''}${T.pf ? `<div><span>${t('planFeeLine')}</span><span>${inr(T.pf)}</span></div>` : ''}<div class="t"><span>${t('toPay')}</span><span>${inr(T.total)}</span></div></div>`;
    $('#cartFoot').innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><div><b style="font-size:20px">${inr(T.total)}</b><div class="note" style="color:var(--ok)">${t('youSave')} ${inr(T.mrp - T.sub + T.cd + T.pd)}</div></div><button class="btn" id="chk">${t('checkout')}</button></div>`;
  }
  function add(id, n) { st.cart[id] = (st.cart[id] || 0) + n; if (st.cart[id] <= 0) { delete st.cart[id]; delete st.meta[id]; } save(); renderCart(); render(); const m = $('#mctl'); if (m && $('#md').classList.contains('on')) m.innerHTML = ctrl(IDX[id]); }

  /* ---------- dialogs ---------- */
  function info(id) {
    const x = IDX[id];
    openM(`<div style="background:var(--pri2);border-radius:14px;display:grid;place-items:center;padding:24px;margin:30px 0 14px">${icon(x.icon, x.color)}</div><h3>${esc(nm(x))}</h3><p class="note">${esc(pk(x))} · ${esc(catName(x))}</p>${x.salt ? `<p><b>${t('composition')}:</b> ${esc(x.salt)}</p>` : ''}${x.rx ? `<p style="color:var(--bad)"><b>${t('rxReq')}</b></p>` : ''}<div class="price" style="margin:10px 0"><b>${inr(x.price)}</b><s>${t('mrp')} ${inr(x.mrp)}</s><span class="off">${offPct(x)}% ${t('off')}</span></div>
      ${x.kind === 'med' ? `<div class="genuine">✓ ${t('genuine')}</div>` : ''}
      ${(g => g ? `<div class="gbox"><b>${t('genAlt')}: ${esc(nm(g))}</b><div class="note">${t('genAltText')} ${inr(g.price)} (${t('save')} ${savePct(x, g)}%)</div><button class="btn o" style="margin-top:8px" data-swapinfo="${x.id}">${st.cart[x.id] ? t('switchGeneric') : t('addGeneric')}</button></div>` : '')(subOf(x))}
      ${x.is_generic ? `<p class="note">${t('genericNote')}</p>` : ''}<p class="note">${t('labelNote')}</p><div id="mctl">${ctrl(x)}</div>`);
  }
  function docBook(id) {
    const d = IDX[id]; const days = [0, 1, 2].map(i => { const x = new Date(); x.setDate(x.getDate() + i); return i === 0 ? t('today') : i === 1 ? t('tomorrow') : x.toLocaleDateString(st.lang === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'short', day: 'numeric', month: 'short' }); });
    openM(`<h3>${t('consultWith')} ${esc(d.name)}</h3><p class="note">${inr(d.fee)}</p><div class="f"><label>${t('mode')}<select id="mode"><option>${t('video')}</option><option>${t('chat')}</option><option>${t('phone')}</option></select></label><label>${t('day')}<select id="day">${days.map(x => `<option>${x}</option>`).join('')}</select></label>
      <div><div style="font-size:14px;font-weight:600;margin-bottom:6px">${t('slot')}</div><div class="slots">${['10:00 AM', '11:30 AM', '2:00 PM', '4:30 PM', '7:00 PM', '8:30 PM'].map((s, i) => `<button class="${i ? '' : 'on'}" data-slot>${s}</button>`).join('')}</div></div>
      <label>${t('concern')}<textarea id="concern" rows="3"></textarea></label></div><button class="btn" style="width:100%" id="docAdd" data-id="${d.id}">${t('addConsult')} · ${inr(d.fee)}</button>`);
  }
  function login(then) {
    openM(`<h3>${t('loginTitle')}</h3><p class="note">${t('loginText')}</p><form class="f" id="lf" data-then="${then || ''}"><label>${t('mobile')}<div style="display:flex;gap:8px"><span class="opt" style="flex:none">+91</span><input id="ph" inputmode="numeric" maxlength="10" required></div></label>
      <label id="otpL" hidden>${t('otp')}<input id="otp" inputmode="numeric" maxlength="4"></label><p class="note">${t('otpDemo')}</p><p class="err" id="lerr"></p><button class="btn" id="lgo">${t('sendOtp')}</button></form>`);
  }
  function setPin() {
    const pop = [['211001', 'Prayagraj'], ['221001', 'Varanasi'], ['230001', 'Pratapgarh'], ['212214', 'Kaushambi'], ['231001', 'Mirzapur'], ['222001', 'Jaunpur'], ['212601', 'Fatehpur']];
    openM(`<h3>${t('pinTitle')}</h3><p class="note">${t('pinLive')}</p><form class="f" id="pf"><label>${t('pinCode')}<input id="pinIn" inputmode="numeric" maxlength="6" required></label><p class="err" id="perr"></p><button class="btn">${t('check')}</button></form><div class="note">${t('popular')}: ${pop.map(c => `<button class="cat" data-pin="${c[0]} · ${c[1]}" style="margin:4px 4px 0 0">${c[1]}</button>`).join('')}</div>`);
  }
  function checkout() {
    if (!st.user) return login('checkout');
    const [pc, city] = st.pin.split(' · '); if (!(pc || '').startsWith('211')) st.delivery = 'Standard'; const T = totals();
    openM(`<h3>${t('coTitle')}</h3><form class="f" id="cf"><div class="two"><label>${t('fName')}<input id="nm" required autocomplete="name"></label><label>${t('mobile')}<input id="mob" value="${esc(st.user)}" inputmode="numeric" maxlength="10" required></label></div>
      <label>${t('address')}<input id="a1" required></label><div class="two"><label>${t('city')}<input id="city" value="${esc(city || '')}" required></label><label>${t('pinCode')}<input id="pc" value="${esc(pc)}" inputmode="numeric" maxlength="6" required></label></div>
      ${T.needRx ? `<label>${t('prescription')} ${st.rx ? `<span style="color:var(--ok)">(${t('attached')}: ${esc(st.rx.name)})</span>` : `<span style="color:var(--bad)">(${t('required')})</span>`}<input type="file" id="rx2" accept="image/*" style="padding:8px;height:auto"></label>` : ''}
      ${T.med ? `<div style="font-size:14px;font-weight:600">${t('deliveryOpt')}</div><label class="opt"><input type="radio" name="dlv" value="Standard" ${st.delivery !== 'Express' ? 'checked' : ''}> ${t('standardDlv')}</label><label class="opt"><input type="radio" name="dlv" value="Express" ${st.delivery === 'Express' ? 'checked' : ''} ${pc && pc.startsWith('211') ? '' : 'disabled'}> ${t('expressDlv')}${pc && pc.startsWith('211') ? '' : ' · ' + t('expressOnly')}</label>` : ''}
      <div style="font-size:14px;font-weight:600">${t('payment')}</div><label class="opt"><input type="radio" name="pay" value="Cash on delivery" checked> ${t('cod')}</label><label class="opt"><input type="radio" name="pay" value="UPI on delivery"> ${t('upi')}</label>
      <p class="note">${t('payNote')}</p><p class="err" id="cerr"></p><button class="btn" style="width:100%" id="placeBtn">${t('placeOrder')} · ${inr(T.total)}</button></form>`);
  }
  // Compress a prescription photo to a small JPEG data URL before upload
  function readRx(file) {
    return new Promise((res, rej) => {
      const fr = new FileReader(); fr.onerror = rej;
      fr.onload = () => { const img = new Image(); img.onerror = () => res({ name: file.name, data: fr.result.slice(0, 1500000) });
        img.onload = () => { const s = Math.min(1, 1100 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res({ name: file.name, data: c.toDataURL('image/jpeg', 0.7) }); };
        img.src = fr.result; };
      fr.readAsDataURL(file);
    });
  }

  /* ---------- events ---------- */
  document.addEventListener('click', async e => {
    const el = e.target.closest('button,[data-info],#ov'); if (!el) return; const d = el.dataset;
    if (el.id === 'ov' || 'close' in d) return close();
    if (d.inc) { const was = st.cart[d.inc]; add(d.inc, 1); if (!was) toast(nm(IDX[d.inc]) + ' ' + t('toastAdded')); }
    else if (d.dec) add(d.dec, -1);
    else if (d.rm) add(d.rm, -99);
    else if (d.info) info(d.info);
    else if (d.cat !== undefined && el.classList.contains('cat') && !d.pin) { st.cat = d.cat; st.q = ''; $('#q').value = ''; render(); }
    else if (d.spec !== undefined) { st.spec = d.spec; render(); }
    else if (d.doc) docBook(d.doc);
    else if ('slot' in d) { el.parentNode.querySelectorAll('button').forEach(b => b.classList.remove('on')); el.classList.add('on'); }
    else if (d.pin) { st.pin = d.pin; save(); applyLang(); close(); toast(d.pin); }
    else if (d.s) { st.q = d.s; st.cat = 'All'; $('#q').value = d.s; $('#sug').style.display = 'none'; location.hash = 'medicines'; render(); toResults(); }
    else if ('uprx' in d || el.id === 'upHero') $('#rxFile').click();
    else if ('plan' in d) { if (!st.user) return login('plan'); try { st.member = await API.joinPlan(st.user); toast(t('planJoined')); } catch (x) { toast(errMsg(x)); } render(); renderCart(); }
    else if (d.swap || d.swapinfo) { const id = d.swap || d.swapinfo, g = subOf(IDX[id]); if (g) { const q = st.cart[id] || 1; delete st.cart[id]; st.cart[g.id] = (st.cart[g.id] || 0) + q; save(); renderCart(); render(); if (d.swapinfo) close(); toast(t('switched')); } }
    else if ('swapall' in d) { Object.keys(st.cart).forEach(id => { const g = subOf(IDX[id]); if (g) { st.cart[g.id] = (st.cart[g.id] || 0) + st.cart[id]; delete st.cart[id]; } }); save(); renderCart(); render(); toast(t('switched')); }
    else if (d.reorder) { const o = st.orders.find(x => x.id === d.reorder); let n = 0; (o.items || []).forEach(i => { const x = IDX[i.item_id]; if (i.kind === 'med' && x && x.stock > 0) { st.cart[x.id] = (st.cart[x.id] || 0) + i.qty; n++; } }); save(); renderCart(); openD(); toast(n ? t('reordered') : t('outOfStock')); }
    else if ('addrec' in d) $('#recFile').click();
    else if (d.viewrec) { const r = recs().find(x => String(x.id) === d.viewrec); if (r) openM(`<h3>${esc(r.name)}</h3>${r.data && r.data.startsWith('data:image') ? `<img src="${r.data}" alt="" style="width:100%;border-radius:12px;margin-top:10px">` : ''}`); }
    else if (d.delrec) { try { localStorage.setItem(RK, JSON.stringify(recs().filter(x => String(x.id) !== d.delrec))); } catch (x) { } render(); }
    else if ('login' in d) login();
    else if (el.id === 'docAdd') { st.meta[d.id] = { slot: $('#md .slots .on').textContent + ', ' + $('#day').value + ' · ' + $('#mode').value, concern: $('#concern').value }; st.cart[d.id] = 1; save(); renderCart(); close(); openD(); }
    else if (el.id === 'cartBtn') { renderCart(); openD(); }
    else if (el.id === 'loginBtn') { if (st.user) { st.user = ''; st.member = { active: false }; save(); applyLang(); renderCart(); render(); } else login(); }
    else if (el.id === 'pinBtn') setPin();
    else if (el.id === 'langBtn') { st.lang = st.lang === 'hi' ? 'en' : 'hi'; save(); applyLang(); render(); renderCart(); }
    else if (el.id === 'cpBtn') { if (st.coupon) { st.coupon = ''; return renderCart(); } const c = $('#cpIn').value.trim().toUpperCase(), cp = API.cat.coupons.find(x => x.code === c), T = totals(); if (!cp) toast(t('invalidCoupon')); else if (T.sub < cp.min_order) toast(t('addMore') + ' ' + inr(cp.min_order - T.sub) + ' ' + t('more')); else { st.coupon = c; toast(t('applied2') + ': ' + cp.label); } renderCart(); }
    else if (el.id === 'chk') { close(); checkout(); }
    else if (el.id === 'installBtn' && window._bip) { window._bip.prompt(); window._bip = null; el.hidden = true; }
  });
  const openD = () => { $('#drw').classList.add('on'); $('#ov').classList.add('on'); };
  document.addEventListener('change', async e => {
    if (e.target.id === 'sort') { st.sort = e.target.value; render(); }
    if (e.target.id === 'rxFile' && e.target.files[0]) { st.rx = await readRx(e.target.files[0]); saveRec({ type: 'rx', name: st.rx.name, size: e.target.files[0].size, data: st.rx.data }); toast(t('toastRx')); render(); renderCart(); e.target.value = ''; }
    if (e.target.id === 'recFile' && e.target.files[0]) { const f = e.target.files[0], r = await readRx(f); toast(saveRec({ type: /report|lab/i.test(f.name) ? 'report' : 'rx', name: f.name, size: f.size, data: r.data }) ? t('recSaved') : t('recFull')); render(); e.target.value = ''; }
    if (e.target.id === 'pc' && $('#placeBtn')) { const ok = /^211/.test(e.target.value.trim()), ex = document.querySelector('input[name=dlv][value=Express]'); if (ex) { ex.disabled = !ok; if (!ok && ex.checked) { ex.checked = false; const sd = document.querySelector('input[name=dlv][value=Standard]'); if (sd) sd.checked = true; st.delivery = 'Standard'; } } const T = totals(); $('#placeBtn').textContent = t('placeOrder') + ' · ' + inr(T.total); }
    if (e.target.name === 'dlv') { st.delivery = e.target.value; const T = totals(); $('#placeBtn').textContent = t('placeOrder') + ' · ' + inr(T.total); renderCart(); }
  });
  document.addEventListener('input', e => { if (e.target.id === 'pc' && $('#placeBtn') && e.target.value.trim().length === 6) e.target.dispatchEvent(new Event('change', { bubbles: true })); });
  document.addEventListener('submit', async e => {
    const f = e.target; if (!['lf', 'pf', 'cf'].includes(f.id) && !f.dataset.partner) return; e.preventDefault();
    if (f.id === 'lf') {
      const ph = $('#ph').value.trim(); if (!/^[6-9]\d{9}$/.test(ph)) return $('#lerr').textContent = t('e_invalid_mobile');
      if ($('#otpL').hidden) { $('#otpL').hidden = false; $('#lgo').textContent = t('verify'); $('#otp').focus(); return; }
      if (!/^\d{4}$/.test($('#otp').value)) return $('#lerr').textContent = t('otp');
      st.user = ph; save(); await loadPlan(); applyLang(); renderCart(); close(); if (f.dataset.then === 'checkout') checkout(); else if (f.dataset.then === 'plan') { const b = document.querySelector('[data-plan]'); render(); if (!st.member.active) setTimeout(() => { const x = document.querySelector('[data-plan]'); x && x.click(); }, 50); } else render();
    }
    if (f.id === 'pf') { const p = $('#pinIn').value.trim(); const a = API.cat.areas.find(x => x.prefix === p.slice(0, 3)); if (!/^[1-9]\d{5}$/.test(p) || !a) return $('#perr').textContent = t('e_area_not_served'); st.pin = p + ' · ' + a.district.split(' / ')[0]; save(); applyLang(); close(); }
    if (f.id === 'cf') {
      const btn = $('#placeBtn'), T = totals(); const rf = $('#rx2'); if (rf && rf.files[0]) st.rx = await readRx(rf.files[0]);
      if (T.needRx && !st.rx) return $('#cerr').textContent = t('e_rx_required');
      btn.disabled = true; btn.innerHTML = '<span class="spin"></span>';
      if (T.needRx && st.rx) saveRec({ type: 'rx', name: st.rx.name, size: st.rx.data.length, data: st.rx.data });
      const payload = { name: $('#nm').value, mobile: $('#mob').value.trim(), address: $('#a1').value, city: $('#city').value, pincode: $('#pc').value.trim(), payment: f.pay.value, coupon: st.coupon, delivery: T.med ? st.delivery : 'Standard',
        rx_name: T.needRx && st.rx ? st.rx.name : null, rx_image: T.needRx && st.rx ? st.rx.data : null, lang: st.lang, source: 'App',
        items: T.it.map(x => ({ id: x.id, kind: x.kind, qty: x.q, meta: st.meta[x.id] || {} })) };
      try {
        const r = await API.placeOrder(payload);
        st.cart = {}; st.meta = {}; st.coupon = ''; st.delivery = 'Standard'; if (T.needRx) st.rx = null; save(); await API.refreshProducts(); await loadPlan(); IDX = ALL(); renderCart(); render();
        const saved = Math.max(0, (+r.mrp_total || 0) - (+r.total || 0) + (+r.delivery_fee || 0) + (+r.plan_fee || 0));
        openM(`<div style="text-align:center;padding:20px 0"><svg width="72" height="72" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#09a696"/><path d="m7 12 3.5 3.5L17 9" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg><h3>${t('placed')}</h3><p>${t('orderId')} <b>${esc(r.id)}</b> · ${inr(r.total)}</p>${saved > 0 ? `<div class="gbox" style="text-align:center"><b>${t('savedLetter')} ${inr(saved)}</b></div>` : ''}${r.chemist ? `<p class="note">${t('packedBy')}: <b>${esc(r.chemist)}</b></p>` : ''}<p class="note">${r.status === 'Rx pending' ? t('rxNext') + ' ' : ''}${r.delivery_mode === 'Express' ? t('etaExpress') : t('eta')}</p><a class="btn" href="#orders" data-close>${t('track')}</a></div>`);
      } catch (er) { $('#cerr').textContent = errMsg(er); btn.disabled = false; btn.textContent = t('placeOrder'); }
    }
    if (f.dataset.partner) {
      const fd = new FormData(f), p = { kind: f.dataset.partner, name: fd.get('name'), phone: String(fd.get('phone')).trim(), place: fd.get('place'), district: fd.get('district'), details: fd.get('details') };
      const er = f.querySelector('.err'); if (!/^[6-9]\d{9}$/.test(p.phone)) return er.textContent = t('e_invalid_mobile');
      try { await API.partnerApply(p); f.innerHTML = `<p style="color:var(--ok);font-weight:700">✓ ${t('applied')}</p>`; } catch (x) { er.textContent = errMsg(x); }
    }
  });
  function toResults() { setTimeout(() => { const g = document.getElementById('shop'); if (g) scrollTo({ top: g.getBoundingClientRect().top + scrollY - document.querySelector('header').offsetHeight - 8, behavior: 'smooth' }); }, 60); }
  const q = $('#q'), sug = $('#sug');
  q.addEventListener('input', () => {
    const v = q.value.trim().toLowerCase(); if (!v) { sug.style.display = 'none'; st.q = ''; if (view() === 'medicines') render(); return; }
    const r = API.cat.products.filter(p => (p.name + ' ' + (p.name_hi || '') + ' ' + (p.salt || '')).toLowerCase().includes(v)).slice(0, 7);
    sug.innerHTML = r.length ? r.map(p => `<button data-s="${esc(p.name)}"><span>${esc(nm(p))}<br><span class="note">${esc(p.salt || catName(p))}</span></span><b>${inr(p.price)}</b></button>`).join('') : `<div class="empty" style="padding:14px">${t('noMatch')}</div>`;
    sug.style.display = 'block';
  });
  q.addEventListener('keydown', e => { if (e.key === 'Enter') { st.q = q.value.trim(); st.cat = 'All'; sug.style.display = 'none'; location.hash = 'medicines'; render(); toResults(); q.blur(); } if (e.key === 'Escape') sug.style.display = 'none'; });
  document.addEventListener('click', e => { if (!e.target.closest('.sbox')) sug.style.display = 'none'; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  addEventListener('hashchange', () => { close(); if (view() !== 'medicines' && st.q) { st.q = ''; q.value = ''; } render(); scrollTo(0, 0); });

  /* PWA install + offline */
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); window._bip = e; $('#installBtn').hidden = false; });
  try { if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { }); } catch (e) { }

  window.MS.rerenderCatalogue = async () => { await API.refreshProducts(); IDX = ALL(); };
  (async () => { await API.init(); IDX = ALL(); await loadPlan(); applyLang(); renderCart(); render(); })();
})();
