import { parseFiles, period, total, sumIn, sumOut, group, norm } from './ledger.mjs';
import {renderYear} from './annual.mjs?v=13';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const icons = {
  eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  hide:'<path d="m3 3 18 18M10 5q7-1 12 7l-3 4m-3 2q-8 4-14-6l4-5"/>',
  folder:'<path d="M3 19V5q0-1 1-1h5l3 3h7q2 0 2 2v2M3 19l3-8h16l-3 9H4Z"/>',
  lock:'<rect x="4" y="10" width="16" height="11" rx="3"/><path d="M7 10V7a5 5 0 0 1 10 0v3M12 14v3"/>',
  help:'<circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 1 1 5 2.2l-2 1.6v1M12 17v.1"/>',
  shield:'<path d="m12 2 8 3v6q0 7-8 11-8-4-8-11V5Z"/><path d="m8.5 11.5 2.5 2.6 5-5"/>',
  bank:'<path d="m2 8 10-5 10 5H2ZM5 11v7m5-7v7m4-7v7m5-7v7M2 21h20"/>',
  wallet:'<rect x="3" y="6" width="18" height="15" rx="3"/><path d="m4 6 13-4v4m4 5h-6v5h6M17.5 13.5h.2"/>',
  plus:'<path d="M6 6v12h12m-12 0L18 6"/>',
  minus:'<path d="M6 6h12v12m0-12L6 18"/>',
  net:'<path d="M4 19V9m8 10V4m8 15v-6"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4m8-4v4m-9 7h1m4 0h1m4 0h.1M7 17h1m4 0h1"/>',
  down:'<path d="m6 9 6 6 6-6"/>', next:'<path d="m9 6 6 6-6 6"/>',prev:'<path d="m15 6-6 6 6 6"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  search:'<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.3"/>',
  sort:'<path d="M8 4v16m-4-4 4 4 4-4M16 20V4m-4 4 4-4 4 4"/>',
  check:'<path d="m4 12 5 5L20 6"/>'
};
const icon = name => '<svg fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true">'+icons[name]+'</svg>';
$$('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const moneyFmt = new Intl.NumberFormat('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2});
const countFmt = new Intl.NumberFormat('ru-RU');
const money = v => moneyFmt.format(v / 100).replace('-','−') + ' ₽';
const signed = v => (v > 0 ? '+' : '') + money(v);
const tone = v => v === 0 ? '' : v > 0 ? 'green' : 'red';
const num = v => countFmt.format(v);
const percent = (part, all) => all ? (100 * part / all).toLocaleString('ru-RU',{maximumFractionDigits:1}) + '%' : '0%';
const date = d => d.split('-').reverse().join('.');
const months = 'янв фев мар апр май июн июл авг сен окт ноя дек'.split(' ');
const longMonths = 'Январь Февраль Март Апрель Май Июнь Июль Август Сентябрь Октябрь Ноябрь Декабрь'.split(' ');
const fullMonth = d => longMonths[+d.slice(5,7)-1]+' '+d.slice(0,4);
const plural = n => num(n) + ' ' + ((n%100>=11 && n%100<=14) ? 'операций' : ['операций','операция','операции','операции','операции'][n%10] || 'операций');
const short = name => name.replace(/^ООО /,'').replace(/[«»]/g,'');
const range = (a,b) => date(a) + ' — ' + date(b);
const first = list => [...list].sort()[0];
const last = list => [...list].sort().at(-1);
const title = {overview:'Обзор счетов', operations:'Операции', payouts:'Выплаты WB и Ozon', articles:'Статьи выплат 2026 года', usn:'Сводная УСН 15%', parties:'Контрагенты', files:'Исходные выписки'};
let db, state, minDate, maxDate, busy = false;
let chartPoints = [];
const PAGE_SIZE = 25;
title.annual='Доходы и расходы · 2026';
const linkViews = ['payouts','articles','usn','annual'];
const linkedTab = () => linkViews.find(t=>t===new URLSearchParams(location.search).get('view'));
const tabPath = tab => {
  const params=new URLSearchParams(location.search);
  const section=params.get('section'),company=params.get('company');
  const annual=tab==='annual'?(['cost','tax','paid'].includes(section)?'&section='+section:'')+
    (['0','1','2','all'].includes(company)?'&company='+company:''):'';
  return location.pathname+(linkViews.includes(tab)?'?view='+tab+annual:'');
};
const queryDefaults = () => ({direction:'all', category:'', party:'', search:'', page:0, sort:'date', desc:true, pairsOnly:false, channel:'all', matchStatus:'all', articleMode:'lines', usnDates:'all', usnGroup:'all', usnSplit:'market'});
const defaultState = () => ({tab:'overview', account:'all', from:last([minDate,maxDate.slice(0,4)+'-01-01']), to:maxDate, external:false, breakdown:'out', ...queryDefaults()});

// Store a non-exportable decryption key only in the selected browser profile.
function deviceKey(action, key) {
  return new Promise((resolve,reject) => {
    const request = indexedDB.open('ledger-view-device',1);
    request.onupgradeneeded = () => request.result.createObjectStore('access');
    request.onerror = request.onblocked = () => reject(new Error('Storage unavailable'));
    request.onsuccess = () => {
      const store = request.result;
      try {
        const tx = store.transaction('access', action === 'read' ? 'readonly' : 'readwrite');
        const keys = tx.objectStore('access');
        const op = action === 'read' ? keys.get('report') : action === 'save' ? keys.put(key,'report') : keys.delete('report');
        tx.oncomplete = () => resolve(op.result);
        tx.onabort = () => reject(tx.error);
      } catch (e) { reject(e); }
      finally { store.close(); }
    };
  });
}
// Only ciphertext is cached. A short live prefix checks for a new publication
// even when report.dat was replaced without changing the app version.
const archiveURL='./report.dat?v=13';
const archiveCache='ledger-view-encrypted-v1';
function progress(title,loaded=0,size=0) {
  const meter=$('#load-progress');
  $('#load-title').textContent=title;
  if(size) meter.value=Math.min(1,loaded/size);
  else meter.removeAttribute('value');
  $('#load-size').textContent=size ? Math.floor(100*loaded/size)+'% · '+(loaded/1048576).toFixed(1)+' из '+(size/1048576).toFixed(1)+' МБ' : '';
}
async function archiveRequest(start,end,onChunk,signal) {
  const controller=new AbortController();
  const cancel=()=>controller.abort();
  let timer;
  const arm=()=>{clearTimeout(timer);timer=setTimeout(cancel,20000)};
  signal?.addEventListener('abort',cancel,{once:true});
  arm();
  try {
    const headers=start==null?{}:{Range:'bytes='+start+'-'+end};
    const res=await fetch(archiveURL,{headers,credentials:'omit',cache:'no-store',redirect:'error',signal:controller.signal});
    if(!res.ok)throw Error('Archive unavailable');
    const range=/^bytes (\d+)-(\d+)\/(\d+)$/.exec(res.headers.get('Content-Range')||'');
    const partial=res.status===206;
    if(partial&&(!range||+range[1]!==start||+range[2]!==Math.min(end,+range[3]-1)))throw Error('Unexpected range');
    const size=partial?+range[3]:Number(res.headers.get('Content-Length'));
    const stream=res.body.getReader(),pieces=[];
    let length=0;
    for(;;){
      const {done,value}=await stream.read();
      if(done)break;
      arm();pieces.push(value);length+=value.length;
      onChunk(value.length,size,partial);
    }
    const bytes=new Uint8Array(length);
    let offset=0;
    for(const piece of pieces){bytes.set(piece,offset);offset+=piece.length}
    if(!length||(partial&&length!==+range[2]-start+1))throw Error('Incomplete archive');
    return {bytes,size,partial};
  } finally {clearTimeout(timer);signal?.removeEventListener('abort',cancel)}
}
async function loadArchive(){
  let received=0;
  const show=(count,size)=>{received+=count;progress('Загружаем выписки',received,size)};
  const controller=new AbortController();
  try {
    const first=await archiveRequest(0,65535,show);
    if(!first.partial||first.size===first.bytes.length)return first.bytes;
    const {size}=first;
    try {
      const storage=await caches.open(archiveCache);
      const hit=await storage.match(archiveURL);
      if(hit){
        const copy=new Uint8Array(await hit.arrayBuffer());
        if(copy.length===size&&first.bytes.every((b,i)=>copy[i]===b))return copy;
      }
    } catch { /* Private mode and storage limits must not block opening. */ }
    const bytes=new Uint8Array(size);
    bytes.set(first.bytes);
    const step=512*1024;
    let next=first.bytes.length;
    async function worker(){
      while(next<size&&!controller.signal.aborted){
        const start=next;next+=step;
        const end=Math.min(start+step,size)-1;
        const part=await archiveRequest(start,end,(count,full,partial)=>{
          if(!partial||size!==full)throw Error('Archive changed');
          show(count,size);
        },controller.signal);
        bytes.set(part.bytes,start);
      }
    }
    await Promise.all(Array.from({length:4},worker));
    if(received!==size)throw Error('Missing bytes');
    return bytes;
  } catch {
    // Networks that strip range headers or interrupt a part get a full retry.
    controller.abort();received=0;
    progress('Пробуем загрузить архив целиком…');
    return (await archiveRequest(null,null,show)).bytes;
  }
}
async function rememberArchive(bytes){
  try {
    const storage=await caches.open(archiveCache);
    await storage.put(archiveURL,new Response(bytes));
  } catch { /* Cache is an optional speedup, never required for access. */ }
}
async function unlock(raw, remember = $('#remember').checked) {
  if (busy || db) return;
  const saved = typeof raw !== 'string';
  const secret = saved ? '' : raw.trim();
  const fail = s => {
    $('#loading').hidden = true;
    $('#gate').hidden = false;
    $('#error').textContent = s;
  };
  if (!saved && !/^[\w-]{43}$/.test(secret)) return fail('Нужен ключ из файла «Ключ.txt» (43 символа).');
  if (!crypto.subtle || !globalThis.DecompressionStream) return fail('Откройте сайт по HTTPS в актуальном Chrome, Edge, Firefox или Safari.');
  busy = true;
  $('#retry').hidden=true;$('#retry').onclick=null;
  $('#error').textContent = '';
  $('#loading').hidden=false;$('#gate').hidden=true;
  window.scrollTo(0,0);
  $('#load-hint').hidden=true;
  progress('Подключаемся к хранилищу…');
  $('#enter').disabled = true;
  $('#enter').textContent = 'Проверяем выписки…';
  let stage = 'load';
  try {
    const bytes=await loadArchive();
    progress('Проверяем и открываем отчёт…');
    stage = 'key';
    let key = raw;
    if (!saved) {
      const rawKey = Uint8Array.from(atob(secret.replace(/-/g,'+').replace(/_/g,'/')+'='), c => c.charCodeAt(0));
      key = await crypto.subtle.importKey('raw',rawKey,'AES-GCM',false,['decrypt']);
      rawKey.fill(0);
    }
    const plain = await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},key,bytes.slice(12));
    stage = 'data';
    void rememberArchive(bytes);
    const stream = new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'));
    const originals = await new Response(stream).json();
    db = parseFiles(originals);
    db.articles = originals[0].articles;
    for (const r of db.rows) {
      r.link = originals[0].settlements?.[r.id];
      if (r.link) {
        const m=r.link;
        const secondary=[...m.docs.flatMap(d=>[d.internal,...(d.edo||[]),...(d.paper||[])]),m.act,...(m.periodDocs||[]),...(m.months||[]),m.transaction?.entry,...(m.transaction?.docs||[]),...(m.offsets||[])].filter(Boolean);
        r.search += ' '+norm([m.channel,m.channel==='wb'?'ВБ Wildberries':'Озон',...m.refs.map(refText),...m.docs.map(docText),...secondary.flatMap(t=>[t.number,t.upd,t.type]),...(m.earnings||[]).map(t=>t.sale)].filter(Boolean).join(' '));
      }
    }
    minDate = first(db.accounts.map(a => a.start));
    maxDate = last(db.accounts.map(a => a.end));
    state = defaultState();
    if (linkedTab()) Object.assign(state,{tab:linkedTab(),from:minDate});
    render();
    $('#access-status').textContent = '';
    if (!saved && remember) {
      try { await Promise.race([deviceKey('save',key),new Promise((_,reject)=>setTimeout(reject,4000))]); }
      catch { $('#access-status').textContent = 'Браузер не сохранил вход. Открывайте отчёт через ярлык на рабочем столе.'; }
    }
    $('#key').value = '';
    $('#loading').hidden = true;
    $('#gate').hidden = true;
    $('#app').hidden = false;
    revealActiveTab();
    window.scrollTo(0,0);
  } catch {
    db = null;
    if(stage==='load'){
      $('#retry').hidden=false;$('#key').value='';
      $('#retry').onclick=()=>unlock(raw,remember);
    }
    if(stage==='key')globalThis.caches?.delete(archiveCache).catch(()=>{});
    fail({load:'Не удалось скачать архив. Проверьте соединение и повторите.',key:'Ключ не подошёл или архив повреждён.',data:'Ошибка разбора или сверки выписок. Не удалось открыть отчёт.'}[stage]);
  } finally {
    busy = false;
    $('#enter').disabled = false;
    $('#enter').textContent = 'Открыть выписки';
  }
}
$('#unlock').onsubmit = e => { e.preventDefault(); unlock($('#key').value); };
$('#choose').onclick = () => $('#keyfile').click();
$('#keyfile').onchange = async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  if (file.size > 160) { $('#error').textContent = 'Выберите «Ключ.txt», а не саму выписку.'; return; }
  await unlock(await file.text());
};
$('#reveal').onclick = e => {
  const show = $('#key').type === 'password';
  $('#key').type = show ? 'text' : 'password';
  e.currentTarget.innerHTML = icon(show?'hide':'eye');
  e.currentTarget.setAttribute('aria-label',show?'Скрыть ключ':'Показать ключ');
};
if (window.opener && window.top === window) {
  const launcher = window.opener;
  window.addEventListener('message', function receive(e) {
    if (e.source !== launcher || e.origin !== 'null' || e.data?.type !== 'flow:key' || typeof e.data.key !== 'string') return;
    window.removeEventListener('message', receive);
    window.opener = null;
    unlock(e.data.key, true);
  });
  launcher.postMessage({type:'flow:ready'},'*');
}
async function start() {
  if (window.self !== window.top) {
    $('#load-title').textContent='Откройте отчёт в отдельной вкладке';
    $('#load-progress').hidden=true;
    $('#load-size').innerHTML='<a href="./" target="_blank" rel="noopener noreferrer">Открыть выписки</a>';
    $('#load-hint').hidden=true;
    return;
  }
  // The personal shortcut sends the key in a fragment, never in the HTTP request.
  const token = /^#device=([\w-]{43})$/.exec(location.hash);
  if (location.hash || location.search) history.replaceState(null,'',tabPath(linkedTab()));
  if (token) return unlock(token[1],true);
  const key = await Promise.race([deviceKey('read').catch(()=>null),new Promise(resolve=>setTimeout(()=>resolve(null),4000))]);
  if (busy || db) return;
  if (key) return unlock(key);
  $('#loading').hidden = true;
  $('#gate').hidden = false;
}
start();
window.addEventListener('pageshow', event => { if (event.persisted) start(); });
window.addEventListener('pagehide', () => { $('#key').value=''; if (db) lock(); });
function lock() {
  $('#dialog').close();
  $('#dialog').innerHTML = $('#content').innerHTML = $('#coverage').innerHTML = $('#filters').innerHTML = $('#tip').innerHTML = '';
  $('#tip').hidden = true;
  db = state = null;
  chartPoints = [];
  $('#app').hidden = true;
  $('#gate').hidden = false;
  $('#remember').checked = false;
  $('#key').type='password';
  $('#reveal').innerHTML=icon('eye');
  $('#reveal').setAttribute('aria-label','Показать ключ');
  $('#key').focus();
}

function scope() {
  const accounts = db.accounts.filter(a => state.account === 'all' || a.id === +state.account);
  const reports = accounts.map(a=>period(a,state.from,state.to)).filter(Boolean);
  const rows = db.rows.filter(r => (state.account === 'all' || r.account === +state.account) && r.date >= state.from && r.date <= state.to);
  const pairs = state.account === 'all' ? rows.filter(r=>r.paired && r.incoming) : [];
  return {accounts,reports,pairs,rows: state.external && pairs.length ? rows.filter(r=>!r.paired) : rows};
}

function select(id, label, options, value, glyph='') {
  return '<label class="select">'+(glyph?icon(glyph):'')+'<select id="'+id+'" aria-label="'+label+'">'+
    options.map(([v,n])=>'<option value="'+esc(v)+'" '+(String(v)===value?'selected':'')+'>'+esc(n)+'</option>').join('')+
    '</select>'+icon('down')+'</label>';
}
function revealActiveTab() {
  const active=$('nav [aria-current="page"]');
  if(!active)return;
  const nav=active.parentElement;
  const box=active.getBoundingClientRect(),bounds=nav.getBoundingClientRect();
  if(box.left<bounds.left||box.right>bounds.right)nav.scrollLeft+=box.left-bounds.left-(nav.clientWidth-box.width)/2;
}
function render() {
  hideTip();
  $('#dialog').close();
  $('#page-title').textContent = title[state.tab];
  $$('[data-tab]').forEach(b=>b.setAttribute('aria-current', b.dataset.tab===state.tab ? 'page' : 'false'));
  revealActiveTab();
  const all = state.tab === 'files';
  if(state.tab==='annual')return renderYear(db.articles?.annual,state,{esc,money,num,date,longMonths,select,icon,modal,downloadBook,showRow});
  if(state.tab==='articles'||state.tab==='usn') return renderArticles();
  $('#filters').innerHTML = all ? '' :
    select('account','Компания',[['all','Все компании'],...db.accounts.map(a=>[a.id,a.name])],state.account,'bank')+
    '<button class="outline" data-do="dates">'+icon('calendar')+range(state.from,state.to)+icon('down')+'</button>';
  const {rows,accounts,reports,pairs} = scope();
  const gaps = accounts.filter(a=>a.start>state.from || a.end<state.to);
  $('#coverage').innerHTML = all ? '' : gaps.map(a=>'<div class="notice">'+icon('info')+'<span>'+esc(a.name)+': выписка доступна только за '+range(a.start,a.end)+'. Вне этого периода данные не учтены.</span></div>').join('');
  if (!all && state.tab!=='payouts' && pairs.length) {
    $('#coverage').innerHTML += '<div class="pair-line"><label><input id="external" type="checkbox" '+(state.external?'checked':'')+'>Исключить переводы между выбранными счетами</label><button class="text-btn" data-do="pairs">'+pairs.length+(pairs.length===1?' перевод':' перевода')+' на '+money(sumIn(pairs))+'</button></div>';
    if (state.pairsOnly) $('#coverage').innerHTML += '<div class="notice">'+icon('info')+'Каждый перевод показан дважды: списание с одного счёта и поступление на другой.</div>';
  }
  if (all) $('#content').innerHTML = filesPage();
  else if (!reports.length) $('#content').innerHTML = '<div class="empty card">Нет выписки за этот период.<button class="primary" data-do="alltime">Показать доступный период</button></div>';
  else if (state.tab === 'overview') $('#content').innerHTML = overview(rows,reports,state.external && pairs.length>0);
  else {
    $('#content').innerHTML = toolsBar(rows)+'<div id="results"></div>';
    listResults();
  }
}
function go(tab, extra={}) {
  const keepMarket=['articles','usn'].includes(tab)&&['articles','usn'].includes(state.tab);
  const channel=keepMarket?state.channel:'all';
  Object.assign(state, queryDefaults(), {tab,channel,sort:tab==='parties'?'turnover':'date'},extra);
  if (location.pathname+location.search!==tabPath(tab)) history.replaceState(null,'',tabPath(tab));
  render();
  window.scrollTo(0,0);
}
function badge(a) {
  return '<span class="avatar a'+a.id+'">'+esc(short(a.name).slice(0,1))+'</span>';
}
function kpi(label, glyph, value, sub, style, action='') {
  const tag = action ? 'button' : 'div';
  return '<'+tag+' class="kpi card '+style+'" '+action+'><div class="metric-head">'+label+'<span>'+icon(glyph)+'</span></div><strong>'+value+'</strong><span class="sub">'+sub+'</span></'+tag+'>';
}
function overview(rows,reports,mutual) {
  const plus = sumIn(rows), minus = sumOut(rows), net = plus-minus;
  const count = rows.filter(r=>r.incoming).length;
  const start = total(reports,'open'), end = total(reports,'close');
  return '<section class="metrics">'+
    kpi('Остаток на '+date(state.to),'wallet',money(end),'На начало: '+money(start),'balance')+
    kpi('Поступления','plus',money(plus),plural(count),'income','data-dir="in"')+
    kpi('Списания','minus',money(minus),plural(rows.length-count),'expense','data-dir="out"')+
    kpi('Изменение остатка','net','<span class="'+tone(net)+'">'+signed(net)+'</span>','Поступления − списания','delta')+'</section>'+
    '<div class="summary"><section class="card chart-card"><div class="section-head"><h2>Движение денег</h2><div class="legend"><span>Поступления</span><span>Списания</span></div></div>'+
    chart(rows)+'</section><section class="card breakdown"><div class="section-head"><h2>По категориям</h2>'+
    tabs([['out','Списания'],['in','Поступления']],state.breakdown,'break')+'</div>'+breakdown(rows)+'</section></div>'+
    '<section class="card companies"><div class="section-head"><h2>По компаниям</h2><button data-tab="files" class="text-btn">Исходные выписки</button></div>'+
    (mutual?'<p class="note">Здесь показаны полные банковские обороты каждой компании, включая взаимные переводы. Остатки от фильтра не меняются.</p>':'')+
    '<div class="table-wrap"><table><thead><tr><th>Компания</th><th>На начало</th><th>Поступления</th><th>Списания</th><th>Изменение</th><th>На конец</th></tr></thead><tbody>'+
    reports.map(r=>'<tr data-company="'+r.account.id+'"><td><button class="company-name" data-company="'+r.account.id+'">'+badge(r.account)+'<span>'+esc(r.account.name)+'<small>•• '+r.account.number.slice(-4)+' · '+range(r.from,r.to)+'</small></span></button></td><td>'+money(r.open)+'</td><td>'+money(r.plus)+'</td><td>'+money(r.minus)+'</td><td class="'+tone(r.net)+'">'+signed(r.net)+'</td><td><b>'+money(r.close)+'</b></td></tr>').join('')+
    '</tbody></table></div></section>'+
    '<div class="rankings">'+partyRank(rows,true)+partyRank(rows,false)+'</div>';
}
function tabs(options, value, attr) {
  return '<div class="segments">'+options.map(([id,n])=>'<button data-'+attr+'="'+id+'" aria-pressed="'+(value===id)+'">'+n+'</button>').join('')+'</div>';
}
function chart(rows) {
  const dayMode = state.from.slice(0,7) === state.to.slice(0,7);
  const length = dayMode ? 10 : 7;
  const values = group(rows,r=>r.date.slice(0,length));
  const cursor = new Date(state.from);
  if (!dayMode) cursor.setUTCDate(1);
  chartPoints = [];
  while (cursor.toISOString().slice(0,10) <= state.to) {
    const key = cursor.toISOString().slice(0,length);
    const items = values.get(key) || [];
    const label = dayMode ? String(cursor.getUTCDate()) : months[cursor.getUTCMonth()];
    const a=last([state.from,cursor.toISOString().slice(0,10)]);
    if(dayMode) cursor.setUTCDate(cursor.getUTCDate()+1);
    else cursor.setUTCMonth(cursor.getUTCMonth()+1);
    const b=first([state.to,new Date(+cursor-86400000).toISOString().slice(0,10)]);
    chartPoints.push({a,b,key,label,plus:sumIn(items),minus:sumOut(items)});
  }
  const max = Math.max(100,...chartPoints.flatMap(d=>[d.plus,d.minus]))/100;
  const power = 10 ** Math.floor(Math.log10(max/4));
  const step = [1,1.5,2,2.5,3,4,5,6,8,10].find(v=>v*power>=max/4) * power;
  const ceiling = step * 4;
  const unit = ceiling >= 1e6 ? 1e6 : ceiling >= 1e3 ? 1e3 : 1;
  const multiYear = state.from.slice(0,4) !== state.to.slice(0,4);
  const axis = Array.from({length:5},(_,i)=>'<div class="gridline" style="bottom:'+i*25+'%"><span>'+(step*i/unit).toLocaleString('ru-RU')+'</span></div>').join('');
  const bar = value => '<i style="height:'+(value/ceiling)+'%;min-height:'+(value?2:0)+'px"></i>';
  const bars = chartPoints.map((d,i)=>{
    const label = d.label+(multiYear && (i===0 || d.label==='янв') ? ' ’'+d.key.slice(2,4):'');
    return '<button data-point="'+i+'" aria-label="'+(dayMode?date(d.key):fullMonth(d.key))+': поступления '+money(d.plus)+', списания '+money(d.minus)+'">'+bar(d.plus)+bar(d.minus)+'<span>'+label+'</span></button>';
  }).join('');
  const compact = !dayMode && !multiYear ? ' single-year' : '';
  return '<div class="axis-name">'+(unit===1e6?'млн ₽':unit===1e3?'тыс. ₽':'₽')+'</div><div class="chart-scroll"><div class="plot'+compact+'" style="--min-plot:'+chartPoints.length*(dayMode?26:42)+'px">'+axis+'<div class="bars">'+bars+'</div></div></div>';
}
function breakdown(rows) {
  const incoming = state.breakdown==='in';
  const items = rows.filter(r=>r.incoming===incoming);
  const sum = total(items,'amount');
  const buckets = [...group(items,r=>r.category)].map(([key,v])=>({key,amount:total(v,'amount')})).sort((a,b)=>b.amount-a.amount);
  if(!items.length) return '<div class="empty">За этот период операций нет</div>';
  return '<div class="ranks '+state.breakdown+'">'+buckets.slice(0,5).map(b=>
    '<button class="rank" data-cat="'+esc(b.key)+'"><span>'+esc(b.key)+'</span><b>'+money(b.amount)+'</b><span class="track"><i style="width:'+100*b.amount/sum+'%"></i></span><small>'+percent(b.amount,sum)+'</small></button>').join('')+
    '</div><button class="text-btn" data-do="categories">Все категории ('+buckets.length+')</button>';
}
function partyRank(rows,incoming) {
  const items = rows.filter(r=>r.incoming===incoming);
  const sum = total(items,'amount');
  const parties = [...group(items,r=>r.party)].map(([key,v])=>({key,label:v[0].label,amount:total(v,'amount')})).sort((a,b)=>b.amount-a.amount);
  return '<section class="card"><div class="section-head"><h2>'+(incoming?'От кого поступило':'Кому заплатили')+'</h2><button class="text-btn" data-rank="'+(incoming?'in':'out')+'">Все</button></div>'+
    (parties.slice(0,5).map(p=>'<button class="party-row" data-party="'+esc(p.key)+'" data-side="'+(incoming?'in':'out')+'"><span>'+esc(p.label)+'</span><b>'+money(p.amount)+'</b><small>'+percent(p.amount,sum)+'</small></button>').join('')||'<p class="note">Нет операций</p>')+'</section>';
}
function toolsBar(rows) {
  if (state.tab==='payouts') return '<div class="tools">'+
    '<label class="search">'+icon('search')+'<input type="search" id="search" autocomplete="off" spellcheck="false" aria-label="Поиск по выплатам" placeholder="Номер отчёта, счёта или платежа" value="'+esc(state.search)+'"></label>'+
    tabs([['all','Все'],['wb','WB'],['ozon','Ozon']],state.channel,'channel')+
    select('matchStatus','Сверка',[['all','Все статусы'],['proof','УПД по номеру отчёта'],['offset','Акты взаимозачёта WB'],['delta','Разница с PDF WB'],['basis','Документ из назначения'],['act','Возможный акт 1С'],...Object.entries(statusNames).filter(([k])=>k!=='act'&&db.rows.some(r=>r.link?.status===k))],state.matchStatus)+
    '<button class="text-btn" data-do="reset">Сбросить фильтры</button></div>'+
    '<p class="note reconcile-note">Нажмите на поступление, чтобы увидеть расчёт и основания. У WB сверяем сумму к выплате, у Ozon ищем сам перевод в отчёте. Документы за период показаны отдельно. Файлы — в ярлыке «Документы WB и Ozon» на рабочем столе.</p>';
  const ops = state.tab==='operations';
  const categories = [...new Set(rows.map(r=>r.category))].sort((a,b)=>a.localeCompare(b,'ru'));
  const party = state.party && db.rows.find(r=>r.party===state.party)?.label;
  const filter = party ? '<button data-do="unpin" class="chip">'+esc(party)+icon('close')+'</button>' : '';
  return '<div class="tools"><label class="search">'+icon('search')+'<input type="search" autocomplete="off" spellcheck="false" id="search" aria-label="Поиск" placeholder="'+(ops?'Контрагент, назначение, № платежа или отчёта':'Название или ИНН')+'" value="'+esc(state.search)+'"></label>'+
    (ops?tabs([['all','Все'],['in','Поступления'],['out','Списания']],state.direction,'direction'):'')+
    select('category','Категория',[['','Все категории'],...categories.map(c=>[c,c])],state.category)+'</div><div class="chips">'+filter+
    (state.pairsOnly?'<button data-do="allpairs" class="chip">Взаимные переводы'+icon('close')+'</button>':'')+
    '<button class="text-btn" data-do="reset">Сбросить фильтры</button></div>';
}
function filtered() {
  const q = norm(state.search).replace(/^№\s*/,'');
  if (state.tab==='payouts') return scope().rows.filter(r=>r.link &&
    (state.channel==='all'||state.channel===r.link.channel) &&
    passesStatus(r.link,state.matchStatus) && (!q||r.search.includes(q)));
  return scope().rows.filter(r=>(!state.pairsOnly || r.paired) && (!state.party || state.party===r.party)
    && (!state.category || state.category===r.category)
    && (state.direction==='all' || (state.direction==='in')===r.incoming)
    && (!q || (state.tab==='operations'?r.search:norm([r.label,r.name,r.inn].join(' '))).includes(q)));
}
function th(k,s) {
  const active = state.sort===k;
  return '<th'+(active?' aria-sort="'+(state.desc?'descending':'ascending')+'"':'')+'><button data-sort="'+k+'">'+s+(active?'<span class="'+(state.desc?'':'flip')+'">'+icon('down')+'</span>':icon('sort'))+'</button></th>';
}
function makePartyRows(rows) {
  return [...group(rows,r=>r.party)].map(([key,v])=>{
    const plus = sumIn(v), minus=sumOut(v);
    return {key,label:v[0].label,inn:v.find(r=>r.inn)?.inn,n:v.length,plus,minus,net:plus-minus,turnover:plus+minus};
  });
}
function listResults() {
  const rows = filtered();
  const payouts = state.tab==='payouts';
  const ops = state.tab==='operations'||payouts;
  const data = ops ? rows : makePartyRows(rows);
  const key = state.sort;
  data.sort((a,b)=>{
    const v=a[key], w=b[key];
    return (state.desc?-1:1)*(typeof v==='string'?v.localeCompare(w,'ru'):v-w);
  });
  const pages = Math.ceil(data.length/PAGE_SIZE);
  state.page=Math.max(0,Math.min(pages-1,state.page));
  const chunk = data.slice(state.page*PAGE_SIZE,(state.page+1)*PAGE_SIZE);
  const plus = sumIn(rows), minus=sumOut(rows);
  const summary = payouts ? payoutTotals(rows) : '<div class="totals"><span>'+(!ops?'Контрагентов: '+num(data.length)+' · ':'')+plural(rows.length)+'</span><span>Поступило <b class="green">'+money(plus)+'</b></span><span>Списано <b>'+money(minus)+'</b></span><span>Разница <b>'+signed(plus-minus)+'</b></span></div>';
  if (!rows.length) {
    $('#results').innerHTML = '<div class="card empty">По этим условиям ничего не найдено.<button data-do="reset" class="primary">Сбросить фильтры</button></div>'; return;
  }
  const header = payouts ? th('date','Поступление')+'<th>Компания</th>'+th('label','Площадка и документы')+'<th>Сверка</th>'+th('amount','Сумма') : ops ? th('date','Дата')+'<th>Компания</th>'+th('label','Контрагент и назначение')+'<th>Категория / сверка</th>'+th('amount','Сумма') :
    th('label','Контрагент')+th('n','Операций')+th('plus','Поступления')+th('minus','Списания')+th('net','Разница')+th('turnover','Оборот');
  const body = chunk.map(r=>ops ?
    '<tr data-row="'+r.id+'"><td>'+date(r.date)+'<small>№ '+esc(r.doc.Номер)+'</small></td><td>'+esc(short(db.accounts[r.account].name))+'</td><td><button class="name" data-row="'+r.id+'">'+(payouts?marketName(r.link)+' · ':'')+esc(r.label)+'</button>'+linkLine(r.link)+(payouts?'':'<small class="purpose">'+esc(r.purpose)+'</small>')+'</td><td>'+(r.link?statusChip(r.link):'<span class="tag">'+esc(r.category)+'</span>')+(r.paired?'<small>Между счетами</small>':'')+'</td><td class="'+(r.incoming?'green':'')+'"><b>'+signed((r.incoming?1:-1)*r.amount)+'</b></td></tr>' :
    '<tr data-party="'+esc(r.key)+'"><td><button class="name" data-party="'+esc(r.key)+'">'+esc(r.label)+'</button><small>'+esc(r.inn?'ИНН '+r.inn:'Без ИНН')+'</small></td><td>'+num(r.n)+'</td><td>'+money(r.plus)+'</td><td>'+money(r.minus)+'</td><td class="'+tone(r.net)+'">'+signed(r.net)+'</td><td><b>'+money(r.turnover)+'</b></td></tr>').join('');
  const pagination = pages>1?'<div class="pagination"><button aria-label="Назад" class="outline" data-page="-1" '+(!state.page?'disabled':'')+'>'+icon('prev')+'</button><span>Страница '+(state.page+1)+' из '+pages+'</span><button aria-label="Далее" class="outline" data-page="1" '+(state.page+1>=pages?'disabled':'')+'>'+icon('next')+'</button></div>':'';
  $('#results').innerHTML = summary+'<section class="card list"><div class="table-wrap"><table class="'+(ops?'ops':'parties')+'"><thead><tr>'+header+'</tr></thead><tbody>'+body+'</tbody></table></div>'+pagination+'</section>';
}
function filesPage() {
  return '<div class="files">'+db.accounts.map(a=>{
    const s = period(a,a.start,a.end);
    return '<section class="card"><div class="company-name">'+badge(a)+'<h2>'+esc(a.name)+'</h2></div><p>'+esc(a.bank)+'<br>Счёт •• '+a.number.slice(-4)+'</p><strong>'+range(a.start,a.end)+'</strong><dl>'+
      details([['Остаток на начало',money(s.open)],['Поступления',money(s.plus)],['Списания',money(s.minus)],['Остаток на конец',money(s.close)],['Операции',num(a.rows.length)]])+
      '</dl><div class="verified">'+icon('shield')+'Сверено дней: '+a.balances.length+'</div><button class="primary" data-file="'+a.id+'">Показать операции</button><button class="outline" data-download="'+a.id+'">'+icon('download')+'Скачать оригинал</button><small>'+esc(a.file)+'</small></section>';
  }).join('')+'</div><p class="note">Здесь показаны полные периоды всех исходных выписок без фильтров. Скачанный файл 1С содержит реквизиты и операции в открытом виде.</p>';
}
function details(entries) {
  return entries.filter(([,v])=>v).map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('');
}
function modal(label, html) {
  hideTip();
  $('#dialog').innerHTML='<div class="modal-head"><h2 id="modal-title">'+esc(label)+'</h2><button class="icon" aria-label="Закрыть окно" data-do="dismiss">'+icon('close')+'</button></div>'+html;
  $('#dialog').showModal();
}
const statusNames={order:'Поручение найдено',registry:'Оплата по реестру',exact:'Сумма сошлась',group:'Сошлось по группе',act:'Возможный акт 1С',reference:'Только по выписке',missing:'Нет отчёта',special:'Не за продажи'};
function passesStatus(m,key) {
  if(key==='all'||key===m.status)return true;
  if(key==='proof')return m.docs.some(d=>d.edo?.length||d.paper?.length);
  if(key==='offset')return !!m.offsets?.length;
  if(key==='delta')return m.docs.some(d=>d.original?.delta);
  if(key==='act')return !!m.act;
  if(key==='basis')return !!m.basis;
  return false;
}
const marketName=m=>m.channel==='wb'?'WB':'Ozon';
const statusChip=m=>'<span class="tag '+m.status+'">'+statusNames[m.status]+'</span>';
const refText=ref=>ref.type+' № '+ref.number+(ref.date?' от '+date(ref.date):'');
function docText(d) {
  if(d.kind==='cash') return 'Движение средств Ozon · '+range(d.from,d.to);
  if(d.kind==='accrual') return 'Начисления Ozon · '+range(d.from,d.to);
  return (d.kind==='main'?'Еженедельный отчёт':'Уведомление о выкупе')+' № '+d.number+' · '+range(d.from,d.to);
}
function linkLine(m) {
  if(!m) return '';
  const lines=m.refs.map(refText);
  if(m.channel==='wb' && m.docs.length) {
    for(const [key,items] of group(m.docs,d=>d.from)) lines.push(items.map(d=>(d.kind==='main'?'Отчёт':'Выкуп')+' № '+d.number).join(' + ')+' · '+range(key,items[0].to));
    const edoc=m.docs.flatMap(d=>[...(d.edo||[]),...(d.paper||[])]);
    if(edoc.length)lines.push('УПД по номеру отчёта: '+edoc.length+(m.offsets?.length?' · Актов зачёта: '+m.offsets.length:''));
  }
  if(m.transaction) {
    const e=m.transaction.entry;
    lines.unshift((m.status==='order'?'Поручение':'Оплата в Ozon')+' № '+e.number+' · строка '+e.line+' отчёта за '+date(m.transaction.from).slice(3));
  } else if(m.channel==='ozon') lines.push(...m.docs.map(docText));
  if(m.otherContract)lines.push('Нет отчёта по договору '+m.otherContract);
  if(m.act) lines.push('Возможный акт 1С № '+m.act.number);
  if(!lines.length) lines.push(m.reason==='compensation'?'Добровольная компенсация':'Нужен отчёт за предшествующий период');
  const delta=m.docs.filter(d=>d.original?.delta).map(d=>'PDF № '+d.number+': '+signed(d.original.delta));
  return '<small class="doc-line">'+lines.map(esc).join('<br>')+'</small>'+(delta.length?'<small class="paper-alert">'+delta.map(esc).join('<br>')+'</small>':'');
}
function payoutTotals(rows) {
  const single=rows.filter(r=>r.link.transaction||r.link.status==='exact');
  const shared=rows.filter(r=>r.link.status==='group');
  const rest=rows.filter(r=>!r.link.ids&&!r.link.transaction);
  return '<div class="payout-totals">'+[[rows,'Всего поступлений'],[single,'Сверено по платежу'],[shared,'Только по группе'],[rest,'Без сверки с площадкой']].map(([list,label])=>
    '<div><span>'+label+' · '+list.length+'</span><b>'+money(sumIn(list))+'</b></div>').join('')+'</div>';
}
function edoCard(item) {
  const u=new URL(item.link);
  const open=u.origin==='https://online.sbis.ru'&&u.pathname==='/opendoc.html'&&!u.username&&!u.password?
    '<a href="'+esc(u.href)+'" rel="noopener noreferrer" target="_blank">Открыть в СБИС ↗</a>':'';
  const label=item.kind+' № '+item.number;
  const lines=item.lines.map(t=>[t.name,money(t.amount)]);
  const firstLine=item.lines[0].name;
  const subject=item.contract?'Услуги по договору '+item.contract:
    (/возмещение/i.test(firstLine)?'Возмещение расходов'+(item.lines.some(t=>/штраф/i.test(t.name))?' и штрафы':''):firstLine.split(/ по отч[её]ту/i)[0]);
  return '<article class="evidence"><div><b>'+esc(label)+'</b><strong>'+money(item.amount)+'</strong></div>'+
    '<small>'+date(item.date)+' · '+esc(subject)+'</small>'+
    '<details class="math"><summary>Строки УПД и статус</summary><dl>'+details(lines)+'</dl>'+
    (item.state?'<small>Статус в СБИС: '+esc(item.state)+'</small>':'')+'</details>'+open+'</article>';
}
function registryCard(t){
  const why=t.by==='number'?'В уведомлении указан номер этого отчёта WB.':t.by==='gross'?
    'Совпали дата окончания и сумма продаж до удержаний. Номера отчёта WB в реестре нет.':
    'Совпали организация и сумма, даты близки. В акте не указан номер из платежа — связь требует проверки.';
  return '<article class="evidence"><div><b>1С · № '+esc(t.number)+'</b><strong>'+money(t.amount)+'</strong></div>'+
    '<small>'+date(t.date)+' · '+esc(t.type)+'</small><small>'+why+'</small><small>'+esc(t.file)+', строка '+t.line+'</small></article>';
}
function originalAmount(d) {
  const o=d.original;
  if(!o)return '';
  if(d.kind==='main')return '<small>Оригинал WB, PDF · к перечислению '+money(o.net)+'</small>'+
    (o.delta?'<small class="paper-alert">В PDF '+(o.delta>0?'больше':'меньше')+' на '+money(Math.abs(o.delta))+', чем в финансовом отчёте. В расчёте выплаты использован финансовый отчёт.</small>':'');
  const fee=o.fee?' − '+money(o.fee)+' по УПД = '+money(d.amount)+' к выплате':'';
  return '<small>Сумма выкупа в XLSX, строка '+o.sourceLine+': '+money(o.face)+fee+'</small>'+
    (!o.fee&&o.face!==d.amount?'<small>В расчёт выплаты входит итог после удержаний, а не сумма выкупа из уведомления.</small>':'')+
    '<small>УПД на услуги WB не заменяет исходящий УПД продавца на выкуп. В доступной выгрузке СБИС исходящий УПД к этому уведомлению не найден.</small>';
}
function paperDifference(m){
  if(m.channel!=='wb'||!m.docs.length||!m.docs.every(d=>d.original))return '';
  let total=0;
  for(const d of m.docs){
    const o=d.original;
    if(d.kind==='main')total+=o.net;
    else if(o.fee||o.face===d.amount)total+=o.face-(o.fee||0);
    else return '';
  }
  const delta=total-m.bankAmount;
  if(!delta)return '';
  return '<p class="paper-alert">По PDF и уведомлениям за вычетом услуг по выкупу: <b>'+money(total)+'</b>. Это на '+money(Math.abs(delta))+' '+(delta>0?'больше':'меньше')+', чем '+(m.ids.length>1?'в группе переводов':'в банке')+'.</p>';
}
function paperCard(t) {
  return '<article class="evidence"><div><b>УПД № '+esc(t.number)+'</b><strong>'+(Number.isInteger(t.amount)?money(t.amount):'')+'</strong></div>'+
   '<small>'+date(t.date)+' · WB, PDF'+(t.services?.length?' · '+esc(t.services.join(', ')):'')+'</small></article>';
}
function offsetCards(m) {
  if(!m.offsets?.length)return '';
  return '<details class="period-docs offsets"><summary>Акты взаимозачёта WB · '+m.offsets.length+'</summary>'+
    '<p class="note">Зачёт погашает долг по УПД, а не банковский перевод. Повторно вычитать его не нужно.</p>'+
    m.offsets.map(t=>'<article class="evidence"><div><b>Акт № '+esc(t.number)+'</b><strong>'+money(t.amount)+'</strong></div><small>'+date(t.date)+' · УПД № '+esc(t.upd)+'</small><small>'+
      (t.report?'В УПД указан отчёт № '+esc(t.report)+'.':'Дата совпадает с концом периода. Прямая связь с отчётом не установлена.')+'</small></article>').join('')+'</details>';
}
function ozonEntry(e) {
  const sides=[e.debit?'Дебет '+money(e.debit):'',e.credit?'Кредит '+money(e.credit):''].filter(Boolean).join(' · ');
  return '<article class="evidence"><b>'+esc(e.type)+' '+esc(e.label)+'</b><small>Строка '+e.line+' · '+esc(sides)+'</small></article>';
}
function statementCard(m) {
  const s=m.transaction;
  if(!s)return '';
  const e=s.entry;
  const basis=m.basis?'<h3>Совпал документ из назначения платежа</h3>'+ozonEntry(m.basis)+
    '<small>Отчёт за '+date(m.basis.from).slice(3)+'. Совпали номер и сумма.'+(m.refs.some(t=>t.number===m.basis.number&&t.date!==m.basis.date)?' Дата документа отличается от даты в назначении.':'')+'</small>':'';
  return '<h3>Отчёт о взаиморасчётах Ozon</h3><div class="report-item statement"><div><b>'+esc(e.type)+' № '+esc(e.number)+'</b><strong>'+money(e.debit)+'</strong></div>'+
    '<small>'+date(e.date)+' · XLSX, строка '+e.line+' · договор '+esc(s.contract)+'</small><small>'+range(s.from,s.to)+'</small>'+
    '<p class="source-note">'+(s.kind==='order'?'Совпали номер поручения, дата поручения или зачисления, сумма и договор.':'Совпали договор, дата зачисления и сумма. Номер в Ozon внутренний, а номер реестра взят из банка. Это не совпадение по номеру поручения.')+'</p>'+
    '<details class="period-docs statement-docs"><summary>Документы и сальдо за месяц выплаты</summary>'+
    '<p class="note">Это движение за весь месяц, а не распределение одного платежа. Сальдо показано как кредит минус дебет.</p>'+
    '<dl>'+details([['Сальдо на начало',money(s.startBalance)],['Сальдо на конец',money(s.endBalance)]])+'</dl>'+
    '<div class="entry-list">'+s.docs.map(ozonEntry).join('')+'</div></details>'+basis+'</div>';
}
function reportCard(d) {
  const info=d.kind==='cash'?'Ozon API · К перечислению за период движения средств.':
    d.kind==='accrual'?'Архив Ozon · '+num(d.count)+' строк начислений. '+(d.cashFrom?'Та же сумма в движении средств API за '+range(d.cashFrom,d.cashTo)+'.':'Это не месячный отчёт о реализации.'):
    (d.source==='api'?'WB API · Итого к оплате':d.filename?'Сводный отчёт WB · Итого к оплате':'Архив WB · Расчёт по строкам отчёта')+(d.count?' · '+num(d.count)+' строк':'')+(d.checked?' · Сверено с файлом':'');
  const source=d.filename?d.filename+' · Sheet1, строка '+d.line:d.file;
  let breakdown='';
  if (d.parts) {
    const labels=['К перечислению за товар','Логистика','Хранение','Штрафы','Удержания','Приёмка','Корректировка вознаграждения','Изменение срока перечисления','Участие в программе лояльности','Удержано баллов по программе лояльности'];
    const entries=d.parts.flatMap((v,i)=>!i||v?[[labels[i],i?signed(-v):money(v)]]:[]);
    if(d.amount!==d.calculated) entries.push(['Разница с итогом отчёта',signed(d.amount-d.calculated)]);
    entries.push(['К оплате',money(d.amount)]);
    breakdown='<details class="math"><summary>Расчёт и удержания</summary><dl>'+details(entries)+'</dl></details>';
  }
  const evidence=d.edo?.length||d.paper?.length?'<h4>УПД со ссылкой на № '+esc(d.number)+'</h4>'+(d.edo||[]).map(edoCard).join('')+(d.paper||[]).map(paperCard).join(''):'';
  return '<div class="report-item"><div><b>'+esc(docText(d).split(' · ')[0])+'</b><strong>'+money(d.amount)+'</strong></div><small>'+range(d.from,d.to)+(d.created?' · сформирован '+date(d.created):'')+'</small><small>'+esc(info)+'</small>'+originalAmount(d)+(source?'<small>'+esc(source)+'</small>':'')+breakdown+evidence+(d.internal?registryCard(d.internal):'')+'</div>';
}
function reconciliation(r) {
  const m=r.link;
  if(!m) return '';
  const refs=m.refs.length?'<h3>Указано в назначении платежа</h3>'+m.refs.map(t=>'<div class="ref">'+esc(refText(t))+'</div>').join(''):'';
  let note='';
  if (m.status==='special') note=m.reason==='court'?'Взыскание по исполнительному листу. Не относится к оплате продаж.':'Добровольная компенсация за пострадавшие товары. В отчётах об утрате указаны товары и количество, но нет суммы и номера этого перевода.';
  if (m.status==='missing') note='В доступных отчётах нет точного совпадения. Дата договора из назначения не подменяет номер отчёта. Нужен отчёт WB за предшествующий период.';
  if (m.status==='reference') note=m.otherContract?'Нужен отчёт о взаиморасчётах Ozon по договору '+esc(m.otherContract)+' за '+date(r.date).slice(3)+'. Подключённый кабинет возвращает другой договор.':'Номера взяты из банковской выписки. Подтвердить сумму по отчётам Ozon пока не удалось.';
  if (m.status==='act') note='Сумма совпала с актом списания в реестре 1С, но отчёт Ozon для подтверждения не найден.';
  if (m.status==='exact') note=m.channel==='wb'?'Итог к выплате по финансовым отчётам совпал с поступлением. В назначении нет номеров отчётов: связь расчётная. УПД и акты повторно не вычитаются.':'Итог периода совпал с переводом. Месячного отчёта о взаиморасчётах за месяц платежа пока нет.';
  if (m.transaction)note='Строка взаиморасчётов подтверждает перевод. Сама по себе она не указывает, какая часть каждого документа оплачена.'+(m.ids?.length>1?' Итоги начислений сошлись только для всей группы платежей.':'');
  if (m.status==='group') note='Совпал общий итог группы. Какую часть каждого документа оплатили этим переводом, по доступным данным определить нельзя.';
  const groupInfo=!(m.ids?.length>1)?'':'<h3>Поступления в группе</h3>'+m.ids.map(id=>{
    const row=db.rows.find(t=>t.id===id);
    return '<button class="group-link" data-related="'+id+'" '+(id===r.id?'disabled':'')+'><span>'+date(row.date)+' · № '+esc(row.doc.Номер)+(id===r.id?' · этот платёж':'')+'</span><b>'+money(row.amount)+'</b></button>';
  }).join('');
  const totals=m.ids?'<dl class="compare">'+details([[m.ids.length>1?'Поступило по группе':'Поступило в банк',money(m.bankAmount)],['По финансовым отчётам',money(m.docsAmount)],['Разница',money(m.bankAmount-m.docsAmount)]])+'</dl>':'';
  const cash=m.cashEntry;
  const transfers=cash?'<div class="report-item cash-window"><div><b>Выплачено за период</b><strong>'+money(cash.paid)+'</strong></div><small>'+range(cash.from,cash.to)+' · движение средств Ozon, строка '+cash.line+'</small><small>'+
    (cash.count===1?'Сумма выплаты совпала с этим переводом.':'Сумма всех переводов за период: № '+esc(cash.orders.join(', '))+'. В отчёте они указаны одним итогом.')+'</small></div>':'';
  const monthly=m.periodDocs?.length||m.months?.length||m.earnings?.length?'<details class="period-docs earnings"><summary>Другие документы за месяц начислений</summary>'+
    '<p class="note">Совпали компания и период. Эти документы относятся ко всему месяцу, а не к отдельному переводу. В расчёт платежа они не включены.</p>'+
    (m.earnings||[]).map(t=>'<article class="evidence"><b>Отчёт о реализации Ozon № '+esc(t.sale)+'</b><small>'+range(t.from,t.to)+' · детализация в локальном архиве</small></article>').join('')+
    (m.months||[]).filter(t=>!m.earnings?.some(a=>a.sale===t.number)).map(t=>'<article class="evidence"><b>Отчёт о реализации Ozon № '+esc(t.number)+'</b><small>'+range(t.from,t.to)+' · '+esc(t.file)+'</small></article>').join('')+
    (m.periodDocs||[]).map(edoCard).join('')+'</details>':'';
  return '<section class="reconciliation"><div class="section-head"><h2>'+marketName(m)+' · '+esc(short(db.accounts[r.account].name))+'</h2>'+statusChip(m)+'</div>'+statementCard(m)+refs+
   (note?'<p class="note">'+note+'</p>':'')+(!m.transaction?transfers:'')+groupInfo+totals+paperDifference(m)+
   (m.docs.length?'<h3>'+(m.channel==='wb'?'Состав выплаты по отчётам WB':'Сверка с отчётами Ozon')+'</h3>'+m.docs.map(reportCard).join(''):'')+
   offsetCards(m)+(m.act?registryCard(m.act):'')+monthly+'</section>';
}

// The settlement date and the sales period differ at year-end. Do not mix
// January earnings into the December breakdown or count supporting UPDs twice.
function articleScope() {
  const b=db.articles;
  const report=b.report.filter(p=>(state.account==='all'||+state.account===p.account)&&
    (state.channel==='all'||state.channel===p.market.toLowerCase()));
  const ids=new Set(report.map(p=>p.id));
  const orgs=b.orgs.filter(c=>report.some(p=>p.company===c));
  const items=b.items.filter(t=>ids.has(t.id)&&
    (state.tab!=='usn'||state.usnDates==='all'||dated2025(t)===(state.usnDates==='prior')));
  return {report,orgs,items,financial:b.financial.filter(t=>ids.has(t.id))};
}
const dated2025=t=>t.issued.startsWith('2025-');
const amtCell=(n,style='')=>'<td class="'+style+'">'+(n===null?'—':money(n))+'</td>';
const amountOf=lines=>lines.length?total(lines,'amount'):null;
const articleHeader=names=>'<thead><tr>'+names.map(n=>'<th scope="col">'+esc(n)+'</th>').join('')+'</tr></thead>';
function articleTable(caption,headers,body) {
  return '<div class="article-scroll" tabindex="0" role="region" aria-label="'+esc(caption)+'"><table class="article-table" aria-label="'+esc(caption)+'">'+
    articleHeader(headers)+'<tbody>'+body+'</tbody></table></div>';
}
function articleMatrix({items,orgs}) {
  const split=orgs.length>1;
  const cells=lines=>{
    const base=lines.filter(dated2025);
    return amtCell(amountOf(base),'prior')+
      (split?orgs.map(c=>amtCell(amountOf(base.filter(t=>t.company===c)))).join(''):'')+
      amtCell(amountOf(lines.filter(t=>!dated2025(t))))+amtCell(amountOf(lines));
  };
  let body='<tr class="article-sum"><th scope="row">Итого к выплате</th>'+cells(items)+'</tr>';
  for(const market of ['WB','Ozon']){
    const lines=items.filter(t=>t.market===market);
    if(!lines.length)continue;
    body+='<tr class="article-group"><th scope="row">'+(market==='WB'?'Wildberries':market)+'</th>'+cells(lines)+'</tr>';
    db.articles.categories.forEach((c,j)=>{
      if(c.market!==market)return;
      const a=lines.filter(t=>t.article===c.name);
      if(a.length)body+='<tr><th scope="row"><button class="article-link" data-article="'+j+'"><span>'+esc(c.name)+taxBadge(c.tax)+'</span>'+icon('next')+'</button></th>'+cells(a)+'</tr>';
    });
  }
  return articleTable('Статьи начислений и удержаний',['Статья · учёт по УСН','Документы 2025',...(split?orgs:[]),'Декабрь в счетах 2026','Весь декабрь'],body);
}
function statementLines(items) {
  return [...group(items,t=>t.id+':'+t.doc).values()]
    .sort(([x],[y])=>x.issued.localeCompare(y.issued)||x.company.localeCompare(y.company,'ru')||x.doc.localeCompare(y.doc));
}
function documentMatrix({items}) {
  const sums=a=>amtCell(total(a,'amount'),'prior')+amtCell(total(a.filter(t=>t.amount>0),'amount'))+
    amtCell(total(a.filter(t=>t.amount<0),'amount'));
  const all=statementLines(items);
  let body='';
  for(const prior of [true,false]){
    const lines=items.filter(t=>dated2025(t)===prior);
    if(!lines.length)continue;
    body+='<tr class="article-group"><th scope="row">'+(prior?'Документы 2025':'Декабрь в счетах 2026')+'</th><td></td>'+sums(lines)+'<td></td></tr>';
    all.forEach((a,i)=>{
      const t=a[0];
      if(dated2025(t)!==prior)return;
      body+='<tr><th scope="row"><button class="article-link" data-statement="'+i+'">'+esc(t.kind)+' № '+esc(t.doc)+icon('next')+'</button>'+
        '<small>от '+date(t.issued)+' · '+esc(t.company)+'</small></th><td>'+date(t.from)+' – '+date(t.to)+'</td>'+sums(a)+
        '<td><button class="text-btn" data-row="'+esc(t.id)+'">№ '+esc(t.order)+'</button><small>'+date(t.date)+'</small></td></tr>';
    });
  }
  return articleTable('Расчёт по документам',['Документ','Период','К выплате за декабрь','Начисления','Вычеты','Платёж'],body);
}
function postingList(a) {
  return '<dl>'+a.map(t=>{
    const tax=db.articles.categories.find(c=>c.market===t.market&&c.name===t.article)?.tax;
    return '<div><dt>'+esc(t.article)+taxBadge(tax)+'<small>'+postingNote(t)+'</small></dt><dd>'+money(t.amount)+'</dd></div>';
  }).join('')+'</dl>';
}
function showStatement(i) {
  const a=statementLines(articleScope().items)[i],t=a[0];
  const pdf=db.articles.pdfRows.filter(r=>r.doc===t.doc&&r.company===t.company);
  modal(t.kind+' № '+t.doc,'<p class="note">'+esc(t.company)+' · от '+date(t.issued)+'<br>Период: '+range(t.from,t.to)+'</p>'+
    '<strong class="big">'+money(total(a,'amount'))+'</strong><p class="note">К выплате за декабрь</p>'+
    '<button class="text-btn" data-related="'+esc(t.id)+'">Платёж № '+esc(t.order)+' от '+date(t.date)+'</button>'+
    (!dated2025(t)?'<p class="note">Декабрьская часть в январском счёте. Расчёт по группе, без разбивки между счетами от 05.01.</p>':'')+
    costLink(t.id,t.doc)+'<section class="receipt-lines math">'+postingList(a)+'</section>'+
    (pdf.length?'<details class="receipt-lines math"><summary>Все пункты PDF, включая прочерки</summary><dl>'+
      details(pdf.map(r=>[r.code+' '+r.caption,r.blank?'—':money(r.printed)]))+'</dl></details>':''));
  $('#dialog').scrollTop=0;
}

function receiptMatrix(report) {
  const cells=ps=>{
    const [base,extra,jan,bank]=['base','extra','jan','bank'].map(k=>total(ps,k));
    return amtCell(base,'prior')+amtCell(extra)+amtCell(jan)+amtCell(bank)+amtCell(bank-base-extra-jan);
  };
  const body='<tr class="article-sum"><th scope="row">Итого</th><td></td>'+cells(report)+'</tr>'+
    report.map(p=>'<tr><th scope="row"><button class="article-link" data-row="'+esc(p.id)+'">'+date(p.date)+' · № '+esc(p.order)+icon('next')+'</button><small>'+esc(p.company)+' · '+esc(p.market)+'</small></th>'+
      '<td class="payment-ref">'+esc(p.market==='WB'?p.docs:p.references)+'</td>'+cells([p])+'</tr>').join('');
  return articleTable('Сверка с банковской выпиской',['Платёж','Отчёты и счета','Документы 2025','Декабрь в счетах 2026','Январь 2026','В банке','Разница'],body);
}
function wbMatrix({financial,orgs}) {
  if(!financial.length)return '';
  const row=(label,value,cls='')=>'<tr class="'+cls+'"><th scope="row">'+label+'</th>'+
    [financial,...(orgs.length>1?orgs.map(c=>financial.filter(t=>t.company===c)):[])].map((lines,i)=>
      amtCell(lines.reduce((s,t)=>s+value(t),0),i?'':'prior')).join('')+'</tr>';
  const body=row('Итого WB',t=>t.net,'article-group')+db.articles.labels.map((label,j)=>
    row('<button class="article-link" data-fee="'+j+'">'+esc(label)+icon('next')+'</button>',t=>t.parts[j])).join('');
  return '<details class="article-alt"><summary>Финансовые отчёты WB: логистика, хранение и другие статьи</summary>'+
    '<p class="note">Здесь WB показывает ту же выплату иначе. Расходы уже учтены в основной таблице. Повторно вычитать их не нужно.</p>'+
    articleTable('Финансовые отчёты WB',['Статья WB','Итого',...(orgs.length>1?orgs:[])],body)+'</details>';
}
const taxGroups=[
  ['income','Доходы','Продажи и компенсации за вычетом возвратов'],
  ['expense','Расходы','Услуги, входной НДС и договорные штрафы. Товары — отдельно ниже'],
  ['neither','Ни доход, ни расход','Без отдельной записи в доходы или расходы'],
  ['review','Проверить','Для корректировок нужны исходные услуги и УКД']
];
function taxBadge(tax) {
  if(!tax)return '';
  const label=tax.label==='Входной НДС'?'Расход с услугой':tax.label;
  return '<span class="tax-tag tax-'+esc(tax.bucket)+'">'+esc(label)+'</span>';
}
function taxRows(items) {
  const sources=group(items,t=>t.market+'/'+t.article);
  return db.articles.categories.flatMap((c,index)=>{
    const lines=sources.get(c.market+'/'+c.name);
    return lines?[{...c,index,lines,amount:total(lines,'amount')}]:[];
  });
}
function taxSummary(rows,orgs) {
  const split=state.usnSplit;
  const vatNote=db.articles.usn.vat2026?.[orgs.length===1?orgs[0]:'all'];
  const keys=split==='company'?orgs:['WB','Ozon'].filter(m=>rows.some(r=>r.market===m));
  const cols=keys.length>1?keys:[];
  // Only reconcile the signed settlement. These amounts are not tax-register entries.
  const cells=selected=>{
    const lines=selected.flatMap(r=>r.lines);
    const values=cols.map(key=>{
      const part=lines.filter(t=>t[split]===key);
      return '<td class="tax-part" data-label="'+esc(key)+'">'+(part.length?money(total(part,'amount')):'—')+'</td>';
    }).join('');
    return values+'<td class="tax-net">'+money(total(selected,'amount'))+'</td>';
  };
  const body=taxGroups.map(([key,label,description])=>{
    const selected=rows.filter(r=>r.tax.bucket===key);
    return '<tr class="tax-'+key+'"><th scope="row"><button data-usn-group="'+key+'" aria-controls="tax-breakdown" aria-pressed="'+(state.usnGroup===key)+'" '+(selected.length?'':'disabled')+'>'+
      '<span class="tax-marker"></span><span class="tax-heading">'+label+' <span class="tax-count">'+selected.length+'</span></span>'+icon('next')+'</button>'+
      '<small>'+description+'</small></th>'+cells(selected)+'</tr>';
  }).join('');
  return '<section class="card tax-card" id="tax-totals" tabindex="-1"><div class="section-head tax-top"><div><h2>Состав выплаты</h2>'+
    '<p class="note">Нажмите на группу для расшифровки. Суммы показаны до налоговых корректировок.</p></div>'+
    tabs([['market','По площадкам'],['company','По компаниям']],split,'usn-split')+'</div>'+
    '<table class="tax-summary" aria-label="Группы статей УСН">'+articleHeader(['Группа статей',...cols,'Сумма в расчёте'])+
    '<tbody>'+body+'</tbody><tfoot><tr><th scope="row">Итого по выборке</th>'+cells(rows)+'</tr></tfoot></table>'+
    '<div class="tax-warning">'+icon('info')+'<div>'+
    (vatNote?'<b>НДС продавца в 2026 году:</b> '+esc(vatNote)+'<br>':'')+
    'Ставка зависит от даты операции, а не от зачисления выплаты. При 5% входной НДС учитывается в стоимости услуги без вычета. '+
    (rows.some(r=>r.market==='Ozon')?'По Ozon здесь стандартная комиссия. Для расходов возьмите стоимость услуг по актам после скидок. ':'')+
    'Это сверка выплаты, а не налоговая база.</div></div></section>';
}
function taxDetail(rows) {
  const options=taxGroups.filter(([key])=>rows.some(r=>r.tax.bucket===key));
  const visible=rows.filter(r=>state.usnGroup==='all'||r.tax.bucket===state.usnGroup);
  const body=visible.map(r=>'<tr><th scope="row"><button class="article-link" data-article="'+r.index+'">'+esc(r.name)+icon('next')+'</button>'+
      '<small>'+esc(r.market)+'</small></th><td>'+taxBadge(r.tax)+'</td>'+amtCell(r.amount)+
      '<td>'+esc(r.tax.note)+'</td></tr>').join('');
  return '<section class="card tax-card" id="tax-breakdown" tabindex="-1"><div class="section-head tax-top">'+
    '<div><h2>Расшифровка статей · '+visible.length+'</h2>'+
    (state.usnGroup==='all'?'<p class="note">Нажмите на статью, чтобы открыть документы и платежи.</p>':
      '<button class="text-btn" data-do="usn-back">'+icon('down')+'К сводной</button>')+'</div>'+
    select('usn-group','Группа учёта',[['all','Все группы'],...options],state.usnGroup)+'</div>'+
    '<table class="tax-detail" aria-label="Учёт каждой статьи">'+articleHeader(['Статья','Учёт по УСН','Сумма в расчёте','Как учитывать'])+
    '<tbody>'+body+'</tbody></table></section>';
}
// Cost of goods is an additional expense estimate, not a marketplace deduction.
function costTotals(lines) {
  const sold=total(lines,'sold'),returned=total(lines,'returned');
  const priced=lines.filter(t=>t.cost!==null);
  const known=total(priced,'sold')-total(priced,'returned');
  const listed=total(priced,'cost'),estimate=total(lines,'estimate');
  return {sold,returned,net:sold-returned,missing:sold-returned-known,estimate,cost:money(estimate),listed:money(listed),proxy:money(estimate-listed)};
}
const goodsButton=(docs,text,missing=false)=>'<button class="text-btn" data-goods="'+docs.map(t=>t.n).join(',')+'" data-missing="'+(+missing)+'">'+text+icon('next')+'</button>';
function costLink(id,doc) {
  const data=db.articles?.costs;
  if(!data)return '';
  const docs=data.docs.filter(t=>t.id===id&&(!doc||t.doc===doc));
  if(!docs.length)return '';
  const t=costTotals(data.goods.filter(g=>docs.some(d=>d.n===g.n)));
  return '<div class="cost-link">'+goodsButton(docs,'Себестоимость · оценка '+t.cost)+
    '<small>Декабрь: '+num(t.net)+' шт.'+(t.missing?' · из них вне прайса '+num(t.missing)+' шт.':'')+' · вне выплаты</small></div>';
}
function costPanel(scope) {
  const data=db.articles.costs;
  if(!data)return '';
  const ids=new Set(scope.items.map(t=>t.id+':'+t.doc));
  const docs=data.docs.filter(d=>ids.has(d.id+':'+d.doc));
  if(!docs.length)return '';
  const byDoc=group(data.goods,t=>t.n);
  const rows=list=>list.flatMap(d=>byDoc.get(d.n));
  const all=costTotals(rows(docs));
  const payout=total(scope.items,'amount'),balance=payout-all.estimate;
  const {tariff}=data;
  const companyRows=[...group(docs,d=>d.company+' · '+d.market)].map(([name,list])=>{
    const t=costTotals(rows(list));
    return '<details class="cost-company"><summary><b>'+esc(name)+'</b><span>'+num(t.net)+' шт.'+(t.missing?' · вне прайса '+num(t.missing):'')+'</span><strong>'+t.cost+'</strong></summary>'+
      list.map(d=>{
        const v=costTotals(byDoc.get(d.n));
        return '<div class="cost-doc"><div>'+goodsButton([d],esc(d.kind)+' № '+esc(d.doc))+
          '<small>'+range(d.from,d.to)+' · платёж № '+esc(d.order)+(d.sales?' · реализация № '+esc(d.sales):'')+'</small></div><span>'+
          num(v.sold)+' − '+num(v.returned)+' шт.'+(v.missing?'<small>Вне прайса: '+num(v.missing)+' шт.</small>':'')+'</span><b>'+v.cost+'</b></div>';
      }).join('')+'</details>';
  }).join('');
  return '<section class="card goods-card"><div class="cost-head"><div><h2>Себестоимость товаров · оценка</h2><p class="note">Продано '+num(all.sold)+' − возвраты '+num(all.returned)+' = '+num(all.net)+' шт.</p></div>'+
    '<strong id="cost-total">'+all.cost+'</strong></div>'+
    '<div class="cost-meta"><span>Прайс от '+date(tariff.date)+' · '+num(all.net-all.missing)+' шт. <b>'+all.listed+'</b></span>'+
    (all.missing?goodsButton(docs,'Вне прайса · '+num(all.missing)+' шт. · '+all.proxy,true):'')+'</div>'+
    '<p class="cost-caveat">Отпускная цена с НДС (столбец G) минус '+tariff.discount+'%. Для наборов складываем цены компонентов.'+
    (all.missing?' Вне прайса — накладные 2026 года или справочник ERP без дополнительной скидки.':'')+' Прайс не подтверждает оплату поставщику.</p>'+
    '<div class="cost-result"><div><b>Остаток до налогов и собственных расходов</b><small>Декабрь в выплатах '+money(payout)+' − товары '+all.cost+'</small></div>'+
    '<strong id="cost-balance" class="'+(balance<0?'negative':'positive')+'">'+money(balance)+'</strong></div>'+
    '<div class="cost-search">'+goodsButton(docs,'Найти товар и проверить цену')+'</div>'+
    '<details class="goods-expand"><summary>По компаниям, отчётам и артикулам</summary>'+companyRows+'</details></section>';
}
function costSource(b,discount) {
  if(b.row)return 'Арт. производителя '+esc(b.vendor)+' · G'+b.row+': '+money(b.list)+' − '+discount+'% = '+money(b.price);
  const source=b.docs?'накладная № '+esc(b.docs.join(', '))+' от '+date(b.date):'справочник ERP';
  return esc(b.key)+(b.vendor?' · арт. '+esc(b.vendor):'')+' · вне прайса · '+source+' · '+money(b.price??b.estimate);
}
function showGoods(indices,onlyMissing) {
  const {docs,prices,goods,tariff}=db.articles.costs;
  const list=goods.filter(t=>indices.includes(t.n)&&(!onlyMissing||t.cost===null))
    .sort((a,b)=>b.estimate-a.estimate);
  const d=docs[indices[0]],v=costTotals(list);
  modal(onlyMissing?'Товары вне прайса':'Себестоимость · оценка',
    (indices.length===1?'<p class="note">'+esc(d.company)+' · '+esc(d.kind)+' № '+esc(d.doc)+'<br>'+range(d.from,d.to)+
      ' · платёж № '+esc(d.order)+(d.sales?'<br>Отчёт о реализации Ozon № '+esc(d.sales):'')+'</p>':'')+
    '<div class="tax-explainer"><b>'+num(v.net)+' шт. · '+v.cost+'</b><p>'+
    (onlyMissing?'В прайсе от '+date(tariff.date)+' нет этих позиций. Использованы цены из накладных 2026 года или справочника ERP без дополнительной скидки.':
     'Прайс '+date(tariff.date)+', отпускная с НДС минус '+tariff.discount+'%: '+v.listed+'. Вне прайса: '+v.proxy+'. Адрес G указывает ячейку прайса. Наборы разобраны по компонентам.')+'</p></div>'+
    '<label class="goods-find">Поиск по товару, артикулу продавца или производителя, SKU<input type="search" id="goods-search" placeholder="Введите артикул или название" autocomplete="off"></label>'+
    '<section class="reconciliation" id="goods-list"></section>');
  const renderList=(limit=100)=>{
    const query=$('#goods-search').value.toLowerCase().trim();
    const matches=list.filter(g=>{
      const p=prices[g.ref];
      return !query||[p.article,g.title,g.sku,p.company,docs[g.n].doc,...p.breakdown.flatMap(b=>[b.key,b.vendor,b.row?'G'+b.row:''])].join(' ').toLowerCase().includes(query);
    });
    const m=costTotals(matches);
    $('#goods-list').innerHTML=matches.length?'<b>Найдено: '+num(m.net)+' шт. · '+m.cost+'</b>'+
      matches.slice(0,limit).map(g=>{
        const p=prices[g.ref],doc=docs[g.n];
        return '<article class="evidence"><div><b>'+esc(p.article)+'</b><strong>'+money(g.estimate)+'</strong></div>'+
          (indices.length>1?'<small>'+esc(doc.company)+' · '+esc(doc.kind)+' № '+esc(doc.doc)+' · платёж № '+esc(doc.order)+'</small>':'')+
          '<small>'+esc(g.title)+' · '+(doc.market==='WB'?'Код WB':'SKU Ozon')+' '+esc(g.sku)+'</small>'+
          '<small>Продано: '+num(g.sold)+' · Возвраты: '+num(g.returned)+' · Цена за шт.: '+money(p.estimate)+'</small>'+
          p.breakdown.map(b=>'<small>'+costSource(b,tariff.discount)+'</small>').join('')+'</article>';
      }).join('')+(matches.length>limit?'<button type="button" class="text-btn" id="more-goods">Показать ещё · '+num(limit)+' из '+num(matches.length)+' строк</button>':''):'По запросу ничего не найдено.';
    $('#more-goods')?.addEventListener('click',()=>renderList(limit+100));
  };
  $('#goods-search').addEventListener('input',()=>renderList());
  renderList();
  $('#dialog').scrollTop=0;
}
const fileButton=i=>'<button class="text-btn source-dl" data-source="'+i+'">'+icon('download')+esc(db.articles.sources[i].label)+'</button>';
function proofEntry(t) {
  const p=t.proof;
  if(!p)return '';
  return '<div class="api-proof"><small>'+esc(p.text)+'</small>'+
    (p.entries?'<details class="math"><summary>Начисления Ozon · '+p.entries.length+'</summary>'+
    p.entries.map(e=>'<small>'+date(e.day)+' · № '+esc(e.id)+(e.sku?' · SKU '+esc(e.sku):'')+
      (e.reason?' · '+esc(e.schema)+' · '+esc(e.reason):'')+' · '+money(e.amount)+'</small>').join('')+'</details>':'')+
    p.files.map(fileButton).join('')+'</div>';
}
function ozonProof(scope) {
  const active=new Set(scope.items.filter(t=>t.market==='Ozon').map(t=>t.company));
  const rows=db.articles.controls?.filter(t=>active.has(t.company));
  if(!rows?.length)return '';
  return '<details class="card tax-help oz-proof"><summary>Акты и корректировки Ozon за декабрь</summary>'+
    '<p>Здесь весь месяц, включая 1–7 декабря, независимо от даты счёта. Номера и итоги взяты из отчётов о взаиморасчётах. Отдельные УПД и УКД API не вернул. Не прибавляйте эти суммы к выплате.</p>'+
    rows.map(t=>'<article class="evidence"><div><b>'+esc(t.company)+' · акт № '+esc(t.act)+'</b><strong>'+money(t.net)+'</strong></div>'+
      '<small>Услуги по начислениям '+money(t.gross)+' − расчётная скидка '+money(t.discount)+' = итог акта, строка '+t.line+'.</small>'+
      '<small>Отдельно: услуги партнёров № '+esc(t.agent)+' · '+money(t.other)+'; корректировки ('+t.changes+') · '+money(t.amount)+'.</small>'+
      fileButton(t.file)+'</article>').join('')+'</details>';
}
function taxPage(scope,channels) {
  const rows=taxRows(scope.items);
  if(state.usnGroup!=='all'&&!rows.some(r=>r.tax.bucket===state.usnGroup))state.usnGroup='all';
  const dateFilter=select('usn-dates','Период документов',[['all','Весь декабрь'],['prior','Документы 2025'],['late','Декабрь в счетах 2026']],state.usnDates,'calendar');
  const controls='<div class="section-head tools tax-filters">'+channels+'<span class="note">Декабрь 2025 в выплатах января 2026</span>'+dateFilter+'</div>';
  if(!rows.length)return '<div class="article-page">'+controls+
    '<div class="card empty">В январских счетах есть только начисления Ozon. У WB все декабрьские документы датированы 2025 годом.'+
    '<button class="outline" data-do="usn-all">Показать весь декабрь</button></div></div>';
  return '<div class="article-page tax-page">'+controls+taxSummary(rows,scope.orgs)+costPanel(scope)+ozonProof(scope)+taxDetail(rows)+
    '<details class="tax-help card"><summary>Как читать сводную и проверить правила УСН</summary>'+
    '<p>Знак показывает, как статья повлияла на выплату. Возврат покупателю уменьшает доход, возврат комиссии уменьшает расход. Группа «Проверить» не входит в остальные три группы.</p>'+
    '<p>Фильтр дат делит начисления по дате отчёта, выкупа или счёта. Это не год признания по УСН. Проверьте дату оплаты покупателем площадке и право распоряжаться деньгами. По прямому выкупу важна оплата или зачёт.</p>'+
    '<p>Расходы подтверждают первичными документами и оплатой или зачётом. Налог рассчитывают отдельно по каждой компании. В Excel УСН собраны все компании, источники и сверка Ozon за полный месяц.</p>'+
    '<p>Разъяснения ФНС: '+[
      ['Учёт комиссии','rn77/news/activities_fts/14927948/'],['Оплата и возвраты','rn03/news/activities_fts/16317578/'],
      ['НДС с продаж','rn28/news/activities_fts/16608972/'],
      ['Баллы и скидки','rn77/about_fts/about_nalog/16680502/'],['Входной НДС','rn64/news/activities_fts/16583331/'],
      ['Расходы с 2026 года','rn55/ifns/imns55_42/events/16629849/'],['Стоимость товаров','rn77/news/archive/3776742/']
    ].map(([label,path])=>'<a href="https://www.nalog.gov.ru/'+path+'" target="_blank" rel="noopener noreferrer">'+label+'</a>').join(' · ')+'</p></details></div>';
}
function selectTaxGroup(key,jump) {
  state.usnGroup=key;
  const panel=$('#tax-breakdown');
  panel.outerHTML=taxDetail(taxRows(articleScope().items));
  $$('[data-usn-group]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.usnGroup===key)));
  const target=$(jump?'#tax-breakdown':'#usn-group');
  target.focus({preventScroll:true});
  if(jump)target.scrollIntoView({block:'start'});
}

function renderArticles() {
  $('#coverage').innerHTML='';
  $('#filters').innerHTML='';
  const usn=state.tab==='usn';
  if(!db.articles||(usn&&!db.articles.usn)){
    $('#content').innerHTML='<div class="empty card">Обновите страницу для загрузки сводной.</div>';
    return;
  }
  $('#filters').innerHTML=select('account','Компания',[['all','Все компании'],...db.accounts.map(a=>[a.id,a.name])],state.account,'bank')+
    '<button class="outline" data-do="article-xlsx" title="Все компании и обе площадки">'+icon('download')+(usn?'Скачать Excel УСН':'Скачать Excel')+'</button>';
  const scope=articleScope(),{report,orgs}=scope;
  const channelTabs=tabs([['all','Все площадки'],['wb','WB'],['ozon','Ozon']],state.channel,'channel');
  if(usn) {
    $('#content').innerHTML=taxPage(scope,channelTabs);
    return;
  }
  const [base,extra,jan,bank]=['base','extra','jan','bank'].map(k=>total(report,k));
  const diff=bank-base-extra-jan, byArticle=state.articleMode==='lines', byDoc=state.articleMode==='docs';
  $('#content').innerHTML='<div class="article-page">'+
    '<div class="section-head tools">'+channelTabs+
    '<span class="note">Начисления за декабрь 2025 · зачисления в январе 2026</span></div>'+
    '<div class="metrics article-metrics">'+
    kpi('Документы 2025','check',money(base),'Отчёты, выкупы и счета до 31.12.2025','balance')+
    kpi('Декабрь в счетах 2026','calendar',money(extra),'Начисления Ozon за 29–31 декабря','')+
    kpi('Декабрь в выплатах 2026','net',money(base+extra),'Без январских начислений','')+'</div>'+
    costPanel(scope)+'<section class="card article-panel"><div class="section-head article-top">'+
    tabs([['lines','По статьям'],['docs','По документам'],['payments','По платежам']],state.articleMode,'article-mode')+
    '<span class="note">'+(byArticle?'Нажмите на статью, чтобы увидеть документы и платежи.':byDoc?'Нажмите на документ для разбивки по статьям.':'Нажмите на платёж, чтобы проверить расчёт и первичные документы.')+'</span></div>'+
    (byArticle?'<div class="article-tax-link"><span class="note">'+(orgs.length>1?'В колонках компаний — только документы 2025 года. ':'')+'Метки под статьями показывают учёт по УСН.</span><button class="text-btn" data-tab="usn">Сводная УСН 15% '+icon('next')+'</button></div>':'')+
    (byDoc?'<p class="note">УПД подтверждают расходы в отчётах WB и не вычитаются повторно. Два счёта Ozon от 05.01 в одном платеже показаны вместе.</p>':'')+
    (byArticle?articleMatrix(scope):byDoc?documentMatrix(scope):receiptMatrix(report))+'</section>'+
    '<div class="article-check card"><div><h2>Сверка с банком</h2><p class="note">Платежей: '+report.length+' · с документами 2025 года: '+report.filter(p=>p.base!==0).length+'</p></div>'+
    '<dl class="compare">'+details([['Весь декабрь',money(base+extra)],['Январская часть переводов',money(jan)],['Зачислено в банк',money(bank)],['Расхождение',money(diff)]])+'</dl></div>'+
    (state.channel!=='wb'?'<p class="note">Счета Ozon от 05.01 содержат начисления за два года. Для платежей 12 и 28 января использованы суммы по группе счетов, дневные начисления и документы о компенсации. Распределение между двумя счетами от 05.01 не подтверждено.</p>':'')+
    wbMatrix(scope)+'</div>';
}
function postingNote(t) {
  const docs=[t.code,t.upd?'УПД № '+t.upd+' от '+date(t.updDate)+', стр. '+t.updLine:'',
    t.proof?.short||t.linkedTitle||'',t.sales?'Реализация № '+t.sales:''];
  return esc(docs.filter(Boolean).join(' · '));
}
function showArticle(i,fee=false) {
  const scope=articleScope();
  const c=fee?{name:db.articles.labels[i],market:'WB'}:db.articles.categories[i];
  const lines=fee?scope.financial.map(t=>({...t,amount:t.parts[i]})):
    scope.items.filter(t=>t.market===c.market&&t.article===c.name);
  const blocks=[['Документы 2025',lines.filter(dated2025)],['Декабрь в счетах 2026',lines.filter(t=>!dated2025(t))]];
  const html=blocks.filter(([,a])=>a.length).map(([label,a])=>'<section class="reconciliation"><div class="section-head"><h3>'+label+'</h3><b>'+money(total(a,'amount'))+'</b></div>'+
    a.sort((x,y)=>x.date.localeCompare(y.date)||x.company.localeCompare(y.company,'ru')).map(t=>
      '<article class="evidence"><div><b>'+esc(t.company)+' · '+esc(t.kind)+' № '+esc(t.doc)+'</b><strong>'+money(t.amount)+'</strong></div>'+
      '<small>от '+date(t.issued)+' · период '+range(t.from,t.to)+'</small>'+
      (fee?'':'<small>'+postingNote(t)+'</small>'+proofEntry(t))+
      '<button class="text-btn" data-related="'+esc(t.id)+'">Платёж № '+esc(t.order)+' от '+date(t.date)+'</button></article>').join('')+'</section>').join('');
  const taxNote=c.tax?'<div class="tax-explainer"><b>УСН 15%</b>'+taxBadge(c.tax)+'<p>'+esc(c.tax.note)+'</p></div>':'';
  modal(c.market+' · '+c.name,(fee?'<p class="note">Расчёт финансового отчёта WB. Не прибавляется к основной сводной.</p>':taxNote)+html);
  $('#dialog').scrollTop=0;
}
function paymentBreakdown(id) {
  const p=db.articles?.report.find(t=>t.id===id);
  if(!p)return '';
  const lines=db.articles.items.filter(t=>t.id===id);
  return '<section class="receipt-lines"><h3>Состав платежа по статьям</h3>'+
    '<dl class="receipt-sums">'+details([['Документы 2025',money(p.base)],['Декабрь в счетах 2026',money(p.extra)],['Январь 2026',money(p.jan)],['Всего в банке',money(p.bank)]])+'</dl>'+
    '<p class="note">'+esc(p.notes)+(p.extra?' · Расчёт по группе счетов Ozon.':'')+'</p>'+costLink(id)+
    [...group(lines,t=>t.kind+' № '+t.doc+' от '+date(t.issued))].map(([label,a])=>
      '<details class="math"><summary>'+esc(label)+' · '+money(total(a,'amount'))+'</summary>'+postingList(a)+'</details>').join('')+'</section>';
}
function downloadBook(book=state.tab==='usn'?db.articles.usn:db.articles) {
  const bytes=Uint8Array.from(atob(book.workbook),c=>c.charCodeAt(0));
  const link=document.createElement('a');
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  link.href=url;
  link.download=book.name||'Сводная по статьям — документы 2025 и выплаты 2026.xlsx';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}

function showRow(id) {
  const r = db.rows.find(x=>x.id===id);
  const d = r.doc;
  const side = s=>'<h3>'+s+'</h3><dl>'+details([['Название',d[s]],['ИНН',d[s+'ИНН']],['КПП',d[s+'КПП']],['Счёт',d[s+'Счет']],['Банк',d[s+'Банк1']],['БИК',d[s+'БИК']],['Корр. счёт',d[s+'Корсчет']]])+'</dl>';
  modal((r.incoming?'Поступление':'Списание')+' · '+date(r.date),
    '<strong class="big '+(r.incoming?'green':'')+'">'+signed(r.amount*(r.incoming?1:-1))+'</strong>'+
    '<p>'+esc(d.СекцияДокумент)+' № '+esc(d.Номер)+' от '+esc(d.Дата)+'</p><span class="tag">'+esc(r.category)+'</span>'+(r.paired?' <span class="tag">Между счетами</span>':'')+
    paymentBreakdown(id)+reconciliation(r)+'<h3>Назначение платежа</h3><div class="reason">'+esc(r.purpose)+'</div>'+side('Плательщик')+side('Получатель')+
    '<small>Источник: '+esc(db.accounts[r.account].file)+'</small><button class="primary" data-party="'+esc(r.party)+'">Все операции с контрагентом за период</button>');
}

function showDates() {
  const presets=[['all','Весь период']];
  for (let year=+maxDate.slice(0,4);year>=+minDate.slice(0,4);year--) presets.push([year,year+' год']);
  const field = (k,l,d)=>'<label>'+l+'<input type="date" id="'+k+'" value="'+d+'" min="'+minDate+'" max="'+maxDate+'" required></label>';
  modal('Период отчёта','<div class="presets">'+presets.map(([n,s])=>'<button class="outline" data-period="'+n+'">'+s+'</button>').join('')+'</div><form id="dates"><div class="date-fields">'+field('from','С',state.from)+field('to','По',state.to)+'</div><p class="note">Доступные даты: '+range(minDate,maxDate)+'</p><div id="date-error" role="alert" class="error"></div><button type="submit" class="primary">Применить</button></form>');
  $('#dates').onsubmit = e => {
    e.preventDefault();
    const a=$('#from').value,b=$('#to').value;
    if (a>b) {$('#date-error').textContent='Начало периода не может быть позже конца.';return;}
    setRange(a,b);
  };
}
function setRange(a,b) {
  Object.assign(state,{from:a,to:b,page:0,pairsOnly:false});
  if (!scope().rows.some(r=>r.category===state.category)) state.category='';
  render();
}
function categories() {
  const rows=scope().rows.filter(r=>r.incoming===(state.breakdown==='in'));
  const sum=total(rows,'amount');
  const buckets=[...group(rows,r=>r.category)].map(([key,v])=>({key,amount:total(v,'amount')})).sort((a,b)=>b.amount-a.amount);
  modal(state.breakdown==='in'?'Поступления по категориям':'Списания по категориям',
   '<p>Категории определены автоматически по назначению платежа и контрагенту. Выберите строку, чтобы проверить операции.</p>'+
    buckets.map(b=>'<button class="party-row" data-cat="'+esc(b.key)+'"><span>'+esc(b.key)+'</span><b>'+money(b.amount)+'</b><small>'+percent(b.amount,sum)+'</small></button>').join(''));
}
function help() {
  modal('Как читать отчёт',
    '<h3>Статьи и УСН 15%</h3><p>Метки под статьями относятся к декабрьским начислениям в выплатах января 2026 года. В «УСН 15%» нажмите на группу, затем на статью, чтобы перейти к документам. Суммы сверяют выплату, они не заменяют расчёт налоговой базы.</p>'+
    '<h3>Обороты — не прибыль</h3><p>Поступления и списания включают все движения по расчётным счетам: в том числе займы, переводы на депозит и обратно. Разница показывает, на сколько изменился остаток денег, а не сколько заработала компания.</p>'+
    '<h3>Период и остатки</h3><p>Учитывается дата зачисления или списания банком, а не дата поручения. Суммы сверены по дням с выписками до копейки. Если даты начала различаются, начальный остаток — сумма первых доступных остатков каждой компании. Дни без выписки не считаются нулевыми.</p>'+
    '<h3>Переводы между счетами</h3><p>По умолчанию показаны банковские обороты. В сводке можно убрать обе стороны совпадающих переводов между загруженными счетами. Сверяем дату, номер, сумму и оба счёта. Если есть только одна сторона, она остаётся. Фильтр не меняет остатки.</p>'+
    '<h3>Расшифровка</h3><p>Нажмите на столбец графика, категорию или контрагента, чтобы увидеть платежи. Нажмите на платёж для просмотра реквизитов и полного назначения. Контрагенты сгруппированы по ИНН, а при его отсутствии — по названию. Категории определены автоматически, возможны ошибки.</p>'+
    '<h3>Документы WB</h3><p>Сумма к перечислению из финансового отчёта сверяется с банком. PDF еженедельного отчёта и уведомление о выкупе проверяются отдельно. Связь между актом зачёта и УПД подтверждает сам акт. Связь УПД с отчётом устанавливается по его номеру в тексте. Совпадение выплаты по сумме не означает, что WB указал номер отчёта в платеже.</p>'+
    '<h3>Документы Ozon</h3><p>Ищем поручение из банка в месячном отчёте о взаиморасчётах. Для оплат по реестру сверяем договор, сумму и дату зачисления. Документы месяца и суммы начислений не нужно прибавлять к платежу. Это разные способы проверить расчёт.</p>'+
    '<h3>Доступ</h3><p>При входе через личный ярлык или с галочкой «Запомнить вход» этот браузер открывает выписки автоматически. Ключ остаётся в браузере на этом устройстве. Чтобы забыть вход, нажмите «Выйти». Личный ярлык по-прежнему откроет отчёт.</p>');
}
function showTip(el) {
  const point=chartPoints[+el.dataset.point];
  if (!point) return;
  const tip=$('#tip');
  tip.innerHTML='<b>'+(point.key.length===7?fullMonth(point.key):date(point.key))+'</b>'+
    '<div>Поступления <b>'+money(point.plus)+'</b></div><div>Списания <b>'+money(point.minus)+'</b></div><div>Разница <b>'+signed(point.plus-point.minus)+'</b></div>';
  tip.hidden=false;
  const rect=el.getBoundingClientRect();
  tip.style.left=Math.max(8,Math.min(innerWidth-tip.offsetWidth-8,rect.left+(rect.width-tip.offsetWidth)/2))+'px';
  tip.style.top=Math.max(8,rect.top-tip.offsetHeight+32)+'px';
}
function hideTip() { $('#tip').hidden=true; }
document.addEventListener('focusin',e=>{ if(e.target.matches('[data-point]')) showTip(e.target); });
document.addEventListener('focusout',hideTip);
document.addEventListener('pointerover',e=>{ const el=e.target.closest('[data-point]'); if(el) showTip(el); else hideTip(); });
document.addEventListener('scroll',hideTip,true);
window.addEventListener('resize',hideTip);
document.addEventListener('input',e=>{
  if(e.target.id==='search') {state.search=e.target.value;state.page=0;listResults();}
});
document.addEventListener('change',e=>{
  const el=e.target;
  if (el.id==='account') {
    state.account=el.value;
    state.external=false;
    state.pairsOnly=false;
    state.page=0;
    if(!scope().rows.some(r=>r.category===state.category)) state.category='';
    render();
  } else if (el.id==='usn-dates') {
    state.usnDates=el.value;render();
  } else if (el.id==='usn-group') {
    selectTaxGroup(el.value,false);
  } else if (el.id==='matchStatus') {
    state.matchStatus=el.value;state.page=0;listResults();
  } else if (el.id==='category') {
    state.category=el.value;state.page=0;listResults();
  } else if (el.id==='external') {
    state.external=el.checked;state.page=0;state.pairsOnly=false;
    if(!scope().rows.some(r=>r.category===state.category)) state.category='';
    render();
  }
});
document.addEventListener('click',e=>{
  const el=e.target.closest('button,tr[data-row],tr[data-company],tr[data-party]');
  if (!el || !db) return;
  const d=el.dataset;
  if(d.tab) return go(d.tab);
  if(d.source!==undefined) return downloadBook(db.articles.sources[+d.source]);
  if(d.goods!==undefined) return showGoods(d.goods.split(',').map(Number),d.missing==='1');
  if(d.usnGroup) return selectTaxGroup(d.usnGroup,true);
  if(d.do==='usn-back') {
    $('#tax-totals').focus({preventScroll:true});
    return $('#tax-totals').scrollIntoView({block:'start'});
  }
  if(d.usnSplit) {state.usnSplit=d.usnSplit;return render();}
  if(d.do==='usn-all') {state.usnDates='all';return render();}
  if(d.articleMode) {state.articleMode=d.articleMode;return render();}
  if(d.statement!==undefined) return showStatement(+d.statement);
  if(d.article!==undefined) return showArticle(+d.article);
  if(d.fee!==undefined) return showArticle(+d.fee,true);
  if(d.do==='article-xlsx') return downloadBook();
  if(d.channel) {state.channel=d.channel;state.page=0;return render();}
  if(d.related) {$('#dialog').close();showRow(d.related);$('#dialog').scrollTop=0;return;}
  if(d.dir) return go('operations',{direction:d.dir});
  if(d.cat) return go('operations',{category:d.cat,direction:state.breakdown});
  if(d.party) return go('operations',{party:d.party,direction:d.side||'all',category:state.tab==='parties'?state.category:''});
  if(d.rank) return go('parties',{sort:d.rank==='in'?'plus':'minus'});
  if(d.company) return go('operations',{account:d.company,external:false});
  if(d.break) {state.breakdown=d.break;return render();}
  if(d.point) {
    const point=chartPoints[+d.point];
    return go('operations',{from:point.a,to:point.b});
  }
  if(d.period) {
    const year=d.period;
    return year==='all'?setRange(minDate,maxDate):setRange(last([minDate,year+'-01-01']),first([maxDate,year+'-12-31']));
  }
  if(d.direction) {state.direction=d.direction;state.page=0;return render();}
  if(d.row) return showRow(d.row);
  if(d.sort) {
    state.desc=d.sort===state.sort?!state.desc:d.sort!=='label';
    state.sort=d.sort;state.page=0;
    return listResults();
  }
  if(d.page) {
    state.page+=Number(d.page);listResults();window.scrollTo(0,0);return;
  }
  if(d.file) {
    const a=db.accounts[+d.file];
    return go('operations',{account:d.file,from:a.start,to:a.end,external:false});
  }
  if(d.download) {
    const a=db.accounts[+d.download];
    const url=URL.createObjectURL(new Blob([a.bytes],{type:'application/octet-stream'}));
    const link=document.createElement('a');
    link.href=url;link.download=a.file;link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
    return;
  }
  switch(d.do) {
    case 'dates': return showDates();
    case 'alltime': return setRange(minDate,maxDate);
    case 'dismiss': return $('#dialog').close();
    case 'categories': return categories();
    case 'help': return help();
    case 'pairs': return go('operations',{external:false,pairsOnly:true});
    case 'unpin': state.party='';state.page=0;return render();
    case 'allpairs': state.pairsOnly=false;state.page=0;return render();
    case 'reset': {
      const current=state.tab;
      state=defaultState();
      return go(current,{from:minDate,to:maxDate});
    }
    case 'lock':
      globalThis.caches?.delete(archiveCache).catch(()=>{});
      return deviceKey('remove').then(lock, () => {
        lock();
        $('#error').textContent='Не удалось удалить сохранённый вход. Чтобы выйти, очистите данные этого сайта в браузере.';
      });
  }
});
