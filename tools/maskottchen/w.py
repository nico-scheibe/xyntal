# Werkzeuge für die 3D-Bilder der Zugfahrt. Maß: Meter, x = Fahrtrichtung, Kamera schaut von -y mit 8 Grad Neigung.
import bpy, bmesh, math, numpy as np, os, sys
from mathutils import Matrix, Vector
NEIG=math.radians(8); D=bpy.data
def leer():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene; s.render.engine='CYCLES'; c=s.cycles; c.device='CPU'; c.samples=24; c.use_adaptive_sampling=True; c.adaptive_threshold=.05; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'
    c.max_bounces=5; c.transparent_max_bounces=6; c.caustics_reflective=c.caustics_refractive=False
    s.render.film_transparent=True; s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA'; s.view_settings.view_transform='AgX'; s.view_settings.look='AgX - Medium High Contrast'; s.render.threads_mode='AUTO'
    MAT.clear(); LEUCHT.clear()
MAT={}; LEUCHT=[]
def lin(h): h=h.lstrip('#'); return tuple(((v/12.92) if v<=.04045 else ((v+.055)/1.055)**2.4) for v in (int(h[i:i+2],16)/255 for i in (0,2,4)))+(1,)
def mat(name,farbe='#888888',rau=.5,metall=0,lack=0,bump=None,mix=None,glas=False):
    if name in MAT: return MAT[name]
    m=D.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; b=n['Principled BSDF']; b.inputs['Base Color'].default_value=lin(farbe); b.inputs['Roughness'].default_value=rau; b.inputs['Metallic'].default_value=metall
    if lack: b.inputs['Coat Weight'].default_value=lack; b.inputs['Coat Roughness'].default_value=.06
    tc=n.new('ShaderNodeTexCoord')
    if mix: # zweite Farbe über Rauschen
        t=n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=mix[1]; t.inputs['Detail'].default_value=5; l.new(tc.outputs['Object'],t.inputs['Vector']); r=n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.36; r.color_ramp.elements[1].position=.66; r.color_ramp.elements[0].color=lin(farbe); r.color_ramp.elements[1].color=lin(mix[0]); l.new(t.outputs['Fac'],r.inputs['Fac']); l.new(r.outputs['Color'],b.inputs['Base Color'])
    if bump: # (art, scale, stärke, richtung)
        art,sc,st,ri=bump
        if art=='wellen': w=n.new('ShaderNodeTexWave'); w.wave_type='BANDS'; w.bands_direction=ri; w.wave_profile='SAW'; w.inputs['Scale'].default_value=sc; w.inputs['Distortion'].default_value=0
        else: w=n.new('ShaderNodeTexNoise'); w.inputs['Scale'].default_value=sc; w.inputs['Detail'].default_value=6
        l.new(tc.outputs['Object'],w.inputs['Vector']); q=n.new('ShaderNodeBump'); q.inputs['Strength'].default_value=st; q.inputs['Distance'].default_value=.05; l.new(w.outputs[0],q.inputs['Height']); l.new(q.outputs['Normal'],b.inputs['Normal'])
        if art=='wellen': # Fugen auch in der Farbe
            pass
    if glas: b.inputs['Alpha'].default_value=glas; b.inputs['Specular IOR Level'].default_value=.9
    MAT[name]=m; return m
def leucht(name,farbe,licht): # licht = {'n':..,'a':..,'t':..}
    if name in MAT: return MAT[name]
    m=D.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=lin('#1c2732' if name in('scheibeAn','bueroan') else farbe); b.inputs['Emission Color'].default_value=lin(farbe); b.inputs['Roughness'].default_value=.4; LEUCHT.append((b,licht)); MAT[name]=m; return m
def ding(name,me,m=None):
    o=D.objects.new(name,me); bpy.context.scene.collection.objects.link(o)
    if m: me.materials.append(m)
    return o
def netz(v,f,m=None,name='n',glatt=False,mi=None):
    me=D.meshes.new(name); me.from_pydata([tuple(x) for x in v],[],[tuple(x) for x in f]); me.update()
    o=ding(name,me); 
    for x in (m if isinstance(m,list) else [m] if m else []): me.materials.append(x)
    if mi is not None: me.polygons.foreach_set('material_index',mi)
    if glatt: me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    return o
def kasten(x,y,z,a,b,c,m,rund=0,mitte=False,par=None): # x,y,z = Ecke unten vorne links oder Mitte
    if not mitte: x,y,z=x+a/2,y+b/2,z+c/2
    me=D.meshes.new('k'); bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1,matrix=Matrix.Diagonal((a,b,c,1)))
    if rund: bmesh.ops.bevel(bm,geom=bm.edges[:],offset=min(rund,min(a,b,c)*.49),segments=3,profile=.5,affect='EDGES')
    bm.to_mesh(me); bm.free(); o=ding('k',me,m); o.location=(x,y,z)
    if rund: me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    if par: o.parent=par
    return o
def rohr(p,q,r,m,seg=10,par=None,r2=None):
    p,q=Vector(p),Vector(q); d=q-p; me=D.meshes.new('r'); bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=seg,radius1=r,radius2=r if r2 is None else r2,depth=d.length); bm.to_mesh(me); bm.free(); me.polygons.foreach_set('use_smooth',[len(f.vertices)==4 for f in me.polygons])
    o=ding('r',me,m); o.location=(p+q)/2; o.rotation_mode='QUATERNION'; o.rotation_quaternion=d.to_track_quat('Z','Y')
    if par: o.parent=par
    return o
def kugel(x,y,z,r,m,sk=(1,1,1),par=None):
    me=D.meshes.new('u'); bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=20,v_segments=12,radius=r); bm.to_mesh(me); bm.free(); me.polygons.foreach_set('use_smooth',[True]*len(me.polygons)); o=ding('u',me,m); o.location=(x,y,z); o.scale=sk
    if par: o.parent=par
    return o
def gruppe(x=0,y=0,z=0,dreh=0,g=1):
    o=D.objects.new('g',None); bpy.context.scene.collection.objects.link(o); o.location=(x,y,z); o.rotation_euler=(0,0,math.radians(dreh)); o.scale=(g,g,g); return o
# --- Licht: n = Nacht, a = Morgenrot, t = Tag
def licht(art):
    s=bpy.context.scene
    for o in [o for o in s.collection.objects if o.type=='LIGHT' and o.name.startswith('Sonne')]: D.objects.remove(o)
    w=D.worlds.new('W'); s.world=w; w.use_nodes=True; n=w.node_tree.nodes; l=w.node_tree.links; n.clear(); aus=n.new('ShaderNodeOutputWorld'); bg=n.new('ShaderNodeBackground'); tc=n.new('ShaderNodeTexCoord'); sp=n.new('ShaderNodeSeparateXYZ'); r=n.new('ShaderNodeValToRGB'); mp=n.new('ShaderNodeMapRange'); mp.inputs['From Min'].default_value=-1
    l.new(tc.outputs['Generated'],sp.inputs[0]); l.new(sp.outputs['Z'],mp.inputs['Value']); l.new(mp.outputs[0],r.inputs['Fac']); l.new(r.outputs[0],bg.inputs['Color']); l.new(bg.outputs[0],aus.inputs[0])
    F={'n':(['#0a0d18','#26305c','#1a2350'],.85),'a':(['#3b2f3f','#f0a287','#6f74b4'],.8),'t':(['#6d7466','#dcebf7','#6fa9e6'],1.0)}[art]; e=r.color_ramp.elements; e[0].position=.42; e[0].color=lin(F[0][0]); e[1].position=1; e[1].color=lin(F[0][2]); z=e.new(.53); z.color=lin(F[0][1]); bg.inputs['Strength'].default_value=F[1]
    farbe,st,ri,wi={'n':('#a9bcff',1.0,(-.45,.55,-.8),1.5),'a':('#ff9a55',4.2,(-.86,.38,-.30),2),'t':('#fff0d8',4.6,(-.52,.62,-.66),1.2)}[art]
    L=D.lights.new('Sonne','SUN'); L.color=lin(farbe)[:3]; L.energy=st; L.angle=math.radians(wi); o=D.objects.new('Sonne',L); s.collection.objects.link(o); o.rotation_mode='QUATERNION'; o.rotation_quaternion=Vector(ri).to_track_quat('-Z','Y')
    for b,k in LEUCHT: b.inputs['Emission Strength'].default_value=k[art]
# --- Aufnahme: Ausschnitt in Bildmetern (x links/rechts, h unten/oben), h=0 liegt auf z=0,y=0
def bild(datei,x0,x1,h0,h1,ppm,proben=None):
    s=bpy.context.scene; c=D.cameras.new('K'); c.type='ORTHO'; o=D.objects.new('K',c); s.collection.objects.link(o); s.camera=o; b,h=x1-x0,h1-h0; s.render.resolution_x=round(b*ppm); s.render.resolution_y=round(h*ppm); s.render.resolution_percentage=100; c.ortho_scale=max(b,h); c.clip_end=2000
    auf=Vector((0,math.sin(NEIG),math.cos(NEIG))); vor=Vector((0,math.cos(NEIG),-math.sin(NEIG))); o.location=Vector(((x0+x1)/2,0,0))+auf*(h0+h1)/2-vor*400; o.rotation_euler=(math.pi/2-NEIG,0,0)
    if proben: s.cycles.samples=proben
    s.render.filepath=f'/home/claude/b3d/aus/{datei}.png'; bpy.ops.render.render(write_still=True); D.objects.remove(o)
def lichter(datei,*a,arten='nat',**k):
    for x in arten: licht(x); bild(f'{datei}-{x}',*a,**k)
