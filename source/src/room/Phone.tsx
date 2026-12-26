/** Ekran ucznia: dołączanie kodem, gra tymi samymi zadaniami co reszta klasy, własny wynik. */
import { memo, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Star, Volume2, VolumeX } from 'lucide-react';
import type { RoundLog } from '../types';
import type { GuestRoom } from './kapi-room.js';
import { loadSettings } from '../engine/settings';
import { rankFor } from '../engine/scoring';
import { configureSound } from '../engine/sound';
import { GameRunner } from '../engine/GameRunner';
import { MINIGAMES } from '../minigames/registry';
import { Footer, Logo } from '../components/Logo';
import { getLang, setLang, type Lang } from '../i18n';
import { TITLE, defaultBank, tr } from './local';
import { lib, roomConfig } from './host';
import { cleanTask, type Entry, type Task } from './progress';

export const isPhone = () => location.hash === '#dolacz' || !!lib.parseJoin(location.hash);
const num = (x: unknown) => (typeof x === 'number' && isFinite(x) ? Math.max(0, Math.round(x)) : 0);
const useLang = (l: Lang) => { setLang(l); document.documentElement.lang = l; };

export function Phone() {
  const [own] = useState(loadSettings);
  const [lang, pickLang] = useState<Lang>(own.lang);
  const [room, setRoom] = useState<GuestRoom | null>(null);
  const [ready, setReady] = useState(false);
  useLang(lang);
  useEffect(() => {
    document.title = TITLE;
    document.documentElement.setAttribute('data-app-theme', own.theme);
    document.documentElement.setAttribute('data-theme', own.theme);
    const link = lib.parseJoin(location.hash);
    lib.resumeJoin(roomConfig()).then((g) => { if (g && (!link || link.code === g.code)) setRoom(g); else g?.leave(); }, () => { /* tamtego pokoju już nie ma */ }).finally(() => setReady(true));
  }, [own]);
  return (
    <div className="app screen-phone">
      <div className="app-body">
        {room ? <Seat room={room} onLang={pickLang} onLeave={() => setRoom(null)} />
          : ready ? <Join key={lang} onJoin={setRoom} lang={lang} onLang={pickLang} /> : <div className="page center"><Logo small /><p>{tr('Łączę…', 'Connecting…')}</p></div>}
      </div>
      <Footer />
    </div>
  );
}

function Join({ onJoin, lang, onLang }: { onJoin: (g: GuestRoom) => void; lang: Lang; onLang: (l: Lang) => void }) {
  const el = useRef<HTMLDivElement>(null), done = useRef(onJoin);
  done.current = onJoin;
  useEffect(() => {
    const f = lib.ui.join(el.current!, roomConfig(), { nick: false, lang: getLang(), onJoin: (g: GuestRoom) => done.current(g) });
    if (lib.parseJoin(location.hash)) f.submit();
    return () => f.destroy();
  }, []);
  return (
    <div className="page center">
      <Logo small />
      <p>{tr('Wpisz kod z ekranu. Bez konta i bez nazwiska: pseudonim wylosuje aplikacja.', 'Enter the code on the screen. No account and no surname: the app picks a nickname for you.')}</p>
      <div ref={el} className="kr-lib kr-join" />
      <div className="row">
        <button className="btn ghost" onClick={() => onLang(lang === 'pl' ? 'en' : 'pl')}>{lang === 'pl' ? 'English' : 'Polski'}</button>
        <button className="btn ghost" onClick={() => { location.hash = ''; }}>{tr('Gram bez klasy', 'Play on my own')}</button>
      </div>
    </div>
  );
}

interface StartAt { idx: number; score: number; streak: number; best: number }
/** Sama gra. Osobno i w memo, żeby wiadomości z pokoju nie przerywały jej odliczania. */
const Run = memo(function Run({ task, startAt, onRound, onDone }: { task: Task; startAt: StartAt; onRound: (r: RoundLog) => void; onDone: () => void }) {
  const [own] = useState(loadSettings);
  const settings = useMemo(() => ({ ...own, ...task.rules, allowPause: false }), [own, task]);
  const still = !own.animations || matchMedia('(prefers-reduced-motion: reduce)').matches;
  return <GameRunner settings={settings} bank={task.bank ?? defaultBank(task.lang)} mode="class" level={task.level} rounds={task.rounds} skipIntro reduceMotion={still} startAt={startAt} onRound={onRound} onFinish={onDone} onQuit={onDone} onRestart={onDone} />;
});

function Seat({ room, onLang, onLeave }: { room: GuestRoom; onLang: (l: Lang) => void; onLeave: () => void }) {
  const [, redraw] = useReducer((x: number) => x + 1, 0);
  const [settings] = useState(loadSettings);
  const [sound, setSound] = useState(false); // cała klasa naraz: dźwięk dopiero na życzenie
  const [ended, setEnded] = useState('');
  const task = useRef<Task | null>(null);
  /** Przebieg od zadania nr base; acked = tyle zadań ma już komputer nauczyciela. */
  const mine = useRef({ run: '', base: 0, log: [] as Entry[], acked: 0, busy: false, from: { idx: 0, score: 0, streak: 0, best: 0 } as StartAt, over: false });

  const st = (room.state && typeof room.state === 'object' ? room.state : {}) as Record<string, unknown>;
  const d = (room.data && typeof room.data === 'object' ? room.data : {}) as Record<string, unknown>;
  const lang: Lang = st.lang === 'en' ? 'en' : 'pl';
  useEffect(() => { onLang(lang); }, [lang, onLang]);

  const sync = async () => {
    const m = mine.current, run = m.run;
    if (m.busy || m.acked >= m.base + m.log.length) return;
    m.busy = true;
    try {
      const n = await room.send('log', { r: run, i: m.acked, e: m.log.slice(m.acked - m.base) });
      if (m === mine.current) { const next = num(n); m.busy = false; if (next >= m.base && next !== m.acked) { m.acked = next; void sync(); } }
    } catch { m.busy = false; /* gra już zakończona albo brak sieci: ponowi się przy następnym zadaniu lub zdarzeniu */ }
  };
  useEffect(() => {
    const f = () => { redraw(); if (room.status === 'connected') void sync(); };
    const off = ['state', 'data', 'me', 'doc', 'status', 'end'].map((e) => room.on(e, f));
    f();
    return () => off.forEach((x) => x());
  }, [room]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => configureSound(sound, settings.volume), [sound, settings.volume]);
  // ekran nie gaśnie w czasie gry, jeśli przeglądarka na to pozwala
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const on = () => { if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then((l) => { lock = l; }, () => { /* bez blokady też działa */ }); };
    on(); document.addEventListener('visibilitychange', on);
    return () => { document.removeEventListener('visibilitychange', on); void lock?.release(); };
  }, []);

  const syncNow = useRef(sync);
  syncNow.current = sync;
  const onRound = useCallback((r: RoundLog) => {
    mine.current.log.push({ s: r.success ? 1 : 0, o: r.timeout ? 1 : 0, t: Math.min(36e5, Math.max(0, Math.round(r.timeMs))), m: Math.min(999, r.mistakes) });
    void syncNow.current();
  }, []);
  const onDone = useCallback(() => { mine.current.over = true; setEnded(mine.current.run); }, []);

  if (!['connected', 'reconnecting', 'connecting'].includes(room.status)) {
    const text = ({ ended: tr('Pokój jest zamknięty. Dziękujemy za grę!', 'The room is closed. Thanks for playing!'), kicked: tr('Osoba prowadząca usunęła ten telefon z pokoju.', 'The host removed this phone from the room.'), replaced: tr('Gra jest otwarta w innej karcie.', 'The game is open in another tab.') } as Record<string, string>)[room.status] ?? lib.errorText(room.status, getLang());
    return <div className="page center"><Logo small /><p>{text}</p><button className="btn primary" onClick={onLeave}>{tr('Dołącz do pokoju', 'Join a room')}</button></div>;
  }

  const run = typeof st.run === 'string' ? st.run : '', ph = st.ph;
  const raw = room.doc.get('task') as { run?: unknown } | undefined;
  if (run && raw?.run === run && task.current?.run !== run) task.current = cleanTask(raw, (id) => MINIGAMES.some((g) => g.id === id));
  const t = task.current?.run === run ? task.current : null;
  const mineData = d.run === run;
  if (t && mineData && mine.current.run !== run) {
    const n = Math.min(num(d.n), t.rounds.length);
    mine.current = { run, base: n, log: [], acked: n, busy: false, from: { idx: n, score: num(d.score), streak: num(d.streak), best: num(d.best) }, over: n >= t.rounds.length };
  }
  const nick = lib.cleanText(String(room.me?.nick ?? ''), 32);
  const lost = room.status !== 'connected' && <p className="warn kr-lost" role="status">{tr('Brak połączenia. Graj dalej, wyniki doślą się same.', 'No connection. Keep playing, your results will be sent later.')}</p>;

  if (ph === 'play' && t && mine.current.run === run && !mine.current.over && ended !== run) return <>{lost}<Run key={run} task={t} startAt={mine.current.from} onRound={onRound} onDone={onDone} /></>;

  const total = t?.rounds.length ?? 0, n = mineData ? num(d.n) : 0, acc = n ? Math.round((num(d.ok) / n) * 100) : 0;
  const stats = n > 0 && (
    <div className="stat-grid kr-stats">
      <div><b>{num(d.score)}</b><span>{tr('punkty', 'points')}</span></div><div><b>{acc}%</b><span>{tr('skuteczność', 'accuracy')}</span></div><div><b>×{num(d.best)}</b><span>COMBO</span></div>
    </div>
  );
  return (
    <div className="page center kr-wait" key={String(ph) + run}>
      <Logo small />
      {lost}
      <p className="muted">{tr('Twój pseudonim', 'Your nickname')}</p>
      <div className="player-name kr-me">{nick}</div>
      {ph === 'end' ? (
        <>
          {num(d.place) > 0 && mineData ? <><div className="kr-place"><small>{tr('miejsce', 'place')}</small><b>{num(d.place)}</b><small>{tr('z', 'of')} {num(d.of)}</small></div>
            <div className="stars" aria-label={`${rankFor(acc).stars}/5`}>{[1, 2, 3, 4, 5].map((i) => <Star key={i} className={i <= rankFor(acc).stars ? 'on' : ''} fill="currentColor" aria-hidden />)}</div><p className="rank">{rankFor(acc).title}</p></>
            : <p>{tr('Gra się skończyła. Zagrasz w następnej!', 'The game is over. Join the next one!')}</p>}
          {stats}
        </>
      ) : ph === 'play' ? (
        raw?.run === run && !t ? <p className="warn">{tr('Ta strona ma inną wersję gry niż ekran klasy. Odśwież ją.', 'This page has a different game version than the class screen. Refresh it.')}</p>
          : t && mine.current.over ? <><h2>{tr('Gotowe!', 'Done!')}</h2>{stats}<p>{n < total ? tr('Wysyłam wyniki…', 'Sending your results…') : tr('Poczekaj, aż skończy reszta klasy. Ranking pojawi się na dużym ekranie.', 'Wait for the rest of the class. The leaderboard will appear on the big screen.')}</p></>
            : <p>{tr('Pobieram zadania…', 'Loading the tasks…')}</p>
      ) : <><p className="kr-pulse">{tr('Jesteś w pokoju! Czekaj na start.', 'You are in! Wait for the start.')}</p><p className="muted">{tr('Wszyscy dostaną te same zadania. Liczą się poprawność i szybkość.', 'Everyone gets the same tasks. Accuracy and speed count.')}</p><p className="muted">{tr('Trzymaj telefon pionowo.', 'Hold your phone upright.')}</p></>}
      <button className="btn ghost" aria-pressed={sound} onClick={() => setSound(!sound)}>{sound ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />} {sound ? tr('Dźwięk włączony', 'Sound on') : tr('Dźwięk wyłączony', 'Sound off')}</button>
    </div>
  );
}
