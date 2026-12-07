-- Karten-Vorlagen mit Bild-Motiven (06.12.2026): 40 KI-Bilder als Hintergrund der ganzen Karte.
-- • card_backgrounds() kennt zusätzlich die Motive „m-<name>“ mit ihrer Stufe. Die Bilder liefert der
--   App-Server aus (api.xyntal.de/card-motifs/<name>.webp, xyntal-app-windows server/src/links/cardMotifs.ts),
--   gezeichnet werden sie von public/card-bg.js.
-- • 40 offizielle Vorlagen „xyntal-foto-…“, in der Reihenfolge (pin 300 abwärts) vor den bisherigen.
-- Baut auf 20261218120000_karten_vorlagen.sql auf; mehrfach ausführbar.
begin;

create or replace function public.card_backgrounds()
returns table (bg text, tier text) language sql immutable set search_path = '' as $$
  select v.bg, v.tier from (values
    ('none', 'free'), ('grain', 'free'), ('dusk', 'free'), ('lines', 'free'),
    ('stardust', 'paid'), ('gridlight', 'paid'), ('veil', 'paid'), ('ripple', 'paid'),
    ('aurora', 'paid'), ('holo', 'paid'), ('smoke', 'paid'), ('horizon', 'paid'), ('constellation', 'paid'),
    ('prism', 'trust4'), ('eclipse', 'trust4'), ('mythos', 'mythic'),
    ('m-nebelwald', 'free'), ('m-lichtwald', 'free'), ('m-sakura', 'paid'), ('m-bluetenfeld', 'free'), ('m-skizze', 'paid'), ('m-nachtstadt', 'paid'), ('m-dachterrasse', 'free'), ('m-wueste', 'free'), ('m-ozean', 'free'), ('m-gletscher', 'paid'), ('m-nordlicht', 'paid'), ('m-berggipfel', 'free'), ('m-regenfenster', 'free'), ('m-kosmos', 'paid'), ('m-mond', 'free'), ('m-synthwave', 'paid'), ('m-cyber', 'paid'), ('m-chrom', 'trust4'), ('m-marmor', 'free'), ('m-seide', 'paid'), ('m-rauchfarben', 'paid'), ('m-tinte', 'paid'), ('m-herbst', 'free'), ('m-schnee', 'free'), ('m-kerzen', 'free'), ('m-vinyl', 'paid'), ('m-studio', 'paid'), ('m-code', 'paid'), ('m-schach', 'free'), ('m-koi', 'paid'), ('m-bambus', 'free'), ('m-lavendel', 'free'), ('m-vulkan', 'trust4'), ('m-gewitter', 'paid'), ('m-unterwasser', 'paid'), ('m-papier', 'free'), ('m-beton', 'free'), ('m-glas', 'trust4'), ('m-karten', 'paid'), ('m-sterne', 'paid')
  ) as v(bg, tier);
$$;
revoke execute on function public.card_backgrounds() from public;
grant execute on function public.card_backgrounds() to anon, authenticated;

insert into public.card_templates (slug, owner_id, name, description, tags, design) values
  ('xyntal-foto-nebelwald', null, 'Nebelwald', 'Hohe Kiefern im Morgennebel. Still und kühl.', array['minimal', 'dark'],
    '{"theme":"custom","c1":"#9FB4C7","c2":"#2E3B4A","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-nebelwald"}'),
  ('xyntal-foto-lichtwald', null, 'Lichtwald', 'Sonnenstrahlen fallen durch den Wald auf einen Fluss.', array['colorful', 'dark'],
    '{"theme":"custom","c1":"#E8C77A","c2":"#2F4A2B","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-lichtwald"}'),
  ('xyntal-foto-sakura', null, 'Sakura', 'Kirschblüten in Schwarzweiß, nachts leise leuchtend.', array['minimal', 'dark', 'creative'],
    '{"theme":"custom","c1":"#F4F4F4","c2":"#3A3A3A","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-sakura"}'),
  ('xyntal-foto-bluetenfeld', null, 'Blütenfeld', 'Ein Teppich aus blauen Blüten im Nebel.', array['minimal', 'colorful'],
    '{"theme":"custom","c1":"#B9CCF0","c2":"#3B4A66","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-bluetenfeld"}'),
  ('xyntal-foto-skizze', null, 'Bleistiftwald', 'Ein Winterwald, mit Bleistift skizziert.', array['light', 'creative', 'minimal'],
    '{"theme":"custom","c1":"#4A4A4A","c2":"#D9D9D9","surface":"light","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-skizze"}'),
  ('xyntal-foto-nachtstadt', null, 'Nachtstadt', 'Neonlichter spiegeln sich im Regen.', array['dark', 'tech', 'colorful'],
    '{"theme":"custom","c1":"#B38CFF","c2":"#24D3E6","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-nachtstadt"}'),
  ('xyntal-foto-dachterrasse', null, 'Dachterrasse', 'Die Stadt zur blauen Stunde.', array['dark'],
    '{"theme":"custom","c1":"#F2B880","c2":"#2B3550","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-dachterrasse"}'),
  ('xyntal-foto-wueste', null, 'Dünen', 'Warme Dünen im letzten Licht.', array['minimal', 'colorful'],
    '{"theme":"custom","c1":"#F0B470","c2":"#6B3B1E","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-wueste"}'),
  ('xyntal-foto-ozean', null, 'Ozean', 'Dunkle Wellen von oben, tiefes Türkis.', array['dark', 'minimal'],
    '{"theme":"custom","c1":"#6FD6C9","c2":"#0C3B45","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-ozean"}'),
  ('xyntal-foto-gletscher', null, 'Eishöhle', 'Türkises Licht in einer Höhle aus Eis.', array['colorful', 'dark'],
    '{"theme":"custom","c1":"#7FE7F0","c2":"#0E4A5C","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-gletscher"}'),
  ('xyntal-foto-nordlicht', null, 'Nordlicht', 'Polarlicht über einem verschneiten Bergsee.', array['colorful', 'dark'],
    '{"theme":"custom","c1":"#5BF0A5","c2":"#7C4DFF","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-nordlicht"}'),
  ('xyntal-foto-berggipfel', null, 'Wolkenmeer', 'Gipfel über den Wolken bei Sonnenaufgang.', array['colorful', 'minimal'],
    '{"theme":"custom","c1":"#F7B4C6","c2":"#46507A","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-berggipfel"}'),
  ('xyntal-foto-regenfenster', null, 'Regenfenster', 'Regentropfen, dahinter die warmen Lichter der Stadt.', array['dark', 'minimal'],
    '{"theme":"custom","c1":"#F5C27A","c2":"#1E2433","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-regenfenster"}'),
  ('xyntal-foto-kosmos', null, 'Kosmos', 'Ein Nebel aus Sternen, violett und blau.', array['dark', 'colorful'],
    '{"theme":"custom","c1":"#A88BFF","c2":"#2B3BAA","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-kosmos"}'),
  ('xyntal-foto-mond', null, 'Mondaufgang', 'Ein großer Mond hinter dunklen Hügeln.', array['dark', 'minimal'],
    '{"theme":"custom","c1":"#E6E2D3","c2":"#1B2540","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-mond"}'),
  ('xyntal-foto-synthwave', null, 'Retro-Sonne', 'Neon-Gitter und eine gestreifte Sonne.', array['colorful', 'creative', 'dark'],
    '{"theme":"custom","c1":"#FF4FD8","c2":"#26E0FF","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-synthwave"}'),
  ('xyntal-foto-cyber', null, 'Datenflur', 'Ein Gang voller leuchtender Server.', array['tech', 'dark'],
    '{"theme":"custom","c1":"#33E1FF","c2":"#0B2A3A","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-cyber"}'),
  ('xyntal-foto-chrom', null, 'Flüssigchrom', 'Wellen aus flüssigem Chrom, schillernd.', array['creative', 'dark'],
    '{"theme":"custom","c1":"#D9E2F2","c2":"#5A6478","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-chrom"}'),
  ('xyntal-foto-marmor', null, 'Marmor', 'Schwarzer Marmor mit feinen goldenen Adern.', array['minimal', 'dark'],
    '{"theme":"custom","c1":"#E2C27A","c2":"#1A1A1A","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-marmor"}'),
  ('xyntal-foto-seide', null, 'Rote Seide', 'Weiche Falten aus dunkelroter Seide.', array['dark', 'creative'],
    '{"theme":"custom","c1":"#E05A5A","c2":"#3A0C12","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-seide"}'),
  ('xyntal-foto-rauchfarben', null, 'Farbrauch', 'Violetter und oranger Rauch auf Schwarz.', array['colorful', 'creative', 'dark'],
    '{"theme":"custom","c1":"#B05CFF","c2":"#FF8A3D","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-rauchfarben"}'),
  ('xyntal-foto-tinte', null, 'Tintenwolke', 'Tinte breitet sich im Wasser aus, blau und gold.', array['creative', 'dark'],
    '{"theme":"custom","c1":"#5B8CFF","c2":"#E2B65C","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-tinte"}'),
  ('xyntal-foto-herbst', null, 'Herbstweg', 'Ein Waldweg voller Herbstlaub im Nebel.', array['colorful'],
    '{"theme":"custom","c1":"#F29A4A","c2":"#4A2A16","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-herbst"}'),
  ('xyntal-foto-schnee', null, 'Schneenacht', 'Leiser Schneefall im Wald bei Mondlicht.', array['dark', 'minimal'],
    '{"theme":"custom","c1":"#BCD4F5","c2":"#1C2A44","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-schnee"}'),
  ('xyntal-foto-kerzen', null, 'Kerzenlicht', 'Warmes Licht, weich verschwommen.', array['dark', 'minimal'],
    '{"theme":"custom","c1":"#F4B860","c2":"#2A1A0E","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-kerzen"}'),
  ('xyntal-foto-vinyl', null, 'Vinyl', 'Eine Schallplatte im gedämpften Licht.', array['dark', 'creative'],
    '{"theme":"custom","c1":"#E8E2D2","c2":"#2A2A2A","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-vinyl"}'),
  ('xyntal-foto-studio', null, 'Mischpult', 'Leuchtende Regler im dunklen Studio.', array['dark', 'creative', 'tech'],
    '{"theme":"custom","c1":"#7CF0C8","c2":"#1A2233","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-studio"}'),
  ('xyntal-foto-code', null, 'Codezeilen', 'Verschwommener Code auf dunklen Monitoren.', array['tech', 'dark'],
    '{"theme":"custom","c1":"#4CF0A0","c2":"#1D4AFF","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-code"}'),
  ('xyntal-foto-schach', null, 'Schach', 'Schachfiguren im harten Seitenlicht.', array['minimal', 'dark'],
    '{"theme":"custom","c1":"#EDEDED","c2":"#2A2A2A","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-schach"}'),
  ('xyntal-foto-koi', null, 'Koiteich', 'Koi von oben in einem dunklen Teich.', array['colorful', 'creative'],
    '{"theme":"custom","c1":"#FF8A4A","c2":"#123A3A","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-koi"}'),
  ('xyntal-foto-bambus', null, 'Bambus', 'Hoher Bambuswald im leichten Dunst.', array['minimal', 'colorful'],
    '{"theme":"custom","c1":"#9EE37D","c2":"#1F3A1E","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-bambus"}'),
  ('xyntal-foto-lavendel', null, 'Lavendelfeld', 'Lila Reihen im warmen Abendlicht.', array['colorful'],
    '{"theme":"custom","c1":"#B79CF5","c2":"#4A2E66","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-lavendel"}'),
  ('xyntal-foto-vulkan', null, 'Lavastrom', 'Glühende Lava in schwarzem Gestein.', array['dark', 'colorful'],
    '{"theme":"custom","c1":"#FF7A2E","c2":"#2A0E08","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-vulkan"}'),
  ('xyntal-foto-gewitter', null, 'Blitznacht', 'Ein Gewitter über weitem Land.', array['dark'],
    '{"theme":"custom","c1":"#C9A3FF","c2":"#2B1A4A","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-gewitter"}'),
  ('xyntal-foto-unterwasser', null, 'Unterwasser', 'Lichtstrahlen tief im blauen Meer.', array['dark', 'colorful'],
    '{"theme":"custom","c1":"#5CC8FF","c2":"#0A2A55","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-unterwasser"}'),
  ('xyntal-foto-papier', null, 'Papierfalten', 'Weiches Licht auf gefaltetem Papier.', array['light', 'minimal'],
    '{"theme":"custom","c1":"#3C3C3C","c2":"#CFCFCF","surface":"light","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-papier"}'),
  ('xyntal-foto-beton', null, 'Beton', 'Roher Beton, Licht fällt von oben.', array['minimal', 'dark'],
    '{"theme":"custom","c1":"#D0D0D0","c2":"#4A4A4A","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-beton"}'),
  ('xyntal-foto-glas', null, 'Prismaglas', 'Mattes Glas, das Licht in Regenbogenfarben bricht.', array['colorful', 'creative'],
    '{"theme":"custom","c1":"#9DF0FF","c2":"#FF9DE2","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-glas"}'),
  ('xyntal-foto-karten', null, 'Spielkarten', 'Fliegende Karten in Schwarz, Rot und Weiß.', array['creative', 'dark'],
    '{"theme":"custom","c1":"#E23A3A","c2":"#1A1A1A","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-karten"}'),
  ('xyntal-foto-sterne', null, 'Sternenzelt', 'Die Milchstraße über einem einzelnen Baum.', array['dark', 'minimal'],
    '{"theme":"custom","c1":"#C7D2FF","c2":"#141B33","surface":"dark","shape":"rounded","layout":"center","effect":"none","fx":"soft","banner":"solid","bg":"m-sterne"}')
on conflict (slug) do update
  set name = excluded.name, description = excluded.description, tags = excluded.tags, design = excluded.design, updated_at = now()
  where public.card_templates.owner_id is null;

update public.card_templates t set pin = v.pin
  from (values ('xyntal-foto-nebelwald', 300), ('xyntal-foto-lichtwald', 299), ('xyntal-foto-sakura', 298), ('xyntal-foto-bluetenfeld', 297), ('xyntal-foto-skizze', 296), ('xyntal-foto-nachtstadt', 295), ('xyntal-foto-dachterrasse', 294), ('xyntal-foto-wueste', 293), ('xyntal-foto-ozean', 292), ('xyntal-foto-gletscher', 291), ('xyntal-foto-nordlicht', 290), ('xyntal-foto-berggipfel', 289), ('xyntal-foto-regenfenster', 288), ('xyntal-foto-kosmos', 287), ('xyntal-foto-mond', 286), ('xyntal-foto-synthwave', 285), ('xyntal-foto-cyber', 284), ('xyntal-foto-chrom', 283), ('xyntal-foto-marmor', 282), ('xyntal-foto-seide', 281), ('xyntal-foto-rauchfarben', 280), ('xyntal-foto-tinte', 279), ('xyntal-foto-herbst', 278), ('xyntal-foto-schnee', 277), ('xyntal-foto-kerzen', 276), ('xyntal-foto-vinyl', 275), ('xyntal-foto-studio', 274), ('xyntal-foto-code', 273), ('xyntal-foto-schach', 272), ('xyntal-foto-koi', 271), ('xyntal-foto-bambus', 270), ('xyntal-foto-lavendel', 269), ('xyntal-foto-vulkan', 268), ('xyntal-foto-gewitter', 267), ('xyntal-foto-unterwasser', 266), ('xyntal-foto-papier', 265), ('xyntal-foto-beton', 264), ('xyntal-foto-glas', 263), ('xyntal-foto-karten', 262), ('xyntal-foto-sterne', 261)) as v(slug, pin)
 where t.slug = v.slug and t.owner_id is null;

commit;
