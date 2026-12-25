# Fahrzeugakte 118i

Auto-App für einen BMW 118i (E87, N43), alles an einem Ort:

- **Auto**: drehbares 3D-Modell, offene Punkte direkt am durchsichtigen Auto, Fahrmodus mit Motorphysik und Ton
- **Tanken**: Tankbuch mit Verbrauch, Literpreis und Kosten je 100 km, Import früherer Tankausgaben aus CSV
- **Kosten**: Werkstatt, Umbau, Teile und Sprit gebündelt nach Art und Jahr
- **Wünsche**: Wunschzettel mit Artikel-Links und Suche bei eBay, Kleinanzeigen, Autodoc und Google Shopping
- **Akte**: offene Punkte, Logbuch, Fehlerspeicher im Verlauf, Termine und eine Mängelliste für den Händler als PDF

## Starten

Reine Webseite ohne Build-Schritt. Weil sie Module und das Modell nachlädt, braucht sie einen kleinen Webserver:

```sh
python3 -m http.server -d app 8000
```

Dann `http://localhost:8000` öffnen. Als Seite im Netz läuft sie über GitHub Pages (Einstellung: Branch `main`, Ordner `/`), dort unter `app/`. Über https lässt sie sich am Handy zum Startbildschirm hinzufügen und läuft auch ohne Netz.

## Wo die Daten liegen

Im Code stehen keine persönlichen Daten. Auf claude.ai speichert die Akte in der Datenbank des Artefakts, überall sonst im Browser (`localStorage`). Mit „Daten sichern“ kopierst du alles als Text und spielst es woanders ein.

| Sammlung | Inhalt |
|---|---|
| `car/main` | Fahrzeugdaten und Ende der Gewährleistung |
| `issues` | offene Punkte |
| `entries` | Logbuch und Ausgaben |
| `fuel` | Tankungen |
| `wishes` | Wunschzettel |
| `dates` | Termine nach Datum, Monaten oder Kilometern |

## Aufbau

| Pfad | Inhalt |
|---|---|
| `app/index.html`, `app/css/akte.css` | Seite und Gestaltung |
| `app/js/app.js` | Bereiche, Formulare, Punkte, Logbuch |
| `app/js/csv.js` | Liest Tankausgaben aus CSV-Dateien, erkennt Trennzeichen, Spalten, Zahlen und Datum |
| `app/js/seiten.js`, `app/js/diagramm.js` | Tankbuch, Kosten, Wunschzettel, Fehlerspeicher, Termine und ihre Diagramme |
| `app/js/rechnen.js` | Verbrauch, Summen, Fristen, Fehlercodes, Suchlinks (ohne Oberfläche, mit Tests) |
| `app/js/mappe.js` | Mängelliste als Text und PDF |
| `app/js/halle.js` | 3D-Szene: Lack, Licht, Boden, Tunnel, Kamera, Durchsicht |
| `app/js/motor.js` | Motor, Kupplung, Getriebe, Fahrwiderstände |
| `app/js/klang.js`, `app/ton/` | Motorklang aus echten Aufnahmen |
| `app/js/cockpit.js` | Instrumente, Pedale, Tastatur |
| `app/js/daten.js` | Speicher und Sicherung |
| `modell/` | Python-Skripte, die das 3D-Modell umbauen |
| `ton/schleifen.py` | Zerlegt die Aufnahmen nach Drehzahl in Schleifen |
| `artefakt.py` | Stellt die Fassung für claude.ai zusammen |
| `test/` | Prüfungen |

## Fahrmodus

Pfeil hoch oder W gibt Gas, Pfeil runter oder S bremst, Q und E schalten, C wechselt die Kamera, M den Ton.

Hubraum, Leistung (105 kW), Drehmoment (190 Nm), Maße und cW-Wert folgen veröffentlichten Daten. Die Getriebeübersetzungen (4,32 / 2,46 / 1,66 / 1,23 / 1,00 / 0,85, Achse 3,23) sind eine Annahme, die zu 0 auf 100 in 8,8 s und 210 km/h führt. Sie stehen oben in `motor.js`.

Solange der Punkt mit der Kennung `start` offen ist, geht der Motor beim ersten Startversuch aus.

## Modell

Grundlage ist [„BMW Serie 1 2010“](https://sketchfab.com/3d-models/bmw-serie-1-2010-757bc6c49d894ece85a6950c0a7fbb67) von [Max](https://sketchfab.com/Max-5532), Lizenz [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). `modell/umbau.py` macht daraus das Auto der App: maßstäblich, schwarz lackiert, fünf statt drei Türen, geglättete Flächen, neue Leuchten, Embleme und Räder, dazu eigene Technik für die Durchsicht.

Die Quelldatei (rund 100 MB) liegt nicht im Repo. Nach dem Herunterladen als GLB:

```sh
pip install numpy scipy triangle shapely embreex pillow libigl
python3 modell/umbau.py bmw_serie_1_2010.glb app/modell/118i.glb   # etwa 20 s
```

## Motorton

Alle Motorgeräusche stammen aus echten Aufnahmen von Freesound:

| Aufnahme | Verwendung | Lizenz |
|---|---|---|
| [BMW 118i am Auspuff](https://freesound.org/people/VincePest11/sounds/325817/) von VincePest11 | Leerlauf | [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/), nicht kommerziell |
| [Car Starting and Accelerating](https://freesound.org/people/jackthemurray/sounds/433584/) von jackthemurray, am Auspuff | Anlasser, Zündung, 1.450 bis 2.850/min | CC0 |
| [Renault 19 underhood acceleration](https://freesound.org/people/lovretta/sounds/141240/) von lovretta | ab 2.800/min, Schiebebetrieb, Ticken im Leerlauf | CC0 |
| [Lacetti 1.4](https://freesound.org/people/AlexanderChe/sounds/362942/) von AlexanderChe | Magnetschalter des Anlassers | CC0 |

Eine vollständige Aufnahme des N43 bis zur Nenndrehzahl unter freier Lizenz gibt es dort nicht, deshalb kommen die höheren Drehzahlen von anderen Vierzylinder-Benzinern. `ton/schleifen.py` verfolgt die Zündfrequenz, rechnet jeden Abschnitt auf eine feste Drehzahl um und gleicht das Klangbild an. Wind- und Reifengeräusch sind gefiltertes Rauschen.

```sh
# Aufnahmen vorher als WAV ablegen, ein Kanal, 44,1 kHz: 325817_5623921.wav, 433584_5618682.wav, 141240_581937.wav, 362942_6598647.wav
python3 ton/schleifen.py ordner_mit_wav app/ton
```

## Prüfen

```sh
node test/motor.test.mjs
node test/rechnen.test.mjs
node test/csv.test.mjs
python3 test/seite.test.py      # braucht playwright und Chrome
```

## Fremde Teile

3D-Modell (Max, CC BY 4.0, verändert) und Motorton (VincePest11, CC BY-NC 4.0, sowie CC0-Aufnahmen, alle verändert) siehe oben. [three.js](https://threejs.org) 0.187.0 (MIT) und die Schrift [Archivo](https://github.com/Omnibus-Type/Archivo) (SIL OFL 1.1), Lizenztexte liegen in `app/vendor/`. BMW und die M-Farben gehören der BMW AG, das Projekt ist privat und steht in keiner Verbindung zu BMW.
