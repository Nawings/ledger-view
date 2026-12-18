// Суммы хранятся и сравниваются в целых копейках, даты — в формате ISO.
export function cents(value) {
  const match = /^(-?)(\d+)(?:[.,](\d{1,2}))?$/.exec(value);
  if (!match) throw Error('Некорректная сумма');
  const amount = Number(match[2] + (match[3] || '').padEnd(2, '0'));
  if (!Number.isSafeInteger(amount)) throw Error('Сумма вне диапазона');
  return match[1] ? -amount : amount;
}
const iso = s => s.split('.').reverse().join('-');
export const total = (rows, key) => rows.reduce((sum, row) => sum + row[key], 0);
export const sumIn = rows => rows.reduce((s, r) => s + (r.incoming ? r.amount : 0), 0);
export const sumOut = rows => rows.reduce((s, r) => s + (r.incoming ? 0 : r.amount), 0);
export const norm = s => s.toLowerCase().replace(/ё/g, 'е').replace(/["«»]/g, '').replace(/\s+/g,' ').trim();

function shortName(value) {
  return value.replace(/^ИНН\s*\d+\s*/i, '')
    .replace(/общество с ограниченной ответственностью/gi,'ООО')
    .replace(/индивидуальный предприниматель/gi,'ИП')
    .replace(/публичное акционерное общество/gi,'ПАО')
    .replace(/акционерное общество/gi,'АО')
    .replace(/\s+/g,' ').replace(/^(.+) ООО$/i, 'ООО $1')
    .replace(/"([^"]+)"/g,'«$1»').trim();
}

function category(row) {
  const p = norm(row.purpose);
  const who = norm(row.name);
  if (/^комисси|^плата за (услуг[уи] банка|обслуживание|предоставление)|^вознаграждение банка/.test(p)) return 'Банковские услуги';
  if (/депозит|во вклад|по вкладу/.test(p)) return 'Депозиты';
  if (/займ|заем|ссуд|погашение задолженности по договору|кредитн[а-я]+ договор/.test(p)) return 'Займы и кредиты';
  if (/перевод собственных|между своими счетами/.test(p)) return 'Собственные средства';
  if (/налогов[а-я]+ платеж|взносы на обязательное|страховые взносы|^енп|^ндфл/.test(p) || /казначейство россии.*фнс/.test(who)) return 'Налоги и взносы';
  if (/^ид взыск|исполнител[ьа]|^взыскание/.test(p)) return 'Взыскания';
  if (/прием ден\. нал|внесение наличн/.test(p)) return 'Наличные';
  if (/возврат/.test(p)) return 'Возвраты';
  if (row.incoming && (/(^| )рвб($| )|интернет решения|вайлдберриз/.test(who) || /за ооо интернет решения/.test(p))) return 'Маркетплейсы';
  if (/^покупка|purchase_cb|по карте/.test(p)) return 'Покупки по карте';
  if (/самозанят/.test(p)) return 'Самозанятые';
  if (/заработн|зарплат|отпускн|больничн|аванс за |оплата труда|пособи[ея]/.test(p)) return 'Выплаты сотрудникам';
  if (/лизинг/.test(p)) return 'Лизинг';
  if (/аренд/.test(p)) return 'Аренда';
  if (/транспортн|доставк|перевозк|логистик/.test(p)) return 'Транспорт и доставка';
  if (/косметич|за продукци|товар|упаковочн|за тов\./.test(p)) return 'Товары и материалы';
  if (/оплата|по договору|по счету/.test(p)) return 'Прочие расчёты';
  return 'Другое';
}

function parseFile({file, data}, id) {
  const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
  const text = new TextDecoder('windows-1251').decode(bytes);
  if (!text.startsWith('1CClientBankExchange') || !text.trimEnd().endsWith('КонецФайла')) throw Error('Неверный формат');
  const header = {}, days = [], docs = [];
  let section = header;
  for (const line of text.split(/\r?\n/)) {
    if (line === 'СекцияРасчСчет') days.push(section = {});
    if (line.startsWith('СекцияДокумент=')) docs.push(section = {});
    const eq = line.indexOf('=');
    if (eq > 0) section[line.slice(0, eq)] = line.slice(eq + 1).trim();
  }
  const number = header.РасчСчет;
  const balances = days.map(d => {
    if (d.РасчСчет !== number || d.ДатаНачала !== d.ДатаКонца) throw Error('Проверьте счёт');
    return { date: iso(d.ДатаНачала), open: cents(d.НачальныйОстаток), close: cents(d.КонечныйОстаток),
      plus: cents(d.ВсегоПоступило), minus: cents(d.ВсегоСписано) };
  });
  const owners = new Map();
  const rows = docs.map((d, index) => {
    const incoming = Boolean(d.ДатаПоступило);
    const side = incoming ? 'Плательщик' : 'Получатель';
    const own = incoming ? 'Получатель' : 'Плательщик';
    if (incoming === Boolean(d.ДатаСписано) || d[own + 'Счет'] !== number) throw Error('Неверное направление');
    const company = shortName(d[own]);
    owners.set(company, (owners.get(company) || 0) + 1);
    const date = iso(d.ДатаПоступило || d.ДатаСписано);
    const name = shortName(d[side]);
    const inn = d[side + 'ИНН'];
    const party = /^(?!0+$)(\d{10}|\d{12})$/.test(inn) ? inn : norm(name);
    return { id: id + '-' + index, account: id, date, incoming, amount: cents(d.Сумма), name, inn, party,
      purpose: d.НазначениеПлатежа, doc: d, paired: false };
  });
  const name = [...owners].sort((a,b) => b[1] - a[1])[0][0];
  const start = iso(header.ДатаНачала), end = iso(header.ДатаКонца);
  const byDay = Map.groupBy ? Map.groupBy(rows, r => r.date) : group(rows, r => r.date);
  let prev;
  for (const b of balances) {
    const items = byDay.get(b.date) || [];
    if ((prev && (prev.close !== b.open || Date.parse(b.date) - Date.parse(prev.date) !== 86400000)) ||
        sumIn(items) !== b.plus || sumOut(items) !== b.minus || b.open + b.plus - b.minus !== b.close)
      throw Error('Обороты не совпадают с выпиской');
    byDay.delete(b.date);
    prev = b;
  }
  if (byDay.size || balances[0].date !== start || balances.at(-1).date !== end) throw Error('Проверьте даты');
  return {id, file, bytes, name, number, start, end, rows, balances, bank: header.Отправитель, created: header.ДатаСоздания};
}

export function group(rows, key) {
  const result = new Map();
  for (const r of rows) {
    const k = key(r);
    if (!result.has(k)) result.set(k, []);
    result.get(k).push(r);
  }
  return result;
}

export function parseFiles(files) {
  const accounts = files.map(parseFile);
  if (new Set(accounts.map(a => a.number)).size !== accounts.length) throw Error('Повтор счёта');
  const rows = accounts.flatMap(a => a.rows);
  const parties = group(rows, r => r.party);
  for (const items of parties.values()) {
    const aliases = group(items, r => r.name);
    const common = [...aliases].sort((a,b) => b[1].length - a[1].length)[0][0];
    for (const r of items) {
      r.label = common;
      r.category = category(r);
      r.search = norm([r.name, common, r.inn, r.purpose, r.doc.Номер, r.doc.ПлательщикСчет, r.doc.ПолучательСчет,
        r.category, accounts[r.account].name, (r.amount / 100).toFixed(2), (r.amount / 100).toFixed(2).replace('.',',')].join(' '));
    }
  }
  // Две проводки одного перевода: учитываем только однозначную пару по банку.
  for (const items of group(rows, r => [r.date, r.doc.Номер, r.doc.ПлательщикСчет, r.doc.ПолучательСчет, r.amount].join(':')).values()) {
    if (items.length === 2 && items[0].account !== items[1].account && items[0].incoming !== items[1].incoming)
      for (const r of items) r.paired = true;
  }
  rows.sort((a, b) => b.date.localeCompare(a.date) || b.amount - a.amount);
  return {accounts, rows};
}

export function period(account, from, to) {
  const days = account.balances.filter(b => b.date >= from && b.date <= to);
  if (!days.length) return null;
  return {account, from: days[0].date, to: days.at(-1).date, open: days[0].open, close: days.at(-1).close,
    plus: total(days, 'plus'), minus: total(days, 'minus'), net: days.at(-1).close - days[0].open};
}
