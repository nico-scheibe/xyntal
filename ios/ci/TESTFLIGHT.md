# iPhone-App zu TestFlight

Der Workflow `.github/workflows/ios-testflight.yml` baut die App aus `ios/` auf
einem macOS-Runner und lädt sie zu TestFlight hoch. Signiert wird mit Xcodes
automatischem Signing über einen App Store Connect API-Key: Xcode legt das
Verteilungszertifikat und das Profil selbst an (Cloud-Signing). Ein `.p12` ist
nicht nötig.

## Einmal einrichten

1. **API-Key anlegen:** [App Store Connect](https://appstoreconnect.apple.com)
   → Benutzer und Zugriff → Integrationen → App Store Connect API →
   Team-Schlüssel → „+“. Name z. B. `GitHub TestFlight`, Rolle **Admin**
   (nur Admin darf Cloud-Zertifikate erstellen). Die `.p8`-Datei lässt sich nur
   einmal herunterladen.
2. **Secrets im Repo anlegen:** GitHub → nico-scheibe/xyntal → Settings →
   Secrets and variables → Actions → New repository secret:

   | Name            | Inhalt                                                   |
   |-----------------|----------------------------------------------------------|
   | `ASC_KEY_ID`    | Schlüssel-ID (10 Zeichen, steht in der Liste der Keys)   |
   | `ASC_ISSUER_ID` | Issuer-ID (UUID oben über der Liste der Keys)            |
   | `ASC_KEY_P8`    | Kompletter Inhalt der `.p8`-Datei inkl. `-----BEGIN…`    |

   Oder per Terminal (fragt den Wert ab, nichts landet im Verlauf):

   ```powershell
   gh secret set ASC_KEY_ID -R nico-scheibe/xyntal
   ```
   ```powershell
   gh secret set ASC_ISSUER_ID -R nico-scheibe/xyntal
   ```
   ```powershell
   Get-Content "$HOME\Downloads\AuthKey_XXXXXXXXXX.p8" -Raw | gh secret set ASC_KEY_P8 -R nico-scheibe/xyntal
   ```

## Build hochladen

GitHub → Actions → **iOS TestFlight** → Run workflow → bei `ref` den Branch
eintragen (z. B. `claude/govital-ios-events`) → Run. Oder:

```powershell
gh workflow run ios-testflight.yml -R nico-scheibe/xyntal -f ref=claude/govital-ios-events
```

- Die Build-Nummer ist ein UTC-Zeitstempel (`YYYYMMDDHHMM`) und steigt damit
  immer. Die Version (`MARKETING_VERSION`) kommt aus dem Projekt.
- Nach dem Upload verarbeitet Apple den Build 10 bis 30 Minuten.

## Tester freischalten

App Store Connect → Xyntal → TestFlight:

- **Interne Tester** (Mitglieder deines App-Store-Connect-Teams) bekommen jeden
  verarbeiteten Build sofort.
- **Externe Tester:** Gruppe anlegen, E-Mail-Adresse hinzufügen, Build der
  Gruppe zuweisen. Den ersten Build einer Version prüft Apple kurz
  (Beta-Review, meist unter einem Tag).

Tester bekommen eine Einladungsmail und installieren über die TestFlight-App.
