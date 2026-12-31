#!/usr/bin/env python3
"""Lokale Vorschau der Xyntal-Website.

Start:  python3 server.py      → http://localhost:4173

Die Website besteht nur aus Dateien in public/. Daten und Login laufen über Supabase,
deshalb braucht es hier keinen eigenen Backend-Server. Dieses Skript liefert die Dateien
nur aus und unterstützt schöne Adressen wie /profil statt /profil.html
(so wie es Netlify, Vercel & Co. beim Hosting auch tun).
"""

import os
import re
import unicodedata
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlparse

PUBLIC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "public")
# Umgezogene Seiten wie in hosting/daki/server.cjs (MOVED_PAGES)
WIDGET_CSP = ("sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; "
              "img-src data: blob: https://xyntal.com https://db.xyntal.de; media-src data: blob: https://db.xyntal.de; font-src data:; "
              "connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'")
MOVED_PAGES = {"/brief": "/ueber-uns", "/partner": "/kooperationen",
               **{f"/{p}": "/" for p in ("dienstleistungen", "services", "sites", "automate", "build", "studio")}}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=PUBLIC, **kwargs)

    def redirect_project_slash(self):
        parsed = urlparse(self.path)
        moved = MOVED_PAGES.get(re.sub(r"(\.html|/)$", "", parsed.path))
        if re.sub(r"(\.html|/)$", "", parsed.path) == "/termine":
            moved = "/admin#termine"
        if moved:
            self.send_response(301)
            self.send_header("Location", moved + ("?" + parsed.query if parsed.query else ""))
            self.end_headers()
            return True
        if re.fullmatch(r"/[a-z0-9][a-z0-9_-]{0,19}-[a-z0-9][a-z0-9_-]{0,118}/", parsed.path):
            self.send_response(308)
            self.send_header("Location", parsed.path[:-1] + ("?" + parsed.query if parsed.query else ""))
            self.end_headers()
            return True
        return False

    def do_GET(self):
        if not self.redirect_project_slash():
            super().do_GET()

    def do_HEAD(self):
        if not self.redirect_project_slash():
            super().do_HEAD()

    def translate_path(self, path):
        parsed = urlparse(path).path
        # Store: /store/… ist eine Seite (shop-app.js liest die Adresse), auch mit Punkten (/store/artikel/kol.jade.rahmen)
        if re.fullmatch(r"/store/[a-z0-9][a-z0-9./-]{0,119}", parsed) and ".." not in parsed:
            candidate = super().translate_path(parsed)
            if not os.path.isfile(candidate):
                return os.path.join(PUBLIC, "store.html")
        if parsed != "/" and "." not in os.path.basename(parsed):
            candidate = super().translate_path(parsed.rstrip("/") + ".html")
            if os.path.isfile(candidate):
                return candidate
            # Wunsch-Links dürfen ä, ö, ü enthalten (kommen kodiert an: /j%C3%BCrgen)
            handle = unicodedata.normalize("NFC", unquote(parsed))
            # Termin buchen: /termin/<slug>, /termin/bestaetigen/<token>, /termin/verwalten/<token> (pages/termin-buchung.js liest den Pfad)
            if re.fullmatch(r"/termin/(?:(?:bestaetigen|verwalten)/[A-Za-z0-9_-]{20,128}|[a-z2-7]{10})/?", parsed):
                return os.path.join(PUBLIC, "termin.html")
            # Seite einer Karten-Vorlage: /vorlagen/<kurzname> (pages/vorlagen.js liest den Kurznamen)
            if re.fullmatch(r"/vorlagen/[a-z0-9][a-z0-9-]{1,47}/?", parsed):
                return os.path.join(PUBLIC, "vorlagen.html")
            if re.fullmatch(r"/[a-zA-Z0-9äöüÄÖÜ][a-zA-Z0-9äöüÄÖÜ_-]{2,19}/invite/?", handle):
                return os.path.join(PUBLIC, "invite.html")
            if re.fullmatch(r"/[a-zA-Z0-9äöüÄÖÜ][a-zA-Z0-9äöüÄÖÜ_-]{2,19}/?", handle) and not os.environ.get("XYNTAL_NO_HANDLE_ROUTE"):
                return os.path.join(PUBLIC, "u.html")
            if re.fullmatch(r"/[a-z0-9][a-z0-9_-]{0,19}-[a-z0-9][a-z0-9_-]{0,118}/?", parsed):
                return os.path.join(PUBLIC, "projekte.html")
        return super().translate_path(path)

    def send_error(self, code, message=None, explain=None):
        # Wie Daki: unbekannte Adressen zeigen 404.html
        page = os.path.join(PUBLIC, "404.html")
        if code == 404 and os.path.isfile(page):
            body = open(page, "rb").read()
            self.send_response(404)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().send_error(code, message, explain)

    def list_directory(self, path):
        # Keine Ordnerlisten ausliefern (z. B. /pages/, /fonts/, /vendor/).
        self.send_error(404)
        return None

    def end_headers(self):
        # Widgets aus dem Baukasten (xp-widget.html) laufen abgeschottet wie auf Daki (WIDGET_CSP in hosting/daki/server.cjs)
        if urlparse(self.path).path in ("/xp-widget", "/xp-widget.html"):
            self.send_header("Content-Security-Policy", WIDGET_CSP.replace("img-src data: blob:", "img-src data: blob: 'self'"))
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "4173"))
    print(f"Xyntal-Vorschau läuft auf http://localhost:{port}")
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
