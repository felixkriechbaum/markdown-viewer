# Markdown Viewer

Eine Browser-Erweiterung für Helium und andere Chromium-Browser. Sie zeigt
Markdown-Dateien aufbereitet an statt als Rohtext, ohne dass man etwas anklicken
muss. Das gilt für lokale Dateien (`file://…/README.md`) und für Raw-Ansichten im
Netz, zum Beispiel aus GitLab.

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
normale Datei-Ansicht in GitLab).

## Installation in Helium

1. `helium://extensions` öffnen (in anderen Browsern `chrome://extensions`).
2. Oben rechts den **Entwicklermodus** einschalten.
3. **Entpackte Erweiterung laden** wählen und diesen Ordner auswählen.
4. Für lokale Dateien: bei der Erweiterung auf **Details** gehen und
   **Zugriff auf Datei-URLs zulassen** einschalten.

Nach einer Änderung am Code genügt der Neu-laden-Pfeil auf der Karte der
Erweiterung.

## Datenschutz

Die Erweiterung braucht Zugriff auf alle Seiten, weil eine Markdown-Datei auf
jeder Adresse liegen kann. Auf einer Seite liest sie zunächst nur den Inhaltstyp
und den Pfad. Erst wenn beides zu Markdown passt, lädt sie ihre Bibliotheken in
den Tab und liest den Text der Seite.

Sie sendet nichts und lädt nichts aus dem Netz nach. Alle Bibliotheken liegen im
Ordner `vendor/`. Gespeichert werden nur zwei Einstellungen im Browser: das
gewählte Thema und ob das Inhaltsverzeichnis eingeklappt ist.

HTML, das in einer Markdown-Datei steht, wird vor der Anzeige mit DOMPurify
bereinigt. Skripte aus der Datei laufen nicht.

## Grenzen

- Keine Formeln (LaTeX/KaTeX).
- Seiten mit sehr strengen Schutz-Headern können Bilder oder Diagramme sperren.
  Der Text wird trotzdem aufbereitet.
- Wird eine lokale Datei gelöscht oder länger als ein paar Sekunden nicht
  lesbar, endet das automatische Neuladen für diesen Tab. F5 startet es wieder.

## Entwicklung

Die Erweiterung hat keinen Build-Schritt, der Ordner ist die Erweiterung.

```sh
npm install        # nur für Tests und zum Aktualisieren der Bibliotheken
npm test           # Unit-Tests und Durchlauf in Chromium
npm run vendor     # kopiert die Bibliotheken aus node_modules nach vendor/
```

Die Tests im Browser erwarten Chromium unter `/usr/bin/chromium`. Ein anderer
Pfad lässt sich mit `MDV_CHROMIUM` angeben, ein anderer Ordner der Erweiterung
mit `MDV_EXT_DIR`.

| Datei | Aufgabe |
|---|---|
| `src/detect.js` | läuft auf jeder Seite, prüft Inhaltstyp und Pfad |
| `src/background.js` | lädt den Viewer in den Tab, lädt Mermaid nach, liest lokale Dateien |
| `src/viewer.js`, `src/viewer.css` | Aufbereitung und Gestaltung |
| `src/lib/` | reine Logik: Erkennung, Frontmatter, Anker |
| `vendor/` | marked, marked-footnote, DOMPurify, highlight.js, Mermaid (Versionen in `VERSIONS.txt`) |
