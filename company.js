/* company.js — страница компании GEO-Реестра.
   База: данные замера из data.js. Поверх — оверлей одобренных модерацией правок владельца (Supabase, georeestr_edits).
   Подтверждение владения: заявка (georeestr_claims), статусы «на проверке / одобрена / отклонена».
   Работает в двух режимах:
     1) company.html?id=... — динамический рендер всей карточки (фолбэк и для будущих компаний из базы);
     2) статические страницы c/{id}.html — база уже в HTML, скрипт только добавляет оверлей и блок владельца. */
(function(){
'use strict';
var cfg = window.GEOREESTR_SB || null;
var sb = null;
if (cfg && window.supabase) {
  sb = window.supabase.createClient(cfg.url, cfg.key, { auth: { storageKey: cfg.storageKey } });
}

var INBOX = 'https://geo-upgrade-inbox.dafna-acid.workers.dev/lead';
var RELAY_SECRET = 'gu_-8LBI_jtmp8EF4vLHt2Xx1I3A6YZ_7Az';
var PAGES_BASE = 'https://geo-upgrade.github.io/georeestr/';

var CID = '';
var IS_STATIC = false;
var verified = false;
var mine = false;
var pendingClaim = null;
var myEdits = [];
var overlay = null;

var ESC = { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' };
function esc(s){
  return String(s == null ? '' : s).replace(/[&<>"']/g, function(ch){ return ESC[ch] || ch; });
}

function data(){
  return window.GEOREESTR_DEMO || { sectors: [], companies: [] };
}
function findCompany(id){
  var list = data().companies;
  for (var i=0;i<list.length;i++){ if (list[i].id === id) return list[i]; }
  return null;
}
function sectorName(slug){
  var list = data().sectors;
  for (var i=0;i<list.length;i++){ if (list[i].slug === slug) return list[i].name; }
  return slug || '';
}

function toast(msg){
  var t = document.getElementById('toast');
  if (!t){
    t = document.createElement('div');
    t.id = 'toast';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.style.display = 'block';
  clearTimeout(toast._t);
  toast._t = setTimeout(function(){ t.style.display = 'none'; }, 3200);
}

async function who(){
  if (!sb) return null;
  var r = await sb.auth.getSession();
  return (r && r.data && r.data.session) ? r.data.session.user : null;
}

/* ---------- динамический рендер карточки (company.html) ---------- */
function metricText(c){
  if (c.score != null) return 'AI Visibility Score ' + c.score;
  if (c.dfi != null) return 'DFI ' + c.dfi + ' / 10';
  return '';
}
function metricDetail(c){
  if (c.score != null){
    var parts = [];
    if (c.mentions != null) parts.push(c.mentions + ' упоминание(й) в 79 запросах');
    if (c.first_places != null) parts.push('первых мест: ' + c.first_places + ' (×3 балла)');
    return parts.join(' · ');
  }
  if (c.dfi != null) return 'Оценка лаборатории по шкале 0–10.';
  return '';
}
function renderDynamic(c){
  document.title = c.name + ' · ' + sectorName(c.sector) + ' · GEO-Реестр';
  var crumb = document.getElementById('c-crumb');
  if (crumb) crumb.innerHTML = 'ЗАМЕР №001 · 06.10.2026 · <a href="https://geo-upgrade.ru/top-160-tomsk.html">ТОП-160 ТОМСКА</a> · <a href="' + PAGES_BASE + 'index.html">КАТАЛОГ</a>';
  var h1 = document.getElementById('c-title');
  if (h1) h1.textContent = c.name;
  var meta = document.getElementById('c-meta');
  if (meta) meta.textContent = 'Категория: ' + sectorName(c.sector) + (c.direction && c.direction !== 'широкий профиль' ? ' · направление: ' + c.direction : '');
  var card = document.getElementById('c-metric');
  if (card){
    card.innerHTML = '<b class="dfi">' + esc(metricText(c)) + '</b><p class="desc" style="margin:8px 0 0">' + esc(metricDetail(c)) + '</p><p class="desc" style="margin:6px 0 0">' + esc(c.description || '') + '</p>';
  }
  var ld = document.getElementById('c-ld');
  if (ld){
    var d = { '@context':'https://schema.org', '@type':'Organization', name:c.name, description:(c.description || sectorName(c.sector)), isPartOf:{ '@type':'Dataset', name:'Топ-160 Томска · замер №001', url:'https://geo-upgrade.ru/top-160-tomsk.html' } };
    if (c.website) d.url = c.website;
    if (c.score != null) d.subjectOf = { '@type':'CreativeWork', name:'AI Visibility Score ' + c.score };
    ld.textContent = JSON.stringify(d);
  }
  var cn = document.createElement('link');
  cn.rel = 'canonical';
  cn.href = PAGES_BASE + 'c/' + encodeURIComponent(c.id) + '.html';
  document.head.appendChild(cn);
}

/* ---------- оверлей одобренных правок ---------- */
function applyOverlay(){
  if (!overlay) return;
  var p = overlay.payload || {};
  if (p.display_name){
    var h1 = document.getElementById('c-title');
    if (h1) h1.textContent = p.display_name;
    document.title = p.display_name + ' · GEO-Реестр';
  }
  var box = document.getElementById('c-owner-data');
  if (!box) return;
  var rows = [];
  if (p.about) rows.push(['Описание', p.about]);
  if (p.website) rows.push(['Сайт', p.website, true]);
  if (p.phone) rows.push(['Телефон', p.phone]);
  if (p.city) rows.push(['Город', p.city]);
  if (p.address) rows.push(['Адрес', p.address]);
  if (p.tg) rows.push(['Телеграм', p.tg, true]);
  if (p.vk) rows.push(['ВКонтакте', p.vk, true]);
  if (p.hours) rows.push(['Часы работы', p.hours]);
  if (!rows.length){ box.style.display = 'none'; return; }
  var html = '';
  rows.forEach(function(r){
    html += '<div class="orow"><b>' + esc(r[0]) + ':</b> ' + (r[2] ? '<a href="' + esc(r[1]) + '" target="_blank" rel="noopener">' + esc(r[1]) + '</a>' : esc(r[1])) + '</div>';
  });
  var dt = overlay.reviewed_at ? String(overlay.reviewed_at).slice(0,10) : '';
  box.innerHTML = '<div class="sec-h" style="margin-top:4px"><h2>Данные от владельца</h2>' + (dt ? '<span class="sub">обновлено ' + dt + '</span>' : '') + '</div><div class="card" style="padding:20px">' + html + '</div>';
  box.style.display = 'block';
}

/* ---------- блок владельца ---------- */
function pageUrl(){
  return IS_STATIC ? (location.pathname + location.search) : (PAGES_BASE + 'company.html?id=' + encodeURIComponent(CID));
}
function authUrl(mode){
  return PAGES_BASE + 'auth.html?mode=' + mode + '&next=' + encodeURIComponent(pageUrl());
}
function emailOfUser(u){
  return (u && u.email) ? u.email : '';
}
function roleName(r){
  return { owner:'владелец', employee:'сотрудник', agency:'агентство' }[r] || r;
}

function renderOwner(user){
  var box = document.getElementById('c-owner');
  if (!box) return;
  if (!sb){
    box.innerHTML = '<div class="card" style="padding:20px"><p class="desc" style="margin:0">Это ваша компания? Войдите в кабинет GEO-Реестра, чтобы подтвердить владение и бесплатно обновить карточку.</p></div>';
    return;
  }
  var html = '';
  if (verified){
    html += '<div class="verified-badge">✓ ПОДТВЕРЖДЕНО ВЛАДЕЛЬЦЕМ КОМПАНИИ</div>';
  }
  if (!user){
    html += '<div class="card" style="padding:20px"><b>Это ваша компания?</b>';
    html += '<p class="desc" style="margin:8px 0 14px">Подтвердите владение бесплатно: на карточке появится метка «Подтверждено владельцем», а вы сможете редактировать информацию через модерацию.</p>';
    html += '<div class="obtns"><a class="btn" href="' + esc(authUrl('register')) + '">Зарегистрироваться и подтвердить</a><a class="btn ghost" href="' + esc(authUrl('login')) + '">Уже есть аккаунт</a></div></div>';
  } else if (mine){
    html += '<div class="card" style="padding:20px"><b>Карточка вашей компании</b>';
    html += '<p class="desc" style="margin:8px 0 14px">Информация меняется через модерацию: вы отправляете правку, лаборатория проверяет её и публикует на странице и в каталоге.</p>';
    html += '<div class="obtns"><button class="btn" type="button" id="c-edit-btn">Редактировать карточку</button></div></div>';
    if (myEdits.length){
      html += '<div class="myedits"><b class="kicker" style="display:block;margin:16px 0 8px">МОИ ПРАВКИ</b>';
      myEdits.forEach(function(e){
        var st = e.status || 'pending';
        var cls = st === 'approved' ? 'ok' : (st === 'rejected' ? 'err' : '');
        html += '<div class="req-item"><div><span class="st ' + cls + '">' + (st === 'approved' ? 'опубликовано' : (st === 'rejected' ? 'отклонено' : 'на проверке')) + '</span> <span class="dt">' + esc(String(e.created_at || '').slice(0,10)) + '</span></div>' + (e.note ? '<div class="desc" style="margin-top:4px">' + esc(e.note) + '</div>' : '') + '</div>';
      });
      html += '</div>';
    }
  } else if (pendingClaim){
    html += '<div class="card" style="padding:20px"><b>Заявка на подтверждении у лаборатории</b>';
    html += '<p class="desc" style="margin:8px 0 0">Отправлена ' + esc(String(pendingClaim.created_at || '').slice(0,10)) + '. Мы сверим контакты с публичными данными компании и напишем вам на почту. Это бесплатно.</p></div>';
  } else {
    html += '<div class="card" style="padding:20px"><b>Это ваша компания?</b>';
    html += '<p class="desc" style="margin:8px 0 14px">Заполните заявку — лаборатория проверит, что вы связаны с компанией (сайт, почта, публичные данные), и подтвердит карточку. Бесплатно.</p>';
    html += '<form id="c-claim-form"><div class="ofield"><label>Ваше имя и роль</label><input id="cl-name" maxlength="120" placeholder="Иван Петров, владелец"></div>';
    html += '<div class="ofield2"><div class="ofield"><label>Телефон</label><input id="cl-phone" maxlength="40" placeholder="+7 ..."></div><div class="ofield"><label>Сайт компании</label><input id="cl-web" maxlength="160" placeholder="https://"></div></div>';
    html += '<div class="ofield"><label>Email <span style="color:#FF7A7A">*</span></label><input id="cl-email" type="email" maxlength="160" placeholder="you@company.ru"></div>';
    html += '<div class="ofield"><label>Кто вы для компании</label><select id="cl-role"><option value="owner">Владелец / руководитель</option><option value="employee">Сотрудник</option><option value="agency">Агентство</option></select></div>';
    html += '<div class="ofield"><label>Пояснение</label><textarea id="cl-msg" rows="3" maxlength="600" placeholder="Например: сайт компании, почта на домене компании, страницы в справочниках"></textarea></div>';
    html += '<div class="obtns"><button class="btn" type="submit">Отправить заявку на подтверждение</button></div><p class="desc" style="margin:10px 0 0">Письмо-уведомление придёт и в лабораторию. Ваши контакты видны только модератору.</p></form></div>';
  }
  box.innerHTML = html;
  bindOwner(user);
}

function bindOwner(user){
  var ef = document.getElementById('c-claim-form');
  if (ef){
    var emailInput = document.getElementById('cl-email');
    if (emailInput && !emailInput.value){ emailInput.value = emailOfUser(user) || ''; }
    ef.onsubmit = async function(ev){
      ev.preventDefault();
      var emailVal = document.getElementById('cl-email').value.trim();
      if (!emailVal || emailVal.indexOf('@') === -1){ toast('Укажите email — обязательное поле для подтверждения'); return; }
      var name = document.getElementById('cl-name').value.trim();
      if (!name){ toast('Укажите имя и роль'); return; }
      var row = {
        company_id: CID,
        company_name: (findCompany(CID) || {}).name || null,
        user_id: user.id,
        email: emailVal,
        contact_name: name,
        phone: document.getElementById('cl-phone').value.trim() || null,
        website: document.getElementById('cl-web').value.trim() || null,
        role: document.getElementById('cl-role').value,
        message: document.getElementById('cl-msg').value.trim() || null
      };
      var r = await sb.from('georeestr_claims').insert(row);
      if (r.error){ toast('Не отправилось: ' + r.error.message); return; }
      try {
        var fd = new FormData();
        fd.set('name', row.company_name || 'GEO-Реестр');
        fd.set('email', row.email || '');
        fd.set('source', 'GEO-Реестр');
        fd.set('page', 'GEO-Реестр · подтверждение владения');
        fd.set('message', 'Заявка на подтверждение владения · ' + (row.company_name || CID) + ' (id ' + CID + '); пользователь: ' + row.email + '; роль: ' + roleName(row.role) + '; имя: ' + row.contact_name + '; телефон: ' + (row.phone || '—') + '; сайт: ' + (row.website || '—') + '; пояснение: ' + (row.message || '—'));
        fetch(INBOX + '?secret=' + encodeURIComponent(RELAY_SECRET), { method:'POST', body:fd, keepalive:true }).catch(function(){});
      } catch(e){}
      toast('Заявка отправлена — лаборатория проверит её бесплатно');
      await loadState();
    };
  }
  var eb = document.getElementById('c-edit-btn');
  if (eb){
    eb.onclick = function(){ openEditModal(user); };
  }
}

/* ---------- модалка правки ---------- */
var EDIT_FIELDS = [
  ['display_name','Название компании (как показывать)','input'],
  ['about','Краткое описание (до 400 символов)','area'],
  ['website','Сайт','input'],
  ['phone','Телефон','input'],
  ['city','Город','input'],
  ['address','Адрес','input'],
  ['tg','Телеграм (ссылка или @канал)','input'],
  ['vk','ВКонтакте (ссылка)','input'],
  ['hours','Часы работы','input']
];

function modalShell(id, title){
  var m = document.createElement('div');
  m.className = 'modal open';
  m.id = id;
  m.innerHTML = '<div class="modal-box"><button class="close" type="button" aria-label="Закрыть">×</button><h2>' + esc(title) + '</h2><div class="mform"></div></div>';
  document.body.appendChild(m);
  m.querySelector('.close').onclick = function(){ m.remove(); };
  m.onclick = function(e){ if (e.target === m) m.remove(); };
  return m.querySelector('.mform');
}

function openEditModal(user){
  var c = findCompany(CID) || {};
  var cur = {};
  if (overlay && overlay.payload) cur = overlay.payload;
  if (!cur.display_name) cur.display_name = c.name || '';
  if (!cur.website && c.website) cur.website = c.website;
  if (!cur.about && c.description) cur.about = c.description;
  var f = modalShell('c-edit-modal', 'Правка карточки — ' + (c.name || CID));
  var html = '';
  EDIT_FIELDS.forEach(function(x){
    var val = cur[x[0]] || '';
    html += '<div class="ofield"><label>' + esc(x[1]) + '</label>';
    if (x[2] === 'area') html += '<textarea id="ed-' + x[0] + '" rows="3" maxlength="600">' + esc(val) + '</textarea>';
    else html += '<input id="ed-' + x[0] + '" maxlength="200" value="' + esc(val) + '">';
    html += '</div>';
  });
  html += '<div class="obtns"><button class="btn" type="button" id="ed-send">Отправить на модерацию</button><span class="desc">Правка будет видна на странице после одобрения лабораторией.</span></div>';
  f.innerHTML = html;
  f.querySelector('#ed-send').onclick = async function(){
    var payload = {};
    EDIT_FIELDS.forEach(function(x){
      var v = (f.querySelector('#ed-' + x[0]).value || '').trim();
      if (v) payload[x[0]] = v;
    });
    if (!Object.keys(payload).length){ toast('Заполните хотя бы одно поле'); return; }
    var row = {
      company_id: CID,
      user_id: user.id,
      email: emailOfUser(user) || null,
      payload: payload
    };
    var r = await sb.from('georeestr_edits').insert(row);
    if (r.error){ toast('Не отправилось: ' + r.error.message); return; }
    try {
      var fd = new FormData();
      fd.set('name', cur.display_name || c.name || 'GEO-Реестр');
      fd.set('email', row.email || '');
      fd.set('source', 'GEO-Реестр');
      fd.set('page', 'GEO-Реестр · правка карточки');
      var keys = Object.keys(payload).join(', ');
      fd.set('message', 'Правка карточки · ' + (cur.display_name || c.name || CID) + ' (id ' + CID + '); пользователь: ' + row.email + '; поля: ' + keys + '; модерация: admin-georeestr.html');
      fetch(INBOX + '?secret=' + encodeURIComponent(RELAY_SECRET), { method:'POST', body:fd, keepalive:true }).catch(function(){});
    } catch(e){}
    document.getElementById('c-edit-modal').remove();
    toast('Правка отправлена на модерацию');
    await loadState();
  };
}

/* ---------- загрузка состояния ---------- */
async function loadState(){
  applyOverlay();
  var user = await who();
  verified = false;
  mine = false;
  pendingClaim = null;
  myEdits = [];
  if (!sb) { renderOwner(user); return; }
  try {
    var v = await sb.rpc('georeestr_verified_ids');
    if (Array.isArray(v.data)) verified = v.data.indexOf(CID) >= 0;
  } catch(e){}
  try {
    var ae = await sb.from('georeestr_edits').select('payload,reviewed_at').eq('company_id', CID).eq('status','approved').order('reviewed_at', { ascending:false }).limit(1);
    if (!ae.error && ae.data && ae.data.length) overlay = ae.data[0];
  } catch(e){}
  if (user){
    try {
      var isOwn = await sb.rpc('georeestr_is_owner', { p_company_id: CID });
      mine = !!isOwn.data;
    } catch(e){}
    try {
      var cl = await sb.from('georeestr_claims').select('*').eq('company_id', CID).eq('user_id', user.id).order('created_at', { ascending:false });
      if (!cl.error && cl.data){
        cl.data.forEach(function(x){ if (x.status === 'pending') pendingClaim = x; });
      }
    } catch(e){}
    try {
      var ed = await sb.from('georeestr_edits').select('status,note,created_at').eq('company_id', CID).eq('user_id', user.id).order('created_at', { ascending:false }).limit(10);
      if (!ed.error && ed.data) myEdits = ed.data;
    } catch(e){}
  }
  applyOverlay();
  renderOwner(user);
}

/* ---------- вход ---------- */
function init(){
  var mount = document.getElementById('c-owner');
  var dynId = new URLSearchParams(location.search).get('id');
  if (mount && mount.dataset && mount.dataset.companyId){
    IS_STATIC = true;
    CID = mount.dataset.companyId;
  } else {
    CID = dynId || '';
  }
  if (!CID || !findCompany(CID)){
    var box = document.getElementById('c-owner');
    if (box){
      box.innerHTML = '<div class="card" style="padding:22px"><b>Страница недоступна</b><p class="desc" style="margin:8px 0 0">Компания не найдена в текущем замере. <a href="' + PAGES_BASE + 'index.html">Открыть каталог</a></p></div>';
    }
    return;
  }
  if (!IS_STATIC) renderDynamic(findCompany(CID));
  loadState();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
})();
