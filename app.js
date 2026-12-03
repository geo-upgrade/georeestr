/* GEO-Реестр — app.js v3 (v2 + страницы компаний).
   Каталог: рендер реестра из GEOREESTR_DEMO + Supabase, поиск, сортировки, сектора,
   избранное (Supabase), модалка компании. Токены Supabase — в config.js (публичный ключ,
   всё защищено RLS). Разработано в гео-лаборатории GEO-Апгрейд, Новосибирск. */

(function(){
'use strict';
var cfg = window.GEOREESTR_SB;
var sb = null;
if (window.supabase) sb = window.supabase.createClient(cfg.url, cfg.key, { auth: { storageKey: cfg.storageKey } });
var CONTENT = 'https://geo-upgrade.github.io/georeestr/';

var state = { q: '', sort: 'score', sector: 'all', user: null };

/* ---------- утилиты ---------- */
var ESC = { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' };
function esc(s){
  return String(s == null ? '' : s).replace(/[&<>"']/g, function(ch){ return ESC[ch] || ch; });
}
function slug(s){
  var map = {а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'e',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'c',ч:'ch',ш:'sh',щ:'sch',ъ:'',ы:'y',ь:'',э:'e',ю:'yu',я:'ya'};
  return String(s).toLowerCase().split('').map(function(ch){ return map[ch] !== undefined ? map[ch] : ch; }).join('').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

function toast(msg){
  var t = document.getElementById('toast');
  if (!t) return;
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

/* ---------- данные ---------- */
function companies(){
  var db = window.GEOREESTR_DB;
  if (db && db.length) return db;
  return window.GEOREESTR_DEMO.companies;
}
function sectors(){
  return window.GEOREESTR_DEMO.sectors;
}

async function initDb(){
  if (!sb) return;
  try {
    var r = await sb.from('catalog_companies').select('*').eq('published', true);
    if (!r.error && r.data && r.data.length) window.GEOREESTR_DB = r.data;
  } catch(e){}
}

/* ---------- сектора ---------- */
function renderSectors(){
  var box = document.getElementById('sectors');
  if (!box) return;
  var cnt = {};
  companies().forEach(function(c){ cnt[c.sector] = (cnt[c.sector] || 0) + 1; });
  var html = '';
  sectors().forEach(function(s){
    var n = cnt[s.slug] || 0;
    html += '<button class="chip" data-sector="' + esc(s.slug) + '">' + esc(s.name) + ' <span class="chip-n">' + n + '</span></button>';
  });
  box.innerHTML = html;
  box.querySelectorAll('.chip').forEach(function(ch){
    ch.onclick = function(){ setSector(ch.getAttribute('data-sector')); };
  });
  var cur = box.querySelector('[data-sector="' + esc(state.sector) + '"]');
  if (cur) cur.classList.add('on');
}

function setSector(slugVal){
  state.sector = slugVal;
  document.querySelectorAll('#sectors .chip').forEach(function(ch){
    ch.classList.toggle('on', ch.getAttribute('data-sector') === slugVal);
  });
  var s = document.getElementById('sbox');
  if (s) s.scrollIntoView({ behavior:'smooth', block:'start' });
  renderList();
}

/* ---------- рендер списка ---------- */
function filtered(){
  var list = companies();
  var q = state.q.trim().toLowerCase();
  if (state.sector !== 'all') list = list.filter(function(c){ return c.sector === state.sector; });
  if (q){
    list = list.filter(function(c){
      var hay = (c.name + ' ' + c.sector + ' ' + (c.direction || '') + ' ' + (c.description || '')).toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  if (state.sort === 'score') list = list.slice().sort(function(a,b){ return (b.score || b.dfi || 0) - (a.score || a.dfi || 0); });
  if (state.sort === 'name') list = list.slice().sort(function(a,b){ return a.name.localeCompare(b.name, 'ru'); });
  if (state.sort === 'mentions') list = list.slice().sort(function(a,b){ return (b.mentions || b.dfi || 0) - (a.mentions || a.dfi || 0); });
  return list;
}

function renderList(){
  var box = document.getElementById('list');
  if (!box) return;
  var list = filtered();
  document.getElementById('list-count').textContent = 'Найдено: ' + list.length;
  if (!list.length){
    box.innerHTML = '<div class="empty">Ничего не нашлось. Попробуйте другой запрос или сектор.</div>';
    return;
  }
  var html = '';
  list.forEach(function(c){
    html += '<article class="c-item" data-id="' + esc(c.id) + '">';
    html += '<div class="c-head"><h3>' + esc(c.name) + '</h3>'; 
    if (c.score != null) html += '<span class="badge">' + c.score + ' балл.</span>';
    else if (c.dfi != null) html += '<span class="badge">DFI ' + c.dfi + '</span>';
    html += '</div>';
    html += '<div class="c-meta">' + esc(c.sector) + (c.direction ? ' · ' + esc(c.direction) : '') + '</div>';
    html += '<p class="desc" style="margin:6px 0 0">' + esc(c.description || '') + '</p>';
    html += '<div class="c-actions">';
    html += '<span class="heart' + (state.favs && state.favs.indexOf(c.id) >= 0 ? ' on' : '') + '" data-fav="' + esc(c.id) + '" title="В избранное">♡</span>';
    html += '<button class="link-btn" type="button" data-open="' + esc(c.id) + '">Подробнее →</button>';
    html += '</div></article>';
  });
  box.innerHTML = html;
  box.querySelectorAll('[data-open]').forEach(function(b){
    b.onclick = function(){ openModal(b.getAttribute('data-open')); };
  });
  box.querySelectorAll('[data-fav]').forEach(function(h){
    h.onclick = function(){ toggleFav(h.getAttribute('data-fav')); };
  });
}

/* ---------- модалка компании ---------- */
function openModal(id){
  var c = null;
  companies().forEach(function(x){ if (x.id === id) c = x; });
  if (!c) return;
  var box = document.getElementById('modal');
  var t = document.getElementById('m-title');
  var meta = document.getElementById('m-meta');
  var desc = document.getElementById('m-desc');
  var w = document.getElementById('m-web');
  var card = document.getElementById('m-metric');
  t.textContent = c.name;
  meta.textContent = c.sector + (c.direction ? ' · ' + c.direction : '');
  desc.textContent = c.description || '';
  if (c.website){
    w.style.display = 'inline-block';
    w.textContent = 'Открыть сайт →';
    w.href = c.website;
  } else {
    w.style.display = 'none';
  }
  card.innerHTML = '';
  if (c.score != null) card.innerHTML = '<b class="dfi">AI Visibility Score ' + c.score + '</b><p class="desc" style="margin:8px 0 0">' + c.mentions + ' упоминание(й) в 79 запросах · первых мест: ' + c.first_places + ' (×3 балла) · место в категории: №' + c.place + '</p><p class="desc" style="margin:6px 0 0">Данные замера №001 от 06.10.2026. Полная методика — на странице замера.</p>';
  else if (c.dfi != null) card.innerHTML = '<b class="dfi">DFI ' + c.dfi + ' / 10</b><p class="desc" style="margin:8px 0 0">Оценка лаборатории: ' + c.description + '</p>';
  var favBtn = document.getElementById('m-fav');
  favBtn.textContent = (state.favs && state.favs.indexOf(c.id) >= 0) ? '★ УБРАТЬ ИЗ ИЗБРАННОГО' : '☆ В ИЗБРАННОЕ';
  favBtn.onclick = function(){ toggleFav(c.id).then(function(){ favBtn.textContent = (state.favs && state.favs.indexOf(c.id) >= 0) ? '★ УБРАТЬ ИЗ ИЗБРАННОГО' : '☆ В ИЗБРАННОЕ'; }); };
  var mb = document.querySelector('.modal-box');
  if (mb && !document.getElementById('m-page')){
    var pl = document.createElement('a');
    pl.id = 'm-page'; pl.className = 'btn'; pl.textContent = 'Страница компании →';
    var fv = document.getElementById('m-fav');
    if (fv && fv.parentNode) fv.parentNode.insertBefore(pl, fv);
    else mb.appendChild(pl);
  }
  var pw = document.getElementById('m-page');
  if (pw) pw.href = 'company.html?id=' + encodeURIComponent(c.id);
  renderSectors();
  box.classList.add('open');
}

function closeModal(){
  var box = document.getElementById('modal');
  if (box) box.classList.remove('open');
}

/* ---------- избранное ---------- */
async function favs(){
  if (!sb || !state.user) return [];
  try {
    var r = await sb.from('georeestr_fav').select('company_id').eq('user_id', state.user.id);
    if (!r.error && r.data) return r.data.map(function(x){ return x.company_id; });
  } catch(e){}
  return [];
}

async function toggleFav(id){
  if (!sb || !state.user){ toast('Войдите, чтобы сохранять компании'); return; }
  var on = state.favs.indexOf(id) >= 0;
  if (on){
    var r = await sb.from('georeestr_fav').delete().eq('user_id', state.user.id).eq('company_id', id);
    if (!r.error){ state.favs = state.favs.filter(function(x){ return x !== id; }); }
  } else {
    var r2 = await sb.from('georeestr_fav').insert({ user_id: state.user.id, company_id: id });
    if (!r2.error){ state.favs.push(id); }
  }
  renderList();
}

/* ---------- хедер ---------- */
function renderHeader(){
  var a = document.getElementById('auth-btn');
  if (!a) return;
  if (state.user){
    a.textContent = 'КАБИНЕТ';
    a.href = 'auth.html';
  } else {
    a.textContent = 'ВОЙТИ';
    a.href = 'auth.html';
  }
}

/* ---------- вход ---------- */
function init(){
  state.sort = 'score';
  var q = document.getElementById('q');
  if (q){
    q.addEventListener('input', function(){ state.q = q.value; renderList(); });
  }
  var ssel = document.getElementById('sort');
  if (ssel){
    ssel.onchange = function(){ state.sort = ssel.value; renderList(); };
  }
  document.querySelectorAll('#sorts .chip').forEach(function(ch){
    ch.onclick = function(){
      document.querySelectorAll('#sorts .chip').forEach(function(x){ x.classList.remove('on'); });
      ch.classList.add('on');
      state.sort = ch.getAttribute('data-sort');
      renderList();
    };
  });
  var mclose = document.getElementById('m-close');
  if (mclose) mclose.onclick = closeModal;
  var mback = document.getElementById('modal');
  if (mback){
    mback.onclick = function(e){ if (e.target === mback) closeModal(); };
  }
  renderSectors();
  renderList();
  renderHeader();
}

window.addEventListener('DOMContentLoaded', async function(){
  await initDb();
  init();
  state.user = await who();
  state.favs = await favs();
  renderHeader();
  renderList();
});
})();
