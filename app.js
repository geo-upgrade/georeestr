/* GEO-Реестр — app.js v3 (v2 + ссылки на страницы компаний).
   Данные: сначала пробуем таблицу catalog_companies из Supabase (если таблица создана
   по SQL.txt), при ошибке/пустой базе — фолбэк на реальный набор из data.js
   (Топ-160 Томска, выпуск №1, замер 06.10.2026). */
(function(){
  'use strict';
  var cfg = window.GEOREESTR_SB;
  var sb = window.supabase.createClient(cfg.url, cfg.key, { auth: { storageKey: cfg.storageKey } });

  var companies = [];
  var sectors = window.GEOREESTR_DEMO.sectors;
  var fromDb = false;

  /* ---------- сессия ---------- */
  async function who(){
    var r = await sb.auth.getSession();
    return (r && r.data && r.data.session) ? r.data.session.user : null;
  }

  function toast(msg){
    var t = document.getElementById('toast');
    t.textContent = msg; t.style.display = 'block';
    clearTimeout(toast._t);
    toast._t = setTimeout(function(){ t.style.display='none'; }, 2600);
  }

  /* ---------- загрузка компаний ---------- */
  async function loadCompanies(){
    try{
      var r = await sb.from('catalog_companies').select('*').eq('published', true).order('dfi', { ascending:false });
      if (!r.error && r.data && r.data.length){
        companies = r.data.map(function(c){
          return { id:c.id, name:c.name, sector:c.sector, website:c.website||'', dfi:(c.dfi==null?null:c.dfi), score:(c.score==null?null:c.score), mentions:(c.mentions==null?null:c.mentions), first_places:(c.first_places==null?null:c.first_places), description:c.description||'', researched:(c.created_at||'').slice(0,10) };
        });
        fromDb = true;
      }
    }catch(e){ /* таблицы нет — демо */ }
    if (!companies.length) companies = window.GEOREESTR_DEMO.companies.slice();
  }

  /* ---------- сектора ---------- */
  function sectorName(slug){
    for (var i=0;i<sectors.length;i++) if (sectors[i].slug===slug) return sectors[i].name;
    return slug || '—';
  }
  function renderSectors(){
    var box = document.getElementById('sectors');
    var used = {};
    companies.forEach(function(c){ used[c.sector] = 1; });
    var list = sectors.filter(function(s){ return used[s.slug]; });
    if (!list.length) list = sectors;
    box.innerHTML = '';
    list.forEach(function(s){
      var b = document.createElement('button');
      b.className = 'chip'; b.type = 'button';
      b.textContent = s.name;
      b.dataset.sector = s.slug;
      b.onclick = function(){
        var on = b.classList.contains('on');
        box.querySelectorAll('.chip').forEach(function(x){ x.classList.remove('on'); });
        if (!on){ b.classList.add('on'); } 
        document.getElementById('sector').value = on ? '' : s.slug;
        renderGrid();
        document.getElementById('reestr').scrollIntoView({ behavior:'smooth' });
      };
      box.appendChild(b);
    });
  }

  /* ---------- метрики карточки: AI Visibility Score (Топ-160) или DFI ---------- */
  function metricCard(c){
    if (c.score != null) return 'AI Visibility Score ' + c.score + (c.mentions!=null ? ' · ' + c.mentions + ' уп.' + (c.first_places!=null ? ' + ' + c.first_places + '×№1' : '') : '');
    if (c.dfi != null) return 'DFI ' + c.dfi + ' / 10';
    return '';
  }
  function metricModal(c){
    if (c.score != null){
      var parts = [];
      if (c.mentions != null && c.first_places != null) parts.push(c.mentions + ' уп. + ' + c.first_places + '×№1');
      parts.push('итого ' + c.score + ' баллов');
      return 'AI Visibility Score (замер лаборатории): ' + parts.join(' · ');
    }
    if (c.dfi != null) return 'DFI (оценка лаборатории): ' + c.dfi + ' / 10';
    return '';
  }

  /* ---------- сетка ---------- */
  var state = { q:'', sector:'', sort:'dfi' };
  function renderGrid(){
    var q = state.q.toLowerCase().trim();
    var list = companies.filter(function(c){
      if (state.sector && c.sector !== state.sector) return false;
      if (q && (c.name+' '+c.description).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var byScore = (a,b) => {
      var sa = (a.score!=null) ? a.score : (a.dfi==null ? -1 : a.dfi);
      var sb2 = (b.score!=null) ? b.score : (b.dfi==null ? -1 : b.dfi);
      if (sa !== sb2) return sb2 - sa;
      var fa = a.first_places || 0, fb = b.first_places || 0;
      if (fa !== fb) return fb - fa;
      var ma = a.mentions || 0, mb = b.mentions || 0;
      if (ma !== mb) return mb - ma;
      return String(a.name).localeCompare(String(b.name), 'ru');
    };
    list.sort(function(a,b){ return (state.sort==='dfi') ? byScore(a,b) : String(a.name).localeCompare(String(b.name), 'ru'); });
    var grid = document.getElementById('grid');
    grid.innerHTML = '';
    if (!list.length){
      grid.innerHTML = '<div class="empty">По этим условиям компаний пока нет. Сектора пополняются по мере исследований лаборатории.</div>';
      return;
    }
    list.forEach(function(c){
      var el = document.createElement('button');
      el.className = 'card'; el.type = 'button';
      el.innerHTML = '<span class="tag"></span><h3></h3><p class="desc"></p><div class="dfi"></div>';
      el.querySelector('.tag').textContent = sectorName(c.sector);
      el.querySelector('h3').textContent = c.name;
      el.querySelector('.desc').textContent = (c.description||'').slice(0,110) + ((c.description||'').length>110?'…':'');
      el.querySelector('.dfi').textContent = metricCard(c);
      el.onclick = function(){ openModal(c); };
      grid.appendChild(el);
    });
  }

  /* ---------- модалка ---------- */
  var cur = null;
  function openModal(c){
    cur = c;
    document.getElementById('m-name').textContent = c.name;
    var metaParts = [sectorName(c.sector)];
    if (c.researched) metaParts.push('замер: ' + c.researched);
    if (c.direction && c.direction !== 'широкий профиль') metaParts.push('направление: ' + c.direction);
    document.getElementById('m-meta').textContent = metaParts.join(' · ');
    document.getElementById('m-desc').textContent = c.description || 'Описание появится после публикации исследования.';
    document.getElementById('m-dfi').textContent = metricModal(c);
    var pw = document.getElementById('m-page');
    if (pw) pw.href = 'company.html?id=' + encodeURIComponent(cur.id);
    var w = document.getElementById('m-web');
    if (c.website){ w.href = c.website; w.textContent = c.website; w.style.display='inline-block'; }
    else { w.style.display='none'; }
    refreshFavBtn();
    document.getElementById('modal').classList.add('open');
  }
  function closeModal(){ document.getElementById('modal').classList.remove('open'); }

  /* ---------- избранное ---------- */
  async function favList(){
    var u = await who();
    if (!u) return [];
    var r = await sb.from('georeestr_fav').select('company_id').eq('user_id', u.id);
    if (r.error) return [];
    return r.data.map(function(x){ return x.company_id; });
  }
  async function refreshFavBtn(){
    var btn = document.getElementById('m-fav');
    var u = await who();
    if (!u){ btn.textContent = '♡ В избранное — нужен вход'; return; }
    var favs = await favList();
    btn.textContent = favs.indexOf(cur.id) >= 0 ? '♥ В избранном' : '♡ В избранное';
  }
  async function toggleFav(){
    if (!cur) return;
    var u = await who();
    if (!u){ toast('Войдите, чтобы добавлять компании в избранное'); return; }
    var favs = await favList();
    var has = favs.indexOf(cur.id) >= 0;
    var r;
    if (has){
      r = await sb.from('georeestr_fav').delete().eq('user_id', u.id).eq('company_id', cur.id);
    } else {
      r = await sb.from('georeestr_fav').upsert({ user_id:u.id, company_id:cur.id });
    }
    if (r.error){ toast('Не получилось: ' + r.error.message); return; }
    toast(has ? 'Убрано из избранного' : 'Добавлено в избранное');
    refreshFavBtn();
  }

  /* ---------- навбар ---------- */
  async function renderNav(){
    var u = await who();
    var a = document.getElementById('nav-auth');
    a.textContent = u ? 'Кабинет' : 'Войти';
    a.href = 'auth.html';
  }

  /* ---------- старт ---------- */
  async function init(){
    await loadCompanies();
    document.getElementById('hero-count').textContent = companies.length + (fromDb ? '' : ' (демо)');
    var sel = document.getElementById('sector');
    sectors.forEach(function(s){
      var o = document.createElement('option');
      o.value = s.slug; o.textContent = s.name;
      sel.appendChild(o);
    });
    document.getElementById('q').oninput = function(){ state.q = this.value; renderGrid(); };
    sel.onchange = function(){
      state.sector = this.value;
      document.querySelectorAll('#sectors .chip').forEach(function(x){
        x.classList.toggle('on', x.dataset.sector === state.sector);
      });
      renderGrid();
    };
    document.getElementById('sort').onchange = function(){ state.sort = this.value; renderGrid(); };
    document.getElementById('modal-close').onclick = closeModal;
    document.getElementById('modal').onclick = function(e){ if (e.target === this) closeModal(); };
    document.getElementById('m-fav').onclick = toggleFav;
    var mbox = document.querySelector('.modal-box');
    if (mbox && !document.getElementById('m-page')){
      var pl = document.createElement('a');
      pl.id = 'm-page'; pl.className = 'btn'; pl.textContent = 'Страница компании →';
      var fav = document.getElementById('m-fav');
      if (fav && fav.parentNode) fav.parentNode.insertBefore(pl, fav);
      else mbox.appendChild(pl);
    }
    renderSectors();
    renderGrid();
    renderNav();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
