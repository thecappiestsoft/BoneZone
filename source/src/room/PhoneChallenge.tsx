import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Flag, Play, RotateCcw, Smartphone, Trophy, Users } from 'lucide-react';
import type { BankItem, Level } from '../types';
import type { Settings } from '../engine/settings';
import { gameById, textFor } from '../minigames/registry';
import { getLang } from '../i18n';
import { levelText, tr } from './local';
import { lib, useClassRoom } from './host';
import { hardest, ranking, type Row } from './progress';

/** Ile miejsc widać na rzutniku; własne miejsce każda osoba ma na telefonie. */
const TOP = 10;
const pts = () => tr('pkt', 'pts');

/** Wyzwanie klasowe na telefonach: wszyscy grają naraz, ekran pokazuje kod, ranking na żywo i podium. */
export function PhoneChallenge({ settings, bank, level, reduceMotion, onExit }: { settings: Settings; bank: BankItem[]; level: Level; reduceMotion: boolean; onExit: () => void }) {
  const c = useClassRoom();
  const [n, setN] = useState(settings.classRounds);
  const [none, setNone] = useState(false);
  const start = () => setNone(!c.start(settings, bank, level, n));
  const close = () => { c.room?.end(); onExit(); };

  if (!c.room) {
    return (
      <div className="kr-open">
        <p>{tr(<>Klasa dołącza telefonami i gra <b>jednocześnie</b>, każdy dostaje <b>te same zadania</b>. Do 60 osób, bez kont, z losowanymi pseudonimami. Potrzebny jest internet. Poziom: </>, <>The class joins with phones and plays <b>at the same time</b>, everyone gets <b>the same tasks</b>. Up to 60 people, no accounts, random nicknames. Needs the internet. Level: </>)}<b>{levelText(level)}</b>.</p>
        {c.err && <p className="warn" role="alert">{c.err}</p>}
        <button className="btn start-btn" onClick={() => c.open()} disabled={c.busy}><Smartphone aria-hidden /> {c.busy ? tr('Łączę…', 'Connecting…') : tr('Otwórz pokój', 'Open a room')}</button>
      </div>
    );
  }

  const online = c.room.people.filter((p) => p.online);
  const total = c.task?.rounds.length ?? 0;
  const lost = c.room.status !== 'connected' && <p className="warn" role="alert">{c.room.status === 'reconnecting' ? tr('Brak połączenia, próbuję ponownie. Telefony grają dalej i doślą wyniki.', 'No connection, trying again. Phones keep playing and will send their results.') : lib.errorText(c.room.status, getLang())}</p>;

  if (c.ph === 'lobby') {
    return (
      <div className="kr-lobby">
        <RoomPanel key={c.room.code} />
        {lost}
        <div className="kr-go">
          <label className="field-row">{tr('Liczba minigier:', 'Mini-games:')}
            <input type="number" className="input small" min={3} max={30} value={n} onChange={(e) => setN(Math.max(3, Math.min(30, Number(e.target.value) || 3)))} />
          </label>
          {none && <p className="warn" role="alert">{tr('Brak minigier na telefony przy tych ustawieniach. Zmień kategorie lub typy w panelu nauczyciela.', 'No mini-games for phones match these settings. Change the topics or types in the teacher panel.')}</p>}
          <button className="btn start-btn" disabled={!online.length} onClick={start}><Play aria-hidden /> {tr('Rozpocznij na telefonach', 'Start on the phones')}</button>
        </div>
        <div className="kr-crew" aria-live="polite">
          <h2><Users aria-hidden /> {tr('W pokoju', 'In the room')}: {online.length}</h2>
          <div className={`name-chips ${online.length > 24 ? 'many' : ''}`}>{online.map((p) => <span key={p.id} className="kr-nick">{p.nick}</span>)}</div>
          {!online.length && <p className="muted">{tr('Czekam na pierwszy telefon.', 'Waiting for the first phone.')}</p>}
        </div>
        <People />
        <div className="row"><Twice className="btn ghost" text={tr('Zakończ pokój', 'End the room')} ask={tr('Na pewno zakończyć?', 'End it for everyone?')} onYes={close} /></div>
      </div>
    );
  }

  const rows = ranking(c.prog);
  if (c.ph === 'play') {
    const done = online.filter((p) => (c.prog[p.id]?.log.length ?? 0) >= total).length, all = online.length > 0 && done === online.length;
    const reveal = tr('Pokaż wyniki', 'Show the results');
    return (
      <div className="kr-play">
        <div className="row between">
          <h1><Trophy aria-hidden /> {tr('Klasa gra!', 'The class is playing!')}</h1>
          <p className="kr-code">{c.room.locked ? tr('Wejście zamknięte', 'Room locked') : <>{c.room.joinAddress} · <b>{c.room.displayCode}</b></>}</p>
        </div>
        {lost}
        <p className="kr-count" role="status">{all ? tr('Wszyscy skończyli!', 'Everyone has finished!') : <>{tr('Ukończyło', 'Finished')}: <b>{done}</b> {tr('z', 'of')} {online.length}</>}</p>
        <div className="kr-bar" aria-hidden><i style={{ transform: `scaleX(${online.length ? done / online.length : 0})` }} /></div>
        {rows.length ? <Board rows={rows.slice(0, TOP)} total={total} live still={reduceMotion} /> : <p className="muted">{tr('Pierwsze wyniki pojawią się po pierwszym zadaniu.', 'The first results will appear after the first task.')}</p>}
        <div className="row wrap">
          {all ? <button className="btn primary big" onClick={() => c.finish()} autoFocus><Flag aria-hidden /> {reveal}</button>
            : <Twice className="btn" text={reveal} ask={tr('Przerwać grę niedokończonym?', 'Stop those still playing?')} onYes={() => c.finish()} />}
        </div>
        <People />
      </div>
    );
  }

  const hard = c.task ? hardest(c.prog, total) : [];
  const avg = rows.length ? Math.round(rows.reduce((a, r) => a + r.acc, 0) / rows.length) : 0;
  return (
    <div className="kr-end">
      <h1><Trophy aria-hidden /> {tr('Ranking klasy', 'Class leaderboard')}</h1>
      {lost}
      {!rows.length ? <p className="muted">{tr('Nikt jeszcze nie zagrał.', 'Nobody has played yet.')}</p> : (
        <>
          <Podium rows={rows.slice(0, 3)} />
          {rows.length > 3 && <Board rows={rows.slice(3, TOP)} total={total} still={reduceMotion} />}
          <p className="muted">{tr('Średnia skuteczność klasy', 'Average class accuracy')}: <b>{avg}%</b>. {tr('Swoje miejsce każdy widzi na telefonie.', 'Everyone sees their own place on their phone.')}</p>
        </>
      )}
      {hard.length > 0 && c.task && (
        <section className="kr-hard">
          <h2>{tr('Najtrudniejsze dla klasy', 'Hardest for the class')}</h2>
          <ul>{hard.map((h) => { const g = gameById(c.task!.rounds[h.i].gameId); return <li key={h.i}><b>{g.name}</b> <span>{h.acc}% {tr('poprawnie', 'correct')}</span><p>{textFor(g.fact, c.task!.level)}</p></li>; })}</ul>
        </section>
      )}
      <div className="row wrap">
        <button className="btn primary" onClick={start} disabled={!online.length}><RotateCcw aria-hidden /> {tr('Rewanż (nowe zadania)', 'Rematch (new tasks)')}</button>
        <button className="btn" onClick={() => c.lobby()}>{tr('Pokaż kod', 'Show the code')}</button>
        <Twice className="btn ghost" text={tr('Zakończ pokój', 'End the room')} ask={tr('Na pewno zakończyć?', 'End it for everyone?')} onYes={close} />
      </div>
      {none && <p className="warn" role="alert">{tr('Brak minigier na telefony przy tych ustawieniach.', 'No mini-games for phones match these settings.')}</p>}
    </div>
  );
}

/** Kod, adres i QR z biblioteki pokoju. */
function RoomPanel() {
  const el = useRef<HTMLDivElement>(null), { room } = useClassRoom();
  useEffect(() => { if (!room || !el.current) return; const p = lib.ui.host(el.current, room, { lang: getLang(), end: false }); return () => p.destroy(); }, [room]);
  return <div ref={el} className="kr-lib" />;
}
/** Lista osób z usuwaniem; zwinięta, bo ten ekran jest zwykle na rzutniku. */
function People() {
  const el = useRef<HTMLDivElement>(null), { room } = useClassRoom();
  useEffect(() => { if (!room || !el.current) return; const p = lib.ui.people(el.current, room, { lang: getLang() }); return () => p.destroy(); }, [room]);
  return <details className="kr-people"><summary>{tr('Osoby w pokoju (usuwanie)', 'People in the room (removing)')}</summary><div ref={el} className="kr-lib" /></details>;
}
/** Przycisk z potwierdzeniem drugim kliknięciem. */
function Twice({ text, ask, onYes, className }: { text: string; ask: string; onYes: () => void; className: string }) {
  const [sure, setSure] = useState(false);
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 3500); return () => clearTimeout(t); }, [sure]);
  return <button className={className} onClick={() => (sure ? onYes() : setSure(true))}>{sure ? ask : text}</button>;
}

/** Lista wyników; przy zmianie miejsc wiersze przesuwają się na nowe pozycje. */
function Board({ rows, total, live, still }: { rows: Row[]; total: number; live?: boolean; still: boolean }) {
  const el = useRef<HTMLOListElement>(null), tops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const next = new Map<string, number>();
    el.current?.querySelectorAll<HTMLElement>('[data-id]').forEach((li) => {
      const id = li.dataset.id!, y = li.offsetTop, old = tops.current.get(id);
      next.set(id, y);
      if (!still && old !== undefined && old !== y) li.animate([{ transform: `translateY(${old - y}px)` }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.2,.9,.3,1)' });
    });
    tops.current = next;
  });
  return (
    <ol className="podium" ref={el}>
      {rows.map((r) => (
        <li key={r.id} data-id={r.id} className={`podium-row kr-row ${live ? `p${r.place}` : ''}`}>
          <span className="place">{r.place}</span>
          <b>{r.name}</b>
          <span>{r.score} {pts()}</span>
          <span>{live ? `${r.done}/${total}` : `${r.acc}%`}</span>
        </li>
      ))}
    </ol>
  );
}
/** Trzy pierwsze miejsca: wjeżdżają kolejno od trzeciego do pierwszego. */
function Podium({ rows }: { rows: Row[] }) {
  return (
    <ol className="kr-podium">
      {rows.map((r, i) => (
        <li key={r.id} className={`s${i + 1}`}>
          <b>{r.name}</b><span>{r.score} {pts()} · {r.acc}%</span>
          <div className="kr-step">{r.place}</div>
        </li>
      ))}
    </ol>
  );
}
