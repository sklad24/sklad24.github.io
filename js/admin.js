/* «Склад»: Панель управления — только главный аккаунт. Все склады сервиса,
   подписки, продажи и восстановление удалённого. Данные отдают серверные
   функции admin_* (db/admin-panel.sql): они сами проверяют, кто спрашивает,
   и записывают каждый просмотр чужого склада в журнал. */
let admUsers = [], admFilter = 'all', admUser = null, admTab = 'sales';

const admDate = v => v ? new Date(v).toLocaleDateString('ru-RU') : '—';
const admWhen = v => v ? new Date(Number(v) || v).toLocaleString('ru-RU', {day:'2-digit', month:'2-digit', year:'2-digit', hour:'2-digit', minute:'2-digit'}) : '—';
const admLogin = e => String(e || '').replace(/@sklad\.app$/, '');
const admRub = n => fmtNum(Math.round(Number(n) || 0)) + ' ₽';

/* Обмен с сервером видит только хозяин сервиса: у пользователей он идёт сам и незаметно. */
function admAgo(ms){
  if(!Number(ms)) return 'обмена не было';
  const m = Math.max(0, Math.round((Date.now() - Number(ms)) / 60000));
  return 'обмен ' + (m < 2 ? 'только что' : m < 60 ? m + ' мин назад' : m < 1440 ? Math.round(m / 60) + ' ч назад' : Math.round(m / 1440) + ' дн. назад');
}
function admState(u){
  if(u.free) return {k:'active', t:'Бесплатно', c:'ok'};
  const until = new Date(u.paid_until || u.trial_until), left = Math.ceil((until - Date.now()) / 86400000);
  const t = 'до ' + admDate(until);
  if(left <= 0) return {k:'over', t:'Срок вышел ' + admDate(until), c:'bad'};
  return u.paid_until ? {k:'active', t:'Оплачено ' + t, c:'ok'} : {k:'trial', t:'Пробный ' + t, c:'mid'};
}
async function loadAdminUsers(){
  const card = document.getElementById('adminUsersCard');
  if(!card) return;
  const on = document.body.classList.contains('is-admin') && window.Sync && Sync.adminPanel && Sync.adminPanel();
  card.hidden = !on;
  if(!on) return;
  if(!admUsers.length) document.getElementById('admList').innerHTML = '<div class="t-small">Загружаю…</div>';
  const r = await Sync.adminCall('admin_users');
  if(!r.ok){ document.getElementById('admList').innerHTML = emptyLine('i-alert', 'Не удалось загрузить: ' + r.error); return; }
  admUsers = r.data || [];
  renderAdminUsers();
}
function setAdminFilter(f){
  admFilter = f;
  document.querySelectorAll('#admSeg button').forEach(b=> b.classList.toggle('active', b.dataset.f === f));
  renderAdminUsers();
}
function renderAdminUsers(){
  const owners = admUsers.filter(u=> !u.is_partner);
  const st = owners.map(admState);
  document.getElementById('admSum').innerHTML = [
    [owners.length, 'складов'],
    [st.filter((s, i)=> s.k === 'active' && !owners[i].free).length, 'оплатили'],
    [st.filter(s=> s.k === 'trial').length, 'пробных'],
    [admRub(owners.filter((u, i)=> !u.free && st[i].k === 'active').reduce((s, u)=> s + Number(u.price || 0), 0)), 'в месяц']
  ].map(x=> `<div><b>${x[0]}</b><span>${x[1]}</span></div>`).join('');
  const q = (document.getElementById('admSearch').value || '').trim().toLowerCase();
  const list = admUsers.map((u, i)=> ({u, i, s: admState(u)}))
    .filter(x=> !q || String(x.u.email).toLowerCase().includes(q))
    .filter(x=> admFilter === 'all' || (!x.u.is_partner && x.s.k === admFilter));
  document.getElementById('admList').innerHTML = list.map(({u, i, s})=> `
    <button type="button" class="adm-row" onclick="openAdminUser(${i})">
      <span class="adm-main"><b>${escapeHtml(admLogin(u.email))}${u.extra ? ' · ' + escapeHtml(u.title || 'ещё склад') : ''}</b>
        <span>${u.is_partner ? 'Партнёр' : `${fmtNum(u.products)} товаров · за 30 дней ${fmtNum(u.sold30)} шт, ${admRub(u.revenue30)}`}</span>
        <span>${u.is_partner ? '' : `<em class="adm-st ${s.c}">${s.t}</em> · `}${admAgo(u.last_sync)}</span></span>
      <span class="sheet-chev">›</span>
    </button>`).join('') || emptyLine('i-alert', 'Никого нет');
}
async function openAdminUser(i){
  admUser = {row: admUsers[i]}; admTab = 'sales';
  document.getElementById('adminUserBody').innerHTML = '<div class="t-small">Загружаю…</div>';
  document.getElementById('adminUserModalBg').classList.add('show');
  await reloadAdminUser();
}
async function reloadAdminUser(){
  const r = await Sync.adminCall('admin_user', {p_user: admUser.row.id});
  if(!r.ok){ document.getElementById('adminUserBody').innerHTML = emptyLine('i-alert', 'Не удалось загрузить: ' + r.error); return; }
  admUser.d = r.data; renderAdminUser();
}
function closeAdminUser(){ document.getElementById('adminUserModalBg').classList.remove('show'); admUser = null; }
function setAdminTab(t){ admTab = t; renderAdminUser(); }

function renderAdminUser(){
  const u = admUser.row, d = admUser.d, s = admState(u);
  const tabs = [['sales','Продажи'],['stock','Товары'],['ops','Операции'],['deleted','Удалённое'],['manage','Управление']];
  let body = '';
  const row = (a, b, c)=> `<div class="row-item"><div class="rmain"><div class="rname">${a}</div><div class="rmeta">${b}</div></div><div class="rside">${c}</div></div>`;
  if(admTab === 'sales'){
    const l = d.products.filter(p=> Number(p.sold30) > 0).sort((a, b)=> b.revenue30 - a.revenue30);
    body = l.map(p=> row(escapeHtml(p.name), escapeHtml(p.sku), `<b>${fmtNum(p.sold30)} шт</b><span class="t-caption">${admRub(p.revenue30)}</span>`)).join('') || emptyLine('i-alert', 'За 30 дней продаж не было');
  } else if(admTab === 'stock'){
    body = d.products.filter(p=> !p.deleted_at).map(p=> row(escapeHtml(p.name), escapeHtml(p.sku) + ' · ' + admRub(p.price), `<b>${fmtNum(p.stock)} шт</b>`)).join('') || emptyLine('i-alert', 'Товаров нет');
  } else if(admTab === 'ops'){
    body = d.ops.map(o=> row(escapeHtml(o.name || o.sku), escapeHtml(o.type) + ' · ' + admWhen(o.ts), `<b>${o.delta > 0 ? '+' : ''}${fmtNum(o.delta)} шт</b>`)).join('') || emptyLine('i-alert', 'Операций нет');
  } else if(admTab === 'deleted'){
    const back = (kind, key)=> `<button class="btn ghost sm" style="width:auto;" data-kind="${kind}" data-key="${escapeHtml(key)}" onclick="adminRestoreRow(this)">Вернуть</button>`;
    const dp = d.products.filter(p=> p.deleted_at);
    body = (dp.length ? '<div class="t-eyebrow ch-group">Товары</div>' + dp.map(p=> row(escapeHtml(p.name), escapeHtml(p.sku) + ' · удалён ' + admWhen(p.deleted_at), back('product', p.sku))).join('') : '')
      + (d.deleted_ops.length ? '<div class="t-eyebrow ch-group">Операции</div>' + d.deleted_ops.map(o=> row(escapeHtml(o.name || o.sku), `${escapeHtml(o.type)} ${o.delta > 0 ? '+' : ''}${fmtNum(o.delta)} шт · удалена ${admWhen(o.deleted_at)}`, back('operation', o.uid))).join('') : '')
      || emptyLine('i-alert', 'Ничего не удаляли');
  } else {
    const day = v => v ? new Date(v).toISOString().slice(0, 10) : '';
    body = `<div class="t-eyebrow ch-group">Подписка</div>
      <label class="adm-check"><input type="checkbox" id="admFree" ${u.free ? 'checked' : ''}> Бесплатно навсегда</label>
      <div class="field-row"><div class="field"><label>Оплачено до</label><input type="date" id="admPaid" value="${day(u.paid_until)}"></div>
        <div class="field"><label>Цена, ₽ в месяц</label><input type="number" id="admPrice" inputmode="numeric" value="${Number(u.price) || 990}"></div></div>
      <button class="btn primary" onclick="adminSaveSub()"><svg class="icon"><use href="#i-check"/></svg>Сохранить подписку</button>
      <div class="t-eyebrow ch-group">Откатить склад к копии</div>
      ${d.snapshots.length ? `<div class="field"><select id="admSnap">${d.snapshots.map(x=> `<option value="${x.id}">${admWhen(x.taken_at)} · ${fmtNum(x.counts && x.counts.products || 0)} товаров, ${fmtNum(x.counts && x.counts.operations || 0)} операций</option>`).join('')}</select></div>
      <button class="btn ghost" onclick="adminRestoreSnap()"><svg class="icon"><use href="#i-download"/></svg>Откатить</button>` : emptyLine('i-alert', 'Копий ещё нет')}
      <div class="t-eyebrow ch-group">Вход</div>
      <button class="btn ghost" onclick="adminTempPassword()">Задать временный пароль</button>`;
  }
  document.getElementById('adminUserBody').innerHTML = `
    <h3 class="adm-title">${escapeHtml(admLogin(u.email))}</h3>
    <div class="t-caption">${escapeHtml(d.company || '')}${d.company ? ' · ' : ''}<em class="adm-st ${s.c}">${s.t}</em> · с ${admDate(u.created_at)}<br>${admAgo(u.last_sync)} · устройств: ${fmtNum(u.devices || 0)} · вход ${admDate(u.last_sign_in_at)}</div>
    <div class="adm-sum"><div><b>${fmtNum(d.sold_today)}</b><span>шт сегодня</span></div><div><b>${fmtNum(u.sold30)}</b><span>шт за 30 дней</span></div><div><b>${admRub(u.revenue30)}</b><span>за 30 дней</span></div><div><b>${fmtNum(u.units)}</b><span>шт на складе</span></div></div>
    <div class="adm-tabs">${tabs.map(t=> `<button type="button" class="${admTab === t[0] ? 'active' : ''}" onclick="setAdminTab('${t[0]}')">${t[1]}</button>`).join('')}</div>
    <div class="adm-body">${body}</div>`;
}
async function admDo(fn, args, done){
  const r = await Sync.adminCall(fn, args);
  toast(r.ok ? done : 'Не вышло: ' + r.error);
  if(!r.ok) return false;
  const id = admUser.row.id;
  await loadAdminUsers();
  if(admUser){ admUser.row = admUsers.find(x=> x.id === id) || admUser.row; await reloadAdminUser(); }
  return true;
}
async function adminRestoreRow(btn){
  btn.disabled = true;
  await admDo('admin_restore_row', {p_user: admUser.row.id, p_kind: btn.dataset.kind, p_key: btn.dataset.key}, 'Возвращено. На телефонах появится при ближайшем обмене');
}
async function adminRestoreSnap(){
  const sel = document.getElementById('admSnap'), when = sel.options[sel.selectedIndex].text;
  if(!confirm('Откатить склад «' + admLogin(admUser.row.email) + '» к копии ' + when + '?\n\nВсё, что сделано позже, исчезнет на всех его телефонах, в том числе ещё не отправленное. Нынешнее состояние сначала сохранится копией, к ней можно вернуться.')) return;
  await admDo('admin_restore_snapshot', {p_user: admUser.row.id, p_snapshot: Number(sel.value)}, 'Склад откачен. Телефоны обновятся сами');
}
async function adminSaveSub(){
  const paid = document.getElementById('admPaid').value;
  await admDo('admin_set_subscription', {p_user: admUser.row.id, p_free: document.getElementById('admFree').checked, p_paid_until: paid ? paid + 'T23:59:59+03:00' : null, p_price: Number(document.getElementById('admPrice').value) || 0}, 'Подписка сохранена');
}
async function adminTempPassword(){
  const p = prompt('Новый временный пароль для «' + admLogin(admUser.row.email) + '» (не короче 6 символов). Его старые входы завершатся:');
  if(p === null) return;
  if(p.trim().length < 6){ toast('Пароль — не короче 6 символов'); return; }
  const r = await Sync.adminSetPassword(admUser.row.account_id || admUser.row.id, p.trim());
  toast(r.ok ? 'Пароль изменён. Передайте его человеку' : 'Не вышло: ' + r.error);
}
