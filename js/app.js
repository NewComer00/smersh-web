/* Runtime/UI port grounded in smersh.exe pseudocode.
   Initializer 0x4a7f40; board loop 0x4a8d98; result flow 0x4a90ea;
   result animation + loss reveal 0x4a99ea; draw 0x4a9d93; clues 0x4aa314;
   placement 0x4aa5ad; TUnyl 0x4aac61/0x4aad85/0x4aae07; TBlink 0x4aaf2c/0x4ab070. */
(function () {
  "use strict";

  const L = window.SmershLogic;
  const I = window.SmershI18n;
  const SCENES = Array.from({ length: 7 }, (_, i) => `assets/s${i}.png`);
  const EYES = ["assets/e0.png", "assets/e1.png", "assets/e2.png"];
  const INTERLUDE_SRC = "assets/smersh.jpg";
  const INTERLUDE_MS = 1200;
  const FADE_FRAMES = 16; // 15 * 20 ms = 300 ms fade each way
  const TOAST_MS = 2600;       // visible hold before fade-out
  const TOAST_FADE_MS = 450;   // fade-out transition duration before hidden
  const GALLERY_PASSWORD = "IDIDITFORLULZ"; // final game password
  const GALLERY_ITEMS = SCENES.map((src, i) => ({ src, thumb: src, label: `CG ${i + 1}` }));
  const ASSETS = [
    "assets/cover.jpg", "assets/smersh.jpg",
    "assets/back.jpg", "assets/help.jpg", "assets/but1.png",
    "assets/e0.png", "assets/e1.png", "assets/e2.png",
    ...SCENES, "assets/tgame.png", "assets/win.jpg", "assets/fail.jpg",
    "assets/point.png",
  ];

  const el = {
    stage: document.getElementById("stage"),
    screen: document.getElementById("screen"),
    loadingLines: document.getElementById("loading-lines"),
    bootProgress: document.getElementById("boot-progress"),
    boardBg: document.getElementById("board-bg"),
    boardUi: document.getElementById("board-ui"),
    marks: document.getElementById("marks"),
    clues: document.getElementById("clues"),
    destroyBtn: document.getElementById("destroy-btn"),
    destroyLabel: document.getElementById("destroy-label"),
    destroyLine1: document.getElementById("destroy-line1"),
    destroyLine2: document.getElementById("destroy-line2"),
    footerLine1: document.getElementById("footer-line1"),
    footerLine2: document.getElementById("footer-line2"),
    sceneOld: document.getElementById("scene-old"),
    sceneNew: document.getElementById("scene-new"),
    eyes: document.getElementById("eyes"),
    dialoguePanel: document.getElementById("dialogue-panel"),
    resultShadow: document.getElementById("result-shadow"),
    resultImg: document.getElementById("result-img"),
    resultWord: document.getElementById("result-word"),
    revealCaption: document.getElementById("reveal-caption"),
    message: document.getElementById("message"),
    helpLayer: document.getElementById("help-layer"),
    helpOverlay: document.getElementById("help-overlay"),
    helpSpies: document.getElementById("help-spies"),
    helpSensor: document.getElementById("help-sensor"),
    helpLegend: document.getElementById("help-legend"),
    exitedLayer: document.getElementById("exited-layer"),
    exitedTitle: document.getElementById("exited-title"),
    exitedHint: document.getElementById("exited-hint"),
    cover: document.getElementById("cover"),
    interlude: document.getElementById("interlude"),
    fadeLayer: document.getElementById("fade-black"),
    coverLanguages: document.getElementById("cover-languages"),
    coverFlagRu: document.getElementById("cover-flag-ru"),
    coverFlagEn: document.getElementById("cover-flag-en"),
    coverFlagZh: document.getElementById("cover-flag-zh-CN"),
    coverGalleryBtn: document.getElementById("cover-gallery-btn"),
    coverCredit: document.getElementById("cover-credit"),
    galleryLayer: document.getElementById("gallery-layer"),
    galleryPasswordForm: document.getElementById("gallery-password-form"),
    galleryPasswordFrame: document.getElementById("gallery-password-frame"),
    galleryPasswordControls: document.getElementById("gallery-password-controls"),
    galleryPasswordInput: document.getElementById("gallery-password-input"),
    galleryPasswordSubmit: document.getElementById("gallery-password-submit"),
    galleryPasswordBack: document.getElementById("gallery-password-back"),
    galleryGridView: document.getElementById("gallery-grid-view"),
    galleryGridTitle: document.getElementById("gallery-grid-title"),
    galleryGridBack: document.getElementById("gallery-grid-back"),
    galleryGrid: document.getElementById("gallery-grid"),
    galleryViewer: document.getElementById("gallery-viewer"),
    galleryViewerTitle: document.getElementById("gallery-viewer-title"),
    galleryViewerBack: document.getElementById("gallery-viewer-back"),
    galleryStage: document.getElementById("gallery-stage"),
    galleryCgWrap: document.getElementById("gallery-cg-wrap"),
    galleryCg: document.getElementById("gallery-cg"),
    galleryCgEyes: document.getElementById("gallery-cg-eyes"),
    galleryViewerPrev: document.getElementById("gallery-viewer-prev"),
    galleryViewerCount: document.getElementById("gallery-viewer-count"),
    galleryViewerNext: document.getElementById("gallery-viewer-next"),
    titleSettings: document.getElementById("title-settings"),
    controls: document.getElementById("controls"),
    controlsDock: document.getElementById("controls-dock"),
    shortcutKeys: document.getElementById("shortcut-keys"),
    shortcutHelp: document.getElementById("shortcut-help"),
    shortcutLook: document.getElementById("shortcut-look"),
    shortcutExit: document.getElementById("shortcut-exit"),
    toast: document.getElementById("toast"),
    difficulty: document.getElementById("difficulty"),
    labelDifficulty: document.getElementById("label-difficulty"),
    skipIntro: document.getElementById("skip-intro"),
    labelSkip: document.getElementById("label-skip"),
    locale: document.getElementById("locale"),
    labelLanguage: document.getElementById("label-language"),
    cellHover: document.getElementById("cell-hover"),
  };

  const query = new URLSearchParams(window.location.search);
  // Phone shortcut keys: coarse pointer by default; ?touch=1 / ?touch=0 forces them on/off.
  const coarsePointer = typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
  const touchParam = query.get("touch");
  const touch = touchParam !== null ? touchParam === "1" : coarsePointer;

  function detectLocale() {
    const ids = I.locales.map((l) => l.id);
    const match = (tag) => {
      if (!tag) return null;
      const lc = String(tag).toLowerCase();
      const exact = ids.find((id) => id.toLowerCase() === lc);
      if (exact) return exact;
      const base = lc.split("-")[0];
      if (base === "zh") return ids.find((id) => id.toLowerCase().startsWith("zh")) || null;
      return ids.find((id) => id.toLowerCase() === base) || null;
    };
    const forced = match(query.get("lang"));
    if (forced) return forced;
    const tags = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language];
    for (const tag of tags) {
      const found = match(tag);
      if (found) return found;
    }
    return "ru";
  }

  function parseDifficulty() {
    const raw = query.get("difficulty");
    if (raw === null || raw === "") return 1;
    const n = Number(raw);
    return n === 0 || n === 1 || n === 2 ? n : 1;
  }

  const ui = {
    locale: detectLocale(),
    settings: {
      // smersh.cfg defaults: line 2 = 1 (do not skip chatter), line 4 = 1 (easy).
      difficulty: parseDifficulty(),
      skipIntro: query.get("skip") === "1",
    },
    autostart: query.get("autostart") === "1",
    debug: query.get("debug") === "1",
    mode: "boot",
    line: null,                 // () => string, resolved with the current locale at render time
    loadingVisible: true,
    characterStage: 0,
    overlayWin: false,
    overlayAlpha: 0,
    revealHint: -1,
    crossfade: null,            // { from, to, progress }
    galleryOpen: false,
    galleryView: "password",    // password | grid | viewer
    galleryIndex: 0,
    fitMode: null,
    game: null,
    rng: null,
    blink: null,
    token: 0,
    loadingSignature: "",
    markEls: [],
    clueEls: [],
  };

  const dict = () => I.t[ui.locale] || I.t.ru;
  const alive = (token) => token === ui.token;

  // ---- Transient browser-style toast (phone help hint; fade in, auto fade out) ----
  let toastTimer = null;
  let toastFadeTimer = null;
  function clearToastTimers() {
    if (toastTimer !== null) { window.clearTimeout(toastTimer); toastTimer = null; }
    if (toastFadeTimer !== null) { window.clearTimeout(toastFadeTimer); toastFadeTimer = null; }
  }
  function hideToast() {
    clearToastTimers();
    el.toast.classList.remove("show");
    el.toast.hidden = true;
  }
  function showToast(text) {
    clearToastTimers();
    el.toast.textContent = text;
    el.toast.hidden = false;
    void el.toast.offsetWidth; // apply base state before adding .show (fade in)
    el.toast.classList.add("show");
    toastTimer = window.setTimeout(() => {
      toastTimer = null;
      el.toast.classList.remove("show"); // fades out over TOAST_FADE_MS
      toastFadeTimer = window.setTimeout(() => {
        toastFadeTimer = null;
        el.toast.hidden = true;
      }, TOAST_FADE_MS);
    }, TOAST_MS);
  }

  // ---- Cancelable timers / animations (cleared on exit or restart) ----
  const activeTimers = new Set();
  function cancelActiveTimers() {
    for (const handle of [...activeTimers]) {
      try { handle.cancel(); } catch (_) { /* ignore */ }
    }
    activeTimers.clear();
  }
  function sleepMs(token, ms) {
    return new Promise((resolve) => {
      let done = false;
      let id = null;
      const handle = {
        cancel: () => {
          if (done) return;
          done = true;
          if (id !== null) clearTimeout(id);
          activeTimers.delete(handle);
          resolve(false);
        },
      };
      activeTimers.add(handle);
      id = setTimeout(() => {
        if (done) return;
        done = true;
        activeTimers.delete(handle);
        resolve(alive(token));
      }, ms);
    });
  }
  function everyMs(fn, ms) {
    let id = null;
    let done = false;
    const handle = {
      cancel: () => {
        if (done) return;
        done = true;
        if (id !== null) clearInterval(id);
        activeTimers.delete(handle);
      },
    };
    activeTimers.add(handle);
    id = setInterval(() => { if (!done) fn(); }, ms);
    return handle;
  }
  function animateFrames(token, count, intervalMs, onFrame) {
    return new Promise((resolve) => {
      let done = false;
      let frame = 0;
      let id = null;
      const finish = (ok) => {
        if (done) return;
        done = true;
        if (id !== null) clearInterval(id);
        activeTimers.delete(handle);
        resolve(ok);
      };
      const handle = { cancel: () => finish(false) };
      activeTimers.add(handle);
      onFrame(0);
      id = setInterval(() => {
        if (!alive(token)) { finish(false); return; }
        frame += 1;
        if (frame >= count - 1) {
          onFrame(count - 1);
          finish(true);
          return;
        }
        onFrame(frame);
      }, intervalMs);
    });
  }

  // ---- Input stream ----
  let waiter = null;
  function waitInput(predicate, token) {
    return new Promise((resolve) => {
      waiter = { predicate, resolve, token };
    });
  }
  function abortWaiter() {
    if (waiter) {
      const w = waiter;
      waiter = null;
      w.resolve({ type: "abort" });
    }
  }
  function dispatch(evt) {
    // Splash interlude: input is ignored (fixed automatic timing, no image swap/skip).
    if (ui.mode === "interlude") return;
    // Exited overlay: any key or left click/tap starts a new session (no Restart button).
    if (ui.mode === "exited") {
      if (evt.type === "key" || (evt.type === "mouse" && evt.button === 0)) restartFromExit();
      return;
    }
    if (!waiter) return;
    if (waiter.token !== ui.token) return;
    if (waiter.predicate(evt)) {
      const w = waiter;
      waiter = null;
      w.resolve(evt);
    }
  }
  function screenPoint(clientX, clientY) {
    const r = el.screen.getBoundingClientRect();
    if (!r.width || !r.height) return { x: 0, y: 0 };
    return {
      x: ((clientX - r.left) * 512) / r.width,
      y: ((clientY - r.top) * 512) / r.height,
    };
  }
  function isControlTarget(target) {
    return !!(target && target.closest && target.closest("#controls, #cover-languages, #cover-gallery-btn, #gallery-layer"));
  }

  // Left/right button as seen by the game (touch long press on the grid = right click).
  function effectiveButton(button, x, y, hold) {
    if (ui.mode !== "board") return button;
    let b = button;
    if (b === 0 && !L.isButtonPoint(x, y)) {
      if (hold) b = 2;                              // long press = right click
    }
    return b;
  }

  el.screen.addEventListener("mousedown", (event) => {
    if (event.button !== 0 && event.button !== 2) return;
    if (isControlTarget(event.target)) return;   // cover settings stay interactive
    event.preventDefault();
    blurControls();
    const pt = screenPoint(event.clientX, event.clientY);
    dispatch({ type: "mouse", button: effectiveButton(event.button, pt.x, pt.y, false), x: pt.x, y: pt.y, pointer: "mouse" });
    updateHover(pt);
  });
  el.screen.addEventListener("contextmenu", (event) => event.preventDefault());
  el.screen.addEventListener("dragstart", (event) => event.preventDefault());

  // Hover feedback for mouse users: highlight the cell / button under the cursor.
  function updateHover(pt) {
    const onBoard = ui.mode === "board" && pt;
    let cell = null;
    if (onBoard) {
      const c = L.cellFromPoint(pt.x, pt.y);
      if (c.valid) cell = c;
    }
    const onBtn = !!(onBoard && L.isButtonPoint(pt.x, pt.y));
    if (cell) {
      el.cellHover.hidden = false;
      el.cellHover.style.left = `${56 + cell.x * 50}px`;
      el.cellHover.style.top = `${56 + cell.y * 50}px`;
    } else {
      el.cellHover.hidden = true;
    }
    el.destroyBtn.classList.toggle("hover", onBtn);
    el.screen.classList.toggle("pointer", !!cell || onBtn || ui.mode === "intro" || ui.mode === "story" || ui.mode === "black" || ui.mode === "help" || ui.mode === "overlay" || ui.mode === "reveal" || ui.mode === "fullview");
  }
  el.screen.addEventListener("mousemove", (event) => {
    if (event.pointerType === "touch") return;
    updateHover(screenPoint(event.clientX, event.clientY));
  });
  el.screen.addEventListener("mouseleave", () => updateHover(null));

  // Touch: tap = left click; a 500 ms hold = right click (spy flag).
  let touchState = null;
  el.screen.addEventListener("touchstart", (event) => {
    if (event.touches.length !== 1 || touchState) return;
    if (isControlTarget(event.target)) return;   // cover settings keep native touch behavior
    event.preventDefault();
    blurControls();
    const t = event.touches[0];
    const pt = screenPoint(t.clientX, t.clientY);
    const state = {
      x: pt.x, y: pt.y,
      timer: window.setTimeout(() => {
        if (touchState !== state) return;
        touchState = null;
        if (navigator.vibrate) { try { navigator.vibrate(15); } catch (_) { /* ignore */ } }
        const btn = ui.mode === "board" ? effectiveButton(0, state.x, state.y, true) : 0;
        dispatch({ type: "mouse", button: btn, x: state.x, y: state.y, pointer: "touch" });
      }, 500),
    };
    touchState = state;
  }, { passive: false });
  el.screen.addEventListener("touchmove", (event) => {
    if (!touchState || !event.touches.length) return;
    event.preventDefault();
    const t = event.touches[0];
    const pt = screenPoint(t.clientX, t.clientY);
    if (Math.hypot(pt.x - touchState.x, pt.y - touchState.y) > 10) {
      window.clearTimeout(touchState.timer);
      touchState = null;
    }
  }, { passive: false });
  el.screen.addEventListener("touchend", (event) => {
    if (!touchState) return;
    event.preventDefault();
    const state = touchState;
    touchState = null;
    window.clearTimeout(state.timer);
    dispatch({ type: "mouse", button: effectiveButton(0, state.x, state.y, false), x: state.x, y: state.y, pointer: "touch" });
  }, { passive: false });
  el.screen.addEventListener("touchcancel", () => {
    if (!touchState) return;
    window.clearTimeout(touchState.timer);
    touchState = null;
  });

  function blurControls() {
    const a = document.activeElement;
    if (a && a !== document.body && a.blur) a.blur();
  }

  const MODIFIER_KEYS = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "NumLock", "ScrollLock", "Tab", "AltGraph"]);
  // F1 is the browser's own Help key. Intercept it first (capture phase, any focus target,
  // keydown + keyup + legacy onhelp) so the game gets it instead of a help tab opening.
  function isHelpKey(event) { return event.key === "F1" || event.code === "F1" || event.keyCode === 112; }
  window.addEventListener("keydown", (event) => {
    if (ui.galleryOpen) {
      if (isHelpKey(event)) { event.preventDefault(); event.stopImmediatePropagation(); return; }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) galleryEscape();
        return;
      }
      if (event.target === el.galleryPasswordInput) return; // allow typing + Enter form submit
      if (ui.galleryView === "viewer" && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) galleryStep(event.key === "ArrowRight" ? 1 : -1);
        return;
      }
      event.stopImmediatePropagation();
      if (!event.target || !event.target.closest || !event.target.closest("#gallery-layer")) event.preventDefault();
      return;
    }
    if (isHelpKey(event)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) {
        blurControls();
        dispatch({ type: "key", key: "F1", code: "F1" });
      }
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === "Escape") {
      event.preventDefault();
      if (!event.repeat && ui.mode !== "interlude") {
        if (ui.mode === "exited") restartFromExit();
        else exitGameByUser();
      }
      return;
    }
    if (MODIFIER_KEYS.has(event.key)) return;
    if (ui.mode === "interlude") {
      if (isControlTarget(event.target)) return;
      event.preventDefault();
      return;
    }
    if (ui.mode === "exited") {
      event.preventDefault();
      if (!event.repeat) restartFromExit();
      return;
    }
    if (isControlTarget(event.target)) return;
    event.preventDefault();
    if (event.repeat) return;
    dispatch({ type: "key", key: event.key, code: event.code });
  }, true);
  window.addEventListener("keyup", (event) => { if (isHelpKey(event)) { event.preventDefault(); event.stopImmediatePropagation(); } }, true);
  window.addEventListener("keypress", (event) => { if (isHelpKey(event)) event.preventDefault(); }, true);
  window.onhelp = () => false;   // legacy IE/Edge
  document.onhelp = () => false;

  // ---- Layout ----
  function fit() {
    const w = el.stage.clientWidth;
    const h = el.stage.clientHeight;
    const scale = Math.max(0.2, Math.min(4, Math.min(w, h) / 512));
    el.screen.style.transform = `scale(${scale})`;
  }
  window.addEventListener("resize", fit);
  window.addEventListener("orientationchange", () => window.setTimeout(fit, 120));
  if (window.visualViewport) window.visualViewport.addEventListener("resize", fit);
  if (window.ResizeObserver) new ResizeObserver(fit).observe(el.stage);

  // ---- DOM builders ----
  function initBoardDom() {
    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        const mark = document.createElement("div");
        mark.className = "mark";
        mark.style.left = `${56 + x * 50}px`;
        mark.style.top = `${56 + y * 50}px`;
        el.marks.appendChild(mark);
        ui.markEls.push(mark);

        const clue = document.createElement("span");
        clue.className = "clue";
        clue.style.left = `${74 + x * 50}px`;
        clue.style.top = `${69 + y * 50}px`;
        el.clues.appendChild(clue);
        ui.clueEls.push(clue);
      }
    }
  }

  /** Three cover flags in the top-right; active flag gets the black outline. */
  function updateCoverFlags() {
    const flags = [[el.coverFlagRu, "ru"], [el.coverFlagEn, "en"], [el.coverFlagZh, "zh-CN"]];
    for (const [btn, id] of flags) {
      const active = ui.locale === id;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
      const loc = I.locales.find((item) => item.id === id);
      if (loc) btn.setAttribute("aria-label", loc.label);
    }
  }

  /** Shortcut key labels and active tint follow the current locale and game mode. */
  function updateShortcutKeys(d) {
    el.shortcutHelp.setAttribute("aria-label", `F1: ${d.ui.help}`);
    el.shortcutLook.setAttribute("aria-label", `Space: ${d.ui.look}`);
    el.shortcutExit.setAttribute("aria-label", `Esc: ${d.ui.exit}`);
    el.shortcutHelp.classList.toggle("active", ui.mode === "help");
    el.shortcutLook.classList.toggle("active", ui.mode === "fullview");
    el.shortcutExit.classList.toggle("active", ui.mode === "exited");
  }

  /** Original settings UI: localized labels, difficulty/locale options, checkbox state. */
  function rebuildControls() {
    const d = dict();
    el.labelDifficulty.textContent = d.ui.difficulty;
    el.labelSkip.textContent = d.ui.skipIntro;
    el.labelLanguage.textContent = d.ui.language;

    el.difficulty.textContent = "";
    d.ui.difficulties.forEach((label, index) => {
      const opt = document.createElement("option");
      opt.value = String(index);
      opt.textContent = `${index}: ${label}`;
      el.difficulty.appendChild(opt);
    });
    el.difficulty.value = String(ui.settings.difficulty);
    el.skipIntro.checked = ui.settings.skipIntro;

    el.locale.textContent = "";
    for (const loc of I.locales) {
      const opt = document.createElement("option");
      opt.value = loc.id;
      opt.textContent = loc.label;
      el.locale.appendChild(opt);
    }
    el.locale.value = ui.locale;
    updateShortcutKeys(d);
  }

  function renderLoadingLines() {
    const lines = dict().loading;
    const sig = ui.locale + "|" + lines.join("\u0001");
    if (sig === ui.loadingSignature) return;
    ui.loadingSignature = sig;
    el.loadingLines.textContent = "";
    lines.forEach((text, index) => {
      const node = document.createElement("div");
      node.className = "loading-line";
      node.style.top = `${index * 11 + 3}px`;
      node.textContent = text;
      el.loadingLines.appendChild(node);
    });
  }

  function renderBoard() {
    if (!ui.game) return;
    const st = ui.game.state;
    const hintOn = ui.mode === "reveal" && ui.revealHint === 1;
    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        const idx = y * 8 + x;
        const mark = st.marks[y][x];
        const markEl = ui.markEls[idx];
        const cls = mark === 1 ? "mark mark-1" : mark === 2 ? "mark mark-2" : mark === 3 ? "mark mark-3" : "mark";
        if (markEl.className !== cls) markEl.className = cls;
        const clueEl = ui.clueEls[idx];
        const value = String(st.clues[y][x]);
        if (clueEl.textContent !== value) clueEl.textContent = value;
        const hinted = hintOn && st.spies[y][x] === 1;
        clueEl.classList.toggle("hinted", hinted);
      }
    }
    el.destroyBtn.classList.toggle("armed", st.button === 1);
  }

  function renderHelpOverlay(d) {
    el.helpOverlay.dataset.locale = ui.locale;
    el.helpSpies.textContent = d.help.title;
    el.helpSensor.textContent = d.help.sensor.join("\n");
    el.helpLegend.textContent = "";
    for (const row of d.help.legend) {
      const node = document.createElement("div");
      node.className = "help-row";
      const prefix = document.createElement("span");
      prefix.className = row.prefixClass || "";
      prefix.textContent = row.prefix;
      const rest = document.createElement("span");
      rest.textContent = row.rest;
      node.append(prefix, rest);
      el.helpLegend.appendChild(node);
    }
  }

  /** Width-aware wrapping for full-width CJK; ru/en keep FUN_004aaa15's 38-char word wrap. */
  function wrapForLocale(text) {
    if (ui.locale !== "zh-CN") return L.wrapLines(text, 38).join("\n");
    const lines = [];
    let line = "";
    let units = 0;
    const limit = 24;
    for (const ch of String(text)) {
      const wide = /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]/.test(ch);
      const w = wide ? 1 : 0.56;
      if (line && units + w > limit) {
        lines.push(line);
        line = "";
        units = 0;
      }
      line += ch;
      units += w;
    }
    if (line || lines.length === 0) lines.push(line);
    return lines.join("\n");
  }

  function render() {
    document.documentElement.lang = ui.locale;
    const mode = ui.mode;
    const d = dict();
    const titleOn = mode === "title";
    const interludeOn = mode === "interlude";

    // Cover/title screen: image fills the client area, language flags sit top-right,
    // and the remaining settings move into a compact bottom-right menu.
    el.cover.hidden = !titleOn;
    el.interlude.hidden = !interludeOn;
    el.coverGalleryBtn.hidden = !titleOn;
    el.coverGalleryBtn.textContent = d.ui.cgGallery;
    el.coverCredit.hidden = !titleOn;
    el.coverLanguages.hidden = !titleOn;
    updateCoverFlags();
    el.titleSettings.hidden = !titleOn;
    const controlsSlot = titleOn ? el.titleSettings : el.controlsDock;
    if (el.controls.parentNode !== controlsSlot) controlsSlot.appendChild(el.controls);
    el.controls.hidden = !titleOn;   // settings UI exists only on the cover (no page-bottom dock)
    el.controlsDock.hidden = true;   // page-bottom dock permanently hidden (desktop and phone)
    el.controls.classList.toggle("on-cover", titleOn);
    el.shortcutKeys.hidden = !touch || titleOn || interludeOn;
    // Eye (Space) is usable on the board and while full view is open; Help (F1) on the
    // board and while help is open. Hide each otherwise so icons only show when functional.
    el.shortcutLook.hidden = !(mode === "board" || mode === "fullview");
    el.shortcutHelp.hidden = !(mode === "board" || mode === "help");

    // Loading lines (0x4a7f40) are visible on boot and on the first intro screen.
    const loadingOn = mode === "intro" && ui.loadingVisible;
    el.loadingLines.hidden = !loadingOn;
    el.bootProgress.hidden = !(mode === "boot" && !bootedOnce);
    if (loadingOn) renderLoadingLines();

    // Board under normal play, result overlay animation and loss reveal.
    const boardOn = mode === "board" || mode === "overlay" || mode === "reveal";
    el.boardBg.hidden = !boardOn;
    el.boardUi.hidden = !boardOn;
    if (boardOn) {
      renderBoard();
      el.boardUi.dataset.locale = ui.locale;
      el.destroyLabel.dataset.locale = ui.locale;
      el.destroyLine1.textContent = d.buttonLabel[0];
      el.destroyLine2.textContent = d.buttonLabel[1];
      el.footerLine1.textContent = d.ui.footerEsc;
      el.footerLine2.textContent = d.ui.footerSpace;
    }

    // Win / fail JPEG overlay (0x4a99ea) with web-rendered title word.
    const overlayOn = mode === "overlay";
    el.resultImg.hidden = !overlayOn;
    el.resultShadow.hidden = !overlayOn;
    el.resultWord.hidden = !overlayOn;
    if (overlayOn) {
      const src = ui.overlayWin ? "assets/win.jpg" : "assets/fail.jpg";
      if (el.resultImg.getAttribute("src") !== src) el.resultImg.src = src;
      el.resultImg.style.opacity = String(ui.overlayAlpha);
      el.resultShadow.style.opacity = String(ui.overlayAlpha * 0.7);
      el.resultWord.textContent = ui.overlayWin ? d.results.win : d.results.fail;
      el.resultWord.className = "result-word " + (ui.overlayWin ? "win" : "fail");
      el.resultWord.dataset.locale = ui.locale;
      el.resultWord.style.opacity = String(ui.overlayAlpha);
    }

    // Loss reveal caption + red clue numbers.
    const revealOn = mode === "reveal" && ui.revealHint === 1;
    el.revealCaption.hidden = !revealOn;
    if (revealOn) el.revealCaption.textContent = d.ui.revealCaption;

    // Character layer: story dialogue, full view and crossfade.
    const charOn = mode === "story" || mode === "fullview" || mode === "crossfade";
    el.sceneOld.hidden = !charOn;
    el.sceneNew.hidden = mode !== "crossfade";
    el.eyes.hidden = !charOn;
    if (charOn) {
      if (mode === "crossfade" && ui.crossfade) {
        const oldSrc = SCENES[ui.crossfade.from] || SCENES[0];
        const newSrc = SCENES[ui.crossfade.to] || SCENES[0];
        if (el.sceneOld.getAttribute("src") !== oldSrc) el.sceneOld.src = oldSrc;
        if (el.sceneNew.getAttribute("src") !== newSrc) el.sceneNew.src = newSrc;
        el.sceneNew.style.opacity = String(ui.crossfade.progress);
      } else {
        const src = SCENES[ui.characterStage] || SCENES[0];
        if (el.sceneOld.getAttribute("src") !== src) el.sceneOld.src = src;
      }
      const eyeSrc = EYES[ui.blink ? ui.blink.frame : 0];
      if (el.eyes.getAttribute("src") !== eyeSrc) el.eyes.src = eyeSrc;
    }

    // tgame.png panel only in story dialogues (FUN_004ab303).
    el.dialoguePanel.hidden = mode !== "story";

    // Code-drawn text.
    const msgOn = !!ui.line && (mode === "intro" || mode === "black" || mode === "story");
    el.message.hidden = !msgOn;
    if (msgOn) {
      const text = String(ui.line(d) || "");
      const joined = wrapForLocale(text);
      if (el.message.textContent !== joined) el.message.textContent = joined;
      el.message.className = "message " + (mode === "story" ? "story" : "black");
    }

    const helpOn = mode === "help";
    el.helpLayer.hidden = !helpOn;
    el.helpOverlay.hidden = !helpOn;
    if (helpOn) renderHelpOverlay(d);

    const exitedOn = mode === "exited";
    el.exitedLayer.hidden = !exitedOn;
    if (exitedOn) {
      el.exitedTitle.textContent = d.ui.exitedTitle;
      el.exitedHint.textContent = d.ui.exitedHint;
    }

    el.difficulty.value = String(ui.settings.difficulty);
    el.skipIntro.checked = ui.settings.skipIntro;
    el.locale.value = ui.locale;
    updateShortcutKeys(d);

    if (ui.fitMode !== mode) { ui.fitMode = mode; fit(); }
    if (mode !== "board") updateHover(null);
  }

  // ---- Eye blink loop (TBlink 0x4ab070) ----
  function tickBlink(now) {
    if (!ui.blink) return false;
    const changed = L.blinkUpdate(ui.blink, now, ui.rng);
    if (changed && !el.eyes.hidden) {
      const src = EYES[ui.blink.frame];
      if (el.eyes.getAttribute("src") !== src) el.eyes.src = src;
    }
    return changed;
  }
  function frameLoop() {
    window.requestAnimationFrame(frameLoop);
    if (!ui.blink) return;
    if (ui.mode === "story" || ui.mode === "fullview" || ui.mode === "crossfade") {
      tickBlink(performance.now());
    }
  }
  window.requestAnimationFrame(frameLoop);

  // ---- Flow helpers ----
  const line = (fn) => fn;

  function buildIntroLines() {
    const lines = dict().intro.map((_, index) => () => dict().intro[index]);
    lines.push(() => {
      const d = dict();
      return d.task.prefix + d.task.counts[ui.settings.difficulty] + d.task.suffix;
    });
    lines.push(() => dict().task.started);
    return lines;
  }

  function buildFollowLines(result) {
    if (result.followKind === "back") return [() => dict().follow.back];
    if (result.followKind === "next") return [() => dict().follow.next];
    if (result.followKind === "finalTask") return [() => dict().follow.finalTask];
    if (result.followKind === "restart") return [() => dict().follow.restart];
    // "final" (win at stage 6): 7 story lines, including the assembled password.
    return [
      () => dict().final.testDone,
      () => dict().final.passwordPrefix + L.passwordString(1),
      ...dict().final.lines.map((_, index) => () => dict().final.lines[index]),
    ];
  }

  function buildMissionLines(stage, difficulty, ackIndex) {
    const lines = [() => dict().missionTitle];
    lines.push(() => dict().missions[stage].diff[difficulty]);
    if (stage === 6) lines.push(() => dict().missions[6].extra);
    lines.push(() => dict().missions[stage].fixed);
    lines.push(() => dict().ack[ackIndex]);
    return lines;
  }

  async function showStoryLine(token, lineFn) {
    if (!alive(token)) return false;
    ui.mode = "story";
    ui.line = lineFn;
    ui.loadingVisible = false;
    render();
    tickBlink(performance.now());
    const evt = await waitInput((e) => e.type === "key" || (e.type === "mouse" && e.button === 0), token);
    return alive(token) && evt.type !== "abort";
  }

  async function showBlackLine(token, lineFn) {
    if (!alive(token)) return false;
    ui.mode = "black";
    ui.line = lineFn;
    ui.loadingVisible = false;
    render();
    const evt = await waitInput((e) => e.type === "key" || (e.type === "mouse" && e.button === 0), token);
    return alive(token) && evt.type !== "abort";
  }

  async function runCrossfade(token, from, to) {
    ui.mode = "crossfade";
    ui.line = null;
    ui.characterStage = from;
    ui.crossfade = { from, to, progress: 0 };
    render();
    tickBlink(performance.now());
    const ok = await animateFrames(token, 71, 20, (frame) => {
      if (!ui.crossfade) return;
      const progress = frame / 70; // _DAT_00583f44 = 70.0
      ui.crossfade.progress = progress;
      el.sceneNew.style.opacity = String(progress);
    });
    if (!ok || !alive(token)) return false;
    ui.crossfade = null;
    ui.characterStage = to;
    return true;
  }

  async function runFullView(token) {
    if (!alive(token)) return;
    ui.mode = "fullview";
    ui.line = null;
    ui.characterStage = ui.game ? ui.game.state.stage : ui.characterStage;
    render();
    tickBlink(performance.now()); // TUnyl.Draw(1)
    // 0x4aa7d6: any character key returns; mouse is ignored (the Space key closes it).
    const evt = await waitInput((e) => e.type === "key", token);
    if (!alive(token) || evt.type === "abort") return;
    ui.mode = "board";
    render();
  }

  async function runHelp(token) {
    if (!alive(token)) return;
    ui.mode = "help";
    ui.line = null;
    render();
    if (touch) showToast(dict().ui.longPressHint);
    const evt = await waitInput((e) => e.type === "key" || (e.type === "mouse" && e.button === 0), token);
    if (!alive(token) || evt.type === "abort") return;
    ui.mode = "board";
    render();
  }

  async function runResultFlow(token, win) {
    const game = ui.game;
    const preIndex = L.blitzRandInt(5, 1, ui.rng) - 1;
    const result = game.resolveBoard(); // branch facts + state.stage/bVar2 update (0x4a90ea)
    const oldStage = result.oldStage;
    ui.characterStage = oldStage;

    const beforeStageLines = [
      () => dict().preResult[preIndex],
      ...(win ? [() => dict().winResult[0], () => dict().winResult[1]]
              : [() => dict().lossResult[0], () => dict().lossResult[1]]),
    ];
    const stripStage = result.stripStage;
    const stripLines = stripStage
      ? dict().strip[stripStage].map((_, index) => () => dict().strip[stripStage][index])
      : [];

    for (const lineFn of [...beforeStageLines, ...stripLines]) {
      const ok = await showStoryLine(token, lineFn);
      if (!ok) return;
    }

    // FUN_004aad85 SetStage, then 71-frame linear crossfade when bVar2 is true.
    if (result.advanced) {
      const ok = await runCrossfade(token, oldStage, result.newStage);
      if (!ok) return;
    }
    ui.characterStage = result.newStage;

    for (const lineFn of buildFollowLines(result)) {
      const ok = await showStoryLine(token, lineFn);
      if (!ok) return;
    }

    // FUN_004a90ea: FUN_0049dd8d clears the back buffer; mission briefing uses black screens.
    const ackIndex = L.blitzRandInt(2, 1, ui.rng) === 1 ? 0 : 1;
    const missionLines = buildMissionLines(result.newStage, game.state.difficulty, ackIndex);
    ui.mode = "black";
    ui.line = null;
    ui.crossfade = null;
    ui.loadingVisible = false;
    render();
    for (const lineFn of missionLines) {
      const ok = await showBlackLine(token, lineFn);
      if (!ok) return;
    }

    // 0x4aa5ad + 0x4aa2b6: new random board for the new stage.
    game.newMission();
    ui.characterStage = result.newStage;
    ui.mode = "board";
    ui.line = null;
    render();
  }

  async function runCheckFlow(token) {
    const win = ui.game.isSolved();
    ui.mode = "overlay";
    ui.overlayWin = win;
    ui.overlayAlpha = 0;
    ui.line = null;
    ui.crossfade = null;
    ui.revealHint = -1;
    render();

    // 11 alpha steps (0, 0.1 ... 1.0), each with a Flip + Cls in the original.
    const ok = await animateFrames(token, 11, 20, (frame) => {
      ui.overlayAlpha = frame / 10;
      render();
    });
    if (!ok || !alive(token)) return false;

    // Wait for any character key or left/right mouse click.
    const dismissed = await waitInput(
      (e) => e.type === "key" || (e.type === "mouse" && (e.button === 0 || e.button === 2)),
      token,
    );
    if (!alive(token) || dismissed.type === "abort") return false;

    if (!win) {
      // Loss reveal: hint numbers red + caption, toggling ever 1500 ms until input.
      ui.mode = "reveal";
      ui.overlayWin = false;
      ui.overlayAlpha = 0;
      ui.revealHint = 1;
      render();
      let hint = 1;
      const timer = everyMs(() => {
        hint = -hint;
        ui.revealHint = hint;
        if (alive(token) && ui.mode === "reveal") render();
      }, 1500);
      const exitReveal = await waitInput(
        (e) => e.type === "key" || (e.type === "mouse" && (e.button === 0 || e.button === 2)),
        token,
      );
      timer.cancel();
      if (!alive(token) || exitReveal.type === "abort") return false;
      ui.revealHint = -1;
    }

    await runResultFlow(token, win);
    return alive(token);
  }

  async function boardLoop(token) {
    while (alive(token)) {
      const evt = await waitInput((e) => {
        if (e.type === "key") return e.key === " " || e.code === "Space" || e.key === "F1" || e.key === "h" || e.key === "H";
        if (e.type === "mouse") return e.button === 0 || e.button === 2;
        return false;
      }, token);
      if (!alive(token) || evt.type === "abort") return;

      if (evt.type === "key") {
        if (evt.key === " " || evt.code === "Space") {
          await runFullView(token);
        } else if (evt.key === "F1" || evt.key === "h" || evt.key === "H") {
          await runHelp(token);
        }
        continue;
      }

      if (evt.button === 0) {
        const res = ui.game.applyLeftClick(evt.x, evt.y);
        render();
        if (res.confirm) {
          const ok = await runCheckFlow(token);
          if (!ok) return;
        }
      } else if (evt.button === 2) {
        ui.game.applyRightClick(evt.x, evt.y);
        render();
      }
    }
  }

  function resetFade() {
    el.fadeLayer.hidden = true;
    el.fadeLayer.style.opacity = "0";
  }

  async function fadeToBlack(token) {
    el.fadeLayer.hidden = false;
    el.fadeLayer.style.opacity = "0";
    const ok = await animateFrames(token, FADE_FRAMES, 20, (frame) => {
      el.fadeLayer.style.opacity = String(frame / (FADE_FRAMES - 1));
    });
    if (!ok || !alive(token)) return false;
    el.fadeLayer.style.opacity = "1";
    return true;
  }

  async function fadeFromBlack(token) {
    el.fadeLayer.hidden = false;
    el.fadeLayer.style.opacity = "1";
    const ok = await animateFrames(token, FADE_FRAMES, 20, (frame) => {
      el.fadeLayer.style.opacity = String(1 - frame / (FADE_FRAMES - 1));
    });
    if (!ok || !alive(token)) return false;
    el.fadeLayer.style.opacity = "0";
    el.fadeLayer.hidden = true;
    return true;
  }

  async function beginPlay(token, fadeIn = false) {
    if (!alive(token)) return;
    ui.game = L.createGame({
      rng: ui.rng,
      config: {
        difficulty: ui.settings.difficulty,
        skipIntro: ui.settings.skipIntro,
      },
    });
    ui.game.start(); // 0x4aa5ad: initial random placement for DAT_00582374
    ui.characterStage = 0;
    ui.mode = "board";
    ui.line = null;
    ui.loadingVisible = false;
    ui.crossfade = null;
    ui.overlayAlpha = 0;
    ui.revealHint = -1;
    render();
    if (fadeIn) {
      const ok = await fadeFromBlack(token);
      if (!ok || !alive(token)) return;
    }
    boardLoop(token);
  }

  async function runCover(token) {
    if (!alive(token)) return false;
    ui.mode = "title";
    ui.line = null;
    ui.loadingVisible = false;
    ui.crossfade = null;
    render();
    const evt = await waitInput((e) => e.type === "key" || (e.type === "mouse" && e.button === 0), token);
    return alive(token) && evt.type !== "abort";
  }

  /** Cover -> black -> smersh.jpg (fixed short dwell, non-interactive) -> black -> game. */
  async function runInterlude(token) {
    if (!alive(token)) return false;
    const outOk = await fadeToBlack(token);
    if (!outOk || !alive(token)) return false;
    ui.mode = "interlude";
    ui.line = null;
    ui.loadingVisible = false;
    ui.crossfade = null;
    if (el.interlude.getAttribute("src") !== INTERLUDE_SRC) el.interlude.src = INTERLUDE_SRC;
    render();
    const inOk = await fadeFromBlack(token);
    if (!inOk || !alive(token)) return false;
    const held = await sleepMs(token, INTERLUDE_MS);
    if (!held || !alive(token)) return false;
    return fadeToBlack(token);
  }

  async function runIntro(token, fadeIn = false) {
    const lines = buildIntroLines();
    for (let index = 0; index < lines.length; index += 1) {
      if (!alive(token)) return;
      ui.mode = "intro";
      ui.line = lines[index];
      ui.loadingVisible = index === 0; // first " " screen sits over the accumulated loading lines
      render();
      if (fadeIn && index === 0) {
        const ok = await fadeFromBlack(token);
        if (!ok || !alive(token)) return;
      }
      const evt = await waitInput((e) => e.type === "key" || (e.type === "mouse" && e.button === 0), token);
      if (!alive(token) || evt.type === "abort") return;
    }
    beginPlay(token);
  }

  function exitGameByUser() {
    if (ui.mode === "exited") return;
    ui.token += 1;
    cancelActiveTimers();
    abortWaiter();
    if (touchState) {
      window.clearTimeout(touchState.timer);
      touchState = null;
    }
    ui.mode = "exited";
    ui.line = null;
    ui.loadingVisible = false;
    ui.overlayAlpha = 0;
    ui.revealHint = -1;
    ui.crossfade = null;
    resetFade();
    hideToast();
    render();
  }

  /** Exited overlay fallback: any key / left click / tap starts a fresh session (cover first). */
  function restartFromExit() {
    if (ui.mode !== "exited") return;
    blurControls();
    startSession(true);
  }

  // ---- Boot / restart ----
  let assetsPromise = null;
  function loadAssetsOnce() {
    if (assetsPromise) return assetsPromise;
    const images = ASSETS.map((src) => new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve();
      img.onerror = () => resolve();
      img.src = src;
    }));
    let fonts = Promise.resolve();
    try {
      fonts = Promise.all([
        document.fonts.load('700 15px B2'),
        document.fonts.load('700 18px B2'),
        document.fonts.load('700 30px B2'),
      ]).catch(() => {});
    } catch (_) { /* FontFaceSet unavailable */ }
    const timeout = new Promise((resolve) => window.setTimeout(resolve, 30000));
    const tasks = [...images, fonts];
    let done = 0;
    tasks.forEach((task) => task.then(() => {
      el.bootProgress.value = ++done / tasks.length;
    }));
    assetsPromise = Promise.race([Promise.all(tasks), timeout]);
    return assetsPromise;
  }

  function currentSeed() {
    const seedParam = query.get("seed");
    if (seedParam !== null && seedParam !== "") {
      const n = Number(seedParam);
      if (Number.isFinite(n)) return n;
    }
    if (typeof window.__REA_BLITZ_SEED__ === "number" && Number.isFinite(window.__REA_BLITZ_SEED__)) {
      return window.__REA_BLITZ_SEED__;
    }
    return Math.floor(performance.timeOrigin + performance.now());
  }

  let bootedOnce = false;
  async function startSession(showCover = false) {
    const cover = !!showCover && !ui.settings.skipIntro && !ui.autostart;
    ui.token += 1;
    const token = ui.token;
    cancelActiveTimers();
    abortWaiter();
    if (touchState) {
      window.clearTimeout(touchState.timer);
      touchState = null;
    }
    ui.mode = "boot";
    ui.line = null;
    ui.loadingVisible = true;
    ui.overlayAlpha = 0;
    ui.overlayWin = false;
    ui.revealHint = -1;
    ui.crossfade = null;
    ui.galleryOpen = false;
    ui.galleryView = "password";
    ui.galleryIndex = 0;
    stopGalleryBlink();
    el.galleryLayer.hidden = true;
    ui.game = null;
    ui.characterStage = 0;
    resetFade();
    ui.rng = L.createBlitzRng(currentSeed());
    hideToast();
    // TUnyl creates TBlink before the intro/board: consumes the first random value.
    ui.blink = L.createBlink(ui.rng, performance.now());
    render();

    if (!bootedOnce) {
      await loadAssetsOnce();
      if (!alive(token)) return;
      bootedOnce = true;
      render();
    }
    const ok = await sleepMs(token, 30);
    if (!ok || !alive(token)) return;

    if (cover) {
      const reached = await runCover(token);
      if (!reached || !alive(token)) return;
      const shown = await runInterlude(token);
      if (!shown || !alive(token)) return;
      if (ui.settings.skipIntro || ui.autostart) await beginPlay(token, true);
      else await runIntro(token, true);
    } else if (ui.settings.skipIntro || ui.autostart) {
      await beginPlay(token);
    } else {
      await runIntro(token);
    }
  }

  // ---- CG gallery (cover-only, password gated, grid thumbnails + dynamic viewer) ----
  let galleryError = false;
  let galleryBlink = null;
  let galleryBlinkTimer = null;

  function stopGalleryBlink() {
    if (galleryBlinkTimer !== null) { window.clearInterval(galleryBlinkTimer); galleryBlinkTimer = null; }
    galleryBlink = null;
  }

  function startGalleryBlink() {
    stopGalleryBlink();
    const rng = () => Math.random();
    galleryBlink = L.createBlink(rng, performance.now());
    galleryBlink.frame = 0;
    galleryBlink.last = performance.now();
    galleryBlink.interval = Math.trunc(1200 + Math.random() * 1600);
    el.galleryCgEyes.src = EYES[0];
    galleryBlinkTimer = window.setInterval(() => {
      if (!ui.galleryOpen || ui.galleryView !== "viewer") return;
      const changed = L.blinkUpdate(galleryBlink, performance.now(), rng);
      if (changed) el.galleryCgEyes.src = EYES[galleryBlink.frame];
    }, 50);
  }

  function buildGalleryGrid() {
    el.galleryGrid.textContent = "";
    GALLERY_ITEMS.forEach((item, index) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "gallery-thumb";
      btn.dataset.index = String(index);
      btn.setAttribute("aria-label", item.label);
      const img = document.createElement("img");
      img.className = "gallery-thumb-img";
      img.src = item.thumb;
      img.alt = "";
      img.draggable = false;
      const eyes = document.createElement("img");
      eyes.className = "gallery-thumb-eyes";
      eyes.src = EYES[0]; // static open eyes; viewer animates e0/e1/e2
      eyes.alt = "";
      eyes.draggable = false;
      const caption = document.createElement("span");
      caption.textContent = item.label;
      btn.append(img, eyes, caption);
      btn.addEventListener("click", () => {
        ui.galleryIndex = index;
        ui.galleryView = "viewer";
        renderGallery();
      });
      el.galleryGrid.appendChild(btn);
    });
  }

  function galleryStep(delta) {
    if (ui.galleryView !== "viewer") return;
    ui.galleryIndex = (ui.galleryIndex + delta + GALLERY_ITEMS.length) % GALLERY_ITEMS.length;
    renderGallery();
  }

  function renderGallery() {
    const d = dict();
    const open = ui.galleryOpen;
    el.galleryLayer.hidden = !open;
    el.galleryLayer.dataset.view = ui.galleryView;
    if (!open) { stopGalleryBlink(); return; }

    el.galleryPasswordForm.hidden = ui.galleryView !== "password";
    el.galleryGridView.hidden = ui.galleryView !== "grid";
    el.galleryViewer.hidden = ui.galleryView !== "viewer";
    el.galleryPasswordInput.placeholder = galleryError ? d.ui.cgWrong : d.ui.cgPasswordPlaceholder;
    el.galleryPasswordInput.setAttribute("aria-label", d.ui.cgPasswordPlaceholder);
    el.galleryPasswordInput.classList.toggle("invalid", !!galleryError);
    el.galleryPasswordSubmit.textContent = d.ui.cgEnter;
    el.galleryPasswordBack.textContent = d.ui.cgBack;
    el.galleryGridTitle.textContent = d.ui.cgGallery;
    el.galleryGridBack.textContent = `← ${d.ui.cgBack}`;
    el.galleryViewerBack.textContent = `← ${d.ui.cgBack}`;
    el.galleryViewerPrev.setAttribute("aria-label", d.ui.cgPrev);
    el.galleryViewerNext.setAttribute("aria-label", d.ui.cgNext);

    if (ui.galleryView === "viewer") {
      const item = GALLERY_ITEMS[ui.galleryIndex] || GALLERY_ITEMS[0];
      el.galleryCg.src = item.src;
      el.galleryCg.alt = item.label;
      el.galleryViewerTitle.textContent = item.label;
      el.galleryViewerCount.textContent = `${ui.galleryIndex + 1} / ${GALLERY_ITEMS.length}`;
      el.galleryCgEyes.hidden = false;
      startGalleryBlink();
    } else {
      stopGalleryBlink();
    }
  }

  function openGallery() {
    if (ui.galleryOpen) return;
    ui.galleryOpen = true;
    ui.galleryView = "password";
    ui.galleryIndex = 0;
    galleryError = false;
    el.galleryPasswordInput.value = "";
    renderGallery();
    if (!touch) el.galleryPasswordInput.focus();
  }

  function closeGallery() {
    ui.galleryOpen = false;
    ui.galleryView = "password";
    galleryError = false;
    stopGalleryBlink();
    renderGallery();
    blurControls();
  }

  function galleryEscape() {
    if (!ui.galleryOpen) return;
    if (ui.galleryView === "viewer") {
      ui.galleryView = "grid";
      renderGallery();
    } else {
      closeGallery();
    }
  }

  el.coverGalleryBtn.addEventListener("click", () => {
    if (ui.mode !== "title") return;
    blurControls();
    openGallery();
  });
  el.galleryPasswordForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const entered = String(el.galleryPasswordInput.value || "").trim().toUpperCase();
    if (entered === GALLERY_PASSWORD) {
      galleryError = false;
      ui.galleryView = "grid";
      renderGallery();
    } else {
      galleryError = true;
      el.galleryPasswordInput.value = "";
      el.galleryPasswordInput.placeholder = dict().ui.cgWrong;
      el.galleryPasswordInput.classList.add("invalid");
      el.galleryPasswordInput.focus();
    }
  });
  el.galleryPasswordInput.addEventListener("input", () => {
    if (!galleryError) return;
    galleryError = false;
    el.galleryPasswordInput.placeholder = dict().ui.cgPasswordPlaceholder;
    el.galleryPasswordInput.classList.remove("invalid");
  });
  el.galleryPasswordBack.addEventListener("click", closeGallery);
  el.galleryGridBack.addEventListener("click", closeGallery);
  el.galleryViewerBack.addEventListener("click", () => {
    ui.galleryView = "grid";
    renderGallery();
  });
  el.galleryViewerPrev.addEventListener("click", () => galleryStep(-1));
  el.galleryViewerNext.addEventListener("click", () => galleryStep(1));

  // ---- External controls: shortcut keys + original settings UI ----
  function onSettingsChanged() {
    // Settings live on the cover/splash before a session starts: keep that screen up.
    if (ui.mode === "title" || ui.mode === "interlude") {
      rebuildControls();
      render();
      return;
    }
    startSession();
  }
  el.shortcutHelp.addEventListener("click", () => {
    blurControls();
    dispatch({ type: "key", key: "F1", code: "F1" });
  });
  el.shortcutLook.addEventListener("click", () => {
    blurControls();
    dispatch({ type: "key", key: " ", code: "Space" });
  });
  el.shortcutExit.addEventListener("click", () => {
    blurControls();
    exitGameByUser();
  });
  el.difficulty.addEventListener("change", () => {
    ui.settings.difficulty = Number(el.difficulty.value);
    blurControls();
    rebuildControls();
    onSettingsChanged();
  });
  el.skipIntro.addEventListener("change", () => {
    ui.settings.skipIntro = !!el.skipIntro.checked;
    blurControls();
    rebuildControls();
    onSettingsChanged();
  });
  function setLocale(id) {
    if (ui.locale === id) return;
    ui.locale = id;
    rebuildControls();
    render();
  }
  el.locale.addEventListener("change", () => {
    blurControls();
    setLocale(el.locale.value);
  });
  for (const [btn, id] of [[el.coverFlagRu, "ru"], [el.coverFlagEn, "en"], [el.coverFlagZh, "zh-CN"]]) {
    btn.addEventListener("click", () => {
      blurControls();
      setLocale(id);
    });
  }

  // ---- Debug hook (only with ?debug=1; used by verify/cdp-shot.mjs) ----
  if (ui.debug) {
    window.__smersh = {
      state() {
        const g = ui.game;
        return {
          mode: ui.mode,
          locale: ui.locale,
          stage: g ? g.state.stage : null,
          count: g ? g.state.count : null,
          spies: g ? L.cloneGrid(g.state.spies) : null,
          clues: g ? L.cloneGrid(g.state.clues) : null,
          marks: g ? L.cloneGrid(g.state.marks) : null,
          button: g ? g.state.button : null,
          overlayWin: ui.overlayWin,
          overlayAlpha: ui.overlayAlpha,
          revealHint: ui.revealHint,
          characterStage: ui.characterStage,
          scene: el.sceneOld.getAttribute("src"),
          eyes: el.eyes.getAttribute("src"),
          message: el.message.textContent,
          cover: !el.cover.hidden,
          interlude: !el.interlude.hidden,
          interludeImage: el.interlude.getAttribute("src"),
          galleryOpen: ui.galleryOpen,
          galleryView: ui.galleryView,
          galleryIndex: ui.galleryIndex,
          galleryImage: el.galleryCg.getAttribute("src"),
          galleryEyes: el.galleryCgEyes.getAttribute("src"),
          fadeHidden: el.fadeLayer.hidden,
          fadeOpacity: el.fadeLayer.style.opacity,
          loading: !el.loadingLines.hidden,
          board: !el.boardBg.hidden,
          panel: !el.dialoguePanel.hidden,
          help: !el.helpLayer.hidden,
          exited: ui.mode === "exited",
        };
      },
    };
  }

  // ---- Init ----
  buildGalleryGrid();
  rebuildControls();
  initBoardDom();
  el.shortcutKeys.hidden = !touch;
  fit();
  startSession(true);
})();
