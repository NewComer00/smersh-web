/**
 * Rules translated directly from smersh.exe's Ghidra 12.2 pseudocode.
 * Primary sources: 0x4a8d98 (main loop), 0x4a90ea (result/briefing flow),
 * 0x4a99ea (result animation + loss reveal), 0x4a9cad (win check),
 * 0x4aa314 (line-of-sight clues), 0x4aa5ad (random spy placement),
 * 0x4aaf2c/0x4ab070 (eye blink timings), 0x4a9943 (password assembly).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SmershLogic = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const SIZE = 8;
  const MAX_STAGE = 6;            // s0..s6, TUnyl.maxStage exclusive = 7
  const MAX_STAGE_EXCLUSIVE = 7;
  const DEFAULTS = Object.freeze({
    size: SIZE,
    maxStageExclusive: MAX_STAGE_EXCLUSIVE,
    difficulty: 1,
    skipIntro: false,
    lineWidth: 38,
  });

  // DAT_00582374 = base count [5,6,6,7,7,8,8] minus 2/1/0 for difficulty 0/1/2.
  const BASE_COUNTS = Object.freeze([5, 6, 6, 7, 7, 8, 8]);
  const DIFFICULTY_COUNTS = Object.freeze({
    0: Object.freeze([3, 4, 4, 5, 5, 6, 6]),
    1: Object.freeze([4, 5, 5, 6, 6, 7, 7]),
    2: Object.freeze([5, 6, 6, 7, 7, 8, 8]),
  });

  const PHASE = Object.freeze({
    INTRO: "intro",
    BOARD: "board",
    OVERLAY: "overlay",
    REVEAL: "reveal",
    STORY: "story",
    CROSSFADE: "crossfade",
    BLACK: "black",
    FULLVIEW: "fullview",
    HELP: "help",
    EXITED: "exited",
  });

  /** BlitzMax RNG recovered from 0x4899b4/0x489ae3/0x489b65; seeded from timeGetTime. */
  function createBlitzRng(seed) {
    let state = (Number(seed) >>> 0) & 0x7fffffff;
    if (state === 0 || state === 0x7fffffff) state = 0x1234;
    const next = () => {
      const q = Math.trunc(state / 0xadc8);
      const r = state - q * 0xadc8;
      let value = (r * 0xbc8f - q * 0xd47) | 0;
      if (value < 0) value += 0x7fffffff;
      state = value >>> 0;
      return state;
    };
    return function () {
      const first = next() & 0x1ffffffc;
      const second = next() & 0x1ffffff8;
      return (second / 0x08000000 + first) / 0x20000000;
    };
  }

  function safeRandom(rng) {
    const value = Number(rng());
    if (!Number.isFinite(value)) return 0.5;
    return Math.min(0.999999999, Math.max(0.000000001, value));
  }

  /** 0x489ae3: inclusive integer Random(high, low). Call order in source is (high, low). */
  function blitzRandInt(high, low, rng) {
    const min = Math.min(high, low);
    const max = Math.max(high, low);
    return Math.trunc(min + (max - min + 1) * safeRandom(rng));
  }

  /** 0x489a8a: real Rnd(high, low); source calls it as (1,0), (150,0), (40,0). */
  function blitzRnd(high, low, rng) {
    const min = Math.min(high, low);
    const max = Math.max(high, low);
    return min + (max - min) * safeRandom(rng);
  }

  /**
   * 0x4aaa15: while remaining length > 38, split at the first space at or after
   * index 38 (0-based); otherwise emit the remainder. Returns raw lines.
   */
  function wrapLines(text, width) {
    const limit = width == null ? DEFAULTS.lineWidth : width;
    let rest = String(text == null ? "" : text);
    const lines = [];
    while (rest.length > limit) {
      const cut = rest.indexOf(" ", limit);
      if (cut < 0) { lines.push(rest); return lines; }
      lines.push(rest.slice(0, cut));
      rest = rest.slice(cut + 1);
    }
    lines.push(rest);
    return lines;
  }

  /** 0x4aa4dc: ((x - 56) / 50) and ((y - 56) / 50), floored, valid only for 0..7. */
  function cellFromPoint(x, y) {
    const gx = Math.floor((x - 56) / 50);
    const gy = Math.floor((y - 56) / 50);
    const valid = gx >= 0 && gy >= 0 && gx <= 7 && gy <= 7;
    return { x: gx, y: gy, valid };
  }

  /** 0x4a8d98: button hit box 0x10f..0x1c7 x 0x1cd..0x1ff (inclusive). */
  function isButtonPoint(x, y) {
    return !(x < 0x10f || y < 0x1cd || 0x1c7 < x || 0x1ff < y);
  }

  function emptyGrid(size) {
    const n = size == null ? SIZE : size;
    return Array.from({ length: n }, () => Array(n).fill(0));
  }

  function cloneGrid(grid) {
    return grid.map((row) => row.slice());
  }

  /**
   * 0x4aa314: clue at (x, y) counts a spy in its own cell once, plus every spy
   * in the same row, column and both diagonals. Returned grid is [y][x].
   */
  function computeClues(spies) {
    const n = spies.length;
    const clues = emptyGrid(n);
    for (let y = 0; y < n; y += 1) {
      for (let x = 0; x < n; x += 1) {
        let count = spies[y][x] === 1 ? 1 : 0;
        for (let d = -(n - 1); d < n; d += 1) {
          if (d === 0) continue;
          const nx = x + d;
          const ny = y + d;
          if (nx >= 0 && nx < n && spies[y][nx] === 1) count += 1;
          if (ny >= 0 && ny < n && spies[ny][x] === 1) count += 1;
          if (nx >= 0 && nx < n && ny >= 0 && ny < n && spies[ny][nx] === 1) count += 1;
          const ax = x - d;
          if (ax >= 0 && ax < n && ny >= 0 && ny < n && spies[ny][ax] === 1) count += 1;
        }
        clues[y][x] = count;
      }
    }
    return clues;
  }

  /**
   * 0x4aa5ad: clear all grids, then draw Random(8,1)-1 pairs until count distinct
   * cells are set. The source draws one extra pair after the last placement and
   * breaks at the top of the next iteration; that pair is preserved here.
   */
  function generateSpies(count, rng, size) {
    const n = size == null ? SIZE : size;
    let remaining = Math.min(64, Math.max(0, count | 0));
    const spies = emptyGrid(n);
    for (;;) {
      const x = blitzRandInt(n, 1, rng) - 1;
      const y = blitzRandInt(n, 1, rng) - 1;
      if (remaining === 0) break;
      if (spies[y][x] === 0) {
        spies[y][x] = 1;
        remaining -= 1;
      }
    }
    return spies;
  }

  /** 0x4a9cad: only mark==3 counts as a spy claim. */
  function isSolved(spies, marks) {
    for (let y = 0; y < spies.length; y += 1) {
      for (let x = 0; x < spies[y].length; x += 1) {
        if (spies[y][x] === 1 && marks[y][x] !== 3) return false;
        if (spies[y][x] === 0 && marks[y][x] === 3) return false;
      }
    }
    return true;
  }

  /** 0x4a8d98 left click: increment; wrap to 0 only when the new value equals 3. */
  function leftMark(mark) {
    const next = mark + 1;
    return next === 3 ? 0 : next;
  }

  /** 0x4a8d98 right click: toggle 3 <-> 0. */
  function rightMark(mark) {
    return mark === 3 ? 0 : 3;
  }

  function missionCount(difficulty, stage) {
    const d = Number(difficulty);
    const s = Math.max(0, Math.min(MAX_STAGE, stage | 0));
    if (d === 0 || d === 1 || d === 2) return DIFFICULTY_COUNTS[d][s];
    return BASE_COUNTS[s];
  }

  /** Initial "Сначала очень простая задача - N ..." count for config difficulty. */
  function initialCount(difficulty) {
    return missionCount(difficulty, 0);
  }

  /** 0x4aaf2c TBlink constructor: initial interval = trunc(2000 * ln(Rnd(1,0))). */
  function createBlink(rng, now) {
    return {
      frame: 0,
      last: now == null ? 0 : now,
      interval: Math.trunc(2000 * Math.log(safeRandom(rng))),
      current: 0,
    };
  }

  /**
   * 0x4ab070: advance the eye frame if interval < now - last.
   * frame 0=open, 1=half, 2=closed; timings: half 10+Rnd(40), closed 50+Rnd(150),
   * open -2000*ln(Rnd(1,0)). Returns true when the frame/interval advanced.
   */
  function blinkUpdate(blink, now, rng) {
    if (!blink.current) blink.current = 0;
    if (!(blink.interval < now - blink.last)) return false;
    blink.frame += 1;
    if (blink.frame === 3) {
      blink.frame = 0;
      blink.interval = Math.trunc(-2000 * Math.log(safeRandom(rng)));
      blink.last = now;
    } else if (blink.frame === 2) {
      blink.interval = Math.trunc(50 + blitzRnd(150, 0, rng));
      blink.last = now;
    } else if (blink.frame === 1) {
      blink.interval = Math.trunc(10 + blitzRnd(40, 0, rng));
      blink.last = now;
    }
    return true;
  }

  /** 0x4a9943: concatenation of literal pieces. param=1 -> " IDIDITFORLULZ". */
  function passwordString(param) {
    let out = " ";
    if (param === 1) { out += "I"; out += "DI"; }
    out += "DIT";
    if (param === 1) out += "FO";
    out += "RLU";
    if (param === 1) out += "LZ";
    return out;
  }

  /**
   * 0x4a90ea stage/loss/win branch before the story/set-stage section.
   * Returns the branch facts used by the UI to assemble dialogue queues.
   */
  function computeResult(win, stage, maxStageExclusive) {
    const maxEx = maxStageExclusive == null ? MAX_STAGE_EXCLUSIVE : maxStageExclusive;
    const oldStage = Math.max(0, Math.min(maxEx - 1, stage | 0));
    let newStage = oldStage;
    let advanced = true;
    if (!win) {
      newStage = oldStage - 1;
      if (newStage < 0) {
        newStage = 0;
        advanced = false;
      }
    } else {
      newStage = oldStage + 1;
      advanced = newStage < maxEx;
      if (!advanced) newStage = maxEx - 1;
    }
    const stripStage = win && newStage >= 1 && (newStage < maxEx - 1 || advanced) ? newStage : null;
    let followKind;
    if (advanced) followKind = win ? (newStage === maxEx - 1 ? "finalTask" : "next") : "back";
    else followKind = win ? "final" : "restart";
    return {
      win: !!win,
      oldStage,
      newStage,
      advanced,
      changed: newStage !== oldStage,
      crossfade: advanced,
      stripStage,
      followKind,
    };
  }

  /** Complete branch facts including mission count for the new stage. */
  function resolveResult(win, stage, difficulty, maxStageExclusive) {
    const result = computeResult(win, stage, maxStageExclusive);
    result.count = missionCount(difficulty, result.newStage);
    return result;
  }

  function createGame(options) {
    const opts = options || {};
    const config = Object.assign({}, DEFAULTS, opts.config || {});
    const rng = opts.rng || null;
    const state = {
      config,
      difficulty: config.difficulty,
      stage: 0,
      bVar2: true,
      lastResult: null,
      count: missionCount(config.difficulty, 0),
      spies: emptyGrid(config.size),
      clues: emptyGrid(config.size),
      marks: emptyGrid(config.size),
      button: 0,
      hint: -1,
      redraw: true,
      phase: PHASE.BOARD,
    };

    function setMarks(grid) {
      state.marks = grid ? cloneGrid(grid) : emptyGrid(state.spies.length);
    }

    /** Start an arbitrary mission with caller-supplied spies (test/replay helper). */
    function startWith(spies, count) {
      state.spies = cloneGrid(spies);
      state.clues = computeClues(state.spies);
      state.count = count == null ? state.spies.reduce((sum, row) => sum + row.filter((v) => v === 1).length, 0) : count;
      setMarks(null);
      state.button = 0;
      state.hint = -1;
      state.redraw = true;
      state.phase = PHASE.BOARD;
      return state;
    }

    /** 0x4aa5ad + 0x4aa2b6: new random mission for the current stage/difficulty. */
    function newMission() {
      state.count = missionCount(state.difficulty, state.stage);
      state.spies = generateSpies(state.count, rng, config.size);
      state.clues = computeClues(state.spies);
      setMarks(null);
      state.button = 0;
      state.hint = -1;
      state.redraw = true;
      state.phase = PHASE.BOARD;
      return state;
    }

    function start() {
      state.stage = 0;
      state.bVar2 = true;
      return newMission();
    }

    function applyLeftClick(px, py) {
      const cell = cellFromPoint(px, py);
      let confirm = false;
      state.redraw = true;
      if (cell.valid) {
        state.marks[cell.y][cell.x] = leftMark(state.marks[cell.y][cell.x]);
        state.button = 0;
      }
      if (!isButtonPoint(px, py)) {
        state.button = 0;
      } else if (state.button === 0) {
        state.button = 1;
      } else {
        state.button = 0;
        confirm = true;
      }
      return { cell, confirm };
    }

    function applyRightClick(px, py) {
      const cell = cellFromPoint(px, py);
      state.redraw = true;
      if (cell.valid) state.marks[cell.y][cell.x] = rightMark(state.marks[cell.y][cell.x]);
      state.button = 0;
      return { cell };
    }

    /** 0x4a8d98 -> 0x4a9cad -> 0x4a99ea -> 0x4a90ea. */
    function resolveBoard() {
      const win = isSolved(state.spies, state.marks);
      const result = resolveResult(win, state.stage, state.difficulty, config.maxStageExclusive);
      state.stage = result.newStage;
      state.bVar2 = result.advanced;
      state.button = 0;
      state.lastResult = result;
      return result;
    }

    return {
      state,
      config,
      start,
      startWith,
      newMission,
      setMarks,
      applyLeftClick,
      applyRightClick,
      resolveBoard,
      isSolved: () => isSolved(state.spies, state.marks),
    };
  }

  return {
    DEFAULTS,
    PHASE,
    BASE_COUNTS,
    DIFFICULTY_COUNTS,
    createBlitzRng,
    safeRandom,
    blitzRandInt,
    blitzRnd,
    wrapLines,
    cellFromPoint,
    isButtonPoint,
    emptyGrid,
    cloneGrid,
    computeClues,
    generateSpies,
    isSolved,
    leftMark,
    rightMark,
    missionCount,
    initialCount,
    createBlink,
    blinkUpdate,
    passwordString,
    computeResult,
    resolveResult,
    createGame,
  };
});
