# Hufschlag & Handstand 🐴🤸‍♀️

Eine wöchentliche, werbefreie HTML-Zeitung für Kinder – optimiert für Android Chrome (als Web-App auf dem Startbildschirm) und gehostet über **GitHub Pages**.

## Projektstruktur
- `index.html`, `styles.css`, `app.js` – Design, Fortschritt (`localStorage`), Konfetti & interaktive Rätsel
- `issues/index.json` – Liste aller Ausgaben (die oberste wird automatisch angezeigt)
- `issues/ausgabe-01.json` – Inhalte, Wortsuche und Suchbild-Konfiguration der jeweiligen Ausgabe
- `manifest.json` & `icon.svg` – App-Icon & Vollbild-Optik für Android
- `robots.txt` & `<meta name="robots" content="noindex, nofollow">` – sperrt Suchmaschinen aus
- `.nojekyll` – sorgt dafür, dass GitHub Pages alle Dateien direkt ausliefert

## Einmalig auf GitHub Pages veröffentlichen
1. Repository auf GitHub verbinden und pushen:
   ```bash
   git init
   git add .
   git commit -m "Start: Hufschlag & Handstand Ausgabe 1"
   git branch -M main
   git remote add origin <DEINE-REPO-URL>
   git push -u origin main
   ```
2. Auf GitHub im Repository öffnen: **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / `(root)` → Save**.
3. Nach ca. 1 Minute ist die Zeitung live unter `https://<username>.github.io/<repo-name>/`.

## Auf dem Android-Handy als „App“ ablegen
1. Die GitHub-Pages-URL in **Chrome** öffnen.
2. Oben rechts auf die **drei Punkte (`⋮`)** tippen → **„Zum Startbildschirm hinzufügen“** (oder **„App installieren“**).
3. Fertig – ab jetzt öffnet deine Tochter die Zeitung über das Pastell-Icon und sieht nach jedem `git push` automatisch die neueste Ausgabe.

## Wöchentlich eine neue Ausgabe erstellen
1. Neue Datei `issues/ausgabe-02.json` anlegen (z. B. mit Antigravity als wöchentlichem Entwurf oder über `/schedule`).
2. Den neuen Eintrag in `issues/index.json` **ganz oben** ergänzen.
3. Kurz prüfen, committen und `git push` – fertig!
