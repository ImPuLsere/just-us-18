// Веб-версия (iPhone): экраны. Логика игры — game.js, тексты — data.js (генерируется из Kotlin).
"use strict";

const LEVEL = Object.fromEntries(DATA.levels.map(l => [l.id, l]));
const MODE = Object.fromEntries(DATA.modes.map(m => [m.id, m]));
const isTalk = m => m === "CLOSER" || m === "KNOW";
const store = localStorage;
// Всё хранится только в этом браузере: избранное, свои задания, PIN и последние настройки.
const load = (k, d) => { try { return JSON.parse(store["duo_" + k]) ?? d; } catch { return d; } };
const save = (k, v) => { store["duo_" + k] = JSON.stringify(v); };
const saved = { fav: load("fav", []), custom: load("custom", []), pin: load("pin", null) };
const buzz = ms => navigator.userActivation?.hasBeenActive && navigator.vibrate?.(ms);

function systemLang() {
  const l = (navigator.language || "en").slice(0, 2);
  return { ru: 0, uk: 1, pl: 2 }[l] ?? 3;
}

const st = {
  lang: store.duo_lang != null ? +store.duo_lang : systemLang(),
  adult: store.duo_adult === "1",
  screen: "setup",
  mode: "CARDS", names: ["", ""], level: "HOT", warmUp: true, byRounds: true, target: 10, count: 30,
  game: null, card: null, roll: null, spin: null, talk: null, penalty: null, rules: false, timer: null,
  desires: null, gate: true, date: null, paused: false, locked: !!saved.pin, pinWrong: false,
  ...load("setup", {}),
  fx: new Set(), bump: -1, // разовые анимации: срабатывают на одной перерисовке и сбрасываются
};

const t = tr => tr[st.lang];
const u = key => t(DATA.ui[key]);
const fmt = (s, ...a) => { let i = 0; return s.replace(/%[ds]/g, () => a[i++]); };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const render = p => t(p.t).replaceAll("{o}", p.o);
const fx = (name, cls = name) => (st.fx.has(name) ? cls : "");

// ---------- экраны ----------
const langBar = () => `<div class="langs">${DATA.langs.map((l, i) =>
  `<button data-act="lang" data-v="${i}" class="${i === st.lang ? "on" : ""}">${l}</button>`).join("")}</div>`;

// fav — звезда «в избранное»; тексты карточек экрана копятся в favTexts, кнопка ссылается на индекс.
let favTexts = [];
const card = (title, text, color, cls = "", fav = false) => {
  const star = fav ? `<button class="star" data-act="fav" data-v="${favTexts.push(text) - 1}" style="color:${color}">${saved.fav.includes(text) ? "★" : "☆"}</button>` : "";
  return `<div class="card ${cls}" style="border-color:${color};background:${color}26">
     <div class="t" style="color:${color}">${esc(title)}${star}</div><div class="x">${esc(text)}</div></div>`;
};
const cardTimer = tr => { const sec = secondsIn(tr[0]); return sec ? timerView(sec) : ""; };

function confetti() {
  const box = document.createElement("div");
  box.className = "confetti";
  const colors = DATA.levels.map(l => l.color).concat("#fff");
  box.innerHTML = Array.from({ length: 80 }, () =>
    `<i style="left:${Math.random() * 100}%;background:${pick(colors)};animation-delay:${Math.random() * 0.8}s;animation-duration:${2 + Math.random() * 1.5}s"></i>`).join("");
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 4000);
}

function ageView() {
  return `<div class="grow"></div><div class="center">
    <div class="age">18+</div><p style="white-space:pre-line">${esc(u("ageText"))}</p></div>
    <div class="grow"></div>
    <button class="btn" data-act="adult">${esc(u("ageOk"))}</button>`;
}

const option = (act, id, on, color, title, desc) =>
  `<button class="level" data-act="${act}" data-v="${id}" style="${on ? `border-color:${color};background:${color}40` : ""}">
    <b style="color:${color}">${esc(title)}</b><small>${esc(desc)}</small></button>`;

const chips = (act, list, cur) => `<div class="row" style="margin-top:8px">${list.map(n =>
  `<button class="chip ${cur === n ? "on" : ""}" data-act="${act}" data-v="${n}">${n}</button>`).join("")}</div>`;

function setupView() {
  const m = st.mode, scored = MODE[m].scored;
  const nums = st.byRounds ? [5, 10, 15] : [10, 20, 30];
  return `
    <div class="row"><h1>${esc(u("title"))}</h1>
      <button class="btn text small" data-act="mine">${esc(u("mine"))}</button>
      <button class="btn ghost small" data-act="rules">${esc(u("rules"))}</button></div>
    <h2>${esc(u("mode"))}</h2>
    <div class="modes">${DATA.modes.map(x => option("mode", x.id, m === x.id, "#E91E63", t(x.title), t(x.desc))).join("")}</div>
    ${m === "DATE" ? "" : `<h2>${esc(u("players"))}</h2>
    <div class="players">${st.names.map((n, i) =>
      `<input data-i="${i}" maxlength="20" value="${esc(n)}" placeholder="${esc(fmt(u("player"), i + 1))}" autocomplete="off">`).join("")}</div>`}
    <h2>${esc(u("level"))}</h2>
    ${DATA.levels.map(l => option("level", l.id, st.level === l.id, l.color, t(l.title), t(l.desc))).join("")}
    ${m === "DESIRES" || m === "DATE" ? "" : `<label class="switch-row"><span><b>${esc(u("warmUp"))}</b><small>${esc(u("warmUpDesc"))}</small></span>
      <input type="checkbox" data-act="warm" ${st.warmUp ? "checked" : ""}><i class="switch"></i></label>`}
    ${scored || m === "KNOW" ? `<h2>${esc(u("ending"))}</h2>
    <div class="row">
      <button class="chip ${st.byRounds ? "on" : ""}" data-act="end" data-v="1">${esc(u("byRounds"))}</button>
      ${scored ? `<button class="chip ${!st.byRounds ? "on" : ""}" data-act="end" data-v="0">${esc(u("byPoints"))}</button>` : ""}
    </div>${chips("target", nums, st.target)}` : ""}
    ${m === "DESIRES" ? `<h2>${esc(u("ideasCount"))}</h2>${chips("count", [15, 30, 50], st.count)}` : ""}
    <div style="height:24px"></div>
    <button class="btn" data-act="start" id="start" ${startOk() ? "" : "disabled"}>${esc(u("start"))}</button>`;
}

const answer = points => `<div class="two"><button class="btn ghost" data-act="refuse">${esc(u("refuse"))}</button>
  <button class="btn" data-act="done" data-v="${points}">${esc(u("done"))}  +${points}</button></div>`;

function timerView(total) {
  const tm = st.timer;
  if (!tm) return `<div class="timer"><button class="btn ghost small" data-act="timer" data-v="${total}">${esc(fmt(u("timer"), total))}</button></div>`;
  if (tm.left === 0) return `<div class="timer"><b class="pop" style="color:var(--glow);font-size:22px">${esc(u("timeUp"))}</b></div>`;
  return `<div class="timer"><b id="tleft" style="font-size:32px;color:var(--glow)">${tm.left}</b>
    <div class="bar"><i id="tbar" style="width:${(tm.left / total) * 100}%"></i></div></div>`;
}

function diceView(r, color) {
  const faces = [t(r.a), t(r.z), fmt(u("seconds"), r.s)];
  return `<div class="dice">${faces.map((f, i) =>
      `<div class="die ${fx("roll", "tumble")}" style="border-color:${color};background:${color}2E;animation-delay:${i * 0.14}s">${esc(f)}</div>`).join("")}</div>
    <div class="x ${fx("roll", "flip")}" style="animation-delay:.6s;font-size:22px;margin:16px 0 4px">${esc(faces[0] + " " + faces[1])}</div>
    ${timerView(r.s)}`;
}

function wheelView() {
  const c = DATA.levels.map(l => l.color);
  const stops = Array.from({ length: 8 }, (_, i) => `${c[i % 4]}${i % 2 ? "A6" : "F2"} ${i * 45}deg ${(i + 1) * 45}deg`).join(",");
  return `<div class="wheel-box"><i class="pointer"></i><div class="wheel" id="wheel" style="background:conic-gradient(${stops})"></div></div>`;
}

function playView() {
  const g = st.game, talk = isTalk(g.mode), busy = !talk && (st.card || st.roll || st.spin || st.penalty);
  const color = LEVEL[g.level].color;
  const info = g.end.endless ? "" : g.end.rounds ? fmt(u("roundOf"), g.round, g.end.rounds) : fmt(u("toPoints"), g.end.points);
  const sub = { CLOSER: "answers", KNOW: "checks" }[g.mode] || "forPartner";
  let body;
  if (st.penalty) {
    body = card(`${u("penalty")}  −${DATA.refusePenalty}`, render(st.penalty), "#EF5350", fx("flip")) + cardTimer(st.penalty.t) +
      `<div style="height:24px"></div><button class="btn" data-act="next">${esc(u("next"))}</button>`;
  } else if (st.card) {
    const k = KIND[st.card.kind];
    body = card(t(k.title), render(st.card.p), color, fx("flip"), true) + cardTimer(st.card.p.t) + `<div style="height:24px"></div>` + answer(k.points);
  } else if (st.roll) {
    body = diceView(st.roll, color) + answer(DATA.dicePoints);
  } else if (st.spin) {
    body = st.spin.done
      ? card(u("wheelTask"), render(st.spin.p), color, fx("flip"), true) + cardTimer(st.spin.p.t) + `<div style="height:24px"></div>` + answer(DATA.wheelPoints)
      : wheelView();
  } else if (talk) {
    const know = g.mode === "KNOW";
    body = card(u(know ? "guess" : "question"), t(st.talk), color, fx("flip"), true) + `<div style="height:24px"></div>` + (know
      ? `<div class="two"><button class="btn ghost" data-act="tdone" data-v="0">${esc(u("missed"))}</button>
         <button class="btn" data-act="tdone" data-v="1">${esc(u("guessed"))}  +1</button></div>`
      : `<button class="btn" data-act="tdone" data-v="0">${esc(u("nextQuestion"))}</button>`);
  } else if (g.mode === "WHEEL") {
    body = `<div class="two ${fx("turn", "enter")}"><button class="btn big" data-act="spin">${esc(u("spin"))}</button></div>`;
  } else if (g.mode === "DICE") {
    body = `<div class="two ${fx("turn", "enter")}"><button class="btn big" data-act="roll">${esc(u("roll"))}</button></div>`;
  } else {
    body = `<div class="two ${fx("turn", "enter")}">${DATA.kinds.map(k =>
      `<button class="btn big" data-act="draw" data-v="${k.id}">${esc(t(k.title))}</button>`).join("")}</div>`;
  }
  return `
    <div class="chips">${DATA.levels.map(l =>
      `<button class="chip ${g.level === l.id ? "on" : ""}" data-act="glevel" data-v="${l.id}" ${busy ? "disabled" : ""}>${esc(t(l.title))}</button>`).join("")}</div>
    <div class="center" style="margin-top:8px">
      <div class="muted">${esc(info)}</div>
      ${MODE[g.mode].scored || g.mode === "KNOW" ? `<div>${g.players.map((n, i) => `${esc(n)}: <b class="${i === st.bump ? "bump" : ""}">${g.scores[i]}</b>`).join("&nbsp;&nbsp; ")}</div>` : ""}
    </div>
    <div class="grow"></div>
    <div class="center">
      <div class="muted">${esc(u("turnOf"))}</div>
      <div class="${fx("turn", "slide")}"><div class="name" style="margin:0">${esc(g.current)}</div>
        <div class="muted" style="margin-bottom:24px">${esc(fmt(u(sub), g.partner))}</div></div>
      ${body}
    </div>
    <div class="grow"></div>
    <div class="row" style="justify-content:center"><button class="btn text small" data-act="pause">${esc(u("pause"))}</button>
      <button class="btn text small" data-act="finish">${esc(u("finish"))}</button></div>`;
}

function knowView() {
  const g = st.game, total = g.played, pct = total ? Math.floor((g.scores[0] + g.scores[1]) * 100 / total) : 0;
  return `<div class="center" style="margin-top:32px">
    <div class="muted">${esc(u("knowTitle"))}</div>
    <div class="age ${fx("results", "pop")}">${pct}%</div>
    ${g.players.map((n, i) => `<p style="margin:6px 0">${esc(fmt(u("guessedOf"), n, g.scores[i], Math.floor((total + 1 - i) / 2)))}</p>`).join("")}
    </div><div class="grow"></div>
    <button class="btn" data-act="new">${esc(u("newGame"))}</button>`;
}

function desiresView() {
  const d = st.desires, color = "#E91E63";
  if (d.finished) {
    const { yes, maybe } = d.matches();
    const list = (key, items) => items.length ? `<h2>${esc(u(key))}</h2>${items.map((x, i) =>
      `<div class="match flip" style="animation-delay:${i * 0.06}s">${esc(t(x))}</div>`).join("")}` : "";
    return `<h1 style="flex:none;margin:16px 0">${esc(u("matches"))}</h1>
      ${yes.length || maybe.length ? "" : `<p>${esc(u("noMatches"))}</p>`}
      ${list("bothYes", yes)}${list("toDiscuss", maybe)}
      <div class="grow" style="min-height:24px"></div><button class="btn" data-act="new">${esc(u("newGame"))}</button>`;
  }
  if (st.gate) return `<div class="grow"></div><div class="center">
      <div class="muted">${esc(u("passPhone"))}</div>
      <div class="name pop" style="margin:4px 0 16px">${esc(d.players[d.player])}</div>
      <p>${esc(u("passHint"))}</p></div><div class="grow"></div>
      <button class="btn" data-act="ready">${esc(u("ready"))}</button>`;
  return `<div class="grow"></div><div class="center">
      <b>${esc(d.players[d.player])}</b>
      <div class="muted">${esc(fmt(u("progress"), d.index + 1, d.ideas.length))}</div>
      <div class="bar" style="margin:8px 0 24px"><i style="width:${(d.index + 1) / d.ideas.length * 100}%;background:var(--primary)"></i></div>
      ${card(t(MODE.DESIRES.title), t(d.ideas[d.index]), color, "slide")}
      <div style="height:24px"></div>
      <div class="two">${["no", "maybe", "yes"].map((k, v) =>
        `<button class="btn ${v ? "" : "ghost"}" data-act="answer" data-v="${v}">${esc(u(k))}</button>`).join("")}</div>
      ${d.index ? `<button class="btn text small" data-act="undo">${esc(u("undo"))}</button>` : ""}
    </div><div class="grow"></div>`;
}

function dateView() {
  const dt = st.date, color = LEVEL[dt.level].color;
  return `<h1 style="flex:none">${esc(t(MODE.DATE.title))}</h1>
    <div class="muted" style="margin-bottom:12px">${esc(u("tapReroll"))}</div>
    ${dt.parts.map((p, i) => `<button class="date-part ${dt.anim.has(i) ? "flip" : ""}" data-act="reroll" data-v="${i}"
      style="border-color:${color};background:${color}26;animation-delay:${dt.all ? i * 0.12 : 0}s">
      <b style="color:${color}">${esc(t(DATA.datePartTitles[i]))}</b><span>${esc(t(p))}</span></button>`).join("")}
    <div style="height:16px"></div>
    <button class="btn" data-act="newDate">${esc(u("newDate"))}</button>
    <div style="height:8px"></div><button class="btn ghost" data-act="shareDate">${esc(u("share"))}</button>
    <button class="btn text" data-act="new">${esc(u("back"))}</button>`;
}

function resultsView() {
  if (st.game.mode === "KNOW") return knowView();
  const g = st.game, rank = g.ranking(), top = rank[0][1];
  const winners = rank.filter(r => r[1] === top).map(r => r[0]);
  const f = g.finale();
  return `<div class="center">
    <div class="muted" style="margin-top:16px">${esc(u(winners.length === 1 ? "winner" : "draw"))}</div>
    <div class="name ${fx("results", "pop")}" style="color:var(--primary);margin-bottom:16px">${esc(winners.join(", "))}</div>
    ${rank.map((r, i) => `<div class="rank"><span>${i + 1}. ${esc(r[0])}</span><b>${r[1]}</b></div>`).join("")}
    <div class="muted" style="margin-top:24px">${esc(u("loser"))}</div>
    <div class="name" style="font-size:26px;margin-bottom:12px">${esc(f.loser)}</div>
    ${card(u("finalDare"), render(f.p), LEVEL[g.level].color, fx("results", "flip late"), true)}${cardTimer(f.p.t)}
    </div><div class="grow" style="min-height:24px"></div>
    <button class="btn" data-act="new">${esc(u("newGame"))}</button>`;
}

const pinView = () => `<div class="grow"></div><div class="center">
    <h2>${esc(u("pinEnter"))}</h2>
    <input id="pin" class="pin ${st.pinWrong ? "shake" : ""}" type="password" inputmode="numeric" maxlength="4" autocomplete="off">
    ${st.pinWrong ? `<p style="color:#EF5350">${esc(u("pinWrong"))}</p>` : ""}</div><div class="grow" style="flex:2"></div>`;

const mineRow = (text, act, i) => `<div class="mine-row"><span>${esc(text)}</span><button class="btn text small" data-act="${act}" data-v="${i}">✕</button></div>`;

function mineView() {
  return `<div class="row"><h1>${esc(u("mine"))}</h1><button class="btn ghost small" data-act="new">${esc(u("back"))}</button></div>
    <h2>${esc(u("customTitle"))}</h2><div class="muted">${esc(u("customHint"))}</div>
    <div class="row" style="flex-wrap:nowrap;margin-top:8px"><input id="custom" maxlength="160" placeholder="${esc(u("customField"))}" autocomplete="off">
      <button class="btn small" data-act="addCustom">${esc(u("add"))}</button></div>
    ${saved.custom.map((x, i) => mineRow(x, "delCustom", i)).join("")}
    <h2>${esc(u("favorites"))}</h2>
    ${saved.fav.length ? saved.fav.map((x, i) => mineRow(x, "delFav", i)).join("") : `<div class="muted">${esc(u("favEmpty"))}</div>`}
    <h2>${esc(u("pinTitle"))}</h2><div class="muted">${esc(u("pinHint"))}</div>
    ${saved.pin ? `<div class="row" style="margin-top:8px"><b style="flex:1">${esc(u("pinOn"))}</b><button class="btn text small" data-act="pinOff">${esc(u("pinRemove"))}</button></div>`
      : `<div class="row" style="flex-wrap:nowrap;margin-top:8px"><input id="newpin" type="password" inputmode="numeric" maxlength="4" placeholder="${esc(u("pinNew"))}" autocomplete="off">
      <button class="btn small" data-act="pinSave">${esc(u("pinSave"))}</button></div>`}
    <div style="height:24px"></div>`;
}

const pauseView = () => `<div class="overlay" data-act="resume"><div class="dialog">
  <h2 style="margin-top:0">${esc(u("pause"))}</h2><p>${esc(u("pauseText"))}</p>
  <div class="two"><button class="btn ghost" data-act="pauseEnd">${esc(u("finish"))}</button>
  <button class="btn" data-act="resume">${esc(u("resume"))}</button></div></div></div>`;

const rulesView = () => `<div class="overlay" data-act="closeRules"><div class="dialog">
  <h2 style="margin-top:0">${esc(u("rules"))}</h2><p>${esc(u("rulesText"))}</p>
  <button class="btn" data-act="closeRules">${esc(u("close"))}</button></div></div>`;

let shownScreen = null;
function draw() {
  document.documentElement.lang = ["ru", "uk", "pl", "en"][st.lang];
  const screen = !st.adult ? "age" : st.locked ? "pin" : st.screen;
  favTexts = [];
  const view = { age: ageView, pin: pinView, mine: mineView, setup: setupView, play: playView, results: resultsView, desires: desiresView, date: dateView }[screen]();
  // Переход только при смене экрана; первый показ — без анимации.
  const enter = shownScreen !== null && shownScreen !== screen ? "enter" : "";
  shownScreen = screen;
  const glow = screen === "date" ? LEVEL[st.date.level].color
    : st.game && (screen === "play" || screen === "results") ? LEVEL[st.game.level].color : "#E91E63";
  document.body.style.setProperty("--glow", glow);
  document.getElementById("app").innerHTML =
    langBar() + `<div class="view ${enter}">${view}</div>` + (st.rules ? rulesView() : "") + (st.paused && screen === "play" ? pauseView() : "");
  if (screen === "pin") document.getElementById("pin").focus();
  keepAwake(screen === "play" || screen === "desires" || screen === "date");
  // колесо: сначала рисуется в 0°, со следующего кадра CSS-переход крутит его до цели
  if (st.fx.has("spin")) requestAnimationFrame(() => requestAnimationFrame(() => {
    const w = document.getElementById("wheel");
    if (w) w.style.transform = `rotate(${360 * 5 + Math.floor(Math.random() * 360)}deg)`;
  }));
  if (st.date) st.date.anim.clear();
  st.fx.clear();
  st.bump = -1;
}

const namesOk = () => st.names.every(n => n.trim());
const startOk = () => st.mode === "DATE" || namesOk();

function afterTurn() {
  st.fx.add("turn");
  if (isTalk(st.game.mode)) { st.talk = st.game.mode === "CLOSER" ? st.game.closer() : st.game.know(); st.fx.add("flip"); }
  if (st.game.over) toResults();
}

function toResults() {
  const g = st.game;
  st.screen = "results"; st.fx.add("results");
  if (MODE[g.mode].scored || (g.played && (g.scores[0] + g.scores[1]) * 2 >= g.played)) setTimeout(confetti, 200);
}

function newDate(all) {
  const dt = st.date;
  dt.all = all;
  dt.parts = dt.parts.map((p, i) => datePart(i, dt.level, p));
  dt.parts.forEach((_, i) => dt.anim.add(i));
}

// Экран не гаснет во время игры (где браузер поддерживает Wake Lock).
let wake = null;
function keepAwake(on) {
  if (on && !wake) navigator.wakeLock?.request("screen").then(w => { wake = w; w.addEventListener("release", () => { wake = null; }); }).catch(() => {});
  if (!on && wake) wake.release();
}

function stopTimer() { if (st.timer) clearInterval(st.timer.id); st.timer = null; }

const actions = {
  lang: v => { st.lang = +v; store.duo_lang = v; },
  adult: () => { st.adult = true; store.duo_adult = "1"; },
  rules: () => { st.rules = true; },
  closeRules: () => { st.rules = false; },
  mode: v => { st.mode = v; if (v === "KNOW") { st.byRounds = true; st.target = 10; } },
  count: v => { st.count = +v; },
  level: v => { st.level = v; },
  warm: () => { st.warmUp = !st.warmUp; },
  end: v => { st.byRounds = v === "1"; st.target = st.byRounds ? 10 : 20; },
  target: v => { st.target = +v; },
  start: () => {
    if (!startOk()) return;
    const players = st.names.map(n => n.trim()), m = st.mode;
    save("setup", { mode: m, names: players, level: st.level, warmUp: st.warmUp, byRounds: st.byRounds, target: st.target, count: st.count });
    if (m === "DATE") {
      st.date = { level: st.level, parts: [0, 1, 2, 3].map(i => datePart(i, st.level)), anim: new Set([0, 1, 2, 3]), all: true };
      st.screen = "date";
      return;
    }
    if (m === "DESIRES") { st.desires = Desires.pick(players, st.level, st.count); st.gate = true; st.screen = "desires"; return; }
    const end = m === "CLOSER" ? { endless: true } : st.byRounds || !MODE[m].scored ? { rounds: st.target } : { points: st.target };
    st.game = new Game(players, m, st.level, st.warmUp, end, saved.custom.map(x => [x, x, x, x]));
    st.card = st.roll = st.spin = st.penalty = st.talk = null;
    if (isTalk(m)) { st.talk = m === "CLOSER" ? st.game.closer() : st.game.know(); st.fx.add("flip"); }
    st.screen = "play";
  },
  glevel: v => {
    st.game.level = v;
    if (isTalk(st.game.mode)) { st.talk = st.game.mode === "CLOSER" ? st.game.closer() : st.game.know(); st.fx.add("flip"); }
  },
  spin: () => {
    const s = st.spin = { p: st.game.spin(), done: false };
    st.fx.add("spin");
    setTimeout(() => { if (st.spin === s) { s.done = true; st.fx.add("flip"); buzz(40); draw(); } }, 2900);
  },
  tdone: v => { st.bump = st.game.turn; st.game.done(+v); afterTurn(); if (st.screen === "results" && st.game.mode === "CLOSER") st.screen = "setup"; },
  ready: () => { st.gate = false; },
  answer: v => {
    const d = st.desires;
    d.answer(+v);
    if (d.index === 0) st.gate = true;
    if (d.finished && d.matches().yes.length) setTimeout(confetti, 200);
  },
  undo: () => st.desires.undo(),
  shareDate: () => {
    const text = st.date.parts.map((p, i) => `${t(DATA.datePartTitles[i])}: ${t(p)}`).join("\n\n");
    if (navigator.share) navigator.share({ text }).catch(() => {});
    else navigator.clipboard?.writeText(text).then(() => alert(u("copied")));
  },
  fav: v => {
    const x = favTexts[+v];
    saved.fav = saved.fav.includes(x) ? saved.fav.filter(f => f !== x) : saved.fav.concat(x);
    save("fav", saved.fav);
  },
  mine: () => { st.screen = "mine"; },
  addCustom: () => {
    const x = document.getElementById("custom").value.trim();
    if (x) { saved.custom = saved.custom.concat(x); save("custom", saved.custom); }
  },
  delCustom: v => { saved.custom.splice(+v, 1); save("custom", saved.custom); },
  delFav: v => { saved.fav.splice(+v, 1); save("fav", saved.fav); },
  pinSave: () => {
    const x = document.getElementById("newpin").value;
    if (/^\d{4}$/.test(x)) { saved.pin = x; save("pin", x); }
  },
  pinOff: () => { saved.pin = null; save("pin", null); },
  pause: () => { st.paused = true; },
  resume: () => { st.paused = false; },
  pauseEnd: () => { st.paused = false; actions.finish(); },
  reroll: v => { const dt = st.date; dt.all = false; dt.parts[+v] = datePart(+v, dt.level, dt.parts[+v]); dt.anim.add(+v); },
  newDate: () => newDate(true),
  draw: v => { st.card = { kind: v, p: st.game.draw(v) }; st.fx.add("flip"); },
  roll: () => { st.roll = st.game.roll(); st.fx.add("roll"); },
  timer: v => {
    const total = +v;
    st.timer = { left: total, id: setInterval(() => {
      const tm = st.timer;
      if (--tm.left <= 0) { clearInterval(tm.id); tm.left = 0; buzz(250); draw(); return; }
      // тикаем без перерисовки, чтобы анимации кубиков не повторялись
      document.getElementById("tleft").textContent = tm.left;
      document.getElementById("tbar").style.width = (tm.left / total) * 100 + "%";
    }, 1000) };
  },
  done: v => { stopTimer(); st.bump = st.game.turn; st.game.done(+v); st.card = st.roll = st.spin = null; afterTurn(); },
  refuse: () => { stopTimer(); st.bump = st.game.turn; st.penalty = st.game.refuse(); st.card = st.roll = st.spin = null; st.fx.add("flip"); },
  next: () => { st.penalty = null; st.game.next(); afterTurn(); },
  finish: () => { stopTimer(); st.spin = null; if (st.game.mode === "CLOSER") st.screen = "setup"; else toResults(); },
  new: () => { st.game = st.desires = st.date = null; st.screen = "setup"; },
};

document.addEventListener("click", e => {
  const el = e.target.closest("[data-act]");
  if (!el || el.disabled) return;
  if (el.tagName === "BUTTON") buzz(8);
  // чекбокс разогрева: клик по label дублируется на input — обрабатываем только сам input
  if (el.type === "checkbox" && e.target !== el) return;
  // клик по самому окну правил не закрывает его — только по фону или кнопке
  if (el.classList.contains("overlay") && e.target !== el) return;
  actions[el.dataset.act](el.dataset.v);
  draw();
});

// Имена вводятся без перерисовки, чтобы не терять фокус.
document.addEventListener("input", e => {
  if (e.target.id === "pin") {
    const v = e.target.value.replace(/\D/g, "").slice(0, 4);
    e.target.value = v;
    if (v.length === 4) { if (v === saved.pin) st.locked = st.pinWrong = false; else { st.pinWrong = true; buzz(200); } draw(); }
    return;
  }
  if (e.target.dataset.i == null) return;
  st.names[+e.target.dataset.i] = e.target.value;
  const b = document.getElementById("start");
  if (b) b.disabled = !startOk();
});

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
draw();
