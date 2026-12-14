/** @OnlyCurrentDoc */

/**
 * Приймає результати з інтерактивних завдань і дописує їх у цю таблицю.
 * Скрипт уміє ЛИШЕ додавати рядки: читати, змінювати чи видаляти записи ззовні неможливо.
 *
 * Встановлення — див. apps-script/README.md.
 */

var SITE = 'https://kudlai-school.github.io/english-interactive/';
var SHEET_NAME = 'Результати';
var HEADERS = ['Дата', 'Клас', 'Ім’я та прізвище', 'Тема', 'Завдання', 'Спроба', 'Результат', 'Відповіді', 'Хвилин'];
var MAX_PER_MINUTE = 120;   // більше — схоже на спам
var MIN_SECONDS = 3;        // швидше не встигне жодна дитина

function doPost(e) {
  try {
    var d = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    // пастка для ботів: тихо «приймаємо», але нічого не записуємо
    if (d.website) return reply({ ok: true });

    if (!underRateLimit()) return reply({ ok: false, error: 'busy' });

    var cls = classFor(d.k);
    if (!cls) return reply({ ok: false, error: 'bad_code' });

    var name = clean(d.name, 60);
    if (countLetters(name) < 2) return reply({ ok: false, error: 'bad_name' });
    if (Number(d.seconds) < MIN_SECONDS) return reply({ ok: false, error: 'too_fast' });

    var topic = clean(d.topic, 80);
    var task = clean(d.task, 80);

    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      var sheet = getSheet();
      var attempt = countAttempts(sheet, cls, name, topic, task) + 1;
      sheet.appendRow([
        new Date(), cls, safe(name), safe(topic), safe(task), attempt,
        safe(clean(d.result, 100)), safe(clean(d.answers, 5000)),
        Math.round((Number(d.seconds) || 0) / 6) / 10
      ]);
      return reply({ ok: true, attempt: attempt });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    console.error(err);
    return reply({ ok: false, error: 'server' });
  }
}

/** Щоб перевірити, що веб-застосунок працює: відкрийте його адресу в браузері. */
function doGet() {
  return ContentService.createTextOutput('Працює ✓');
}

/** Запустіть один раз вручну: створить аркуш «Результати» й попросить дозволи. */
function setup() {
  var sheet = getSheet();
  CacheService.getScriptCache().remove('classes');
  console.log('Аркуш готовий: ' + sheet.getName() + '. Класів у списку: ' + Object.keys(loadClasses()).length);
}

/* ---------- допоміжне ---------- */

function getSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME, 0);
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold').setBackground('#FFF0D6');
    sheet.getRange('A:A').setNumberFormat('dd.MM.yyyy HH:mm');
    sheet.setColumnWidth(1, 130);
    sheet.setColumnWidth(3, 200);
    sheet.setColumnWidth(8, 420);
  }
  return sheet;
}

/** Список кодів класів береться з сайту (assets/classes.json) і пам'ятається 10 хвилин. */
function loadClasses() {
  var cache = CacheService.getScriptCache();
  var cached = cache.get('classes');
  if (cached) return JSON.parse(cached);
  var res = UrlFetchApp.fetch(SITE + 'assets/classes.json?t=' + Date.now(), { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('classes.json: ' + res.getResponseCode());
  var classes = JSON.parse(res.getContentText()).classes || {};
  cache.put('classes', JSON.stringify(classes), 600);
  return classes;
}

function classFor(code) {
  code = String(code || '').trim().toLowerCase();
  if (!/^[a-z0-9]{4,12}$/.test(code)) return null;
  var classes = loadClasses();
  return Object.prototype.hasOwnProperty.call(classes, code) ? classes[code] : null;
}

function countAttempts(sheet, cls, name, topic, task) {
  var last = sheet.getLastRow();
  if (last < 2) return 0;
  var rows = sheet.getRange(2, 2, last - 1, 4).getValues(); // Клас, Ім'я, Тема, Завдання
  var key = [cls, name.toLowerCase(), topic, task].join('\u0001');
  var n = 0;
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var k = [String(r[0]), unsafe(String(r[1])).toLowerCase(), unsafe(String(r[2])), unsafe(String(r[3]))].join('\u0001');
    if (k === key) n++;
  }
  return n;
}

function underRateLimit() {
  var cache = CacheService.getScriptCache();
  var key = 'rate:' + Math.floor(Date.now() / 60000);
  var n = Number(cache.get(key) || 0) + 1;
  cache.put(key, String(n), 120);
  return n <= MAX_PER_MINUTE;
}

function clean(value, max) {
  return String(value == null ? '' : value).replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function countLetters(s) {
  var m = s.match(/[A-Za-zÀ-ɏͰ-ϿЀ-ӿ]/g);
  return m ? m.length : 0;
}

/** Текст, що починається з = + - @, таблиця сприйняла б як формулу — робимо його звичайним текстом. */
function safe(s) {
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function unsafe(s) {
  return s.charAt(0) === "'" ? s.slice(1) : s;
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
