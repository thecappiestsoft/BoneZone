# 🦴 BONE ZONE: Misja Szkielet

🌐 **Opis, zrzuty ekranu i wskazówki dla nauczycieli:** [Bone Zone na CappySoft.pl](https://cappysoft.pl/2026/11/08/bone-zone/)

Alarm w pracowni anatomii – szkielet się rozsypał i tylko Ty możesz go złożyć z powrotem!

**Bone Zone** to dynamiczna gra edukacyjna o układzie kostnym człowieka: seria krótkich minigier na czas (38 + finał „Wielki Szkielet”) dla szkoły podstawowej (kl. 7–8), liceum i technikum. Wersja polska i angielska, motyw jasny i ciemny, panel nauczyciela z edytowalną bazą zadań. Działa w przeglądarce – bez logowania, serwera i instalacji. Cała klasa może grać naraz na telefonach.

© 2026 CappySoft.pl

---

## Struktura repozytorium

```
bone-zone/
├── index.html              ← GOTOWA GRA – tę stronę serwuje GitHub Pages
├── assets/                 ← skrypt i style gry (wygenerowane – nie edytuj ręcznie)
│   ├── bone-zone.js
│   └── bone-zone.css
├── offline/
│   └── bone-zone-offline.html   ← cała gra w jednym pliku (dwuklik, bez internetu)
├── .nojekyll               ← GitHub Pages serwuje pliki bez przetwarzania
├── README.md               ← ten plik
└── source/                 ← KOD ŹRÓDŁOWY – tu wprowadzasz zmiany
    ├── index.html          ← szablon strony (punkt wejścia Vite)
    ├── package.json        ← skrypty: dev, build, deploy, test
    ├── vite.config.ts
    ├── scripts/deploy.mjs  ← kopiuje zbudowaną grę do katalogu głównego
    ├── tests/logic.test.ts ← testy logiki i kompletności tłumaczeń
    ├── tests/room/         ← testy gry na telefonach
    └── src/
        ├── App.tsx               nawigacja między ekranami, język, motyw
        ├── main.tsx              start aplikacji
        ├── types.ts              typy wspólne
        ├── components/           menu, podsumowanie, odznaki, wyzwanie klasowe,
        │                         przełączniki języka (LangSwitch) i motywu (ThemeSwitch)
        ├── engine/               silnik: GameRunner, punktacja, losowanie rund, ustawienia,
        │                         baza zadań, dźwięki, odznaki, pierwsza pomoc (firstAid.ts)
        ├── minigames/            każda minigra w osobnym pliku + registry.ts (lista minigier)
        │   └── common/           grafiki SVG (Art.tsx), schematy (Diagrams.tsx),
        │                         przeciągnij/kliknij, sortownik, łączenie par…
        ├── data/
        │   ├── questions.ts      domyślna baza zadań (PL)
        │   ├── content.ts        schematy, łańcuchy kości, kryteria, nawyki…
        │   └── catalog.ts        poziomy, kategorie, typy minigier
        ├── i18n/                 wersja angielska
        │   ├── index.ts          L(pl, en) i t(pl) – mechanizm tłumaczeń
        │   ├── dict.ts           słownik treści PL → EN
        │   ├── bankDict.ts       tłumaczenie bazy zadań
        │   └── registryEn.ts     angielskie nazwy i opisy minigier
        ├── room/                 wyzwanie na telefonach: ekran klasy i ucznia, wyniki, CappyRoom
        ├── teacher/              panel nauczyciela i edytor bazy zadań
        └── styles/app.css        cała oprawa graficzna (motyw ciemny i jasny – zmienne CSS na górze pliku)
            styles/phone.css      minigry na telefonie: jedno stuknięcie, bez przewijania
```

## Gra na telefonach

Wyzwanie klasowe ma dwa sposoby gry: **przy jednym stanowisku** (kolejno, bez internetu) i **na telefonach, wszyscy naraz** (do 80 osób, sprawdzone przy 60).

1. Wybierz „Wyzwanie klasowe” → „Na telefonach, wszyscy naraz” → otwórz pokój. Na ekranie pojawi się kod QR, adres i kod pokoju.
2. Uczniowie skanują kod QR albo otwierają stronę gry i wybierają „Dołącz telefonem”. Nie zakładają kont i niczego nie wpisują poza kodem – każda osoba dostaje wylosowany pseudonim.
3. Po starcie wszyscy rozwiązują te same minigry we własnym tempie, a na ekranie klasy widać ranking na żywo. Potem jest podium i lista zadań, które poszły klasie najgorzej. Swoje miejsce każda osoba widzi tylko u siebie.

Poziom, czas, punktacja, kategorie i baza zadań są takie, jakie ustawiono w panelu nauczyciela. Odświeżenie strony nie kasuje wyników: telefon wraca do swojego zadania, a ekran klasy do gry.

**Prywatność i ograniczenia.** Dopóki nikt nie otworzy pokoju, gra nie łączy się z internetem. Pokój wymaga internetu: zaszyfrowane wiadomości (pseudonim i wyniki) przechodzą przez publiczne serwery pośredniczące, które ich nie zapisują i nie mogą odczytać. Szkolna sieć może blokować takie połączenia – wtedy zostaje gra przy jednym stanowisku. Zasady są sprawdzane na komputerze nauczyciela, ale telefon sam ocenia odpowiedzi, więc to zabawa, a nie sprawdzian. Połączenie zapewnia CappyRoom (`kapi-room.js`, licencja MIT).

## Minigry na małym ekranie

Na ekranie węższym niż 640 px (telefon, także w grze jednoosobowej) minigry mają osobny układ: jedno stuknięcie zamiast przeciągania, jedna karta naraz przy sortowaniu, numerowane punkty zamiast podpisów na schemacie i wszystko na jednym ekranie bez przewijania (od 320×568). „Znikające podpisy” nie są losowane na telefonach, bo podpisy zasłaniałyby rysunek.

## Publikacja na GitHub Pages

1. Wgraj całą zawartość tego folderu do repozytorium na GitHubie (np. `bone-zone`).
2. W repozytorium: **Settings → Pages → Build and deployment**
   - *Source*: **Deploy from a branch**
   - *Branch*: **main**, folder **/ (root)** → **Save**
3. Po chwili gra będzie dostępna pod adresem `https://<twoja-nazwa>.github.io/bone-zone/`.

Gra używa ścieżek względnych, więc działa w podkatalogu, na własnej domenie i na każdym innym hostingu statycznym (Netlify, serwer szkoły). Nic nie trzeba konfigurować.

## Edycja gry (dla deweloperów)

Wymagany **Node.js 18+**. Wszystkie polecenia uruchamiasz w folderze `source/`:

```bash
cd source
```

```bash
npm install
```

Tryb deweloperski z podglądem na żywo (http://localhost:5173):

```bash
npm run dev
```

Testy logiki (punktacja, zasady pierwszej pomocy, losowanie, kompletność tłumaczeń PL/EN):

```bash
npm test
```

Testy gry na telefonach w Chrome, po zbudowaniu gry (lokalnie, bez internetu, także 60 osób naraz):

```bash
npm run test:room
```

Zbudowanie gry i skopiowanie jej do katalogu głównego (aktualizuje `index.html`, `assets/` i `offline/`):

```bash
npm run deploy
```

Potem wystarczy zatwierdzić zmiany i wypchnąć je na GitHuba – Pages opublikuje nową wersję automatycznie.

> **Ważne:** nie edytuj ręcznie `index.html`, `assets/` ani `offline/` w katalogu głównym – są nadpisywane przy każdym `npm run deploy`. Zmiany wprowadzaj w `source/`.

### Gdzie co zmienić – szybka ściąga

| Chcę zmienić… | Plik |
|---|---|
| pytania i zadania (domyślna baza PL) | `source/src/data/questions.ts` |
| tłumaczenie zadań na angielski | `source/src/i18n/bankDict.ts` |
| podpisy schematów, łańcuchy kości, nawyki, etapy gojenia | `source/src/data/content.ts` (+ `source/src/i18n/dict.ts`) |
| poziomy, kategorie, typy minigier | `source/src/data/catalog.ts` |
| listę minigier, ich polecenia i opisy | `source/src/minigames/registry.ts` (+ `source/src/i18n/registryEn.ts`) |
| konkretną minigrę | `source/src/minigames/<NazwaMinigry>.tsx` |
| rysunki kości i komórek / schematy | `source/src/minigames/common/Art.tsx`, `Diagrams.tsx` |
| kolory, motyw jasny i ciemny | `source/src/styles/app.css` (zmienne na początku pliku) |
| punktację, czas, domyślne ustawienia | `source/src/engine/settings.ts`, `scoring.ts` |
| odznaki | `source/src/engine/achievements.ts` |

`npm test` sprawdza m.in., czy każdy tekst z danych i z bazy zadań ma tłumaczenie angielskie – po dodaniu nowego zadania lub podpisu uzupełnij słownik w `source/src/i18n/`.

Szczegółowy opis gry, minigier, poziomów i założeń merytorycznych: [`source/README.md`](source/README.md).

## Technologie

React 19, TypeScript, Vite, czyste CSS, ikony Lucide. Grafiki i schematy – własne SVG. Dźwięki syntezowane w przeglądarce (Web Audio API). Brak zewnętrznych zasobów – gra działa offline.

## Program na Windows, macOS i Linux

Gotowe wersje, które działają bez internetu i przeglądarki, są w [wydaniach](https://github.com/thecappiestsoft/BoneZone/releases/latest). Nie mają płatnego podpisu, więc przy pierwszym uruchomieniu system pokaże ostrzeżenie.

Buduje je GitHub Actions z folderu [`desktop/`](desktop): podnieś wersję w `desktop/package.json`, scal zmianę i dodaj tag z tym samym numerem, np. `v1.0.1`. Paczki trafią do szkicu wydania.

## Dostępność

Stan dostępności (WCAG 2.2 AA) opisuje [DOSTEPNOSC.md](DOSTEPNOSC.md).
