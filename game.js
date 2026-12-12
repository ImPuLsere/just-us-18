// Логика игры, повторяет Game.kt. Проверяется тестом game.test.js (node).
"use strict";

const KIND = Object.fromEntries(DATA.kinds.map(k => [k.id, k]));
const LEVELS = DATA.levels.map(l => l.id);
const pick = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

class Game {
  // custom — свои задания игроков (по одному тексту на все языки): в «Действие» и колесо на любом градусе.
  constructor(players, mode, maxLevel, warmUp, end, custom = []) {
    Object.assign(this, { players, mode, maxLevel, warmUp, end, custom, scores: [0, 0], turn: 0, played: 0, chosen: null, decks: {} });
  }
  get current() { return this.players[this.turn]; }
  get partner() { return this.players[1 - this.turn]; }
  get round() { return Math.floor(this.played / 2) + 1; }
  // Разогрев: ступень вверх каждые warmupTurns ходов, не выше выбранного. Ручной выбор его отключает.
  get level() {
    if (this.chosen) return this.chosen;
    if (!this.warmUp) return this.maxLevel;
    return LEVELS[Math.min(LEVELS.indexOf(this.maxLevel), Math.floor(this.played / DATA.warmupTurns))];
  }
  set level(v) { this.chosen = v; }
  get over() {
    if (this.end.endless) return false;
    return this.end.rounds ? this.played >= this.end.rounds * 2 : this.scores.some(s => s >= this.end.points);
  }
  // Колода на комбинацию: без повторов, пока не кончится, потом перемешивается заново.
  take(key, list, extra = []) {
    key += this.level;
    if (!this.decks[key]?.length) this.decks[key] = shuffle(list.filter(c => c.l === this.level).map(c => c.t).concat(extra));
    return this.decks[key].pop();
  }
  draw(kind) { return { t: this.take(kind, DATA.cards.filter(c => c.k === kind), kind === "DARE" ? this.custom : []), o: this.partner }; }
  spin() { return { t: this.take("wheel", DATA.wheel, this.custom), o: this.partner }; }
  closer() { return this.take("closer", DATA.closer); }
  know() { return this.take("know", DATA.know); }
  roll() { const d = DATA.dice[this.level]; return { a: pick(d.a), z: pick(d.z), s: pick(d.s) }; }
  done(points) { this.scores[this.turn] += points; this.next(); }
  refuse() { this.scores[this.turn] -= DATA.refusePenalty; return { t: pick(DATA.penalties[this.level]), o: this.partner }; }
  next() { this.turn = 1 - this.turn; this.played++; }
  ranking() { return this.players.map((n, i) => [n, this.scores[i]]).sort((a, b) => b[1] - a[1]); }
  finale() {
    if (!this._finale) {
      const [a, b] = this.scores;
      const loser = a === b ? Math.floor(Math.random() * 2) : a < b ? 0 : 1;
      this._finale = { loser: this.players[loser], p: { t: pick(DATA.finals[this.level]), o: this.players[1 - loser] } };
    }
    return this._finale;
  }
}

// «Тайные желания»: оба по очереди отвечают на одни и те же идеи (0 — нет, 1 — может быть, 2 — да).
class Desires {
  constructor(players, ideas) { Object.assign(this, { players, ideas, answers: [[], []], player: 0, index: 0 }); }
  static pick(players, level, count) {
    const max = LEVELS.indexOf(level);
    return new Desires(players, shuffle(DATA.desires.filter(d => LEVELS.indexOf(d.l) <= max)).slice(0, count).map(d => d.t));
  }
  get finished() { return this.player === 2; }
  answer(v) {
    this.answers[this.player][this.index] = v;
    if (++this.index === this.ideas.length) { this.player++; this.index = 0; }
  }
  undo() { if (this.index > 0) this.index--; }
  // Чужие «нет» не раскрываются: только оба «да» и то, где оба хотя бы «может быть».
  matches() {
    const [a, b] = this.answers, yes = [], maybe = [];
    this.ideas.forEach((t, i) => {
      if (a[i] === 2 && b[i] === 2) yes.push(t);
      else if (a[i] >= 1 && b[i] >= 1) maybe.push(t);
    });
    return { yes, maybe };
  }
}

// Часть свидания. Игра и финал — не слабее чем на ступень ниже выбранного градуса.
function datePart(part, level, except) {
  const max = LEVELS.indexOf(level);
  const all = DATA.dateParts.filter(d => d.p === part && LEVELS.indexOf(d.l) <= max);
  const strong = part >= 2 ? all.filter(d => LEVELS.indexOf(d.l) >= max - 1) : all;
  const pool = (strong.length ? strong : all).map(d => d.t);
  const rest = pool.filter(t => t !== except);
  return pick(rest.length ? rest : pool);
}

// Время задания из русского текста: «30 секунд», «2 минуты», «минуту». null — времени нет.
function secondsIn(ru) {
  const m = /(\d+)?\s*(секунд|минут)/.exec(ru.toLowerCase());
  if (!m) return null;
  const n = m[1] ? +m[1] : 1;
  return m[2] === "минут" ? n * 60 : n;
}
