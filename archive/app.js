/* Логика сайта. Обычно этот файл менять не нужно: всё содержимое в data.js */
(function () {
  "use strict";

  var KEY = "archive_unlocked";
  var $ = function (id) { return document.getElementById(id); };

  function h(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;   // textContent: безопасно, HTML из data.js не исполняется
    return n;
  }

  /* ---------- Вход по паролю ---------- */
  function store() { return SITE.remember === "forever" ? window.localStorage : window.sessionStorage; }
  function isUnlocked() { try { return store().getItem(KEY) === "1"; } catch (e) { return false; } }
  function remember() { try { store().setItem(KEY, "1"); } catch (e) {} }
  function norm(s) { return String(s || "").trim().toLowerCase(); }

  function unlock() {
    document.body.classList.remove("locked");
    setupMusic();
    $("gate").hidden = true;
    $("site").hidden = false;
    render();
    window.scrollTo(0, 0);
  }

  function setupGate() {
    $("gateTitle").textContent = SITE.title;
    if (SITE.passwordHint) { $("gateHint").textContent = SITE.passwordHint; $("gateHint").hidden = false; }
    $("gateForm").addEventListener("submit", function (e) {
      e.preventDefault();
      if (norm($("gatePass").value) === norm(SITE.password)) {
        remember();
        startMusic();      // вход по паролю это нажатие, поэтому звук разрешён
        unlock();
        updateMusicBtn();
      } else {
        $("gateError").hidden = false;
        var card = $("gateForm");
        card.classList.remove("shake");
        void card.offsetWidth;
        card.classList.add("shake");
        $("gatePass").select();
      }
    });
  }


  /* ---------- Музыка: мягкая «музыкальная шкатулка», играет сама (WebAudio), без файлов ----------
     Браузеры разрешают звук только после нажатия, поэтому музыка стартует
     после входа по паролю или по кнопке «Включить музыку». */
  var ac = null, master = null, muted = false, timer = null, nextT = 0, bar = 0;
  var chords = [
    [220.0, 261.63, 329.63, 392.0],
    [174.61, 220.0, 261.63, 329.63],
    [261.63, 329.63, 392.0, 493.88],
    [196.0, 246.94, 293.66, 392.0]
  ];
  var lead = [659.25, 587.33, 523.25, 587.33, 659.25, 783.99, 659.25, 523.25];

  function note(freq, t, dur, vol, type) {
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = type || "sine";
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function schedule() {
    while (nextT < ac.currentTime + 0.6) {
      var ch = chords[bar % chords.length], step = 0.34;
      for (var i = 0; i < 8; i++) note(ch[i % 4] * (i >= 4 ? 2 : 1), nextT + i * step, 1.4, 0.07, "triangle");
      if (bar % 2 === 1) for (var j = 0; j < 8; j += 2) note(lead[(j + bar) % 8], nextT + j * step + 0.02, 1.2, 0.05, "sine");
      note(ch[0] / 2, nextT, 2.6, 0.09, "sine");
      nextT += step * 8;
      bar++;
    }
  }
  function startMusic() {
    if (ac) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      master = ac.createGain();
      master.gain.value = 0.9;
      master.connect(ac.destination);
      nextT = ac.currentTime + 0.1;
      schedule();
      timer = setInterval(schedule, 200);
    } catch (e) { ac = null; }
  }
  function updateMusicBtn() {
    var b = $("musicBtn");
    b.textContent = !ac ? "♪ Включить музыку" : (muted ? "♪ Музыка: выкл" : "♪ Музыка: вкл");
  }
  function setupMusic() {
    var b = $("musicBtn");
    b.hidden = false;
    updateMusicBtn();
    b.addEventListener("click", function () {
      if (!ac) { startMusic(); }
      else { muted = !muted; master.gain.value = muted ? 0 : 0.9; }
      updateMusicBtn();
    });
  }

  /* ---------- Отрисовка ---------- */
  function renderHero() {
    document.title = SITE.title;
    $("heroEyebrow").textContent = SITE.eyebrow || "";
    $("heroTitle").textContent = SITE.title;
    $("heroSub").textContent = SITE.subtitle || "";
    $("footerText").textContent = SITE.footer || "";
  }

  function renderPeople() {
    var grid = $("peopleGrid");
    grid.innerHTML = "";
    PEOPLE.forEach(function (p) {
      var card = h("article", "person glass reveal");
      var head = h("div", "person-head");
      var av = h("div", "avatar");
      if (p.photo) {
        var img = h("img"); img.src = p.photo; img.alt = p.name;
        img.onerror = function () { av.removeChild(img); av.textContent = (p.name || "?").charAt(0); };
        av.appendChild(img);
      } else { av.textContent = (p.name || "?").charAt(0); }
      var titles = h("div");
      titles.appendChild(h("h3", "hand person-name", p.name));
      if (p.role) titles.appendChild(h("p", "person-role", p.role));
      head.appendChild(av); head.appendChild(titles);
      card.appendChild(head);
      if (p.about) card.appendChild(h("p", "person-about", p.about));
      if (p.details && p.details.length) {
        var dl = h("dl", "details");
        p.details.forEach(function (d) {
          dl.appendChild(h("dt", null, d.label));
          var dd = h("dd", d.value ? null : "empty", d.value || "пока не заполнено");
          dl.appendChild(dd);
        });
        card.appendChild(dl);
      }
      grid.appendChild(card);
    });
  }

  function renderTimeline() {
    var list = $("timelineList");
    list.innerHTML = "";
    TIMELINE.forEach(function (m) {
      var li = h("li");
      var card = h("div", "moment glass reveal");
      card.appendChild(h("div", "moment-date", m.date));
      card.appendChild(h("h3", "moment-title", m.title));
      if (m.text) card.appendChild(h("p", "moment-text", m.text));
      if (m.photo) {
        var img = h("img"); img.src = m.photo; img.alt = m.title; img.loading = "lazy";
        img.onerror = function () { img.remove(); };
        card.appendChild(img);
      }
      li.appendChild(card);
      list.appendChild(li);
    });
  }

  function renderPhotos() {
    var grid = $("photoGrid");
    grid.innerHTML = "";
    if (PHOTOS.length) {
      PHOTOS.forEach(function (p) {
        var fig = h("figure", "photo reveal" + (p.wide ? " wide" : ""));
        var img = h("img"); img.src = p.src; img.alt = p.caption || ""; img.loading = "lazy";
        fig.appendChild(img);
        if (p.caption) fig.appendChild(h("figcaption", null, p.caption));
        fig.addEventListener("click", function () { openLightbox(p); });
        grid.appendChild(fig);
      });
      return;
    }
    // Заглушки, пока нет общих фото
    var holders = [
      { t: "Здесь будет наше первое фото", s: "", wide: false },
      { t: "Коллаж из самых тёплых моментов", s: "", wide: true },
      { t: "Ещё одно воспоминание", s: "", wide: false },
      { t: "Пока места хватит на всё", s: "Фото добавляются в data.js", wide: false }
    ];
    holders.forEach(function (ph) {
      var fig = h("div", "photo placeholder reveal" + (ph.wide ? " wide" : ""));
      var inner = h("div");
      inner.appendChild(h("span", "ph-icon", "✿"));
      inner.appendChild(h("span", "ph-text", ph.t));
      if (ph.s) inner.appendChild(h("small", null, ph.s));
      fig.appendChild(inner);
      grid.appendChild(fig);
    });
  }

  /* ---------- Просмотр фото ---------- */
  function openLightbox(p) {
    $("lightboxImg").src = p.src;
    $("lightboxImg").alt = p.caption || "";
    $("lightboxCap").textContent = p.caption || "";
    $("lightbox").hidden = false;
  }
  function closeLightbox() { $("lightbox").hidden = true; }

  /* ---------- Плавное появление ---------- */
  function setupReveal() {
    var items = document.querySelectorAll(".reveal");
    if (!("IntersectionObserver" in window)) {
      items.forEach(function (n) { n.classList.add("in"); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
      });
    }, { threshold: 0.12 });
    items.forEach(function (n) { io.observe(n); });
  }

  function render() {
    renderHero();
    renderPeople();
    renderTimeline();
    renderPhotos();
    setupReveal();
  }

  /* ---------- Запуск ---------- */
  document.addEventListener("DOMContentLoaded", function () {
    setupGate();
    $("lightbox").addEventListener("click", closeLightbox);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeLightbox(); });
    if (isUnlocked()) unlock();
  });
})();
