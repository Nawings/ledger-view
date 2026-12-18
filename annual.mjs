const total=(rows,f=t=>t.amount)=>rows.reduce((s,t)=>s+f(t),0);
const names={income:'Доход',expense:'Расход',neither:'Ни то ни другое',review:'Проверить'};
const paths={summary:'По месяцам',cost:'Себестоимость',items:'Статьи',docs:'Документы',bank:'Поступления',ozon:'Реестр Ozon',tariff:'Тарифы Ozon'};
const origins={WB:'WB · дата заказа',Ozon:'Ozon · дата создания',FBO:'FBO · дата создания',FBS:'FBS · принятие в обработку'};
const qty=(a,k)=>total(a,t=>t.cost?.[k]||0);
const clean=s=>String(s??'').toLowerCase().replace(/ё/g,'е').trim();
const unitFmt=new Intl.NumberFormat('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:5});
const unitPrice=v=>unitFmt.format(v/100)+' ₽';
const signedCell=v=>v<0?'−'+Math.abs(v):String(v);
const PAGE=30;
function saveRows(header,rows,fn){
 const enc=t=>{
  if(typeof t==='number')return String(t).replace('.',',');
  const v=String(t??'').replace(/"/g,'""');
  return '"'+(/^[=+@\-\t\r]/.test(v)?"'":'')+v+'"';
 };
 const line=arr=>arr.map(enc).join(';')+'\r\n';
 const parts=['\ufeff',line(header)];
 for(let i=0;i<rows.length;i+=1000)parts.push(rows.slice(i,i+1000).map(t=>line(fn(t))).join(''));
 const url=URL.createObjectURL(new Blob(parts,{type:'text/csv;charset=utf-8'})),a=document.createElement('a');
 a.href=url;a.download='Расшифровка себестоимости 2026.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),4000);
}
export function renderYear(data,state,ui){
 const {esc:e,money:m,num:n,date:dt,longMonths,select,icon,modal,downloadBook,showRow}=ui;
 const el=id=>document.getElementById(id);
 el('filters').innerHTML='';el('coverage').innerHTML='';
 if(!data){el('content').innerHTML='<div class="empty card">Обновите страницу для загрузки годовой сводной.</div>';return}
 const {orgs,blocks,bank,cost}=data;
 const {lots,offers,receipts,sales}=cost;
 const initialView=new URLSearchParams(location.search).get('section')==='cost'?'cost':'summary';
 const y=state.annual??={company:'1',mp:'all',ym:'all',view:initialView,filter:'all',q:'',page:0,group:'all'};
 const month=s=>longMonths[Number(s.slice(5,7))-1];
 const months=longMonths.map((t,i)=>['2026-'+String(i+1).padStart(2,'0'),t]);
 const company=e(orgs[1]),only=y.company==='1',incl=only||y.company==='all';
 const match=(i,mp,ym)=>(y.company==='all'||+y.company===i)&&(y.mp==='all'||mp===y.mp)&&(y.ym==='all'||ym===y.ym);
 const bs=blocks.filter(t=>match(t.i,t.mp,t.ym)),ps=bank.filter(t=>match(t.i,t.mp,t.ym));
 const pick=(key,label,options)=>select('annual-'+key,label,[['all',label],...options],y[key]);
 const button=(act,txt,v='',cl='text-btn')=>'<button type="button" class="'+cl+'" data-y="'+act+'" data-v="'+e(v)+'">'+txt+'</button>';
 const line=(a,b)=>'<div class="yr-line"><span>'+a+'</span><b>'+b+'</b></div>';
 const note=t=>'<p class="yr-note">'+t+'</p>';
 const minor=t=>'<small>'+t+'</small>';
 const table=(heads,rows,foot='',cls='')=>'<div class="yr-scroll" tabindex="0"><table class="yr-table '+cls+'"><thead><tr>'+heads.map(t=>'<th scope="col">'+t+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map((v,i)=>'<td data-label="'+e(heads[i])+'">'+v+'</td>').join('')+'</tr>').join('')+'</tbody>'+(foot?'<tfoot><tr>'+foot.map(v=>'<td>'+v+'</td>').join('')+'</tr></tfoot>':'')+'</table></div>';
 const kpi=(title,val,sub,style='')=>'<div class="card yr-kpi '+style+'"><span>'+title+'</span><strong>'+val+'</strong>'+minor(sub)+'</div>';
 const head=(title,text,controls='')=>'<div class="yr-head"><div><h2>'+title+'</h2>'+note(text)+'</div>'+controls+'</div>';
 const by=(a,g)=>total(a,t=>t[g]);
 const missing=qty(bs,'missing'),amt=qty(bs,'amount'),sold=qty(bs,'sold'),ret=qty(bs,'ret');
 const inc=by(bs,'income'),expense=by(bs,'expense'),remaining=inc-expense-amt;
 const detail=(label,content)=>'<details><summary>'+label+'</summary>'+content+'</details>';
 const chip=(label,bucket)=>'<span class="yr-badge yr-'+bucket+'">'+label+'</span>';
 const findPay=id=>bank.find(p=>p.id===id);
 const payButton=id=>button('payment','№ '+e(findPay(id)?.no),id);
 const blockButton=b=>button('block',e(b.doc),blocks.indexOf(b));
 const costButton=(label,mode='all')=>button('show-cost',label,mode);
 const balance=t=>t.movement==='payment'?(t.id?payButton(t.id):chip('Нет в выписках','review')):t.movement==='buy'?'Выкуп · проверить':t.movement==='transfer'?'Третьему лицу':'Учтено';
 const status=()=>y.ym==='all'?'Январь — декабрь · неполный год':month(y.ym)+' 2026';
 const vw=Object.keys(paths).filter(k=>(incl||k!=='cost')&&(y.mp!=='WB'||!['tariff','ozon'].includes(k)));
 if(!vw.includes(y.view))y.view='summary';
 const url=location.pathname+'?view=annual'+(y.view==='cost'?'&section=cost':'');
 if(location.pathname+location.search!==url)history.replaceState(null,'',url);
 const controls=document.createElement('div');controls.className='yr-filters';
 controls.innerHTML=pick('company','Все компании',orgs.map((o,i)=>[i,o]))+pick('mp','Обе площадки',[['WB','WB'],['Ozon','Ozon']])+pick('ym','Весь период',months)+button('book',icon('download')+'Excel','', 'outline');
 el('filters').append(controls);
 const root=document.createElement('section');root.className='annual';
 el('content').replaceChildren(root);
 const desc=y.mp==='WB'?'WB по 13 декабря':y.mp==='Ozon'?'Ozon по 17 декабря':'WB по 13 декабря · Ozon по 17 декабря';
 const pending=y.mp!=='WB'&&['all','2026-12'].includes(y.ym);
 const banner='<div class="yr-intro"><span>'+status()+' · '+desc+'</span><span>'+(pending?'Декабрь Ozon — без закрывающего отчёта':'По дате окончания отчёта')+'</span></div>';
 const cards='<div class="yr-grid">'+
 kpi('Доход без НДС¹',m(inc),'До удержаний площадок','yr-in')+
 kpi('Расходы площадок',m(expense),'После скидок, без вычета НДС')+
 (incl?kpi('Себестоимость · '+company,m(amt),costButton(n(missing)+' строк без цены','missing')+' · '+costButton('Заказы'),'yr-active'):kpi('Себестоимость','Не рассчитана','Цены другой компании не применяются'))+
 (only?kpi('Остаток до УСН²',m(remaining),'По найденным ценам, не чистая прибыль'):kpi('Поступило в банк',m(total(ps)),n(ps.length)+' платежей в выписках'))+'</div>';
 const caveat=note('¹ НДС по реализации расчётный. '+(only?'² Остаток не учитывает пропуски в ценах, статьи на проверке и другие расходы компании.':incl?'Закупочные цены есть только у компании «'+company+'».':'Себестоимость здесь не учтена.')+' Это не расчёт налога к уплате.');
 const tabs='<div class="yr-tabs" aria-label="Годовой отчёт">'+vw.map(k=>'<button data-y="view" data-v="'+k+'" aria-pressed="'+(k===y.view)+'">'+paths[k]+'</button>').join('')+'</div>';
 const method=detail('Как посчитано и что ещё проверить',
 note('Для WB взяты пункты отчёта и отдельно выкупы с доставкой и возвратами. УПД подтверждают расходы, не увеличивая их второй раз. Недели на стыке месяцев целиком отнесены к месяцу окончания документа. Банк сгруппирован по фактической дате поступления.')+
 note('По Ozon за январь–ноябрь учтены суммы реализации, актов и других документов по реестрам. По декабрю — компоненты начислений до 17.12. Тарифы и баллы — пояснение к сумме после скидок. Выкупы, переводы третьим лицам и сами платежи показаны отдельно в реестре.')+
 note('НДС продавца по реализации: '+e(orgs[0])+' и '+company+' — 5%; '+e(orgs[2])+' — с 01.06.2026. Оценка 5/105 от суммы с налогом по периоду отчёта; по выкупам взяты суммы из уведомлений, включая строки с другими ставками. Проверьте ставки и возвраты на границе периодов. Вычета входного НДС нет. Штрафы включены в расходы.')+
 note('Для УСН 15% нужно отдельно проверить даты признания доходов, оплату поставщику, зачёты и спорные документы. Приходный ордер не подтверждает оплату. Прошлогодние документы и выплаты за декабрь 2025 года — в разделе «Статьи».'));
 root.innerHTML=banner+cards+caveat+tabs+'<div class="card yr-body" id="yr-body"></div><div class="yr-method">'+method+'</div>';
 const body=el('yr-body');
 const subhead=(title,text,extra='')=>head(title,text,extra)+'<div id="yr-results"></div>';
 const search=placeholder=>'<input type="search" id="yr-search" autocomplete="off" placeholder="'+e(placeholder)+'" aria-label="'+e(placeholder)+'" value="'+e(y.q)+'">';
 function summary(){
  const showCost=only;
  const cols=['Период','Доход','Расходы площадок',...(showCost?['Себестоимость','Остаток²']:[]), 'К расчётам','Банк'];
  const row=(name,a,p)=>[name,m(by(a,'income')),m(by(a,'expense')),...(showCost?[m(qty(a,'amount')),m(by(a,'income')-by(a,'expense')-qty(a,'amount'))]:[]),m(total(a)),m(total(p))];
  const rows=y.ym==='all'?months.map(([key,label])=>row(button('month',label,key)+(key==='2026-12'?minor('Неполный месяц'):''),bs.filter(t=>t.ym===key),ps.filter(t=>t.ym===key))):
    [...new Set(bs.map(t=>t.mp))].map(mp=>row(mp,bs.filter(b=>b.mp===mp),ps.filter(t=>t.mp===mp)));
  if(y.ym!=='all')cols[0]='Площадка';
  body.innerHTML=head('Начисления и поступления','К расчётам = доход − расходы площадок + нейтральные суммы + статьи на проверке. Себестоимость уменьшает остаток, но не выплату.',y.ym==='all'?button('view','Разобрать платежи →','bank'):button('month','Все месяцы','all'))+
   table(cols,rows,row('Итого',bs,ps))+'<div class="yr-under">'+
   line('Ни то ни другое · в том числе НДС продавца',m(by(bs,'neither')))+line('На проверке · со знаком',m(by(bs,'review')))+
   line('В банк за декабрь 2025 · не прибавлено к доходам 2026',m(by(ps,'prior')))+
   (only?line('Продано / возвращено',n(sold)+' / '+n(ret)+' шт.')+line('Без цены · продажи / возвраты',costButton(n(qty(bs,'missingSold'))+' / '+n(qty(bs,'missingRet'))+' шт.','missing')):'')+
   (y.company==='all'?'<h3>По компаниям</h3>'+table(['Компания','Доход','Расходы площадок','К расчётам','Банк'],orgs.map((o,i)=>row(button('company',e(o),i),bs.filter(t=>t.i===i),ps.filter(t=>t.i===i)))):'')+
   '</div>';
 }
 function costView(){
  const priced=sales.filter(t=>match(1,t[0],t[1])&&t[8]!==null);
  const returns=total(priced,t=>t[6]<0?t[8]:0),later=total(priced,t=>t[11]?t[8]:0);
  const choice=pick('filter','Все заказы',[['missing','Без цены'],['later','Накладная позже'],['far','Разница > 30 дней'],['return','Возвраты'],['fbs','По дате принятия FBS']]);
  body.innerHTML=head('Себестоимость · '+company,'Выберите артикул, чтобы увидеть расчёт, номер накладной и строку в Excel. Для WB указан ID строки отчёта, для Ozon — отправление.',button('csv',icon('download')+'CSV по выборке','','outline'))+
   '<div class="yr-under yr-basis">'+line('Продано · '+n(sold)+' шт. · по найденным ценам',m(amt-returns))+
   line('Возвращено · '+n(ret)+' шт. · по найденным ценам',costButton(m(returns),'return'))+
   line('Без цены · продажи / возвраты',costButton(n(qty(bs,'missingSold'))+' / '+n(qty(bs,'missingRet'))+' шт.','missing'))+
   line('Ближайшая поставка позже заказа',costButton(n(qty(bs,'later'))+' строк · '+m(later),'later'))+
   (qty(bs,'fbs')?line('Декабрь FBS · по дате принятия',costButton(n(qty(bs,'fbs'))+' строк','fbs')):'')+
   detail('Откуда взяты цены',note('«прима.xlsx» · приходные ордера компании «'+company+'». Для даты поставки взята «Дата составления» ордера М-4. В файле отдельно указан номер сопроводительного документа, но не его дата. Цена = сумма с НДС ÷ количество. Выбрана ближайшая дата в обе стороны от заказа; при равном расстоянии — более ранняя. В один день — сумма всех строк ÷ суммарное количество. Набор — сумма цен компонентов. Округление до копеек по строке продажи. Возврат уменьшает себестоимость.')+note('Это оценка по ближайшей поставке, а не списание конкретной партии. Ни старый прайс, ни скидка 20% не применялись. WB — дата заказа по Москве. Ozon — дата создания из отчёта, в декабре FBO — создание, FBS — принятие в обработку. Фильтр месяца относится к отчёту, а не к заказу.'))+'</div>'+
   '<div class="yr-head yr-tools">'+search('Артикул, товар, заказ, отчёт или накладная')+choice+'</div><div id="yr-results"></div>';
 }
 const lotList=t=>t[9].filter(id=>id>=0).map(id=>lots[id]);
 const lotRefs=l=>l[4].map(([i,row])=>receipts[i][2]+' / '+receipts[i][1]+' · стр. '+row).join(', ');
 const included=t=>match(1,t[0],t[1])&&(y.filter==='all'||(y.filter==='missing'&&t[8]===null)||(y.filter==='later'&&t[11])||(y.filter==='far'&&t[12]>30)||(y.filter==='return'&&t[6]<0)||(y.filter==='fbs'&&t[10]==='FBS'));
 let offerSearch,invoiceSearch;
 function chosen(){
  const q=clean(y.q);
  if(!q)return sales.filter(included);
  offerSearch??=offers.map(([a,parts])=>clean([a,...parts.flat()].join(' ')));
  invoiceSearch??=lots.map(l=>clean(lotRefs(l)));
  return sales.filter(t=>included(t)&&(offerSearch[t[5]].includes(q)||t[2].toLowerCase().includes(q)||t[3].includes(q)||String(t[13]).includes(q)||t[9].some(id=>id>=0&&invoiceSearch[id].includes(q))));
 }
 function csv(){
  saveRows(['Площадка','Месяц отчёта','Отчёт','ID строки / отправление','Дата заказа или принятия','Основание даты','Артикул','SKU / nmID','Компоненты','Продажи минус возвраты','Себестоимость, руб.','Даты накладных','Макс. разница дней','Есть более поздняя','Цены компонентов, руб.','Накладная / ордер / строка','Статус'],chosen(),t=>{
   const [offer,parts]=offers[t[5]],ll=t[9].map(id=>lots[id]);
   return [t[0],t[1],t[2],t[3],dt(t[4]),origins[t[10]],offer,t[13],parts.map(c=>c[1]||'?').join(' + '),t[6],t[8]===null?null:t[8]/100,ll.map(l=>l?dt(l[1]):'?').join(' + '),t[12],t[11]?'Да':'Нет',ll.map(l=>l?unitPrice(l[3]/l[2]):'?').join(' + '),ll.map(l=>l?lotRefs(l):'?').join(' + '),t[8]===null?'Нет цены':'Оценка'];
  });
 }
 let current=[];
 function page(rows,heads,make,extra=''){
  y.page=Math.max(0,Math.min(y.page,Math.ceil(rows.length/PAGE)-1));const offset=y.page*PAGE;
  current=rows.slice(offset,offset+PAGE);
  const pager='<div class="yr-pager"><span>'+n(rows.length)+' строк'+extra+'</span>'+(rows.length>PAGE?'<div>'+(y.page?button('page','← Назад',y.page-1):'')+'<span>'+(y.page+1)+' / '+Math.ceil(rows.length/PAGE)+'</span>'+(offset+PAGE<rows.length?button('page','Далее →',y.page+1):'')+'</div>':'')+'</div>';
  el('yr-results').innerHTML=pager+(rows.length?table(heads,current.map(make)):'<p class="yr-none">Нет строк для выбранных условий.</p>')+(rows.length>PAGE?pager:'');
 }
 function showSale(t){
  const [offer,parts]=offers[t[5]];
  const out=parts.map(([key,code,name],j)=>{
   const l=lots[t[9][j]];
   const cap='<h3>'+e(name||key)+'</h3>'+note('Код поставщика: '+e(code||'не установлен')+' · код продавца: '+e(key));
   if(!l)return cap+note('Подходящей строки в накладных нет. Цена не подставлена.');
   const gap=(Date.parse(l[1])-Date.parse(t[4]))/86400000;
   return cap+line('Дата ордера М-4',dt(l[1])+' · '+(gap===0?'в тот же день':Math.abs(gap)+' дн. '+(gap>0?'позже':'раньше')))+
    line(m(l[3])+' ÷ '+n(l[2])+' шт.',unitPrice(l[3]/l[2]))+l[4].map(([idx,row,q,amount])=>line('Накладная № '+e(receipts[idx][2])+minor('Ордер '+e(receipts[idx][1])+' · прима.xlsx, строка '+n(row)),m(amount)+' / '+n(q)+' шт.')).join('');
  }).join('');
  modal('Расчёт · '+offer,'<div class="yr-modal">'+note(e(t[0])+' · '+e(t[2])+' · '+(t[0]==='WB'?'строка ':'отправление ')+e(t[3]))+line(origins[t[10]],dt(t[4]))+line('Количество',signedCell(t[6])+' шт.')+line('Себестоимость',t[8]===null?'Нет цены':m(t[8]))+out+'</div>');
 }
 function showBlock(b){
  const receipts=(b.bankIds||[]).map(payButton);
  const ledger=b.register?detail('Реестр взаиморасчётов · '+b.register.length+' строк',line('Остаток на начало',m(b.start))+b.register.map(t=>line(e(t.type)+' № '+e(t.number)+minor(dt(t.date)+' · стр. '+t.line+' · '+balance(t)),m(t.credit-t.debit))).join('')+line('Остаток на конец',m(b.end))):'';
  const breakdown=b.tariff?detail('Тарифы API · не прибавлять к акту',b.tariff.map(t=>line(e(t.name),m(t.amount))).join('')+(b.diff?note('Сумма заголовков отличается от компонентов на '+m(b.diff)+'. Использованы компоненты, сверенные с реестром.') :'')):'';
  modal(b.kind+' · '+b.doc,'<div class="yr-modal">'+note(e(orgs[b.i])+' · '+dt(b.from)+' — '+dt(b.to))+
   line('К расчётам',m(b.amount))+(b.cost?line('Себестоимость · отдельно',m(b.cost.amount)+minor('Без цены: '+b.cost.missing+' строк')):'')+
   (b.mp==='WB'?line('Поступления',receipts.join(' · ')||'Нет в выписках'):'')+
   b.items.map(t=>line(e(t.name)+minor(names[t.group]+' · '+e(t.src)),m(t.amount))).join('')+
   (b.refs?.length?'<h3>Подтверждающие УПД</h3>'+b.refs.map(t=>note(e(t))).join(''):'')+ledger+breakdown+'</div>');
  el('dialog').querySelector('.yr-modal').onclick=action;
 }
 function results(){
  const q=clean(y.q),has=a=>!q||clean(a.join(' ')).includes(q);
  if(y.view==='cost'){
   const a=chosen();
   page(a,['Товар / отчёт','Дата заказа¹','Отправление / ID','Кол-во','Ордер М-4','Цена за ед.','Себестоимость'],(t,j)=>{
    const ll=lotList(t),dates=[...new Set(ll.map(l=>dt(l[1])))];
    const price=t[8]===null?'—':unitPrice(total(ll,l=>l[3]/l[2]));
    return [button('sale',e(offers[t[5]][0]),j)+minor(t[0]+' · '+e(t[2])),dt(t[4])+(t[10]==='FBS'?minor('¹ Принятие FBS'):''),e(t[3]),signedCell(t[6]),dates.join(' / ')||'—',price,t[8]===null?chip('Нет цены','review'):m(t[8])];
   },' · по найденным ценам '+m(total(a,t=>t[8]??0)));
  }else if(y.view==='docs'){
   const rows=bs.filter(b=>has([b.doc,b.kind,...(b.refs||[]),...b.items.flatMap(t=>[t.src,t.name]),...(b.register||[]).map(t=>t.number)])).sort((a,b)=>b.to.localeCompare(a.to));
   page(rows,['Отчёт','Компания','Период','Доход','Расходы','К расчётам','Себестоимость'],b=>[blockButton(b)+minor(e(b.kind)),e(orgs[b.i]),dt(b.from)+' — '+dt(b.to),m(b.income),m(b.expense),m(b.amount),b.cost?m(b.cost.amount)+minor('Без цены: '+b.cost.missing):'—']);
  }else if(y.view==='bank'){
   const a=ps.filter(t=>has([t.no,t.refs,t.source]));
   page(a,['Платёж','Компания','Канал','Отчёты / счета','Поступило','За 2025 год'],t=>[payButton(t.id)+minor(dt(t.date)),e(orgs[t.i]),t.mp,e(t.refs||'—')+minor(e(t.source||'Отчёты WB')+(t.group>1?' · в группе '+t.group:'')),m(t.amount),t.prior?m(t.prior):'—'],' · '+m(total(a)));
  }else if(y.view==='ozon'){
   let a=bs.flatMap(b=>(b.register||[]).map(t=>({...t,b}))).filter(t=>has([t.type,t.number,t.id?findPay(t.id)?.no:'']));
   if(y.filter==='unseen')a=a.filter(t=>t.movement==='payment'&&!t.id);
   page(a,['Документ Ozon','Компания','Дата','Стр.','Кредит','Дебет','Связь'],t=>[button('block',e(t.type)+' № '+e(t.number),blocks.indexOf(t.b)),e(orgs[t.b.i]),dt(t.date),t.line,m(t.credit),m(t.debit),balance(t)]);
  }else if(y.view==='items'||y.view==='tariff'){
   const tariff=y.view==='tariff';
   const all=bs.flatMap(b=>(tariff?b.tariff||[]:b.items).map(t=>({...t,b}))).filter(t=>(y.group==='all'||t.group===y.group)&&has([t.name,t.b.doc,t.src,t.code]));
   const a=[...Map.groupBy(all,t=>t.b.mp+'|'+t.group+'|'+t.name).values()].sort((a,b)=>a[0].group.localeCompare(b[0].group)||Math.abs(total(b))-Math.abs(total(a)));
   page(a,['Статья','Группа','Канал','Оснований','В расчёты ±'],(v,j)=>[button('article',e(v[0].name),j),chip(names[v[0].group],v[0].group),v[0].b.mp,v.length,m(total(v))],' · '+m(total(all)));
  }
 }
 function article(a){
  modal(a[0].name,'<div class="yr-modal">'+note(names[a[0].group]+' · со знаком влияния на расчёты')+line('Сумма',m(total(a)))+a.map(t=>line(blockButton(t.b)+' · '+e(orgs[t.b.i])+minor(dt(t.b.to)+' · '+e(t.src||'Код API '+t.code)),m(t.amount))).join('')+'</div>');
  el('dialog').querySelector('.yr-modal').onclick=action;
 }
 function reset(){y.q='';y.page=0;y.filter='all';y.group='all'}
 function next(){renderYear(data,state,ui)}
 function action(ev){
  const target=ev.target.closest('[data-y]');if(!target)return;
  const {y:act,v}=target.dataset;
  if(act==='book')return downloadBook(data);
  if(act==='csv')return csv();
  if(act==='payment'){el('dialog').close();return showRow(v)}
  if(act==='sale')return showSale(current[+v]);
  if(act==='article')return article(current[+v]);
  if(act==='block'){el('dialog').close();return showBlock(blocks[+v])}
  if(act==='page'){y.page=+v;results();el('yr-results').scrollIntoView({block:'start'});return}
  reset();
  if(act==='view')y.view=v;
  if(act==='month')y.ym=v;
  if(act==='company')y.company=v;
  if(act==='show-cost'){y.company='1';y.view='cost';y.filter=v}
  if(act==='unseen'){y.filter=v;y.view='ozon'}
  next();
 }
 function change(ev){
  if(!ev.target.id.startsWith('annual-'))return;
  const k=ev.target.id.slice(7);if(['company','mp','ym'].includes(k))reset();
  y[k]=ev.target.value;y.page=0;next();
 }
 controls.onclick=root.onclick=action;controls.onchange=root.onchange=change;
 if(y.view==='summary')summary();
 if(y.view==='cost')costView();
 if(y.view==='docs')body.innerHTML=subhead('Отчёты и подтверждения','Нажмите номер для просмотра статей, УПД, реестра и связанных платежей. Ozon сгруппирован по месяцам.',search('Отчёт, УПД или статья'));
 if(y.view==='bank')body.innerHTML=subhead('Банковские поступления','Нажмите номер платежа для сверки с отчётом или реестром. Платёж не добавляется к доходу повторно.',search('Платёж, счёт или отчёт'));
 if(y.view==='ozon'){
  const uns=bs.flatMap(b=>b.register||[]).filter(t=>t.movement==='payment'&&!t.id);
  body.innerHTML=head('Взаиморасчёты Ozon','Поручения без зачисления в трёх представленных выписках не обязательно означают задолженность. Декабрьский реестр пока не получен.',search('Номер документа или платежа'))+
   '<div class="yr-under">'+line('Нет в выписках: '+n(uns.length)+' · '+m(by(uns,'debit')),button('unseen',y.filter==='unseen'?'Показать всё':'Только без зачисления',y.filter==='unseen'?'all':'unseen'))+'</div><div id="yr-results"></div>';
 }
 if(['items','tariff'].includes(y.view)){
  const tariff=y.view==='tariff';
  body.innerHTML=head(tariff?'Начисления Ozon до скидок':'Доход, расход и прочие статьи',tariff?'Справочный разрез, не дополнительный расход. Фактическая сумма после скидок — в документах Ozon.':'Расходы и возвраты показаны со знаком минус. Нажмите статью, чтобы перейти к источнику. Себестоимость показана отдельно.')+
   (tariff?'':'<div class="yr-under yr-groups">'+Object.keys(names).map(g=>line(chip(names[g],g),m(by(bs,g)))).join('')+'</div>')+
   '<div class="yr-head yr-tools">'+search('Статья, код или документ')+pick('group','Все группы',Object.entries(names))+'</div><div id="yr-results"></div>';
 }
 if(y.view!=='summary')results();
 let timer;
 root.oninput=ev=>{
  if(ev.target.id==='yr-search'){
   y.q=ev.target.value;y.page=0;clearTimeout(timer);
   timer=setTimeout(()=>{if(root.isConnected)results()},160);
  }
 };
}
