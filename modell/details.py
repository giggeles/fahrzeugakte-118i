# wird von bau.py im selben Namensraum ausgefuehrt
def hoehe(pts,glaett=2e-6,zusatz=None):
    p=np.asarray(pts,float);p=np.r_[p,p[p[:,1]>1e-6]*[1,-1,1]];_,i=np.unique(np.round(p[:,:2],3),axis=0,return_index=True);p=p[i]
    r=RBFInterpolator(p[:,:2],p[:,2],kernel='thin_plate_spline',smoothing=glaett)
    z=(lambda q:r(q)+zusatz(q)) if zusatz else r
    def f(q,h=5e-4):
        q=np.atleast_2d(q);n=np.c_[-(z(q+[h,0])-z(q-[h,0]))/(2*h),-(z(q+[0,h])-z(q-[0,h]))/(2*h),np.ones(len(q))];m=np.abs(q[:,1])<1e-6;n[m,1]=0;return np.c_[q,z(q)],nz(n)
    return f
def auf(poly,f,node,mat,h=.022,**k):
    P,N,F=platte(f,poly,h,frei=sym,**k);T.spiegel(node,mat,P,N,F)
# ---------- Haube ----------
uu=np.linspace(0,u_w,70);rk=S.p(np.c_[uu,np.full(70,v11)]);rk2=S.p(np.c_[uu[uu>ub(1.6)],np.full((uu>ub(1.6)).sum(),S.v[10])])
mitteH=[(2.0,0,.812),(1.95,0,.832),(1.87,0,.860),(1.7,0,.901),(1.5,0,.935),(1.34,0,.957),(1.15,0,.980),(1.0,0,.997),(.90,0,1.006),(.80,0,1.010)]
KN=LineString(kurve([(.93,.545),(1.3,.480),(1.6,.420),(1.93,.345),(2.045,.300)],40))
def kn(q):
    import shapely
    y=np.abs(q[:,1]);p=np.c_[q[:,0],y];d=shapely.distance(shapely.points(p),KN);xs=np.array(KN.coords);yk=np.interp(p[:,0],xs[:,0],xs[:,1]);s=np.sign(y-yk);e=np.clip((q[:,0]-.9)/.25,0,1)*np.clip((2.06-q[:,0])/.12,0,1)
    return e*(.0055*np.exp(-np.sqrt(d*d+1.2e-5)/.045)+.003*(s<0)*(1-np.exp(-d/.03)))
HAUBE=hoehe(np.r_[rk,rk2,mitteH],zusatz=kn)
hk=kurve([(.845,.705),(.880,.60),(.935,.32),(.958,0)],30)
hp=Polygon(np.r_[rk[:,:2]+[0,-1e-4],[[.845,.708]],hk[1:]]).buffer(0);hp=hp.intersection(box(0,0,3,2))
HP=hp.buffer(-.0030).union(hp.buffer(-.0030).buffer(.0031).intersection(box(0,-.1,3,.02)).intersection(hp.buffer(-.0029).union(box(.95,0,2.040,.01))))
auf(HP.intersection(box(0,0,3,2)),HAUBE,'karosserie','lack',.017,kante=.0018,linien=[LineString(np.c_[q[:,0],q[:,1]+e]) for q in [np.array(KN.coords)] for e in(-.06,-.035,-.018,-.007,0,.007,.018,.035,.06)])
# dunkler Grund unter dem Spalt und Wasserkasten
P,N,F=platte(HAUBE,hp.buffer(.004).difference(hp.buffer(-.012)).intersection(box(0,0,3,2)),.03,0,0,0,0,-.012);T.spiegel('karosserie','fuge',P,N,F)
# ---------- Windschutzscheibe ----------
PLq=pil[(PIL[:,0]>=.128)];PL3=S.p(PLq);tL=np.r_[0,np.cumsum(np.linalg.norm(np.diff(PL3,axis=0),axis=1))];tL/=tL[-1];PLf=CubicSpline(tL,PL3)
C0,C1=np.array([.962,0,1.004]),np.array([-.020,0,1.403])
def scheibe(q,h=1e-3):
    def p(q):
        w,t=q[:,0]/.62,q[:,1]/1.0;c=C0+(C1-C0)*t[:,None]+np.c_[.010*np.sin(np.pi*np.clip(t,0,1)),0*t,.022*np.sin(np.pi*np.clip(t,0,1))];e=PLf(t);a=np.abs(w);return c+(e-c)*np.c_[a**2.3,a,a**2.3]*np.c_[np.ones_like(w),np.sign(w)+(w==0),np.ones_like(w)]
    q=np.atleast_2d(q);n=np.cross(p(q+[h,0])-p(q-[h,0]),p(q+[0,h])-p(q-[0,h]));n=nz(n);n*=np.sign(n[:,2:3]);m=q[:,0]<1e-6;n[m,1]=0;return p(q),nz(n)
SCH=box(0,.028,.612,.985);SCHg=rund(box(-.3,.050,.585,.965),.04).intersection(box(0,0,1,1))
def halb(poly,f,node,mat,h=.03,**k):
    P,N,F=platte(f,poly,h,frei=sym,**k);T.spiegel(node,mat,P,N,F)
halb(SCHg,scheibe,'glas','frontglas',.035,kante=0,rundung=0,tief=0,ring=0,versatz=.001)
halb(SCH.difference(SCHg.union(box(-.1,.050,.1,.965)).buffer(-.002)),scheibe,'karosserie','zierleiste',.03,kante=.001,tief=.012)
# Wasserkasten zwischen Haube und Scheibe
wa=np.linspace(0,1,24);A=HAUBE(np.c_[np.interp(wa,np.linspace(0,1,30),hk[::-1,0]),np.interp(wa,np.linspace(0,1,30),hk[::-1,1])])[0]-[0,0,.012];B=scheibe(np.c_[wa*.612,np.full(24,.04)])[0]-[0,0,.004]
P,N,F=loft(np.stack([A+[.02,0,-.01],B-[.02,0,0]]),False);N*=np.sign(N[:,2:3].mean());T.spiegel('karosserie','kunststoff',P,N,F if N[0,2]*np.cross(P[F[0,1]]-P[F[0,0]],P[F[0,2]]-P[F[0,0]])[2]>0 else F[:,::-1])
# ---------- Dach ----------
tb=np.linspace(0,1,30);kd=np.r_[pil[PIL[:,0]<=.128],np.c_[np.linspace(pil[-1,0]+.03,S.U,120),np.full(120,v_d)]];rd=S.p(kd);vk=scheibe(np.c_[tb*.62,np.full(30,1.0)])[0]
mitteD=[(-.05,0,1.4065),(-.2,0,1.4175),(-.45,0,1.4245),(-.8,0,1.4215),(-1.1,0,1.407),(-1.4,0,1.380),(-1.62,0,1.350),(-1.74,0,1.325),(-1.82,0,1.300)]
DACH=hoehe(np.r_[rd,vk,mitteD],3e-6)
dp=Polygon(np.r_[vk[:,:2],rd[1:,:2]]).buffer(0).intersection(box(-3,0,3,2))
ri=lambda p,d:unary_union([p.buffer(-d),p.buffer(-d).buffer(d+.001).intersection(box(-3,-.1,3,.03)).intersection(p)]).buffer(0)
spalt=LineString(np.r_[kurve([(-1.592,0),(-1.592,.3),(-1.600,.42),(-1.625,.52)],20)]).buffer(.002)
SD=rund(box(-.655,-.42,-.175,.42),.05).intersection(box(-3,0,3,2))
DP=ri(dp,.0045)
auf(DP.difference(unary_union([spalt,SD.buffer(.006)])),DACH,'karosserie','lack',.028,kante=.0015)
auf(SD.buffer(.0055).difference(SD),DACH,'karosserie','fuge',.02,versatz=-.004,tief=.01)
auf(SD,DACH,'karosserie','dachglas',.03,kante=.001)
P,N,F=platte(DACH,dp.buffer(.003).difference(dp.buffer(-.014)).intersection(box(-3,0,3,2)).union(spalt.buffer(.006).intersection(dp)),.03,0,0,0,0,-.006);T.spiegel('karosserie','fuge',P,N,F)
# Antennenflosse
fl=[]
for t in np.linspace(0,1,9):
    x=-1.36-.155*t;b=.018*np.sin(np.pi*min(1,t*.8+.12))**.8+.001;hh=.052*np.sin(np.pi*.5*min(1,t/.72))**1.5*(1 if t<.72 else 1-((t-.72)/.28)**2*.55);z0=DACH([[x,0]])[0][0,2]-.003
    a=np.linspace(0,np.pi,9);fl.append(np.c_[np.full(9,x),b*np.cos(a)*(1-.55*np.sin(a)),z0+hh*np.sin(a)])
P,N,F=loft(fl,False);v=np.einsum('ij,ij->i',np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]),P[F[:,0]]-[-1.44,0,1.36]).sum();T.add('karosserie','lack',P,N if v>0 else -N,F if v>0 else F[:,::-1])
# ---------- Hilfen auf der Flaeche ----------
def vz(u,z):
    g=np.linspace(0,S.v[13],160);return np.interp(z,S.p(np.c_[np.full(160,u),g])[:,2],g)
def fp(y,z,d=0):
    P,N=S.pn(finv(np.c_[np.atleast_1d(y),np.atleast_1d(z)]));return P-N*d
def ohne_mitte(P,F):return F[~(np.abs(P[F][:,:,1])<4e-4).all(1)]
def wand(node,mat,poly,t):
    c=np.array(poly.exterior.coords)[:-1];c=dichte(np.r_[c,c[:1]],.012);P,N=S.pn(c);P0,N0,F=loft(np.stack([P-N*.0105,P-N*t]),True,False);F=ohne_mitte(P0,F);T.spiegel(node,mat,P0,-N0,F[:,::-1])
def roundel(node,c,n,r,oben_=(0,0,1),d=.004):
    n=nz(np.asarray(n,float));u=nz(np.cross(oben_,n));w=np.cross(n,u);c=np.asarray(c,float)
    def ring(r0,r1,a0,a1,h0,h1,mat,m=40):
        a=np.linspace(a0,a1,m);R=[c+n*h+(np.cos(a)[:,None]*u+np.sin(a)[:,None]*w)*q for q,h in((r0,h0),(r1,h1))];P=np.r_[R[0],R[1]];i=np.arange(m-1);F=np.r_[np.c_[i,i+m,i+1],np.c_[i+1,i+m,i+m+1]];
        if np.dot(np.cross(P[F[0,1]]-P[F[0,0]],P[F[0,2]]-P[F[0,0]]),n)<0:F=F[:,::-1]
        T.add(node,mat,P,np.tile(n,(len(P),1)),F)
    ring(r*.95,r,0,2*np.pi,d,d*.2,'chrom');ring(r*.62,r*.95,0,2*np.pi,d,d,'schwarz');ring(r*.585,r*.62,0,2*np.pi,d*1.1,d,'chrom')
    for k in range(4):ring(1e-5,r*.585,k*np.pi/2,(k+1)*np.pi/2,d*1.1,d*1.1,'blau' if k%2 else 'weiss',12)
P,N=HAUBE([[1.955,0]]);roundel('karosserie',P[0],N[0],.041,(-1,0,1))
P,N=S.pn(hinv([(0,.938)]));roundel('karosserie',P[0]+[-.001,0,0],N[0],.041)
# ---------- Scheinwerfer ----------
beid('leuchten','gehaeuse',LAMPE,.02,kante=0,rundung=0,tief=0,ring=0,versatz=-.062);wand('leuchten','gehaeuse',LAMPE,.063)
for y,z,r in((.590,.716,.054),(.474,.697,.046)):
    x=fp(y,z)[0,0]-.040;c=(x,y,z)
    for mat,pr in(('chrom',[(-.03,r*.72),(-.006,r*.80),(.004,r*.93),(.006,r*1.02),(-.002,r*1.09),(-.03,r*1.12)]),('angel',[(.004+.0045*np.sin(a),r*.915+.0045*np.cos(a)) for a in np.linspace(0,2*np.pi,9)]),('gehaeuse',[(-.030,.0001),(-.030,r*.74)]),('linse',[(-.028+.030*np.cos(a),max(1e-5,r*.70*np.sin(a))) for a in np.linspace(0,np.pi/2,9)])):
        T.spiegel('leuchten',mat,*drehteil(pr,40,'x',c))
P,N=S.pn(finv([(.702,.735)]));c=P[0]-N[0]*.045;T.spiegel('leuchten','blinker',*drehteil([(.012,1e-5),(.008,.018),(-.010,.024)],20,'x',c));T.spiegel('leuchten','chrom',*drehteil([(-.02,.026),(.004,.032),(-.004,.034)],24,'x',c))
bl=[(.62,.622),(.55,.612),(.46,.602)];p=fp(np.linspace(.43,.66,14),np.interp(np.linspace(.43,.66,14),[.43,.57,.66],[.628,.642,.674]),.02);T.spiegel('leuchten','chrom',*rohr(p,.004,8))
# ---------- Nieren ----------
wand('karosserie','schwarz',NIERE,.05);beid('karosserie','gitter',NIERE,.03,kante=0,rundung=0,tief=0,ring=0,versatz=-.048)
P,N=S.pn(finv(niere));T.spiegel('karosserie','chrom',*rohr(P+N*.0015,.0064,10,True,(1,0,0)))
nk=Polygon(niere)
for y in np.linspace(.048,.296,11):
    l=nk.intersection(LineString([(y,.5),(y,.9)]));z0,z1=l.bounds[1],l.bounds[3];zz=np.linspace(z0,z1,9);p=fp(np.full(9,y),zz,.010);b,t=.0032,.024
    R=[np.array([[q[0],q[1]-b*.4,q[2]],[q[0]+.003,q[1],q[2]],[q[0],q[1]+b*.4,q[2]],[q[0]-t,q[1]+b,q[2]],[q[0]-t,q[1]-b,q[2]]]) for q in p];T.spiegel('karosserie','lamelle',*loft(R))
# ---------- Lufteinlaesse ----------
for g,t in((MITTE,.055),(SEITEN,.035)):
    beid('karosserie','gitter',g,.04,kante=0,rundung=0,tief=0,ring=0,versatz=-t)
wand('karosserie','schwarz',SEITEN,.036)
c=np.array(MITTE.exterior.coords);P,N=S.pn(np.clip(c,0,[S.U,S.V]));P0,N0,F=loft(np.stack([P-N*.0105,P-N*.056]),True,False);F=ohne_mitte(P0,F);T.spiegel('karosserie','schwarz',P0,-N0,F[:,::-1])
mg=Polygon([(-.01,.528),(.335,.524),(.362,.498),(.425,.425),(.432,.392),(.400,.345),(.25,.312),(-.01,.303)])
for z in np.arange(.325,.52,.0165):
    l=mg.intersection(LineString([(0,z),(.6,z)]));yy=np.linspace(0,l.bounds[2],14);T.spiegel('karosserie','lamelle',*rohr(fp(yy,np.full(14,z),.030),.0028,6))
for y in np.arange(.02,.42,.033):
    l=mg.intersection(LineString([(y,.2),(y,.6)]));zz=np.linspace(l.bounds[1],l.bounds[3],8);T.spiegel('karosserie','lamelle',*rohr(fp(np.full(8,y),zz,.033),.0022,6))
yy=np.linspace(0,.424,26);zz=.357+.050*(yy/.424)**2.4;q=fp(yy,zz,.004);R=[]
for a in q:
    R.append(np.array([[a[0]+.009,a[1],a[2]-.004],[a[0]+.007,a[1],a[2]+.008],[a[0]-.006,a[1],a[2]+.011],[a[0]-.012,a[1],a[2]],[a[0]-.004,a[1],a[2]-.010]]))
T.spiegel('karosserie','silber',*loft(R))
for z in(.395,.42,.445):
    l=Polygon([(.470,.468),(.600,.480),(.640,.468),(.625,.420),(.555,.380),(.462,.366),(.448,.400)]).intersection(LineString([(.3,z),(.8,z)]));yy=np.linspace(l.bounds[0],l.bounds[2],8);T.spiegel('karosserie','lamelle',*rohr(fp(yy,np.full(8,z),.018),.003,6))
# ---------- Kennzeichen ----------
def schild(node,c,n,oben_=(0,0,1)):
    n=nz(np.asarray(n,float));u=nz(np.cross(oben_,n));w=np.cross(n,u);c=np.asarray(c)
    def tafel(b,h,d,mat,uv):
        R=[c+n*d+u*sx*b/2+w*sy*h/2 for sx,sy in((-1,-1),(1,-1),(1,1),(-1,1))];T.add(node,mat,np.array(R),np.tile(n,(4,1)),[[0,1,2],[0,2,3]],np.array([[0,1],[1,1],[1,0],[0,0.]]) if uv else None)
        if not uv:
            Q=np.array(R);P,N,F=loft(np.stack([Q-n*.012,Q]),True,True);T.add(node,mat,P,N,F)
    tafel(.532,.122,0,'schwarz',False);tafel(.520,.110,.0015,'kennzeichen',True)
schild('karosserie',[fp(0,.478)[0,0]+.022,0,.478],(1,0,.06))
P,N=S.pn(hinv([(0,.806)]));schild('karosserie',P[0]-N[0]*.012,N[0])
beid('karosserie','lack',MULDE,.02,kante=0,rundung=0,tief=0,ring=0,versatz=-.024);c=np.array(MULDE.exterior.coords);P,N=S.pn(np.clip(c,0,[S.U,S.V]));P0,N0,F=loft(np.stack([P-N*.0105,P-N*.025]),True,False);F=ohne_mitte(P0,F);T.spiegel('karosserie','lack',P0,-N0,F[:,::-1])
beid('karosserie','kunststoff',SCHUERZE,.03,kante=.001,tief=.006,versatz=-.004)
# ---------- Rueckleuchten ----------
ug=np.linspace(ub(-1.70),ub(-1.98)+.45,60);band=Polygon(np.r_[np.c_[ug,[vz(u,.880) for u in ug]],np.c_[ug,[vz(u,.912) for u in ug]][::-1]]).buffer(0)
kl=RUECK.buffer(-.006).intersection(band);beid('glas','rueckglas',RUECK.buffer(-.0012).difference(kl),.016,kante=.0014,rundung=.6,tief=.006);beid('glas','klarglas',kl,.016,kante=.0006,tief=.004)
beid('leuchten','rueckgrund',RUECK,.03,kante=0,rundung=0,tief=0,ring=0,versatz=-.045);wand('leuchten','rueckgrund',RUECK,.046)
for z in(.965,.940,.845,.820):
    p=[]
    for u in np.linspace(ub(-1.72),S.U,200):
        v=vz(u,z)
        if RUECK.buffer(-.012).contains(Point(u,v)):p.append((u,v))
    P,N=S.pn(p);T.spiegel('leuchten','ruecklicht' if z>.9 else 'bremslicht',*rohr((P-N*.014)[::max(1,len(p)//22)],.0052,8))
P=DACH([[-1.80,0]])[0][0];P,N=S.pn(np.c_[S.U-np.linspace(0,.13,10),np.full(10,S.v[15]+.030)]);T.spiegel('leuchten','bremslicht',*rohr(P+N*.001,.004,8))
# ---------- Tuergriffe ----------
for x0,x1,z in((-.135,-.315,.886),(-.955,-1.130,.905)):
    R=[]
    for t in np.linspace(0,1,15):
        P,N=S.pn(sinv([(x0+(x1-x0)*t,z)]));e=np.sin(np.pi*np.clip(t,.0,1))**.35;a=np.linspace(0,2*np.pi,12,endpoint=False);o=np.cross(N[0],[1,0,0]);o=nz(o);R.append(P[0]+N[0]*(.012*e+.002)+(np.cos(a)[:,None]*N[0]*.0075+np.sin(a)[:,None]*o*.0125)*max(e,.15))
    T.spiegel('karosserie','lack',*loft(R))
    P,N=S.pn(sinv([((x0+x1)/2,z-.001)]));
    el=[(x0*.5+x1*.5+.082*np.cos(a),z-.002+.021*np.sin(a)) for a in np.linspace(0,2*np.pi,40,endpoint=False)];beid('karosserie','griffmulde',Polygon(sinv(el)),.012,kante=0,rundung=.4,tief=0,versatz=.0006)
# ---------- Spiegel (M-Kappen mit Spitze) ----------
R=[];a=np.linspace(0,2*np.pi,28,endpoint=False)
for y,xc,zc,hx,hz in((.788,.348,1.098,.030,.030),(.800,.350,1.100,.050,.050),(.825,.352,1.103,.066,.061),(.860,.350,1.106,.074,.064),(.895,.346,1.107,.073,.061),(.922,.341,1.106,.064,.053),(.941,.335,1.104,.046,.038),(.950,.330,1.103,.020,.017)):
    c=np.cos(a);s_=np.sin(a);R.append(np.c_[xc+hx*np.sign(c)*np.abs(c)**.80*(np.where(c<0,.55,1.0)),np.full(28,y),zc+hz*np.sign(s_)*np.abs(s_)**.80])
P,N,F=loft(R);T.spiegel('karosserie','lack',P,N,F)
hr=[]
for t in np.linspace(0,1,8):hr.append(np.array([.322+.0*t,.835-.115*t,1.158+.020*t])+np.c_[(.034*(1-t)**.8+.004)*np.cos(a[::2]),0*a[::2],(.022*(1-t)**.8+.0022)*np.sin(a[::2])])
T.spiegel('karosserie','lack',*loft(hr))
P=[(.306+.0,.868+.070*np.sign(np.cos(b))*np.abs(np.cos(b))**.7,1.105+.050*np.sign(np.sin(b))*np.abs(np.sin(b))**.7) for b in a];P=np.array(P);P=np.r_[P,[P.mean(0)]];F=np.c_[np.arange(28),np.r_[np.arange(1,28),0],np.full(28,28)];T.spiegel('karosserie','spiegelglas',P,np.tile([-1.,0,0],(29,1)),F)
T.spiegel('karosserie','schwarz',*rohr(kurve([(.375,.775,1.012),(.365,.815,1.030),(.352,.850,1.062)],8),np.linspace(.026,.018,8),12))
# ---------- Scheibenwischer, Duesen, Auspuff ----------
for w in([(.02,.075),(.30,.060),(.52,.052)],):pass
def wisch(a,b):
    q=np.array([np.linspace(a[0],b[0],10),np.linspace(a[1],b[1],10)]).T;s=np.sign(q[:,0]);P,N=scheibe(np.c_[np.abs(q[:,0]),q[:,1]]);P=P*np.c_[np.ones(10),np.where(s<0,-1,1),np.ones(10)];T.add('karosserie','schwarz',*rohr(P+[.006,0,.012],.006,8))
wisch((.02,.055),(.53,.075));wisch((-.52,.050),(-.02,.060))
T.add('karosserie','chrom',*drehteil([(-.10,.030),(.012,.031),(.014,.034),(.010,.036),(-.10,.036)],28,'x',(0,0,0)));P,N,F,_=T.t[('karosserie','chrom')].pop();T.add('karosserie','chrom',P*[-1,1,1]+[-2.115,.47,.262],N*[-1,1,1],F[:,::-1]);T.add('karosserie','schwarz',*[q if i!=0 else q+[-2.09,.47,.262] for i,q in enumerate(drehteil([(0,1e-5),(0,.031)],24,'x'))])
# ---------- Radhaeuser, Unterboden ----------
for sx in(RX,-RX):
    a=np.radians(np.linspace(-20,200,40));c=np.c_[sx+(RA+.004)*np.cos(a),RZ+(RA+.004)*np.sin(a)];ya=S.p(sinv(np.c_[c[:,0],np.maximum(c[:,1],.2)]))[:,1]-.010
    R=np.stack([np.c_[c[:,0],ya,c[:,1]],np.c_[c[:,0],np.full(40,.50),c[:,1]]]);P,N,F=loft(R,False);v=(N[:,0]*(sx-P[:,0])+N[:,2]*(RZ-P[:,2])).sum();T.spiegel('unterbau','radhaus',P,N if v>0 else -N,F if v>0 else F[:,::-1])
    P=np.r_[np.c_[c[:,0],np.full(40,.50),c[:,1]],[[sx,.50,RZ]]];F=np.c_[np.arange(39),np.arange(1,40),np.full(39,40)];n=np.cross(P[F[0,1]]-P[F[0,0]],P[F[0,2]]-P[F[0,0]]);F=F if n[1]>0 else F[:,::-1];T.spiegel('unterbau','radhaus',P,np.tile([0,1.,0],(41,1)),F)
T.add('unterbau','radhaus',*quader((0,0,.205),(1.75,1.52,.03),.01));T.add('unterbau','radhaus',*quader((0,0,.22),(3.3,.98,.05),.01));T.add('unterbau','radhaus',*quader((1.66,0,.27),(.26,.90,.03),.01));T.add('unterbau','radhaus',*quader((-1.76,0,.30),(.26,1.00,.03),.01))
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'teile.py')).read())
