/* «Склад»: Роли (владелец/партнёр), главное устройство, настройки, логотип. */
/* ============================================================
   РОЛИ: владелец или сотрудник (кабинет с урезанным доступом)
   ============================================================ */
function isEmployee(){
  return !!(window.Sync && Sync.role && Sync.role() === 'employee');
}
const EMP_SECTIONS = ['stock','returns','history','balance','settings'];

/* Кэш состава сотрудников и «кто я» — заполняется в applyRoleUI. */
window.__wsMembers = [];
window.__empMemberId = null;
window.__empName = '';

function wsMemberIdByName(name){
  const m = (window.__wsMembers || []).find(x=> (x.name || '') === String(name || '').trim());
  return m ? m.member_id : undefined;
}
/* Для кабинета партнёра: строка баланса относится ко мне?
   Начисления с продаж — общие (без имени и memberId), их видят все партнёры.
   Именные строки (выплаты конкретному) — только тот партнёр. */
function matchesEmployeeScope(row){
  if(!isEmployee()) return true;
  if(!row.memberId && !row.employee) return true;                       // общий пул
  if(window.__empMemberId && row.memberId) return row.memberId === window.__empMemberId;
  return (row.employee || '') === (window.__empName || '');
}

async function applyRoleUI(){
  const emp = isEmployee();
  document.body.classList.toggle('is-employee', emp);

  if(emp){
    window.__empName = (window.Sync && Sync.memberName) ? Sync.memberName() : '';
    try{ window.__empMemberId = await Sync.myMemberId(); }catch(e){ window.__empMemberId = null; }
    window.__wsMembers = [];
  } else {
    window.__empName = ''; window.__empMemberId = null;
    try{ window.__wsMembers = (window.Sync && Sync.listMembers) ? await Sync.listMembers() : []; }catch(e){ window.__wsMembers = []; }
  }

  // нижняя панель: партнёру — Склад, Возвраты, История, Баланс
  document.querySelectorAll('nav.bottom button').forEach(b=>{
    const m = /showSection\('(\w+)'/.exec(b.getAttribute('onclick') || '');
    const name = m && m[1];
    b.hidden = emp && !['stock','returns','history','balance'].includes(name);
  });

  // Баланс: партнёру без инструментов, свой заголовок
  const ot = document.getElementById('balOwnerTools');
  if(ot) ot.hidden = emp;
  const tierCard = document.getElementById('balByTierCard');
  if(tierCard) tierCard.hidden = emp;   // «Продажи по ставкам» — только владельцу
  const bh = document.getElementById('balHead');
  const bs = document.getElementById('balSub');
  if(bh) bh.textContent = emp ? 'Мои выплаты' : 'Баланс партнёров';
  if(bs) bs.textContent = emp
    ? 'Начисляется с каждой продажи'
    : 'Начисляется автоматически с каждого «Расхода». Галочкой отмечайте выплаченное.';

  // Настройки: сотруднику оставляем только карточку «Синхронизация»
  document.querySelectorAll('#sec-settings .card').forEach(c=>{
    c.hidden = emp && !c.hasAttribute('data-emp');
  });
  // три точки на «Складе» и «Истории», «+» на «Возвратах» — действия владельца
  const sa = document.getElementById('stockActions');
  if(sa) sa.hidden = emp;
  const ha = document.getElementById('historyActions');
  if(ha) ha.hidden = emp;
  // у партнёра нет галочек — и счётчик «Выбрано: 0» ему ни к чему
  ['invoiceSelCount','historySelCount'].forEach(id=>{ const el = document.getElementById(id); if(el) el.hidden = emp; });
  const ra = document.getElementById('returnsActions');
  if(ra) ra.hidden = emp;
  // на «Складе» у партнёра в фильтре только сортировка — поставщиков он не видит
  const supFil = document.getElementById('supplierFilter');
  if(supFil && emp) supFil.value = '';
  const supBlock = document.getElementById('stockSupplierBlock');
  if(supBlock) supBlock.hidden = emp;
  // партнёру в фильтре «Истории» незачем «Корректировка» — он их не видит
  const corrOpt = document.querySelector('#historyFilter option[value="Корректировка"]');
  if(corrOpt) corrOpt.hidden = emp;

  // сотрудника уводим с закрытых для него вкладок
  const active = document.querySelector('main section.active');
  if(emp && (!active || !EMP_SECTIONS.includes(active.id.replace('sec-','')))){
    showSection('stock', document.querySelector('nav.bottom button[onclick*="\'stock\'"]'));
  }

  if(!emp) renderMembersCard();
  renderWsSwitch();
  // «Баланс» и начисления — только в складах из fullWorkspaces
  // без входа (только это устройство) признак не трогаем — помним прежний
  try{ const ws = await Sync.workspaceOwnerId(); if(ws) setFullWorkspace((window.SYNC_CONFIG && SYNC_CONFIG.fullWorkspaces || []).includes(ws) || Sync.slotIsFull() || await Sync.accountIsFull()); }catch(e){}
  // служебные кнопки — только хозяину сервиса (и только в своём складе)
  const admin = !emp && window.Sync && Sync.isAdmin ? await Sync.isAdmin() : false;
  document.body.classList.toggle('is-admin', admin);
  if(!admin && document.getElementById('sec-admin').classList.contains('active')) showSection('panel', null);

  // партнёру — только системная клавиатура телефона
  try{ refreshSoftKeyboardMode(); }catch(e){}

  // перерисовать открытый раздел под новую роль
  if(active){
    const nm = active.id.replace('sec-','');
    if(nm === 'stock') renderStock();
    else if(nm === 'card') renderCard();
    else if(nm === 'history') renderHistory();
    else if(nm === 'balance') renderBalance(currentBalancePeriod, null);
    else if(nm === 'settings') loadSettingsForm();
  }
}
window.applyRoleUI = applyRoleUI;

function toggleEmployeeLogin(){
  const bg = document.getElementById('pinModalBg');
  openPinModal(bg.dataset.emp === '1' ? 'login' : 'partner');
}

/* ---- карточка «Партнёры» в настройках (владелец) ---- */
async function renderMembersCard(){
  const codeEl = document.getElementById('inviteCodeView');
  if(codeEl && window.Sync && Sync.inviteCode){
    let code = Sync.inviteCode();
    if(!code && Sync.ensureInviteCode){ try{ code = await Sync.ensureInviteCode(); }catch(e){} }
    codeEl.textContent = code || '—';
  }
  const box = document.getElementById('membersList');
  if(!box) return;
  const members = window.__wsMembers || [];
  if(!members.length){
    box.innerHTML = emptyLine('', 'Партнёров пока нет. Передайте код выше.');
    return;
  }
  box.innerHTML = members.map(m=>`
    <div class="row-item">
      <div class="rmain"><div class="rname">${escapeHtml(m.name || 'Партнёр')}</div>
        <div class="rmeta">с ${new Date(m.created_at).toLocaleDateString('ru-RU')}</div></div>
      <div class="rside">
        <button class="icon-btn" onclick="removeMemberUI('${escapeAttr(m.member_id)}')" aria-label="Убрать партнёра"><svg class="icon"><use href="#i-trash"/></svg></button>
      </div>
    </div>`).join('');
}
async function copyInviteCode(){
  let code = (window.Sync && Sync.inviteCode) ? Sync.inviteCode() : '';
  if(!code && window.Sync && Sync.ensureInviteCode){ try{ code = await Sync.ensureInviteCode(); }catch(e){} }
  if(!code){ toast('Код появится после входа и связи с сервером'); return; }
  const el = document.getElementById('inviteCodeView');
  if(el) el.textContent = code;
  try{
    await navigator.clipboard.writeText(code);
    toast('Код скопирован: ' + code);
  }catch(e){ toast('Код: ' + code); }
}
async function rotateInvite(){
  if(!confirm('Сменить код приглашения? Старый перестанет работать.')) return;
  const r = await Sync.rotateInviteCode();
  if(!r.ok){ toast('Не вышло: ' + r.error); return; }
  renderMembersCard();
  toast('Новый код: ' + r.code);
}
async function removeMemberUI(memberId){
  if(!confirm('Убрать этого партнёра из пространства? Он потеряет доступ к складу.')) return;
  const r = await Sync.removeMember(memberId);
  if(!r.ok){ toast('Не вышло: ' + r.error); return; }
  window.__wsMembers = (window.__wsMembers || []).filter(m=> m.member_id !== memberId);
  renderMembersCard();
  toast('Партнёр убран');
}

/* Отметка «главное устройство» — только у этого телефона (localStorage),
   на сервер не ездит: иначе после синхронизации главными стали бы все. */
function isMasterDevice(){
  /* У дропшиперов, зарегистрировавшихся самостоятельно, галочки нет:
     импорт у них разрешён с любого устройства. */
  if(typeof isFullWorkspace === 'function' && !isFullWorkspace()) return true;
  try{ return localStorage.getItem('sklad-master-device') === '1'; }catch(e){ return false; }
}
function setMasterDevice(on){
  try{ localStorage.setItem('sklad-master-device', on ? '1' : '0'); }catch(e){}
  applyMasterUI();
  renderSnapshots();
  toast(on ? 'Это главное устройство: импорт разрешён' : 'Главное устройство снято');
}
function applyMasterUI(){
  const chk = document.getElementById('masterDeviceChk');
  if(chk) chk.checked = isMasterDevice();
  const btn = document.getElementById('importBtn');
  if(btn) btn.style.opacity = isMasterDevice() ? '' : '0.5';
  const show = isMasterDevice() && !isEmployee() ? '' : 'none';
  const pb = document.getElementById('masterPublishBtn'); if(pb) pb.style.display = show;
  const pc = document.getElementById('masterPublishCap'); if(pc) pc.style.display = show;
}
async function publishToAllPhones(){
  if(!window.Sync || !Sync.isConfigured()){ toast('Синхронизация не настроена'); return; }
  toast('Раздаю данные на все телефоны…');
  const r = await Sync.publishAsMaster();
  await renderSyncStatusBox();
  toast(r.ok
    ? ('Готово: сервер = этот телефон' + (r.removed ? ('; удалено лишнего на сервере: ' + r.removed) : '') + '. Остальные телефоны обновятся сами.')
    : ('Не вышло: ' + r.error));
  return r;
}
async function masterPublishFromSettings(){
  if(!confirm('Раздать данные ЭТОГО телефона на все?\n\nВсё, чего нет на этом телефоне, будет удалено с сервера, а остальные телефоны заменят свои данные на эти. Неотправленные правки на других телефонах пропадут.')) return;
  await publishToAllPhones();
}
function requestImport(){
  if(!isMasterDevice()){
    toast('Импорт только на главном устройстве. Отметьте галочку «Главное устройство» в «Панели управления»');
    return;
  }
  document.getElementById('importFile').click();
}

function loadSettingsForm(){
  applyMasterUI();
  document.getElementById('setCompany').value = settings.company;
  document.getElementById('setLowStock').value = settings.lowStock;
  document.getElementById('setSound').value = settings.sound?'1':'0';
  document.getElementById('setBlockNeg').value = settings.blockNeg?'1':'0';
  document.getElementById('setKbMode').value = skbMode();
  applyHeaderLogo();
  renderSoundRows();
  loadCommTiersForm();
  if(!isEmployee()) renderMembersCard();
  showAppVersion();
}

/* Версию берём из имени кеша — его поднимает выкладка, так что это ровно
   то, что сейчас лежит на устройстве. Иначе не понять, дошли правки или нет. */
async function showAppVersion(){
  const el = document.getElementById('appVersion');
  if(!el) return;
  let v = 'без кеша';
  try{
    const keys = await caches.keys();
    const k = keys.filter(x=>x.indexOf('sklad-')===0).sort().pop();
    if(k) v = k.replace('sklad-','');
  }catch(e){}
  el.textContent = v;
}
async function saveSettings(){
  settings.company = document.getElementById('setCompany').value.trim() || 'Склад';
  settings.lowStock = Number(document.getElementById('setLowStock').value)||5;
  settings.sound = document.getElementById('setSound').value==='1';
  settings.blockNeg = document.getElementById('setBlockNeg').value==='1';
  setSkbMode(document.getElementById('setKbMode').value);
  await saveAppSettings();
  refreshSoftKeyboardMode();
  document.getElementById('companyTitle').textContent = settings.company.toUpperCase();
  toast('Настройки сохранены');
  await renderStock();
}

function applyHeaderLogo(){
  const src = settings.logoDataUrl || 'icon-192.png';
  const headerImg = document.getElementById('headerLogoImg');
  if(headerImg) headerImg.src = src;
  const previewImg = document.getElementById('logoPreviewImg');
  if(previewImg) previewImg.src = src;
}
function handleLogoUpload(e){
  const file = e.target.files[0];
  if(!file) return;
  if(!file.type.startsWith('image/')){ toast('Выберите файл изображения'); e.target.value=''; return; }
  if(file.size > 900*1024){ toast('Файл слишком большой — выберите картинку до 900 КБ'); e.target.value=''; return; }
  const reader = new FileReader();
  reader.onload = async (ev)=>{
    settings.logoDataUrl = ev.target.result;
    await saveAppSettings();
    applyHeaderLogo();
    toast('Логотип обновлён');
  };
  reader.readAsDataURL(file);
  e.target.value='';
}
async function resetLogo(){
  delete settings.logoDataUrl;
  await saveAppSettings();
  applyHeaderLogo();
  toast('Возвращён стандартный логотип');
}

function generateEAN13(){
  let digits = '2' + String(Math.floor(Math.random()*10));
  for(let i=0;i<10;i++) digits += Math.floor(Math.random()*10);
  let sum = 0;
  for(let i=0;i<12;i++){ sum += Number(digits[i]) * (i%2===0 ? 1 : 3); }
  const check = (10 - (sum % 10)) % 10;
  return digits + check;
}
async function generateBarcodeForModal(){
  let code;
  const existing = await getAllLive('products');
  do { code = generateEAN13(); } while(existing.some(p=>p.barcode===code));
  document.getElementById('pmBarcode').value = code;
}

function printQRForModal(){
  const name = document.getElementById('pmName').value.trim() || 'Товар';
  const barcode = document.getElementById('pmBarcode').value.trim();
  const sku = document.getElementById('pmSku').value.trim();
  if(!barcode && !sku){ toast('Сначала укажите SKU или штрихкод'); return; }
  const price = Number(document.getElementById('pmPrice').value) || 0;
  openBarcodeSheet([{name, barcode, sku, price}]);
}


/* ---- несколько складов: переключатель ----
   Партнёр может работать на нескольких дропшиперов. Список складов и
   выбранный — в Sync (sklad-ws-list / sklad-active-ws); смена склада
   перезапускает приложение на базе этого склада. */
/* Склады на этом устройстве: полоска над товарами. Тап — перейти на другой
   склад, не выходя из аккаунта. «+ Склад» — войти в ещё один. */
function renderSlotSeg(){
  const el = document.getElementById('slotSeg');
  if(!el || !window.Sync || !Sync.slots) return;
  const active = Sync.activeSlotId();
  el.innerHTML = Sync.slots().map((s, i)=> {
    const on = s.id === active;
    return `<button type="button" class="${on ? 'active' : ''}"${on ? ' aria-selected="true"' : ''} onclick="pickSlot('${escapeAttr(s.id)}')">Склад ${i + 1}</button>`;
  }).join('') + `<button type="button" onclick="addSlot()"><svg class="icon"><use href="#i-plus"/></svg>Склад</button>`;
}
function pickSlot(id){
  if(id === Sync.activeSlotId()) return;
  toast('Открываю склад…');
  Sync.switchSlot(id);
}
async function addSlot(){
  if(!(window.Sync && Sync.multiWarehouse())){ Sync.beginAddSlot(); return; }
  const name = prompt('Название нового склада:', 'Склад ' + (warehouseList().length + 1));
  if(name === null) return;
  toast('Создаю склад…');
  const r = await Sync.createWarehouse(name.trim());
  if(!r.ok){ toast('Не вышло: ' + r.error); return; }
  Sync.switchWorkspace(r.id);
}
/* Склады, между которыми можно переключаться: с сервера (один аккаунт) или,
   по-старому, входы, сохранённые на этом устройстве. */
function warehouseList(){
  if(window.Sync && Sync.multiWarehouse()) return Sync.workspaces().map(w=> ({id: w.id, name: w.name, owner: w.role === 'owner'}));
  return Sync.slots().map((s, i)=> ({id: s.id, name: 'Склад ' + (i + 1), owner: true}));
}
function warehouseActive(){ return Sync.multiWarehouse() ? (Sync.activeWorkspace() || 'own') : Sync.activeSlotId(); }
function pickWarehouse(id){
  if(!Sync.multiWarehouse()) return pickSlot(id);
  closeWarehousePicker();
  if(id === warehouseActive()) return;
  toast('Открываю склад…');
  Sync.switchWorkspace(id);
}
/* «⋯» → «Выбрать склад»: второе окно поверх с перечнем складов. Список сразу
   обновляем с сервера: склад могли создать на другом устройстве. */
async function openWarehousePicker(){
  if(!window.Sync || !Sync.slots) return;
  renderWarehousePicker();
  if(Sync.multiWarehouse()){ await Sync.resolveMembership(); renderWarehousePicker(); }
}
function renderWarehousePicker(){
  const active = warehouseActive();
  document.getElementById('warehouseSheetList').innerHTML = warehouseList().map(s=> {
    const on = s.id === active;
    return `<button type="button" class="sheet-row${on ? ' on' : ''}" onclick="pickWarehouse('${escapeAttr(s.id)}')">
      <span class="sheet-ico"><svg class="icon"><use href="#i-box"/></svg></span>${escapeHtml(s.name)}
      <span class="sheet-chev">${on ? '✓' : '›'}</span>
    </button>`;
  }).join('');
  document.getElementById('warehouseSheetBg').classList.add('show');
  document.getElementById('warehouseSheet').classList.add('show');
}
function closeWarehousePicker(){
  document.getElementById('warehouseSheetBg').classList.remove('show');
  document.getElementById('warehouseSheet').classList.remove('show');
}
/* Раздел выбран: шторка закрывается, открываются настройки на этом разделе.
   Если у этого входа раздела нет (например, «Партнёры» у партнёра), refreshSettingsSeg покажет первый доступный. */
function openAdminPanel(){ closeProfileSheet(); showSection('admin', null); }
function openSettingsAt(g){
  closeProfileSheet();
  window.__setGroup = g;
  showSection('settings', null);
}

/* Настройки по разделам: сверху переключатель, внизу — только карточки выбранного раздела. */
function setSettingsGroup(g){
  window.__setGroup = g;
  document.querySelectorAll('#sec-settings .card[data-group]').forEach(c=> c.classList.toggle('set-hidden', c.dataset.group !== g));
  document.querySelectorAll('#setSeg button').forEach(b=>{ const on = b.dataset.g === g; b.classList.toggle('active', on); b.setAttribute('aria-selected', String(on)); });
}
/* Раздел без видимых карточек (например, «Партнёры» у партнёра) — кнопку прячем. */
function refreshSettingsSeg(){
  /* Видимость считаем без нашего же скрытия по разделу — иначе неактивные разделы пропадают из переключателя */
  document.querySelectorAll('#sec-settings .card[data-group]').forEach(c=> c.classList.remove('set-hidden'));
  const have = {};
  document.querySelectorAll('#sec-settings .card[data-group]').forEach(c=>{ if(!c.hidden && getComputedStyle(c).display !== 'none') have[c.dataset.group] = true; });
  document.querySelectorAll('#setSeg button').forEach(b=> b.hidden = !have[b.dataset.g]);
  if(!have[window.__setGroup]){ const first = ['account','store','partners'].find(g=> have[g]); if(first) setSettingsGroup(first); }
  else setSettingsGroup(window.__setGroup);
}

/* Копия товара на другой склад: штуки в том же количестве приходуются там
   при первом открытии того склада. Здесь ничего не списывается. Очередь
   копий общая для устройства. */
const TRANSFER_KEY = 'sklad-transfers', TRANSFER_DONE_KEY = 'sklad-transfers-done';
function readTransferKey(k){
  try{ const v = JSON.parse(localStorage.getItem(k) || 'null'); return Array.isArray(v) ? v : []; }catch(e){ return []; }
}
function warehouseName(id){ const w = warehouseList().find(x=> x.id === id); return w ? w.name : 'другой склад'; }
function openTransferAll(){
  if(isEmployee()) return;
  const others = warehouseList().filter(w=> w.owner && w.id !== warehouseActive());
  if(!others.length){ toast('Сначала добавьте второй склад: «⋯» → «Добавить склад»'); return; }
  transferAllTo(others[0].id);
}
async function transferAllTo(targetId){
  const products = (await getAllLive('products')).filter(p=> !p.deletedAt);
  if(!products.length){ toast('На складе нет товаров для переноса'); return; }
  const items = products.map(p=> ({
    sku: p.sku, name: p.name, category: p.category || '', supplier: p.supplier || '', barcode: p.barcode || '',
    cost: p.cost || 0, price: p.price || 0, commissionPercent: p.commissionPercent || 0,
    taxPercent: p.taxPercent || 0, packaging: p.packaging || 0, deliveryDiscount: p.deliveryDiscount || 0,
    qty: Math.max(0, Number(p.totalStock) || 0)
  }));
  const pieces = items.reduce((s, it)=> s + it.qty, 0);
  const target = warehouseName(targetId);
  if(!confirm('Скопировать товар на «' + target + '»?\n\n'
            + 'Товаров: ' + products.length + ', штук: ' + pieces + '.\n'
            + 'Штуки появятся на том складе в том же количестве. Здесь они остаются — ничего не списывается. Продажи, комиссия и выплаты не меняются.')) return;

  const id = newUid();
  const queue = readTransferKey(TRANSFER_KEY);
  queue.push({id, to: targetId, from: warehouseActive(), created: Date.now(), items});
  try{ localStorage.setItem(TRANSFER_KEY, JSON.stringify(queue)); }catch(e){}
  if(window.Sync && Sync.syncNow) Sync.syncNow('перенос на другой склад');
  toast('Товар скопирован. Откройте «' + target + '», штуки появятся там');
  await renderStock();
}
/* Приходуем переносы, пришедшие на этот склад (один раз на перенос). */
async function applyIncomingTransfers(){
  const cur = warehouseActive();
  const doneList = readTransferKey(TRANSFER_DONE_KEY);
  const done = new Set(doneList);
  const mine = readTransferKey(TRANSFER_KEY).filter(t=> t.to === cur && !done.has(t.id + '@' + cur));
  if(!mine.length) return 0;
  for(const t of mine){
    for(const it of t.items){
      let p = await get('products', it.sku);
      if(!p || p.deletedAt){
        p = {sku: it.sku, name: it.name, category: it.category, supplier: it.supplier, barcode: it.barcode,
             cost: it.cost, price: it.price, commissionPercent: it.commissionPercent, taxPercent: it.taxPercent,
             packaging: it.packaging, deliveryDiscount: it.deliveryDiscount, totalStock: 0, updatedAt: Date.now()};
        await put('products', p);
      }
      if(it.qty > 0){
        await logHistory('Корректировка', p.barcode, p, it.qty, {delta: it.qty, extra:{transfer:{id: t.id, from: t.from}}});
        await new Promise(r=> setTimeout(r, 0));
        await recalcStock(it.sku);
      }
    }
    done.add(t.id + '@' + cur);
  }
  try{ localStorage.setItem(TRANSFER_DONE_KEY, JSON.stringify([...done])); }catch(e){}
  toast('Пришёл перенос товара с другого склада: ' + mine.length);
  return mine.length;
}

function renderWsSwitch(){
  const btn = document.getElementById('wsSwitchBtn');
  if(!btn || !window.Sync || !Sync.workspaces) return;
  // партнёру кнопка нужна всегда — через неё он подключает новые склады
  btn.hidden = !(Sync.workspaces().length > 1 || isEmployee());
}
function openWsSwitcher(){
  const list = (window.Sync && Sync.workspaces) ? Sync.workspaces() : [];
  const active = Sync.activeWorkspace();
  document.getElementById('wsList').innerHTML = list.map(w=>{
    const on = w.id === active;
    return `<button type="button" class="ws-item${on ? ' on' : ''}" onclick="pickWorkspace('${escapeAttr(w.id)}')">
      <span class="ws-dot"></span>
      <span class="ws-name">${escapeHtml(w.name)}<small>${w.id === 'own' || (w.role === 'owner') ? 'владелец' : 'партнёр'}</small></span>
      ${on ? '<svg class="icon"><use href="#i-check"/></svg>' : ''}
    </button>`;
  }).join('') || '<div class="t-small">Пока нет ни одного склада.</div>';
  document.getElementById('wsJoinCode').value = '';
  document.getElementById('wsJoinError').classList.remove('show');
  document.getElementById('wsJoinBox').hidden = !isEmployee();
  document.getElementById('wsModalBg').classList.add('show');
}
function closeWsSwitcher(){
  document.getElementById('wsModalBg').classList.remove('show');
}
function pickWorkspace(id){
  if(id === Sync.activeWorkspace()){ closeWsSwitcher(); return; }
  toast('Открываю склад…');
  Sync.switchWorkspace(id);
}
async function joinAnotherWorkspace(){
  const code = (document.getElementById('wsJoinCode').value || '').trim();
  const err = document.getElementById('wsJoinError');
  if(!code){ err.textContent = 'Введите код приглашения'; err.classList.add('show'); return; }
  const r = await Sync.joinWorkspace(code, '');
  if(!r.ok){ err.textContent = r.error || 'Не удалось подключить'; err.classList.add('show'); return; }
  toast('Склад подключён');   // joinWorkspace сам открывает новый склад (перезапуск)
}

/* ---- полный кабинет («Баланс», ставки, начисления) ----
   Только у склада хозяина сервиса и его партнёров. Признак помним на
   устройстве, чтобы при запуске без сети не мелькал лишний раздел. */
function isFullWorkspace(){ try{ return localStorage.getItem(slotKey('sklad-full-ws')) === '1'; }catch(e){ return false; } }
function setFullWorkspace(on){
  try{ localStorage.setItem(slotKey('sklad-full-ws'), on ? '1' : '0'); }catch(e){}
  document.body.classList.toggle('is-full', !!on);
  const active = document.querySelector('main section.active');
  if(!on && active && active.id === 'sec-balance') showSection('stock', document.querySelector('nav.bottom button[onclick*="\'stock\'"]'));
}
document.body.classList.toggle('is-full', isFullWorkspace());

/* ---- «Аккаунты клиентов» (только главный аккаунт) ---- */
let adminAccounts = [];
async function renderAccountsCard(){
  const box = document.getElementById('accountsList');
  if(!box || !document.body.classList.contains('is-admin')) return;
  box.innerHTML = '<div class="t-small">Загружаю…</div>';
  const r = await Sync.adminListAccounts();
  if(!r.ok){ box.innerHTML = '<div class="t-small">Не удалось загрузить: ' + escapeHtml(r.error || '') + '</div>'; return; }
  adminAccounts = r.rows;
  const d = v => v ? new Date(v).toLocaleDateString('ru-RU') : '—';
  box.innerHTML = adminAccounts.map((a, i)=>{
    const login = String(a.email || '').replace(/@sklad.app$/, '');
    const what = Number(a.partner_of) > 0 ? 'партнёр' : (Number(a.products) + ' товаров');
    return `<div class="row-item">
      <div class="rmain"><div class="rname">${escapeHtml(login)}</div>
        <div class="rmeta">${what} · с ${d(a.created_at)} · вход ${d(a.last_sign_in_at)}</div></div>
      <div class="rside"><button class="btn ghost sm" style="width:auto;" onclick="adminResetPassword(${i})">Пароль</button></div>
    </div>`;
  }).join('') || '<div class="t-small">Аккаунтов нет.</div>';
}
async function adminResetPassword(i){
  const a = adminAccounts[i]; if(!a) return;
  const login = String(a.email || '').replace(/@sklad.app$/, '');
  const pass = prompt('Новый временный пароль для «' + login + '» (не короче 6 символов):');
  if(pass === null) return;
  if(pass.trim().length < 6){ toast('Пароль — не короче 6 символов'); return; }
  const r = await Sync.adminSetPassword(a.id, pass.trim());
  toast(r.ok ? ('Пароль для «' + login + '» изменён. Передайте его человеку') : ('Не вышло: ' + r.error));
}

/* Высота шапки приложения — чтобы закреплённая шапка склада становилась ровно под ней */
function measureChrome(){ const h = document.querySelector("header.top"); if(h) document.documentElement.style.setProperty("--chrome-h", Math.round(h.getBoundingClientRect().bottom) + "px"); }
window.addEventListener("resize", measureChrome);
window.addEventListener("load", measureChrome);
