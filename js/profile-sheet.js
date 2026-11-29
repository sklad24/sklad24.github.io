/* «Склад»: шапка-капсула и шторка профиля сверху (нажать или потянуть вниз).
   Внутри: кто вошёл, товары, продажи за сегодня, тема, история, настройки, выход.
   Обмен с сервером идёт сам, поэтому показываем его, только когда что-то не так. */

/* ---- тема: 'light' | 'dark' | 'auto' (как в телефоне), своя на каждом устройстве ---- */
const THEME_KEY = 'sklad-theme', darkMedia = window.matchMedia('(prefers-color-scheme: dark)');
function themeChoice(){ try{ const t = localStorage.getItem(THEME_KEY); return t === 'dark' || t === 'auto' ? t : 'light'; }catch(e){ return 'light'; } }
function applyTheme(){
  const c = themeChoice(), dark = c === 'dark' || (c === 'auto' && darkMedia.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}
function setTheme(t){ try{ localStorage.setItem(THEME_KEY, t); }catch(e){} applyTheme(); renderProfileSheet(); }
darkMedia.addEventListener('change', applyTheme);
applyTheme();

/* ---- кто вошёл ---- */
function profileEmail(){
  // почта — из сохранённого входа ЭТОГО склада: последний логин общий на все склады устройства
  try{ const s = JSON.parse(localStorage.getItem(slotKey('sklad-auth')) || 'null'); if(s && s.user && s.user.email) return s.user.email.replace(/@sklad\.app$/, ''); }catch(e){}
  return '';
}
function profileName(){
  const t = (document.getElementById('companyTitle') || {}).textContent || '';
  return t.trim() || 'Склад';
}
function profileInitials(s){
  const w = String(s || '').replace(/[«»"]/g, '').replace(/@.*$/, '').trim().split(/[\s._-]+/).filter(Boolean);
  if(!w.length) return 'С';
  return (w.length > 1 ? w[0][0] + w[1][0] : w[0].slice(0, 2)).toUpperCase();
}
function renderHeaderCap(){
  const av = document.getElementById('hcapAv');
  if(av) av.textContent = profileInitials(profileName());
}
async function renderProfileSheet(){
  const box = document.getElementById('profBody');
  if(!box) return;
  const email = profileEmail(), signed = !!email, n = (await getAllLive('products')).length;
  const today = new Date().toLocaleDateString('ru-RU');
  const sold = (await getAllLive('history')).filter(h=> h.type === 'Расход' && h.date === today && !(h.snap && h.snap.isReturn)).reduce((s, h)=> s + (Number(h.qty) || 0), 0);
  const role = !signed ? 'вход не выполнен' : isEmployee() ? 'партнёр' : 'владелец';
  const admin = document.body.classList.contains('is-admin');
  const row = (act, icon, label, cls)=> `<button type="button" class="ps-row${cls || ''}" data-ps="${act}"><svg class="icon"><use href="#${icon}"/></svg><span>${label}</span><i aria-hidden="true">›</i></button>`;
  box.innerHTML = `
    <div class="ps-head"><span class="hcap-av big">${escapeHtml(profileInitials(profileName()))}</span>
      <span class="ps-who"><b>${escapeHtml(profileName())}</b><span>${escapeHtml(email)}${email ? ' · ' : ''}${role}</span></span></div>
    <div class="ps-tiles">
      <button type="button" class="ps-tile on" data-ps="stock"><span>Товаров</span><b>${fmtNum(n)}</b></button>
      <button type="button" class="ps-tile" data-ps="history"><span>Продано сегодня</span><b>${fmtNum(sold)} шт</b></button>
    </div>
    <div class="ps-theme" role="radiogroup" aria-label="Тема">${[['light','Светлая'],['dark','Тёмная'],['auto','Как в телефоне']].map(([v, l])=> `<button type="button" role="radio" aria-checked="${themeChoice() === v}" class="${themeChoice() === v ? 'on' : ''}" data-theme-set="${v}">${l}</button>`).join('')}</div>
    <div class="ps-list">
      ${row('history', 'i-clock', 'История операций')}
      ${admin ? row('admin', 'i-chart', 'Панель управления') : ''}
      ${row('settings', 'i-gear', 'Настройки')}
      ${signed ? row('logout', 'i-x', 'Выйти из аккаунта', ' danger') : row('login', 'i-check', 'Войти')}
    </div>`;
}
function openProfileSheet(){
  closeChromeMenu();
  document.getElementById('profSheet').classList.add('show');
  document.getElementById('hcap').setAttribute('aria-expanded', 'true');
  return renderProfileSheet();
}
function closeProfileSheet(){
  document.getElementById('profSheet').classList.remove('show');
  document.getElementById('hcap').setAttribute('aria-expanded', 'false');
}
function profileAction(a){
  closeProfileSheet();
  if(a === 'stock' || a === 'history') return goSection(a);
  if(a === 'admin') return openAdminPanel();
  if(a === 'settings') return openSettingsAt('account');
  if(a === 'login') return openPinModal('login');
  if(a === 'logout') return syncSignOut();
}
window.addEventListener('DOMContentLoaded', ()=>{
  const cap = document.getElementById('hcap'), sheet = document.getElementById('profSheet'), panel = sheet.querySelector('.ps-panel');
  cap.addEventListener('click', e=>{ if(!e.target.closest('#wsSwitchBtn')) openProfileSheet(); });
  cap.addEventListener('keydown', e=>{ if((e.key === 'Enter' || e.key === ' ') && e.target === cap){ e.preventDefault(); openProfileSheet(); } });
  // потянуть капсулу вниз
  let y0 = null;
  cap.addEventListener('touchstart', e=>{ y0 = e.touches[0].clientY; }, {passive:true});
  cap.addEventListener('touchmove', e=>{ if(y0 === null) return; if(e.cancelable) e.preventDefault(); if(e.touches[0].clientY - y0 > 24){ y0 = null; openProfileSheet(); } }, {passive:false});
  cap.addEventListener('touchend', ()=>{ y0 = null; });
  // нажатия внутри и мимо
  sheet.addEventListener('click', e=>{
    const t = e.target.closest('[data-theme-set]'); if(t) return setTheme(t.dataset.themeSet);
    const b = e.target.closest('[data-ps]'); if(b) return profileAction(b.dataset.ps);
    if(e.target === sheet || e.target.closest('.ps-grab')) closeProfileSheet();
  });
  // смахнуть вверх
  let p0 = null, dy = 0;
  panel.addEventListener('touchstart', e=>{ p0 = e.touches[0].clientY; dy = 0; panel.style.transition = 'none'; }, {passive:true});
  panel.addEventListener('touchmove', e=>{ if(p0 === null) return; dy = p0 - e.touches[0].clientY; if(dy > 0){ if(e.cancelable) e.preventDefault(); panel.style.transform = 'translateY(' + (-dy) + 'px)'; } }, {passive:false});
  const end = ()=>{ if(p0 === null) return; p0 = null; panel.style.transition = ''; panel.style.transform = ''; if(dy > 60) closeProfileSheet(); };
  panel.addEventListener('touchend', end); panel.addEventListener('touchcancel', end);
  document.addEventListener('keydown', e=>{ if(e.key === 'Escape') closeProfileSheet(); });
  // название склада меняется из настроек и синхронизации — кружок следует за ним
  new MutationObserver(renderHeaderCap).observe(document.getElementById('companyTitle'), {childList:true, characterData:true, subtree:true});
  renderHeaderCap();
});
