/* Пазлы. Картинки и размеры лежат в data.js (PUZZLES, PUZZLE_CFG). */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  function onReady(fn) { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn); else fn(); }
  function h(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  var CFG = (typeof PUZZLE_CFG !== "undefined" && PUZZLE_CFG) || {};
  var LIST = (typeof PUZZLES !== "undefined" && PUZZLES) || [];
  var SIZES = (CFG.sizes && CFG.sizes.length) ? CFG.sizes : [{ label: "Лёгкий", cols: 3, rows: 3 }];

  var modal, stage, board, ghost, overlay, win;
  var sel = { puz: 0, size: 0 };
  var game = null, timer = 0, zc = 10, img = null;

  /* ---------- Рекорды и время ---------- */
  function bestKey() { return "archive_puzzle_best_" + sel.puz + "_" + sel.size; }
  function readBest() { try { var v = parseInt(localStorage.getItem(bestKey()) || "0", 10); return v > 0 ? v : 0; } catch (e) { return 0; } }
  function writeBest(v) { try { localStorage.setItem(bestKey(), String(v)); } catch (e) {} }
  function fmt(s) { var m = Math.floor(s / 60), r = s % 60; return (m < 10 ? "0" : "") + m + ":" + (r < 10 ? "0" : "") + r; }

  function hud() {
    var b = readBest();
    $("pzProgress").textContent = "Собрано: " + (game ? game.placed : 0) + "/" + (game ? game.total : 0);
    $("pzTime").textContent = "Время: " + fmt(game ? game.secs : 0);
    $("pzBest").textContent = "Рекорд: " + (b ? fmt(b) : "—");
  }
  function stopTimer() { if (timer) { clearInterval(timer); timer = 0; } }
  function startTimer() {
    stopTimer();
    timer = setInterval(function () {
      if (!game || game.over) return;
      game.secs = Math.floor((Date.now() - game.start) / 1000);
      $("pzTime").textContent = "Время: " + fmt(game.secs);
    }, 500);
  }

  /* ---------- Открытие и закрытие ---------- */
  function openPuzzle() {
    modal.hidden = false;
    document.documentElement.classList.add("game-open");
    requestAnimationFrame(showPick);
  }
  function closePuzzle() {
    stopTimer();
    clearPieces();
    game = null;
    modal.hidden = true;
    document.documentElement.classList.remove("game-open");
  }
  function clearPieces() {
    Array.prototype.slice.call(stage.querySelectorAll(".pz-piece")).forEach(function (n) { n.remove(); });
  }

  /* ---------- Экран выбора ---------- */
  function btn(label, cls, fn) {
    var b = h("button", "btn" + (cls ? " " + cls : ""), label);
    b.type = "button";
    b.addEventListener("click", fn);
    return b;
  }
  function showPick() {
    stopTimer();
    clearPieces();
    game = null;
    win.hidden = true;
    stage.classList.remove("done");
    board.style.display = "none";
    hud();
    overlay.innerHTML = "";
    overlay.appendChild(h("h3", "hand", CFG.title || "Пазлы"));
    if (!LIST.length) {
      overlay.appendChild(h("p", null, "Пока нет картинок. Добавь их в data.js (PUZZLES)."));
      overlay.hidden = false;
      return;
    }
    if (sel.puz >= LIST.length) sel.puz = 0;
    if (LIST.length > 1) {
      var picks = h("div", "pz-picks");
      LIST.forEach(function (p, i) {
        var b = h("button", "pz-pick" + (i === sel.puz ? " sel" : ""));
        b.type = "button";
        var im = h("img"); im.src = p.image; im.alt = p.title;
        b.appendChild(im); b.appendChild(h("span", null, p.title));
        b.addEventListener("click", function () { sel.puz = i; showPick(); });
        picks.appendChild(b);
      });
      overlay.appendChild(picks);
    } else {
      var pv = h("img", "pz-preview"); pv.src = LIST[0].image; pv.alt = LIST[0].title;
      overlay.appendChild(pv);
      overlay.appendChild(h("p", "small", LIST[0].title));
    }
    var sizes = h("div", "row");
    SIZES.forEach(function (s, i) {
      sizes.appendChild(btn(s.label + " · " + s.cols + "×" + s.rows, "ghost" + (i === sel.size ? " sel" : ""), function () { sel.size = i; showPick(); }));
    });
    overlay.appendChild(sizes);
    var b = readBest();
    if (b) overlay.appendChild(h("p", "small", "Твой рекорд: " + fmt(b)));
    overlay.appendChild(btn("Начать", "", build));
    overlay.hidden = false;
  }

  /* ---------- Форма кусочка ---------- */
  // Рисует одну сторону кусочка от (x0,y0) до (x1,y1); dir: 0 ровная, 1 выступ наружу, -1 впадина
  function edge(c, x0, y0, x1, y1, dir, base) {
    var dx = x1 - x0, dy = y1 - y0, L = Math.sqrt(dx * dx + dy * dy);
    var ux = dx / L, uy = dy / L, nx = uy, ny = -ux;
    function P(u, v) { return [x0 + ux * u * L + nx * v * base * dir, y0 + uy * u * L + ny * v * base * dir]; }
    function bez(a, b, d) { var p1 = P(a[0], a[1]), p2 = P(b[0], b[1]), p3 = P(d[0], d[1]); c.bezierCurveTo(p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]); }
    if (!dir) { c.lineTo(x1, y1); return; }
    var a = P(0.38, 0); c.lineTo(a[0], a[1]);
    bez([0.38, 0.05], [0.30, 0.10], [0.30, 0.20]);
    bez([0.30, 0.31], [0.42, 0.33], [0.50, 0.33]);
    bez([0.58, 0.33], [0.70, 0.31], [0.70, 0.20]);
    bez([0.70, 0.10], [0.62, 0.05], [0.62, 0]);
    c.lineTo(x1, y1);
  }

  /* ---------- Сборка игры ---------- */
  function build() {
    var puz = LIST[sel.puz];
    overlay.innerHTML = "";
    overlay.appendChild(h("p", null, "Загружаю картинку…"));
    overlay.hidden = false;
    var im = new Image();
    im.onload = function () { img = im; setup(); };
    im.onerror = function () {
      overlay.innerHTML = "";
      overlay.appendChild(h("p", null, "Не получилось загрузить картинку. Проверь интернет и попробуй ещё раз."));
      overlay.appendChild(btn("Назад", "ghost", showPick));
    };
    im.src = puz.image;
  }

  function setup() {
    var sz = SIZES[sel.size] || SIZES[0], cols = sz.cols, rows = sz.rows;
    overlay.hidden = true; win.hidden = true;
    stage.classList.remove("done");
    clearPieces();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var SW = stage.clientWidth, SH = stage.clientHeight;
    var aspect = img.naturalWidth / img.naturalHeight;
    var bw = Math.min(SW - 12, SH * 0.54 * aspect), bh = bw / aspect;
    var bx = (SW - bw) / 2, by = 8;
    board.style.display = "block";
    board.style.left = bx + "px"; board.style.top = by + "px";
    board.style.width = bw + "px"; board.style.height = bh + "px";
    board.classList.remove("done", "hint");
    $("pzHint").setAttribute("aria-pressed", "false");
    ghost.src = img.src;

    var cw = bw / cols, ch = bh / rows, base = Math.min(cw, ch), t = Math.ceil(base * 0.34);
    var hE = [], vE = [], r, c;                       // случайные выступы/впадины
    for (r = 0; r < rows; r++) { hE[r] = []; vE[r] = []; for (c = 0; c < cols; c++) { hE[r][c] = Math.random() < 0.5 ? 1 : -1; vE[r][c] = Math.random() < 0.5 ? 1 : -1; } }

    game = { cols: cols, rows: rows, total: cols * rows, placed: 0, pieces: [], start: Date.now(), secs: 0, over: false, SW: SW, SH: SH, bh: bh, by: by, cw: cw, ch: ch, t: t, base: base };
    zc = 10;
    for (r = 0; r < rows; r++) {
      for (c = 0; c < cols; c++) {
        var top = r > 0 ? -vE[r - 1][c] : 0, bottom = r < rows - 1 ? vE[r][c] : 0;
        var left = c > 0 ? -hE[r][c - 1] : 0, right = c < cols - 1 ? hE[r][c] : 0;
        game.pieces.push(makePiece(c, r, top, right, bottom, left, { bw: bw, bh: bh, cw: cw, ch: ch, t: t, base: base, bx: bx, by: by, dpr: dpr }));
      }
    }
    scatter();
    startTimer();
    hud();
  }

  function makePiece(c, r, top, right, bottom, left, g) {
    var pw = g.cw + 2 * g.t, ph = g.ch + 2 * g.t, t = g.t;
    var cv = document.createElement("canvas");
    cv.width = Math.round(pw * g.dpr); cv.height = Math.round(ph * g.dpr);
    cv.style.width = pw + "px"; cv.style.height = ph + "px";
    cv.className = "pz-piece";
    var x = cv.getContext("2d");
    x.scale(g.dpr, g.dpr);
    x.beginPath(); x.moveTo(t, t);
    edge(x, t, t, t + g.cw, t, top, g.base);
    edge(x, t + g.cw, t, t + g.cw, t + g.ch, right, g.base);
    edge(x, t + g.cw, t + g.ch, t, t + g.ch, bottom, g.base);
    edge(x, t, t + g.ch, t, t, left, g.base);
    x.closePath();
    x.save(); x.clip();
    x.drawImage(img, t - c * g.cw, t - r * g.ch, g.bw, g.bh);
    x.restore();
    x.lineJoin = "round";
    x.strokeStyle = "rgba(0,0,0,0.35)"; x.lineWidth = 2.2; x.stroke();
    x.strokeStyle = "rgba(255,255,255,0.55)"; x.lineWidth = 1; x.stroke();

    var p = { el: cv, c: c, r: r, x: 0, y: 0, tx: g.bx + c * g.cw - t, ty: g.by + r * g.ch - t, pw: pw, ph: ph, placed: false };
    cv.setAttribute("data-tx", p.tx.toFixed(1)); cv.setAttribute("data-ty", p.ty.toFixed(1));
    attachDrag(p);
    stage.appendChild(cv);
    return p;
  }

  function move(p, x, y) {
    p.x = x; p.y = y;
    p.el.style.left = x + "px"; p.el.style.top = y + "px";
  }
  function scatter() {
    var g = game, y0 = g.by + g.bh + 6;
    g.pieces.forEach(function (p) {
      if (p.placed) return;
      var maxX = Math.max(0, g.SW - p.pw), maxY = Math.max(y0, g.SH - p.ph);
      move(p, Math.random() * maxX, y0 + Math.random() * Math.max(0, maxY - y0));
      p.el.style.zIndex = ++zc;
    });
  }

  function attachDrag(p) {
    var dragging = false, ox = 0, oy = 0;
    p.el.addEventListener("pointerdown", function (e) {
      if (p.placed || !game || game.over) return;
      e.preventDefault();
      dragging = true;
      try { p.el.setPointerCapture(e.pointerId); } catch (err) {}
      var sr = stage.getBoundingClientRect();
      ox = e.clientX - sr.left - p.x; oy = e.clientY - sr.top - p.y;
      p.el.classList.add("drag");
      p.el.style.zIndex = ++zc;
    });
    p.el.addEventListener("pointermove", function (e) {
      if (!dragging) return;
      var sr = stage.getBoundingClientRect(), g = game;
      var nx = e.clientX - sr.left - ox, ny = e.clientY - sr.top - oy;
      nx = Math.min(Math.max(nx, -g.t), g.SW - p.pw + g.t);
      ny = Math.min(Math.max(ny, -g.t), g.SH - p.ph + g.t);
      move(p, nx, ny);
    });
    function drop() {
      if (!dragging) return;
      dragging = false;
      p.el.classList.remove("drag");
      var d = Math.sqrt(Math.pow(p.x - p.tx, 2) + Math.pow(p.y - p.ty, 2));
      if (d < Math.max(14, game.base * 0.32)) place(p);
    }
    p.el.addEventListener("pointerup", drop);
    p.el.addEventListener("pointercancel", drop);
  }

  function place(p) {
    move(p, p.tx, p.ty);
    p.placed = true;
    p.el.classList.add("placed");
    p.el.style.zIndex = 1;
    game.placed++;
    try { if (navigator.vibrate) navigator.vibrate(15); } catch (e) {}
    hud();
    if (game.placed >= game.total) finish();
  }

  function finish() {
    game.over = true;
    stopTimer();
    game.secs = Math.max(1, Math.floor((Date.now() - game.start) / 1000));
    var best = readBest(), record = false;
    if (!best || game.secs < best) { writeBest(game.secs); record = true; best = game.secs; }
    hud();
    board.classList.add("done");
    stage.classList.add("done");
    var puz = LIST[sel.puz];
    win.innerHTML = "";
    win.appendChild(h("h3", "hand", "Готово!"));
    win.appendChild(h("p", null, "Время: " + fmt(game.secs) + (record ? "  ·  новый рекорд ✨" : "  ·  рекорд " + fmt(best))));
    if (puz && puz.message) win.appendChild(h("p", null, puz.message));
    var row = h("div", "row");
    row.appendChild(btn("Ещё раз", "", build));
    row.appendChild(btn("Закрыть", "ghost", closePuzzle));
    win.appendChild(row);
    win.hidden = false;
  }

  /* ---------- Запуск ---------- */
  // файл подгружается уже после входа, поэтому страница готова: запускаем сразу
  onReady(function () {
    modal = $("pzModal"); stage = $("pzStage"); board = $("pzBoard"); ghost = $("pzGhost"); overlay = $("pzOverlay"); win = $("pzWin");
    if (!modal || !stage) return;
    $("pzPromoTitle").textContent = CFG.title || "Пазлы";
    $("pzPromoText").textContent = CFG.promoText || "";
    $("pzOpen").addEventListener("click", openPuzzle);
    $("pzClose").addEventListener("click", closePuzzle);
    modal.addEventListener("click", function (e) { if (e.target === modal) closePuzzle(); });
    document.addEventListener("keydown", function (e) { if (!modal.hidden && e.key === "Escape") closePuzzle(); });
    $("pzHint").addEventListener("click", function () {
      var on = board.classList.toggle("hint");
      this.setAttribute("aria-pressed", on ? "true" : "false");
    });
    $("pzShuffle").addEventListener("click", function () { if (game && !game.over) scatter(); });
    $("pzMenu").addEventListener("click", showPick);
  });
})();
