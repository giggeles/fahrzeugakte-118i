# Fahrzeugakte 118i

Digitale Akte für einen BMW 118i (E87, N43): drehbares 3D-Modell, offene Punkte direkt am durchsichtigen Auto, Logbuch, Gewährleistungsfrist und ein Fahrmodus mit Motorphysik und berechnetem Klang.

## Starten

Reine Webseite ohne Build-Schritt. Weil sie Module und das Modell nachlädt, braucht sie einen kleinen Webserver:

```sh
python3 -m http.server -d app 8000
```

Dann `http://localhost:8000` öffnen. Über https lässt sie sich am Handy zum Startbildschirm hinzufügen und läuft auch ohne Netz.

## Wo die Daten liegen

Im Code stehen keine persönlichen Daten. Auf claude.ai speichert die Akte in der Datenbank des Artefakts, überall sonst im Browser (`localStorage`). Mit „Daten sichern“ kopierst du alles als Text und spielst es woanders ein.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `app/index.html`, `app/css/akte.css` | Seite und Gestaltung |
| `app/js/app.js` | Bereiche, Formulare, Punkte, Logbuch |
| `app/js/halle.js` | 3D-Szene: Lack, Licht, Boden, Tunnel, Kamera, Durchsicht |
| `app/js/motor.js` | Motor, Kupplung, Getriebe, Fahrwiderstände |
| `app/js/klang.js` | Motorklang, vollständig berechnet |
| `app/js/cockpit.js` | Instrumente, Pedale, Tastatur |
| `app/js/daten.js` | Speicher und Sicherung |
| `modell/` | Python-Skripte, die das 3D-Modell erzeugen |
| `artefakt.py` | Stellt die Fassung für claude.ai zusammen |
| `test/` | Prüfungen |

## Fahrmodus

Pfeil hoch oder W gibt Gas, Pfeil runter oder S bremst, Q und E schalten, C wechselt die Kamera, M den Ton.

Hubraum, Leistung (105 kW), Drehmoment (190 Nm), Maße und cW-Wert folgen veröffentlichten Daten. Die Getriebeübersetzungen (4,32 / 2,46 / 1,66 / 1,23 / 1,00 / 0,85, Achse 3,23) sind eine Annahme, die zu 0 auf 100 in 8,8 s und 210 km/h führt. Sie stehen oben in `motor.js`. Der Klang ist aus Zündfolge, Abgasanlage und Injektorticken berechnet und keine Aufnahme.

Solange der Punkt mit der Kennung `start` offen ist, geht der Motor beim ersten Startversuch aus.

## Modell neu bauen

```sh
pip install numpy scipy triangle shapely trimesh embreex pillow
python3 modell/bau.py app/modell/118i.glb
```

Die Karosserie ist eine Freiformfläche, deren Maße aus Fotos des Autos zurückgerechnet wurden. Sie ist eine Annäherung und kein CAD-Modell von BMW.

## Prüfen

```sh
node test/motor.test.mjs
python3 test/seite.test.py      # braucht playwright und Chrome
```

## Fremde Teile

[three.js](https://threejs.org) 0.187.0 (MIT) und die Schrift [Archivo](https://github.com/Omnibus-Type/Archivo) (SIL OFL 1.1), Lizenztexte liegen in `app/vendor/`. BMW und die M-Farben gehören der BMW AG, das Projekt ist privat und steht in keiner Verbindung zu BMW.
