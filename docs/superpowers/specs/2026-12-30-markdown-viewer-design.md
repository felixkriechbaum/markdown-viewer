# Markdown Viewer: Entwurf

Stand: 2026-12-30

## Wozu

Markdown-Dateien sollen im Browser (Helium, Chromium-Basis) immer aufbereitet
erscheinen statt als Rohtext. Das gilt für lokale Dateien und für Raw-Ansichten
im Netz, ausdrücklich auch für Raw-Dateien aus GitLab.

## Ziele

- Eine `.md`- oder `.markdown`-Datei öffnen genügt, es ist kein Klick nötig.
- Gilt für `file://` und für `http(s)`-Adressen, die Markdown als reinen Text
  ausliefern (`text/plain`, `text/markdown`, `text/x-markdown`).
- Darstellung: Überschriften, Tabellen, Aufgabenlisten, Fußnoten, Code mit
  Syntax-Highlighting und Kopierknopf, Mermaid-Diagramme, Frontmatter als
  dezenter Metadaten-Block.
- Inhaltsverzeichnis links aus den Überschriften, aktueller Abschnitt markiert,
  einklappbar.
- Hell und dunkel nach System, umschaltbar, die Wahl bleibt gespeichert.
- Umschalten zwischen aufbereiteter Ansicht und Rohtext.
- Lokale Dateien laden nach dem Speichern neu, die Scrollposition bleibt.
- Relative Links und Bilder funktionieren.

## Nicht-Ziele

- Kein Editor, kein Export, keine Einstellungsseite.
- Keine Formeln (KaTeX). Lässt sich später ergänzen.
- HTML-Seiten, deren Adresse auf `.md` endet (etwa die Blob-Ansicht in GitLab),
  bleiben unberührt.

## Was nicht passieren darf

- Die Extension lädt nichts aus dem Netz nach. Alle Bibliotheken liegen bei.
- Sie verändert keine Seite, die kein Markdown-Rohtext ist.
- Eingebettetes HTML aus der Datei läuft nicht ungeprüft (DOMPurify, Mermaid
  mit `securityLevel: strict`).
- Sie schwächt keine Schutz-Header von Webseiten ab.

## Rahmen

- Manifest V3, läuft in Helium und Chromium.
- Kein Build-Schritt für die Extension selbst. Der Ordner wird als entpackte
  Extension geladen. Für lokale Dateien muss einmal „Zugriff auf Datei-URLs
  zulassen“ aktiviert werden.
- GitLab liefert Raw-Dateien als `text/plain` mit einer CSP, die eingebettete
  Styles und Bilder erlaubt, aber fremde Schriften sperrt. Deshalb nur
  Systemschriften.

## Wege

1. **Direkt auf der Seite aufbereiten (gewählt).** Ein winziges Skript läuft
   auf jeder Seite und prüft nur Inhaltstyp und Dateiendung. Erst bei einem
   Treffer lädt der Hintergrunddienst Bibliotheken und Styles in den Tab, und
   der Rohtext wird ersetzt. Die Adresse bleibt, die Anmeldung bei GitLab gilt
   weiter, es wird nichts ein zweites Mal geladen.
2. **Auf eine eigene Seite der Extension umleiten.** Volle Kontrolle über die
   Seite, aber die Adresszeile zeigt `chrome-extension://…`, die Datei muss
   erneut geholt werden (Anmeldung, Dateizugriff), und Zurück verhält sich
   seltsam.
3. **Schutz-Header der Seiten entfernen.** Unnötig, weil GitLab das Nötige
   erlaubt, und es würde Seiten unsicherer machen.

Weg 1 passt zu „immer aufbereiten“ und kommt mit den wenigsten Eingriffen aus.

## Meine Entscheidungen (nicht abgestimmt)

- Parser: `marked` mit `marked-footnote`, Bereinigung mit DOMPurify,
  Highlighting mit highlight.js, Diagramme mit Mermaid. Mermaid ist groß und
  wird nur geladen, wenn die Datei ein Diagramm enthält.
- Die Bibliotheken liegen fertig im Ordner `vendor/`. Ein Skript holt sie per
  npm neu, wenn sie aktualisiert werden sollen.
- Neuladen lokaler Dateien: Die Seite fragt den Hintergrunddienst etwa alle
  1,5 Sekunden nach dem Dateiinhalt, solange der Tab sichtbar ist.
- Gegen das Aufblitzen des Rohtexts wird die Seite bis zur Aufbereitung kurz
  ausgeblendet, mit einer Zeitgrenze als Absicherung.
- Prüfung: Unit-Tests für die reine Logik (Erkennung, Anker, Frontmatter) mit
  `node --test`, dazu ein Durchlauf in Chromium mit geladener Extension gegen
  einen lokalen Server, der wie GitLab ausliefert.

## Offen für den Bau

Aufteilung der Dateien, genaue Gestaltung der Seite, Tastenkürzel.
