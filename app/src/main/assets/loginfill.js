/* Microsoft sign-in page: pre-fill the configured user name, press "Volgende" once and put the cursor
 * in the password field. Never reads, fills or stores a password; MFA stays with the user. */
(function () {
  "use strict";
  if (window.__akLoginFill) return;
  window.__akLoginFill = true;
  var USER = __AK_LOGIN_USER__;
  if (!USER || !/^login\.microsoftonline\.com$/i.test(location.hostname)) return;

  var USER_SEL = 'input[name="loginfmt"], input[type="email"], input[autocomplete="username"]';
  var PASS_SEL = 'input[name="passwd"], input[type="password"]';
  var NEXT_SEL = '#idSIButton9, input[type="submit"], button[type="submit"]';
  var done = typeof WeakSet === "function" ? new WeakSet() : null;
  var submitted = false;

  function seen(el) {
    if (!done) { if (el.__akSeen) return true; el.__akSeen = true; return false; }
    if (done.has(el)) return true;
    done.add(el);
    return false;
  }
  // Microsoft keeps an off-screen decoy password field (aria-hidden, tabindex -1) on the user name step for
  // password managers; it must not count as "the password step", or the user name is never filled in.
  function visible(el) {
    if (!el || el.disabled || el.readOnly || el.type === "hidden") return false;
    if (el.getAttribute("aria-hidden") === "true" || el.tabIndex < 0 || /\bmoveOffScreen\b/.test(el.className)) return false;
    var r = el.getBoundingClientRect();
    if (r.width < 20 || r.height < 12 || r.right <= 0 || r.bottom <= 0) return false;
    if (r.left >= (window.innerWidth || 1e5) || r.top >= (window.innerHeight || 1e5) + 2000) return false;
    return getComputedStyle(el).visibility !== "hidden";
  }
  function first(sel) {
    var list = document.querySelectorAll(sel);
    for (var i = 0; i < list.length; i++) if (visible(list[i])) return list[i];
    return null;
  }
  // Frameworks (Knockout, React) watch the native value setter plus input/change events.
  function setValue(el, v) {
    var d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
    if (d && d.set) d.set.call(el, v); else el.value = v;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function tick() {
    var pass = first(PASS_SEL);
    if (pass) {
      if (!seen(pass)) { try { pass.focus(); } catch (e) {} }
      return;
    }
    var user = first(USER_SEL);
    if (!user || seen(user)) return;
    if (user.value) return; // already filled (login hint or by hand): leave it alone
    setValue(user, USER);
    try { user.focus(); } catch (e) {}
    if (submitted) return;
    submitted = true;
    setTimeout(function () {
      if (user.value !== USER || !visible(user)) return;
      var next = first(NEXT_SEL);
      if (next) next.click();
    }, 400);
  }

  function start() {
    tick();
    new MutationObserver(tick).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class", "hidden"] });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
