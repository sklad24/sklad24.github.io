/* «Склад»: Вход, состояние синхронизации, навигация по вкладкам. */
/* ============================================================
   СИНХРОНИЗАЦИЯ: ВХОД И СОСТОЯНИЕ
   Приложение остаётся полностью рабочим без входа — тогда оно просто
   живёт на одном устройстве, как раньше. Вход включает обмен с сервером.
   ============================================================ */
function setSyncLine(text){
  const el = document.getElementById('syncLine');
  if(el) el.textContent = text;
  // цвет точки в шапке: идёт обмен / ошибка / без связи / всё в порядке
  const sub = document.getElementById('syncSub');
  if(sub) sub.dataset.state = /Обмен…|Проверяем/.test(text) ? 'busy'
    : /ошиб|не удал|не вышло/i.test(text) ? 'error'
    : /нет сети|без сети|офлайн|без входа|не выполнен|на устройстве/i.test(text) ? 'off' : 'ok';
}

function describeSync(state, detail){
  detail = detail || {};
  /* Очень коротко: строка в шапке делит место с числом товаров и не
     должна наезжать на кнопку настроек даже при «1 000 товаров». */
  if(state === 'syncing') return 'Обмен…';
  if(state === 'offline') return (detail.pending ? 'Нет сети · ' + detail.pending : 'Нет сети');
  if(state === 'signed-out') return 'Без входа';
  if(state === 'error') return 'Не удалось';
  if(state === 'idle'){
    if(detail.pending) return 'Ждут: ' + detail.pending;
    const t = detail.at ? new Date(detail.at).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}) : '';
    return t ? ('Синхр. ' + t) : 'Синхр.';
  }
  return 'На устройстве';
}

/* Вызывается синхронизацией, когда с сервера прилетели чужие изменения. */
async function refreshAfterSync(){
  await refreshOpenProductStock();
  await renderStock();
  await renderHistory();
  await renderStats();
  await updateProductCountPill();
  const active = document.querySelector('main section.active');
  if(active && active.id === 'sec-finance'){ await renderFinance(currentFinancePeriod, null); renderFinSubTab(); }
  if(active && active.id === 'sec-balance') await renderBalance(currentBalancePeriod, null);
}

/* Пароль на телефоне набирают вслепую и часто ошибаются — даём посмотреть,
   что набрано. */
function togglePassVisible(){
  const input = document.getElementById('pinInput');
  const btn = document.getElementById('pinEye');
  const shown = input.type === 'text';
  input.type = shown ? 'password' : 'text';
  btn.classList.toggle('on', !shown);
  btn.setAttribute('aria-label', shown ? 'Показать пароль' : 'Скрыть пароль');
  btn.innerHTML = '<svg class="icon"><use href="#i-' + (shown ? 'eye' : 'eye-off') + '"/></svg>';
  input.focus();
}

/* Режимы окна входа: login — вход; register — новый отдельный склад;
   partner — вход партнёра по коду; change — смена пароля. */
const AUTH_TEXT = {
  login:    {title:'Вход в склад', hint:'Один вход на телефон, планшет и компьютер — данные едут между ними сами.',
             label:'E-mail или логин', ph:'например, ivan@mail.ru', btn:'Войти'},
  register: {title:'Новый склад', hint:'Укажите e-mail и придумайте пароль. Склад будет только ваш: ваши товары никто другой не увидит, чужие — вы.',
             label:'E-mail', ph:'ivan@mail.ru', btn:'Создать склад'},
  partner:  {title:'Вход для партнёра', hint:'Введите код приглашения от владельца, а логин и пароль придумайте свои.',
             label:'E-mail или логин', ph:'например, ivan@mail.ru', btn:'Войти'},
  forgot:   {title:'Забыли пароль?', hint:'Введите e-mail, на который зарегистрирован склад. Пришлём код.',
             label:'E-mail', ph:'ivan@mail.ru', btn:'Получить код'},
  code:     {title:'Введите код', hint:'', label:'', ph:'', btn:'Подтвердить'},
  recover:  {title:'Новый пароль', hint:'', label:'', ph:'', btn:'Сохранить и войти'},
  bind:     {title:'Укажите почту', hint:'У вашего входа нет почты. Привяжите её: на неё придёт код, а дальше по ней можно будет входить и восстанавливать пароль.',
             label:'E-mail', ph:'ivan@mail.ru', btn:'Получить код'},
  bindcode: {title:'Введите код', hint:'', label:'', ph:'', btn:'Привязать почту'},
  second:   {title:'Введите код', hint:'', label:'', ph:'', btn:'Войти'},
  change:   {title:'Новый пароль', hint:'Придумайте новый пароль, не короче 6 символов. На других устройствах нужно будет войти заново.',
             label:'', ph:'', btn:'Сохранить'}
};
function openPinModal(mode){
  mode = AUTH_TEXT[mode] ? mode : 'login';
  const bg = document.getElementById('pinModalBg');
  if(!bg) return;
  const isChange = (mode === 'change');
  const isCode = (mode === 'code' || mode === 'recover' || mode === 'bindcode' || mode === 'second');
  const t = AUTH_TEXT[mode];
  document.getElementById('pinError').classList.remove('show');
  document.getElementById('pinSubmit').disabled = false;
  const pass = document.getElementById('pinInput');
  pass.value = '';
  pass.type = 'password';
  pass.setAttribute('autocomplete', isChange ? 'new-password' : 'current-password');
  document.getElementById('pinEye').classList.remove('on');
  document.getElementById('pinEye').innerHTML = '<svg class="icon"><use href="#i-eye"/></svg>';

  const loginInput = document.getElementById('loginInput');
  document.getElementById('loginField').style.display = (isChange || isCode) ? 'none' : 'block';
  document.getElementById('passField').hidden = (mode === 'forgot' || mode === 'code' || mode === 'bind' || mode === 'bindcode' || mode === 'second');
  document.getElementById('passLabel').textContent = mode === 'recover' ? 'Новый пароль' : 'Пароль';
  document.getElementById('mailCodeField').hidden = !isCode;
  document.getElementById('mailCodeInput').value = '';
  document.getElementById('mailCodeInput').disabled = false;
  document.getElementById('resendBtn').hidden = !isCode;
  document.getElementById('authConsent').hidden = !((mode === 'register' || mode === 'partner') && window.Sync && Sync.emailCodes && Sync.emailCodes());
  document.getElementById('agreeTerms').checked = document.getElementById('agreeData').checked = false;
  const typed = loginInput.value.trim();
  loginInput.value = (mode === 'login' && window.Sync && Sync.lastLogin) ? Sync.lastLogin() : (mode === 'forgot' && typed.indexOf('@') > 0 && !/@sklad\.app$/.test(typed) ? typed : '');
  loginInput.placeholder = t.ph;
  loginInput.type = (mode === 'register' || mode === 'forgot' || mode === 'bind') ? 'email' : 'text';
  pass.setAttribute('autocomplete', (isChange || mode === 'register' || mode === 'recover') ? 'new-password' : 'current-password');
  document.getElementById('loginLabel').textContent = t.label;
  document.getElementById('pinTitle').textContent = t.title;
  document.getElementById('pinHint').textContent = isCode && mailFlow ? 'Отправили 6 цифр на ' + mailFlow.email + '. Если письма нет, проверьте «Спам».' : t.hint;
  document.getElementById('pinSubmitText').textContent = t.btn;
  // на основном входе — все пути; в остальных шагах только «Назад ко входу»
  ['regToggleBtn','forgotBtn'].forEach(id=>{ document.getElementById(id).style.display = mode === 'login' ? 'block' : 'none'; });
  document.getElementById('empToggleBtn').style.display = mode === 'register' ? 'block' : 'none';   // партнёр заходит из регистрации
  // «Назад»: из смены пароля — обратно в приложение, из остальных шагов — ко входу
  document.getElementById('authBackBtn').hidden = (mode === 'login') && !isAddingSlot();
  document.getElementById('authBackText').textContent = isAddingSlot() && mode === 'login' ? 'Назад к прежнему складу' : (isChange ? 'Назад' : (mode === 'bind' || mode === 'bindcode') ? 'Позже' : 'Назад ко входу');
  if(isAddingSlot() && mode === 'login'){
    document.getElementById('pinTitle').textContent = 'Вход в другой склад';
    document.getElementById('pinHint').textContent = 'Войдите в склад, который хотите добавить. Тот, где вы работали, останется открыт — переключаться можно сверху, в «Складе».';
  }

  bg.dataset.emp = mode === 'partner' ? '1' : '0';
  const ef = document.getElementById('empFields'); if(ef) ef.hidden = mode !== 'partner';

  const fh = document.getElementById('forgotHint'); if(fh) fh.hidden = true;
  bg.dataset.mode = mode;
  bg.classList.add('show');
  setTimeout(()=>{
    const focusId = isCode ? 'mailCodeInput' : (isChange || document.getElementById('loginInput').value) ? 'pinInput' : 'loginInput';
    document.getElementById(focusId).focus();
  }, 60);
}
function isAddingSlot(){
  return !!(window.Sync && Sync.pendingSlot && Sync.pendingSlot());
}
function authBack(){
  const bg = document.getElementById('pinModalBg');
  if(bg && ['change','bind','bindcode'].includes(bg.dataset.mode)) closePinModal();
  else if(isAddingSlot()) Sync.cancelAddSlot();
  else openPinModal('login');
}
/* ---- Коды на почту ----
   mailFlow: {kind:'signup'|'recovery', email, invite?, verified?} */
let mailFlow = null, resendTimer = null;
function startMailFlow(flow){
  mailFlow = flow;
  openPinModal(flow.kind === 'recovery' ? 'recover' : flow.kind === 'bind' ? 'bindcode' : flow.kind === 'second' ? 'second' : 'code');
  startResendWait();
}
function startResendWait(){
  const b = document.getElementById('resendBtn');
  clearInterval(resendTimer);
  let left = 60;
  const tick = ()=>{
    b.disabled = left > 0;
    b.textContent = left > 0 ? 'Новый код можно запросить через ' + left + ' с' : 'Отправить код ещё раз';
    if(left-- <= 0) clearInterval(resendTimer);
  };
  tick();
  resendTimer = setInterval(tick, 1000);
}
async function resendMailCode(){
  if(!mailFlow) return;
  document.getElementById('resendBtn').disabled = true;
  const r = mailFlow.kind === 'bind' ? await Sync.bindEmail(mailFlow.email) : mailFlow.kind === 'second' ? await Sync.sendSecondCode() : await Sync.resendCode(mailFlow.kind, mailFlow.email);
  if(!r.ok){ pinFail(r.error); document.getElementById('resendBtn').disabled = false; return; }
  document.getElementById('pinError').classList.remove('show');
  toast('Новый код отправлен');
  startResendWait();
}
async function submitMailCode(){
  const flow = mailFlow;
  if(!flow){ openPinModal('login'); return; }
  const code = document.getElementById('mailCodeInput').value.trim();
  const password = document.getElementById('pinInput').value || '';
  if(!flow.verified && code.length !== 6){ pinFail('Введите 6 цифр из письма'); return; }
  if(flow.kind === 'recovery' && password.length < 8){ pinFail('Новый пароль — не короче 8 символов'); return; }
  document.getElementById('pinSubmit').disabled = true;
  const r = await Sync.confirmCode(flow.kind, flow.email, code, password, flow.verified);
  document.getElementById('pinSubmit').disabled = false;
  if(!r.ok){
    if(r.verified){ flow.verified = true; document.getElementById('mailCodeInput').disabled = true; }
    pinFail(r.error); return;
  }
  clearInterval(resendTimer);
  mailFlow = null;
  if(flow.invite){
    const jr = await Sync.joinWorkspace(flow.invite, '');
    if(!jr.ok){ openPinModal('partner'); pinFail(jr.error || 'Не удалось присоединиться по коду'); return; }
  }
  if(r.switched){ location.reload(); return; }
  closePinModal();
  toast(flow.invite ? 'Вы вошли как партнёр' : flow.kind === 'recovery' ? 'Пароль изменён, вход выполнен' : 'Новый склад создан');
  await Sync.start();
}
/* Привязка почты к старому логину */
async function submitBind(email){
  document.getElementById('pinSubmit').disabled = true;
  const r = await Sync.bindEmail(email);
  document.getElementById('pinSubmit').disabled = false;
  if(!r.ok){ pinFail(r.error); return; }
  startMailFlow({kind:'bind', email: r.email});
}
async function submitBindCode(){
  const code = document.getElementById('mailCodeInput').value.trim();
  if(code.length !== 6){ pinFail('Введите 6 цифр из письма'); return; }
  document.getElementById('pinSubmit').disabled = true;
  const r = await Sync.confirmBindEmail(mailFlow.email, code);
  document.getElementById('pinSubmit').disabled = false;
  if(!r.ok){ pinFail(r.error); return; }
  toast('Почта привязана. Теперь входите по ней: ' + mailFlow.email);
  clearInterval(resendTimer); mailFlow = null;
  closePinModal();
  if(typeof applyRoleUI === 'function') await applyRoleUI();
}
/* Второй шаг входа: код с почты после пароля */
async function askSecondCode(){
  const r = await Sync.sendSecondCode();
  startMailFlow({kind:'second', email: r.email});
  if(!r.ok) pinFail(r.error);
}
async function submitSecondCode(){
  const code = document.getElementById('mailCodeInput').value.trim();
  if(code.length !== 6){ pinFail('Введите 6 цифр из письма'); return; }
  document.getElementById('pinSubmit').disabled = true;
  const r = await Sync.confirmSecondCode(mailFlow.email, code);
  document.getElementById('pinSubmit').disabled = false;
  if(!r.ok){ pinFail(r.error); return; }
  clearInterval(resendTimer); mailFlow = null;
  closePinModal();
  toast('Вход выполнен');
  await Sync.start();
  await applyRoleUI();
}
async function askEmailIfNeeded(){
  if(document.getElementById('pinModalBg').classList.contains('show')) return;
  if(await Sync.needsEmail()) openPinModal('bind');
}
async function submitForgot(login){
  document.getElementById('pinSubmit').disabled = true;
  const r = await Sync.resendCode('recovery', login);
  document.getElementById('pinSubmit').disabled = false;
  if(!r.ok){ pinFail(r.error); return; }
  startMailFlow({kind:'recovery', email: r.email});
}
function showForgotHint(){
  if(window.Sync && Sync.emailCodes && Sync.emailCodes()){ openPinModal('forgot'); return; }
  const el = document.getElementById('forgotHint');
  if(el) el.hidden = !el.hidden;
}
function closePinModal(){
  const bg = document.getElementById('pinModalBg');
  if(bg) bg.classList.remove('show');
}
function skipPin(){
  closePinModal();
  setSyncLine(describeSync('signed-out'));
}
function pinFail(message){
  const err = document.getElementById('pinError');
  err.textContent = message;
  err.classList.add('show');
  document.getElementById('pinSubmit').disabled = false;
}

async function submitPin(){
  const password = document.getElementById('pinInput').value || '';
  const login = (document.getElementById('loginInput').value || '').trim();
  const bg = document.getElementById('pinModalBg');
  const mode = bg ? bg.dataset.mode : 'login';

  if(mode === 'code' || mode === 'recover') return submitMailCode();
  if(mode === 'bind') return submitBind(login);
  if(mode === 'bindcode') return submitBindCode();
  if(mode === 'second') return submitSecondCode();
  if(mode === 'forgot') return submitForgot(login);
  if(password.length < 6){ pinFail('Пароль — не короче 6 символов'); return; }
  if(mode !== 'change' && !login){ pinFail('Укажите логин'); return; }
  if((mode === 'register' || mode === 'change') && Sync.emailCodes() && password.length < 8){ pinFail('Новый пароль — не короче 8 символов'); return; }
  if(!document.getElementById('authConsent').hidden && !(document.getElementById('agreeTerms').checked && document.getElementById('agreeData').checked)){ pinFail('Отметьте обе галочки, чтобы продолжить'); return; }
  document.getElementById('pinSubmit').disabled = true;

  if(mode === 'change'){
    const res = await Sync.changePassword(password);
    document.getElementById('pinSubmit').disabled = false;
    if(!res.ok){ pinFail(res.error); return; }
    closePinModal();
    toast('Пароль изменён. На других устройствах войдите заново');
    return;
  }

  /* Вход партнёра: своя учётная запись (логин+пароль) + присоединение по коду. */
  if(bg && bg.dataset.emp === '1'){
    const code = (document.getElementById('inviteCodeInput').value || '').trim();
    if(!code){ pinFail('Введите код приглашения'); return; }
    setSyncLine('Проверяем…');
    const si = await Sync.signIn(login, password, 'auto');
    if(si.needCode){ startMailFlow({kind:'signup', email: si.email, invite: code}); if(si.error) pinFail(si.error); return; }
    if(!si.ok){ pinFail(si.error || 'Не удалось войти'); setSyncLine(describeSync('signed-out')); return; }
    const jr = await Sync.joinWorkspace(code, '');
    document.getElementById('pinSubmit').disabled = false;
    if(!jr.ok){ pinFail(jr.error || 'Не удалось присоединиться по коду'); return; }
    if(si.switched){ location.reload(); return; }   // данные прежнего аккаунта стёрты — начинаем начисто
    closePinModal();
    toast('Вы вошли как партнёр');
    await Sync.start();
    return;
  }

  if(mode === 'register' && login.indexOf('@') === -1){ pinFail('Введите e-mail, например ivan@mail.ru'); return; }
  setSyncLine('Проверяем…');
  const res = await Sync.signIn(login, password, mode === 'register' ? 'register' : 'login');
  document.getElementById('pinSubmit').disabled = false;
  if(res.needCode){ setSyncLine(describeSync('signed-out')); startMailFlow({kind:'signup', email: res.email}); if(res.error) pinFail(res.error); return; }
  if(!res.ok){
    pinFail(res.error || 'Не удалось войти');
    setSyncLine(describeSync('signed-out'));
    return;
  }
  if(res.switched){ location.reload(); return; }
  closePinModal();
  const opened = await Sync.start();
  if(!opened && Sync.secondStepPending()) return;
  toast(res.created ? 'Новый склад создан' : 'Вход выполнен');
  await askEmailIfNeeded();
}

async function renderSyncStatusBox(){
  const el = document.getElementById('syncStatusBox');
  if(!el) return;
  if(!window.Sync || !Sync.isConfigured()){
    el.className = 'alert';
    el.innerHTML = '<svg class="icon"><use href="#i-alert"/></svg><span>Синхронизация не настроена — приложение работает только на этом устройстве.</span>';
    return;
  }
  const user = await Sync.currentUser();
  if(!user){
    el.className = 'alert danger';
    el.innerHTML = '<svg class="icon"><use href="#i-alert"/></svg><span>Вход не выполнен. Данные остаются только здесь.</span>'
                 + '<button class="btn primary sm" style="margin-left:auto;width:auto;" onclick="openPinModal(\'login\')">Войти</button>';
    return;
  }
  const pending = (await getDirty('history')).length + (await getDirty('products')).length + (await getDirty('adspend')).length;
  const login = (user.email || '').replace(/@sklad\.app$/,'') || (Sync.lastLogin ? Sync.lastLogin() : '') || 'вход выполнен';
  const role = (Sync.role && Sync.role() === 'employee')
      ? ('партнёр' + (Sync.memberName && Sync.memberName() ? ': ' + Sync.memberName() : ''))
      : 'владелец';
  el.className = pending ? 'alert' : 'alert success';
  el.innerHTML = '<svg class="icon"><use href="#i-' + (pending ? 'clock' : 'check-circle') + '"/></svg><span>'
               + 'Вход: <b>' + escapeHtml(login) + '</b> (' + escapeHtml(role) + ')<br>'
               + (pending ? ('Ждут отправки: ' + pending + '. Уйдут при первой связи.') : '')
               + '</span>';
}
async function syncNowFromSettings(){
  if(!window.Sync || !Sync.isConfigured()){ toast('Синхронизация не настроена'); return; }
  const r = await Sync.syncNow('вручную');
  toast(r.ok ? ('Готово. Отправлено: '+(r.sent||0)+', получено: '+(r.received||0)) : ('Не вышло: '+r.error));
  await renderSyncStatusBox();
}

/* Индекс byUid у «истории» не уникальный (техническое ограничение
   IndexedDB) — сама база не мешает одной и той же серверной записи
   осесть локально дважды под разными id. recalcStock теперь защищён от
   этого (считает по уникальным uid), но сами дубли всё равно засоряют
   «Историю» — эта функция физически убирает лишние копии, оставляя по
   каждому uid одну (самую свежую по updatedAt). */
async function dedupeLocalHistory(){
  const all = await getAll('history');
  const keep = new Map();
  const dropIds = [];
  all.forEach(h=>{
    if(!h.uid) return;   // у самодельных легаси-записей без uid дублей не бывает
    const prev = keep.get(h.uid);
    if(!prev){ keep.set(h.uid, h); return; }
    const newer = (Number(h.updatedAt)||0) > (Number(prev.updatedAt)||0) ? h : prev;
    const older = newer === h ? prev : h;
    keep.set(h.uid, newer);
    dropIds.push(older.id);
  });
  for(const id of dropIds){ await del('history', id); }
  return dropIds.length;
}

/* Обычная синхронизация подтягивает только то, что изменилось после курсора,
   и пересчитывает остаток лишь у «задетых» этим товаров. Если у устройства
   когда-то был провал (не докачало часть истории, приложение закрылось
   на середине и т.п.), с этим курсором оно так и останется в неведении —
   различие с другим телефоном само не исчезнет. Здесь курсор сбрасывается
   в ноль (перекачивается вся история заново), убираются дубли записей,
   если они успели накопиться, и остаток пересчитывается у всех товаров
   подряд, а не только у «задетых» — на случай, если локальные записи и
   так были верны, а разошёлся только закэшированный остаток. */
async function fullResyncFromSettings(){
  if(!window.Sync || !Sync.isConfigured()){ toast('Синхронизация не настроена'); return; }
  if(!confirm('Полностью пересинхронизировать данные с сервером?\n\nПрограмма заново скачает всю историю операций, уберёт задвоенные записи (если есть) и пересчитает остатки на этом устройстве. Нужно, если остатки не совпадают с другим телефоном. На большом складе может занять минуту.')) return;
  toast('Пересинхронизация…');
  await window.put('settings', {key:'syncCursor', value: 0});
  const r = await Sync.syncNow('полная пересинхронизация');
  const dupCount = await dedupeLocalHistory();
  const all = await getAllLive('products');
  for(const p of all){ await recalcStock(p.sku); }
  toast(r.ok
    ? ('Готово. Остатки пересчитаны у ' + all.length + ' ' + pluralTovar(all.length) + (dupCount ? ('; убрано дублей: ' + dupCount) : '') + '.')
    : ('Не вышло: ' + r.error));
  await renderSyncStatusBox();
  await renderStock();
}
/* После выхода данные склада с устройства стираются: за этим компьютером
   может работать другой человек со своим аккаунтом. Всё хранится на
   сервере и вернётся при следующем входе — поэтому сначала досылаем то,
   что ещё не уехало, и предупреждаем, если дослать не вышло. */
async function syncSignOut(){
  if(!confirm('Выйти из аккаунта на этом устройстве?\n\nДанные склада сохранены на сервере и вернутся, когда войдёте снова. С этого устройства они будут убраны.')) return;
  if(navigator.onLine){ try{ await Sync.syncNow('выход'); }catch(e){} }
  const left = await countUnsent();
  if(left > 0 && !confirm('Не отправлено на сервер: ' + left + ' изменений (нет связи?). При выходе они пропадут.\n\nВсё равно выйти?')) return;
  await Sync.signOut();
  await wipeAccountData();
  location.reload();
}

async function initSync(){
  if(!window.Sync || !Sync.isConfigured()) { setSyncLine(describeSync('signed-out')); return; }
  Sync.onStatus((state, detail)=> setSyncLine(describeSync(state, detail)));
  window.refreshAfterSync = refreshAfterSync;

  const started = await Sync.start();
  if(started && await applyIncomingTransfers()) await renderStock();
  await moveToNewAddressIfOld(started);
  /* Сети нет, но человек уже входил — работаем на устройстве, а обмен
     начнётся, когда связь появится. Окно входа показываем, только если
     входа действительно нет. */
  if(!started){
    if(Sync.secondStepPending()){ /* окно с кодом уже открыто */ }
    else if(Sync.hasOfflineSession()){
      setSyncLine(describeSync('offline'));
      const again = async ()=>{ if(await Sync.start()) window.removeEventListener('online', again); };
      window.addEventListener('online', again);
    } else openPinModal(location.hash === '#register' ? 'register' : 'login');   // с лендинга — сразу регистрация
  }
  await applyRoleUI();
  if(started) await askEmailIfNeeded();
}

/* 2026-10-20 приложение переехало на https://sklad24.github.io. Данные
   телефона привязаны к адресу сайта, поэтому старое приложение сначала
   досылает всё неотправленное на сервер и только потом уходит на новый
   адрес (там после входа всё скачается). Не вышло — остаёмся и просим сеть. */
const NEW_SITE = 'https://sklad24.github.io/';
async function moveToNewAddressIfOld(started){
  if(location.hostname === 'sklad24.github.io') return showMoved(started);
  // без сети новый адрес не откроется (он ещё не сохранён на телефоне) — переедем позже
  if(location.hostname !== 'mme010113-alt.github.io' || !navigator.onLine) return;
  try{ if(started && navigator.onLine) await Sync.syncNow('переезд'); }catch(e){}
  let left = 0, hasLocal = false;
  try{ left = await countUnsent(); hasLocal = (await getAllLive('products')).length > 0; }catch(e){}
  if(left === 0 && (started || !hasLocal)){ location.replace(NEW_SITE); return; }
  toast('Приложение переехало на sklad24.github.io. Нужна сеть, чтобы сначала отправить изменения (' + left + ').');
}

/* 2026-11-29 склад переехал на izisklad.ru/app (сервер в России). Старый адрес
   сначала досылает всё неотправленное, потом показывает окно с новым адресом.
   «Продолжить здесь» прячет его до следующего открытия: то, что внесут здесь,
   доносится на новый сервер отдельно (tools/migrate.js delta). */
const MOVED_TO = 'https://izisklad.ru/app/';
async function showMoved(started){
  if(!navigator.onLine || document.getElementById('movedBox')) return;
  try{ if(started) await Sync.syncNow('переезд'); }catch(e){}
  let left = 0;
  try{ left = await countUnsent(); }catch(e){}
  if(left > 0){ toast('Склад переехал на izisklad.ru/app. Сначала нужно отправить изменения: ' + left); return; }
  const login = window.Sync && Sync.lastLogin ? Sync.lastLogin() : '';
  const d = document.createElement('div');
  d.id = 'movedBox';
  d.style.cssText = 'position:fixed;inset:0;z-index:100000;overflow:auto;background:#05070F;color:#fff;display:grid;place-items:center;padding:calc(20px + env(safe-area-inset-top)) 20px calc(20px + env(safe-area-inset-bottom));font:17px/1.5 Onest,system-ui,sans-serif';
  d.innerHTML = '<div style="width:100%;max-width:440px">'
    + '<button type="button" id="movedBack" style="background:none;border:0;color:#B8C4DA;font:inherit;padding:10px 0;min-height:44px;cursor:pointer">← Продолжить здесь</button>'
    + '<h2 style="font-size:26px;line-height:1.2;margin:14px 0 12px;color:#fff">Склад переехал</h2>'
    + '<p style="margin:0 0 14px;color:#D5DEEF">Товары, остатки и история уже на новом адресе. Войдите с тем же логином и паролем'
    + (login ? ': <b style="color:#fff">' + escapeHtml(login) + '</b>' : '') + '.</p>'
    + '<a href="' + MOVED_TO + '" target="_blank" rel="noopener" style="display:block;text-align:center;padding:16px;border-radius:16px;background:#0A5CFF;color:#fff;font-weight:700;text-decoration:none">Открыть izisklad.ru/app</a>'
    + '<p style="margin:16px 0 0;color:#B8C4DA;font-size:15px">На телефоне: откройте новый адрес в браузере и добавьте его на экран «Домой». Старую иконку потом можно убрать.</p></div>';
  document.body.appendChild(d);
  document.getElementById('movedBack').onclick = ()=> d.remove();
}

/* iPhone при повторном открытии восстанавливает прежнюю прокрутку, и
   «Панель» стартовала спрятанной под шапкой. Приложение всегда
   открывается с самого верха. */
try{ history.scrollRestoration = 'manual'; }catch(e){}
function hideSplash(){
  const el = document.getElementById('splashScreen');
  if(el) el.classList.add('hide');
  try{ window.scrollTo(0, 0); }catch(e){}
}

function syncInvActionUI(){
  document.getElementById('invActionsIdle').style.display = inventoryActive ? 'none' : 'flex';
  document.getElementById('invActionsActive').style.display = inventoryActive ? 'flex' : 'none';
  document.getElementById('invScanCard').style.display = inventoryActive ? 'block' : 'none';
}

async function updateProductCountPill(){
  const all = await getAllLive('products');
  const n = all.length;
  const word = n%10===1 && n%100!==11 ? 'товар' : (n%10>=2 && n%10<=4 && !(n%100>=12&&n%100<=14) ? 'товара' : 'товаров');
  document.getElementById('productCountPill').textContent = n.toLocaleString('ru-RU')+' '+word;
}

function showSection(name, btn){
  // сотруднику доступны только его вкладки
  if(isEmployee() && EMP_SECTIONS.indexOf(name) === -1){ name = 'stock'; btn = null; }
  document.querySelectorAll('main section').forEach(s=>s.classList.remove('active'));
  document.getElementById('sec-'+name).classList.add('active');
  document.querySelectorAll('nav.bottom button').forEach(b=>b.classList.remove('active'));
  if(btn) btn.classList.add('active');
  closeChromeMenu();
  try{ window.scrollTo(0,0); }catch(e){}
  if(name==='panel'){ focusForScanner(document.getElementById('scanInput')); renderReorderCard(); }
  if(name==='stock') renderStock();
  if(name==='inv') renderInvList();
  if(name==='returns') renderReturns();
  if(name==='settings') refreshSettingsSeg();
  if(name==='admin'){ loadAdminUsers(); applyMasterUI(); renderSnapshots(); renderStorageStatus(); }
  if(name==='history') renderHistory();
  if(name==='stats') { renderStats(); renderReports(); }
  if(name==='settings'){ renderSyncStatusBox(); renderSoundRows(); renderAccountsCard(); }
  if(name==='finance') { renderFinance(currentFinancePeriod, null); renderFinSubTab(); }
  if(name==='balance') { renderBalance(currentBalancePeriod, null); }
}
/* Переход с плитки: подсвечиваем и кнопку нижнего меню этого раздела. */
function goSection(name){
  showSection(name, document.querySelector('nav.bottom button[onclick*="\'' + name + '\'"]'));
}
function openSettings(){
  closeChromeMenu();
  showSection('settings', null);
}

