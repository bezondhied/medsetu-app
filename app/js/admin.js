/* MedSetu back office: dashboard, orders, prescription checks, inventory, chemists, partner requests */
window.MS_ADMIN = (function () {
  const API = window.MS_API;
  let tab = 'dash';
  let S = null; try { S = JSON.parse(sessionStorage.getItem('medsetu_staff') || 'null'); } catch (e) { }
  const M = () => window.MS; const $ = s => document.querySelector(s);
  const STG = ['Placed', 'Verified', 'Packed', 'Out for delivery', 'Delivered', 'Cancelled'];
  const pill = s => `<span class="pill ${['Rx pending', 'Onboarding', 'New'].includes(s) ? 'w' : ['Cancelled', 'Rx rejected', 'Rejected', 'Paused'].includes(s) ? 'r' : ''}">${M().esc(s)}</span>`;
  const when = d => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  async function guard(fn) {
    try { return await fn(); } catch (e) {
      const m = String(e.message || e);
      if (m.startsWith('not_authorised')) { S = null; sessionStorage.removeItem('medsetu_staff'); render(); }
      M().toast(M().errMsg(e)); return null;
    }
  }
  function loginView() {
    return `<section class="sec"><div class="w"><div class="pnl" style="max-width:440px;margin:0 auto"><h3>MedSetu staff login</h3>
      <p class="note">Back office for pharmacists, operations and distribution.${API.mode === 'demo' ? ' Demo: admin@medsetu.in / MedSetu@2026' : ''}</p>
      <form class="f" id="admForm"><label>Email<input id="aEmail" type="email" autocomplete="username" required></label><label>Password<input id="aPw" type="password" autocomplete="current-password" required></label><p class="err" id="aErr"></p><button class="btn">Sign in</button></form></div></div></section>`;
  }
  async function render() {
    const root = $('#adminRoot'); if (!root) return;
    if (!S) { root.innerHTML = loginView(); return; }
    root.innerHTML = `<section class="sec"><div class="w"><div class="adm"><aside class="side" id="admNav"></aside><div id="admBody"><div class="empty"><span class="spin" style="border-color:#09a69655;border-top-color:#09a696"></span></div></div></div></div></section>`;
    const dash = await guard(() => API.admin.dashboard(S.token)); if (!dash) return;
    const tabs = [['dash', 'Dashboard'], ['orders', 'Orders'], ['rx', 'Rx verification', dash.rx_pending], ['inv', 'Inventory', dash.low_stock], ['chem', 'Partner chemists'], ['apps', 'Partner requests'], ['book', 'Lab and consult bookings']];
    $('#admNav').innerHTML = `<div class="who">${M().esc(S.name)} · ${M().esc(S.role)}</div>` + tabs.map(x => `<button data-atab="${x[0]}" class="${tab === x[0] ? 'on' : ''}">${x[1]}${x[2] ? `<span class="bdg">${x[2]}</span>` : ''}</button>`).join('') + '<button data-alogout style="margin-top:10px;opacity:.8">Log out</button>';
    const B = $('#admBody'), esc = M().esc, inr = M().inr;
    if (tab === 'dash') {
      const mx = Math.max(1, ...dash.by_day.map(d => d.n)), cm = Math.max(1, ...dash.by_city.map(c => c.n));
      B.innerHTML = `<h2 style="font-size:28px">Operations dashboard</h2><p class="note" style="margin:4px 0 14px">${API.mode === 'live' ? 'Live data' : 'Demo data on this device'} · Prayagraj cluster</p>
        <div class="kpis"><div class="kpi"><b>${dash.orders_24h}</b><span>Orders in last 24 hours</span></div><div class="kpi"><b>${inr(dash.value_open)}</b><span>Value of open orders</span></div><div class="kpi"><b style="color:${dash.rx_pending ? '#9a6700' : 'inherit'}">${dash.rx_pending}</b><span>Prescriptions to verify</span></div><div class="kpi"><b>${dash.chemists_active}</b><span>Active partner chemists</span></div></div>
        <div class="two"><div class="pnl"><h3>Orders, last 7 days</h3><div class="bars">${dash.by_day.map(d => `<div><b style="color:var(--ink)">${d.n}</b><i style="height:${Math.max(3, d.n / mx * 100)}%"></i>${esc(d.day)}</div>`).join('')}</div></div>
        <div class="pnl"><h3>Orders by city</h3>${dash.by_city.length ? dash.by_city.map(c => `<div style="display:grid;grid-template-columns:100px minmax(0,1fr) 30px;gap:8px;align-items:center;margin:8px 0;font-size:14px"><span>${esc(c.city)}</span><span style="background:var(--pri2);border-radius:6px;height:12px"><span style="display:block;height:100%;width:${c.n / cm * 100}%;background:var(--pri);border-radius:6px"></span></span><b>${c.n}</b></div>`).join('') : '<p class="note">No orders yet.</p>'}</div></div>`;
    }
    if (tab === 'orders') {
      const O = await guard(() => API.admin.orders(S.token)) || [];
      B.innerHTML = `<h2 style="font-size:28px">Orders</h2><div class="pnl"><div class="scroll"><table class="tb stack"><thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Amount</th><th>Source</th><th>Status</th></tr></thead><tbody>${O.map(o => `<tr><td data-l="Order"><b>${esc(o.id)}</b><div class="note">${when(o.created_at)}</div></td><td data-l="Customer">${esc(o.name)}<div class="note">${esc(o.address)}, ${esc(o.city)} ${esc(o.pincode)} · ${esc(o.mobile)}</div></td><td data-l="Items" style="font-size:13px">${(o.items || []).map(i => esc(i.name) + ' × ' + i.qty + (i.meta && i.meta.slot ? ' <span class="note">(' + esc(i.meta.slot) + ')</span>' : '')).join('<br>')}</td><td data-l="Amount"><b>${inr(o.total)}</b><div class="note">${esc(o.payment)}</div></td><td data-l="Source">${esc(o.source)}${o.delivery_mode === 'Express' ? ' <span class="pill r">Express</span>' : ''}<div class="note">${o.chemist ? 'Chemist: ' + esc(o.chemist) : (o.items || []).some(i => i.kind === 'med') ? 'MedSetu hub' : ''}</div></td><td data-l="Status">${['Rx pending', 'Rx rejected'].includes(o.status) ? pill(o.status) : `<select data-ostat="${esc(o.id)}" aria-label="Status">${STG.map(s => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}</select>`}</td></tr>`).join('') || '<tr><td>No orders yet.</td></tr>'}</tbody></table></div></div>`;
    }
    if (tab === 'rx') {
      const Q = await guard(() => API.admin.rxQueue(S.token)) || [];
      B.innerHTML = `<h2 style="font-size:28px">Prescription verification</h2><p class="note" style="margin:4px 0 0">A registered pharmacist approves every order with prescription medicines before it is packed.</p>${Q.length ? Q.map(o => `<div class="pnl"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><div><b>${esc(o.id)} · ${esc(o.name)}</b><div class="note">${esc(o.address)} · ${esc(o.mobile)} · ${when(o.created_at)}</div></div>${pill('Rx pending')}</div>
        <div style="display:grid;grid-template-columns:140px minmax(0,1fr);gap:14px;margin-top:12px;align-items:start">${o.rx_image && o.rx_image.startsWith('data:image') ? `<a href="${o.rx_image}" target="_blank" rel="noopener"><img class="rximg" src="${o.rx_image}" alt="Prescription"></a>` : `<div class="rximg">${esc(o.rx_name || 'prescription')}</div>`}
        <div><table class="tb"><tbody>${(o.items || []).map(i => `<tr><td>${esc(i.name)} × ${i.qty}</td><td>${i.rx ? '<span class="pill r">Rx</span>' : '<span class="pill">OTC</span>'}</td></tr>`).join('')}</tbody></table>
        <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><button class="sm ok" data-rxok="${esc(o.id)}">Approve prescription</button><button class="sm no" data-rxno="${esc(o.id)}">Reject</button></div></div></div></div>`).join('') : '<div class="pnl empty">No prescriptions waiting.</div>'}`;
    }
    if (tab === 'inv') {
      const P = await guard(() => API.admin.products(S.token)) || [];
      B.innerHTML = `<h2 style="font-size:28px">Inventory and pricing</h2><p class="note" style="margin:4px 0 0">Price is capped at MRP. Changes show in the store straight away.</p><div class="pnl"><div class="scroll"><table class="tb"><thead><tr><th>Product</th><th>Category</th><th>MRP</th><th>Price (₹)</th><th>Stock</th><th></th></tr></thead><tbody>${P.map(p => `<tr><td><b>${esc(p.name)}</b>${p.rx ? ' <span class="pill r">Rx</span>' : ''}<div class="note">${esc(p.pack)}</div></td><td>${esc(p.category)}</td><td>${inr(p.mrp)}</td><td><input type="number" min="1" value="${+p.price}" data-price="${esc(p.id)}" aria-label="Price"></td><td><input type="number" min="0" value="${p.stock}" data-stock="${esc(p.id)}" aria-label="Stock"> ${p.stock <= 10 ? pill(p.stock ? 'Low' : 'Out') : ''}</td><td><button class="sm ok" data-save="${esc(p.id)}">Save</button></td></tr>`).join('')}</tbody></table></div></div>`;
    }
    if (tab === 'chem') {
      const C = await guard(() => API.admin.chemists(S.token)) || []; const tot = C.reduce((s, c) => s + (+c.month_purchases || 0), 0);
      const RQ = await guard(() => API.admin.requests(S.token)) || [];
      B.innerHTML = `<h2 style="font-size:28px">Partner chemists</h2><p class="note" style="margin:4px 0 14px">Wholesale supply to town and village chemists, who also act as MedSetu pickup points.</p>
        <div class="kpis"><div class="kpi"><b>${C.length}</b><span>Partner chemists</span></div><div class="kpi"><b>${inr(tot)}</b><span>Supplies this month</span></div><div class="kpi"><b>${inr(tot * 0.04)}</b><span>Distribution margin (4%)</span></div><div class="kpi"><b>${C.filter(c => c.status === 'Onboarding').length}</b><span>Onboarding</span></div></div>
        <div class="pnl"><div class="scroll"><table class="tb"><thead><tr><th>Chemist</th><th>Village or town</th><th>Area (PIN prefix)</th><th>Chemist app PIN</th><th>Open orders</th><th>This month</th><th>Status</th><th></th></tr></thead><tbody>${C.map(c => `<tr><td><b>${esc(c.name)}</b><div class="note">${esc(c.id)} · ${esc(c.district)}</div></td><td>${esc(c.village)}</td><td><input data-cpre="${esc(c.id)}" value="${esc(c.prefix || '')}" maxlength="3" inputmode="numeric" style="width:64px" aria-label="Area"></td><td><input data-cpin="${esc(c.id)}" placeholder="${c.has_pin ? 'set ✓' : 'not set'}" maxlength="6" inputmode="numeric" style="width:84px" aria-label="PIN"> <button class="sm" data-csave="${esc(c.id)}">Save</button></td><td>${c.open_orders || 0}</td><td>${inr(c.month_purchases)}</td><td>${pill(c.status)}</td><td>${c.status === 'Active' ? `<button class="sm ok" data-supply="${esc(c.id)}">Supply ₹25,000</button>` : `<button class="sm ok" data-cact="${esc(c.id)}">Activate</button>`}</td></tr>`).join('')}</tbody></table></div><p class="note" style="margin-top:8px">Orders are routed automatically to the active chemist in the customer's pin-code area with the fewest open orders. Chemists log in at #chemist with their ID and PIN.</p></div>
        <div class="pnl"><h3>Wholesale stock requests</h3>${RQ.length ? `<div class="scroll"><table class="tb"><thead><tr><th>Chemist</th><th>Items</th><th>Requested</th><th>Status</th><th></th></tr></thead><tbody>${RQ.map(r => `<tr><td><b>${esc(r.chemist)}</b><div class="note">${esc(r.village)}</div></td><td style="font-size:13px">${esc(r.items)}</td><td>${when(r.created_at)}</td><td>${pill(r.status === 'Requested' ? 'New' : r.status)}</td><td style="white-space:nowrap">${r.status === 'Requested' ? `<button class="sm ok" data-rqok="${r.id}">Dispatched</button> <button class="sm no" data-rqno="${r.id}">Cancel</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="note">No requests yet. Chemists send these from the chemist app.</p>'}</div>
        <div class="pnl"><h3>Add a partner chemist</h3><form class="f" id="chemForm"><div class="two"><label>Shop name<input id="cn" required></label><label>Village or town<input id="cv" required></label></div><div class="two"><label>District<select id="cd">${['Prayagraj', 'Varanasi', 'Pratapgarh', 'Kaushambi', 'Mirzapur', 'Jaunpur', 'Fatehpur'].map(x => `<option>${x}</option>`).join('')}</select></label><label>Mobile<input id="cph" inputmode="numeric" maxlength="10"></label></div><button class="btn">Add chemist</button></form></div>`;
    }
    if (tab === 'apps') {
      const A = await guard(() => API.admin.applications(S.token)) || [];
      B.innerHTML = `<h2 style="font-size:28px">Partner requests</h2><p class="note" style="margin:4px 0 0">Chemists and doctors who asked to join from the “Join as partner” page. Approving a chemist adds them to Partner chemists.</p><div class="pnl"><div class="scroll"><table class="tb"><thead><tr><th>Type</th><th>Name</th><th>Mobile</th><th>Place</th><th>Note</th><th>Status</th><th></th></tr></thead><tbody>${A.map(a => `<tr><td>${a.kind === 'chemist' ? 'Chemist' : 'Doctor'}</td><td><b>${esc(a.name)}</b><div class="note">${when(a.created_at)}</div></td><td>${esc(a.phone)}</td><td>${esc(a.place)}, ${esc(a.district)}</td><td style="font-size:13px">${esc(a.details || '')}</td><td>${pill(a.status)}</td><td style="white-space:nowrap">${a.status === 'New' || a.status === 'Contacted' ? `<button class="sm ok" data-appok="${a.id}">Approve</button> <button class="sm no" data-appno="${a.id}">Reject</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="note">No requests yet.</td></tr>'}</tbody></table></div></div>`;
    }
    if (tab === 'book') {
      const O = await guard(() => API.admin.orders(S.token)) || [];
      const R = O.flatMap(o => (o.items || []).filter(i => i.kind !== 'med').map(i => ({ o, i })));
      B.innerHTML = `<h2 style="font-size:28px">Lab and consult bookings</h2><div class="pnl">${R.length ? `<div class="scroll"><table class="tb"><thead><tr><th>Booking</th><th>Customer</th><th>Type</th><th>Slot</th><th>Status</th></tr></thead><tbody>${R.map(({ o, i }) => `<tr><td><b>${esc(i.name)}</b><div class="note">${esc(o.id)}</div></td><td>${esc(o.name)}<div class="note">${esc(o.mobile)} · ${esc(o.city)}</div></td><td>${i.kind === 'lab' ? 'Home sample collection' : 'Doctor consult'}</td><td style="font-size:13px">${esc((i.meta && i.meta.slot) || 'To schedule')}</td><td>${pill(o.status === 'Delivered' ? 'Completed' : o.status)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No bookings yet.</div>'}</div>`;
    }
  }
  document.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || !S) return; const d = b.dataset;
    if (d.atab) { tab = d.atab; return render(); }
    if ('alogout' in d) { S = null; sessionStorage.removeItem('medsetu_staff'); return render(); }
    if (d.rxok || d.rxno) { if (await guard(() => API.admin.setStatus(S.token, d.rxok || d.rxno, d.rxok ? 'Verified' : 'Rx rejected'))) { M().toast(d.rxok ? 'Prescription approved; order moves to packing' : 'Prescription rejected'); render(); } }
    if (d.save) { const pr = +document.querySelector(`[data-price="${d.save}"]`).value, sk = +document.querySelector(`[data-stock="${d.save}"]`).value; if (await guard(() => API.admin.updateProduct(S.token, d.save, pr, sk))) { await M().rerenderCatalogue(); M().toast('Saved'); render(); } }
    if (d.cact) { if (await guard(() => API.admin.saveChemist(S.token, { id: d.cact, status: 'Active' }))) render(); }
    if (d.supply) { if (await guard(() => API.admin.supply(S.token, d.supply, 25000))) { M().toast('Wholesale supply recorded'); render(); } }
    if (d.csave) { const pre = document.querySelector(`[data-cpre="${d.csave}"]`).value.trim(), pin = document.querySelector(`[data-cpin="${d.csave}"]`).value.trim(); if (await guard(() => API.admin.setChemist(S.token, d.csave, pre, pin))) { M().toast('Chemist updated'); render(); } }
    if (d.rqok || d.rqno) { if (await guard(() => API.admin.setRequest(S.token, +(d.rqok || d.rqno), d.rqok ? 'Dispatched' : 'Cancelled'))) render(); }
    if (d.appok || d.appno) { if (await guard(() => API.admin.setApplication(S.token, +(d.appok || d.appno), d.appok ? 'Approved' : 'Rejected'))) render(); }
  });
  document.addEventListener('change', async e => {
    const d = e.target.dataset; if (!S || !d.ostat) return;
    if (await guard(() => API.admin.setStatus(S.token, d.ostat, e.target.value))) M().toast('Order ' + d.ostat + ': ' + e.target.value); else render();
  });
  document.addEventListener('submit', async e => {
    const f = e.target;
    if (f.id === 'admForm') {
      e.preventDefault(); try { S = await API.staffLogin($('#aEmail').value, $('#aPw').value); sessionStorage.setItem('medsetu_staff', JSON.stringify(S)); tab = 'dash'; render(); }
      catch (x) { $('#aErr').textContent = M().errMsg(x); }
    }
    if (f.id === 'chemForm') { e.preventDefault(); if (await guard(() => API.admin.saveChemist(S.token, { name: $('#cn').value, village: $('#cv').value, district: $('#cd').value, phone: $('#cph').value }))) { M().toast('Chemist added'); render(); } }
  });
  return { render };
})();
