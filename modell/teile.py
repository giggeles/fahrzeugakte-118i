# Raeder, Innenraum, Technik und GLB-Ausgabe
W=.106
reifen=[(-W+.004,.222),(-W-.004,.238),(-W-.007,.262),(-W-.004,.286),(-W+.006,.303),(-W+.022,.3135),(-.050,.3165),(-.0452,.3165),(-.0448,.309),(-.0372,.309),(-.0368,.317),(-.004,.317),(-.0036,.309),(.0036,.309),(.004,.317),(.0368,.317),(.0372,.309),(.0448,.309),(.0452,.3165),(.050,.3165),(W-.022,.3135),(W-.006,.303),(W+.004,.286),(W+.007,.262),(W+.004,.238),(W-.004,.222)]
def rad(node):
    dr=lambda mat,pr,n=72:T.add(node,mat,*drehteil(pr,n,'y'))
    dr('reifen',reifen);dr('felge',[(W-.006,.222),(W+.001,.2225),(W+.003,.219),(W+.0005,.2155),(W-.010,.2125),(W-.022,.207),(-W+.02,.196),(-W+.004,.215),(-W+.004,.222)],96)
    a8=np.array([(-1,-1),(-1,.55),(-.62,1),(.62,1),(1,.55),(1,-1)])
    for k in range(10):
        w0=k*np.pi/5+.05;d=np.array([np.cos(w0),0,np.sin(w0)]);q=np.array([-d[2],0,d[0]])
        for s in(-1,1):
            R=[]
            for t in np.linspace(0,1,12):
                r=.048+(.2125-.048)*t;o=s*(.0165-.0022*t+.0*t);b=.0062+.0026*np.sin(np.pi*min(1,t*1.05))-.0022*t**6;f=.070+.022*t**1.6;tf=.030-.010*t
                R.append(d*r+q*o+a8[:,:1]*b*q+np.array([0,1.,0])*(f-tf/2+a8[:,1:]*tf/2))
            P,N,F=loft(R);T.add(node,'felge',P,N,F)
    dr('felge',[(.030,.060),(.066,.064),(.072,.060),(.074,.050),(.0735,.036),(.066,.033)],40)
    dr('schwarz',[(.058,1e-5),(.058,.034)],30);roundel(node,(0,.066,0),(0,1,0),.031)
    for k in range(5):
        w0=k*2*np.pi/5+.05+np.pi/10;c=(.0565*np.cos(w0),0,.0565*np.sin(w0));P,N,F=drehteil([(.0745,.0125),(.0755,.0105),(.066,.0095),(.066,1e-5)],16,'y',c);T.add(node,'schwarz',P,N,F)
        P,N,F=drehteil([(.072,.0068),(.072,1e-5)],6,'y',c);T.add(node,'chrom',P,N,F)
    dr('scheibe',[(-.005,.150),(.016,.150),(.018,.148),(.018,.080),(.030,.075),(.030,1e-5)],64)
rad('rad')
# Bremssattel (dreht nicht mit)
a=np.linspace(-.42,.42,12);R=[np.c_[np.cos(b)*np.array([.108,.108,.158,.158]),[.036,-.02,-.02,.036],np.sin(b)*np.array([.108,.108,.158,.158])] for b in a];T.add('sattel','sattel',*loft(R))
# ---------- Innenraum ----------
def in_(mat,c,g,r=.03,rot=None):T.add('innenraum',mat,*quader(c,g,r,5,rot))
R=[]
for y in np.linspace(-.70,.70,15):
    e=1-.10*(abs(y)/.7)**4;R.append(np.array([(.80,y,.955*e+.02),(.62,y,.975*e+.018),(.47,y,.965*e+.01),(.40,y,.90),(.42,y,.78),(.52,y,.62),(.80,y,.60)]))
P,N,F=loft(R);T.add('innenraum','innen',P,N,F)
P,N,F=loft([np.array([(.402,y,.868),(.396,y,.862),(.398,y,.842),(.410,y,.838)]) for y in np.linspace(-.66,.05,12)]);T.add('innenraum','holz',P,N,F)
in_('innen',(.52,.37,.985),(.20,.30,.05),.02);in_('innen',(.50,0,.985),(.16,.28,.055),.02);in_('bildschirm',(.415,0,.985),(.006,.20,.040),.003)
in_('innen',(.10,0,.52),(1.0,.20,.26),.03);in_('holz',(.20,0,.655),(.42,.13,.010),.004);T.add('innenraum','chrom',*rohr([(.20,0,.65),(.205,0,.70),(.21,0,.74)],[.006,.007,.014],12))
for y in(.37,-.37):
    in_('sitz',(-.10,y,.52),(.52,.50,.16),.06,drehung('y',-.12));in_('sitz',(-.40,y,.83),(.14,.48,.62),.06,drehung('y',-.28));in_('sitz',(-.525,y,1.19),(.09,.25,.17),.04,drehung('y',-.18))
    for s in(-1,1):in_('sitz',(-.34,y+s*.21,.80),(.17,.09,.46),.04,drehung('y',-.28));in_('sitz',(-.08,y+s*.22,.57),(.46,.08,.13),.035,drehung('y',-.12))
in_('sitz',(-.86,0,.56),(.46,1.20,.17),.06,drehung('y',-.12));in_('sitz',(-1.13,0,.86),(.13,1.20,.56),.06,drehung('y',-.36))
for y in(.40,-.40):in_('sitz',(-1.235,y,1.155),(.075,.24,.12),.035,drehung('y',-.25))
in_('innen',(-1.55,0,.99),(.50,1.20,.02),.008);T.spiegel('innenraum','innen',*quader((.10,.775,.70),(1.35,.03,.46),.012));in_('innen',(-.10,0,.36),(2.4,1.40,.03),.01)
in_('schwarz',(.20,0,1.305),(.03,.22,.06),.015)
# Lenkrad: eigener Knoten, dreht um seine Achse (lokal x)
b=np.linspace(0,2*np.pi,40,endpoint=False);T.add('lenkrad','leder',*rohr(np.c_[0*b,.185*np.cos(b),.185*np.sin(b)],.0155,12,True,(1,0,0)))
T.add('lenkrad','leder',*quader((-.012,0,0),(.05,.16,.12),.025,5))
for w0 in(0,np.pi,-np.pi/2-.22,-np.pi/2+.22):T.add('lenkrad','silber' if abs(w0)<4 and w0<0 else 'leder',*rohr([(-.006,.05*np.cos(w0),.05*np.sin(w0)),(-.003,.178*np.cos(w0),.178*np.sin(w0))],.011,8))
roundel('lenkrad',(-.038,0,0),(-1,0,0),.024)
# ---------- Technik fuer die Durchsicht ----------
def te(node,mat,*g):T.add(node,mat,*g)
te('motor','alu',*quader((1.16,0,.50),(.50,.30,.36),.03));te('motor','alu',*quader((1.15,0,.73),(.52,.24,.13),.03));te('motor','deckel',*quader((1.15,0,.815),(.56,.34,.05),.022));te('motor','deckel',*quader((1.15,0,.29),(.46,.26,.10),.03))
for k in range(4):
    x=.97+k*.12;te('motor','deckel',*rohr(kurve([(x,.12,.70),(x,.26,.74),(x,.32,.62),(x,.28,.50)],12),.026,12));te('motor','kupfer',*drehteil([(0,1e-5),(0,.018),(.05,.018),(.05,1e-5)],16,'z',(x,0,.835)))
te('motor','deckel',*rohr([(.92,.29,.50),(1.38,.29,.50)],.055,16));te('motor','stahl',*drehteil([(0,1e-5),(0,.085),(.03,.085),(.03,1e-5)],32,'x',(1.42,0,.42)));te('motor','stahl',*drehteil([(0,1e-5),(0,.045),(.03,.045),(.03,1e-5)],24,'x',(1.42,.12,.60)))
te('getriebe','alu',*loft([np.c_[np.full(20,x),r*np.cos(np.linspace(0,2*np.pi,20,endpoint=False)),.44+r*np.sin(np.linspace(0,2*np.pi,20,endpoint=False))] for x,r in((.90,.17),(.80,.165),(.68,.12),(.40,.095),(.22,.07),(.20,.05))]))
te('getriebe','stahl',*rohr([(.20,0,.44),(-.5,0,.42),(-1.16,0,.36)],.030,16));te('getriebe','alu',*quader((-1.30,0,.34),(.30,.22,.22),.07,6));te('getriebe','stahl',*rohr([(-1.33,-.72,.317),(-1.33,.72,.317)],.018,12))
ab=kurve([(1.05,-.20,.62),(.98,-.26,.45),(.80,-.24,.30),(.45,-.16,.25),(0,-.13,.25),(-.6,-.13,.25),(-1.0,-.18,.27),(-1.45,-.10,.30),(-1.72,.10,.30)],70);te('abgas','stahl',*rohr(ab,.027,14))
for k in range(4):te('abgas','stahl',*rohr(kurve([(.97+k*.12,-.14,.70),(.97+k*.10,-.22,.66),(1.05,-.21,.60)],10),.019,10))
def topf(x0,x1,y,z,r,mat='stahl',node='abgas'):te(node,mat,*drehteil([(x0,.028),(x0+.05,r),(x1-.05,r),(x1,.028)],28,'x',(0,y,z)))
topf(.42,.80,-.20,.275,.062);topf(-.62,-.12,-.13,.25,.075);te('abgas','stahl',*quader((-1.86,.05,.30),(.24,.86,.17),.07,6));te('abgas','stahl',*rohr(kurve([(-1.90,.40,.28),(-2.0,.47,.262),(-2.12,.47,.262)],8),.028,14))
# NOx-Sensor hinter dem NOx-Kat, mit Kabel und Steuergeraet
te('nox','marke',*drehteil([(0,1e-5),(0,.011),(.035,.011),(.036,.019),(.055,.019),(.056,.010),(.10,.009),(.10,1e-5)],18,'z',(-.70,-.132,.262)));te('nox','marke',*rohr(kurve([(-.70,-.132,.36),(-.66,-.22,.40),(-.52,-.34,.36),(-.42,-.40,.33)],16),.0055,8));te('nox','marke',*quader((-.38,-.42,.325),(.10,.075,.032),.008))
# Batterie im Kofferraum, rechts
te('batterie','marke',*quader((-1.72,-.44,.47),(.30,.175,.185),.012));te('batterie','stahl',*drehteil([(0,1e-5),(0,.009),(.018,.009),(.018,1e-5)],14,'z',(-1.62,-.44,.562)));te('batterie','stahl',*drehteil([(0,1e-5),(0,.009),(.018,.009),(.018,1e-5)],14,'z',(-1.82,-.44,.562)))
te('elv','stahl',*rohr([(.30,.37,.905),(.52,.37,.83),(.80,.36,.62)],.020,14));te('elv','marke',*quader((.50,.37,.795),(.14,.075,.085),.012,4,drehung('y',.32)))
te('combox','marke',*quader((.60,0,.735),(.16,.18,.050),.008))
# ---------- Ausgabe ----------
KNOTEN={'rad_vl':(RX,.742,RZ),'rad_vr':(RX,-.742,RZ),'rad_hl':(-RX,.748,RZ),'rad_hr':(-RX,-.748,RZ),'lenkrad':(.335,.37,.905)}
M=np.array([[1,0,0],[0,0,1],[0,-1,0.]])
INNEN=('motor','getriebe','abgas','nox','batterie','elv','combox')
AO={}
def verschattung():
    """Umgebungsverschattung je Eckpunkt und als Bodenkarte, mit Embree vorberechnet."""
    from embreex import rtcore_scene as rs
    from embreex.mesh_construction import TriangleMesh
    from PIL import Image
    def szene(teile):
        D=[]
        for (n,mat),l in T.t.items():
            if n in INNEN or 'glas' in mat or not teile(n):continue
            for P,N,F,_ in l:
                if n in('rad','sattel'):
                    for k in('rad_vl','rad_vr','rad_hl','rad_hr'):
                        q=P*([1,1,1] if k.endswith('l') else [-1,-1,1])+KNOTEN[k];D.append(q[F])
                elif n=='lenkrad':D.append((P@drehung('y',.32).T+KNOTEN['lenkrad'])[F])
                else:D.append(P[F])
        s=rs.EmbreeScene();TriangleMesh(s,np.concatenate(D).astype(np.float32));return s
    g=np.random.default_rng(1)
    def ao(s,P,N,k,weit):
        u=nz(np.cross(N,np.where(np.abs(N[:,:1])<.8,[[1.,0,0]],[[0,1.,0]])));w=np.cross(N,u);z=np.zeros(len(P));phase=g.random(len(P))
        for i in range(k):
            r=np.sqrt((i+.5)/k);a=2*np.pi*(i*.618034+phase);d=u*(r*np.cos(a))[:,None]+w*(r*np.sin(a))[:,None]+N*np.sqrt(1-r*r)
            t=s.run((P+N*.004+d*.002).astype(np.float32),d.astype(np.float32),query='DISTANCE');z+=np.clip(t/weit,0,1)**.5
        return z/k
    ganz=szene(lambda n:True);rad_=szene(lambda n:n=='rad')
    for (n,mat),l in T.t.items():
        for j,(P,N,F,_) in enumerate(l):
            if n in INNEN:AO[(n,mat,j)]=np.ones(len(P));continue
            if n=='rad':AO[(n,mat,j)]=ao(rad_,P+KNOTEN['rad_vl'],nz(N),40,.35);continue
            Q=P+KNOTEN['rad_vl'] if n=='sattel' else P@drehung('y',.32).T+KNOTEN['lenkrad'] if n=='lenkrad' else P
            AO[(n,mat,j)]=ao(ganz,Q,nz(N),48,.8 if n!='innenraum' else 1.2)
    w,h=384,224;x,y=np.meshgrid(np.linspace(3.2,-3.2,w),np.linspace(-1.9,1.9,h));P=np.c_[x.ravel(),y.ravel(),np.zeros(w*h)];a=ao(ganz,P,np.tile([0,0,1.],(w*h,1)),160,2.2).reshape(h,w)
    from scipy.ndimage import gaussian_filter
    a=gaussian_filter(a,1.1);e=np.clip(np.minimum(np.minimum(np.arange(w),w-1-np.arange(w))[None]/40,np.minimum(np.arange(h),h-1-np.arange(h))[:,None]/40),0,1);a=1-(1-a)*e*e*(3-2*e)
    return Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8))
def schreibe(pfad,quant=True):
    js=dict(asset=dict(version='2.0',generator='fahrzeugakte/modell'),scene=0,scenes=[dict(nodes=[])],nodes=[],meshes=[],materials=[],accessors=[],bufferViews=[],buffers=[]);buf=bytearray();mats={};tri=0;vz_=0
    if quant:js['extensionsUsed']=js['extensionsRequired']=['KHR_mesh_quantization']
    def view(a,t):
        while len(buf)%4:buf.append(0)
        js['bufferViews'].append(dict(buffer=0,byteOffset=len(buf),byteLength=a.nbytes,target=t,**({'byteStride':a.strides[0]} if t==34962 else {})));buf.extend(a.tobytes());return len(js['bufferViews'])-1
    def acc(**k):js['accessors'].append(k);return len(js['accessors'])-1
    meshes={}
    names=sorted({n for n,_ in T.t})
    Q=1/8000 # 0,125 mm
    for n in names:
        prim=[]
        for (nn,mat),l in T.t.items():
            if nn!=n:continue
            if mat not in mats:mats[mat]=len(mats);js['materials'].append(dict(name=mat,pbrMetallicRoughness=dict(baseColorFactor=FARBE.get(mat,[.5,.5,.5,1]),metallicFactor=0,roughnessFactor=.5)))
            o=0;P=[];N=[];F=[];U=[];A=np.concatenate([AO.get((nn,mat,j),np.ones(len(q[0]))) for j,q in enumerate(l)])
            for p,nr,f,uv in l:P.append(p);N.append(nr);F.append(f+o);o+=len(p);U.append(uv if uv is not None else np.zeros((len(p),2)))
            P=np.concatenate(P)@M.T;N=nz(np.concatenate(N))@M.T;F=np.concatenate(F).astype(np.uint32);U=np.concatenate(U).astype(np.float32)
            k=np.c_[np.round(P/Q),np.round(N*2000),np.round(U*999)];_,i,inv=np.unique(k,axis=0,return_index=True,return_inverse=True);P,N,U,A=P[i],N[i],U[i],A[i];F=inv.reshape(-1)[F];F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])];tri+=len(F);vz_+=len(P)
            at={}
            if quant:
                q=np.zeros((len(P),4),np.int16);q[:,:3]=np.round(P/Q);at['POSITION']=acc(bufferView=view(q,34962),componentType=5122,count=len(P),type='VEC3',min=q[:,:3].min(0).tolist(),max=q[:,:3].max(0).tolist())
                q=np.zeros((len(P),4),np.int16);q[:,:3]=np.round(N*32767);at['NORMAL']=acc(bufferView=view(q,34962),componentType=5122,normalized=True,count=len(P),type='VEC3')
            else:
                q=P.astype(np.float32);at['POSITION']=acc(bufferView=view(q,34962),componentType=5126,count=len(P),type='VEC3',min=q.min(0).tolist(),max=q.max(0).tolist());at['NORMAL']=acc(bufferView=view(N.astype(np.float32),34962),componentType=5126,count=len(P),type='VEC3')
            if n not in INNEN:
                q=np.zeros((len(P),4),np.uint8);q[:,0]=np.round(np.clip(A,0,1)*255);at['_AO']=acc(bufferView=view(q,34962),componentType=5121,normalized=True,count=len(P),type='VEC4')
            if mat=='kennzeichen':at['TEXCOORD_0']=acc(bufferView=view(U,34962),componentType=5126,count=len(P),type='VEC2')
            ix=F.astype(np.uint16 if len(P)<65535 else np.uint32).ravel();prim.append(dict(attributes=at,indices=acc(bufferView=view(ix,34963),componentType=5123 if ix.dtype==np.uint16 else 5125,count=len(ix),type='SCALAR'),material=mats[mat]))
        js['meshes'].append(dict(name=n,primitives=prim));meshes[n]=len(js['meshes'])-1
    def knoten_(name,mesh,pos=(0,0,0),rot=None):
        d=dict(name=name,mesh=mesh,translation=list(map(float,M@np.array(pos))))
        if quant:d['scale']=[Q]*3
        if rot:d['rotation']=rot
        js['nodes'].append(d);js['scenes'][0]['nodes'].append(len(js['nodes'])-1)
    for n in names:
        if n not in('rad','sattel','lenkrad'):knoten_(n,meshes[n])
    for k in('rad_vl','rad_vr','rad_hl','rad_hr'):
        r=None if k.endswith('l') else [0,1,0,0];knoten_(k,meshes['rad'],KNOTEN[k],r);knoten_('sattel'+k[3:],meshes['sattel'],KNOTEN[k],r)
    knoten_('lenkrad',meshes['lenkrad'],KNOTEN['lenkrad'],[0,0,float(np.sin(-.32/2)),float(np.cos(.32/2))])
    while len(buf)%4:buf.append(0)
    js['buffers']=[dict(byteLength=len(buf))];j=json.dumps(js,separators=(',',':')).encode();j+=b' '*(-len(j)%4)
    open(pfad,'wb').write(struct.pack('<III',0x46546C67,2,28+len(j)+len(buf))+struct.pack('<II',len(j),0x4E4F534A)+j+struct.pack('<II',len(buf),0x004E4942)+buf);print(pfad,round(os.path.getsize(pfad)/1e6,2),'MB',tri,'Dreiecke',vz_,'Punkte')
FARBE=dict(lack=[.012,.013,.017,1],reifen=[.03,.03,.03,1],felge=[.62,.64,.67,1],chrom=[.85,.86,.88,1],silber=[.7,.71,.73,1],rueckglas=[.55,.01,.02,.8],klarglas=[.9,.9,.9,.5],seitenglas=[.02,.03,.03,.6],heckglas=[.02,.03,.03,.7],frontglas=[.3,.35,.35,.3],scheinwerferglas=[.9,.93,.95,.2],angel=[1,.85,.6,1],kennzeichen=[1,1,1,1],holz=[.25,.12,.05,1],weiss=[1,1,1,1],blau=[.05,.35,.75,1],marke=[.9,.13,.17,1],bremslicht=[.6,.02,.02,1],ruecklicht=[.6,.02,.02,1],fuge=[0,0,0,1],schwarz=[.01,.01,.01,1],gitter=[.005,.005,.005,1],zierleiste=[.01,.01,.01,1],kunststoff=[.02,.02,.02,1],radhaus=[.01,.01,.01,1],innen=[.03,.03,.033,1],sitz=[.04,.04,.045,1])
if '-v' in sys.argv:
    for k,l in sorted(T.t.items(),key=lambda a:-sum(len(q[2]) for q in a[1]))[:16]:print(k,sum(len(q[2]) for q in l))
ziel=sys.argv[1] if len(sys.argv)>1 and sys.argv[1]!='-v' else '118i.glb'
verschattung().save(os.path.join(os.path.dirname(ziel) or '.','boden.png'))
schreibe(ziel)
