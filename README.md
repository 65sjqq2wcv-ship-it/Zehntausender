# Zehntausender – Spielstände

Eine installierbare PWA zum Erfassen und Vergleichen von Ergebnissen im 1000er-Würfelspiel. Sie funktioniert auf Smartphone und Desktop, auch offline nach dem ersten Laden.

## Funktionen

- Zwei bis sechs Spieler mit fester Reihenfolge; Namen und Spielerzahl lassen sich vor dem ersten gespeicherten Spiel einrichten und anpassen.
- Pro Spiel werden je Spieler die letzte Würfelzahl sowie die Anzahl der erreichten 2.000er bis 6.000er und 10.000er erfasst. Ein separates 1.000er-Feld gibt es nicht.
- Eine Balkenübersicht zeigt die summierten Würfelzahlen. Die Tabelle zeigt je Spieler Siege und Erfolge; die Punktesumme steht nur im Balkendiagramm. Die Gesamtzeile summiert die Erfolgskategorien.
- Die Eingabekarten folgen ab dem gewählten Startspieler der festen Reihenfolge; beim Ändern des Startspielers bleiben bereits eingetragene Werte erhalten.
- Alle Spieler mit dem höchsten Ergebnis eines Spiels erhalten einen Sieg, auch bei Gleichstand.
- Der Spieler mit der niedrigsten bisherigen Gesamtsumme ist als Startspieler vorgeschlagen. Für jedes Spiel kann der Startspieler manuell gewählt werden.
- Spiele können einem Spieltag zugeordnet werden; der Verlauf gruppiert Spiele nach Tag. Der Spieltag ist beim Erfassen auswählbar und standardmäßig auf heute gesetzt.
- Ein Monatskalender hebt Spieltage farblich hervor und zeigt für den ausgewählten Tag Würfelzahlen und Erfolge je Spiel und Spieler.
- CSV-Export aller Spielergebnisse, nach Spieltag und Spiel sortiert, für Tabellenkalkulationen.
- Lokale Speicherung im Browser; einzelne Spiele oder alle Spielstände können mit Sicherheitsabfrage gelöscht werden. Beim Zurücksetzen bleiben Spielernamen und Reihenfolge erhalten.
- Helles Design als Standard, optionales dunkles Design mit gespeicherter Auswahl; beide orientieren sich an der blau-grauen Farbpalette der Rundenkampf-App.
- Für Smartphones optimierte Eingaben und Schaltflächen mit großen Touch-Flächen.

## Lokal starten

Im Projektordner einen statischen Webserver starten:

```sh
python3 -m http.server 8000
```

Danach `http://localhost:8000` öffnen. Die App kann unter HTTPS oder auf `localhost` installiert werden. Auf iOS in Safari „Teilen“ → „Zum Home-Bildschirm“, auf Android im Browsermenü „App installieren“ auswählen.

Wenn auf dem Homescreen noch ein älteres App-Symbol liegt, dieses entfernen, die Seite in Safari neu laden und die App erneut zum Home-Bildschirm hinzufügen.

## Datenspeicherung

Die Daten werden lokal im Browser dieses Geräts gespeichert und nicht synchronisiert oder an einen Server übertragen. Der CSV-Export erstellt eine Tabelle mit einer Zeile pro Spieler und Spiel.

In älteren Spielständen gespeicherte 1.000er werden in der Übersicht zu den 10.000ern addiert.
