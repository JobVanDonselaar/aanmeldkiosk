/* Aanmeldkiosk - slimme geboortedatum-invoer voor /check-in/birthday.
   Wordt binnen het pagina-script geplaatst (cfg en norm bestaan daar).
   De patiënt typt dd mm jj (NL) of dd mm yy (EN) op het eigen toetsenblok van de site:
   - 2-cijferig jaar: 00 t/m het huidige jaar (bv. 26) wordt 20xx, daarboven 19xx;
   - 4-cijferig jaar mag als het met 19 of 20 begint (na "19"/"20" kan men doortypen);
   - pas als de datum compleet en geldig is, worden ddmmjjjj via het toetsenblok van de site
     ingevoerd, zodat de eigen controle en de knop "Ga verder" van de site blijven werken.
   Gaat er iets mis, dan worden de originele velden van de site weer getoond. */
var bd = { form: null, d: '', m: '', y: '', row: null, preview: null, siteRow: null, replaying: false, gen: 0, synced: '', failed: false, syncTimer: 0 };

function bdIsPage() { return /^\/check-in\/birthday\/?$/i.test(location.pathname); }

function bdKeypad(form) {
  var keys = {};
  var bs = form.querySelectorAll('button');
  for (var i = 0; i < bs.length; i++) {
    var b = bs[i];
    if (b.getAttribute('type') === 'submit' || b.closest('#ak-bd')) continue;
    var t = norm(b.textContent);
    if (/^[0-9]$/.test(t)) keys[t] = b;
    else if (!t && b.querySelector('svg')) keys['<'] = b;
  }
  for (var k = 0; k < 10; k++) if (!keys[String(k)]) return null;
  return keys['<'] ? keys : null;
}

function bdNl(form) {
  var l = form.querySelector('label[for=day]');
  return !l || /dag/i.test(l.textContent);
}

var BD_NL = { ph: ['dd', 'mm', 'jj'], months: ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'],
  more: '(of typ verder voor 19.. / 20..)', invalid: 'Deze datum bestaat niet', future: 'Deze datum ligt in de toekomst',
  last: 'Typ het laatste cijfer van het jaar', example: 'Bijvoorbeeld 12 03 85 of 12 03 1985' };
var BD_EN = { ph: ['dd', 'mm', 'yy'], months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  more: '(or keep typing for 19.. / 20..)', invalid: 'This date does not exist', future: 'This date is in the future',
  last: 'Type the last digit of the year', example: 'For example 12 03 85 or 12 03 1985' };
/** Kiosk language (extra flag) first; otherwise the site's own language, read from its "Dag"/"Day" label. */
function bdStrings(form) { return window.__akBd || (bdNl(form) ? BD_NL : BD_EN); }
/** Language switch while the birthday screen is open: redraw the hints. */
function bdRelabel() { if (bd.form && bd.row && document.contains(bd.form)) bdRender(); }

function bdYear() {
  var y = bd.y;
  if (y.length === 2) {
    var cut = new Date().getFullYear() % 100;
    var n = parseInt(y, 10);
    return (n <= cut ? 2000 : 1900) + n;
  }
  if (y.length === 4) return parseInt(y, 10);
  return 0;
}

/** {state: 'empty'|'partial'|'invalid'|'future'|'ok', date} */
function bdEval() {
  if (!bd.d && !bd.m && !bd.y) return { state: 'empty' };
  if (bd.d.length < 2 || bd.m.length < 2) return { state: 'partial' };
  var year = bdYear();
  if (!year) return { state: 'partial' };
  var d = parseInt(bd.d, 10), m = parseInt(bd.m, 10);
  var dt = new Date(year, m - 1, d);
  if (m < 1 || m > 12 || d < 1 || dt.getFullYear() !== year || dt.getMonth() !== m - 1 || dt.getDate() !== d) return { state: 'invalid' };
  if (dt.getTime() > Date.now()) return { state: 'future' };
  return { state: 'ok', date: dt, year: year };
}

/** A 2-digit year that starts with 19/20 may still become a 4-digit year. */
function bdYearOpen() { return bd.y.length === 2 && (bd.y === '19' || bd.y === '20'); }

function bdType(k) {
  if (k === '<') {
    if (bd.y) bd.y = bd.y.slice(0, -1);
    else if (bd.m) bd.m = bd.m.slice(0, -1);
    else bd.d = bd.d.slice(0, -1);
    return;
  }
  if (bd.d.length < 2) {
    if (!bd.d && k > '3') bd.d = '0' + k;
    else if (bd.d === '3' && k > '1') return;
    else if (bd.d === '0' && k === '0') return;
    else bd.d += k;
  } else if (bd.m.length < 2) {
    if (!bd.m && k > '1') bd.m = '0' + k;
    else if (bd.m === '1' && k > '2') return;
    else if (bd.m === '0' && k === '0') return;
    else bd.m += k;
  } else if (bd.y.length < 2) {
    bd.y += k;
  } else if (bd.y.length === 2 && bdYearOpen()) {
    bd.y += k;
  } else if (bd.y.length === 3) {
    bd.y += k;
  }
}

function bdRender() {
  var L = bdStrings(bd.form);
  var cells = bd.row.querySelectorAll('input');
  var vals = [bd.d, bd.m, bd.y];
  var active = bd.d.length < 2 ? 0 : bd.m.length < 2 ? 1 : 2;
  for (var i = 0; i < 3; i++) {
    cells[i].value = vals[i];
    cells[i].placeholder = L.ph[i];
    if (i === active) cells[i].setAttribute('data-active', ''); else cells[i].removeAttribute('data-active');
  }
  var r = bdEval(), msg = '', cls = '';
  if (r.state === 'ok') {
    msg = r.date.getDate() + ' ' + L.months[r.date.getMonth()] + ' ' + r.year;
    if (bdYearOpen()) msg += '  ' + L.more;
    cls = 'ok';
  } else if (r.state === 'invalid') { msg = L.invalid; cls = 'err'; }
  else if (r.state === 'future') { msg = L.future; cls = 'err'; }
  else if (bd.y.length === 3) { msg = L.last; }
  else { msg = L.example; }
  bd.preview.textContent = msg;
  bd.preview.className = 'ak-bd-preview ' + cls;
  bdSyncSoon(r);
}

/** Feedback is local and immediate; the site (Blazor) is only updated once the patient pauses,
    and a year of "19"/"20" gets extra time because a 4-digit year is probably on its way.
    Replaying keys into Blazor costs a render per key, which slows typing on old tablets. */
function bdSyncSoon(r) {
  clearTimeout(bd.syncTimer);
  var want = r.state === 'ok' ? bd.d + bd.m + String(r.year) : '';
  if (want === bd.synced) return;
  bd.gen++;
  bd.syncTimer = setTimeout(function () { bdSync(r); }, r.state === 'ok' && bdYearOpen() ? 1200 : 250);
}

/** Digits the site's own fields currently hold, e.g. "1203198". */
function bdSiteDigits() {
  var s = '';
  ['day', 'month', 'year'].forEach(function (id) { var el = document.getElementById(id); if (el) s += el.value; });
  return s.replace(/\D/g, '');
}

/** Bring the site's own state in line: full date when valid, otherwise empty.
    One key at a time, waiting for Blazor to render each one (fast clicks get lost). */
function bdSync(r) {
  var want = r.state === 'ok' ? bd.d + bd.m + String(r.year) : '';
  if (want === bd.synced) return;
  bd.synced = want;
  var my = ++bd.gen, tries = 0;
  (function step() {
    if (my !== bd.gen || !bd.form || !document.body.contains(bd.form)) return;
    var have = bdSiteDigits();
    if (have === want) return;
    if (++tries > 60) { bdFail(); return; }
    var keys = bdKeypad(bd.form);
    if (!keys) { bdFail(); return; }
    var k = want.indexOf(have) === 0 ? want.charAt(have.length) : '<';
    bd.replaying = true;
    try { keys[k].click(); } catch (e) {} finally { bd.replaying = false; }
    var waited = 0;
    (function wait() {
      if (my !== bd.gen) return;
      if (bdSiteDigits() !== have || waited >= 400) step();
      else { waited += 20; setTimeout(wait, 20); }
    })();
  })();
}
function bdFail() {
  bd.failed = true;
  try { if (bd.row) bd.row.remove(); } catch (e) {}
  try { if (bd.siteRow) bd.siteRow.style.display = ''; } catch (e) {}
  bd.row = null;
}

window.addEventListener('click', function (e) {
  if (bd.replaying || bd.failed || !bd.row || !bd.form) return;
  try {
    var b = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!b || !bd.form.contains(b)) return;
    if (b.getAttribute('type') === 'submit') {
      // The site may still hold the previous date while our keys are being replayed.
      if (bdSiteDigits() !== bd.synced || !bd.synced) { e.preventDefault(); e.stopImmediatePropagation(); }
      return;
    }
    var keys = bdKeypad(bd.form);
    if (!keys) return;
    var k = null;
    for (var key in keys) if (keys[key] === b) k = key;
    if (k === null) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    bdType(k);
    bdRender();
  } catch (x) { bdFail(); }
}, true);

function birthdayHook() {
  if (!cfg.smartBirthday) return;
  try {
    if (!bdIsPage()) { bd.form = null; bd.failed = false; return; }
    if (bd.failed) return;
    var day = document.getElementById('day'), month = document.getElementById('month'), year = document.getElementById('year');
    if (!day || !month || !year) return;
    var form = day.closest('form');
    if (!form || !bdKeypad(form)) return;
    var siteRow = day.parentNode && day.parentNode.parentNode;
    if (!siteRow || !siteRow.contains(month) || !siteRow.contains(year)) return;
    if (bd.form === form && bd.row && form.contains(bd.row)) {
      if (siteRow.style.display !== 'none') siteRow.style.display = 'none';
      return;
    }
    // New screen: start from whatever the site already holds (e.g. after "Terug").
    bd.form = form; bd.gen++; clearTimeout(bd.syncTimer);
    bd.d = /^\d\d$/.test(day.value) ? day.value : '';
    bd.m = bd.d && /^\d\d$/.test(month.value) ? month.value : '';
    bd.y = bd.m && /^\d{4}$/.test(year.value) ? year.value : '';
    bd.synced = bd.y ? bd.d + bd.m + bd.y : '';
    if (!bd.y && (day.value || month.value || year.value)) bd.synced = '?';
    if (!document.getElementById('ak-bd-style')) {
      var st = document.createElement('style');
      st.id = 'ak-bd-style';
      st.textContent = '#ak-bd .ak-bd-preview{margin:.75rem 0 0;min-height:1.5em;text-align:center;font-size:1.05rem;color:#6b7280}' +
        '#ak-bd .ak-bd-preview.ok{color:#047857;font-weight:600;font-size:1.25rem}' +
        '#ak-bd .ak-bd-preview.err{color:#b91c1c;font-weight:600}';
      (document.head || document.documentElement).appendChild(st);
    }
    var row = document.createElement('div');
    row.id = 'ak-bd';
    var grid = document.createElement('div');
    grid.className = siteRow.className;
    var labels = siteRow.querySelectorAll('label');
    [day, month, year].forEach(function (src, i) {
      var cell = document.createElement('div');
      cell.className = src.parentNode.className;
      var lab = document.createElement('label');
      lab.className = labels[i] ? labels[i].className : '';
      lab.textContent = labels[i] ? labels[i].textContent : '';
      var inp = document.createElement('input');
      inp.className = src.className;
      inp.readOnly = true;
      inp.setAttribute('inputmode', 'none');
      inp.tabIndex = -1;
      cell.appendChild(lab); cell.appendChild(inp);
      grid.appendChild(cell);
    });
    var preview = document.createElement('p');
    row.appendChild(grid);
    row.appendChild(preview);
    siteRow.parentNode.insertBefore(row, siteRow);
    siteRow.style.display = 'none';
    bd.row = row; bd.preview = preview; bd.siteRow = siteRow;
    bdRender();
  } catch (e) { bdFail(); }
}
