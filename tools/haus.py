# Das Haus der Startseite, vollständig aus Code (Blender als Python-Modul: pip install bpy).
# Aufruf: python haus.py BREITE HÖHE PROBEN AUSGABE.png LICHT BILD
#   LICHT: an (Abend), aus (Abend, Lampen aus), tag      BILD: quer, hoch, dach, band oder ein Zimmer (musik, buero, ...)
# Die Webseite nutzt: quer 2400x1500, hoch 1080x2250, Zimmer 1600x1000 (an) und 1280x800 (tag), dach 1760x1100, band 2000x833, Proben um 40 bis 60.
# quer und hoch schreiben orte-*.json: Lage der Zimmer in Prozent, kommt in index.html (--qx ...). Danach haus-packen.py.
import bpy,math,random,sys,os
from mathutils import Vector,Matrix
R=random.Random(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene;C=S.collection
def hx(h):
    h=h.lstrip('#');f=lambda v:(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4)
    return tuple(f(int(h[i:i+2],16)/255) for i in(0,2,4))+(1,)
M={}
def mat(n,c='#888888',r=.6,m=0,em=None,es=0,noise=0,bump=0,sc=4,stretch=None,trans=0):
    if n in M:return M[n]
    x=bpy.data.materials.new(n);x.use_nodes=True;t=x.node_tree;b=t.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value=hx(c);b.inputs['Roughness'].default_value=r;b.inputs['Metallic'].default_value=m
    if trans:b.inputs['Transmission Weight'].default_value=trans
    if em:b.inputs['Emission Color'].default_value=hx(em);b.inputs['Emission Strength'].default_value=es
    if noise or bump:
        co=t.nodes.new('ShaderNodeTexCoord');mp=t.nodes.new('ShaderNodeMapping');no=t.nodes.new('ShaderNodeTexNoise')
        no.inputs['Scale'].default_value=sc;no.inputs['Detail'].default_value=6
        if stretch:mp.inputs['Scale'].default_value=stretch
        t.links.new(co.outputs['Object'],mp.inputs[0]);t.links.new(mp.outputs[0],no.inputs['Vector'])
        if noise:
            rp=t.nodes.new('ShaderNodeValToRGB');a=hx(c)
            rp.color_ramp.elements[0].position=.3;rp.color_ramp.elements[1].position=.7
            rp.color_ramp.elements[0].color=tuple(v*(1-noise) for v in a[:3])+(1,);rp.color_ramp.elements[1].color=tuple(min(1,v*(1+noise)) for v in a[:3])+(1,)
            t.links.new(no.outputs['Fac'],rp.inputs[0]);t.links.new(rp.outputs[0],b.inputs['Base Color'])
        if bump:
            bu=t.nodes.new('ShaderNodeBump');bu.inputs['Strength'].default_value=bump;bu.inputs['Distance'].default_value=.02
            t.links.new(no.outputs['Fac'],bu.inputs['Height']);t.links.new(bu.outputs[0],b.inputs['Normal'])
    M[n]=x;return x
def bild(n,f,es=1.2):
    x=bpy.data.materials.new(n);x.use_nodes=True;t=x.node_tree;t.nodes.clear()
    i=t.nodes.new('ShaderNodeTexImage');i.image=bpy.data.images.load(f);e=t.nodes.new('ShaderNodeEmission');e.inputs[1].default_value=es
    o=t.nodes.new('ShaderNodeOutputMaterial');t.links.new(i.outputs[0],e.inputs[0]);t.links.new(e.outputs[0],o.inputs[0]);return x
def obj(n,v,f,m,smooth=False):
    me=bpy.data.meshes.new(n);me.from_pydata(v,[],f);me.update()
    o=bpy.data.objects.new(n,me);C.objects.link(o)
    if m:me.materials.append(m)
    if smooth:
        for p in me.polygons:p.use_smooth=True
    return o
def box(x0,x1,y0,y1,z0,z1,m,bev=0):
    v=[(x-(x0+x1)/2,y-(y0+y1)/2,z-(z0+z1)/2) for z in(z0,z1) for y in(y0,y1) for x in(x0,x1)]
    o=obj('box',v,[(0,2,3,1),(4,5,7,6),(0,1,5,4),(2,6,7,3),(0,4,6,2),(1,3,7,5)],m)
    o.location=((x0+x1)/2,(y0+y1)/2,(z0+z1)/2)
    if bev:
        b=o.modifiers.new('b','BEVEL');b.width=bev;b.segments=3;b.harden_normals=False
        for p in o.data.polygons:p.use_smooth=True
    return o
def stab(a,b,r0,r1,m,n=12):
    a=Vector(a);b=Vector(b);d=b-a;q=d.to_track_quat('Z','Y');v=[];
    for k,(p,r) in enumerate(((a,r0),(b,r1))):
        for i in range(n):
            w=2*math.pi*i/n;v.append(p+q@Vector((r*math.cos(w),r*math.sin(w),0)))
    f=[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]+[tuple(range(n))[::-1],tuple(range(n,2*n))]
    return obj('stab',[tuple(x) for x in v],f,m,True)
def kugel(p,s,m,n=16):
    v=[];f=[]
    for i in range(n+1):
        t=math.pi*i/n
        for j in range(2*n):
            w=math.pi*j/n;v.append((math.sin(t)*math.cos(w),math.sin(t)*math.sin(w),math.cos(t)))
    for i in range(n):
        for j in range(2*n):
            f.append((i*2*n+j,(i+1)*2*n+j,(i+1)*2*n+(j+1)%(2*n),i*2*n+(j+1)%(2*n)))
    o=obj('kugel',v,f,m,True);o.location=p;o.scale=s if hasattr(s,'__len__') else (s,)*3;return o
def flaeche(p,sx,sy,w,c,rot=(0,0,0)):
    l=bpy.data.lights.new('a','AREA');l.shape='RECTANGLE';l.size=sx;l.size_y=sy;l.energy=w;l.color=hx(c)[:3]
    o=bpy.data.objects.new('a',l);o.location=p;o.rotation_euler=rot;C.objects.link(o);o.visible_camera=False;return o
def punkt(p,w,c,r=.08):
    l=bpy.data.lights.new('p','POINT');l.energy=w;l.color=hx(c)[:3];l.shadow_soft_size=r
    o=bpy.data.objects.new('p',l);o.location=p;C.objects.link(o);return o
def kamera(p,z,mm,fs=None,fd=None,sh=(0,0)):
    c=bpy.data.cameras.new('c');o=bpy.data.objects.new('c',c);C.objects.link(o);o.location=p
    o.rotation_euler=(Vector(z)-Vector(p)).to_track_quat('-Z','Y').to_euler();c.lens=mm;c.shift_x,c.shift_y=sh
    if fs:c.dof.use_dof=True;c.dof.aperture_fstop=fs;c.dof.focus_distance=fd
    S.camera=o;return o
def himmel(stufen,staerke=1):
    w=bpy.data.worlds.new('w');S.world=w;w.use_nodes=True;t=w.node_tree;bg=t.nodes['Background']
    co=t.nodes.new('ShaderNodeTexCoord');se=t.nodes.new('ShaderNodeSeparateXYZ');rp=t.nodes.new('ShaderNodeValToRGB')
    t.links.new(co.outputs['Generated'],se.inputs[0]);t.links.new(se.outputs[2],rp.inputs[0]);t.links.new(rp.outputs[0],bg.inputs[0])
    e=rp.color_ramp.elements
    for i,(p,c) in enumerate(stufen):
        k=e[i] if i<2 else e.new(p);k.position=p;k.color=hx(c)
    bg.inputs[1].default_value=staerke
def render(out,w,h,s,look='AgX - Medium High Contrast',exp=0):
    S.render.engine='CYCLES';S.cycles.device='CPU';S.cycles.samples=s;S.cycles.use_denoising=True;S.cycles.denoiser='OPENIMAGEDENOISE'
    S.cycles.use_adaptive_sampling=True;S.cycles.adaptive_threshold=.02;S.cycles.max_bounces=6;S.cycles.sample_clamp_indirect=4
    S.render.resolution_x=w;S.render.resolution_y=h;S.render.filepath=out;S.view_settings.view_transform='AgX'
    try:S.view_settings.look=look
    except Exception as e:print(e)
    S.view_settings.exposure=exp;bpy.ops.render.render(write_still=True)
# ---------- Das Haus ----------
W,H,SA=int(sys.argv[1]),int(sys.argv[2]),int(sys.argv[3]);out=sys.argv[4]
A=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../public/assets/img/')
beton=mat('beton','#b9b3a8',.75,noise=.12,bump=.25,sc=3);dunkel=mat('dunkel','#23262a',.4,.6);holz=mat('holz','#a8713f',.45,noise=.25,sc=3,stretch=(1,14,14))
eiche=mat('eiche','#c79a66',.5,noise=.18,sc=3,stretch=(1,12,12));wand=mat('wand','#e6ddcd',.85);weiss=mat('weiss','#efece5',.5)
tuerkis=mat('tuerkis','#2f9c90',.35,.25);creme=mat('creme','#ece4d2',.4);petrol=mat('petrol','#174a48',.7);ton=mat('ton','#b4593a',.75);ocker=mat('ocker','#c98a34',.75);blau=mat('blau','#2d4668',.7)
gruen=mat('blatt','#3f6b35',.6,noise=.35,sc=1.5);laub=mat('laub','#3a5f35',.7,noise=.4,sc=.6);stamm=mat('stamm','#3d2e24',.9)
glas=mat('glas','#ffffff',.02,trans=1);lampe=mat('lampe','#fff0d8',.5,em='#ffd29a',es=9)
B0,F,T=0.0,3.5,7.0   # Geschosshoehe, Tiefe
XL=[(-12,-5.2),(5.2,12)];NG=4;D=.32
# --- Rohbau
for k in range(NG+1):
    z=k*F
    if k in(0,NG):box(-12.33,12.33,-.34,T-.01,z-D,z,beton,.02)
    else:
        for a,b in XL:box(a-.33,b+(.23 if a<0 else .33),-.34,T-.01,z-D,z,beton,.02)
        box(-5.1,5.1,5.2,T,z-D,z,beton,.02)
    for a,b in XL:
        if k<NG:box(a,b,0,T,z,z+.03,eiche if k%2 else holz)
for x in(-12.3,12):box(x,x+.3,-.3,T,-D,NG*F,beton,.02)
box(-12.3,12.3,T,T+.3,-D,NG*F,beton)
for x in(-5.2,5.0):box(x,x+.2,.9,T,0,NG*F-D,wand)
farb=[[wand,petrol,wand,ton],[ocker,wand,petrol,wand]]
for s,(a,b) in enumerate(XL):
    for k in range(NG):box(a,b,T-.06,T,k*F,k*F+F-D,farb[s][k])
# Glasbruestungen und Rahmen vorn
for a,b in XL:
    for k in range(1,NG):
        box(a,b,-.24,-.22,k*F,k*F+.95,glas);box(a,b,-.26,-.2,k*F+.95,k*F+.99,dunkel)
# --- Atrium: zwei Treppen kreuzen sich zum X
def treppe(x0,z0,x1,z1,y,m,br=1.5):
    n=34;dx=(x1-x0)/n;dz=(z1-z0)/n
    for i in range(n):
        x=x0+dx*i;box(min(x,x+dx*1.25),max(x,x+dx*1.25),y+.08,y+br-.08,z0+dz*i+dz-.06,z0+dz*i+dz,m)
    L=Vector((x1-x0,0,z1-z0));nrm=Vector((-L.z,0,L.x)).normalized()
    if nrm.z<0:nrm=-nrm
    for yy in(y,y+br-.1):
        p=[Vector((x0,0,z0))-nrm*.5,Vector((x1,0,z1))-nrm*.5,Vector((x1,0,z1))+nrm*.14,Vector((x0,0,z0))+nrm*.14]
        v=[(q.x,yy+e,q.z) for e in(0,.1) for q in p];o=obj('wange',v,[(0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)],m)
        b=o.modifiers.new('b','BEVEL');b.width=.02;b.segments=2
        q=Vector((0,0,1.05));stab(Vector((x0,yy+.05,z0))+q,Vector((x1,yy+.05,z1))+q,.03,.03,m,10)
        for i in range(0,13):
            e=Vector((x0,yy+.05,z0)).lerp(Vector((x1,yy+.05,z1)),i/12);stab(e,e+q,.012,.012,m,6)
treppe(-4.3,0,4.3,3*F,1.0,tuerkis);treppe(4.3,0,-4.3,3*F,3.0,creme)
for k in(1,2,3):
    box(-5,5,5.15,5.2,k*F,k*F+.95,glas);box(-5,5,5.13,5.22,k*F+.95,k*F+.99,dunkel)
box(-5,-3.9,.9,5.2,3*F-.2,3*F,beton);box(3.9,5,.9,5.2,3*F-.2,3*F,beton)
# --- Menschen
haut=['#e2b594','#c68f68','#8a5a3c','#f0c9ab','#5f3d2a'];stoff=['#2f9c90','#d9d2c2','#b4593a','#2d4668','#c98a34','#4a4e54','#7c8f6a','#e9e4d8'];hose=['#23272e','#3a4658','#5a4b3c','#2c2f33']
def glied(teile,m,vox=.018):
    os=[]
    for t in teile:
        os.append(stab(*t[1:],m,10) if t[0]=='s' else kugel(t[1],t[2],m,8))
    bpy.ops.object.select_all(action='DESELECT')
    for o in os:o.select_set(True)
    bpy.context.view_layer.objects.active=os[0];bpy.ops.object.join();o=bpy.context.object
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    r=o.modifiers.new('r','REMESH');r.mode='VOXEL';r.voxel_size=vox;r.use_smooth_shade=True
    s=o.modifiers.new('s','SMOOTH');s.iterations=6;return o
def mensch(x,y,z,dreh=0,pose='steht',arm=None):
    i=R.randrange(99);h=mat('h%d'%(i%5),haut[i%5],.6);st=mat('s%d'%(i%8),stoff[i%8],.85);ho=mat('o%d'%(i%4),hose[i%4],.85);ha=mat('ha%d'%(i%3),['#1c1613','#4a3220','#a07a4a'][i%3],.8)
    hz=.95 if pose!='sitzt' else .5;t=[]
    if pose=='sitzt':bein=[[('s',(a,0,hz),(a,.44,hz),.085,.07),('s',(a,.44,hz),(a*1.1,.42,.06),.065,.045),('s',(a*1.1,.38,.04),(a*1.1,.6,.03),.045,.035)] for a in(-.1,.1)]
    elif pose=='geht':bein=[[('s',(a,0,hz),(a,g*.14,.5),.09,.065),('s',(a,g*.14,.5),(a,g*.34-.05,.07),.065,.045),('s',(a,g*.34-.08,.05),(a,g*.34+.14,.04),.045,.035)] for a,g in((-.09,1),(.09,-1))]
    else:bein=[[('s',(a,0,hz),(a*1.1,.02,.5),.09,.065),('s',(a*1.1,.02,.5),(a*1.2,0,.06),.065,.045),('s',(a*1.2,-.04,.04),(a*1.25,.17,.035),.045,.035)] for a in(-.09,.09)]
    L=hz+.02;sch=L+.5
    oben=[('k',(0,0,L+.05),(.16,.11,.13)),('k',(0,0,L+.28),(.175,.115,.24)),('s',(-.17,0,sch-.03),(.17,0,sch-.03),.07,.07)]
    hd=[]
    for sg in(-1,1):
        if arm=='vor' or pose=='sitzt' and arm!='ruhig':e=(sg*.25,.1,sch-.28);hn=(sg*.14,.38,sch-.26)
        elif arm=='hoch' and sg>0:e=(sg*.32,.12,sch+.02);hn=(sg*.36,.3,sch+.22)
        else:e=(sg*.24,-.02,sch-.3);hn=(sg*.23,.09,sch-.56)
        oben+=[('s',(sg*.19,0,sch-.03),e,.055,.045),('s',e,hn,.045,.033)];hd.append(('k',hn,(.042,.05,.05)))
    kopf=[('k',(0,.02,sch+.21),(.085,.1,.12)),('s',(0,0,sch-.02),(0,.01,sch+.14),.052,.048)]+hd
    os=[glied(bein[0]+bein[1],ho),glied(oben,st),glied(kopf,h,.014),glied([('k',(0,-.015,sch+.245),(.096,.105,.115))]+([('k',(0,-.1,sch+.16),(.07,.05,.12))] if i%2 else []),ha,.014)]
    w=math.radians(dreh);MM=Matrix.Translation((x,y,z))@Matrix.Rotation(w,4,'Z')
    for o in os:o.matrix_world=MM@o.matrix_world
# --- Moebel
def tisch(x0,x1,y0,y1,z,m=eiche,h=.74):
    box(x0,x1,y0,y1,z+h-.04,z+h,m,.01)
    for x in(x0+.08,x1-.08):
        for y in(y0+.08,y1-.08):stab((x,y,z),(x,y,z+h-.04),.025,.025,dunkel,8)
def stuhl(x,y,z,m=dunkel):
    box(x-.22,x+.22,y-.22,y+.22,z+.43,z+.47,m,.015);box(x-.22,x+.22,y-.24,y-.2,z+.55,z+.88,m,.015)
    for a in(-.18,.18):
        for b in(-.18,.18):stab((x+a,y+b,z),(x+a,y+b,z+.44),.015,.015,dunkel,6)
schirme=[bild('b'+n,A+f'app-{n}-960.webp',1.5) for n in('home','calendar','workspaces','messages')]
def schirm(x,y,z,w,m,dreh=0,stand=True):
    h=w*.64;o=obj('sch',[(-w/2,0,0),(w/2,0,0),(w/2,0,h),(-w/2,0,h)],[(0,1,2,3)],m)
    uv=o.data.uv_layers.new();
    for l,c in zip(uv.data,[(0,0),(1,0),(1,1),(0,1)]):l.uv=c
    g=box(-w/2-.02,w/2+.02,.005,.04,-.02,h+.02,dunkel);M0=Matrix.Translation((x,y,z))@Matrix.Rotation(math.radians(dreh),4,'Z')
    o.matrix_world=M0;g.matrix_world=M0@Matrix.Translation(g.location)
    if stand:stab((x,y+.05,z-.2),(x,y+.05,z+.1),.02,.02,dunkel,8);box(x-.14,x+.14,y-.05,y+.15,z-.2,z-.19,dunkel)
def regal(x0,x1,z,hoch=2.4,n=5,buch=True):
    y=T-.42
    for i in range(n+1):box(x0,x1,y,T-.07,z+hoch*i/n,z+hoch*i/n+.03,holz)
    for x in(x0,x1-.03):box(x,x+.03,y,T-.07,z,z+hoch,holz)
    for i in range(n):
        x=x0+.06
        while x<x1-.15:
            if R.random()<.14:x+=R.uniform(.15,.4);continue
            b=R.uniform(.03,.07) if buch else R.uniform(.2,.42);hh=hoch/n*R.uniform(.55,.85)
            if x+b>x1-.05:break
            box(x,x+b,y+.04,y+.3,z+hoch*i/n+.03,z+hoch*i/n+.03+hh,R.choice([ton,ocker,petrol,creme,blau,weiss,tuerkis]),.004);x+=b+.005
def pflanze(x,y,z,g=1.,topf=weiss,bl=gruen,n=90):
    stab((x,y,z),(x,y,z+.35*g),.14*g,.18*g,topf,20);v=[];f=[]
    for i in range(n):
        w=R.uniform(0,6.28);e=R.uniform(.25,1.35);l=R.uniform(.35,.95)*g;d=Vector((math.cos(w)*math.cos(e),math.sin(w)*math.cos(e),math.sin(e)));s=d.cross(Vector((0,0,1))).normalized()*.055*g
        p=Vector((x,y,z+.33*g));q=p+d*l*.6;r=p+d*l-Vector((0,0,.22*l));k=len(v);v+=[p,q+s,r,q-s];f.append((k,k+1,k+2,k+3))
    # Blätter wachsen nicht durch Wände
    if z<4*F-.5:
        w0,w1=next(((p+.2,q-.2) for p,q in((-12,-5.2),(-5.2,5.2),(5.2,12)) if p<x<q),(-99,99))
        v=[Vector((min(max(a[0],w0),w1),min(a[1],max(y+.1,T-.35)),a[2])) for a in v]
    obj('pfl',[tuple(a) for a in v],f,bl,True)
def haenge(x,y,z,l=.9,r=.16):
    stab((x,y,z),(x,y,z-l),.008,.008,dunkel,6);stab((x,y,z-l-.16),(x,y,z-l),r,r*.35,dunkel,24);kugel((x,y,z-l-.15),.07,lampe,8);punkt((x,y,z-l-.28),55,'#ffc27a')
def decke(s,k,w=170,c='#ffd8a8'):
    a,b=XL[s];flaeche(((a+b)/2,2.6,k*F+F-D-.03),b-a-1,3.6,w,c)
for s in(0,1):
    for k in range(4):decke(s,k,[[190,110,210,130],[150,230,140,190]][s][k])
# L0 Werkstatt
z=0.03;tisch(-11.3,-8.1,3.2,4.3,z,holz,.9);regal(-11.6,-8,z,2.5,4,False);box(-10.8,-10.3,3.5,3.9,.93,1.25,tuerkis,.02);box(-9.4,-8.9,3.4,3.9,.93,1.1,ocker,.02)
for cx in(-7.3,-6.2):
    bpy.ops.mesh.primitive_torus_add(major_radius=.34,minor_radius=.022,location=(cx,2.2,.37),rotation=(math.pi/2,0,0),major_segments=40);bpy.context.object.data.materials.append(dunkel)
P={'h':(-7.3,2.2,.37),'t':(-6.85,2.2,.4),'s':(-7.0,2.2,.92),'l':(-6.38,2.2,.95),'v':(-6.2,2.2,.37)}
for a,b in('ht','hs','ts','sl','tl','lv'):stab(P[a],P[b],.022,.022,ton,8)
box(-7.13,-6.88,2.15,2.25,.96,1.0,dunkel,.02);stab((-6.42,1.95,1.05),(-6.42,2.45,1.05),.014,.014,dunkel,8)
mensch(-9.6,2.7,z,0,'steht','vor');mensch(-6.9,1.4,z,10,'steht','vor');haenge(-10.3,3,F-D);haenge(-8.9,3,F-D)
# L1 Musik
z=F+.03;tisch(-10.4,-7.6,3.6,4.5,z,holz)
box(-10.1,-8.9,3.65,4.05,z+.74,z+.83,dunkel,.01);[box(-10.06+i*.08,-9.99+i*.08,3.67,3.85,z+.83,z+.845,creme) for i in range(14)]
schirm(-8.3,4.1,z+.95,.75,schirme[3]);[ (box(x,x+.42,4.5,4.95,z+.9,z+1.6,dunkel,.02),kugel((x+.21,4.49,z+1.12),(.15,.02,.15),creme,10)) for x in(-10.9,-7.5)]
for i in range(6):box(-11.5+i*1.0,-10.65+i*1.0,T-.18,T-.07,z+1.75,z+2.6,[ton,ocker,tuerkis][i%3],.02)
stuhl(-9.5,3.0,z);mensch(-9.5,2.95,z,0,'sitzt');stab((-6.4,3,z),(-6.4,3,z+1.5),.014,.014,dunkel,8);kugel((-6.4,2.95,z+1.55),(.05,.05,.08),dunkel,8);mensch(-6.4,3.6,z,170,'steht');pflanze(-11.5,1.3,z,1.1)
# L2 Buero
z=2*F+.03
for x in(-10.3,-7.2):
    tisch(x-1,x+1,3.1,4,z);schirm(x,3.7,z+.95,.95,schirme[0 if x<-9 else 2]);stuhl(x,2.55,z,petrol);mensch(x,2.5,z,0,'sitzt')
mensch(-8.75,2.7,z,-70,'steht','vor');regal(-11.7,-9.2,z,1.5,3);pflanze(-5.8,5.6,z,1.6);haenge(-10.3,3.3,z+F-D,1.);haenge(-7.2,3.3,z+F-D,1.)
# L3 Besprechung
z=3*F+.03;tisch(-10.2,-7.2,2.9,4.1,z,eiche)
for x,y,d in((-9.6,2.5,0),(-7.9,2.5,0),(-9.3,4.5,180),(-8.2,4.5,180)):stuhl(x,y,z,creme) if d==0 else None;mensch(x,y,z,d,'sitzt')
regal(-11.8,-5.6,z,2.5,5);haenge(-9.5,3.4,z+F-D,1.);haenge(-7.9,3.4,z+F-D,1.);mensch(-6.2,2.4,z,60,'steht','hoch')
# R0 Kaffee
z=.03;box(6.6,10.6,3.4,4.1,z,z+1.05,petrol,.01);box(6.5,10.7,3.3,4.2,z+1.05,z+1.1,eiche,.01);regal(6.4,10.9,z+1.3,1.3,3,False);box(9.3,10,3.5,4,z+1.1,z+1.5,creme,.03)
for x in(7.2,8.3,9.4):haenge(x,3.5,F-D,.95)
mensch(8.6,4.9,z,180,'steht','vor');mensch(7.3,2.8,z,0,'steht','vor');mensch(8.0,2.6,z,50,'steht');tisch(10.5,11.5,1.4,2.2,z);mensch(10.1,1.8,z,-90,'sitzt');stuhl(10.1,1.8,z)
# R1 Foto
z=F+.03;rol=[];
for i in range(13):
    a=i/12*math.pi/2;rol.append((5.9-5.9,3.0+1.2+1.0*math.sin(a),z+1.0-1.0*math.cos(a)+.01))
prof=[(0,2.2,z+.01)]+rol+[(0,5.2,z+2.9)];v=[(x,p[1],p[2]) for p in prof for x in(6.0,9.3)];obj('papier',v,[(2*i,2*i+1,2*i+3,2*i+2) for i in range(len(prof)-1)],mat('papier','#d98f6c',.9),True)
mensch(7.6,3.9,z,185,'steht','hoch');stab((9.9,2.6,z),(9.9,2.6,z+2.),.02,.02,dunkel);o=box(-.5,.5,-.05,.05,-.5,.5,mat('softbox','#ffffff',.5,em='#fff3e0',es=7));o.location=(9.75,2.7,z+2.);o.rotation_euler=(.3,0,1.0)
for a in(0,2.1,4.2):stab((8.6+.35*math.cos(a),1.6+.35*math.sin(a),z),(8.6,1.6,z+1.3),.015,.015,dunkel,6)
box(8.5,8.7,1.5,1.75,z+1.3,z+1.46,dunkel,.02);stab((8.6,1.74,z+1.38),(8.6,1.95,z+1.38),.055,.06,dunkel);mensch(8.6,1.05,z,0,'steht','vor');tisch(10.4,11.7,4.4,5.3,z);schirm(11,5,z+.95,.7,schirme[1])
# R2 Planung an der grossen Wand
z=2*F+.03;schirm(8.6,T-.12,z+.7,3.1,schirme[2],0,False);tisch(6.9,10.3,2.7,3.6,z,holz);mensch(7.1,4.9,z,-60,'steht','hoch');mensch(8.3,2.1,z,0,'steht','vor');mensch(9.5,2.1,z,0,'steht');mensch(10.9,3.2,z,70,'steht');pflanze(6,5.9,z,1.5)
[box(7.3+i*.7,7.75+i*.7,2.9,3.3,z+.745,z+.752,R.choice([weiss,creme,ocker])) for i in range(4)]
# R3 Pflanzen und Lesen
z=3*F+.03;box(6.4,8.9,4.3,5.3,z+.18,z+.45,ton,.08);box(6.4,8.9,5.1,5.4,z+.4,z+.95,ton,.08);mensch(7.2,4.75,z,180,'sitzt');mensch(8.2,4.75,z,180,'sitzt');tisch(7,8.4,3,3.7,z,eiche,.4)
for x,y,g in((11.3,5.8,2.2),(10.3,6.1,1.7),(11.5,3.6,1.3),(5.9,5.9,1.9),(9.6,5.9,1.5)):pflanze(x,y,z,g)
haenge(7.7,3.6,z+F-D,1.1,.3);mensch(10.3,2.2,z,-120,'steht','vor')
# Atrium
pfl=[(-3.9,4.4,2.6),(3.8,4.5,2.4)]
for x,y,g in pfl:pflanze(x,y,0.03,g,creme)
def auf(t,y,rl,d):
    n=34;i=int(t*n);x=(-4.3+8.6*t)*(1 if rl else -1);mensch(x,y,i*3*F/n+3*F/n,d,'geht')
auf(.5,1.72,1,90);auf(.56,1.78,1,90);auf(.13,3.75,0,90);auf(.22,1.75,1,-90);auf(.72,1.7,1,90);auf(.3,3.75,0,90);auf(.84,3.75,0,-90)
mensch(.2,1.6,.0,150,'steht','vor');mensch(-.5,2.0,.0,-60,'steht');mensch(1.5,5.7,2*F,180,'steht','vor');mensch(-1.8,5.8,F,180,'steht')
for k in range(4):flaeche((0,6.1,k*F+F-D-.03),8.5,1.2,75,'#ffd8a8')
for x,l in((-1.6,2.2),(0,3.2),(1.6,2.6)):
    stab((x,2.5,4*F-D),(x,2.5,4*F-D-l),.01,.01,dunkel,6);kugel((x,2.5,4*F-D-l-.28),.28,mat('ball','#fff0d8',.5,em='#ffd9a6',es=4),16);punkt((x,2.5,4*F-D-l-.28),110,'#ffc98a',.28)
flaeche((0,2.2,4*F-D-.05),8,3,260,'#ffd9ab')
# Dach
zd=4*F
for y in(-.2,T-.05):box(-12.2,12.2,y,y+.02,zd,zd+.95,glas);box(-12.2,12.2,y-.02,y+.04,zd+.95,zd+.99,dunkel)
tisch(-3,.6,2.2,3.2,zd,eiche)
for x,y,d in((-2.3,1.8,0),(-.9,1.8,0),(-1.6,3.6,180),(-.2,3.6,180)):mensch(x,y,zd,d,'sitzt')
mensch(4.6,.5,zd,200,'steht');mensch(5.3,.6,zd,160,'steht','vor');mensch(-8,.5,zd,180,'steht')
for x,g in((-11.2,1.8),(-9.8,1.3),(11.2,2.),(9.6,1.5),(7.8,1.2)):pflanze(x,1.2,zd,g,beton)
pm=[(-4.6,1.2),(1.8,1.2),(1.8,4.4),(-4.6,4.4)]
for x,y in pm:stab((x,y,zd),(x,y,zd+2.5),.03,.03,dunkel)
def kette(a,b,n=12):
    for i in range(1,n):
        t=i/n;p=Vector(a).lerp(Vector(b),t);p.z-=.35*4*t*(1-t);kugel(p,.035,lampe,6)
kette((-4.6,1.2,zd+2.5),(1.8,1.2,zd+2.5),14);kette((-4.6,4.4,zd+2.5),(1.8,4.4,zd+2.5),14);kette((-4.6,1.2,zd+2.5),(-4.6,4.4,zd+2.5),7);kette((1.8,1.2,zd+2.5),(1.8,4.4,zd+2.5),7)
punkt((-1.4,2.7,zd+2.2),60,'#ffc27a',.5)
# Umgebung
boden=mat('boden','#4a4b4e',.22,noise=.25,bump=.12,sc=.8);obj('b',[(-200,-80,-D),(200,-80,-D),(200,200,-D),(-200,200,-D)],[(0,1,2,3)],boden)
rasen=mat('rasen','#4a6339',.95,noise=.4,bump=1,sc=6);box(-90,-14,2,190,-D,-D+.12,rasen,.05);box(14,90,2,190,-D,-D+.12,rasen,.05);box(-14,14,7.4,190,-D,-D+.1,rasen,.05)
def baum(x,y,h,n=11000):
    stab((x,y,-D),(x+.1,y,h*.55),.02*h+.05,.07,stamm);v=[];f=[]
    K=[(Vector((x+R.gauss(0,.15)*h,y+R.gauss(0,.13)*h,h*R.uniform(.42,.9))),h*R.uniform(.1,.19)) for _ in range(13)]
    for c,_ in K:stab((x+.05,y,h*.35),tuple(c),.05,.015,stamm,6)
    for i in range(n):
        c,r=R.choice(K);d=Vector((R.gauss(0,1),R.gauss(0,1),R.gauss(0,1))).normalized();p=c+d*r*R.uniform(.6,1.05);a=Vector((R.gauss(0,1),R.gauss(0,1),R.gauss(0,1))).normalized()*.15;b=a.cross(d).normalized()*.1
        k=len(v);v+=[p-a,p+b,p+a,p-b];f.append((k,k+1,k+2,k+3))
    obj('laub',[tuple(q) for q in v],f,laub)
for x,y,h in((-15.5,5,5.6),(-20,9,7),(-26,6,5.8),(-33,12,7.4),(-41,8,6),(16.5,5,10),(21,10,13),(27,6,10),(34,12,12),(-10,15,17),(3,17,18),(11,15,17)):baum(x,y,h)
for i in range(26):baum(-75+i*6+R.uniform(-2,2),34+R.uniform(-4,6),R.uniform(6.5,10),1600)
for x in(-15,-22,15,22):stab((x,-2.5,-D),(x,-2.5,.5),.05,.05,dunkel);kugel((x,-2.5,.55),.08,lampe,8);punkt((x,-2.5,.75),40,'#ffc27a')
for x in(-16.5,-21,-27):flaeche((x,3,-.1),1.5,1.5,130,'#ffc890',(math.pi,0,0))

# Holzlamellen im Atrium, Pflanzen auf den Galerien
for k in range(4):
    for j in range(46):
        x=-4.85+j*.215;box(x,x+.1,T-.14,T-.02,k*F+.02,k*F+F-D-.02,eiche)
for k,x,g in((1,-4.3,1.3),(1,3.6,1.2),(2,-3.4,1.4),(2,4.2,1.2),(3,-4.2,1.5),(3,2.7,1.3)):pflanze(x,6.3,k*F,g,creme)
MODE=sys.argv[5];BILD=sys.argv[6]
lichter=[o for o in bpy.data.objects if o.type=='LIGHT']
if MODE=='tag':
    himmel([(0,'#dfe8ea'),(.05,'#d3e2ea'),(.25,'#9cc2da'),(1,'#4f8ab5')],1.0)
    for o in lichter:o.data.energy*=.55
    lampe.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=3
    boden.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.34;
    for n in boden.node_tree.nodes:
        if n.type=='VALTORGB':
            for e,c in zip(n.color_ramp.elements,('#8f8878','#aaa18f')):e.color=hx(c)
    st,co,an,ro=4.2,'#fff1d8',.012,(math.radians(48),0,math.radians(-38))
else:
    himmel([(0,'#e9a679'),(.06,'#dd9d84'),(.2,'#8f8ba6'),(.5,'#3d5578'),(1,'#1c2c4a')],.55)
    st,co,an,ro=.5,'#ffb98a',.1,(1.25,0,-.9)
if MODE=='aus':
    for o in lichter:o.data.energy=0
    for m in bpy.data.materials:
        for n in m.node_tree.nodes:
            if n.type=='BSDF_PRINCIPLED':n.inputs['Emission Strength'].default_value=0
            if n.type=='EMISSION':n.inputs[1].default_value=.03
so=bpy.data.lights.new('s','SUN');so.energy=st;so.color=hx(co)[:3];so.angle=an;q=bpy.data.objects.new('s',so);q.rotation_euler=ro;C.objects.link(q)
Z={'werkstatt':(-8.6,0),'musik':(-8.6,1),'buero':(-8.6,2),'besprechung':(-8.6,3),'kaffee':(8.6,0),'foto':(8.6,1),'planung':(8.6,2),'lesen':(8.6,3)}
ex={'an':.35,'aus':.35,'tag':.3}[MODE]
if BILD=='quer':kamera((-7.7,-37,5.2),(-7.7,0,7.2),34)
elif BILD=='hoch':kamera((-3.6,-46,5.2),(-3.6,0,13.0),40)
elif BILD=='dach':kamera((-9.6,-13.5,15.6),(-4.4,3,15.5),32)
elif BILD=='band':kamera((1,-44,5.5),(0,0,8.2),44)
else:
    x,k=Z[BILD];sg=1 if x<0 else -1;kamera((x+sg*1.1,-9.6,k*F+1.75),(x+sg*.15,2,k*F+1.5),31);ex-=.25
if BILD in('quer','hoch'):
    from bpy_extras.object_utils import world_to_camera_view as wc
    import json
    S.render.resolution_x=W;S.render.resolution_y=H;bpy.context.view_layer.update();r={}
    for n,(x,k) in Z.items():
        a,b=XL[0] if x<0 else XL[1];p=wc(S,S.camera,Vector((a,0,k*F+F-D)));q=wc(S,S.camera,Vector((b,0,k*F)));r[n]=[round(v*100,2) for v in(p.x,1-p.y,q.x,1-q.y)]
    p=wc(S,S.camera,Vector((-5,0,4*F-D)));q=wc(S,S.camera,Vector((5,0,0)));r['halle']=[round(v*100,2) for v in(p.x,1-p.y,q.x,1-q.y)]
    p=wc(S,S.camera,Vector((-12.3,0,4*F+2.8)));q=wc(S,S.camera,Vector((12.3,0,4*F)));r['dach']=[round(v*100,2) for v in(p.x,1-p.y,q.x,1-q.y)]
    json.dump(r,open('orte-'+BILD+'.json','w'));print(r)
render(out,W,H,SA,exp=ex)
