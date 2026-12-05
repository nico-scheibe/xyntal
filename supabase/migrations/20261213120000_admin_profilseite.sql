-- Neue freie Profilseite nur für das Admin-Konto (xyntal.com/nico): Status, große Überschrift, Kontakt-Knopf,
-- Countdown bis Ende 2027, Karte groß rechts, Aufrufe. Flach und dunkel, einzige Akzentfarbe ist die der Karte (#ff00b7).
-- Ändert nur waitlist_cards.page dieser einen Zeile; andere Konten bleiben unberührt. Darf mehrfach laufen.
-- Im Editor („Gestalten“) lässt sich danach alles normal weiterbearbeiten.
--
-- Zurück zum vorherigen Layout: denselben Befehl mit diesem JSON ausführen (Stand 05.12.2026, mit Hintergrund-Video):
-- {"h":785,"v":1,"w":1920,"bg":{"color":"#111111","color2":""},"ov":[],"bga":"","bgv":"s/e369b2ed-1c69-434d-810e-2d61442bc245/668d2505-4d67-4dd4-a601-244cc9ffd58c.mp4","bgvOwn":true,"cursor":"","cemo":"🚀","items":[{"id":"p9cdb7jj","type":"block","kind":"card","x":1120.1,"y":77,"w":340,"h":534.7,"px":"back","hover":"tilt","color":"#ececec"},{"id":"bzj660ve","type":"block","kind":"head","x":460,"y":40,"w":620,"h":213.7,"color":"#ececec"},{"id":"wbc5usjg","type":"block","kind":"about","x":460,"y":291.8,"w":620,"h":172.8,"color":"#ececec"},{"id":"d762fvb3","type":"block","kind":"seek","x":780,"y":478.6,"w":300,"h":192.2,"hover":"glow","color":"#ececec"},{"id":"zrda3npm","type":"icons","x":1191.9,"y":611.7,"w":196.3,"h":55,"size":22,"align":"center","color":"#ececec","bg":"#1c1c1c","radius":999,"hover":"glow"},{"id":"erqw4idz","type":"block","kind":"offer","x":460,"y":478.6,"w":300,"h":192.2,"hover":"glow","color":"#ececec"}]}
begin;

update public.waitlist_cards c
set page = $page${
  "v": 1, "w": 1920, "h": 1040,
  "bg": {"color": "#111111", "color2": ""},
  "ov": ["dots", "vignette"], "bga": "", "bgv": "", "bgvOwn": false, "cursor": "", "cemo": "🚀",
  "items": [
    {"id": "glow1", "type": "shape", "kind": "circle", "x": 1030, "y": 40, "w": 560, "h": 560, "o": 0.2, "px": "back", "mo": 99, "bg": "#ff00b7", "bg2": "#111111"},
    {"id": "stat1", "type": "text", "text": "● Suche ein Team für meine Idee", "x": 410, "y": 70, "w": 300, "h": 40, "size": 14, "weight": 700, "align": "center", "color": "#ff8fe8", "bg": "#2a1026", "radius": 999, "mo": 1,
     "anim": {"p": "pulse", "trig": "load", "d": 2.4, "dl": 0, "loop": true, "code": ""}},
    {"id": "head1", "type": "text", "text": "Ich baue Xyntal.", "x": 410, "y": 128, "w": 640, "h": 100, "size": 82, "weight": 700, "color": "#ececec", "c2": "#ff00b7", "bg": "", "tfx": "gradient", "mo": 2,
     "anim": {"p": "up", "trig": "load", "d": 0.7, "dl": 0, "loop": false, "code": ""}},
    {"id": "sub1", "type": "text", "text": "Der Ort, an dem Entwickler, Designer und Gründer ihr Team finden. Tagsüber Vollzeitjob, abends Xyntal. Ende 2027 will ich davon leben.", "x": 410, "y": 240, "w": 620, "h": 96, "size": 21, "weight": 400, "color": "#9a9a9a", "bg": "", "mo": 3,
     "anim": {"p": "up", "trig": "load", "d": 0.7, "dl": 0.2, "loop": false, "code": ""}},
    {"id": "cont1", "type": "contact", "text": "Schreib mir", "x": 410, "y": 356, "w": 210, "h": 54, "size": 17, "color": "#111111", "bg": "#ff00b7", "radius": 999, "hover": "lift", "mo": 5,
     "anim": {"p": "up", "trig": "load", "d": 0.7, "dl": 0.3, "loop": false, "code": ""}},
    {"id": "btn1", "type": "button", "text": "xyntal.com ansehen", "url": "https://xyntal.com", "x": 636, "y": 356, "w": 240, "h": 54, "size": 17, "color": "#ececec", "bg": "#1a1a1a", "radius": 999, "bw": 1, "bc": "#333333", "hover": "lift", "mo": 6,
     "anim": {"p": "up", "trig": "load", "d": 0.7, "dl": 0.4, "loop": false, "code": ""}},
    {"id": "cd1", "type": "countdown", "text": "Bis ich von Xyntal lebe", "date": "2027-12-31T23:59", "x": 410, "y": 450, "w": 640, "h": 120, "size": 40, "color": "#ececec", "bg": "#1a1a1a", "radius": 20, "bw": 1, "bc": "#2a2a2a", "mo": 8},
    {"id": "about1", "type": "block", "kind": "about", "x": 410, "y": 610, "w": 640, "h": 180, "mo": 9},
    {"id": "offer1", "type": "block", "kind": "offer", "x": 410, "y": 810, "w": 310, "h": 200, "hover": "glow", "color": "#ff00b7", "mo": 10},
    {"id": "seek1", "type": "block", "kind": "seek", "x": 740, "y": 810, "w": 310, "h": 200, "hover": "glow", "color": "#ff00b7", "mo": 11},
    {"id": "card1", "type": "block", "kind": "card", "x": 1110, "y": 60, "w": 400, "h": 630, "hover": "tilt", "color": "#ff00b7", "mo": 4},
    {"id": "icons1", "type": "icons", "x": 1110, "y": 712, "w": 400, "h": 56, "size": 22, "color": "#ececec", "bg": "#1a1a1a", "radius": 999, "align": "center", "hover": "glow", "mo": 7},
    {"id": "cnt1", "type": "counter", "text": "Aufrufe", "x": 1110, "y": 810, "w": 400, "h": 110, "size": 36, "color": "#ececec", "bg": "#1a1a1a", "radius": 20, "bw": 1, "bc": "#2a2a2a", "mo": 12}
  ]
}$page$::jsonb
where c.handle = 'nico'
  and exists (select 1 from public.profiles p where p.id = c.user_id and p.is_admin);

commit;
