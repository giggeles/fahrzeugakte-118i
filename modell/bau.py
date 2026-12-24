"""Baut den BMW 118i (E87) als GLB. Aufruf: python3 bau.py [ausgabe.glb]"""
import sys,json,struct,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import numpy as np, triangle
from scipy.interpolate import RBFInterpolator,CubicSpline,PchipInterpolator
from shapely.geometry import Polygon,LineString,Point,MultiPolygon,box
from shapely.ops import unary_union
from flaeche import *
rng=np.random.default_rng(3)
# ---------- Sammler ----------
class Teile:
    def __init__(s): s.t={}
    def add(s,node,mat,P,N,F,uv=None):
        s.t.setdefault((node,mat),[]).append((np.asarray(P,float),np.asarray(N,float),np.asarray(F,int),uv))
    def spiegel(s,node,mat,P,N,F,uv=None,node2=None):
        s.add(node,mat,P,N,F,uv);k=[1,-1,1];s.add(node2 or node,mat,P*k,N*k,np.asarray(F)[:,::-1],uv)
T=Teile()
nz=lambda v:v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-12)
def glatt(P,F):
    n=np.zeros_like(P);f=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]])
    for k in range(3):np.add.at(n,F[:,k],f)
    return nz(n)
def kurve(p,n=60,zu=False):
    p=np.asarray(p,float)
    if zu:p=np.r_[p,p[:1]]
    t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1)**.5)]
    c=CubicSpline(t,p,bc_type='periodic' if zu else 'natural')(np.linspace(0,t[-1],n+zu));return c[:-1] if zu else c
def rund(poly,r):  # Ecken abrunden
    return poly.buffer(-r,quad_segs=5).buffer(2*r,quad_segs=5).buffer(-r,quad_segs=5)
def dichte(c,h):
    c=np.asarray(c);o=[]
    for a,b in zip(c[:-1],c[1:]):
        n=max(1,int(np.ceil(np.linalg.norm(b-a)/h)));o+=[a+(b-a)*k/n for k in range(n)]
    return np.array(o)
WINKEL=9  # Kanten duerfen lange schmale Dreiecke haben, die Normalen kommen aus der Flaeche
def netz(poly,h,ring=.0035,linien=()):
    """Polygon(e) in der Karte vernetzen. Zweiter Ring knapp innen fuer saubere Kantenrundung."""
    poly=poly.simplify(.00012)
    ps=[g for g in (poly.geoms if hasattr(poly,'geoms') else [poly]) if g.area>1e-6];V=[];E=[];H=[];n=0
    def loop(c):
        nonlocal n
        c=dichte(c,min(h,.018));k=len(c)
        if k<3:return
        V.append(c);E.append(np.c_[np.arange(k),np.r_[np.arange(1,k),0]]+n);n+=k
    for g in ps:
        for r in [g.exterior,*g.interiors]:loop(r.coords)
        for r in g.interiors:H.append(np.array(Polygon(r).representative_point().coords[0]))
        if ring:
            q=g.buffer(-ring,join_style=2).simplify(.0004)
            for gg in (q.geoms if hasattr(q,'geoms') else [q]):
                if gg.is_empty:continue
                for r in [gg.exterior,*gg.interiors]:loop(r.coords)
    for l in linien:
        for g in ps:
            t=l.intersection(g.buffer(-ring*1.6))
            for q in (t.geoms if hasattr(t,'geoms') else [t]):
                if q.is_empty or q.length<.01:continue
                c=dichte(q.coords,.012);c=np.r_[c,[q.coords[-1]]];k=len(c);V.append(c);E.append(np.c_[np.arange(k-1),np.arange(1,k)]+n);n+=k
    d=dict(vertices=np.concatenate(V),segments=np.concatenate(E))
    r=triangle.triangulate(d,f'pq{WINKEL}a{h*h*.55:.7f}');v,f=r['vertices'],r['triangles']
    m=unary_union([g.buffer(1e-6) for g in ps]);import shapely
    f=f[shapely.contains_xy(m,*v[f].mean(1).T)];u,i=np.unique(f,return_inverse=True);return v[u],i.reshape(-1,3)
def rand(F):
    e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]);k=np.sort(e,1);_,i,c=np.unique(k,axis=0,return_index=True,return_counts=True);return e[i[c==1]]
def platte(fl,poly,h=.022,kante=.0016,rundung=.9,tief=.012,ring=.0035,versatz=0,frei=None,linien=()):
    """Flaechenstueck mit gerundeter Kante und Umschlag nach innen. fl(q)->P,N"""
    v,F=netz(poly,h,ring,linien);P,N=fl(v)
    a,b,c=P[F[:,0]],P[F[:,1]],P[F[:,2]]
    if (np.einsum('ij,ij->i',np.cross(b-a,c-a),N[F[:,0]])).sum()<0:F=F[:,::-1]
    P=P+N*versatz;e=rand(F);t=nz(P[e[:,1]]-P[e[:,0]]);o=np.cross(t,N[e[:,0]])
    if frei is not None: # Raender ohne Umschlag (Symmetrieebene)
        k=~(frei(P[e[:,0]])&frei(P[e[:,1]]));e,o=e[k],o[k]
    O=np.zeros_like(P);np.add.at(O,e[:,0],o);np.add.at(O,e[:,1],o);i=np.unique(e);O[i]=nz(O[i])
    Nk=N.copy();Pk=P.copy();Pk[i]-=N[i]*kante;Nk[i]=nz(N[i]+O[i]*rundung)
    if tief and len(i):
        m=-np.ones(len(P),int);m[i]=np.arange(len(i))+len(P);k=len(P)+len(i);m2=m+len(i)
        Pk=np.r_[Pk,Pk[i],Pk[i]-N[i]*tief];Nk=np.r_[Nk,O[i],O[i]]
        A,B=m[e[:,0]],m[e[:,1]];C,D=m2[e[:,0]],m2[e[:,1]];F=np.r_[F,np.c_[A,C,B],np.c_[B,C,D]]
    return Pk,Nk,F
def loft(S,zu=True,deckel=True):
    """Ringe (n,m,3) verbinden."""
    S=np.asarray(S,float);n,m=S.shape[:2];i=np.arange(n*m).reshape(n,m);j=np.roll(i,-1,1)
    if not zu:i,j=i[:,:-1],i[:,1:]
    a,b,c,d=i[:-1],j[:-1],i[1:],j[1:];F=np.r_[np.c_[a.ravel(),b.ravel(),c.ravel()],np.c_[b.ravel(),d.ravel(),c.ravel()]];P=S.reshape(-1,3)
    if deckel and zu:
        for k,s in((0,1),(n-1,0)):
            z=len(P);P=np.r_[P,[S[k].mean(0)]];q=np.arange(k*m,k*m+m);r=np.roll(q,-1);F=np.r_[F,np.c_[np.full(m,z),r,q] if s else np.c_[np.full(m,z),q,r]]
    v=P[F];vol=np.einsum('ij,ij->i',v[:,0],np.cross(v[:,1],v[:,2])).sum()
    if zu and vol<0:F=F[:,::-1]
    return P,glatt(P,F),F
def rohr(p,r,m=10,zu=False,hoch=None):
    p=np.asarray(p,float);t=np.gradient(p,axis=0) if not zu else np.roll(p,-1,0)-np.roll(p,1,0);t=nz(t);h=np.array([0,0,1.]) if hoch is None else np.asarray(hoch,float)
    u=nz(np.cross(t,h)+1e-9);w=np.cross(u,t);r=np.broadcast_to(r,(len(p),)) if np.ndim(r)<2 else r;a=np.linspace(0,2*np.pi,m,endpoint=False)
    R=p[:,None]+(np.cos(a)[None,:,None]*u[:,None]+np.sin(a)[None,:,None]*w[:,None])*np.asarray(r)[:,None,None]
    if zu:R=np.r_[R,R[:1]]
    return loft(R,True,not zu)
def quader(c,g,r=.01,n=4,rot=None):
    """Gerundeter Quader (Superellipsoid-Ecken)."""
    s=[];a=np.linspace(0,np.pi/2,n);g=np.asarray(g,float)/2;r=min(r,*(g*.98))
    P=[];ring=[(sx,sy) for sx,sy in((1,1),(-1,1),(-1,-1),(1,-1))]
    for zz,rr in [(-g[2]+r-r*np.cos(b),r*np.sin(b)) for b in a]+[(g[2]-r+r*np.sin(b),r*np.cos(b)) for b in a]:
        q=[]
        for k,(sx,sy) in enumerate(ring):
            for b in a:
                th=k*np.pi/2+b;q.append([sx*(g[0]-r)+rr*np.cos(th),sy*(g[1]-r)+rr*np.sin(th),zz])
        P.append(q)
    p,N,F=loft(P);R=np.eye(3) if rot is None else rot;return p@R.T+c,N@R.T,F
def drehung(ax,w):
    c,s=np.cos(w),np.sin(w);return np.array({'x':[[1,0,0],[0,c,-s],[0,s,c]],'y':[[c,0,s],[0,1,0],[-s,0,c]],'z':[[c,-s,0],[s,c,0],[0,0,1]]}[ax])
def drehteil(prof,n=48,achse='x',c=(0,0,0),zu=False):
    """Profil (laengs, radius) um Achse drehen."""
    a=np.linspace(0,2*np.pi,n,endpoint=False);p=np.asarray(prof,float);R=np.stack([np.repeat(p[:,:1],n,1),p[:,1:2]*np.cos(a),p[:,1:2]*np.sin(a)],-1)
    P=R.reshape(-1,3);m=len(p);i=np.arange(m*n).reshape(m,n);j=np.roll(i,-1,1);A,B,C,D=i[:-1],j[:-1],i[1:],j[1:];F=np.r_[np.c_[A.ravel(),B.ravel(),C.ravel()],np.c_[B.ravel(),D.ravel(),C.ravel()]]
    t=np.gradient(p,axis=0);nn=np.c_[-t[:,1],t[:,0]];nn=nz(nn);N=np.stack([np.repeat(nn[:,:1],n,1),nn[:,1:2]*np.cos(a),nn[:,1:2]*np.sin(a)],-1).reshape(-1,3)
    f=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]])
    if np.einsum('ij,ij->',f,N[F[:,0]])<0:F=F[:,::-1]
    if achse=='y':M=np.array([[0,1,0],[1,0,0],[0,0,1.]]);P,N,F=P@M.T,N@M.T,F[:,::-1]
    if achse=='z':M=np.array([[0,0,1],[0,1,0],[1,0,0.]]);P,N,F=P@M.T,N@M.T,F[:,::-1]
    return P+np.asarray(c),N,F
# ---------- Seitenflaeche mit Sicke, Schweller und Radlaufkante ----------
RX,RZ,RA=1.33,.317,.362
S0=Netz(NETZ)
def relief(q,P):
    x,z=P[:,0],P[:,2];v=q[:,1]-S0.v[7]
    w=np.clip((x+2.0)/.25,0,1)*np.clip((1.45-x)/.5,0,1)            # Tuergriff-Sicke
    d=.0055*w*np.exp(-np.sqrt(v*v+1.2e-5)/.030)
    for sx in(RX,-RX):                                              # Radlauf leicht ausgestellt
        r=np.hypot(x-sx,z-RZ);side=np.clip((P[:,1]-.72)/.08,0,1);d=d+side*.007*np.exp(-((r-RA)/.028)**2)*np.clip((z-.2)/.1,0,1)
    zl=.335+.085*np.clip((0.9-x)/1.8,0,1)**1.4                      # Linie ueber dem Schweller, steigt nach hinten
    w2=np.clip((.98-np.abs(x))/.12,0,1);u=z-zl;d=d+w2*.006*np.exp(-np.sqrt(u*u+2e-5)/.035)
    return d
S=Netz(NETZ,relief);SF=lambda q:S.pn(q)
ub=lambda x:float(u_bei(S,x));VOLL=ub(-1.0)
side=(ub(1.95),ub(-1.98));front=(0,ub(1.5));heck=(ub(-1.70),S.U)
sinv=lambda p,ur=side:S.inv(p,(0,2),ur)
finv=lambda p:S.inv(p,(1,2),front);hinv=lambda p:S.inv(p,(1,2),heck)
# Obere Grenze: Haubenspalt, A-Saeule, Dachkante
v11,v16=S.v[11],S.v[16]
u_w=ub(.845);PIL=kurve([(.845,1.003),(.70,1.070),(.51,1.165),(.30,1.268),(.17,1.335),(.07,1.375)],40);pil=sinv(PIL)
pil[0,1]=v11;oben=[[0,v11],[u_w,v11]];kante=np.r_[np.c_[np.linspace(0,u_w,160),np.full(160,v11)],pil[1:]]
u_d=pil[-1,0];v_d=S.V-.0005;kante=np.r_[kante,[[u_d-.0+.03,v_d]],np.c_[np.linspace(u_d+.05,S.U,140),np.full(140,v_d)]]
DOM=Polygon(np.r_[kante,[[S.U,0],[0,0]]]).buffer(0)
# Radlaeufe ausschneiden
def kreis(sx,r,n=70,a0=-25,a1=205):
    a=np.radians(np.linspace(a0,a1,n));return np.c_[sx+r*np.cos(a),np.maximum(RZ+r*np.sin(a),.16)]
def bogen(sx,r):
    k=sinv(kreis(sx,r));k=k[np.r_[True,np.linalg.norm(np.diff(k,axis=0),axis=1)>1e-4]];return Polygon(np.r_[k,[[k[-1,0],-.1],[k[0,0],-.1]]]).buffer(0)
AR=[bogen(RX,RA),bogen(-RX,RA)]
PLAIN=DOM.difference(unary_union(AR))
# Fenster
dlo=[(.475,.978),(.40,1.045),(.26,1.128),(.12,1.205),(-.06,1.262),(-.28,1.298),(-.48,1.312),(-.82,1.305),(-1.12,1.275),(-1.30,1.232),(-1.385,1.180),(-1.375,1.130),(-1.325,1.070),(-1.235,1.018)]
unten=[(-1.0,1.008),(-.7,1.004),(-.3,1.000),(0,.995),(.25,.988)]
DLO=np.r_[kurve(dlo,90),kurve([dlo[-1],*unten,dlo[0]],50)[1:-1]];DLOk=rund(Polygon(sinv(DLO)),.010)
saeule=Polygon(sinv(dichte([(-.345,1.33),(-.43,1.33),(-.375,.96),(-.295,.96),(-.345,1.33)],.02)))
FENSTER=DLOk.buffer(-.014);GLAS=FENSTER.difference(saeule);GLAS=unary_union([rund(g,.008) for g in GLAS.geoms])
# Leuchten
lo=[ub(1.93),ub(1.80)];lu=np.linspace(float(finv([(.408,.77)])[0,0]),ub(1.775),22);LAMPO=np.c_[lu,np.full(22,S.v[11]-.0075)]
lampeS=finv(kurve([(.690,.7945),(.745,.782),(.796,.757)],8));lampeU=finv(kurve([(.796,.757),(.735,.704),(.665,.660),(.57,.624),(.46,.610),(.392,.618),(.396,.68),(.408,.765)],50))
LAMPE=rund(Polygon(np.r_[LAMPO,lampeS[1:],lampeU[1:-1]]).buffer(0),.010)
rl_s=sinv([(-1.915,1.012),(-1.80,1.030),(-1.735,.945),(-1.765,.850),(-1.90,.765)],(ub(-1.6),ub(-2.02)));rl_h=hinv([(.600,.748),(.575,.80),(.548,.90),(.535,.985)]);RUECK=rund(Polygon(np.r_[rl_s,rl_h]),.014)
# Nieren und Lufteinlaesse
niere=kurve([(.026,.726),(.046,.763),(.10,.769),(.20,.770),(.285,.765),(.316,.748),(.314,.712),(.288,.668),(.238,.634),(.15,.622),(.055,.621),(.027,.645)],90,True);NIERE=Polygon(finv(niere))
mitte=[(-.05,.528),(.335,.524),(.362,.498),(.425,.425),(.432,.392),(.400,.345),(.25,.312),(-.05,.303)]
u0=lambda p:np.c_[np.where(np.asarray(p)[:,0]<0,0,finv(np.maximum(p,0))[:,0]),finv(np.maximum(p,0))[:,1]]
MITTE=rund(Polygon(u0(dichte(mitte+mitte[:1],.02))).buffer(0),.008).intersection(DOM)
MITTE=unary_union([MITTE,box(0,finv([(0,.303)])[0,1],.05,finv([(0,.528)])[0,1])])
SEITEN=rund(Polygon(finv([(.470,.468),(.600,.480),(.640,.468),(.625,.420),(.555,.380),(.462,.366),(.448,.400)])),.010)
# Kennzeichenmulde hinten
MULDE=rund(Polygon(hinv(dichte([(0,.872),(.285,.872),(.300,.740),(0,.740),(0,.872)],.03))).buffer(0),.01);MULDE=unary_union([MULDE,box(S.U-.05,hinv([(0,.740)])[0,1],S.U,hinv([(0,.872)])[0,1])])
SCHUERZE=rund(Polygon(hinv(dichte([(0,.405),(.40,.405),(.46,.385),(.47,.30),(0,.285),(0,.405)],.03))).buffer(0),.008);SCHUERZE=unary_union([SCHUERZE,box(S.U-.05,hinv([(0,.285)])[0,1],S.U,hinv([(0,.405)])[0,1])])
# Heckscheibe
hs=kurve([(.0,1.045),(.25,1.047),(.45,1.052),(.515,1.075)],20);hs2=kurve([(.515,1.075),(.47,1.150),(.425,1.205),(.395,1.228)],20);hs3=kurve([(.395,1.228),(.25,1.238),(0,1.241)],12)
HS=Polygon(hinv(np.r_[hs,hs2[1:],hs3[1:]])).buffer(0);HS=unary_union([rund(HS,.02),box(S.U-.06,hinv([(0,1.045)])[0,1],S.U,hinv([(0,1.241)])[0,1])]);HSG=unary_union([HS.buffer(-.016),box(S.U-.06,hinv([(0,1.045)])[0,1]+.016,S.U,hinv([(0,1.241)])[0,1]-.016)])
# Fugen
def fuge(p,inv=sinv,w=.0021,n=60,glaetten=True): return LineString(inv(kurve(p,n) if glaetten else dichte(p,.02))).buffer(w,cap_style=1)
tuerV=[(.735,1.02),(.715,.93),(.712,.80),(.708,.60),(.700,.45),(.672,.385)];tuerU=[(.672,.385),(.55,.372),(.2,.372),(-.2,.374),(-.6,.380),(-.80,.392)]
tuerB=[(-.385,1.02),(-.330,.95),(-.300,.86),(-.285,.70),(-.270,.374)];tuerH=[(-1.300,1.035),(-1.245,.955),(-1.165,.845),(-1.055,.68),(-.945,.50),(-.875,.415),(-.80,.392)]
FUGEN=[fuge(tuerV),fuge(tuerU),fuge(tuerB),fuge(tuerH),
 fuge([(1.735,.700),(1.690,.665),(1.640,.600),(1.60,.555)]),                                  # Stossfaenger vorn
 LineString(np.r_[sinv(kurve([(-1.665,.470),(-1.715,.60),(-1.775,.655),(-1.85,.668)],20),(ub(-1.5),ub(-2.0))),hinv(kurve([(.640,.668),(.45,.655),(.2,.650),(.0,.650)],30))]).buffer(.0021),  # Stossfaenger hinten
 fuge([(.602,.745),(.60,.70),(.585,.662)],hinv), fuge([(.532,.99),(.535,1.03),(.53,1.06)],hinv)]
TANK=LineString(sinv(np.c_[-1.545+.088*np.cos(np.linspace(0,2*np.pi,60)),.842+.088*np.sin(np.linspace(0,2*np.pi,60))])).buffer(.0019)
LOCH=unary_union([DLOk,LAMPE,RUECK,NIERE,MITTE,SEITEN,MULDE,SCHUERZE,HS])
sym=lambda P:np.abs(P[:,1])<2e-4
KOERPER=PLAIN.difference(LOCH)
SICKE=[LineString(np.c_[np.linspace(0,S.U,400),np.full(400,S.v[7]+d)]) for d in(-.030,-.016,-.007,-.0025,.0025,.007,.016,.030)]
zl=lambda x:.335+.085*np.clip((0.9-x)/1.8,0,1)**1.4
xs=np.linspace(1.0,-1.0,60)
SICKE+=[LineString(sinv(np.c_[xs,zl(xs)+d])) for d in(-.045,-.022,-.009,-.003,.003,.009,.022,.045)]
SICKE+=[LineString(sinv(kreis(sx,RA+d,60,8,172))) for sx in(RX,-RX) for d in(.012,.026,.042,.062)]
for s,extra in((1,[]),(-1,[TANK])):
    g=KOERPER.difference(unary_union(FUGEN+extra));P,N,F=platte(SF,g,.024,frei=sym,linien=SICKE);k=[1,s,1];T.add('karosserie','lack',P*k,N*k,F if s>0 else F[:,::-1])
    P,N,F=platte(SF,unary_union(FUGEN+extra).buffer(.004).intersection(PLAIN),.03,0,0,0,0,-.010);T.add('karosserie','fuge',P*k,N*k,F if s>0 else F[:,::-1])
def beid(node,mat,poly,h=.02,**k):T.spiegel(node,mat,*platte(SF,poly,h,frei=sym,**k))
beid('karosserie','zierleiste',DLOk.buffer(-.0006).difference(GLAS),.016,versatz=-.0015,kante=.001,rundung=.7,tief=.01)
WINKEL=22
beid('glas','seitenglas',GLAS.buffer(.001),.03,versatz=-.0045,kante=0,rundung=0,tief=0,ring=0)
WINKEL=9
beid('karosserie','zierleiste',HS.buffer(-.0006).difference(HSG),.02,versatz=-.001,tief=.01)
WINKEL=22
beid('glas','heckglas',HSG.buffer(.001),.03,versatz=-.003,kante=0,rundung=0,tief=0,ring=0)
WINKEL=22
beid('glas','scheinwerferglas',LAMPE.buffer(-.0012),.014,kante=.0014,rundung=.6,tief=.006)
WINKEL=9
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'details.py')).read())
