/**
 * Pokój CappyRoom po stronie nauczyciela. Bez otwartego pokoju ten plik nie łączy się z niczym.
 * Telefony przysyłają tylko przebieg zadań (poprawnie, czas, pomyłki), a punkty liczy ten komputer.
 */
import lib from './kapi-room.js';
import { useSyncExternalStore } from 'react';
import type { BankItem, Level } from '../types';
import type { Settings } from '../engine/settings';
import type { HostRoom, RoomMessage } from './kapi-room.js';
import { NOT_ON_PHONE, buildRounds } from '../engine/sequence';
import { getLang } from '../i18n';
import { newSeed } from '../utils/random';
import { APP, PAGE, defaultBank } from './local';
import { addBatch, cleanEntry, emptyProgress, ranking, rulesOf, type Entry, type Progress, type Task } from './progress';

export { lib };
/** 60 osób i zapas na telefony, które wróciły jako nowe. */
const MAX = 80;
/** Ustawienia pokoju. Własny broker można wskazać tylko na tym samym komputerze (testy). */
export function roomConfig() {
  const file = location.protocol === 'file:', port = /^\d+$/.exec(new URLSearchParams(location.search).get('broker') ?? '');
  const local = file || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  return { app: APP, lang: getLang(), nicks: 'generated', max: MAX, ...(file ? { joinUrl: PAGE } : {}), ...(port && local ? { brokers: [`ws://127.0.0.1:${port[0]}`] } : {}) };
}

export type Phase = 'lobby' | 'play' | 'end';
interface Saved { ph: Phase; task: Task | null; prog: Record<string, Progress> }

class ClassRoom {
  room: HostRoom | null = null;
  busy = false;
  err = '';
  ph: Phase = 'lobby';
  task: Task | null = null;
  prog: Record<string, Progress> = {};
  private version = 0;
  private subs = new Set<() => void>();
  private cache = new Map<string, string>();
  private timer = 0;
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  snapshot = () => this.version;
  private changed() { this.version++; this.subs.forEach((f) => f()); }

  async open() {
    if (this.room || this.busy) return;
    this.busy = true; this.err = ''; this.changed();
    try { this.attach(await lib.create(roomConfig())); } catch (e) { this.err = lib.errorText(e, getLang()); }
    this.busy = false; this.changed();
  }
  /** Po odświeżeniu strony; bez zapisanego pokoju nic nie robi. */
  async resume() {
    if (this.room) return true;
    try { const r = await lib.resumeHost(roomConfig()); if (r) this.attach(r); } catch (e) { this.err = lib.errorText(e, getLang()); }
    this.changed();
    return !!this.room;
  }
  private attach(r: HostRoom) {
    const h = (r.hostData ?? {}) as Partial<Saved>;
    this.room = r; this.ph = h.ph ?? 'lobby'; this.task = h.task ?? null; this.prog = h.prog ?? {}; this.cache.clear();
    const kick = r.kick.bind(r);
    r.kick = (id) => { kick(id); delete this.prog[id]; this.keep(); };
    r.on('people', () => { this.push(); this.changed(); });
    r.on('status', () => this.changed());
    r.on('message', (m: RoomMessage) => this.message(m));
    r.on('end', () => { this.room = null; this.ph = 'lobby'; this.task = null; this.prog = {}; this.changed(); });
    this.keep();
  }
  /** Zapis w karcie, stan wspólny i dane telefonów po każdej zmianie. */
  private keep() {
    if (!this.room) return;
    this.room.setHostData({ ph: this.ph, task: this.task && { ...this.task, bank: null }, prog: this.prog } satisfies Saved);
    const s = JSON.stringify({ ph: this.ph, run: this.task?.run ?? '', lang: getLang() });
    if (this.cache.get('') !== s) { this.cache.set('', s); this.room.setState(JSON.parse(s)); }
    this.push(); this.changed();
  }
  /** Każdy telefon dostaje tylko własny wynik, a miejsce dopiero po zakończeniu. */
  private push() {
    if (this.timer) return;
    this.timer = window.setTimeout(() => {
      this.timer = 0;
      if (!this.room) return;
      const rows = this.ph === 'end' ? ranking(this.prog) : [];
      for (const { id } of this.room.people) {
        const p = this.prog[id], row = rows.find((x) => x.id === id);
        const d = JSON.stringify({ run: this.task?.run ?? '', n: p?.log.length ?? 0, score: p?.score ?? 0, streak: p?.streak ?? 0, best: p?.best ?? 0, ok: p?.ok ?? 0, ...(row ? { place: row.place, of: rows.length } : {}) });
        if (this.cache.get(id) !== d) { this.cache.set(id, d); this.room.setData(id, JSON.parse(d)); }
      }
    }, 120);
  }
  private message(m: RoomMessage) {
    const d = (m.data && typeof m.data === 'object' ? m.data : {}) as { r?: unknown; i?: unknown; e?: unknown };
    if (m.type !== 'log' || !Array.isArray(d.e) || !Number.isInteger(d.i) || d.e.length > 30) return m.reject('bad');
    if (this.ph !== 'play' || !this.task || d.r !== this.task.run) return m.reject('late');
    const list = d.e.map(cleanEntry);
    if (list.some((x) => !x)) return m.reject('bad');
    const p = addBatch(this.prog[m.from] ?? emptyProgress(m.person.nick), d.i as number, list as Entry[], this.task);
    this.prog = { ...this.prog, [m.from]: p };
    m.reply(p.log.length);
    this.keep();
  }

  /** Losuje zadania i zaczyna grę na wszystkich telefonach. False, gdy ustawienia nie zostawiają żadnej minigry. */
  start(s: Settings, bank: BankItem[], level: Level, count: number) {
    if (!this.room) return false;
    const seed = newSeed(), rounds = buildRounds({ ...s, disabledGames: [...s.disabledGames, ...NOT_ON_PHONE] }, 'class', level, count, bank, seed);
    if (!rounds.length) return false;
    const own = JSON.stringify(bank) !== JSON.stringify(defaultBank(getLang()));
    this.task = { run: seed.toString(36), lang: getLang(), level, rounds, rules: rulesOf(s), bank: own ? bank : null };
    this.prog = {}; this.ph = 'play';
    this.room.doc.clear(); this.room.doc.set('task', this.task);
    this.keep();
    return true;
  }
  finish() { if (this.ph === 'play') { this.ph = 'end'; this.keep(); } }
  lobby() { this.ph = 'lobby'; this.task = null; this.prog = {}; this.keep(); }
}
export const classRoom = new ClassRoom();
export const useClassRoom = () => { useSyncExternalStore(classRoom.subscribe, classRoom.snapshot); return classRoom; };
