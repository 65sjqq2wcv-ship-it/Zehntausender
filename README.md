# Zehntausender – Spielstände

Eine installierbare PWA zum Erfassen und Vergleichen von Ergebnissen im 1000er-Würfelspiel. Sie funktioniert auf Smartphone und Desktop, auch offline nach dem ersten Laden.

## Funktionen

- Zwei bis sechs Spieler mit fester Reihenfolge; Namen und Spielerzahl lassen sich vor dem ersten gespeicherten Spiel einrichten und anpassen.
- Pro Spiel wird je Spieler die letzte Würfelzahl erfasst sowie die Anzahl der erreichten 1.000er bis 6.000er und 10.000er.
- Eine Balkenübersicht zeigt die summierten Würfelzahlen. Die Tabelle zeigt je Spieler und insgesamt Summen, Siege und alle Erfolgskategorien.
- Alle Spieler mit dem höchsten Ergebnis eines Spiels erhalten einen Sieg, auch bei Gleichstand.
- Der Spieler mit der niedrigsten bisherigen Gesamtsumme ist als Startspieler vorgeschlagen. Für jedes Spiel kann der Startspieler manuell gewählt werden.
- Spielverlauf und lokale Speicherung im Browser; ein einzelnes Spiel kann aus dem Verlauf gelöscht werden.
- Helles Design als Standard, optionales dunkles Design mit gespeicherter Auswahl; beide orientieren sich an der blau-grauen Farbpalette der Rundenkampf-App.
- Für Smartphones optimierte Eingaben und Schaltflächen mit großen Touch-Flächen.

## Lokal starten

Im Projektordner einen statischen Webserver starten:

```sh
python3 -m http.server 8000
```

Danach `http://localhost:8000` öffnen. Die App kann unter HTTPS oder auf `localhost` installiert werden. Auf iOS in Safari „Teilen“ → „Zum Home-Bildschirm“, auf Android im Browsermenü „App installieren“ auswählen.

## Datenspeicherung

Die Daten werden lokal im Browser dieses Geräts gespeichert und nicht synchronisiert oder an einen Server übertragen. Für eine Neuinstallation oder einen Gerätewechsel gibt es derzeit keinen Datenexport.
