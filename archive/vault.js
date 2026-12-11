/* Вход и расшифровка.
   Всё личное (тексты, фото, песни) лежит на сайте только в зашифрованном виде:
   vault.bin (тексты и настройки) и папка a/ (картинки и звук). Шифр AES-256-GCM,
   ключ получается из пароля (PBKDF2, 600 000 кругов). Пароль нигде не хранится
   и не отправляется: расшифровка идёт прямо в браузере. Без пароля файлы бесполезны.
   Дальше vault.js подгружает app.js, game.js и puzzle.js, когда данные уже расшифрованы. */
(function () {
  "use strict";

  var V = "mxipsnti";                       // версия для сброса кеша (подставляет tools/build.js)
  var KEYSTORE = "archive_key";          // ключ живёт в sessionStorage до закрытия вкладки
  var $ = function (id) { return document.getElementById(id); };
  var enc = new TextEncoder(), dec = new TextDecoder();

  function norm(s) { return String(s || "").trim().toLowerCase().normalize("NFC"); }
  function toB64(buf) { var s = "", b = new Uint8Array(buf); for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s); }
  function fromB64(t) { var s = atob(t), b = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }

  function getBytes(url) {
    return fetch(url, { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error("net");
      return r.arrayBuffer();
    });
  }
  var vaultReq = null;                   // начинаем качать vault.bin сразу, пока человек вводит пароль
  function vaultBytes() {
    if (!vaultReq) vaultReq = getBytes("vault.bin").catch(function (e) { vaultReq = null; throw e; });
    return vaultReq;
  }

  function keyFromPassword(pass, salt, iter) {
    return crypto.subtle.importKey("raw", enc.encode(norm(pass)), "PBKDF2", false, ["deriveKey"]).then(function (base) {
      return crypto.subtle.deriveKey({ name: "PBKDF2", salt: salt, iterations: iter, hash: "SHA-256" },
        base, { name: "AES-GCM", length: 256 }, true, ["decrypt"]);
    });
  }
  function aesDecrypt(key, iv, data) { return crypto.subtle.decrypt({ name: "AES-GCM", iv: iv }, key, data); }

  function setBusy(on, text) {
    var btn = $("gateForm").querySelector("button");
    btn.disabled = on;
    btn.textContent = on ? (text || "Открываем…") : "Войти";
    $("gatePass").disabled = on;
  }
  function showError(text) {
    var e = $("gateError");
    e.textContent = text; e.hidden = false;
    var card = $("gateForm");
    card.classList.remove("shake"); void card.offsetWidth; card.classList.add("shake");
  }
  function loadScript(src) {
    return new Promise(function (ok, fail) {
      var s = document.createElement("script");
      s.src = src + "?v=" + V; s.onload = ok; s.onerror = function () { fail(new Error("net")); };
      document.head.appendChild(s);
    });
  }

  /* Открывает сайт. creds = { pass } при вводе пароля или { rawKey } для запомненного входа. */
  function open(creds, withSound) {
    return vaultBytes().then(function (buf) {
      var head = new DataView(buf, 0, 4), iter = head.getUint32(0);
      var salt = new Uint8Array(buf, 4, 16), iv = new Uint8Array(buf, 20, 12), body = buf.slice(32);
      var keyP = creds.rawKey
        ? crypto.subtle.importKey("raw", creds.rawKey, "AES-GCM", true, ["decrypt"])
        : keyFromPassword(creds.pass, salt, iter);
      return keyP.then(function (key) {
        return aesDecrypt(key, iv, body).then(function (plain) {
          return { key: key, vault: JSON.parse(dec.decode(plain)) };
        });
      }).catch(function (e) { var err = new Error("pass"); err.cause = e; throw err; });   // не расшифровалось = не тот пароль
    }).then(function (r) {
      var files = r.vault.files, paths = Object.keys(files), done = 0, code = r.vault.code;
      setBusy(true, "Открываем… 0/" + paths.length);
      return Promise.all(paths.map(function (p) {
        return getBytes(files[p].f).then(function (b) {
          return aesDecrypt(r.key, new Uint8Array(b, 0, 12), b.slice(12));
        }).then(function (plain) {
          var url = URL.createObjectURL(new Blob([plain], { type: files[p].t }));
          setBusy(true, "Открываем… " + (++done) + "/" + paths.length);
          return [p, url];
        });
      })).then(function (pairs) {
        pairs.forEach(function (pr) { code = code.split(pr[0]).join(pr[1]); });   // пути из data.js заменяем на адреса расшифрованных файлов
        return crypto.subtle.exportKey("raw", r.key).then(function (raw) {
          try { sessionStorage.setItem(KEYSTORE, toB64(raw)); } catch (e) {}
          var s = document.createElement("script");
          s.textContent = code;                        // data.js: объявляет SITE, PEOPLE, SEASONS и остальное
          document.head.appendChild(s);
          return loadScript("app.js");
        });
      });
    }).then(function () { return loadScript("game.js"); })
      .then(function () { return loadScript("puzzle.js"); })
      .then(function () { window.ArchiveStart({ music: !!withSound }); });
  }

  function fail(err) {
    setBusy(false);
    if (err && err.message === "pass") { showError("Не тот пароль, попробуй ещё раз."); $("gatePass").select(); }
    else showError("Не получилось загрузить. Проверь интернет и попробуй ещё раз.");
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (!window.crypto || !crypto.subtle) {
      showError("Этот браузер не умеет расшифровку. Открой ссылку в Chrome или Safari.");
      $("gateForm").querySelector("button").disabled = true;
      return;
    }
    vaultBytes().catch(function () {});
    $("gateForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var pass = $("gatePass").value;
      if (!norm(pass)) return;
      $("gateError").hidden = true;
      // Звук разрешён только по нажатию: создаём аудио-контекст прямо здесь, до расшифровки
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC && !window.__ac) window.__ac = new AC();
        if (window.__ac && window.__ac.resume) window.__ac.resume();
      } catch (err) {}
      setBusy(true);
      open({ pass: pass }, true).catch(fail);
    });
    // Запомненный вход: ключ из этой вкладки, пароль заново вводить не нужно
    var saved = null;
    try { saved = sessionStorage.getItem(KEYSTORE); } catch (e) {}
    if (saved) {
      setBusy(true);
      open({ rawKey: fromB64(saved) }, false).catch(function (err) {
        try { sessionStorage.removeItem(KEYSTORE); } catch (e) {}
        setBusy(false);
        if (!err || err.message !== "pass") fail(err);
      });
    }
  });
})();
