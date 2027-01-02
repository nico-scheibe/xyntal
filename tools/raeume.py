# Die Räume der Startseite unter dem Haus (Leute, App, Fahrrad, Nischen), aus denselben Bausteinen wie haus.py.
# Aufruf: python raeume.py BREITE HÖHE PROBEN AUSGABE.png RAUM   RAUM: leute0 leute1 leute2, app, rad0 (Rahmen) rad2 (ohne Kiste) rad3 (ohne Räder) rad1 (fertig), nische0 bis nische3
# Webseite: leute 1920x1080, app 1920x1640, rad 1920x1080, nische 640x760. Danach haus-packen.py.
import os,sys,re
_q=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'haus.py')).read()
exec(_q[:_q.index('# --- Rohbau')]+_q[_q.index('# --- Menschen'):_q.index('def decke')])
R.seed(4);RAUM=sys.argv[5]
def putz(n,c):return mat(n,c,.9,noise=.07,bump=.1,sc=5)
def raum(c,boden_,y=T,hoch=4.6,b=9):
    box(-b,b,y,y+.2,-.2,hoch+3,putz('w'+c,c));box(-b,b,-8,y,-.2,0,boden_)
    box(-b,b,y-.03,y,0,.11,mat('leiste','#1f1d22',.5))
def bogen(x,y,b,h,m,d=.07,z=0,n=40):
    p=[(-b,0),(b,0)]+[(b*math.cos(math.pi*i/n),h-b+b*math.sin(math.pi*i/n)) for i in range(n+1)];k=len(p)
    v=[(x+a,y+e,z+c) for e in(-d,0) for a,c in p];o=obj('bogen',v,[tuple(range(k))[::-1]]+[(i,(i+1)%k,(i+1)%k+k,i+k) for i in range(k)],m)
    w=o.modifiers.new('b','BEVEL');w.width=.015;w.segments=3;w.limit_method='ANGLE';return o
def strahler(p,z,w,c,grad=40,r=.12,weich=.6):
    l=bpy.data.lights.new('s','SPOT');l.energy=w;l.color=hx(c)[:3];l.spot_size=math.radians(grad);l.spot_blend=weich;l.shadow_soft_size=r
    o=bpy.data.objects.new('s',l);o.location=p;o.rotation_euler=(Vector(z)-Vector(p)).to_track_quat('-Z','Y').to_euler();C.objects.link(o)
def becher(x,y,z,m):stab((x,y,z),(x,y,z+.1),.04,.043,m,24)
def buecher(x,y,z,n):
    for i in range(n):
        b=R.uniform(.28,.34);box(x-b/2,x+b/2,y-.11,y+.11,z,z+.035,R.choice([ton,ocker,petrol,creme,blau]),.005);z+=.036
def rohrform(ringe,m,n=32,zu=True):
    # Ringe: (Mitte x,y,z, Radius x, Radius y); weich verbunden
    v=[];f=[]
    for x,y,z,a,b in ringe:
        for j in range(n):
            w=2*math.pi*j/n;c,t=math.cos(w),math.sin(w);e=.82
            v.append((x+a*math.copysign(abs(c)**e,c),y+b*math.copysign(abs(t)**e,t),z))
    for i in range(len(ringe)-1):
        for j in range(n):f.append((i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j))
    if zu:f+=[tuple(range(n))[::-1],tuple((len(ringe)-1)*n+j for j in range(n))]
    o=obj('form',v,f,m,True);u=o.modifiers.new('u','SUBSURF');u.levels=u.render_levels=2;return o
def schlauch(punkte,m,n=20):
    c=bpy.data.curves.new('k','CURVE');c.dimensions='3D';c.bevel_depth=1;c.bevel_resolution=8;c.use_fill_caps=True;c.resolution_u=16
    q=c.splines.new('BEZIER');q.bezier_points.add(len(punkte)-1)
    for b,(pp,d) in zip(q.bezier_points,punkte):b.co=pp;b.radius=d;b.handle_left_type=b.handle_right_type='AUTO'
    o=bpy.data.objects.new('k',c);C.objects.link(o);c.materials.append(m);return o
def person(x,y,dreh,hautf,ober,hosef,haarf,haar,arme,schuh='#e9e4da'):
    a0=set(C.objects);h=mat('H'+hautf,hautf,.5);st=mat('O'+ober,ober,.9,bump=.15,sc=60);ho=mat('B'+hosef,hosef,.9,bump=.12,sc=80);ha=mat('F'+haarf,haarf,.55,bump=.3,sc=30);sh=mat('S'+schuh,schuh,.5)
    for sg in(-1,1):
        rohrform([(sg*.088,0,.93,.088,.098),(sg*.092,0,.78,.084,.092),(sg*.1,.0,.5,.064,.07),(sg*.108,.005,.28,.058,.064),(sg*.112,0,.085,.056,.066),(sg*.112,0,.075,.05,.06)],ho)
        rohrform([(sg*.118,-.05,.0,.047,.125),(sg*.118,-.05,.022,.05,.128),(sg*.118,-.045,.05,.046,.115),(sg*.116,-.015,.085,.037,.066),(sg*.114,0,.11,.03,.045)],sh)
    rohrform([(0,0,.88,.168,.108),(0,0,.9,.176,.114),(0,0,1.02,.168,.11),(0,0,1.16,.176,.114),(0,0,1.3,.19,.118),(0,0,1.38,.18,.106),(0,0,1.435,.13,.085),(0,0,1.475,.082,.07),(0,0,1.487,.064,.06)],st)
    for sg,ar in zip((-1,1),arme):
        e,g=ar;e=Vector(e);g=Vector(g);d=(g-e).normalized()
        schlauch([((sg*.1,0,1.375),.05),((sg*.178,0,1.345),.062),((Vector((sg*.215,0,1.33))+e)/2,.055),(e,.047),(e.lerp(g,.85),.036)],st)
        schlauch([(e.lerp(g,.8),.027),(g,.03),(g+d*.07,.032),(g+d*.125,.018)],h)
    rohrform([(0,0,1.44,.05,.052),(0,-.004,1.5,.046,.05),(0,-.008,1.58,.046,.055)],h)
    rohrform([(0,-.03,1.535,.03,.035),(0,-.022,1.555,.058,.07),(0,-.012,1.6,.071,.09),(0,-.005,1.66,.077,.099),(0,0,1.72,.077,.1),(0,.004,1.77,.062,.084),(0,.005,1.795,.03,.045)],h)
    rohrform([(0,-.108,1.625,.0135,.014),(0,-.107,1.64,.0125,.015),(0,-.1,1.67,.008,.01),(0,-.095,1.69,.006,.006)],h,16)
    for sg in(-1,1):kugel((sg*.079,.008,1.655),(.011,.02,.03),h,12)
    for sg in(-1,1):kugel((sg*.03,-.094,1.672),(.0075,.006,.0105),mat('auge','#1a1413',.25),10);schlauch([((sg*.018,-.1,1.697),.003),((sg*.032,-.101,1.702),.0036),((sg*.046,-.093,1.697),.0025)],ha)
    schlauch([((-.02,-.094,1.598),.0022),((0,-.101,1.592),.0034),((.02,-.094,1.598),.0022)],mat('mund','#8f4a3a',.5))
    k=[(0,.022,1.655,.08,.085),(0,.02,1.7,.087,.097),(0,.008,1.745,.088,.108),(0,.004,1.79,.073,.094),(0,.006,1.818,.035,.05)]
    if haar=='kurz':rohrform(k,ha)
    if haar=='lang':rohrform([(0,.05,1.47,.085,.05),(0,.048,1.52,.097,.065),(0,.04,1.6,.094,.075)]+k,ha)
    if haar=='dutt':rohrform(k,ha);kugel((0,.07,1.845),(.055,.055,.05),ha,16)
    if haar=='locken':
        for i in range(90):
            w=R.uniform(0,6.28);e=R.uniform(-.1,1.5);kugel((.085*math.cos(w)*math.cos(e),.022+.095*math.sin(w)*math.cos(e),1.735+.085*math.sin(e)),R.uniform(.022,.034),ha,6)
    MM=Matrix.Translation((x,y,0))@Matrix.Rotation(math.radians(dreh),4,'Z');bpy.context.view_layer.update()
    for o in set(C.objects)-a0:o.matrix_world=MM@o.matrix_world
if RAUM.startswith('leute'):
    wer=int(RAUM[5]);raum('#8a3f28',holz)
    for i,(x,c) in enumerate(((.5,'#1d5650'),(1.8,'#c98a34'),(3.1,'#d99a80'))):
        bogen(x,T,.55,2.45,putz('b%d'%i,c),.1)
        an=i==wer
        strahler((x*.9+.05,2.6,4.3),(x*.9+.05,6,1.1),1500 if an else 260,'#ffe9cf',34)
        if an:strahler((x+.1,T-.5,3.9),(x,T,1.6),300,'#ffd6a0',60)
    person(.5,5.9,8,'#e2b594','#e9e1d0','#2c3b52','#5a3520','dutt',[((-.27,-.05,1.12),(-.2,-.2,1.0)),((.29,-.03,1.13),(.26,.02,.9))])
    person(1.667,5.9,-4,'#7a4c32','#2f6f8f','#25282e','#17120f','locken',[((-.27,.0,1.12),(-.13,-.24,1.08)),((.27,.0,1.12),(.13,-.24,1.08))])
    person(2.83,5.9,-10,'#f0c9ab','#9c3f2c','#3b3431','#b9803f','lang',[((-.27,.0,1.12),(-.12,-.22,1.1)),((.28,.0,1.12),(.1,-.22,1.12))])
    # Entwürfe, Laptop, Notizheft
    for j,(dx,z,c) in enumerate(((-.3,1.55,ton),(.02,1.72,creme),(-.28,1.95,ocker))):box(.5+dx-.1,.5+dx+.12,T-.12,T-.105,z,z+.17,c,.004)
    box(1.507,1.827,5.48,5.7,1.1,1.115,mat('alu','#b9bcc0',.3,.9),.005);o=box(1.507,1.827,5.47,5.48,1.11,1.32,mat('alu','#b9bcc0',.3,.9),.004);box(2.73,2.95,5.52,5.68,1.13,1.15,creme,.006)
    flaeche((0,1,5.5),9,4,420,'#ffe6c8');flaeche((-3,-2,3),4,3,130,'#ffe9d6',(1.1,0,-.5))
    kamera((.52,-3.6,1.5),(.52,7,1.38),54);render(out,W,H,SA)
elif RAUM=='app':
    raum('#17403d',eiche);z=.0;tisch(-3.6,3.6,4.6,6.1,0,eiche,.74);z=.74
    b=3.4;h=b*1228/1920;y=5.5;u=z+.2
    box(-b/2-.035,b/2+.035,y,y+.05,u-.035,u+h+.035,mat('rahmen','#17181b',.3,.6),.02)
    obj('glasfl',[(-b/2,y-.002,u),(b/2,y-.002,u),(b/2,y-.002,u+h),(-b/2,y-.002,u+h)],[(0,1,2,3)],mat('schirm0','#0b0c0e',.25,em='#31405c',es=.35))
    stab((0,y+.08,z),(0,y+.08,u+.2),.05,.05,dunkel);box(-.4,.4,y-.1,y+.25,z,z+.02,dunkel,.008)
    box(-.55,.35,4.85,5.1,z,z+.025,creme,.01)
    for i in range(14):
        for j in range(4):box(-.53+i*.062,-.48+i*.062,4.87+j*.056,4.915+j*.056,z+.025,z+.035,weiss,.004)
    box(.5,.62,4.87,5.07,z,z+.03,creme,.014);becher(-1.2,4.9,z,ton);becher(1.3,4.95,z,ocker)
    buecher(1.75,4.95,z,4);buecher(-1.75,4.9,z,3);pflanze(2.15,5.55,z,.72,ton);pflanze(-2.75,6.5,0,2.3,creme)
    # Lampe auf dem Tisch
    stab((-2.15,5.5,z),(-2.15,5.5,z+.02),.13,.13,dunkel,30);stab((-2.15,5.5,z),(-2.42,5.5,z+.5),.012,.012,dunkel);stab((-2.42,5.5,z+.5),(-2.12,5.4,z+.78),.012,.012,dunkel)
    o=stab((-1.98,5.25,z+.66),(-2.1,5.38,z+.8),.12,.05,ocker,30);strahler((-2.02,5.3,z+.72),(-2.05,5.0,z),60,'#ffc27a',110,.05)
    pass
    for x in(-2.35,2.35):haenge(x,5.9,4.9,1.55,.24);punkt((x,5.9,3.1),60,'#ffd6a0',.15)
    for x in(-1.6,1.6):strahler((x*1.3,3.4,6.8),(x*1.1,7,3.0),1500,'#ffe2bd',80)
    flaeche((0,1,5),8,4,420,'#ffeedd')
    kamera((0,.1,1.72),(0,7,1.72),35,sh=(0,.13));render(out,W,H,SA)
    from bpy_extras.object_utils import world_to_camera_view as wv
    bpy.context.view_layer.update();p=[wv(S,S.camera,Vector(q)) for q in((-b/2,y,u+h),(b/2,y,u))];print('SCHIRM left %.3f top %.3f width %.3f height %.3f'%(p[0].x*100,100-p[0].y*100,(p[1].x-p[0].x)*100,(p[0].y-p[1].y)*100))
elif RAUM.startswith('rad'):
    voll=RAUM!='rad0';raum('#c9b79c',mat('estrich','#6d655d',.35,noise=.15,bump=.06,sc=2));y=5.2;X=1.25
    lack=mat('lack','#1f8379',.22,.15);chrom=mat('chrom','#c9cbce',.18,1);gummi=mat('gummi','#1b1b1d',.7);leder=mat('leder','#8a4b26',.5)
    def ring(x,z,r,d,m,t=(math.pi/2,0,0),yy=y):
        bpy.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=d,location=(x,yy,z),rotation=t,major_segments=96,minor_segments=16);o=bpy.context.object;o.data.materials.append(m)
        for p in o.data.polygons:p.use_smooth=True
    r=.46;s=1.28;g=lambda a,b:(X+a*s,y,b*s+.34);VR=(.62,.36);HR=(-.58,.36)
    TL=(-.05,.36);SR=(-.2,.92);LR=(.42,.98);LU=(.455,.84)
    def rohr(a,b,d,m=lack,yy=0,yy2=None):A=Vector(g(*a));B=Vector(g(*b));A.y+=yy;B.y+=yy if yy2 is None else yy2;stab(A,B,d,d,m,20)
    rohr(TL,(-.215,.97),.026);rohr(TL,LU,.032);rohr((-.19,.88),(.425,.95),.026);rohr(LU,LR,.032)
    for q in(-.07,.07):rohr(TL,HR,.014,lack,q*.6,q);rohr((-.19,.86),HR,.013,lack,q*.4,q);rohr(LU,(.5,.68),.02,lack,q,q);rohr((.5,.68),VR,.016,lack,q,q)
    ring(*g(*TL)[::2],.13,.012,chrom);rohr(TL,(-.05,.1),.014,chrom,-.13);box(g(-.05,.1)[0]-.07,g(-.05,.1)[0]+.07,y-.26,y-.13,g(0,.1)[2]-.012,g(0,.1)[2]+.012,gummi,.01);stab((g(*TL)[0],y-.14,g(*TL)[2]),(g(*TL)[0],y+.14,g(*TL)[2]),.03,.03,chrom)
    # Montageständer
    mx,mz=g(-.12,.66)[0],g(0,.6)[2]
    stab((mx,y+.35,0),(mx,y+.35,1.5),.03,.03,dunkel);stab((mx,y+.35,1.42),(mx-.03,y,1.42),.025,.025,dunkel);box(mx-.35,mx+.35,y+.15,y+.6,0,.03,dunkel,.01)
    if voll:
        for q in(() if RAUM=='rad3' else (VR,HR)):
            x,_,zz=g(*q);ring(x,zz,r,.032,gummi);ring(x,zz,r-.045,.013,chrom);stab((x,y-.07,zz),(x,y+.07,zz),.025,.025,chrom)
            for i in range(28):
                w=math.pi*2*i/28;stab((x,y+(-.035 if i%2 else .035),zz),(x+(r-.05)*math.cos(w),y,zz+(r-.05)*math.sin(w)),.0022,.0022,chrom,5)
        rohr(LR,(.4,1.12),.016,chrom);a=g(.4,1.12)
        stab(a,(a[0]+.13,y,a[2]+.03),.015,.015,chrom);a=(a[0]+.13,y,a[2]+.03)
        for q in(-1,1):
            stab(a,(a[0],y+q*.2,a[2]+.03),.014,.014,chrom);stab((a[0],y+q*.2,a[2]+.03),(a[0]-.2,y+q*.3,a[2]+.05),.014,.014,chrom);stab((a[0]-.1,y+q*.25,a[2]+.04),(a[0]-.24,y+q*.32,a[2]+.055),.02,.02,leder)
        kugel((a[0]+.07,y,a[2]-.06),(.05,.045,.045),chrom,14)
        rohr((-.215,.97),(-.245,1.09),.016,chrom);q=g(-.245,1.1);kugel((q[0]-.06,y,q[2]+.01),(.12,.085,.035),leder,20);kugel((q[0]+.1,y,q[2]+.012),(.13,.035,.025),leder,20)
        # Kiste auf dem Gepäckträger
        if RAUM in('rad1','rad3'):
            k=g(-.66,.82);box(k[0]-.27,k[0]+.25,y-.17,y+.17,k[2]-.02,k[2],dunkel,.006)
            for e in(-.13,.13):stab((k[0]+.05,y+e,k[2]),(g(*HR)[0],y+e*.6,g(*HR)[2]),.008,.008,dunkel)
            for j in range(3):
                for e in(-.17,.155):box(k[0]-.27,k[0]+.25,y+e,y+e+.015,k[2]+.01+j*.095,k[2]+.09+j*.095,holz,.004)
                for e in(-.27,.235):box(k[0]+e,k[0]+e+.015,y-.16,y+.16,k[2]+.01+j*.095,k[2]+.09+j*.095,holz,.004)
            for i in range(5):kugel((k[0]-.17+i*.085,y+R.uniform(-.05,.05),k[2]+.27),(.06,.06,.06),[ocker,ton,gruen][i%3],12)
    # Werkstattwand
    R.seed(11)
    lb=mat('loch','#7d4a2c',.7,noise=.1,sc=3);box(-.35,3.3,T-.05,T,2.0,3.3,lb,.01) if False else None
    for zz in(2.55,):
        box(-.6,3.6,T-.34,T-.02,zz,zz+.045,holz,.005);x=-.5
        while x<3.3:
            b=R.uniform(.16,.4);hh=R.uniform(.16,.42);m=R.choice([ton,ocker,petrol,creme,blau,tuerkis])
            (box(x,x+b,T-.3,T-.06,zz+.045,zz+.045+hh,m,.008) if R.random()<.6 else stab((x+b/2,T-.18,zz+.045),(x+b/2,T-.18,zz+.045+hh*.8),b*.36,b*.36,m,24));x+=b+R.uniform(.03,.25)
    for i,x in enumerate((-.35,-.1,.15,2.75,3.0,3.25)):
        l=.34+.1*(i%3);stab((x,T-.04,2.3),(x,T-.04,2.3-l),.014,.014,[holz,ton,chrom][i%3]);box(x-.05,x+.05,T-.07,T-.02,2.3-l-.1,2.3-l,chrom,.008)
    buecher(3.9,5.9,0,3);pflanze(-4.4,6.0,0,1.8,ton);box(3.15,4.0,5.6,6.4,0,.55,holz,.01);box(3.3,3.85,5.7,6.2,.55,.85,ocker,.01)
    haenge(.2,5.0,4.9,1.55,.26);haenge(2.4,5.0,4.9,1.55,.26)
    for x in(.2,2.4):strahler((x,4.9,3.2),(x,5.6,0),520,'#ffe3bf',105,.2)
    flaeche((-2,0,4.8),8,4,620,'#ffeeda');flaeche((5,-1,3),3,3,160,'#ffe0c0',(1.2,0,.7))
    kamera((.45,-3.9,1.4),(.45,7,1.28),54);render(out,W,H,SA)
elif RAUM.startswith('nische'):
    i=int(RAUM[6]);c=['#17403d','#7a3623','#22334f','#a56d24'][i]
    w=putz('n'+c,c);n=40;b=.8;h=1.95;zt=.55;p=[(-b,0)]+[(b,0)]+[(b*math.cos(math.pi*k/n),h-b+b*math.sin(math.pi*k/n)) for k in range(n+1)];k=len(p)
    # Wand mit Öffnung: Ring zwischen Bogen und Rechteck
    aus=[]
    for a,q in p:
        d=Vector((a,q-1.0));m=max(abs(d.x)/4,abs(d.y)/4,1e-6);aus.append((d.x/m,d.y/m+1.0))
    obj('wand',[(a,0,q) for a,q in p]+[(a,0,q) for a,q in aus],[(j,(j+1)%k,(j+1)%k+k,j+k) for j in range(k)],w)
    o=obj('laibung',[(a,e,q) for e in(0,zt) for a,q in p],[(j,(j+1)%k,(j+1)%k+k,j+k) for j in range(k)],w);obj('rueck',[(a,zt,q) for a,q in p],[tuple(range(k))],w)
    box(-.5,.5,.06,zt-.04,0,.12,eiche,.01)
    strahler((0,.12,h-.05),(0,.42,.5),170,'#ffe2bd',120,.05);punkt((0,zt-.12,1.25),26,'#ffe0b8',.2);flaeche((0,-2.5,3.2),3,2,170,'#ffe2c2',(.7,0,0))
    kamera((0,-4.2,1.05),(0,0,1.02),60);render(out,W,H,SA)
