"use strict";
// Controle van de bouwuitvoer (gen/): node chrome-extensie/test/gen.test.js  (na bouw.ps1)
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const gen = path.join(__dirname, "..", "gen");
const files = JSON.parse(fs.readFileSync(path.join(gen, "files.json"), "utf8"));
const { buildPageCfg, buildPageScript } = require("../../docs/qr/kiosk/pagecfg.js");
const bundled = require(path.join(gen, "pagecfg.js"));
assert.deepStrictEqual(Object.keys(files).sort(), ["base", "brand", "fit", "talen", "theme"]);
const c = { url: "https://praktijk.example/", profile: "blazor-aanmelden", style: "modern", languages: ["de"], birthday: true };
const cfg = bundled.buildPageCfg(c, files);
assert(cfg && cfg.site && cfg.langs.length === 1 && cfg.css.length > 1000);
assert.strictEqual(bundled.buildPageCfg({ original: true }, files), null);
// page.js = enhancer + birthday met window.__akCfg: moet als script parseren en uitvoeren op een lege pagina
const src = fs.readFileSync(path.join(gen, "page.js"), "utf8");
assert(!src.includes("__CFG__") && !src.includes("__BIRTHDAY__") && src.includes("window.__akCfg"));
new vm.Script(src);
for (const f of ["jsQR.js", "pagecfg.js"]) new vm.Script(fs.readFileSync(path.join(gen, f), "utf8"));
// zelfde uitkomst als de generator: cfg-object in enhancer.js = buildPageScript
const gScript = buildPageScript(c, Object.assign({}, files, { enhancer: fs.readFileSync(path.join(__dirname, "../../docs/qr/kiosk/enhancer.js"), "utf8"), birthday: fs.readFileSync(path.join(__dirname, "../../docs/qr/kiosk/birthday.js"), "utf8") }));
assert(gScript.includes(JSON.stringify(cfg).replace(/<\//g, "<\\/")));
// hideSite: de verberg-lijst gaat door naar de paginaconfig (gefilterd, vaste volgorde), standaard leeg, uit zonder siteprofiel
assert.deepStrictEqual(cfg.hideSite, []);
assert.deepStrictEqual(bundled.buildPageCfg(Object.assign({}, c, { hideSite: ["contact", "qr", "bogus", "room"] }), files).hideSite, ["qr", "room", "contact"]);
assert.deepStrictEqual(buildPageCfg(Object.assign({}, c, { hideSite: ["qr"] }), files).hideSite, ["qr"]);
assert.deepStrictEqual(buildPageCfg(Object.assign({}, c, { hideSite: "qr" }), files).hideSite, []);
assert.deepStrictEqual(buildPageCfg(Object.assign({}, c, { profile: "geen", hideSite: ["qr"] }), files).hideSite, []);
assert(buildPageScript(Object.assign({}, c, { hideSite: ["time"] }), Object.assign({}, files, { enhancer: "var c = __CFG__;/*__BIRTHDAY__*/", birthday: "" })).includes('"hideSite":["time"]'));
console.log("gen.test.js: alles goed");
