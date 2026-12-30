<p align="center"><img src="icons/icon-128.png" width="96" height="96" alt=""></p>

# Markdown Viewer

Eine Browser-Erweiterung für [Helium](https://helium.computer) und andere
Chromium-Browser. Sie zeigt Markdown-Dateien aufbereitet an statt als Rohtext,
ohne dass man etwas anklicken muss. Das gilt für lokale Dateien
(`file://…/README.md`) und für Raw-Ansichten im Netz, zum Beispiel aus GitLab.

![Aufbereitete Markdown-Datei im dunklen Thema](docs/images/dunkel.png)

<details>
<summary>Helles Thema</summary>

![Aufbereitete Markdown-Datei im hellen Thema](docs/images/hell.png)

</details>

## Was sie kann

- Überschriften, Tabellen, Aufgabenlisten, Fußnoten und Bilder
- Code mit Syntax-Highlighting und einem Knopf zum Kopieren
- Mermaid-Diagramme
- Frontmatter als kleine Tabelle über dem Text
- Inhaltsverzeichnis links, der aktuelle Abschnitt ist markiert
- Hell und dunkel: folgt dem System, lässt sich mit „Dunkel“/„Hell“ umschalten
- „Rohtext“ zeigt die Datei unverändert, „Aufbereitet“ schaltet zurück
- Lokale Dateien werden nach dem Speichern neu geladen, die Scrollposition bleibt

Welche Dateien sie aufbereitet:

- Adressen, die auf `.md`, `.markdown`, `.mdown`, `.mkd`, `.mkdn` oder `.mdwn`
  enden und als reiner Text ausgeliefert werden
- alles, was der Server als `text/markdown` ausliefert

HTML-Seiten bleiben unberührt, auch wenn ihre Adresse auf `.md` endet (etwa die
normale Datei-Ansicht in GitLab oder GitHub).

## Installation

Die Erweiterung hat keinen Build-Schritt: der Ordner ist die Erweiterung.

1. Das Repository holen:
   ```sh
   git clone https://github.com/felixkriechbaum/markdown-viewer.git
   ```
   Oder auf GitHub **Code → Download ZIP** wählen und entpacken.
2. `helium://extensions` öffnen (in anderen Browsern `chrome://extensions`).
3. Oben rechts den **Entwicklermodus** einschalten.
4. **Entpackte Erweiterung laden** wählen und den Ordner auswählen.
5. Für lokale Dateien: bei der Erweiterung auf **Details** gehen und
   **Zugriff auf Datei-URLs zulassen** einschalten.

Nach einem `git pull` genügt der Neu-laden-Pfeil auf der Karte der Erweiterung.

## Datenschutz

Die Erweiterung braucht Zugriff auf alle Seiten, weil eine Markdown-Datei auf
jeder Adresse liegen kann. Auf einer Seite liest sie zunächst nur den Inhaltstyp
und den Pfad. Erst wenn beides zu Markdown passt, lädt sie ihre Bibliotheken in
den Tab und liest den Text der Seite.

Die Erweiterung selbst sendet nichts und lädt keinen Code aus dem Netz nach.
Alle Bibliotheken liegen im Ordner `vendor/`. Bilder oder Videos, die eine
Markdown-Datei von anderen Adressen einbindet, lädt der Browser wie auf jeder
Webseite. Gespeichert werden nur zwei Einstellungen im Browser: das gewählte
Thema und ob das Inhaltsverzeichnis eingeklappt ist.

HTML, das in einer Markdown-Datei steht, wird vor der Anzeige mit DOMPurify
bereinigt. Skripte und Ereignis-Attribute aus der Datei laufen nicht.
Formulare, Eingabefelder und Inline-Styles werden entfernt, damit eine Datei
weder eine Anmeldeseite vortäuschen noch die Seite überdecken kann.

## Grenzen

- Keine Formeln (LaTeX/KaTeX).
- Seiten mit sehr strengen Schutz-Headern können Bilder oder Diagramme sperren.
  Der Text wird trotzdem aufbereitet.
- Wird eine lokale Datei gelöscht oder länger als ein paar Sekunden nicht
  lesbar, endet das automatische Neuladen für diesen Tab. F5 startet es wieder.
- Die Oberfläche ist deutsch.

## Entwicklung

```sh
npm install        # nur für Tests und zum Aktualisieren der Bibliotheken
npm test           # Unit-Tests und Durchlauf in Chromium
npm run vendor     # kopiert Bibliotheken und Lizenztexte aus node_modules nach vendor/
npm run icons      # erzeugt die PNG-Symbole aus icons/icon.svg
```

Die Tests im Browser erwarten Chromium unter `/usr/bin/chromium`. Ein anderer
Pfad lässt sich mit `MDV_CHROMIUM` angeben, ein anderer Ordner der Erweiterung
mit `MDV_EXT_DIR`. Helium bricht in den ersten Sekunden nach dem Start laufende
Anfragen ab; dafür gibt es eine Anlaufpause:

```sh
MDV_CHROMIUM=/pfad/zu/helium MDV_SETTLE_MS=4000 npm run test:e2e
```

| Datei | Aufgabe |
|---|---|
| `src/detect.js` | läuft auf jeder Seite, prüft Inhaltstyp und Pfad |
| `src/background.js` | lädt den Viewer in den Tab, lädt Mermaid nach, liest lokale Dateien |
| `src/viewer.js`, `src/viewer.css` | Aufbereitung und Gestaltung |
| `src/lib/` | reine Logik: Erkennung, Frontmatter, Anker |
| `vendor/` | die mitgelieferten Bibliotheken |

## Lizenz

Der Code der Erweiterung steht unter der [MIT-Lizenz](LICENSE).

Im Ordner `vendor/` liegen Bibliotheken anderer Autoren unter ihren eigenen
Lizenzen. Die Lizenztexte stehen in `vendor/licenses/`, die Versionen in
`vendor/VERSIONS.txt`.

| Bibliothek | Lizenz |
|---|---|
| [marked](https://github.com/markedjs/marked) | MIT |
| [marked-footnote](https://github.com/bent10/marked-extensions) | MIT |
| [DOMPurify](https://github.com/cure53/DOMPurify) | Apache-2.0 oder MPL-2.0 |
| [highlight.js](https://github.com/highlightjs/highlight.js) | BSD-3-Clause |
| [Mermaid](https://github.com/mermaid-js/mermaid) | MIT |
