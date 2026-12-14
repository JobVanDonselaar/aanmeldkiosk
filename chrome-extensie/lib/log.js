"use strict";
/*
 * Logboek van herstelacties (zoals RecoveryLog.kt): ringbuffer van 300 regels, hooguit ±64 KB, in
 * chrome.storage.local onder de sleutel "log" (array van { t: epoch ms, m: tekst }).
 * Alle contexten (service worker, beheerpagina's) schrijven via AK.log.add; schrijven is serieel
 * zodat gelijktijdige aanroepen elkaar niet overschrijven.
 */
(function (root) {
  const AK = root.AK = root.AK || {};
  const KEEP_LINES = 300, MAX_CHARS = 64 * 1024, MAX_LINE = 400;
  let chain = Promise.resolve();
  const mem = [];
  const hasChrome = () => typeof chrome !== "undefined" && chrome.storage && chrome.storage.local;
  async function get() { return hasChrome() ? ((await chrome.storage.local.get("log")).log || []) : mem.slice(); }
  async function put(a) { if (hasChrome()) await chrome.storage.local.set({ log: a }); else { mem.length = 0; mem.push(...a); } }
  const two = n => String(n).padStart(2, "0");
  function stamp(t) { const d = new Date(t); return d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()) + " " + two(d.getHours()) + ":" + two(d.getMinutes()) + ":" + two(d.getSeconds()); }

  /** Voegt een regel toe (wacht tot hij is opgeslagen). */
  function add(message) {
    const entry = { t: Date.now(), m: String(message).replace(/\s+/g, " ").slice(0, MAX_LINE) };
    chain = chain.then(async () => {
      let a = await get();
      a.push(entry);
      if (a.length > KEEP_LINES) a = a.slice(-KEEP_LINES);
      while (a.length > 1 && JSON.stringify(a).length > MAX_CHARS) a.shift();
      await put(a);
    }).catch(() => {});
    return chain;
  }
  /** Tekst, nieuwste bovenaan (voor tonen en kopiëren in beheer). */
  async function read() { await chain; return (await get()).slice().reverse().map(e => stamp(e.t) + "  " + e.m).join("\n"); }
  async function clear() { chain = chain.then(() => put([])).catch(() => {}); return chain; }

  AK.log = { add, read, clear, KEEP_LINES };
  if (typeof module === "object" && module && module.exports) module.exports = AK;
})(typeof globalThis !== "undefined" ? globalThis : self);
