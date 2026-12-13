/* MedSetu chemist app: partner chemists see orders routed to them, pack and deliver them, and request wholesale stock. Hindi and English. */
window.MS_CHEM = (function () {
  const API = window.MS_API;
  let S = null; try { S = JSON.parse(localStorage.getItem('medsetu_chemist') || 'null'); } catch (e) { }
  const M = () => window.MS; const $ = s => document.querySelector(s);
  const when = d => new Date(d).toLocaleString(M().st.lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const NEXT = { Placed: ['Packed', 'ch_pack'], Verified: ['Packed', 'ch_pack'], Packed: ['Out for delivery', 'ch_out'], 'Out for delivery': ['Delivered', 'ch_done'] };

  async function guard(fn) {
    try { return await fn(); } catch (e) {
      if (String(e.message || e).startsWith('not_authorised')) { S = null; localStorage.removeItem('medsetu_chemist'); render(); }
      M().toast(M().errMsg(e)); return null;
    }
  }
  function loginView() {
    const t = M().t;
    return `<section class="sec"><div class="w"><div class="pnl" style="max-width:440px;margin:0 auto"><h3>${t('ch_login')}</h3><p class="note">${t('ch_loginText')}${API.mode === 'demo' ? '<br>' + t('ch_demo') : ''}</p>
      <form class="f" id="chForm"><label>${t('ch_id')}<input id="chId" autocomplete="username" placeholder="C10104" required></label><label>${t('ch_pin')}<input id="chPin" type="password" inputmode="numeric" maxlength="6" autocomplete="current-password" required></label><p class="err" id="chErr"></p><button class="btn">${t('ch_signin')}</button></form></div></div></section>`;
  }
  async function render() {
    const root = $('#chemRoot'); if (!root) return;
    if (!S) { root.innerHTML = loginView(); return; }
    const { t, esc, inr } = M();
    root.innerHTML = `<section class="sec"><div class="w"><div class="empty"><span class="spin" style="border-color:#09a69655;border-top-color:#09a696"></span></div></div></section>`;
    const H = await guard(() => API.chemist.home(S.token)); if (!H) return;
    const open = H.orders.filter(o => o.status !== 'Delivered' && o.status !== 'Cancelled' && o.status !== 'Rx rejected');
    const done = H.orders.filter(o => o.status === 'Delivered');
    const st = s => t('st_' + s) !== 'st_' + s ? t('st_' + s) : s;
    root.innerHTML = `<section class="sec"><div class="w">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap"><div><h2>${esc(H.chemist.name)}</h2><p class="sub">${esc(H.chemist.village)}, ${esc(H.chemist.district)} · ${esc(H.chemist.id)}</p></div><button class="btn o" data-chout>${t('ch_logout')}</button></div>
      <div class="kpis"><div class="kpi"><b>${open.length}</b><span>${t('ch_open')}</span></div><div class="kpi"><b>${done.length}</b><span>${t('ch_today')}</span></div><div class="kpi"><b>${inr(H.month_purchases)}</b><span>${t('ch_month')}</span></div><div class="kpi"><b>${inr(H.chemist.credit_limit)}</b><span>${t('ch_credit')}</span></div></div>
      <h3 style="margin:18px 0 8px">${t('ch_orders')}</h3>
      ${H.orders.length ? H.orders.map(o => `<div class="ord"><div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px"><b>${esc(o.id)} · ${esc(o.name)}</b><span><span class="pill${o.status === 'Rx pending' ? ' w' : ''}">${esc(st(o.status))}</span>${o.delivery_mode === 'Express' ? ` <span class="pill r">${t('express')}</span>` : ''}</span></div>
        <div class="note">${esc(o.address)} ${esc(o.pincode)} · ${esc(o.mobile)} · ${when(o.created_at)}</div>
        <div style="margin:6px 0">${(o.items || []).map(i => esc(i.name) + ' × ' + i.qty + (i.rx ? ' <span class="pill r">Rx</span>' : '')).join('<br>')}</div>
        <div><b>${inr(o.total)}</b> · ${esc(o.payment)}</div>
        ${o.status === 'Rx pending' ? `<p class="note" style="color:#9a6700">${t('ch_rxwait')}</p>` : ''}
        <div class="chq">${NEXT[o.status] ? `<button class="btn" data-chnext="${esc(o.id)}" data-to="${NEXT[o.status][0]}">${t(NEXT[o.status][1])}</button>` : ''}${['Rx pending', 'Placed', 'Verified'].includes(o.status) ? `<button class="btn o" data-chdecline="${esc(o.id)}">${t('ch_decline')}</button>` : ''}</div></div>`).join('') : `<div class="pnl empty">${t('ch_none')}</div>`}
      <div class="pnl" style="margin-top:18px"><h3>${t('ch_stock')}</h3><p class="note">${t('ch_stockText')}</p><form class="f" id="chStock"><textarea id="chItems" rows="3" placeholder="${esc(t('ch_stockPh'))}" required></textarea><button class="btn">${t('ch_send')}</button></form>
        ${H.requests.length ? `<h3 style="margin-top:14px;font-size:17px">${t('ch_reqs')}</h3>${H.requests.map(r => `<div style="display:flex;justify-content:space-between;gap:10px;border-top:1px solid var(--line);padding:8px 0;font-size:14px"><span>${esc(r.items)}<br><span class="note">${when(r.created_at)}</span></span><span class="pill${r.status === 'Requested' ? ' w' : r.status === 'Cancelled' ? ' r' : ''}">${esc(r.status)}</span></div>`).join('')}` : ''}</div>
      </div></section>`;
  }
  document.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || !S || !document.getElementById('chemRoot')) return; const d = b.dataset;
    if ('chout' in d) { S = null; localStorage.removeItem('medsetu_chemist'); return render(); }
    if (d.chnext) { b.disabled = true; if (await guard(() => API.chemist.setStatus(S.token, d.chnext, d.to))) { M().toast(d.chnext + ': ' + M().t('st_' + d.to)); } render(); }
    if (d.chdecline) { b.disabled = true; const r = await guard(() => API.chemist.decline(S.token, d.chdecline)); if (r) M().toast(M().t('ch_moved') + ': ' + r.moved_to); render(); }
  });
  document.addEventListener('submit', async e => {
    const f = e.target;
    if (f.id === 'chForm') {
      e.preventDefault();
      try { S = await API.chemist.login($('#chId').value, $('#chPin').value); localStorage.setItem('medsetu_chemist', JSON.stringify(S)); render(); }
      catch (x) { $('#chErr').textContent = M().errMsg(x); }
    }
    if (f.id === 'chStock') { e.preventDefault(); if (await guard(() => API.chemist.request(S.token, $('#chItems').value))) { M().toast(M().t('ch_sent')); render(); } }
  });
  return { render };
})();
