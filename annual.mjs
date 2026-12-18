const total=(rows,f=t=>t.amount)=>rows.reduce((s,t)=>s+f(t),0);
const names={income:'Доход',expense:'Расход',neither:'Ни то ни другое',review:'Проверить'};
const paths={summary:'По месяцам',cost:'Себестоимость',tax:'Оценка УСН',paid:'Заплатил · plus-mp',items:'Статьи',docs:'Документы',bank:'Поступления',ozon:'Реестр Ozon',tariff:'Тарифы Ozon'};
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
 const {orgs,blocks,bank,cost,paid,taxes}=data;
 const {lots,offers,receipts,sales}=cost;
 const params=new URLSearchParams(location.search);
 const initialView=['cost','tax','paid'].includes(params.get('section'))?params.get('section'):'summary';
 const defaultCompany=view=>view==='tax'||view==='paid'?'all':'1';
 const initialCompany=['0','1','2','all'].includes(params.get('company'))?params.get('company'):defaultCompany(initialView);
 const y=state.annual??={company:initialCompany,mp:'all',ym:'all',view:initialView,filter:'all',q:'',page:0,group:'all'};
 const month=s=>longMonths[Number(s.slice(5,7))-1];
 const months=longMonths.map((t,i)=>['2026-'+String(i+1).padStart(2,'0'),t]);
 const supplier=e(orgs[1]),company=y.company==='all'?'Все компании':e(orgs[+y.company]);
 const isTax=y.view==='tax',isPaid=y.view==='paid',full=y.mp==='all'&&y.ym==='all';
 const selected=t=>y.company==='all'||+y.company===t.i;
 const draft=data.withBank.filter(selected);
 const useBank=full&&y.includeBank!==false;
 const rates=useBank?draft:taxes.filter(selected);
 const bankLabel='Расходы по банковской выписке';
 const priceSource=y.company==='1'?'Закупочные цены из собственных ордеров.':'Себестоимость по ценам «'+supplier+'». Для других юрлиц это оценка, а не подтверждение расходов.';
 const taxMoney=value=>n(value/100)+' ₽';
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
 const bankExpense=useBank?by(rates,'bankExpense'):0;
 const inc=by(bs,'income'),expense=by(bs,'expense'),remaining=inc-expense-amt-bankExpense;
 const detail=(label,content)=>'<details><summary>'+label+'</summary>'+content+'</details>';
 const chip=(label,bucket)=>'<span class="yr-badge yr-'+bucket+'">'+label+'</span>';
 const findPay=id=>bank.find(p=>p.id===id);
 const payButton=id=>button('payment','№ '+e(findPay(id)?.no),id);
 const blockButton=b=>button('block',e(b.doc),blocks.indexOf(b));
 const costButton=(label,mode='all')=>button('show-cost',label,mode);
 const balance=t=>t.movement==='payment'?(t.id?payButton(t.id):chip('Нет в выписках','review')):t.movement==='buy'?'Выкуп · проверить':t.movement==='transfer'?'Третьему лицу':'Учтено';
 const status=()=>y.ym==='all'?'Январь — декабрь · неполный год':month(y.ym)+' 2026';
 const vw=Object.keys(paths).filter(k=>y.mp!=='WB'||!['tariff','ozon'].includes(k));
 if(!vw.includes(y.view))y.view='summary';
 const section=['cost','tax','paid'].includes(y.view)?y.view:'summary';
 const url=location.pathname+'?view=annual'+(section!=='summary'?'&section='+section:'')+
   (!isPaid&&y.company!==defaultCompany(section)?'&company='+y.company:'');
 if(location.pathname+location.search!==url)history.replaceState(null,'',url);
 const controls=document.createElement('div');controls.className='yr-filters';
 controls.innerHTML=(isPaid?'':pick('company','Все компании',orgs.map((o,i)=>[i,o])))+
   (isTax||isPaid?'':pick('mp','Обе площадки',[['WB','WB'],['Ozon','Ozon']])+pick('ym','Весь период',months))+
   button('book',icon('download')+'Excel','', 'outline');
 el('filters').append(controls);
 const root=document.createElement('section');root.className='annual';
 el('content').replaceChildren(root);
 const desc=y.mp==='WB'?'WB по 13 декабря':y.mp==='Ozon'?'Ozon по 17 декабря':'WB по 13 декабря · Ozon по 17 декабря';
 const pending=y.mp!=='WB'&&['all','2026-12'].includes(y.ym);
 const banner='<div class="yr-intro"><span>'+status()+' · '+desc+'</span><span>'+(pending?'Декабрь Ozon — без закрывающего отчёта':'По дате окончания отчёта')+'</span></div>';
 const cards='<div class="yr-grid">'+
 kpi('Доход без НДС¹',m(inc),'До удержаний площадок','yr-in')+
 kpi('Расходы площадок',m(expense),'После скидок, без вычета НДС')+
 kpi('Себестоимость · '+company,m(amt),costButton(n(missing)+' строк без цены','missing')+' · '+costButton('Заказы'),'yr-active')+
 (full?kpi('База УСН²',m(by(rates,'base')),useBank?'С расходами по выписке':'Без расходов по выписке'):kpi('Остаток до УСН²',m(remaining),'Без годовых расходов по выписке'))+'</div>';
 const bankPanel=full?'<div class="yr-draft card">'+
  '<div>'+button('bank-detail',bankLabel)+minor('Предварительно · за весь период, без разбивки по месяцам и площадкам')+'</div>'+
  '<strong>'+m(by(draft,'bankExpense'))+'</strong>'+
  '<label><input id="annual-includeBank" type="checkbox" aria-label="Учитывать расходы по банковской выписке"'+(useBank?' checked':'')+'>'+(useBank?'Учтено в расходах':'Не учтено')+'</label></div>':'';
 const estimate=full?'<div class="yr-estimate" aria-live="polite"><div><span>УСН до вычета авансов</span><strong>'+taxMoney(by(rates,'estimated'))+'</strong></div>'+
  '<div><span>Минимальный налог · 1%</span><strong>'+taxMoney(by(rates,'minimum'))+'</strong></div>'+
  '<div><span>Расходов до минимума</span><strong>'+m(by(rates,'gap'))+'</strong></div>'+
  '<div><span>Остаток после УСН</span><strong>'+m(by(rates,'after'))+'</strong></div>'+
  (isTax?'':button('view','Расчёт налога →','tax'))+'</div>':
  '<div class="yr-estimate yr-partial">УСН и расходы по выписке — только за весь период и обе площадки.'+button('view','Показать оценку УСН →','tax')+'</div>';
 const caveat=note('¹ НДС по реализации расчётный. ² '+priceSource+' Без пропущенных цен, прочих расходов и неподтверждённых статей. УСН до вычета авансов, не к доплате.'+(full&&!useBank?' В Excel выписка включена по умолчанию. Чтобы исключить её, задайте 0 в ячейке G12 на листе «Оценка УСН».':''));
 const tabs='<div class="yr-tabs" aria-label="Годовой отчёт">'+vw.map(k=>'<button data-y="view" data-v="'+k+'" aria-pressed="'+(k===y.view)+'">'+paths[k]+'</button>').join('')+'</div>';
 const method=detail('Как посчитано и что ещё проверить',
 note('Для WB взяты пункты отчёта и отдельно выкупы с доставкой и возвратами. УПД подтверждают расходы, не увеличивая их второй раз. Недели на стыке месяцев целиком отнесены к месяцу окончания документа. Банк сгруппирован по фактической дате поступления.')+
 note('По Ozon за январь–ноябрь учтены суммы реализации, актов и других документов по реестрам. По декабрю — компоненты начислений до 17.12. Тарифы и баллы — пояснение к сумме после скидок. Выкупы, переводы третьим лицам и сами платежи показаны отдельно в реестре.')+
 note('НДС продавца по реализации: '+e(orgs[0])+' и '+supplier+' — 5%; '+e(orgs[2])+' — с 01.06.2026. Оценка 5/105 от суммы с налогом по периоду отчёта; по выкупам взяты суммы из уведомлений, включая строки с другими ставками. Проверьте ставки и возвраты на границе периодов. Вычета входного НДС нет. Штрафы включены в расходы.')+
 note('Для УСН 15% нужно отдельно проверить даты признания доходов, оплату поставщику, зачёты и спорные документы. Приходный ордер не подтверждает оплату. Прошлогодние документы и выплаты за декабрь 2025 года — в разделе «Статьи».'));
 root.innerHTML=(isPaid?'':banner+cards+bankPanel+estimate+caveat)+tabs+'<div class="card yr-body" id="yr-body"></div>'+(isPaid?'':'<div class="yr-method">'+method+'</div>');
 const body=el('yr-body');
 const subhead=(title,text,extra='')=>head(title,text,extra)+'<div id="yr-results"></div>';
 const search=placeholder=>'<input type="search" id="yr-search" autocomplete="off" placeholder="'+e(placeholder)+'" aria-label="'+e(placeholder)+'" value="'+e(y.q)+'">';
 function summary(){
  const cols=['Период','Доход','Расходы площадок','Себестоимость','Остаток²', 'К расчётам','Банк'];
  const row=(name,a,p)=>[name,m(by(a,'income')),m(by(a,'expense')),m(qty(a,'amount')),m(by(a,'income')-by(a,'expense')-qty(a,'amount')),m(total(a)),m(total(p))];
  const rows=y.ym==='all'?months.map(([key,label])=>row(button('month',label,key)+(key==='2026-12'?minor('Неполный месяц'):''),bs.filter(t=>t.ym===key),ps.filter(t=>t.ym===key))):
    [...new Set(bs.map(t=>t.mp))].map(mp=>row(mp,bs.filter(b=>b.mp===mp),ps.filter(t=>t.mp===mp)));
   if(y.ym!=='all')cols[0]='Площадка';
   if(full)cols[4]='До расходов по выписке';
   body.innerHTML=head('Начисления и поступления','К расчётам = доход − расходы площадок + нейтральные суммы + статьи на проверке. Себестоимость и расходы по выписке не меняют выплату площадки.',y.ym==='all'?button('view','Разобрать платежи →','bank'):button('month','Все месяцы','all'))+
    table(cols,rows,row('Итого',bs,ps))+'<div class="yr-under">'+
    (full?line(button('bank-detail',bankLabel)+minor('За год · без разбивки по месяцам'),useBank?m(-bankExpense):'Не учтено')+
     line('Остаток до УСН',m(remaining)):'')+
    line('Ни то ни другое · в том числе НДС продавца',m(by(bs,'neither')))+line('На проверке · со знаком',m(by(bs,'review')))+
    line('В банк за декабрь 2025 · не прибавлено к доходам 2026',m(by(ps,'prior')))+
    line('Продано / возвращено',n(sold)+' / '+n(ret)+' шт.')+line('Без цены · продажи / возвраты',costButton(n(qty(bs,'missingSold'))+' / '+n(qty(bs,'missingRet'))+' шт.','missing'))+
    (y.company==='all'?'<h3>По компаниям</h3>'+(full?
     table(['Компания','Доход','Расходы площадок','Себестоимость','По выписке','Остаток до УСН','К расчётам','Банк'],rates.map(t=>[button('company',e(t.company),t.i),m(t.income),m(t.expense),m(t.cogs),m(t.bankExpense),m(t.result),m(total(bs.filter(b=>b.i===t.i))),m(total(ps.filter(p=>p.i===t.i)))])):
     table(['Компания',...cols.slice(1)],orgs.map((o,i)=>row(button('company',e(o),i),bs.filter(t=>t.i===i),ps.filter(t=>t.i===i))))):'')+
    '</div>';
 }
 function bankDetail(){
  modal(bankLabel,'<div class="yr-modal">'+note('Предварительные суммы за 2026 год по вашим расчётам, без привязки к конкретным списаниям.')+
   draft.map(t=>line(e(t.company),m(t.bankExpense))).join('')+
   line('Учтено в расходах',m(bankExpense))+
   note('Суммы уменьшают годовой результат и базу УСН, но не меняют начисления и выплаты WB и Ozon. Перед учётом проверьте документы и исключите пересечения с себестоимостью и услугами площадок.')+'</div>');
 }
 function taxView(){
  const amounts=['base','standard','minimum','estimated','gap','saving'];
  const calc=(name,rows)=>[name,...amounts.map(k=>{
   const value=by(rows,k);
   if(k==='estimated')return '<strong class="green">'+taxMoney(value)+'</strong>';
   return ['base','gap'].includes(k)?m(value):taxMoney(value);
  })];
  const base=(name,rows)=>[name,...['income','expense','cogs','bankExpense','result','after'].map(k=>m(by(rows,k)))];
  const multiple=rates.length>1;
  body.innerHTML=head('УСН за 2026 год · предварительно','Для каждой компании берём большую сумму: 15% от положительной базы или 1% от дохода без НДС. Это начисление за неполный год, не задолженность.',
    multiple?'':button('company-tax','Сравнить три компании','all'))+
   table(['Компания','База УСН','15% от базы','Минимум 1%','Начислено УСН','Расходов до минимума','Снижение налога¹'],
     rates.map(t=>calc(button('company-tax',e(t.company),t.i),[t])),multiple?calc('Итого',rates):'','yr-usn')+
   '<div class="yr-under">'+note('«Расходов до минимума» — сколько дополнительных подтверждённых расходов при том же доходе снизит 15% от базы до 1% от дохода. Порог рассчитан до округления налога, с точностью до копейки.')+
   note('¹ Снижение налога — разница между начислением и минимумом, а не сумма расходов. Расходы одной компании не уменьшают налог другой.')+'</div>'+
   head('Из чего сложилась база','Доход без НДС минус расходы площадок, себестоимость и учтённые расходы по выписке. Выберите компанию, чтобы проверить заказы и накладные.')+
   table(['Компания','Доход без НДС','Расходы площадок','Себестоимость','По выписке','До УСН','После УСН'],
     rates.map(t=>base(button('company-cost',e(t.company),t.i),[t])),multiple?base('Итого',rates):'','yr-base')+
   '<div class="yr-under">'+
    note('Расходы по выписке предварительные. До подтверждения проверьте, не учтены ли те же суммы в себестоимости и расходах площадок. В Excel их можно отключить на листе «Оценка УСН» в ячейке G12.')+
    note('Цены взяты из ордеров «'+supplier+'». Для подтверждения расходов нужны собственные документы каждой компании и оплата поставщику. Не учтены суммы без цен, прочие расходы бизнеса и статьи на проверке.')+
    '</div>';
 }
 function paidView(){
  const companies=[...new Set([...orgs,...paid.map(t=>t.company)])];
  const channel=(a,mp)=>a.some(t=>t.mp===mp)?m(total(a.filter(t=>t.mp===mp))):'—';
  const detailRows=companies.map(c=>{
   const a=paid.filter(t=>t.company===c),dates=new Map();
   for(const t of a)for(const [start,end,amount] of t.periods){
    const key=start+'/'+end;
    if(!dates.has(key))dates.set(key,{start,end,values:[]});
    dates.get(key).values.push({mp:t.mp,amount});
   }
   const weeks=[...dates.values()].sort((a,b)=>a.start.localeCompare(b.start));
   return {company:c,a,weeks};
  });
  body.innerHTML=head('«Заплатил» · все юрлица plus-mp','Что заплатили покупатели после скидок. Это не поступления на расчётный счёт и не налоговая база. Взяты последние расчёты кабинетов за периоды 2026 года по 13 декабря.')+
   table(['Юрлицо','Период','Недель','WB','Ozon','Заплатил'],
    detailRows.map(({company:c,a,weeks})=>[e(c),dt(weeks[0].start)+' — '+dt(weeks.at(-1).end),weeks.length,channel(a,'WB'),channel(a,'Ozon'),'<strong>'+m(total(a))+'</strong>']),
    ['Итого','','',channel(paid,'WB'),channel(paid,'Ozon'),m(total(paid))])+
   '<div class="yr-under yr-weeks">'+note('Прочерк означает, что отчётов этой площадки нет. Для компаний без данных о расходах и товарах УСН не рассчитывался.')+
   '<h3>Проверить по неделям</h3>'+detailRows.map(({company:c,a,weeks})=>detail(e(c)+' · '+m(total(a)),
     table(['Период отчёта','WB','Ozon','Заплатил'],weeks.map(t=>[dt(t.start)+' — '+dt(t.end),channel(t.values,'WB'),channel(t.values,'Ozon'),m(total(t.values))])))).join('')+'</div>';
 }
 function costView(){
  const priced=sales.filter(t=>match(t[14],t[0],t[1])&&t[8]!==null);
  const returns=total(priced,t=>t[6]<0?t[8]:0),later=total(priced,t=>t[11]?t[8]:0);
  const choice=pick('filter','Все заказы',[['missing','Без цены'],['later','Накладная позже'],['far','Разница > 30 дней'],['return','Возвраты'],['fbs','По дате принятия FBS']]);
  body.innerHTML=head('Себестоимость · '+company,'Выберите артикул, чтобы увидеть расчёт, номер накладной и строку в Excel. Для WB указан ID строки отчёта, для Ozon — отправление.',button('csv',icon('download')+'CSV по выборке','','outline'))+
   '<div class="yr-under yr-basis">'+line('Продано · '+n(sold)+' шт. · по найденным ценам',m(amt-returns))+
   line('Возвращено · '+n(ret)+' шт. · по найденным ценам',costButton(m(returns),'return'))+
   line('Без цены · продажи / возвраты',costButton(n(qty(bs,'missingSold'))+' / '+n(qty(bs,'missingRet'))+' шт.','missing'))+
   line('Ближайшая поставка позже заказа',costButton(n(qty(bs,'later'))+' строк · '+m(later),'later'))+
   (qty(bs,'fbs')?line('Декабрь FBS · по дате принятия',costButton(n(qty(bs,'fbs'))+' строк','fbs')):'')+
   detail('Откуда взяты цены',note('«прима.xlsx» · приходные ордера компании «'+supplier+'». Для даты поставки взята «Дата составления» ордера М-4. В файле отдельно указан номер сопроводительного документа, но не его дата. Цена = сумма с НДС ÷ количество. Выбрана ближайшая дата в обе стороны от заказа; при равном расстоянии — более ранняя. В один день — сумма всех строк ÷ суммарное количество. Набор — сумма цен компонентов. Округление до копеек по строке продажи. Возврат уменьшает себестоимость.')+note('Это оценка по ближайшей поставке, а не списание конкретной партии. Ни старый прайс, ни скидка 20% не применялись. WB — дата заказа по Москве. Ozon — дата создания из отчёта, в декабре FBO — создание, FBS — принятие в обработку. Фильтр месяца относится к отчёту, а не к заказу.'))+'</div>'+
   '<div class="yr-head yr-tools">'+search('Артикул, товар, заказ, отчёт или накладная')+choice+'</div><div id="yr-results"></div>';
 }
 const lotList=t=>t[9].filter(id=>id>=0).map(id=>lots[id]);
 const lotRefs=l=>l[4].map(([i,row])=>receipts[i][2]+' / '+receipts[i][1]+' · стр. '+row).join(', ');
 const included=t=>match(t[14],t[0],t[1])&&(y.filter==='all'||(y.filter==='missing'&&t[8]===null)||(y.filter==='later'&&t[11])||(y.filter==='far'&&t[12]>30)||(y.filter==='return'&&t[6]<0)||(y.filter==='fbs'&&t[10]==='FBS'));
 let offerSearch,invoiceSearch;
 function chosen(){
  const q=clean(y.q);
  if(!q)return sales.filter(included);
  offerSearch??=offers.map(([a,parts])=>clean([a,...parts.flat()].join(' ')));
  invoiceSearch??=lots.map(l=>clean(lotRefs(l)));
  return sales.filter(t=>included(t)&&(offerSearch[t[5]].includes(q)||t[2].toLowerCase().includes(q)||t[3].includes(q)||String(t[13]).includes(q)||t[9].some(id=>id>=0&&invoiceSearch[id].includes(q))));
 }
 function csv(){
  saveRows(['Компания','Источник цен','Площадка','Месяц отчёта','Отчёт','ID строки / отправление','Дата заказа или принятия','Основание даты','Артикул','SKU / nmID','Компоненты','Продажи минус возвраты','Себестоимость, руб.','Даты ордеров М-4','Макс. разница дней','Есть более поздняя','Цены компонентов, руб.','Накладная / ордер / строка','Статус'],chosen(),t=>{
   const [offer,parts]=offers[t[5]],ll=t[9].map(id=>lots[id]);
   return [orgs[t[14]],orgs[1],t[0],t[1],t[2],t[3],dt(t[4]),origins[t[10]],offer,t[13],parts.map(c=>c[1]||'?').join(' + '),t[6],t[8]===null?null:t[8]/100,ll.map(l=>l?dt(l[1]):'?').join(' + '),t[12],t[11]?'Да':'Нет',ll.map(l=>l?unitPrice(l[3]/l[2]):'?').join(' + '),ll.map(l=>l?lotRefs(l):'?').join(' + '),t[8]===null?'Нет цены':t[14]===1?'Свои ордера':'Оценка по ценам '+orgs[1]];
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
  modal('Расчёт · '+offer,'<div class="yr-modal">'+note(e(orgs[t[14]])+' · '+e(t[0])+' · '+e(t[2])+' · '+(t[0]==='WB'?'строка ':'отправление ')+e(t[3]))+line('Поставки по ордерам',supplier+(t[14]===1?'':' · оценка'))+line(origins[t[10]],dt(t[4]))+line('Количество',signedCell(t[6])+' шт.')+line('Себестоимость',t[8]===null?'Нет цены':m(t[8]))+out+'</div>');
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
    return [button('sale',e(offers[t[5]][0]),j)+minor(e(orgs[t[14]])+' · '+t[0]+' · '+e(t[2])),dt(t[4])+(t[10]==='FBS'?minor('¹ Принятие FBS'):''),e(t[3]),signedCell(t[6]),dates.join(' / ')||'—',price,t[8]===null?chip('Нет цены','review'):m(t[8])];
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
    const includeDraft=!tariff&&useBank&&(y.group==='all'||y.group==='expense')&&has([bankLabel,'Банк','Предварительно']);
    if(includeDraft)a.unshift(draft.map(t=>({name:bankLabel,group:'expense',amount:-t.bankExpense,draft:true})));
    page(a,['Статья','Группа','Канал','Оснований','Сумма ±'],(v,j)=>v[0].draft?
      [button('bank-detail',bankLabel)+minor('Предварительно · за год'),chip(names.expense,'expense'),'Банк','Оценка',m(total(v))]:
      [button('article',e(v[0].name),j),chip(names[v[0].group],v[0].group),v[0].b.mp,v.length,m(total(v))],
      ' · '+m(total(all)-(includeDraft?bankExpense:0)));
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
  if(act==='bank-detail')return bankDetail();
  if(act==='book')return downloadBook(data);
  if(act==='csv')return csv();
  if(act==='payment'){el('dialog').close();return showRow(v)}
  if(act==='sale')return showSale(current[+v]);
  if(act==='article')return article(current[+v]);
  if(act==='block'){el('dialog').close();return showBlock(blocks[+v])}
  if(act==='page'){y.page=+v;results();el('yr-results').scrollIntoView({block:'start'});return}
  reset();
  if(act==='view'){
   y.view=v;
   if(v==='tax'){y.ym='all';y.mp='all'}
  }
  if(act==='company-cost'){y.company=v;y.view='cost';y.ym='all';y.mp='all'}
  if(act==='company-tax'){y.company=v;y.view='tax';y.ym='all';y.mp='all'}
  if(act==='month')y.ym=v;
  if(act==='company')y.company=v;
  if(act==='show-cost'){y.view='cost';y.filter=v}
  if(act==='unseen'){y.filter=v;y.view='ozon'}
  next();
 }
 function change(ev){
  if(!ev.target.id.startsWith('annual-'))return;
  const k=ev.target.id.slice(7);
  if(k==='includeBank'){
   y.includeBank=ev.target.checked;next();el('annual-includeBank')?.focus({preventScroll:true});return;
  }
  if(['company','mp','ym'].includes(k))reset();
  y[k]=ev.target.value;y.page=0;next();
 }
 controls.onclick=root.onclick=action;controls.onchange=root.onchange=change;
 if(y.view==='summary')summary();
 if(isTax)taxView();
 if(isPaid)paidView();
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
  body.innerHTML=head(tariff?'Начисления Ozon до скидок':'Доход, расход и прочие статьи',tariff?'Справочный разрез, не дополнительный расход. Фактическая сумма после скидок — в документах Ozon.':'Расходы и возвраты показаны со знаком минус. Нажмите статью, чтобы перейти к источнику. Себестоимость показана отдельно.'+(useBank?' В расходах учтена предварительная сумма по выписке.':''))+
   (tariff?'':'<div class="yr-under yr-groups">'+Object.keys(names).map(g=>line(chip(names[g],g),m(by(bs,g)+(g==='expense'?bankExpense:0)))).join('')+'</div>')+
   '<div class="yr-head yr-tools">'+search('Статья, код или документ')+pick('group','Все группы',Object.entries(names))+'</div><div id="yr-results"></div>';
 }
 if(!isTax&&!isPaid&&y.view!=='summary')results();
 let timer;
 root.oninput=ev=>{
  if(ev.target.id==='yr-search'){
   y.q=ev.target.value;y.page=0;clearTimeout(timer);
   timer=setTimeout(()=>{if(root.isConnected)results()},160);
  }
 };
}
