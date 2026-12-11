#!/usr/bin/env node
/* Сборка зашифрованного архива.
   Шифрует data.js, images/ и audio/ паролем и кладёт результат рядом с открытыми файлами сайта.

   node tools/build.js encrypt <папка-с-исходниками> <папка-сайта>     (пароль в переменной LINA_PASS)
   node tools/build.js decrypt <папка-сайта> <куда-распаковать>        (достать исходники обратно)

   Подробности: tools/README.txt */
"use strict";
const fs = require("fs"), path = require("path");
const subtle = globalThis.crypto.subtle;
const ITER = 600000;
const PUBLIC = ["index.html", "style.css", "vault.js", "app.js", "game.js", "puzzle.js"];
const MIME = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif",
  m4a: "audio/mp4", mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg" };

const norm = (s) => String(s || "").trim().toLowerCase().normalize("NFC");   // так же, как в vault.js
const rnd = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));
const u8 = (b) => new Uint8Array(b);
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };

async function keyFrom(pass, salt, iter) {
  const base = await subtle.importKey("raw", new TextEncoder().encode(norm(pass)), "PBKDF2", false, ["deriveKey"]);
  return subtle.deriveKey({ name: "PBKDF2", salt, iterations: iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
const seal = async (key, data) => { const iv = rnd(12); return cat(iv, u8(await subtle.encrypt({ name: "AES-GCM", iv }, key, data))); };
const open = async (key, buf) => u8(await subtle.decrypt({ name: "AES-GCM", iv: buf.slice(0, 12) }, key, buf.slice(12)));
const walk = (d) => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]) : [];
const hex = async (buf) => Buffer.from(await subtle.digest("SHA-256", buf)).toString("hex").slice(0, 24);

async function encrypt(src, out, pass) {
  if (!fs.existsSync(path.join(src, "data.js"))) throw new Error("в " + src + " нет data.js");
  const version = Date.now().toString(36);
  for (const n of ["data.js", "images", "audio", "a", "vault.bin"]) fs.rmSync(path.join(out, n), { recursive: true, force: true });   // старые открытые копии убираем
  fs.mkdirSync(path.join(out, "a"), { recursive: true });
  for (const f of PUBLIC) fs.writeFileSync(path.join(out, f), fs.readFileSync(path.join(src, f), "utf8").split("__V__").join(version));

  const salt = rnd(16), key = await keyFrom(pass, salt, ITER);
  const files = {};
  for (const folder of ["images", "audio"]) {
    for (const f of walk(path.join(src, folder))) {
      const rel = path.relative(src, f).split(path.sep).join("/");
      const ct = await seal(key, fs.readFileSync(f));
      const name = "a/" + (await hex(ct)) + ".bin";
      fs.writeFileSync(path.join(out, name), ct);
      files[rel] = { f: name, t: MIME[path.extname(f).slice(1).toLowerCase()] || "application/octet-stream" };
    }
  }
  const plain = new TextEncoder().encode(JSON.stringify({ code: fs.readFileSync(path.join(src, "data.js"), "utf8"), files }));
  const head = Buffer.alloc(4); head.writeUInt32BE(ITER);
  fs.writeFileSync(path.join(out, "vault.bin"), cat(u8(head), salt, await seal(key, plain)));
  console.log("готово: версия " + version + ", файлов зашифровано " + Object.keys(files).length + " + data.js");
}

async function decrypt(site, out, pass) {
  const buf = u8(fs.readFileSync(path.join(site, "vault.bin")));
  const iter = new DataView(buf.buffer, buf.byteOffset, 4).getUint32(0);
  const key = await keyFrom(pass, buf.slice(4, 20), iter);
  const v = JSON.parse(new TextDecoder().decode(await open(key, buf.slice(20))));
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "data.js"), v.code);
  for (const [rel, m] of Object.entries(v.files)) {
    const dest = path.join(out, rel); fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, await open(key, u8(fs.readFileSync(path.join(site, m.f)))));
  }
  console.log("распаковано: data.js и " + Object.keys(v.files).length + " файлов в " + out);
}

(async () => {
  const [mode, a, b] = process.argv.slice(2), pass = process.env.LINA_PASS;
  if (!["encrypt", "decrypt"].includes(mode) || !a || !b || !pass) {
    console.log('Использование: LINA_PASS="пароль" node tools/build.js encrypt|decrypt <откуда> <куда>'); process.exit(1);
  }
  try { await (mode === "encrypt" ? encrypt : decrypt)(a, b, pass); }
  catch (e) { console.error("Ошибка:", e.message || e); process.exit(1); }
})();
