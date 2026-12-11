/* Игра «Поймай сердечки». Тексты, призы и правила лежат в data.js (GAME). */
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
  var cfg = (typeof GAME !== "undefined" && GAME) || {};
  function num(v, d) { return typeof v === "number" ? v : d; }
  var LIVES = num(cfg.lives, 3), STEP = num(cfg.speedStepScore, 18), PRIZE_AT = num(cfg.prizeAt, 100);
  var BKEY = "archive_heart_record";

  var modal, stage, canvas, ctx, overlay;
  var W = 0, H = 0, dpr = 1;
  var st = null, raf = 0, lastT = 0, running = false;
  var bk = { x: 0, target: 0, w: 80, h: 40 };
  var keys = {};
  var best = 0;

  function readBest() { try { return parseInt(localStorage.getItem(BKEY) || "0", 10) || 0; } catch (e) { return 0; } }
  function writeBest(v) { try { localStorage.setItem(BKEY, String(v)); } catch (e) {} }
  function season() { return document.body.getAttribute("data-season") || "summer"; }
  function cssVar(name, fb) {
    var v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fb;
  }

  /* ---------- Размеры ---------- */
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = stage.clientWidth; H = stage.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bk.w = Math.max(76, Math.min(120, W * 0.24));
    bk.h = bk.w * 0.5;
    bk.target = Math.min(Math.max(bk.target || W / 2, bk.w / 2), W - bk.w / 2);
    bk.x = Math.min(Math.max(bk.x || W / 2, bk.w / 2), W - bk.w / 2);
  }

  /* ---------- Панель ---------- */
  function hud() {
    var lives = st ? st.lives : LIVES;
    var score = st ? st.score : 0;
    $("hudScore").textContent = "Счёт: ❤ " + score;
    $("hudBest").textContent = "Рекорд: ✨ " + Math.max(best, score);
    var l = "";
    for (var i = 0; i < LIVES; i++) l += i < lives ? "❤" : "♡";
    $("hudLives").textContent = "Жизни: " + l;
  }

  /* ---------- Запуск и остановка ---------- */
  function openGame() {
    best = readBest();
    modal.hidden = false;
    document.documentElement.classList.add("game-open");
    st = null;
    requestAnimationFrame(function () {
      resize();
      bk.x = bk.target = W / 2;
      draw();
      hud();
      showStart();
    });
  }
  function closeGame() {
    running = false;
    cancelAnimationFrame(raf);
    modal.hidden = true;
    document.documentElement.classList.remove("game-open");
    updatePromo();
  }
  function newGame() {
    overlay.hidden = true;
    st = { score: 0, lives: LIVES, items: [], floaters: [], spawn: 0.5, t: 0, flash: 0 };
    running = true;
    lastT = 0;
    cancelAnimationFrame(raf);
    hud();
    raf = requestAnimationFrame(loop);
  }

  function loop(t) {
    if (!running) return;
    var dt = lastT ? Math.min((t - lastT) / 1000, 0.05) : 0.016;
    lastT = t;
    update(dt);
    draw();
    if (running) raf = requestAnimationFrame(loop);
  }

  /* ---------- Предметы ---------- */
  function spawn(level) {
    var s = season(), r = Math.random(), type = "heart";
    var extra = s === "winter" ? "snow" : s === "spring" ? "petal" : s === "autumn" ? "leaf" : null;
    if (s === "winter" && r < 0.07) type = "mug";
    else if (s === "winter" && r < 0.19 && st.score >= 5) type = "icicle";
    else if (extra && r < 0.40) type = extra;
    var size = type === "mug" ? 18 : type === "icicle" ? 17 : 16 + Math.random() * 5;
    var speed = H * (0.34 + 0.026 * level) * (0.9 + Math.random() * 0.25);
    if (type === "mug") speed *= 1.5;
    if (type === "icicle") speed *= 1.1;
    st.items.push({
      type: type, r: size, x: size + Math.random() * (W - 2 * size), y: -size * 1.5,
      vy: speed, rot: (Math.random() - 0.5) * 0.6, vr: (Math.random() - 0.5) * 1.2,
      ph: Math.random() * 6.28, prevB: -50
    });
  }

  function loseLife() {
    st.lives--;
    st.flash = 0.35;
    hud();
    if (st.lives <= 0) finish();
  }
  function addFloater(x, y, text, color) { st.floaters.push({ x: x, y: y, text: text, color: color, a: 1 }); }

  function update(dt) {
    st.t += dt;
    if (keys.ArrowLeft) bk.target -= W * 0.9 * dt;
    if (keys.ArrowRight) bk.target += W * 0.9 * dt;
    bk.target = Math.min(Math.max(bk.target, bk.w / 2), W - bk.w / 2);
    bk.x += (bk.target - bk.x) * (1 - Math.exp(-dt * 16));   // плавное скольжение

    var level = Math.min(12, Math.floor(st.score / STEP));
    st.spawn -= dt;
    if (st.spawn <= 0) {
      spawn(level);
      st.spawn = Math.max(0.42, 0.95 - level * 0.055) * (0.75 + Math.random() * 0.5);
    }
    var bTop = H - bk.h - 12;
    for (var i = st.items.length - 1; i >= 0 && running; i--) {
      var it = st.items[i];
      it.prevB = it.y + it.r;
      it.y += it.vy * dt;
      it.rot += it.vr * dt;
      if (it.type === "snow" || it.type === "leaf" || it.type === "petal") it.x += Math.sin(st.t * 2 + it.ph) * 18 * dt;
      var bottom = it.y + it.r;
      if (it.prevB <= bTop + 6 && bottom >= bTop && Math.abs(it.x - bk.x) <= bk.w / 2 + it.r * 0.3) {
        st.items.splice(i, 1);
        if (it.type === "icicle") { addFloater(it.x, bTop, "−1 ❤", "#9fd8ff"); loseLife(); }
        else {
          var pts = it.type === "mug" ? 5 : 1;
          st.score += pts;
          addFloater(it.x, bTop, "+" + pts, it.type === "mug" ? "#ffd27a" : "#fff");
          hud();
        }
      } else if (it.y - it.r > H) {
        st.items.splice(i, 1);
        if (it.type === "heart") loseLife();
      }
    }
    for (var f = st.floaters.length - 1; f >= 0; f--) {
      var fl = st.floaters[f];
      fl.y -= 40 * dt; fl.a -= dt * 1.4;
      if (fl.a <= 0) st.floaters.splice(f, 1);
    }
    if (st.flash > 0) st.flash -= dt;
  }

  /* ---------- Рисование ---------- */
  function heartPath(s) {
    ctx.beginPath();
    ctx.moveTo(0, s * 0.9);
    ctx.bezierCurveTo(-s * 1.5, -s * 0.1, -s * 0.8, -s * 1.2, 0, -s * 0.35);
    ctx.bezierCurveTo(s * 0.8, -s * 1.2, s * 1.5, -s * 0.1, 0, s * 0.9);
    ctx.closePath();
  }
  function rr(x, y, w, hh, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + hh, r);
    ctx.arcTo(x + w, y + hh, x, y + hh, r);
    ctx.arcTo(x, y + hh, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function drawItem(it) {
    var winter = season() === "winter";
    ctx.save();
    ctx.translate(it.x, it.y);
    if (it.type !== "mug" && it.type !== "icicle") ctx.rotate(it.rot);
    var r = it.r;
    if (it.type === "heart") {
      ctx.shadowColor = winter ? "#ffd1e0" : cssVar("--coral", "#f06a5b");
      ctx.shadowBlur = winter ? 22 : 10;
      var g = ctx.createLinearGradient(0, -r, 0, r);
      g.addColorStop(0, winter ? "#ffb3cd" : "#ff8a7a");
      g.addColorStop(1, winter ? "#ff5c8a" : cssVar("--coral", "#f06a5b"));
      ctx.fillStyle = g;
      heartPath(r * 0.9); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(255,255,255,0.5)";
      ctx.beginPath(); ctx.ellipse(-r * 0.45, -r * 0.35, r * 0.22, r * 0.13, -0.6, 0, 6.28); ctx.fill();
    } else if (it.type === "snow") {
      ctx.shadowColor = "#cfe6ff"; ctx.shadowBlur = 12;
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.lineCap = "round";
      for (var k = 0; k < 3; k++) {
        ctx.save(); ctx.rotate(k * Math.PI / 3);
        ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0);
        ctx.moveTo(r * 0.55, 0); ctx.lineTo(r * 0.8, -r * 0.28);
        ctx.moveTo(r * 0.55, 0); ctx.lineTo(r * 0.8, r * 0.28);
        ctx.moveTo(-r * 0.55, 0); ctx.lineTo(-r * 0.8, -r * 0.28);
        ctx.moveTo(-r * 0.55, 0); ctx.lineTo(-r * 0.8, r * 0.28);
        ctx.stroke(); ctx.restore();
      }
    } else if (it.type === "petal") {
      ctx.shadowColor = "#ffd6e4"; ctx.shadowBlur = 8;
      ctx.fillStyle = "#ffc2d6";
      ctx.beginPath(); ctx.ellipse(0, 0, r * 0.55, r * 0.95, 0, 0, 6.28); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.45)";
      ctx.beginPath(); ctx.ellipse(-r * 0.12, -r * 0.25, r * 0.15, r * 0.35, 0, 0, 6.28); ctx.fill();
    } else if (it.type === "leaf") {
      ctx.shadowColor = "#ffcf8a"; ctx.shadowBlur = 8;
      var lg = ctx.createLinearGradient(0, -r, 0, r);
      lg.addColorStop(0, "#f2a43a"); lg.addColorStop(1, "#c8481a");
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.moveTo(0, -r); ctx.quadraticCurveTo(r * 1.0, -r * 0.1, 0, r); ctx.quadraticCurveTo(-r * 1.0, -r * 0.1, 0, -r); ctx.fill();
      ctx.shadowBlur = 0; ctx.strokeStyle = "rgba(120,40,10,0.6)"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, -r * 0.8); ctx.lineTo(0, r * 1.1); ctx.stroke();
    } else if (it.type === "mug") {
      ctx.shadowColor = "#ffd27a"; ctx.shadowBlur = 16;
      ctx.fillStyle = "#fff4e0"; rr(-12, -10, 24, 22, 5); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#c98a4b"; rr(-12, -10, 24, 7, 4); ctx.fill();
      ctx.strokeStyle = "#fff4e0"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(13, 1, 7, -1.3, 1.3); ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = 2; ctx.lineCap = "round";
      for (var sx = -5; sx <= 5; sx += 10) {
        ctx.beginPath(); ctx.moveTo(sx, -13);
        ctx.quadraticCurveTo(sx + 4 * Math.sin(st.t * 4 + sx), -18, sx, -23);
        ctx.stroke();
      }
    } else if (it.type === "icicle") {
      ctx.shadowColor = "#bfe6ff"; ctx.shadowBlur = 10;
      var ig = ctx.createLinearGradient(0, -r * 1.3, 0, r * 1.5);
      ig.addColorStop(0, "#ffffff"); ig.addColorStop(1, "#7cc4ff");
      ctx.fillStyle = ig;
      ctx.beginPath(); ctx.moveTo(-r * 0.55, -r * 1.3); ctx.lineTo(r * 0.55, -r * 1.3); ctx.lineTo(0, r * 1.5); ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0; ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = 1.5; ctx.stroke();
    }
    ctx.restore();
  }

  function drawBasket(front) {
    var x = bk.x, w = bk.w, hh = bk.h, y = H - hh - 12;
    ctx.save();
    if (!front) {                                    // ручка позади
      ctx.strokeStyle = "#b9763a"; ctx.lineWidth = 4; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(x - w * 0.42, y + 2); ctx.quadraticCurveTo(x, y - hh * 1.3, x + w * 0.42, y + 2); ctx.stroke();
      ctx.restore(); return;
    }
    var g = ctx.createLinearGradient(0, y, 0, y + hh);
    g.addColorStop(0, "#e2a765"); g.addColorStop(1, "#9a5f2c");
    ctx.shadowColor = "rgba(0,0,0,0.35)"; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y);
    ctx.lineTo(x + w / 2, y);
    ctx.quadraticCurveTo(x + w * 0.42, y + hh, x + w * 0.3, y + hh);
    ctx.lineTo(x - w * 0.3, y + hh);
    ctx.quadraticCurveTo(x - w * 0.42, y + hh, x - w / 2, y);
    ctx.closePath(); ctx.fill();
    ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.save(); ctx.clip();
    ctx.strokeStyle = "rgba(90,50,20,0.45)"; ctx.lineWidth = 1.5;
    for (var i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x - w / 2, y + hh * i / 4); ctx.lineTo(x + w / 2, y + hh * i / 4); ctx.stroke(); }
    for (var j = -3; j <= 3; j++) { ctx.beginPath(); ctx.moveTo(x + j * w * 0.13, y); ctx.lineTo(x + j * w * 0.1, y + hh); ctx.stroke(); }
    ctx.restore();
    ctx.fillStyle = "#f0bd7e";                       // ободок
    rr(x - w / 2 - 3, y - 5, w + 6, 9, 4.5); ctx.fill();
    ctx.restore();
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    drawBasket(false);
    if (st) {
      for (var i = 0; i < st.items.length; i++) drawItem(st.items[i]);
    }
    drawBasket(true);
    if (st) {
      ctx.textAlign = "center"; ctx.font = "700 20px Caveat, Lora, serif";
      for (var f = 0; f < st.floaters.length; f++) {
        var fl = st.floaters[f];
        ctx.globalAlpha = Math.max(0, fl.a); ctx.fillStyle = fl.color; ctx.fillText(fl.text, fl.x, fl.y);
      }
      ctx.globalAlpha = 1;
      if (st.flash > 0) { ctx.fillStyle = "rgba(255,90,110," + Math.min(0.35, st.flash) + ")"; ctx.fillRect(0, 0, W, H); }
    }
  }

  /* ---------- Экраны поверх игры ---------- */
  function setOverlay(nodes) {
    overlay.innerHTML = "";
    nodes.forEach(function (n) { overlay.appendChild(n); });
    overlay.hidden = false;
    overlay.scrollTop = 0;
  }
  function btn(label, cls, fn) {
    var b = h("button", "btn" + (cls ? " " + cls : ""), label);
    b.type = "button";
    b.addEventListener("click", fn);
    return b;
  }
  function showStart() {
    var row = h("div", "row");
    row.appendChild(btn("Играть", "", newGame));
    setOverlay([
      h("h3", "hand", cfg.title || "Поймай сердечки"),
      h("p", null, cfg.intro || "Двигай корзинку и лови сердечки."),
      h("p", "small", "Рекорд: ✨ " + best),
      row
    ]);
  }
  function resultText(score) {
    var r = cfg.results || [];
    for (var i = 0; i < r.length; i++) if (score <= r[i].max) return r[i].text;
    return "";
  }
  function finish() {
    running = false;
    cancelAnimationFrame(raf);
    var score = st.score, record = false;
    if (score > best) { best = score; writeBest(best); record = true; }
    hud();
    draw();
    var row = h("div", "row");
    if (score >= PRIZE_AT) row.appendChild(btn("Забрать приз 🎁", "", showPrizes));
    row.appendChild(btn("Играть снова", score >= PRIZE_AT ? "ghost" : "", newGame));
    row.appendChild(btn("Закрыть", "ghost", closeGame));
    setOverlay([
      h("div", "big-score", "❤ " + score),
      h("p", "small", record && score > 0 ? "Новый рекорд! ✨" : "Рекорд: ✨ " + best),
      h("p", null, resultText(score)),
      row
    ]);
  }
  function showPrizes() {
    var score = st.score;
    var cards = h("div", "prize-cards");
    (cfg.prizes || []).forEach(function (p) {
      var c = h("button", "prize-card");
      c.type = "button";
      c.appendChild(h("span", "icon", p.icon || "🎁"));
      c.appendChild(document.createTextNode(p.title));
      c.addEventListener("click", function () { showCoupon(p, score); });
      cards.appendChild(c);
    });
    setOverlay([h("h3", "hand", "Выбери свой приз"), cards]);
  }
  function showCoupon(p, score) {
    var d = new Date();
    var date = ("0" + d.getDate()).slice(-2) + "." + ("0" + (d.getMonth() + 1)).slice(-2) + "." + d.getFullYear();
    var cp = h("div", "coupon");
    cp.appendChild(h("div", "icon", p.icon || "🎁"));
    cp.appendChild(h("div", "line", "Счёт: " + score + " ❤ | Приз: " + p.title));
    cp.appendChild(h("div", "small", "Дата: " + date));
    var row = h("div", "row");
    row.appendChild(btn("Играть снова", "", newGame));
    row.appendChild(btn("Закрыть", "ghost", closeGame));
    setOverlay([h("h3", "hand", "Купон на приз"), cp, h("p", null, cfg.couponText || ""), row]);
  }

  /* ---------- Промо-блок в разделе «Игры» ---------- */
  function updatePromo() {
    $("gamePromoTitle").textContent = cfg.title || "Поймай сердечки";
    $("gamePromoText").textContent = cfg.promoText || "";
    $("gamePromoRecord").textContent = "Рекорд: ✨ " + readBest();
  }

  /* ---------- Управление ---------- */
  function setTargetFromEvent(e) {
    var rect = stage.getBoundingClientRect();
    bk.target = Math.min(Math.max(e.clientX - rect.left, bk.w / 2), W - bk.w / 2);
  }

  // файл подгружается уже после входа, поэтому страница готова: запускаем сразу
  onReady(function () {
    modal = $("gameModal"); stage = $("gameStage"); canvas = $("gameCanvas"); overlay = $("gameOverlay");
    if (!modal || !stage || !canvas) return;
    ctx = canvas.getContext("2d");
    updatePromo();
    $("gameOpen").addEventListener("click", openGame);
    $("gameClose").addEventListener("click", closeGame);
    modal.addEventListener("click", function (e) { if (e.target === modal) closeGame(); });
    stage.addEventListener("pointermove", setTargetFromEvent);
    stage.addEventListener("pointerdown", setTargetFromEvent);
    document.addEventListener("keydown", function (e) {
      if (modal.hidden) return;
      if (e.key === "Escape") closeGame();
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") { keys[e.key] = true; e.preventDefault(); }
    });
    document.addEventListener("keyup", function (e) { keys[e.key] = false; });
    window.addEventListener("resize", function () { if (!modal.hidden) { resize(); if (!running) draw(); } });
  });
})();
