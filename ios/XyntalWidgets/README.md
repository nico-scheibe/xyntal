# Xyntal Widgets (Aufgaben) – Einrichtung in Xcode

Die Quellen liegen hier, das Widget-Target fehlt noch: Es lässt sich nur in Xcode anlegen
(project.pbxproj wurde bewusst nicht von Hand bearbeitet).

## App-Target: nichts hinzuzufügen

`ios/Xyntal` ist ein synchronisierter Ordner (PBXFileSystemSynchronizedRootGroup, objectVersion 70).
Neue Dateien darin gehören automatisch zum Target „Xyntal“:

- `Models/Tasks.swift`, `Networking/APIClient+Tasks.swift`, `Stores/TaskStore.swift`
- `Tasks/TasksView.swift`, `Tasks/QuickAddParser.swift`, `Tasks/TaskIntents.swift`
- `Resources/quickAdd.js` (Ressource; Kopie von `server/src/tasks/quickAdd.mjs` ohne `export`)
- `Localizable.xcstrings`, `AppShortcuts.xcstrings`

Prüfen: `quickAdd.js` muss unter Build Phases > Copy Bundle Resources stehen, nicht unter Compile Sources.

## 1. App Group anlegen (App)

1. Target **Xyntal** > Signing & Capabilities > **+ Capability** > **App Groups**.
2. Gruppe anlegen. Der Code nutzt den Platzhalter `group.com.xyntal.app`
   (`AppConfig.appGroupIdentifier` und `appGroupIdentifier` oben in `TaskWidget.swift`).
   Passend zur Bundle-ID `de.xyntal.app` ist `group.de.xyntal.app` naheliegender: dann **beide** Konstanten ändern.
3. Ohne App Group legt die App den Zwischenspeicher in Application Support ab; das Widget bleibt dann leer.

## 2. Widget-Extension anlegen

1. File > New > Target… > **Widget Extension**. Name `XyntalWidgets`, Bundle-ID `de.xyntal.app.widgets`.
   „Include Live Activity“ und „Include Configuration App Intent“ **abwählen**. Embed in Application: Xyntal.
2. Die von Xcode erzeugten Vorlagen-Dateien (`XyntalWidgets.swift`, `XyntalWidgetsBundle.swift`, …) löschen.
   `TaskWidget.swift` enthält schon den `@main`-WidgetBundle.
3. Xcode legt den Ordner `ios/XyntalWidgets` als synchronisierten Ordner an. Liegt `TaskWidget.swift` dort
   nicht im Target, die Datei im Dateiinspektor unter Target Membership für **XyntalWidgets** anhaken
   (nur dieses Target, nicht die App). `README.md` gehört in kein Target.
4. Deployment Target der Extension: iOS 17.0 (wie die App; `containerBackground` braucht 17).
5. Target **XyntalWidgets** > Signing & Capabilities > **+ App Groups** > dieselbe Gruppe wie in Schritt 1 anhaken.
6. Bauen und das Widget auf dem Home-Bildschirm hinzufügen (klein oder mittel).

## 3. Lokalisierung

Die String-Kataloge haben Deutsch als Quellsprache und englische Einträge für Aufgaben, Kurzbefehl und
Siri-Sätze. Unter Project > Info > Localizations **English** hinzufügen, falls Xcode es nicht selbst ergänzt.
Beim ersten Build trägt Xcode alle übrigen Texte der App in `Localizable.xcstrings` ein (ohne Übersetzung, es
bleibt dort Deutsch). Das Widget hat keine eigenen Übersetzungen.

## 4. Testen

- Aufgaben-Tab: Laden, Abhaken, Unteraufgaben (Zeile antippen), Schnell-Eingabe mit Markierung.
- Offline: Flugmodus, Aufgabe anlegen und abhaken, Flugmodus aus → Warteschlange wird gesendet.
- Kurzbefehle-App: „Aufgabe hinzufügen“; Siri: „Aufgabe in Xyntal hinzufügen“.
