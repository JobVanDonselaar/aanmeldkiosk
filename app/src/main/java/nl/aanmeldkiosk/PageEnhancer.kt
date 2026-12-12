package nl.aanmeldkiosk

import android.content.Context
import org.json.JSONObject

/**
 * Builds the script injected into every page:
 *  - keyboard helper (all pages, including the Microsoft login): keeps the focused field in
 *    view while the soft keyboard is open and closes the keyboard on a tap outside a field;
 *  - only on the kiosk site's own origin: theme CSS ("Verbeterde weergave"), custom CSS and
 *    text replacements, re-applied after each Blazor render; plus a "Kiosk-instellingen"
 *    button in the site's own hidden admin page (/Maintenance/Info).
 * All settings are passed as JSON data, never as code.
 */
object PageEnhancer {
    fun build(ctx: Context, prefs: KioskPrefs): String {
        val css = StringBuilder()
        val look = DeviceCaps.look(ctx, prefs)
        val site = prefs.siteAdjustments
        if (site && prefs.enhancedLook) {
            css.append(asset(ctx, "theme/base.css")).append('\n')
            css.append(asset(ctx, "theme/${look.style}.css")).append('\n')
        }
        val premium = site && prefs.enhancedLook && look.style == "premium"
        // Theme on + "praktijk volgen" off: the kiosk's own blue palette wins over the site's inline colours.
        if (site && prefs.enhancedLook && !prefs.practiceBrand) css.append(STANDARD_BRAND_CSS).append('\n')
        if (prefs.customCss.isNotBlank()) css.append(prefs.customCss).append('\n')

        val exact = JSONObject()
        val prefixes = JSONObject()
        val welcomeTexts = JSONObject()
        // English first, so for a text that is identical in both languages the Dutch setting wins.
        for ((lang, named, list) in listOf(
            Triple("en", prefs.namedTextsEn, prefs.textReplacementsEn),
            Triple("nl", prefs.namedTexts, prefs.textReplacements),
        )) {
            SiteTexts.ENTRIES.forEach { e ->
                val v = named[e.key] ?: return@forEach
                if (e.nlOnly && lang == "en") return@forEach
                val orig = SiteTexts.original(e, lang)
                if (e.key == "welcome") welcomeTexts.put(orig, v)
                else if (e.prefix) prefixes.put(orig, v) else {
                    // The site is not consistent about a closing full stop; match both forms.
                    exact.put(orig, v)
                    exact.put(if (orig.endsWith(".")) orig.dropLast(1) else "$orig.", v)
                }
            }
            SiteTexts.parseReplacements(list).forEach { (k, v) -> exact.put(k, v) }
        }

        if (!site) { exact.keys().asSequence().toList().forEach { exact.remove(it) }; prefixes.keys().asSequence().toList().forEach { prefixes.remove(it) } }
        val cfg = JSONObject()
            .put("origin", KioskPrefs.originOf(prefs.url) ?: "")
            .put("site", site)
            .put("css", css.toString())
            .put("exact", exact)
            .put("prefix", prefixes)
            .put("welcome", if (!site) JSONObject.NULL else JSONObject()
                .put("keys", org.json.JSONArray(SiteTexts.ENTRIES.first { it.key == "welcome" }.let { listOf(it.original, it.en) }))
                .put("text", welcomeTexts)
                .put("name", prefs.welcomeNameMode)
                .put("nameText", prefs.welcomeNameText)
                .put("nameTextEn", prefs.namedTextsEn[Languages.NAME] ?: prefs.welcomeNameText)
                .put("loc", prefs.welcomeLocationMode)
                .put("locText", prefs.welcomeLocationText)
                .put("locTextEn", prefs.namedTextsEn[Languages.LOCATION] ?: prefs.welcomeLocationText))
            .put("langs", if (site) Languages.pageData(ctx, prefs) else org.json.JSONArray())
            .put("hideGender", org.json.JSONArray(if (site) prefs.hiddenGenders.toList() else emptyList()))
            .put("smartBirthday", site && prefs.smartBirthday)
            .put("fit", site && prefs.fitToScreen)
            .put("brand", site && prefs.enhancedLook && prefs.practiceBrand)
            .put("lite", premium && look.lite)
            .put("measure", premium && !look.lite && prefs.premiumVariant == "auto")
            .put("deco", deco(prefs, site && prefs.enhancedLook, look.style))
        val birthday = if (site && prefs.smartBirthday) asset(ctx, "birthday.js") else "function birthdayHook() {} function bdRelabel() {}"
        return TEMPLATE.replace("__CFG__", cfg.toString().replace("</", "<\\/"))
            .replace("/*__BIRTHDAY__*/", birthday)
    }

    /** Layout (sizes, vertical position) and background as classes + CSS variables on <html>; see base.css. */
    private fun deco(prefs: KioskPrefs, themed: Boolean, style: String): JSONObject {
        val cls = org.json.JSONArray()
        val vars = JSONObject()
        if (themed) {
            val sizes = listOf("--ak-tile-s" to prefs.layoutTile, "--ak-logo-s" to prefs.layoutLogo, "--ak-btn-s" to prefs.layoutButtons)
            if (sizes.any { it.second != 100 }) {
                cls.put("ak-lay")
                sizes.forEach { (k, v) -> vars.put(k, "%.2f".format(java.util.Locale.ROOT, v / 100.0)) }
            }
            if (prefs.layoutValign != "center") cls.put("ak-va-${prefs.layoutValign}")
            if (style != "contrast") {
                when (val c = prefs.bgColor) {
                    "" -> {}
                    "brand" -> cls.put("ak-bgc").put("ak-bgc-brand")
                    else -> { cls.put("ak-bgc"); vars.put("--ak-bg", c) }
                }
                if (prefs.bgPattern != "none") cls.put("ak-bgp").put("ak-bgp-${prefs.bgPattern}")
            }
        }
        return JSONObject().put("cls", cls).put("vars", vars)
    }

    private fun asset(ctx: Context, name: String): String = try {
        ctx.assets.open(name).bufferedReader().use { it.readText() }
    } catch (_: Exception) {
        ""
    }

    private val STANDARD_PALETTE = listOf(
        "0" to "#FFFFFF", "50" to "#E2F3FE", "100" to "#C7E8FD", "200" to "#8FD1FB", "300" to "#52B8F7",
        "400" to "#16A2F3", "500" to "#0A81C4", "600" to "#08679D", "700" to "#064C74", "800" to "#04344F",
        "900" to "#022033", "950" to "#011420", "1000" to "#000000",
    )
    private val STANDARD_BRAND_CSS = ":root{" + STANDARD_PALETTE.joinToString("") { (k, v) -> "--brand-$k:$v !important;" } +
        "}\n#app img[alt=\"logo\" i]{display:none !important}"

    /** Reads the practice logo and main colour the site keeps in localStorage (null when absent). */
    const val PRACTICE_BRAND_JS = "(function(){function g(k){try{var v=JSON.parse(localStorage.getItem(k)||'null');" +
        "if(typeof v==='string'&&/^[\\[{]/.test(v))v=JSON.parse(v);return v}catch(e){return null}}" +
        "var c=g('Colors'),l=g('Logo');return JSON.stringify({color:c&&c['500']||'',logo:typeof l==='string'?l:''})})()"

    private val TEMPLATE = """
(function () {
  if (window.__aanmeldkioskEnhancer) return;
  window.__aanmeldkioskEnhancer = true;
  var cfg = __CFG__;

  // ---- keyboard
  var NON_TEXT = ['button','submit','reset','checkbox','radio','range','color','file','image','hidden'];
  function isTextField(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.isContentEditable) return true;
    var tag = el.tagName;
    if (tag === 'TEXTAREA') return !el.readOnly;
    if (tag !== 'INPUT') return false;
    if (el.readOnly || el.disabled || (el.getAttribute('inputmode') || '') === 'none') return false;
    return NON_TEXT.indexOf((el.type || 'text').toLowerCase()) < 0;
  }
  function reveal() {
    var el = document.activeElement;
    if (!isTextField(el)) return;
    try { el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' }); }
    catch (e) { try { el.scrollIntoView(false); } catch (e2) {} }
  }
  var revealTimer = 0;
  function revealSoon() { clearTimeout(revealTimer); revealTimer = setTimeout(reveal, 350); }
  document.addEventListener('focusin', function (e) { if (isTextField(e.target)) revealSoon(); }, true);
  window.addEventListener('resize', revealSoon);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', revealSoon);
  var KEEP = 'input,textarea,select,label,button,a,[contenteditable],[role=option],[role=menuitem],[role=listbox],[role=menu],[role=combobox]';
  document.addEventListener('touchstart', function (e) {
    var active = document.activeElement;
    if (!isTextField(active)) return;
    var t = e.target;
    if (t === active || (t && t.closest && t.closest(KEEP))) return;
    setTimeout(function () { if (document.activeElement === active) active.blur(); }, 0);
  }, { capture: true, passive: true });

  // ---- site-only: theme, custom CSS, texts
  if (!cfg.origin || location.origin !== cfg.origin) return;
  // Site profile "geen": only the admin's own CSS, nothing site-specific.
  if (!cfg.site) {
    if (cfg.css) {
      var own = function () {
        if (document.getElementById('ak-theme')) return;
        var h = document.head || document.documentElement; if (!h) return;
        var s = document.createElement('style'); s.id = 'ak-theme'; s.textContent = cfg.css; h.appendChild(s);
      };
      own(); document.addEventListener('DOMContentLoaded', own);
    }
    return;
  }
  var baseExact = {}, basePrefixes = [], produced = {};
  // Practice colours straight away, so the start screen doesn't flash the default blue before
  // the site sets them itself (same --brand-* variables, same source).
  if (cfg.brand) try {
    var bc = JSON.parse(localStorage.getItem('Colors') || 'null');
    if (typeof bc === 'string') bc = JSON.parse(bc);
    var rs = document.documentElement && document.documentElement.style;
    if (bc && rs) Object.keys(bc).forEach(function (k) {
      if (/^\d+${'$'}/.test(k) && /^#[0-9a-f]{3,8}${'$'}/i.test(bc[k]) && !rs.getPropertyValue('--brand-' + k)) rs.setProperty('--brand-' + k, bc[k]);
    });
  } catch (e) {}
  function norm(s) { return String(s).replace(/\s+/g, ' ').replace(/\s+([?.!,:;])/g, '${'$'}1').trim(); }
  Object.keys(cfg.exact).forEach(function (k) { baseExact[norm(k)] = cfg.exact[k]; });
  Object.keys(cfg.prefix).forEach(function (k) { basePrefixes.push([norm(k), cfg.prefix[k]]); });
  var hasTexts = Object.keys(baseExact).length > 0 || basePrefixes.length > 0;

  // ---- extra kiosk languages: the site stays Dutch, the kiosk translates. Every text node we
  // change remembers the site's value, so switching language (or back) restores the site first.
  var LANGS = cfg.langs || [], cur = null, touched = [], dirEls = [], selfClick = false;
  function compilePattern(nl, v) {
    var order = [];
    var src = norm(nl).replace(/[.*+?^${'$'}{}()|[\]\\]/g, '\\${'$'}&').replace(/\\\{(\d)\\\}/g, function (_, d) { order.push(d); return '(.+?)'; });
    return [new RegExp('^' + src + '${'$'}'), order, v];
  }
  LANGS.forEach(function (L) {
    L.ex = {};
    Object.keys(L.exact).forEach(function (k) { L.ex[norm(k)] = L.exact[k]; });
    L.pats = L.patterns.slice().sort(function (a, b) { return b[0].length - a[0].length; })
      .map(function (p) { return compilePattern(p[0], p[1]); });
  });
  function setNode(n, v) {
    if (n.__akO === undefined) { touched.push(n); n.__akO = n.nodeValue; }
    else if (n.nodeValue !== n.__ak) n.__akO = n.nodeValue;
    n.nodeValue = v; n.__ak = v;
  }
  function markDir(el) {
    if (!cur || cur.dir !== 'rtl' || !el || el.getAttribute('dir')) return;
    el.setAttribute('dir', 'auto'); dirEls.push(el);
  }
  function restoreAll() {
    touched.forEach(function (n) {
      if (n.__akO !== undefined && n.nodeValue === n.__ak) n.nodeValue = n.__akO;
      n.__ak = undefined; n.__akO = undefined;
    });
    dirEls.forEach(function (el) { el.removeAttribute('dir'); });
    touched = []; dirEls = []; produced = {};
  }

  function adminPage() { return /^\/(settings|maintenance|licence)(\/|${'$'})/i.test(location.pathname); }
  function ensureStyle() {
    if (!cfg.css) return;
    var s = document.getElementById('ak-theme');
    if (!s) {
      // At document start there may be no document element yet; run() adds the style later.
      var host = document.head || document.documentElement;
      if (!host) return;
      s = document.createElement('style');
      s.id = 'ak-theme';
      s.textContent = cfg.css;
      host.appendChild(s);
    }
    // The site's own admin pages (settings, maintenance, licence) stay unstyled.
    var off = adminPage();
    if (s.disabled !== off) s.disabled = off;
  }
  function hasTextChild(el) {
    for (var c = el.firstElementChild; c; c = c.nextElementSibling) if (norm(c.textContent)) return true;
    return false;
  }
  function replaceElementText(el, value) {
    var first = null;
    for (var n = el.firstChild; n; n = n.nextSibling) {
      if (n.nodeType !== 3) continue;
      if (!first && n.nodeValue.trim()) first = n; else if (n.nodeValue.trim()) setNode(n, '');
    }
    if (first) { setNode(first, value); produced[norm(value)] = 1; markDir(el); }
  }
  function patternText(t) {
    for (var i = 0; i < cur.pats.length; i++) {
      var p = cur.pats[i], m = p[0].exec(t);
      if (!m) continue;
      var vals = {};
      p[1].forEach(function (d, j) { vals[d] = m[j + 1]; });
      return p[2].replace(/\{(\d)\}/g, function (_, d) { return vals[d] != null ? vals[d] : ''; });
    }
    return null;
  }
  // Site-owned texts we never touch: the location's welcome message and the patient's contact data.
  var PROTECTED = '[data-test-id="message"],[data-test-id="name-0"],[data-test-id="email-0"],[data-test-id="phone-0"]';
  function isProtected(n) {
    var e = n && n.nodeType === 1 ? n : n && n.parentNode;
    try { return !!(e && e.closest && e.closest(PROTECTED)); } catch (x) { return false; }
  }
  function applyTexts(root) {
    if ((!hasTexts && !cur) || !root) return;
    if (touched.length > 400) touched = touched.filter(function (n) { return document.contains(n) || (n.__akO = n.__ak = undefined, false); });
    var exact = cur ? cur.ex : baseExact, prefixes = cur ? [] : basePrefixes;
    var all = root.querySelectorAll ? root.querySelectorAll('h1,h2,h3,h4,p,span,a,button,label,li,div,td,th') : [];
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el.id === 'ak-theme' || hasTextChild(el) || isProtected(el)) continue;
      var t = norm(el.textContent);
      if (t && !produced[t] && Object.prototype.hasOwnProperty.call(exact, t) && t !== norm(exact[t])) replaceElementText(el, exact[t]);
      else if (t && cur && cur.pats.length && !produced[t]) { var pt = patternText(t); if (pt != null && norm(pt) !== t) replaceElementText(el, pt); }
      if (el.placeholder && Object.prototype.hasOwnProperty.call(exact, norm(el.placeholder))) el.placeholder = exact[norm(el.placeholder)];
    }
    if (!prefixes.length) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false), node;
    while ((node = w.nextNode())) {
      if (node.__ak === node.nodeValue || isProtected(node)) continue;
      var v = norm(node.nodeValue);
      for (var p = 0; p < prefixes.length; p++) {
        var key = prefixes[p][0];
        if (v === key || v.indexOf(key + ' ') === 0) {
          var repl = prefixes[p][1];
          setNode(node, node.nodeValue.replace(/^\s*/, '').replace(new RegExp('^' + key.replace(/[.*+?^${'$'}{}()|[\]\\]/g, '\\${'$'}&').replace(/ /g, '\\s+')), function () { return repl; }));
          break;
        }
      }
    }
  }
  // Start screen: <h2>"Welkom bij praktijk" + administration name</h2><p>location</p>.
  // Welcome text, name and location are each kept, replaced or left out. The site's own values
  // are remembered per text node (Blazor writes them; we only overwrite) and reported to the app
  // so the settings screen can show what the site currently displays.
  var W = cfg.welcome, welcomeReported = null;
  function textKids(el) {
    var out = [];
    for (var n = el.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 1 && norm(n.textContent)) return null;
      if (n.nodeType === 3) { if (n.__ak !== n.nodeValue) n.__orig = n.nodeValue; out.push(n); }
    }
    return out;
  }
  function origOf(kids) { return norm(kids.map(function (n) { return n.__orig != null ? n.__orig : n.nodeValue; }).join('')); }
  function writeKids(kids, value) {
    var cur = norm(kids.map(function (n) { return n.nodeValue; }).join(''));
    if (cur === norm(value) || !kids.length) return;
    var target = kids.filter(function (n) { return norm(n.__orig != null ? n.__orig : n.nodeValue); })[0] || kids[0];
    kids.forEach(function (n) { setNode(n, n === target ? value : ''); });
    markDir(target.parentNode);
  }
  function welcomeHook() {
    if (!W) return;
    try {
      var app = document.getElementById('app'); if (!app) return;
      var hs = app.querySelectorAll('h1,h2'), h = null, kids = null, full = '', key = '';
      for (var i = 0; i < hs.length && !h; i++) {
        var k = textKids(hs[i]); if (!k) continue;
        var o = origOf(k);
        for (var j = 0; j < W.keys.length; j++) {
          var wk = norm(W.keys[j]);
          if (o === wk || o.indexOf(wk + ' ') === 0) { h = hs[i]; kids = k; full = o; key = wk; break; }
        }
      }
      if (!h) return;
      welcomeAt = cleanPath();
      var name = full.slice(key.length).trim();
      var own = null, isEn = W.keys.length > 1 && key === norm(W.keys[1]);
      if (cur) own = cur.welcome;
      else Object.keys(W.text).forEach(function (k2) { if (norm(k2) === key) own = W.text[k2]; });
      var nameOwn = cur ? cur.nameText : isEn ? W.nameTextEn : W.nameText;
      var locOwn = cur ? cur.locText : isEn ? W.locTextEn : W.locText;
      var nameOut = W.name === 'hide' ? '' : W.name === 'custom' ? nameOwn : name;
      // Keep the site's exact text when nothing changes.
      if (own != null || W.name !== 'show') writeKids(kids, (own != null ? own : key) + (nameOut ? ' ' + nameOut : ''));
      var p = h.nextElementSibling, loc = '';
      if (p && p.tagName === 'P') {
        var pk = textKids(p);
        if (pk) {
          loc = origOf(pk);
          if (W.loc === 'custom' && locOwn) writeKids(pk, locOwn);
          var hide = W.loc === 'hide' || (W.loc === 'custom' && !locOwn);
          if ((p.style.display === 'none') !== hide) p.style.display = hide ? 'none' : '';
        }
      }
      var rep = name + '\u0001' + loc;
      if (rep !== welcomeReported) { welcomeReported = rep; try { KioskBridge.onWelcomeInfo(name, loc); } catch (x) {} }
    } catch (e) {}
  }
  // Site's own hidden admin (long-press top-right → /Maintenance/Info): add a
  // "Kiosk-instellingen" button that opens the kiosk's PIN prompt. Fails silently.
  function siteAdminHook() {
    try {
      var existing = document.getElementById('ak-kiosk-btn');
      var onInfo = /^\/maintenance\/info\/?${'$'}/i.test(location.pathname);
      if (!onInfo) { if (existing) existing.remove(); return; }
      if (existing) return;
      var app = document.getElementById('app');
      var buttons = app ? app.querySelectorAll('button') : [];
      var last = null;
      for (var i = 0; i < buttons.length; i++) {
        if (!buttons[i].closest('header') && norm(buttons[i].textContent)) last = buttons[i];
      }
      if (!last || !last.parentNode) return;
      var b = document.createElement('button');
      b.id = 'ak-kiosk-btn';
      b.type = 'button';
      b.className = last.className;
      b.textContent = 'Kiosk-instellingen';
      b.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        try { KioskBridge.openAdmin(); } catch (x) {}
      });
      last.parentNode.insertBefore(b, last.nextSibling);
    } catch (e) {}
  }
  // Gender screen (/check-in/gender): hide the options the admin switched off. Options are
  // recognised by their original label (remembered before text replacements run); if that
  // would hide everything, nothing is hidden.
  var hideGender = cfg.hideGender || [];
  function genderHook() {
    if (!hideGender.length) return;
    try {
      if (!/^\/check-in\/gender\/?${'$'}/i.test(location.pathname)) return;
      var items = document.querySelectorAll('#app ul li');
      var opts = [];
      for (var i = 0; i < items.length; i++) {
        var li = items[i];
        if (!li.querySelector('button')) continue;
        var key = li.getAttribute('data-ak-gender');
        if (key === null) {
          // Icon first (same in every language), then the label (NL/EN) as fallback.
          var p = li.querySelector('svg path');
          var d = p ? (p.getAttribute('d') || '') : '';
          var txt = norm(li.textContent).toLowerCase().replace(/[^a-z]/g, '');
          key = d.indexOf('M39.699') === 0 ? 'vrouw' : d.indexOf('M40.208') === 0 ? 'nonbinair' : d.indexOf('M45.934') === 0 ? 'man'
            : /^(vrouw|woman|female)${'$'}/.test(txt) ? 'vrouw' : /^non(binair|binary)${'$'}/.test(txt) ? 'nonbinair'
            : /^(man|male)${'$'}/.test(txt) ? 'man' : txt;
          li.setAttribute('data-ak-gender', key);
        }
        opts.push(li);
      }
      var visible = opts.filter(function (li) { return hideGender.indexOf(li.getAttribute('data-ak-gender')) < 0; });
      if (!visible.length || visible.length === opts.length) return;
      opts.forEach(function (li) {
        var hide = visible.indexOf(li) < 0;
        if ((li.style.display === 'none') !== hide) li.style.display = hide ? 'none' : '';
      });
      var ul = opts[0].parentNode;
      var cols = 'repeat(' + visible.length + ', minmax(0, 1fr))';
      if (ul && ul.style.gridTemplateColumns !== cols) {
        ul.style.gridTemplateColumns = cols;
        ul.style.maxWidth = (visible.length * 16) + 'rem';
        ul.style.marginLeft = 'auto'; ul.style.marginRight = 'auto';
      }
    } catch (e) {}
  }
  /*__BIRTHDAY__*/
  // Extra flags next to the site's NL/EN, in the same style. Choosing one makes the site Dutch
  // (its own NL flag) and lets the kiosk translate; the site's flags switch back. After a
  // finished check-in (back on the start screen) or 2 minutes without a touch: Dutch again.
  var ACT = 'flex flex-col font-bold', OFF = 'flex flex-col font-light opacity-50';
  function siteFlag(c) { var i = q('#app header img[alt="' + c + '"]'); return i ? i.closest('button') : null; }
  function realCls(b) { return b.getAttribute('data-ak-cls') || b.className; }
  function siteEnglish() { var en = siteFlag('en'); return !!(en && /font-bold/.test(realCls(en))); }
  function clickSiteNl() {
    var nl = siteFlag('nl');
    if (!nl) return;
    selfClick = true;
    try { nl.click(); } finally { selfClick = false; }
  }
  function setLang(code) {
    var next = null;
    LANGS.forEach(function (L) { if (L.code === code) next = L; });
    if (next === cur) return;
    restoreAll();
    cur = next;
    window.__akBd = cur ? cur.bd : null;
    if (cur && siteEnglish()) clickSiteNl();
    try { document.documentElement.setAttribute('data-ak-lang', cur ? cur.code : ''); } catch (e) {}
    run();
    try { bdRelabel(); } catch (e) {}
  }
  function resetLanguage() {
    if (cur) setLang(null);
    if (siteEnglish()) clickSiteNl();
  }
  var langPath = null, afterResult = false, lastTouch = Date.now();
  document.addEventListener('pointerdown', function () { lastTouch = Date.now(); }, { capture: true, passive: true });
  setInterval(function () {
    if (Date.now() - lastTouch > 120000 && (cur || (LANGS.length && siteEnglish()))) { lastTouch = Date.now(); guard('taal', resetLanguage); }
  }, 15000);
  function langHook() {
    var p = cleanPath();
    if (p !== langPath) {
      langPath = p;
      if (RESULT[p] || p === '/error') afterResult = true;
      else if (p === '' && afterResult) { afterResult = false; if (LANGS.length) resetLanguage(); }
    }
    if (!LANGS.length) return;
    var nlB = siteFlag('nl'), enB = siteFlag('en');
    if (!nlB || !enB || nlB.parentNode !== enB.parentNode) return;
    var box = nlB.parentNode;
    [nlB, enB].forEach(function (b) {
      if (b.__akHooked) return;
      b.__akHooked = true;
      b.addEventListener('click', function () { if (!selfClick && cur) setLang(null); }, true);
    });
    var rn = realCls(nlB), re = realCls(enB);
    var act = /font-bold/.test(rn) ? rn : /font-bold/.test(re) ? re : ACT;
    var off = !/font-bold/.test(rn) ? rn : !/font-bold/.test(re) ? re : OFF;
    var imgCls = (nlB.querySelector('img') || {}).className || 'w-16';
    var total = LANGS.length + 2;
    if (total > 5) { var gap = total > 6 ? '1rem' : '1.5rem'; if (box.style.gap !== gap) box.style.gap = gap; }
    LANGS.forEach(function (L) {
      var b = box.querySelector('button[data-ak-lang="' + L.code + '"]');
      if (!b) {
        b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('data-ak-lang', L.code);
        b.setAttribute('aria-label', L.name);
        var img = document.createElement('img');
        img.className = imgCls; img.alt = L.code; img.src = L.flag;
        if (total > 6) img.style.width = '3.25rem';
        var sp = document.createElement('span');
        sp.className = 'uppercase'; sp.textContent = L.label;
        b.appendChild(img); b.appendChild(sp);
        b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); lastTouch = Date.now(); guard('taal', function () { setLang(L.code); }); }, true);
        box.appendChild(b);
      }
      var want = cur === L ? act : off;
      if (b.className !== want) b.className = want;
      // Same shape as the site's own flags, so the labels line up.
      var si = nlB.querySelector('img'), r = si && si.getBoundingClientRect(), im = b.querySelector('img');
      if (r && r.width > 0 && r.height > 0 && im) {
        var ar = (r.width / r.height).toFixed(3);
        if (im.style.aspectRatio !== ar) { im.style.aspectRatio = ar; im.style.objectFit = 'cover'; }
      }
    });
    [nlB, enB].forEach(function (b) {
      if (cur) {
        if (b.className !== off) { b.setAttribute('data-ak-cls', b.className); b.className = off; }
        else if (!b.hasAttribute('data-ak-cls')) b.setAttribute('data-ak-cls', b.className);
      } else if (b.hasAttribute('data-ak-cls')) { b.className = b.getAttribute('data-ak-cls'); b.removeAttribute('data-ak-cls'); }
    });
  }
  // Safety net after a site update. Once per visit of a known screen (6 s after the route
  // settled, page clearly loaded, no error bar) check the elements our adjustments rely on and
  // report ok/missing; the app switches to the original site only after repeated misses.
  // Errors in our own hooks are caught and reported too: they never break the site.
  var issued = {};
  function issue(msg) {
    msg = String(msg).slice(0, 120);
    if (issued[msg]) return;
    issued[msg] = 1;
    try { KioskBridge.onSiteChanged(msg); } catch (x) {}
  }
  function report(page, ok, detail) { try { KioskBridge.onSiteCheck(page, ok, detail || ''); } catch (x) {} }
  function guard(name, fn) { try { fn(); } catch (e) { issue('script ' + name + ': ' + (e && e.message)); } }
  var checkedPath = null, checkTimer = 0, welcomeAt = null;
  function cleanPath() { return location.pathname.toLowerCase().replace(/\/+${'$'}/, ''); }
  function q(s) { return document.querySelector(s); }
  function pageLoaded() {
    var app = document.getElementById('app');
    if (!app || !norm(app.textContent)) return false;
    var err = document.getElementById('blazor-error-ui');
    if (err && getComputedStyle(err).display !== 'none') return false;
    return !q('#app .loading-progress');
  }
  var RESULT = { '/check-in/checked-in': 1, '/check-in/not-found': 1, '/check-in/too-late': 1, '/check-in/wid': 1 };
  function siteCheck(path) {
    if (path === '') {
      var buttons = !!q('#app a[data-test-id="button-manual"], #app a[data-test-id="button-qr"]');
      if (buttons) return report('start', true);
      // Without check-in buttons the screen may be a closed/message state: only a miss when the
      // welcome heading is there, or when the site's familiar layout is gone altogether.
      if (welcomeAt === '') return report('start', false, 'startscherm: aanmeldknoppen niet gevonden');
      if (!q('#app header') && !q('#app [data-test-id]')) return report('start', false, 'startscherm: opbouw onbekend');
      return;
    }
    if (path === '/check-in/birthday') {
      var ok = !!(document.getElementById('day') && document.getElementById('month') && document.getElementById('year'));
      return report('birthday', ok, ok ? '' : 'geboortedatum: velden Dag/Maand/Jaar niet gevonden');
    }
    if (path === '/check-in/gender') {
      var g = !!q('#app ul li button');
      return report('gender', g, g ? '' : 'geslacht: keuzeknoppen niet gevonden');
    }
    if (RESULT[path]) {
      var r = !!q('#app h1, #app h2, #app [data-test-id="message"]');
      return report('result', r, r ? '' : 'resultaatscherm: kop niet gevonden');
    }
  }
  function expectCheck() {
    var path = cleanPath();
    if (path === checkedPath) return;
    checkedPath = path;
    welcomeAt = null;
    issued = {};
    clearTimeout(checkTimer);
    checkTimer = setTimeout(function () {
      if (cleanPath() !== path) return;
      if (!pageLoaded()) { checkedPath = null; return; }
      guard('controle', function () { siteCheck(path); });
    }, 6000);
  }
  // Recognisable build of the site: the boot configuration's resource hash (once per page load).
  function siteVersion() {
    try {
      if (window.top !== window || !window.fetch) return;
      var u = new URL('_framework/dotnet.js', document.baseURI);
      if (u.origin !== location.origin) u = new URL('/_framework/dotnet.js', location.origin);
      fetch(u.href, { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.text() : ''; })
        .then(function (t) {
          var m = /"resources"\s*:\s*\{\s*"hash"\s*:\s*"([^"]+)"/.exec(t || '');
          if (m) KioskBridge.onSiteVersion(m[1]);
        }).catch(function () {});
    } catch (e) {}
  }
  var pending = false;
  // ---- fit to screen: when a screen is taller or wider than the window (small/720p tablets, portrait,
  // any style), zoom the app down just enough. Reset per route/size, so a screen never stays smaller than needed.
  var fitZoom = 1, fitKey = '', fitTimer = 0;
  function fitLock(on) {
    // The site gives <body> overflow-x: hidden, which makes body itself the scroller once <html>
    // is locked: lock both and measure body.scrollHeight/scrollWidth (they still include clipped overflow).
    var v = on ? 'hidden' : '';
    [document.documentElement, document.body].forEach(function (el) { if (el && el.style.overflow !== v) el.style.overflow = v; });
  }
  function fitNeed() {
    var se = document.scrollingElement || document.documentElement;
    return Math.max(se.scrollHeight, document.body ? document.body.scrollHeight : 0);
  }
  function fitNeedW() {
    var se = document.scrollingElement || document.documentElement;
    return Math.max(se.scrollWidth, document.body ? document.body.scrollWidth : 0);
  }
  function fitOk() { return fitNeed() <= innerHeight + 1 && fitNeedW() <= innerWidth + 2; }
  function fitNow() {
    var app = document.getElementById('app');
    if (!app) return;
    if (!cfg.fit || adminPage()) { if (fitZoom !== 1) { app.style.zoom = ''; fitZoom = 1; } fitLock(false); return; }
    var key = location.pathname + '|' + innerWidth + 'x' + innerHeight;
    if (key !== fitKey) { fitKey = key; if (fitZoom !== 1) { app.style.zoom = ''; fitZoom = 1; } }
    var se = document.scrollingElement || document.documentElement;
    for (var i = 0; i < 4; i++) {
      if (fitOk()) {
        fitLock(true);
        if (se.scrollTop) se.scrollTop = 0;
        if (document.body && document.body.scrollTop) document.body.scrollTop = 0;
        if (se.scrollLeft) se.scrollLeft = 0;
        if (document.body && document.body.scrollLeft) document.body.scrollLeft = 0;
        return;
      }
      if (fitZoom <= 0.5) break;
      // Shrink by whichever of height or width is exceeded the most.
      var f = Math.min((innerHeight - 8) / Math.max(fitNeed(), 1), (innerWidth - 8) / Math.max(fitNeedW(), 1));
      fitZoom = Math.max(0.5, Math.floor(fitZoom * f * 100) / 100);
      app.style.zoom = String(fitZoom);
    }
    // Still too big even at the smallest size: allow scrolling rather than hide anything.
    fitLock(fitOk());
  }
  function fitSoon() { clearTimeout(fitTimer); fitTimer = setTimeout(function () { try { fitNow(); } catch (e) {} }, 120); }
  window.addEventListener('resize', fitSoon);
  // Practice logo inside the card: expose the site's own logo (data URI or URL) as --ak-logo so
  // the theme can show it above the greeting; the separate logo bar is then hidden by CSS.
  var cardLogoSrc = null;
  function logoHook() {
    if (!cfg.brand) return;
    var im = document.querySelector('#app img[alt="logo" i]');
    var src = (im && (im.currentSrc || im.src)) || '';
    if (src === cardLogoSrc) return;
    cardLogoSrc = src;
    var de = document.documentElement;
    if (src) { de.style.setProperty('--ak-logo', 'url(' + JSON.stringify(src) + ')'); de.classList.add('ak-card-logo'); }
    else { de.style.removeProperty('--ak-logo'); de.classList.remove('ak-card-logo'); }
  }
  function run() {
    pending = false;
    guard('controle', expectCheck);
    guard('taal', langHook);
    guard('logo', logoHook);
    guard('geslacht', genderHook);
    guard('geboortedatum', birthdayHook);
    guard('stijl', ensureStyle);
    if (!adminPage()) { guard('teksten', function () { applyTexts(document.body); }); guard('welkom', welcomeHook); }
    guard('beheer', siteAdminHook);
    fitSoon();
  }
  function schedule() { if (!pending) { pending = true; setTimeout(run, 30); } }
  function start() {
    liteClass();
    run();
    try {
      new MutationObserver(function (muts) {
        // Our own birthday preview changes on every key: no need to re-run all hooks for that.
        var own = true;
        for (var i = 0; i < muts.length && own; i++) {
          var t = muts[i].target; if (t && t.nodeType !== 1) t = t.parentNode;
          own = !!(t && t.closest && t.closest('#ak-bd'));
        }
        if (own) return;
        genderHook(); try { birthdayHook(); } catch (e) {} schedule();
      }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    } catch (e) {}
  }
  // Premium: light variant (class) and, in auto mode, a one-off frame-rate check on a visible page.
  function liteClass() {
    var de = document.documentElement; if (!de) return;
    if (cfg.lite) de.classList.add('ak-lite');
    var d = cfg.deco || {};
    (d.cls || []).forEach(function (c) { de.classList.add(c); });
    for (var k in (d.vars || {})) de.style.setProperty(k, d.vars[k]);
  }
  liteClass();
  function measureRender() {
    if (document.visibilityState !== 'visible' || document.documentElement.classList.contains('ak-lite')) return;
    var n = 0, t0 = performance.now();
    function frame() {
      n++;
      var dt = performance.now() - t0;
      if (dt < 2000) { requestAnimationFrame(frame); return; }
      var fps = n * 1000 / dt;
      // Below 5 fps the page was most likely paused (screen off), not slow.
      if (document.visibilityState === 'visible' && fps >= 5 && fps < 30) {
        document.documentElement.classList.add('ak-lite');
        try { KioskBridge.onSlowRender(Math.round(fps)); } catch (e) {}
      }
    }
    requestAnimationFrame(frame);
  }
  if (cfg.measure && window.top === window) setTimeout(measureRender, 12000);
  try { ensureStyle(); } catch (e) {}
  siteVersion();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
""".trimIndent()
}
