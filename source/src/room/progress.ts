/** Wyniki gry na telefonach: czyste funkcje, bez sieci. Punkty liczy zawsze komputer nauczyciela, tym samym wzorem co telefon. */
import type { BankItem, Category, Difficulty, Level, Round } from '../types';
import type { Lang } from '../i18n';
import type { Settings } from '../engine/settings';
import { scoreRound } from '../engine/scoring';
import { validateBank } from '../engine/bank';

/** Ustawienia nauczyciela, które muszą być takie same na wszystkich telefonach. */
const RULES = ['feedbackSeconds', 'pointsCorrect', 'pointsSpeed', 'comboEnabled', 'combo3', 'combo5', 'combo10', 'penaltiesEnabled', 'mistakePenalty', 'wrongPenalty', 'categories'] as const;
export type Rules = Pick<Settings, (typeof RULES)[number]>;
export const rulesOf = (s: Settings) => Object.fromEntries(RULES.map((k) => [k, s[k]])) as unknown as Rules;

export interface Task { run: string; lang: Lang; level: Level; rounds: Round[]; rules: Rules; bank: BankItem[] | null }
/** Jedno zadanie: s = poprawnie, o = czas minął, t = czas w ms, m = pomyłki. */
export interface Entry { s: 0 | 1; o: 0 | 1; t: number; m: number }
export interface Progress { name: string; log: Entry[]; score: number; streak: number; best: number; ok: number }
export const emptyProgress = (name: string): Progress => ({ name, log: [], score: 0, streak: 0, best: 0, ok: 0 });

const int = (x: unknown, a: number, b: number) => Number.isInteger(x) && (x as number) >= a && (x as number) <= b;
/** Wpis z sieci albo null, gdy ma zły kształt. */
export function cleanEntry(x: unknown): Entry | null {
  const e = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  if (!int(e.s, 0, 1) || !int(e.o, 0, 1) || (e.s && e.o) || !int(e.t, 0, 36e5) || !int(e.m, 0, 999)) return null;
  return { s: e.s, o: e.o, t: e.t, m: e.m } as Entry;
}

/** Dopisuje kolejne zadanie i jego punkty (nowy obiekt). */
export function addEntry(p: Progress, e: Entry, task: Pick<Task, 'rounds' | 'rules'>): Progress {
  const r = task.rounds[p.log.length];
  if (!r) return p;
  const limitMs = r.time ? r.time * 1000 : null;
  const sc = scoreRound(task.rules as Settings, { success: !!e.s, timeout: !!e.o, elapsedMs: limitMs ? Math.min(e.t, limitMs) : e.t, limitMs, mistakes: e.m, streakBefore: p.streak, learn: false });
  return { ...p, log: [...p.log, e], score: Math.max(0, p.score + sc.total), streak: sc.streak, best: Math.max(p.best, sc.streak), ok: p.ok + e.s };
}

/** Dopisuje paczkę zaczynającą się od zadania `from`; powtórzone wpisy pomija, a po luce niczego nie dodaje. */
export function addBatch(p: Progress, from: number, list: Entry[], task: Pick<Task, 'rounds' | 'rules'>): Progress {
  list.forEach((e, k) => { if (from + k === p.log.length) p = addEntry(p, e, task); });
  return p;
}

export interface Row { id: string; name: string; score: number; done: number; acc: number; best: number; place: number }
/** Ranking: punkty, potem skuteczność. Takie same wyniki mają to samo miejsce. */
export function ranking(prog: Record<string, Progress>): Row[] {
  const rows = Object.entries(prog).filter(([, p]) => p.log.length).map(([id, p]) => ({ id, name: p.name, score: p.score, done: p.log.length, acc: Math.round((p.ok / p.log.length) * 100), best: p.best, place: 0 }));
  rows.sort((a, b) => b.score - a.score || b.acc - a.acc || a.name.localeCompare(b.name));
  rows.forEach((r, i) => { const q = rows[i - 1]; r.place = q && q.score === r.score && q.acc === r.acc ? q.place : i + 1; });
  return rows;
}

/** Zadania, które klasie poszły najgorzej: { i, acc }, tylko poniżej 80% i z co najmniej dwiema odpowiedziami. */
export function hardest(prog: Record<string, Progress>, rounds: number, count = 3) {
  const all = Object.values(prog);
  return Array.from({ length: rounds }, (_, i) => { const l = all.filter((p) => p.log[i]); return { i, n: l.length, acc: l.length ? Math.round((l.filter((p) => p.log[i].s).length / l.length) * 100) : 100 }; })
    .filter((x) => x.n >= 2 && x.acc < 80).sort((a, b) => a.acc - b.acc).slice(0, count);
}

/** Zestaw zadań odebrany z sieci, sprowadzony do znanych pól. Null, gdy nie pasuje do tej wersji gry. */
export function cleanTask(x: unknown, known: (id: string) => boolean): Task | null {
  const t = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const levels = ['primary', 'highschool', 'technical'], diffs = ['veryEasy', 'easy', 'medium', 'hard', 'veryHard'];
  if (typeof t.run !== 'string' || !levels.includes(t.level as string) || !Array.isArray(t.rounds) || !t.rounds.length || t.rounds.length > 30) return null;
  const rounds: Round[] = [];
  for (const y of t.rounds as Record<string, unknown>[]) {
    if (!y || typeof y.gameId !== 'string' || !known(y.gameId) || !int(y.intensity, 0, 2) || !diffs.includes(y.difficulty as string) || !int(y.seed, 0, 2 ** 31) || !(y.time === null || (typeof y.time === 'number' && y.time >= 1 && y.time <= 3600))) return null;
    rounds.push({ gameId: y.gameId, intensity: y.intensity as number, difficulty: y.difficulty as Difficulty, seed: y.seed as number, time: y.time as number | null });
  }
  const q = (t.rules && typeof t.rules === 'object' ? t.rules : {}) as Record<string, unknown>, rules: Record<string, unknown> = {};
  for (const k of RULES) {
    if (k === 'categories') { if (!Array.isArray(q[k]) || !(q[k] as unknown[]).every((c) => typeof c === 'string')) return null; rules[k] = q[k] as Category[]; }
    else if (k === 'comboEnabled' || k === 'penaltiesEnabled') rules[k] = !!q[k];
    else { const v = q[k]; if (typeof v !== 'number' || !isFinite(v)) return null; rules[k] = v; }
  }
  let bank: BankItem[] | null = null;
  if (Array.isArray(t.bank)) bank = validateBank(t.bank).items;
  return { run: t.run, lang: t.lang === 'en' ? 'en' : 'pl', level: t.level as Level, rounds, rules: rules as unknown as Rules, bank };
}
