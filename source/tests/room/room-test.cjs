#!/usr/bin/env node
/* Wyzwanie klasowe na telefonach w prawdziwej przeglądarce, przez lokalny broker, bez internetu. Najpierw zbuduj grę.
   node tests/room/room-test.cjs [gra|powrot|baza|ekran [szer=360 wys=640]|tlum [osoby=60]]   Bez argumentu: wszystkie części naraz. SHOTS=katalog zapisuje zrzuty. */
'use strict';
const path = require('path'), fs = require('fs'), PARTS = ['gra', 'powrot', 'baza', 'ekran', 'tlum'], part = process.argv[2];
if (!part) {
  const { spawn } = require('child_process');
  Promise.all(PARTS.map(p => new Promise(r => { let out = ''; const c = spawn(process.execPath, [__filename, p]); c.stdout.on('data', d => { out += d; }); c.stderr.on('data', d => { out += d; }); c.on('close', code => r({ out, code })); }))).then(rs => { console.log(rs.map(r => r.out.trim()).join('\n\n')); process.exit(rs.some(r => r.code) ? 1 : 0); });
  return;
}
const root = path.join(__dirname, '..', '..'), local = fs.readFileSync(path.join(root, 'src/room/local.ts'), 'utf8'), APP = /APP = '(\w+)'/.exec(local)[1], PX = APP + '.';
const FILE = 'file:///' + (APP === 'bloodrush' ? path.join(root, 'index.html') : path.join(root, '..', 'offline', 'bone-zone-offline.html')).replace(/\\/g, '/');
const J = JSON.stringify; let bad = 0; const ok = (c, t, i) => { if (!c) bad++; console.log((c ? '  ok   ' : '  BŁĄD ') + t + (c || i === undefined ? '' : ' | ' + J(i))); };
const TXT = 'document.body.innerText', byText = t => `[...document.querySelectorAll('button')].find(b=>${t}.test(b.textContent))`;
const ONLY = ['true-false', 'quick-quiz', 'odd-one-out'];

(async () => {
  await import('file:///' + path.join(root, 'src/room/kapi-room.js').replace(/\\/g, '/')); const K = globalThis.CappyRoom;
  const B = await require('./broker.cjs').start(), c = await require('./chrome.cjs')(), { wait } = c, URL_ = FILE + '?broker=' + new URL(B.url).port; console.log(APP + ': ' + part);
  const press = (t, re) => t.ev(`(()=>{const b=${byText(re)};if(!b||b.disabled)throw new Error('brak przycisku '+${J(String(re))});b.click()})()`);
  const begin = async (set = {}, extra = '') => {
    const t = await c.tab(URL_, 1280, 720), ids = [...fs.readFileSync(path.join(root, 'src/minigames/registry.ts'), 'utf8').matchAll(/id: '([^']+)', name/g)].map(m => m[1]);
    await t.ev(`localStorage.setItem('${PX}settings.v1',${J(J({ lang: 'pl', theme: 'dark', timeMode: 'fixed', fixedTime: 6, feedbackSeconds: 0.4, classRounds: 3, disabledGames: ids.filter(x => !ONLY.includes(x)), ...set }))});${extra}1`);
    await t.reload(); ok(c.requests.every(u => !/^ws/.test(u)) && !(await t.ev(`!!sessionStorage.length`)), 'bez pokoju nic się nie łączy');
    await t.click('.mode-card:last-child'); await t.click('.start-btn'); await t.until(`document.querySelector('.kr-modes')`); await t.click('.kr-modes button:last-child'); await t.click('.kr-open .start-btn'); await t.until(`document.querySelector('.kr-lobby')`); return t;
  };
  const link = t => t.ev(`(()=>{const s=JSON.parse(sessionStorage.getItem('kapiroom.host.${APP}'));return 'kr='+s.code})()`), phone = async t => { const p = await c.pupil(URL_ + '#' + await link(t), 375, 667); await p.until(`document.querySelector('.kr-wait')`, 15000); return p; };
  const go = async (t, ...P) => { await t.until(`!document.querySelector('.kr-lobby .start-btn')?.disabled`); await t.click('.kr-lobby .start-btn'); await Promise.all(P.map(p => p.until(`document.querySelector('.runner')`))); };
  const nr = p => p.ev(`+(document.querySelector('.hud-round')?.textContent||'99').split('/')[0]`), score = p => p.ev(`+document.querySelector('.hud-score').textContent`);
  /** odpowiada na jedno zadanie (także złożone z kilku zdań) pierwszą lub drugą odpowiedzią i czeka na werdykt */
  const answer = async (p, k = 0) => { await p.until(`document.querySelector('.game-area:not(.frozen) button')`); const at = await nr(p), next = `document.querySelector('.feedback')||!document.querySelector('.runner')||+document.querySelector('.hud-round').textContent.split('/')[0]!==${at}`; for (let i = 0; i < 60 && !(await p.ev('!!(' + next + ')')); i++) { await p.ev(`document.querySelectorAll('.game-area:not(.frozen) button')[${k}]?.click()`); await wait(80); } await p.until(next); };
  const play = async (p, n, k) => { for (let i = 0; i < n; i++) { const at = await nr(p); await answer(p, k); await p.until(`!document.querySelector('.runner')||+(document.querySelector('.hud-round').textContent.split('/')[0])>${at}`); } };
  const rows = t => t.ev(`[...document.querySelectorAll('.kr-row,.kr-podium li')].map(r=>r.innerText.replace(/\\s+/g,' '))`);
  try {
    if (part === 'gra') {
      const t = await begin({ feedbackSeconds: 1.2 }); await t.shot(APP + '-pokoj-pusty'); ok(await t.ev(`document.querySelector('.kr-lobby .start-btn').disabled`), 'bez telefonów nie da się zacząć'); const [a, b] = await Promise.all([phone(t), phone(t)]); await t.until(`document.querySelectorAll('.kr-nick').length===2`); await wait(300); await t.shot(APP + '-pokoj'); await a.shot(APP + '-tel-czeka');
      const nick = await a.ev(`document.querySelector('.kr-me').textContent`); ok((await t.ev(`document.querySelector('.kr-crew').innerText`)).includes(nick), 'pseudonim z telefonu widać na ekranie klasy', nick);
      await go(t, a, b); await a.shot(APP + '-tel-zapowiedz'); await Promise.all([a, b].map(p => p.until(`document.querySelector('.game-area')`)));
      const q = p => p.ev(`document.querySelector('.game-area').innerText`); ok(await q(a) === await q(b), 'oba telefony mają to samo zadanie'); ok(!(await a.ev(`!!document.querySelector('.hud .icon-btn')`)), 'na telefonie nie ma pauzy');
      await a.shot(APP + '-tel-gra'); await answer(a, 0); await a.until(`document.querySelector('.feedback')`); await a.shot(APP + '-tel-werdykt'); await t.until(`document.querySelector('.kr-row')`); ok(true, 'ranking na żywo po pierwszym zadaniu'); const s1 = await score(a); ok((await rows(t)).some(r => r.includes(` ${s1} pkt`)), 'punkty na ekranie klasy i telefonie są takie same', [s1, await rows(t)]);
      await a.until(`document.querySelector('.hud-round')?.textContent[0]==='2'`); await Promise.all([play(a, 2, 1), play(b, 3, 1)]); await a.until(`/Gotowe/.test(${TXT})`); await t.until(`/Wszyscy skończyli/.test(${TXT})`); await t.shot(APP + '-ranking'); await a.shot(APP + '-tel-gotowe');
      ok(!/miejsce/.test(await a.ev(TXT)), 'miejsce jest tajne do końca gry'); await press(t, /Pokaż wyniki/); await a.until(`document.querySelector('.kr-place')`); await b.until(`document.querySelector('.kr-place')`); await wait(2600); await t.shot(APP + '-podium'); await a.shot(APP + '-tel-koniec');
      const pa = +(await a.ev(`document.querySelector('.kr-place b').textContent`)), pb = +(await b.ev(`document.querySelector('.kr-place b').textContent`)); ok(pa + pb === 3 || (pa === 1 && pb === 1), 'telefony znają swoje miejsca', [pa, pb]);
      await press(t, /Rewanż/); await Promise.all([a, b].map(p => p.until(`document.querySelector('.runner')`))); ok(await nr(a) === 1 && await score(a) === 0, 'rewanż zaczyna od zera'); const d = await phone(t).catch(() => null); ok(d === null || await d.ev(`!!document.querySelector('.runner,.kr-wait')`), 'spóźniona osoba wchodzi do gry');
      ok(!(await a.ev(`localStorage.getItem('${PX}results.v1')`)), 'telefon nie zapisuje wyników w pamięci gry'); await play(a, 1, 0); await press(t, /Pokaż wyniki/); await press(t, /Przerwać/); await a.until(`document.querySelector('.kr-place')`); ok(true, 'nauczyciel może przerwać grę wcześniej');
      await press(t, /Zakończ pokój/); await press(t, /Na pewno/); await a.until(`/zamknięty/.test(${TXT})`); await t.until(`document.querySelector('.menu')`); ok(true, 'zakończenie pokoju: telefon widzi komunikat, ekran wraca do menu');
      for (const w of [320, 375, 768]) { await a.size(w, 667); if (await a.ev('document.documentElement.scrollWidth>innerWidth')) ok(false, 'wystaje przy ' + w); }
    }
    if (part === 'powrot') {
      const t = await begin({ classRounds: 6 }), a = await phone(t), b = await phone(t); await go(t, a, b); await play(a, 2, 0); const s = await score(a); await t.until(`/2\\/6/.test(${TXT})`);
      await a.reload(); await a.until(`document.querySelector('.runner')`, 15000); ok(await nr(a) === 3 && await score(a) === s, 'odświeżony telefon wraca do tego samego zadania z punktami', [await nr(a), await score(a), s]);
      await t.reload(); await t.until(`document.querySelector('.kr-play')`, 20000); ok((await rows(t)).some(r => r.includes(` ${s} pkt`)), 'odświeżony ekran klasy pamięta wyniki', [s, await rows(t)]);
      await play(a, 1, 1); await t.until(`/3\\/6/.test(${TXT})`, 20000); ok(true, 'po powrocie ekranu telefony grają dalej');
      B.cut(); await play(a, 1, 0); await t.until(`/4\\/6/.test(${TXT})`, 25000); ok(true, 'wynik zdobyty bez połączenia dochodzi po jego powrocie'); const x = await score(a); await t.until(`[...document.querySelectorAll('.kr-row')].some(r=>/ ?${x} pkt/.test(r.innerText))`); ok(true, 'punkty nadal się zgadzają');
      await t.ev(`document.querySelector('.kr-people').open=true`); await t.ev(`(()=>{const r=document.querySelector('.kr-people .kr-lib>div').shadowRoot;const k=[...r.querySelectorAll('li:nth-child(2) button')].pop();k.click();k.click()})()`); await b.until(`/usunęła ten telefon/.test(${TXT})`); ok(true, 'usunięta osoba widzi komunikat');
    }
    if (part === 'baza') {
      const item = i => ({ id: 'wlasne-' + i, type: 'tf', levels: ['primary', 'highschool', 'technical'], category: CAT, explanation: '<img src=x onerror=window.__zle=1>', statement: `Moje pytanie ${i} <b>x</b>`, answer: true }), CAT = /'(\w[\w-]*)'/.exec(/type Category =\s*([\s\S]*?);/.exec(fs.readFileSync(path.join(root, 'src/types.ts'), 'utf8'))[1])[1];
      const t = await begin({ disabledGames: undefined, gameTypes: ['logic'], lang: 'en', ...{} }, `localStorage.setItem('${PX}bank.en.v1',${J(J([1, 2, 3, 4, 5, 6, 7, 8].map(item)))});{const s=JSON.parse(localStorage['${PX}settings.v1']);s.disabledGames=${J([...fs.readFileSync(path.join(root, 'src/minigames/registry.ts'), 'utf8').matchAll(/id: '([^']+)', name/g)].map(m => m[1]).filter(x => x !== 'true-false'))};s.pointsCorrect=300;localStorage['${PX}settings.v1']=JSON.stringify(s)}`);
      const a = await phone(t); await go(t, a); await a.until(`document.querySelector('.game-area button')`); ok(/Moje pytanie \d <b>x<\/b>/.test(await a.ev(TXT)), 'telefon gra zadaniami z bazy nauczyciela, a znaczniki są zwykłym tekstem'); ok(/True|TRUE/i.test(await a.ev(TXT)) && await a.ev(`document.documentElement.lang`) === 'en', 'telefon przejmuje język klasy');
      for (let i = 0; i < 9 && !(await a.ev(`!!document.querySelector('.feedback')`)); i++) { await a.ev(`document.querySelector('.game-area:not(.frozen) .tf-true')?.click()`); await wait(420); } await a.until(`document.querySelector('.feedback')`); ok(await score(a) >= 300, 'punktacja nauczyciela działa na telefonie', await score(a)); ok(!(await a.ev('window.__zle')), 'opis zadania nie uruchamia kodu'); await t.until(`document.querySelector('.kr-row')`); ok((await rows(t))[0].includes(` ${await score(a)} pts`), 'i na ekranie klasy');
      const g = await K.join((await link(t)).slice(3), { app: APP, storage: null, brokers: [B.url] }); const run = g.state.run, send = d => g.send('log', d).then(x => x, e => 'nie:' + e.detail); ok(await send({ r: run, i: 0, e: [{ s: 1, o: 1, t: 5, m: 0 }] }) === 'nie:bad' && await send({ r: run, i: 0, e: [{ s: 1, o: 0, t: -5, m: 0 }] }) === 'nie:bad' && await send({ r: 'x', i: 0, e: [] }) === 'nie:late' && await send({ r: run, i: 0, e: 'x' }) === 'nie:bad', 'błędne wpisy są odrzucane');
      ok(await send({ r: run, i: 2, e: [{ s: 1, o: 0, t: 900, m: 0 }] }) === 0, 'nie da się pominąć zadania'); await send({ r: run, i: 0, e: Array(30).fill({ s: 1, o: 0, t: 900, m: 0 }) }); ok(await send({ r: run, i: 0, e: [] }) === 3, 'nie da się dopisać więcej zadań, niż jest w grze'); ok(!J(g.data).includes('place'), 'dane telefonu nie zdradzają miejsca'); ok(!J(g.state).includes('score'), 'stan wspólny nie zawiera wyników');
    }
    if (part === 'ekran') { // każda minigra na małym telefonie: mieści się bez przewijania, a jedno stuknięcie od razu coś robi
      const w = +process.argv[3] || 360, h = +process.argv[4] || 640, set = J(J({ lang: process.argv[5] || 'pl', theme: 'dark', timeLimitEnabled: false, animations: false })), zle = [], stuk = [];
      const open = async t => { await t.reload(); await t.ev(`document.querySelector('.menu')&&[...document.querySelectorAll('button')].find(b=>/nauczyciel|teacher/i.test(b.textContent)).click()`); await t.until(`document.querySelector('[role=tab],.tabs button')`); await t.ev(`(async()=>{for(const b of document.querySelectorAll('[role=tab],.tabs button')){b.click();await new Promise(r=>setTimeout(r,60));if(document.querySelector('.test-btns'))return}})()`); };
      const T = await Promise.all([0, 1, 2, 3].map(async () => { const t = await c.pupil(URL_, w, h); await t.ev(`localStorage.setItem('${PX}settings.v1',${set})`); return t; })); await open(T[0]);
      const jobs = await T[0].ev(`[...document.querySelectorAll('.test-btns')].map((x,i)=>[i,x.closest('li').querySelector('b,strong,.name')?.textContent||x.closest('li').innerText.split('\\n')[1]])`), N = jobs.length;
      await Promise.all(T.map(async t => { while (jobs.length) { const [i, name] = jobs.shift(); await open(t); await t.ev(`[...document.querySelectorAll('.test-btns')[${i}].querySelectorAll('button')].pop().click()`); await t.until(`document.querySelector('.game-area')`); await wait(250);
        const m = await t.ev(`({h:document.documentElement.scrollHeight,w:document.documentElement.scrollWidth})`); if (m.h > h || m.w > w) zle.push(name + ' ' + J(m));
        const at = await t.ev(`(()=>{const e=document.querySelector('.sort-bins button,.game-area .tray .chip:not(.numbered),.bubble,.toggles button');if(!e)return 0;const r=e.getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2,Math.min(r.width,r.height)]})()`);
        if (at) { await t.ev(`(window.__ev=[],window.__zm=0,['pointerdown','pointerup','click'].forEach(n=>addEventListener(n,e=>__ev.push(n+' '+e.target.className),true)),new MutationObserver(()=>{__zm++}).observe(document.querySelector('.game-area'),{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class']}),1)`); for (const type of ['mousePressed', 'mouseReleased']) await c.cdp('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: 'left', clickCount: 1 }, t.s); let ruch = false; for (let k = 0; k < 40 && !ruch; k++) { ruch = await t.ev('window.__zm>0'); if (!ruch) await wait(30); } stuk.push(name); if (!ruch) zle.push(name + ': stuknięcie nic nie zrobiło ' + J(await t.ev('window.__ev'))); if (at[2] < 40) zle.push(name + ': pole ' + Math.round(at[2]) + ' px'); } } }));
      ok(!zle.length, `${N} minigier mieści się na ekranie ${w}×${h}, a w ${stuk.length} wystarcza jedno stuknięcie`, zle);
    }
    if (part === 'tlum') {
      const N = +process.argv[3] || 60; B.delay = 40; const t = await begin({ classRounds: 5 }), code = await link(t), med = a => { a.sort((x, y) => x - y); return `mediana ${a[a.length >> 1]} ms, najdłużej ${a[a.length - 1]} ms`; };
      const T = [], G = await Promise.all(Array.from({ length: N }, async (_, i) => { await wait(i * 100); const s = Date.now(), g = await K.join(code.slice(3), { app: APP, storage: null, brokers: [B.url] }); T.push(Date.now() - s); return g; })); await t.until(`document.querySelectorAll('.kr-nick').length===${N}`); ok(true, `${N} osób w pokoju, dołączenie: ${med(T)}`); ok(new Set(G.map(g => g.me.nick)).size === N, 'każdy pseudonim jest inny'); await t.shot(APP + '-tlum-pokoj');
      const D = [], s0 = Date.now(), ready = Promise.all(G.map(g => new Promise(r => { const f = () => { if (g.state.ph === 'play' && g.doc.get('task')?.run === g.state.run) { D.push(Date.now() - s0); r(); } }; g.on('state doc', f); f(); }))); await t.click('.kr-lobby .start-btn'); await ready; ok(true, `zadania na wszystkich telefonach: ${med(D)}`);
      const run = G[0].state.run, L = []; for (let i = 0; i < 5; i++) await Promise.all(G.map(async (g, k) => { await wait((k * 37) % 1000); const s = Date.now(), n = await g.send('log', { r: run, i, e: [{ s: (k * 7 + i) % 3 ? 1 : 0, o: 0, t: 800 + k * 40, m: k % 2 }] }); L.push(Date.now() - s); if (n !== i + 1) ok(false, 'zły numer zadania', n); if (i === 2 && k === 0) await t.shot(APP + '-tlum-gra'); }));
      ok(true, `${L.length} wyników zadań, potwierdzenie: ${med(L)}`); await t.until(`/Wszyscy skończyli/.test(${TXT})`); await press(t, /Pokaż wyniki/); const end = Date.now(); while (!G.every(g => g.data?.place)) { if (Date.now() - end > 10000) throw new Error('nie wszyscy znają miejsce'); await wait(20); } ok(G.every(g => g.data.of === N && g.data.n === 5), `każda osoba zna swoje miejsce po ${Date.now() - end} ms`);
      const best = Math.max(...G.map(g => g.data.score)); ok(G.filter(g => g.data.score === best).some(g => g.data.place === 1), 'pierwsze miejsce ma najwyższy wynik'); await wait(2600); await t.shot(APP + '-tlum-podium'); G.forEach(g => g.leave());
    }
    ok(!c.errors.length, 'brak błędów na stronach', c.errors);
  } catch (e) { ok(false, 'przerwane: ' + e.message, c.errors); }
  await c.close(); await B.close(); process.exit(bad ? 1 : 0);
})();
