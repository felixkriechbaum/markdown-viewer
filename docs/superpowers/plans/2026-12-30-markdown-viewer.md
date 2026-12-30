# Markdown Viewer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eine Manifest-V3-Extension für Helium/Chromium, die Markdown-Rohtext (lokal und im Netz, auch GitLab-Raw) automatisch aufbereitet anzeigt.

**Architecture:** Ein winziges Content-Script läuft auf allen Seiten und prüft nur Inhaltstyp und Dateiendung. Bei einem Treffer lädt der Service Worker per `chrome.scripting` Bibliotheken, Styles und den Viewer in den Tab; der Viewer ersetzt den Rohtext direkt auf der Seite. Reine Logik liegt in kleinen Dateien unter `src/lib/`, die sowohl als Content-Script als auch in Node-Tests laufen.

**Tech Stack:** Manifest V3, klassisches JavaScript ohne Build, `marked` 18 + `marked-footnote`, DOMPurify 3, highlight.js 11 (`@highlightjs/cdn-assets`), Mermaid 13, Tests mit `node --test` und `puppeteer-core` gegen `/usr/bin/chromium`.

**Spec:** `docs/superpowers/specs/2026-12-30-markdown-viewer-design.md`

## Global Constraints

- Kein Nachladen aus dem Netz: alle Bibliotheken liegen in `vendor/`, kein CDN, keine Web-Schriften (nur Systemschriften).
- Kein Build-Schritt: der Projektordner selbst ist die entpackte Extension. `vendor/` wird eingecheckt, `node_modules/` nicht.
- Keine Seite verändern, die kein Markdown-Rohtext ist. Keine Header-Manipulation (`declarativeNetRequest`, `webRequest` sind tabu).
- HTML aus der Datei geht immer durch DOMPurify; Mermaid läuft mit `securityLevel: 'strict'`.
- Berechtigungen genau: `permissions: ["scripting", "storage"]`, `host_permissions: ["<all_urls>"]`.
- Alle Skripte sind klassische Skripte und hängen ihre Exporte an `globalThis.MDV`. `package.json` hat kein `"type": "module"`.
- Texte der Oberfläche auf Deutsch.

## Review Focus

1. Raw-Datei mit harter CSP samt `sandbox` (`default-src 'none'; style-src 'unsafe-inline'; sandbox`, so liefert GitHub Raw aus): wird trotzdem aufbereitet. Test in Task 3.
2. Bösartiges HTML in der Datei (`<script>`, `onerror`, `javascript:`-Links): nichts davon läuft oder bleibt im DOM. Test in Task 3.
3. Leere Datei und Datei, die nur aus Frontmatter besteht: Leiste erscheint, Inhalt leer, kein Fehler. Tests in Task 1 (Frontmatter) und Task 3 (leer).
4. Doppelte Überschriften und Umlaute („Überblick“ zweimal): eindeutige Anker, die Links im Inhaltsverzeichnis springen richtig. Tests in Task 1 und Task 4.
5. Kaputtes Mermaid-Diagramm: Quelltext bleibt sichtbar mit Fehlerhinweis, der Rest der Seite ist aufbereitet. Test in Task 5.

## Dateien

| Datei | Aufgabe |
|---|---|
| `manifest.json` | MV3-Manifest |
| `src/lib/detect-core.js` | `MDV.isMarkdownDocument` |
| `src/lib/frontmatter.js` | `MDV.splitFrontmatter` |
| `src/lib/slug.js` | `MDV.createSlugger` |
| `src/detect.js` | Content-Script auf allen Seiten: prüfen, ausblenden, Service Worker rufen |
| `src/background.js` | Service Worker: einschleusen, Mermaid nachladen, lokale Datei lesen |
| `src/viewer.js` | Aufbereitung und Bedienung auf der Seite |
| `src/viewer.css` | Gestaltung, hell/dunkel, Druck |
| `vendor/*` | fertige Bibliotheken |
| `scripts/vendor.mjs` | kopiert die Bibliotheken aus `node_modules` nach `vendor/` |
| `tests/unit/*.test.js` | Tests der reinen Logik |
| `tests/e2e/helpers.js`, `tests/e2e/*.test.js`, `tests/e2e/fixtures/*` | Durchlauf in Chromium |
| `icons/icon-{16,48,128}.png`, `README.md` | Symbol, Installation |

## DOM-Vertrag (für Tests und CSS)

- `<html class="mdv" data-mdv-theme="light|dark">`
- `#mdv-root` enthält `.mdv-bar` (Knöpfe `#mdv-btn-toc`, `#mdv-btn-theme`, `#mdv-btn-raw`), `#mdv-toc` (Links `a[href="#<id>"]`, aktiver Link hat `.mdv-active`), `#mdv-content`, `#mdv-raw` (ein `<pre>`, anfangs `hidden`).
- Frontmatter: `table.mdv-meta` als erstes Kind von `#mdv-content`.
- Codeblock: `pre` mit Knopf `.mdv-copy`.
- Diagramm: `.mdv-mermaid` mit `svg`; bei Fehler `.mdv-mermaid-error` vor dem unveränderten `pre`.
- Speicher (`chrome.storage.local`): `mdvTheme` (`"light"`, `"dark"` oder fehlt = System), `mdvTocHidden` (boolean).

## Nachrichten an den Service Worker

| Nachricht | Antwort | Regel |
|---|---|---|
| `{type: "mdv:inject"}` | `{ok: boolean}` | `insertCSS` mit `src/viewer.css`, dann `executeScript` mit `vendor/marked.umd.js`, `vendor/marked-footnote.umd.js`, `vendor/purify.min.js`, `vendor/highlight.min.js`, `src/lib/frontmatter.js`, `src/lib/slug.js`, `src/viewer.js` in den Tab des Absenders |
| `{type: "mdv:mermaid"}` | `{ok: boolean}` | `executeScript` mit `vendor/mermaid.min.js` |
| `{type: "mdv:read"}` | `{ok: true, text}` oder `{ok: false}` | liest per `fetch` die Adresse `sender.url` ohne Fragment, nur wenn sie mit `file://` beginnt; die Adresse kommt nie aus der Nachricht |

---

### Task 1: Reine Logik

**Files:**
- Create: `package.json`, `.gitignore`, `src/lib/detect-core.js`, `src/lib/frontmatter.js`, `src/lib/slug.js`
- Test: `tests/unit/detect-core.test.js`, `tests/unit/frontmatter.test.js`, `tests/unit/slug.test.js`

**Interfaces:**
- Produces:
  - `MDV.isMarkdownDocument({contentType: string, pathname: string}): boolean`
  - `MDV.splitFrontmatter(text: string): {meta: Array<[string, string]> | null, body: string}`
  - `MDV.createSlugger(): (text: string) => string`

- [ ] **Step 1: `package.json` und `.gitignore` anlegen.** `private: true`, Skripte `test:unit` = `node --test tests/unit/`, `test:e2e` = `node --test --test-concurrency=1 tests/e2e/`, `test` = beide, `vendor` = `node scripts/vendor.mjs`. `.gitignore`: `node_modules/`.

- [ ] **Step 2: Die fehlschlagenden Tests schreiben.** Jede Testdatei lädt ihr Modul mit `require` und liest `globalThis.MDV`.

```js
// detect-core
const yes = (contentType, pathname) => assert.equal(MDV.isMarkdownDocument({contentType, pathname}), true);
const no  = (contentType, pathname) => assert.equal(MDV.isMarkdownDocument({contentType, pathname}), false);
yes('text/plain', '/group/proj/-/raw/main/README.md');
yes('text/plain', '/a/NOTES.MARKDOWN');
yes('text/plain', '/a/x.mdown'); yes('text/plain', '/a/x.mkd');
yes('text/markdown', '/typed/doc');          // Inhaltstyp genügt
yes('text/x-markdown', '/typed/doc');
no('text/html', '/group/proj/-/blob/main/README.md');
no('text/plain', '/a/notes.txt');
no('text/plain', '/a/readme.md/');           // Verzeichnis
no('application/json', '/a/x.md');

// frontmatter
assert.deepEqual(MDV.splitFrontmatter('---\nname: a-b\ndescription: Zwei Worte\n---\n# Titel\n'),
  {meta: [['name', 'a-b'], ['description', 'Zwei Worte']], body: '# Titel\n'});
assert.deepEqual(MDV.splitFrontmatter('---\nmetadata:\n  type: user\n---\nText'),
  {meta: [['metadata', 'type: user']], body: 'Text'});            // eingerückte Zeilen hängen am Schlüssel davor
assert.deepEqual(MDV.splitFrontmatter('---\nname: x\n---\n'), {meta: [['name', 'x']], body: ''});
assert.deepEqual(MDV.splitFrontmatter('---\n\nText nach einer Linie\n'), {meta: null, body: '---\n\nText nach einer Linie\n'});
assert.deepEqual(MDV.splitFrontmatter('---\nname: x\nkein Ende'), {meta: null, body: '---\nname: x\nkein Ende'});
assert.deepEqual(MDV.splitFrontmatter(''), {meta: null, body: ''});
assert.deepEqual(MDV.splitFrontmatter('---\r\nname: x\r\n---\r\nText'), {meta: [['name', 'x']], body: 'Text'});

// slug
const slug = MDV.createSlugger();
assert.equal(slug('Überblick'), 'überblick');
assert.equal(slug('Überblick'), 'überblick-1');
assert.equal(slug('Überblick'), 'überblick-2');
assert.equal(slug('  Setup & Deployment (Docker)  '), 'setup-deployment-docker');
assert.equal(slug('???'), 'section');
assert.equal(slug('!!!'), 'section-1');
assert.equal(MDV.createSlugger()('Überblick'), 'überblick');     // jeder Slugger zählt für sich
```

- [ ] **Step 3: Tests laufen lassen.** `npm run test:unit` → schlägt fehl, weil die Module fehlen.

- [ ] **Step 4: Die drei Module schreiben.**
  - `isMarkdownDocument`: `text/markdown` und `text/x-markdown` immer; `text/plain` nur, wenn `pathname` auf `/\.(md|markdown|mdown|mkdn?|mdwn)$/i` passt.
  - `splitFrontmatter`: Frontmatter nur, wenn die erste Zeile genau `---` ist, eine spätere Zeile genau `---` ist und dazwischen mindestens eine Zeile `schlüssel: wert` steht. Zeilen ohne Schlüssel werden getrimmt mit `\n` an den Wert davor gehängt (leerer Wert: ohne führenden Umbruch). Zeilenenden `\r\n` gelten wie `\n`.
  - `createSlugger`: kleinschreiben, trimmen, alles außer `\p{L}`, `\p{N}`, Leerraum und `-` entfernen, Leerraum zu `-`, mehrfache `-` zusammenziehen, Rand-`-` weg; leer → `section`; Wiederholungen bekommen `-1`, `-2`.

- [ ] **Step 5: Tests laufen lassen.** `npm run test:unit` → alle grün.

- [ ] **Step 6: Commit.** `feat: add detection, frontmatter and slug logic`

### Task 2: Bibliotheken einbinden

**Files:**
- Create: `scripts/vendor.mjs`, `vendor/marked.umd.js`, `vendor/marked-footnote.umd.js`, `vendor/purify.min.js`, `vendor/highlight.min.js`, `vendor/mermaid.min.js`, `vendor/VERSIONS.txt`
- Modify: `package.json`
- Test: `tests/unit/vendor.test.js`

**Interfaces:**
- Produces: die Dateien unter `vendor/`; im Browser die Globalen `marked`, `markedFootnote`, `DOMPurify`, `hljs`, `mermaid`.

- [ ] **Step 1: Test schreiben.** `tests/unit/vendor.test.js` prüft für jede der fünf Dateien: existiert, größer als 10 kB, enthält weder `sourceMappingURL` auf eine fehlende Datei noch eine `http(s)://`-Adresse in einem `import(`/`importScripts(`-Aufruf. Zusätzlich: `vendor/marked.umd.js` und `vendor/marked-footnote.umd.js` in einem `vm`-Kontext laden, `marked.use(markedFootnote())`, `marked.parse('a[^1]\n\n[^1]: b\n\n- [x] c\n\n|x|\n|-|\n|1|')` enthält `<table>`, `type="checkbox"` und `footnote`.

- [ ] **Step 2: Test laufen lassen.** `npm run test:unit` → schlägt fehl, Dateien fehlen.

- [ ] **Step 3: Abhängigkeiten eintragen und `scripts/vendor.mjs` schreiben.** `devDependencies` mit festen Versionen: `marked` 18.4.5, `marked-footnote` 1.4.0, `dompurify` 3.5.2, `@highlightjs/cdn-assets` 11.13.0, `mermaid` 13.0.0, `puppeteer-core` 26.3.0. Das Skript kopiert `node_modules/marked/lib/marked.umd.js`, `node_modules/marked-footnote/dist/index.umd.js`, `node_modules/dompurify/dist/purify.min.js`, `node_modules/@highlightjs/cdn-assets/highlight.min.js`, `node_modules/mermaid/dist/mermaid.min.js` an die Zielnamen oben, entfernt dabei `//# sourceMappingURL=`-Zeilen und schreibt Name und Version nach `vendor/VERSIONS.txt`.

- [ ] **Step 4: `npm install && npm run vendor`, dann `npm run test:unit`** → grün.

- [ ] **Step 5: Commit.** `chore: vendor rendering libraries` (mit `vendor/` und `package-lock.json`).

### Task 3: Erkennen, einschleusen, aufbereiten

**Files:**
- Create: `manifest.json`, `src/detect.js`, `src/background.js`, `src/viewer.js`, `src/viewer.css` (zunächst nur Grundgerüst), `tests/e2e/helpers.js`, `tests/e2e/render.test.js`, `tests/e2e/fixtures/{full.md,evil.md,empty.md,notes.txt,pixel.png}`

**Interfaces:**
- Consumes: `MDV.isMarkdownDocument`, `MDV.splitFrontmatter`, die Globalen aus Task 2.
- Produces:
  - Nachrichten `mdv:inject` und (noch ohne Nutzer) `mdv:mermaid`, `mdv:read` laut Tabelle oben.
  - `tests/e2e/helpers.js`: `startServer(): Promise<{origin: string, close(): Promise<void>}>`, `launch(): Promise<Browser>` (puppeteer-core, `/usr/bin/chromium`, Extension aus dem Projektordner geladen), `openDoc(browser, url): Promise<Page>` (wartet auf `html.mdv` oder 3 s).
  - Serverrouten: `/gitlab/<datei>` liefert die Fixture als `text/plain; charset=utf-8` mit `X-Content-Type-Options: nosniff` und `Content-Security-Policy: default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: http: https:; font-src 'self'; script-src 'self'; object-src 'none'` (PNG als `image/png`); `/strict/<datei>` als `text/plain` mit `default-src 'none'; style-src 'unsafe-inline'; sandbox`; `/typed/doc` liefert `full.md` als `text/markdown`; `/html/page.md` liefert `<h1 id="html">html</h1>` als `text/html`.
  - `full.md` enthält: Frontmatter (`name`, `description`), `# Titel`, zweimal `## Überblick`, `### Setup`, eine Tabelle, eine Aufgabenliste, eine Fußnote, einen Codeblock ```` ```js ````, einen ohne Sprache, ein Bild `![p](pixel.png)`, einen Mermaid-Block (`graph TD; A-->B;`), und genug Fülltext, dass die Seite höher als 3000 px wird.
  - `evil.md` enthält: `<script>document.title='pwned'</script>`, `<img src=x onerror="document.title='pwned'">`, `[klick](javascript:document.title='pwned')`, danach `# Sicher`.

- [ ] **Step 1: Helfer und Fixtures anlegen.** Chromium mit `--load-extension=<Projekt>` und `--disable-extensions-except=<Projekt>` starten, `headless: 'new'`-Modus; falls der Schalter in dieser Chromium-Version gesperrt ist, `--disable-features=DisableLoadExtensionCommandLineSwitch` ergänzen.

- [ ] **Step 2: Die fehlschlagenden Tests schreiben** (`tests/e2e/render.test.js`):

```js
test('GitLab-Raw wird aufbereitet', async () => {
  const page = await openDoc(browser, `${origin}/gitlab/full.md`);
  assert.equal(await page.$eval('#mdv-content h1', e => e.textContent), 'Titel');
  assert.ok(await page.$('#mdv-content table:not(.mdv-meta)'));
  assert.ok(await page.$('#mdv-content input[type=checkbox]'));
  assert.ok(await page.$('#mdv-content .footnotes, #mdv-content [data-footnotes]'));
  assert.ok(await page.$eval('#mdv-content img', i => i.complete && i.naturalWidth > 0));
  assert.equal(page.url(), `${origin}/gitlab/full.md`);            // Adresse bleibt
});
test('text/markdown ohne Endung wird aufbereitet', …  /typed/doc → '#mdv-content h1' vorhanden);
test('harte CSP mit sandbox wird aufbereitet', …      /strict/full.md → '#mdv-content h1' === 'Titel');
test('HTML-Seite mit .md-Adresse bleibt unberührt', … /html/page.md → kein '#mdv-root', '#html' vorhanden, html ohne Klasse 'mdv', sichtbar);
test('.txt bleibt unberührt', …                       /gitlab/notes.txt → kein '#mdv-root');
test('bösartiges HTML läuft nicht', async () => {
  const page = await openDoc(browser, `${origin}/gitlab/evil.md`);
  assert.equal(await page.$eval('#mdv-content h1', e => e.textContent), 'Sicher');
  assert.notEqual(await page.title(), 'pwned');
  assert.equal(await page.$('#mdv-content script'), null);
  assert.equal(await page.$('#mdv-content [onerror]'), null);
  assert.equal(await page.$('#mdv-content a[href^="javascript:"]'), null);
});
test('leere Datei', …  /gitlab/empty.md → '.mdv-bar' vorhanden, '#mdv-content' ohne Kinder, keine Seitenfehler (page.on('pageerror')));
```

- [ ] **Step 3: Tests laufen lassen.** `npm run test:e2e` → schlagen fehl (kein Manifest).

- [ ] **Step 4: `manifest.json` schreiben.** `manifest_version: 3`, Name „Markdown Viewer“, Version `1.0.0`, Berechtigungen laut Global Constraints, `background.service_worker: "src/background.js"`, ein `content_scripts`-Eintrag mit `matches: ["<all_urls>"]`, `js: ["src/lib/detect-core.js", "src/detect.js"]`, `run_at: "document_start"`, `all_frames: false`.

- [ ] **Step 5: `src/detect.js` schreiben.** Wenn `MDV.isMarkdownDocument({contentType: document.contentType, pathname: location.pathname})`: `document.documentElement.style.visibility = 'hidden'` setzen (über CSSOM, kein `<style>`), `mdv:inject` senden, und nach 3000 ms oder bei `{ok: false}` die Sichtbarkeit zurücksetzen. Sonst nichts tun.

- [ ] **Step 6: `src/background.js` schreiben.** Ein `chrome.runtime.onMessage`-Listener für die drei Nachrichten laut Tabelle; Fehler führen zu `{ok: false}`, nie zu einer unbehandelten Ablehnung.

- [ ] **Step 7: `src/viewer.js` (Grundfassung) schreiben.** Wartet auf `document.readyState !== 'loading'`, liest den Rohtext aus `document.body.querySelector('pre')` (sonst `document.body.textContent`), trennt Frontmatter ab, `marked.use(markedFootnote())` genau einmal, `marked.parse(body, {gfm: true})`, `DOMPurify.sanitize(html)`, baut `#mdv-root` laut DOM-Vertrag, blendet die ursprünglichen Kinder von `body` aus, setzt `html.mdv` und hebt die Ausblendung auf. Der Viewer darf pro Dokument nur einmal starten (Schutz über `MDV.started`).

- [ ] **Step 8: Tests laufen lassen.** `npm run test:e2e` → alle grün.

- [ ] **Step 9: Commit.** `feat: render markdown documents in place`

### Task 4: Seite und Bedienung

**Files:**
- Modify: `src/viewer.js`, `src/viewer.css`
- Test: `tests/e2e/ui.test.js`

**Interfaces:**
- Consumes: `MDV.createSlugger`, `hljs`, DOM-Vertrag, Speicherschlüssel.
- Produces: `MDV.render(text: string): void` (baut `#mdv-content`, `#mdv-toc` und `#mdv-raw` aus dem Rohtext neu auf und behält `window.scrollY`); Task 5 und 6 rufen sie auf.

- [ ] **Step 1: Die fehlschlagenden Tests schreiben** (alle gegen `/gitlab/full.md`):

```js
test('Überschriften bekommen eindeutige Anker', … ids der h2: ['überblick', 'überblick-1']);
test('Inhaltsverzeichnis springt', … Klick auf '#mdv-toc a[href="#überblick-1"]' → das Element '#überblick-1' liegt danach im sichtbaren Bereich; nach Scrollen ans Ende hat der letzte Link '.mdv-active');
test('Inhaltsverzeichnis lässt sich einklappen und merkt es sich', … '#mdv-btn-toc' → '#mdv-toc' nicht sichtbar; nach reload weiterhin nicht sichtbar);
test('Frontmatter als Tabelle', … 'table.mdv-meta' enthält 'name' und 'description', erscheint nicht als Fließtext);
test('Code wird eingefärbt', … 'pre code.language-js .hljs-keyword' vorhanden; Block ohne Sprache hat keine '[class^="hljs-"]'-Kinder);
test('Kopierknopf', … Zwischenablage-Recht gewähren, Klick auf '.mdv-copy' → navigator.clipboard.readText() === Text des Codeblocks);
test('Thema folgt dem System und lässt sich umschalten', … emulateMediaFeatures prefers-color-scheme dark → data-mdv-theme 'dark'; Klick '#mdv-btn-theme' → 'light'; nach reload weiter 'light');
test('Rohtext-Ansicht', … Klick '#mdv-btn-raw' → '#mdv-raw' sichtbar und beginnt mit '---', '#mdv-content' versteckt; zweiter Klick stellt um);
test('Titel', … document.title === 'Titel'; bei /gitlab/empty.md === 'empty.md');
```

- [ ] **Step 2: Tests laufen lassen** → schlagen fehl.

- [ ] **Step 3: `viewer.js` ausbauen.**
  - Anker für `h1`–`h6` über einen Slugger je Aufbereitung; vorhandene `id` bleibt.
  - Inhaltsverzeichnis aus `h1`–`h4`, eingerückt nach Ebene; aktiver Abschnitt = letzte Überschrift, deren Oberkante höchstens 80 px unter dem oberen Rand liegt; am Seitenende der letzte Eintrag. Ohne Überschriften bleibt `#mdv-toc` leer und versteckt.
  - `hljs.highlightElement` nur für `code[class*="language-"]`, deren Sprache `hljs.getLanguage` kennt, nie für `language-mermaid`.
  - Kopierknopf je `pre` (außer Mermaid), Beschriftung „Kopieren“, für 1500 ms „Kopiert“.
  - Thema: `mdvTheme` aus dem Speicher, sonst `matchMedia('(prefers-color-scheme: dark)')` und auf dessen Änderung hören, solange nichts gespeichert ist; der Knopf speichert das Gegenteil des aktuellen Themas.
  - Rohtext-Umschaltung nicht speichern.
  - `document.title`: Text der ersten `h1`, sonst Dateiname aus der Adresse (dekodiert).

- [ ] **Step 4: `viewer.css` schreiben.** Farben als CSS-Variablen an `html[data-mdv-theme]`; Lesespalte höchstens 860 px; Leiste oben fest; Inhaltsverzeichnis links 260 px, fest, eigener Scroll, unter 900 px Fensterbreite als einblendbare Überlagerung; `scroll-margin-top` an Überschriften passend zur Leiste; Tabellen mit Rahmen und waagrechtem Scroll; eigene Farben für `hljs-*`-Klassen in beiden Themen; `@media print` blendet Leiste und Inhaltsverzeichnis aus. Nur Systemschriften. Vor der Gestaltung die Skill `frontend-design:frontend-design` lesen.

- [ ] **Step 5: Tests laufen lassen.** `npm run test:e2e` → alle grün. Zusätzlich je einen Screenshot hell und dunkel von `/gitlab/full.md` ansehen.

- [ ] **Step 6: Commit.** `feat: add toc, highlighting, themes and raw view`

### Task 5: Mermaid-Diagramme

**Files:**
- Modify: `src/viewer.js`, `src/viewer.css`
- Create: `tests/e2e/fixtures/broken-mermaid.md`
- Test: `tests/e2e/mermaid.test.js`

**Interfaces:**
- Consumes: Nachricht `mdv:mermaid`, `MDV.render`.

- [ ] **Step 1: Die fehlschlagenden Tests schreiben.**

```js
test('Diagramm wird gezeichnet', … /gitlab/full.md → '.mdv-mermaid svg' erscheint innerhalb von 10 s);
test('Datei ohne Diagramm lädt Mermaid nicht', … /gitlab/evil.md → im Hintergrund-Worker gezählte 'mdv:mermaid'-Nachrichten === 0);
test('kaputtes Diagramm', … /gitlab/broken-mermaid.md → '.mdv-mermaid-error' vorhanden, Quelltext 'graph TD; A--' noch sichtbar, die 'h1' danach ist aufbereitet, kein '.mdv-mermaid svg');
test('Themenwechsel zeichnet neu', … nach Klick '#mdv-btn-theme' existiert wieder ein '.mdv-mermaid svg');
test('harte CSP', … /strict/full.md → '.mdv-mermaid svg' oder '.mdv-mermaid-error', aber 'h1' in jedem Fall aufbereitet);
```

Für den zweiten Test zählt `background.js` eingegangene Nachrichten je Typ in `globalThis.__mdvCounts` (nur ein Zähler, kein Verhalten).

- [ ] **Step 2: Tests laufen lassen** → schlagen fehl.

- [ ] **Step 3: Mermaid in `viewer.js` einbauen.** Nur wenn `code.language-mermaid` vorkommt: `mdv:mermaid` senden, `mermaid.initialize({startOnLoad: false, securityLevel: 'strict', theme: dunkel ? 'dark' : 'default'})`, je Block `mermaid.render(<eindeutige id>, quelltext)` und das SVG in `.mdv-mermaid` setzen. Der Quelltext bleibt am Element gespeichert, damit ein Themenwechsel neu zeichnen kann. Fehler je Block abfangen: Hinweis „Diagramm konnte nicht gezeichnet werden“ plus Fehlermeldung in `.mdv-mermaid-error`, der `pre` bleibt. Von Mermaid angelegte Hilfselemente im `body` nach einem Fehler entfernen.

- [ ] **Step 4: Tests laufen lassen.** `npm run test:e2e` → alle grün.

- [ ] **Step 5: Commit.** `feat: render mermaid diagrams on demand`

### Task 6: Lokale Dateien neu laden

**Files:**
- Modify: `src/viewer.js`
- Test: `tests/e2e/local.test.js`

**Interfaces:**
- Consumes: Nachricht `mdv:read`, `MDV.render`.

- [ ] **Step 1: Die fehlschlagenden Tests schreiben.**

```js
test('lokale Datei wird aufbereitet', … full.md in ein Temp-Verzeichnis kopieren, file://-Adresse öffnen → '#mdv-content h1' === 'Titel', Bild geladen);
test('Speichern lädt neu und behält die Position', async () => {
  // Seite öffnen, auf 1500 px scrollen, Datei mit '# Titel' → '# Neuer Titel' überschreiben
  // innerhalb von 6 s: '#mdv-content h1' === 'Neuer Titel'; window.scrollY weicht höchstens 50 px von 1500 ab
});
test('Netz-Dateien fragen nie nach', … /gitlab/full.md 4 s offen → __mdvCounts['mdv:read'] ist undefined oder 0);
test('gelöschte Datei', … Datei nach dem Öffnen löschen → nach 4 s steht der alte Inhalt noch da, keine Seitenfehler);
```

- [ ] **Step 2: Tests laufen lassen** → schlagen fehl. (Über die Befehlszeile geladene Extensions haben Dateizugriff ohne Schalter.)

- [ ] **Step 3: Neuladen in `viewer.js` einbauen.** Nur bei `location.protocol === 'file:'`: alle 1500 ms, solange `document.visibilityState === 'visible'`, `mdv:read` senden; weicht `text` vom zuletzt aufbereiteten Rohtext ab, `MDV.render(text)` aufrufen. `{ok: false}` oder ein Sendefehler lässt die Seite unverändert; nach 5 Fehlern in Folge endet die Abfrage. Falls `fetch` für `file://` im Service Worker in dieser Chromium-Version scheitert: keine neue Berechtigung und kein Offscreen-Dokument einführen. Stattdessen die Abfrage streichen, den zweiten Test auf „Inhalt bleibt unverändert“ ändern und die Einschränkung im README nennen.

- [ ] **Step 4: Tests laufen lassen.** `npm test` → alles grün.

- [ ] **Step 5: Commit.** `feat: live reload local files`

### Task 7: Symbol, Anleitung, Probe in Helium

**Files:**
- Create: `icons/icon-16.png`, `icons/icon-48.png`, `icons/icon-128.png`, `README.md`
- Modify: `manifest.json`

- [ ] **Step 1: Symbole erzeugen** (ein schlichtes „M↓“-Zeichen; aus einer SVG mit Chromium oder einem vorhandenen Werkzeug nach PNG) und in `manifest.json` unter `icons` eintragen.

- [ ] **Step 2: `README.md` schreiben** (Deutsch): was die Extension tut; Installation in Helium (`helium://extensions`, Entwicklermodus, „Entpackte Erweiterung laden“, Ordner wählen, in den Details „Zugriff auf Datei-URLs zulassen“ aktivieren); was sie auf fremden Seiten liest (nur Inhaltstyp und Pfad) und dass sie nichts sendet; Bibliotheken aktualisieren (`npm install && npm run vendor`); Tests (`npm test`); bekannte Grenzen.

- [ ] **Step 3: Gesamtlauf.** `npm test` → alles grün. Danach `chromium --pack-extension` nicht nötig; stattdessen prüfen, dass der Ordner ohne `node_modules` lädt: Tests einmal mit einer Kopie des Ordners ohne `node_modules`, `tests`, `docs` als Extension-Pfad laufen lassen (Umgebungsvariable `MDV_EXT_DIR` in `helpers.js`).

- [ ] **Step 4: Commit.** `docs: add icons and install guide`
