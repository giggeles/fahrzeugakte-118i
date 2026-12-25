"""Macht aus „BMW Serie 1 2010“ (Max, sketchfab.com/Max-5532, CC BY 4.0) den schwarzen Fünftürer 118i.
Aufruf: python3 umbau.py quelle.glb [ausgabe.glb]
Achsen beim Bauen: x nach vorn, y nach links, z nach oben, Meter, Radstand 2,66 m, Boden bei z = 0."""
import io,sys
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
import hilfen as H
from hilfen import *
Image.MAX_IMAGE_PIXELS=None
QUELLE=sys.argv[1];ZIEL=sys.argv[2] if len(sys.argv)>2 else '118i.glb'

# ---------- Quelle lesen ----------
roh=open(QUELLE,'rb').read();jl=struct.unpack('<I',roh[12:16])[0];G=json.loads(roh[20:20+jl]);puffer=memoryview(roh)[28+jl:]
TYP={5121:'u1',5123:'<u2',5125:'<u4',5126:'<f4'};BREITE={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
def lies(i):
    a=G['accessors'][i];v=G['bufferViews'][a['bufferView']];t=np.dtype(TYP[a['componentType']]);k=BREITE[a['type']];o=v.get('byteOffset',0)+a.get('byteOffset',0);s=v.get('byteStride',t.itemsize*k)
    return np.lib.stride_tricks.as_strided(np.frombuffer(puffer,'u1',s*(a['count']-1)+t.itemsize*k,o),(a['count'],t.itemsize*k),(s,1)).copy().view(t)
def bild(i,g=None):
    v=G['bufferViews'][G['images'][G['textures'][i]['source']]['bufferView']];b=Image.open(io.BytesIO(puffer[v['byteOffset']:v['byteOffset']+v['byteLength']])).convert('RGB');return b.resize((g,g),Image.LANCZOS) if g else b
def matrix(k):
    if 'matrix' in k:return np.array(k['matrix'],float).reshape(4,4).T
    x,y,z,w=k.get('rotation',[0,0,0,1]);E=np.eye(4)
    E[:3,:3]=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])*np.array(k.get('scale',[1,1,1]));E[:3,3]=k.get('translation',[0,0,0]);return E
class Teil:
    """Dreiecksnetz mit Normalen und Texturkoordinaten."""
    def __init__(s,P,N,U,F,name='',stoff=''):s.P,s.N,s.U,s.F,s.name,s.stoff=P,N,U,F,name,stoff
    def nur(s,m):f=s.F[m];i,k=np.unique(f,return_inverse=True);return Teil(s.P[i],s.N[i],s.U[i],k.reshape(-1,3),s.name,s.stoff)
    def mitte(s):return s.P[s.F].mean(1)
    def spiegeln(s):k=np.array([1,-1,1]);return Teil(s.P*k,s.N*k,s.U,s.F[:,::-1],s.name,s.stoff)
def zusammen(*l):
    o=np.cumsum([0]+[len(t.P) for t in l]);return Teil(np.vstack([t.P for t in l]),np.vstack([t.N for t in l]),np.vstack([t.U for t in l]),np.vstack([t.F+k for t,k in zip(l,o)]))
L=[]
def sammle(i,E):
    k=G['nodes'][i];E=E@matrix(k)
    if 'mesh' in k:
        for p in G['meshes'][k['mesh']]['primitives']:
            a=p['attributes'];P=lies(a['POSITION'])@E[:3,:3].T+E[:3,3];N=nz(lies(a['NORMAL'])@np.linalg.inv(E[:3,:3]))
            t=Teil(P[:,[2,0,1]],N[:,[2,0,1]],lies(a['TEXCOORD_0']).astype(float),lies(p['indices']).reshape(-1,3).astype(int),k['name'].encode('ascii','ignore').decode().split('_essuis')[0],G['materials'][p['material']]['name']);L.append(t)
    for c in k.get('children',[]):sammle(c,E)
for w in G['scenes'][0]['nodes']:sammle(w,np.eye(4))
reifen_=[t.P for t in L if t.stoff=='Pneu'];xh,xv=sorted((q[:,0].min()+q[:,0].max())/2 for q in reifen_);MASS=2.66/(xv-xh);unten=min(q[:,2].min() for q in reifen_)
for t in L:t.P=(t.P-[(xv+xh)/2,0,unten])*MASS
RX,RZ=1.33,(max(q[:,2].max() for q in reifen_)-unten)*MASS/2

# ---------- Farbe je Dreieck, daraus das Material ----------
puff={}
def farben(t):
    p=next(m for m in G['materials'] if m['name']==t.stoff)['pbrMetallicRoughness'];r=[]
    for k in('baseColorTexture','metallicRoughnessTexture'):
        i=p[k]['index'];puff.setdefault(i,np.asarray(bild(i)));a=puff[i];h,w=a.shape[:2];c=[]
        for b in((1/3,1/3,1/3),(.7,.15,.15),(.15,.7,.15),(.15,.15,.7)):
            u=np.mod((t.U[t.F]*np.array(b)[None,:,None]).sum(1),1);c.append(a[np.minimum((u[:,1]*h).astype(int),h-1),np.minimum((u[:,0]*w).astype(int),w-1)])
        r.append(np.median(c,0))
    return r[0],r[1][:,1],r[1][:,2]
def inseln(t):
    g=np.unique(np.round(t.P/2e-4).astype(int),axis=0,return_inverse=True)[1].ravel()[t.F];n=g.max()+1
    k=connected_components(coo_matrix((np.ones(2*len(g)),(np.r_[g[:,0],g[:,1]],np.r_[g[:,1],g[:,2]])),(n,n)),False)[1][g[:,0]];return k

# ---------- Verfeinern: runde Kanten und saubere Normalen statt sichtbarer Dreiecke ----------
def verfeinern(t,laenge=.03,knick=5.,kurz=.006,runden=6,glatt=1.):
    P,N,U,F,kz=t.P,t.N,t.U,t.F,np.arange(len(t.F))
    for _ in range(runden):
        g=np.unique(np.round(P/2e-5).astype(np.int64),axis=0,return_inverse=True)[1].ravel();e=np.stack([F,np.roll(F,-1,1)],-1).reshape(-1,2);ge=g[e];tausch=ge[:,0]>ge[:,1];e[tausch]=e[tausch][:,::-1];ge=np.sort(ge,1)
        d=P[e[:,1]]-P[e[:,0]];l=np.linalg.norm(d,axis=1)+1e-12;n0,n1=N[e[:,0]],N[e[:,1]];w=np.degrees(np.arccos(np.clip((n0*n1).sum(1),-1,1)))
        uk,inv=np.unique(ge,axis=0,return_inverse=True);inv=inv.ravel();m=len(uk);teilen=np.zeros(m,bool);np.logical_or.at(teilen,inv,(l>laenge)|((w>knick)&(l>kurz)))
        if not teilen.any():break
        v=-((d*n0).sum(1)[:,None]*n0-(d*n1).sum(1)[:,None]*n1)/8*glatt;v*=np.minimum(1,.12*l/(np.linalg.norm(v,axis=1)+1e-12))[:,None]
        z=np.bincount(inv,minlength=m);V=np.stack([np.bincount(inv,v[:,k],m)/z for k in range(3)],1)
        ek,ei,einv=np.unique(e,axis=0,return_index=True,return_inverse=True);einv=einv.ravel();a,b=ek[:,0],ek[:,1];pm=(P[a]+P[b])/2+V[inv[ei]]
        h=N[a]+N[b];dd=P[b]-P[a];nm=nz(h-2*(dd*h).sum(1)[:,None]/((dd*dd).sum(1)[:,None]+1e-12)*dd*.5*glatt);schlecht=(nm*nz(h)).sum(1)<.8;nm[schlecht]=nz(h[schlecht])
        q=len(P)+einv.reshape(-1,3);s=teilen[inv].reshape(-1,3);P=np.vstack([P,pm]);N=np.vstack([N,nm]);U=np.vstack([U,(U[a]+U[b])/2]);neu=[];nk=[];z=s.sum(1)
        def dazu(f,k):neu.append(f);nk.append(k)
        i=z==0;dazu(F[i],kz[i]);i=z==3;f,x=F[i],q[i]
        for w3 in([f[:,0],x[:,0],x[:,2]],[x[:,0],f[:,1],x[:,1]],[x[:,2],x[:,1],f[:,2]],[x[:,0],x[:,1],x[:,2]]):dazu(np.stack(w3,1),kz[i])
        for r in range(3):
            f=np.roll(F,-r,1);x=np.roll(q,-r,1);y=np.roll(s,-r,1)
            i=(z==1)&y[:,0];dazu(np.stack([f[i,0],x[i,0],f[i,2]],1),kz[i]);dazu(np.stack([x[i,0],f[i,1],f[i,2]],1),kz[i])
            i=(z==2)&~y[:,2];A,B,C,m1,m2=f[i,0],f[i,1],f[i,2],x[i,0],x[i,1];dazu(np.stack([m1,B,m2],1),kz[i]);k1=np.linalg.norm(P[A]-P[m2],axis=1)<np.linalg.norm(P[m1]-P[C],axis=1)
            dazu(np.where(k1[:,None],np.stack([A,m1,m2],1),np.stack([A,m1,C],1)),kz[i]);dazu(np.where(k1[:,None],np.stack([A,m2,C],1),np.stack([m1,m2,C],1)),kz[i])
        F=np.vstack(neu);kz=np.concatenate(nk)
    r=Teil(P,N,U,F,t.name,t.stoff);r.her=kz;return r

# ---------- Straffen: die groben Flächen der Vorlage so glätten, dass sich Lack darin sauber spiegelt ----------
def schweissen(P,g=2e-5):return np.unique(np.round(P/g).astype(np.int64),axis=0,return_index=True,return_inverse=True)
def felder(t,grad=8):
    """Zusammenhängende glatte Flächen: Nachbarn nur dort, wo auf beiden Seiten der Kante dieselbe Normale gilt."""
    g=schweissen(t.P)[2].ravel();F=t.F;e=np.stack([F,np.roll(F,-1,1)],-1).reshape(-1,2);ge=g[e];um=ge[:,0]>ge[:,1];e=np.where(um[:,None],e[:,::-1],e);ge=np.sort(ge,1);f=np.repeat(np.arange(len(F)),3)
    o=np.lexsort((ge[:,1],ge[:,0]));ge,e,f=ge[o],e[o],f[o];i=np.where((ge[1:]==ge[:-1]).all(1))[0];c=np.cos(np.radians(grad))
    i=i[((t.N[e[i,0]]*t.N[e[i+1,0]]).sum(1)>c)&((t.N[e[i,1]]*t.N[e[i+1,1]]).sum(1)>c)];return connected_components(coo_matrix((np.ones(len(i)),(f[i],f[i+1])),(len(F),len(F))),False)[1]
def flaeche(t):return np.linalg.norm(np.cross(t.P[t.F[:,1]]-t.P[t.F[:,0]],t.P[t.F[:,2]]-t.P[t.F[:,0]]),axis=1)/2
def winkelnormalen(P,F):
    n=np.zeros_like(P)
    for k in range(3):
        a=nz(P[F[:,(k+1)%3]]-P[F[:,k]]);b=nz(P[F[:,(k+2)%3]]-P[F[:,k]]);c=np.cross(a,b);s=np.linalg.norm(c,axis=1);w=np.arctan2(s,(a*b).sum(1));np.add.at(n,F[:,k],c/(s[:,None]+1e-12)*w[:,None])
    return nz(n)
def straffen(P,F,fest,laenge):
    """Dünne Platte über der Vorlage: glättet Wellen, die kürzer als etwa das Sechsfache von laenge (je Eckpunkt) sind. Der Rand bleibt fest."""
    import igl
    from scipy.sparse import csr_matrix,diags
    from scipy.sparse.linalg import splu
    r=igl.intrinsic_delaunay_triangulation(igl.edge_lengths(P,F),F);C=csr_matrix(igl.cotmatrix_intrinsic(r[0],r[1]));A=np.maximum(igl.massmatrix_intrinsic(r[0],r[1]).diagonal(),1e-9)
    innen=~fest;Li=C[innen];w=A/laenge**4;K=(Li.T@diags(1/A[innen])@Li+diags(w)).tocsr();f=np.where(fest)[0];i=np.where(innen)[0]
    X=P.copy();X[i]=splu(K[i][:,i].tocsc()).solve((w[:,None]*P)[i]-K[i][:,f]@P[f]);return X
def drehen(P,F,grad=9,runden=40):
    """Kanten umlegen, bis die Dreiecke nicht mehr unnötig spitz sind (Delaunay). Knicke und Ränder bleiben."""
    F=F.copy();c=np.cos(np.radians(grad))
    for _ in range(runden):
        n=nz(np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]));e=np.stack([F,np.roll(F,-1,1)],-1).reshape(-1,2);geg=np.roll(F,-2,1).ravel();f=np.repeat(np.arange(len(F)),3);s=np.sort(e,1);o=np.lexsort((s[:,1],s[:,0]));s,e,geg,f=s[o],e[o],geg[o],f[o]
        i=np.where((s[1:]==s[:-1]).all(1))[0];a,b=e[i].T;x,y=geg[i],geg[i+1];f1,f2=f[i],f[i+1]
        w=lambda p,q,r:np.arccos(np.clip((nz(P[q]-P[p])*nz(P[r]-P[p])).sum(1),-1,1));su=w(x,a,b)+w(y,a,b)
        n1=np.cross(P[y]-P[x],P[b]-P[x]);n2=np.cross(P[a]-P[x],P[y]-P[x]);m=n[f1]+n[f2]
        gut=(su>np.pi+.02)&((n[f1]*n[f2]).sum(1)>c)&((n1*m).sum(1)>1e-12)&((n2*m).sum(1)>1e-12)
        vorhanden=set(map(tuple,s[i].tolist()));k=np.where(gut)[0];k=k[np.argsort(-su[k])];belegt=np.zeros(len(F),bool);z=0
        for j in k:
            if belegt[f1[j]] or belegt[f2[j]] or (min(x[j],y[j]),max(x[j],y[j])) in vorhanden:continue
            belegt[f1[j]]=belegt[f2[j]]=True;F[f1[j]]=[x[j],a[j],y[j]];F[f2[j]]=[y[j],b[j],x[j]];z+=1
        if z<3:break
    return F
def rand(F):
    e=np.sort(np.stack([F,np.roll(F,-1,1)],-1).reshape(-1,2),1);u,c=np.unique(e,axis=0,return_counts=True);return np.unique(u[c==1])
def hoehe(t):a=np.linalg.norm(t.P[t.F]-t.P[np.roll(t.F,-1,1)],axis=2).max(1);return 2*flaeche(t)/(a+1e-9)
def glaetten(t,mal=.7,grenzen=(.004,.10),weg=(),**fein):
    """Teil verfeinern und jede größere glatte Fläche einzeln straffen."""
    k=felder(t);a=flaeche(t);h=hoehe(t);r=verfeinern(t,**fein);kf=k[r.her];aus=[]
    for j in np.unique(k):
        if j in weg:continue
        if a[k==j].sum()<.02:aus.append(r.nur(kf==j));continue
        i,F=np.unique(r.F[kf==j],return_inverse=True);u,ei,w=schweissen(r.P[i]);w=w.ravel();F=w[F.reshape(-1,3)];ok=(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2]);F=F[ok];P=r.P[i][ei];hf=h[r.her[kf==j]][ok]
        aus.append(straff_teil(P,F,hf,mal,grenzen,j))
    return aus
def ruhig(P,F,N,l,grad=9,runden=8):
    """Normalen über die Fläche beruhigen: glättet Spiegelungen, ohne Kanten zu verwischen."""
    from scipy.sparse import coo_matrix
    e=np.unique(np.sort(np.stack([F,np.roll(F,-1,1)],-1).reshape(-1,2),1),axis=0);a,b=np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]];d=np.linalg.norm(P[a]-P[b],axis=1);c=np.cos(np.radians(grad))
    for _ in range(runden):
        w=np.exp(-(d/(l[a]+.004))**2)*np.exp(-np.clip(1-(N[a]*N[b]).sum(1),0,2)/(1-c));N=nz(N+coo_matrix((w,(a,b)),(len(P),len(P))).tocsr()@N)
    return N
def straff_teil(P,F,hf,mal,grenzen,name):
    l=np.full(len(P),9.);[np.minimum.at(l,F[:,k],hf) for k in range(3)];l=np.clip(l*mal,*grenzen)
    for _ in range(3):                                                      # Übergang zwischen feinen und groben Stellen weich machen
        z=np.zeros(len(P));c=np.zeros(len(P))
        for a,b in((0,1),(1,2),(2,0)):np.add.at(z,F[:,a],np.log(l[F[:,b]]));np.add.at(c,F[:,a],1);np.add.at(z,F[:,b],np.log(l[F[:,a]]));np.add.at(c,F[:,b],1)
        l=np.minimum(l*1.6,np.exp(z/c))
    fest=np.zeros(len(P),bool);fest[rand(F)]=True;F=drehen(P,F);X=straffen(P,F,fest,l);d=np.linalg.norm(X-P,axis=1)
    if '-v' in sys.argv:print(f'  Fläche {name}: {len(F)} Dreiecke, verschoben im Mittel {d.mean()*1000:.1f} mm, höchstens {d.max()*1000:.1f} mm')
    return Teil(X,ruhig(X,F,winkelnormalen(X,F),l),np.zeros((len(X),2)),F)

# ---------- Teile verteilen ----------
def hole(anfang,stoff):return [t for t in L if t.name.startswith(anfang) and t.stoff==stoff]
def dazu(node,mat,t,uv=False):
    if len(t.F):T.add(node,mat,t.P,t.N,t.F,t.U if uv else None)
def verteile(node,t,namen,uv=(),**fein):
    """Erst verfeinern, dann nach Material trennen: so bleiben die Kanten zwischen zwei Materialien dicht."""
    namen=np.asarray(namen);r=verfeinern(t,**fein) if fein else t;k=namen[r.her] if fein else namen
    for m in np.unique(k):
        if m:dazu(node,m,r.nur(k==m),m in uv)
FEIN=dict(laenge=.034,knick=7,kurz=.010)
haut_=hole('Carrosserie_Car','Carosserie')[0];haut_=haut_.nur(inseln(haut_)==0)

# Anbauteile: Inseln in der Reihenfolge der Quelldatei
t=hole('Autres_2','Autre')[0];k=inseln(t);f,r_,m_=farben(t);h=f[:,0];n=np.full(len(t.F),'',object)
hell=h>90;z=t.P[t.F][:,:,2]
n[k==0]='lack';dazu('karosserie','radhaus',t.nur(k==2))
for i in(3,4):n[(k==i)]='chrom';n[(k==i)&~hell]='schwarz'
n[(k==5)&(z.max(1)<1.445)]='zierleiste'                                    # nur der Fuß der Antenne, ohne Stab
n[k==8]='zierleiste'
for i in(9,10):n[k==i]='blinker'
for i in(11,12):n[k==i]='kunststoff'
for i in(13,14):n[k==i]='lack'
n[k==15]='gitter';n[(k==15)&(h==188)]='silber'
for i in range(17,45):n[k==i]='lamelle'
for i in(27,28):n[k==i]='gitter';n[(k==i)&hell]='chrom'
verteile('karosserie',t,n,laenge=.06,knick=12,kurz=.008)
nebel=t.nur((k==15)&(r_<1));marke_vorn=t.nur(k==16);schild_hinten=t.nur(k==1);schild_vorn=t.nur(k==45)
marke_hinten=hole('Autres_','Autre')[0]
for t in hole('Port','Autre'):
    k=inseln(t);f,r_,m_=farben(t);n=np.full(len(t.F),'',object);n[k!=1]='lack';n[k==1]='zierleiste';s=k==3;n[s&(f[:,0]<90)]='kunststoff';n[s&(m_>120)]='spiegelglas'
    t.k=k;t.n=n;verteile('karosserie',t,np.where(np.isin(k,(1,3)),n,''),laenge=.04,knick=9,kurz=.006)
    (griffe:=globals().setdefault('griffe',[])).append(t.nur(np.isin(k,(0,2))))
def ringe(node,c,n,stufen,m=36,oben_=(0,0,1)):
    """Runde Lampe oder Nabe aus Ringen (Radius, Höhe, Material ab diesem Radius nach innen)."""
    u=nz(np.cross(oben_,n));w=np.cross(n,u);a=np.linspace(0,2*np.pi,m+1);k=np.cos(a)[:,None]*u+np.sin(a)[:,None]*w;i=np.arange(m)
    for (r0,h0,mat),(r1,h1,_) in zip(stufen,stufen[1:]+[(1e-4,stufen[-1][1],'')]):
        P=np.r_[c+k*r0+n*h0,c+k*r1+n*h1];F=np.r_[np.c_[i,i+1,i+m+1],np.c_[i+1,i+m+2,i+m+1]];z=nz(n*(r0-r1)+k*(h1-h0));T.add(node,mat,P,np.r_[z,z],F)
# Emblem und Kennzeichen als eigene, scharfe Teile
def ebene(t,aussen):
    a=np.cross(t.P[t.F[:,1]]-t.P[t.F[:,0]],t.P[t.F[:,2]]-t.P[t.F[:,0]]);a=a[(nz(a)@aussen)>.5].sum(0);a[1]=0;a=nz(a);c=(t.P.min(0)+t.P.max(0))/2;c[1]=0;return c+a*((t.P-c)@a).max(),a
for t,a in((marke_vorn,[.7,0,.7]),(marke_hinten,[-1,0,0])):
    c,a=ebene(t,np.array(a));print('Emblem',c.round(3),a.round(3));roundel('karosserie',c-a*.003,a,.041,(-1,0,1) if a[0]>0 else (0,0,1))
for t,a in((schild_vorn,[1,0,0]),(schild_hinten,[-1,0,0])):
    c,a=ebene(t,np.array(a));print('Kennzeichen',c.round(3),a.round(3),np.ptp(t.P,axis=0).round(3));schild('karosserie',c+a*.001,a)
# Nebelscheinwerfer: runde Lampen vor den Feldern der Vorlage
for v in(1,-1):
    q=nebel.nur(nebel.P[nebel.F][:,:,1].mean(1)*v>0);n=nz(np.cross(q.P[q.F[:,1]]-q.P[q.F[:,0]],q.P[q.F[:,2]]-q.P[q.F[:,0]]).sum(0));n=nz(n*np.sign(n[0])+[.8,0,0]);c=(q.P.min(0)+q.P.max(0))/2;ringe('karosserie',c,n,[(.034,.010,'schwarz'),(.030,.016,'chrom'),(.026,.014,'reflektor'),(.018,.004,'linse'),(.004,.009,'linse')])
for a in('Essuis_glace_1','Essuis_glace'):
    for t in L:
        if t.name==a:dazu('karosserie','kunststoff',t)
dazu('karosserie','kunststoff',hole('Essuis_glace_arr','essuis_glace_arrire')[0])
# Leuchten
t=hole('Phare__2','Phare_0')[0];k=inseln(t);f,r_,m_=farben(t);h=f[:,0];n=np.full(len(t.F),'gehaeuse',object)
n[h>150]='reflektor';n[h<50]='schwarz';n[(h>236)&(m_<200)]='angel';n[(h>80)&(h<140)&(m_>150)]='linse';n[np.isin(k,(2,3))]='seitenlicht'
verteile('leuchten',t,n,('seitenlicht',),laenge=.05,knick=16,kurz=.006)
BILDER['seitenlicht']=None
t=hole('Phare_','Phare')[0];verteile('leuchten',t,['rueckleuchte']*len(t.F),('rueckleuchte',),laenge=.05,knick=8,kurz=.01)
# Scheiben
t=hole('Vitre','Vitre')[0];k=inseln(t);verteile('glas',t,np.array(['','','','scheinwerferglas','scheinwerferglas'],object)[k],**FEIN)
for q in glaetten(t.nur(k==2),mal=1.6,grenzen=(.02,.4),**FEIN):dazu('glas','frontglas',q)
for q in glaetten(hole('Autres_','Vitre')[0],mal=1.6,grenzen=(.02,.4),**FEIN):dazu('glas','heckglas',q)
# Innenraum
t=hole('Symmetry','Interieur')[0];verteile('innenraum',t,['interieur']*len(t.F),('interieur',),laenge=.09,knick=22,kurz=.012)
for a in('Carrosserie_int','Autres_','Port'):
    for t in hole(a,'Carrosserie_interieur'):verteile('innenraum',t,['verkleidung']*len(t.F),('verkleidung',))

def jpeg(im,q=86):o=io.BytesIO();im.save(o,'JPEG',quality=q,optimize=True,subsampling=0);return o.getvalue()
def textur(stoff,g):return bild(next(m for m in G['materials'] if m['name']==stoff)['pbrMetallicRoughness']['baseColorTexture']['index'],g)
BILDER.update(seitenlicht=jpeg(textur('Phare_0',1024)),rueckleuchte=jpeg(textur('Phare',1024),90),interieur=jpeg(textur('Interieur',1024)),verkleidung=jpeg(textur('Carrosserie_interieur',1024)))

# ---------- Aus dem Dreitürer einen Fünftürer machen ----------
# Seitenansicht (x, z): alte Türfuge schließen, Fläche neu vernetzen und straffen, dann die Fugen des E87 schneiden.
import triangle
from shapely import constrained_delaunay_triangles,STRtree,polygons as polygone,points as punkte,contains_xy,distance
from shapely.geometry import LineString,Point,Polygon,box
from shapely.ops import polygonize,unary_union
XZ,XY=[0,2],[0,1]
def umriss(P2,F):
    e=np.stack([F,np.roll(F,-1,1)],-1).reshape(-1,2);s=np.sort(e,1);u,i,c=np.unique(s,axis=0,return_index=True,return_counts=True);return max(polygonize([LineString(P2[a]) for a in u[c==1]]),key=lambda p:p.area)
def schneiden(t,form,ax=XZ,innen=False):
    """Netz an einer Kontur (in der Projektion ax) teilen. Behält den äußeren oder den inneren Teil."""
    D=t.P[t.F][:,:,ax];tri=[Polygon(d) for d in D];a=np.array([q.area for q in tri])>1e-12;trifft=np.zeros(len(tri),bool);trifft[STRtree(tri).query(form,predicate='intersects')]=True;trifft&=a
    ganz=np.array([bool(x) and form.contains(q) for q,x in zip(tri,trifft)]);r=t.nur(ganz if innen else ~trifft);P,N,U,F=[r.P],[r.N],[r.U],[r.F];o=len(r.P)
    for j in np.where(trifft&~ganz)[0]:
        g=tri[j].intersection(form) if innen else tri[j].difference(form);f=t.F[j];A,B_,C=D[j];M_=np.linalg.inv(np.array([B_-A,C-A]).T)
        for s in getattr(g,'geoms',[g]):
            if s.geom_type!='Polygon' or s.area<1e-10:continue
            for q in constrained_delaunay_triangles(s).geoms:
                c=np.array(q.exterior.coords)[:3];b=(c-A)@M_.T;w=np.c_[1-b.sum(1),b];p=w@t.P[f]
                if np.dot(np.cross(p[1]-p[0],p[2]-p[0]),t.N[f].sum(0))<0:p,w=p[::-1],w[::-1]
                P.append(p);N.append(nz(w@t.N[f]));U.append(w@t.U[f]);F.append(np.arange(3)[None]+o);o+=3
    return Teil(np.vstack(P),np.vstack(N),np.vstack(U),np.vstack(F))
class Auf:
    """Höhe und Normale einer Fläche an beliebigen Stellen der Projektion."""
    def __init__(s,t,ax=XZ):
        from scipy.interpolate import NearestNDInterpolator
        s.ax,s.h=ax,({0,1,2}-set(ax)).pop();q=t.P[:,ax];s.gut=np.where(np.abs(np.cross(np.c_[q[t.F[:,1]]-q[t.F[:,0]],0*t.F[:,0]],np.c_[q[t.F[:,2]]-q[t.F[:,0]],0*t.F[:,0]])[:,2])>1e-10)[0];s.baum=STRtree(polygone(q[t.F[s.gut]]));s.t=t;s.nah=NearestNDInterpolator(q,np.arange(len(q)))
    def finde(s,q):j=np.full(len(q),-1);a,b=s.baum.query(punkte(q),predicate='intersects');j[a]=s.gut[b];return j
    def __call__(s,q):
        q=np.asarray(q,float);j=s.finde(q);P=np.zeros((len(q),3));N=np.zeros((len(q),3));ok=j>=0;f=s.t.F[j[ok]];D=s.t.P[f][:,:,s.ax];M_=np.linalg.inv(np.stack([D[:,1]-D[:,0],D[:,2]-D[:,0]],-1));b=np.einsum('nij,nj->ni',M_,q[ok]-D[:,0]);w=np.c_[1-b.sum(1),b][:,:,None]
        P[ok]=(s.t.P[f]*w).sum(1);N[ok]=(s.t.N[f]*w).sum(1);k=s.nah(q[~ok]).astype(int) if (~ok).any() else np.zeros(0,int);P[~ok]=s.t.P[k];N[~ok]=s.t.N[k];P[:,s.ax]=q;return P,nz(N)
def fugenteil(auf,linie,breite=.0021,tief=.007):
    """Kanten und dunkler Grund einer Fuge entlang einer Linie."""
    l=np.array(linie.segmentize(.012).coords);t=nz(np.gradient(l,axis=0));q=np.c_[-t[:,1],t[:,0]];P0,N0=auf(l);R=[]
    for s in(1,-1):
        P,N=auf(l+q*breite*s);z=nz(P0-P);R=[np.c_[P],P+z*.0007-N*.0008,P+z*.0010-N*tief];M_=[N,nz(N+z),z];m=len(l);i=np.arange(m-1)
        F=np.vstack([np.vstack([np.c_[i+a*m,i+1+a*m,i+(a+1)*m],np.c_[i+1+a*m,i+1+(a+1)*m,i+(a+1)*m]]) for a in(0,1)]);V=np.vstack(R);W=np.vstack(M_)
        if (np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]])*W[F[:,0]]).sum()<0:F=F[:,::-1]
        yield 'lack',Teil(V,W,np.zeros((len(V),2)),F)
    A,_=auf(l+q*breite*2.5);B_,_=auf(l-q*breite*2.5);V=np.vstack([A-N0*tief*.9,B_-N0*tief*.9]);F=np.vstack([np.c_[i,i+1,i+m],np.c_[i+1,i+m+1,i+m]])
    if (np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]])*N0[0]).sum()<0:F=F[:,::-1]
    yield 'fuge',Teil(V,np.vstack([N0,N0]),np.zeros((len(V),2)),F)
def linie(p,n=60):return LineString(kurve(p,n))

# linke Seite: Seitenwand der Karosserie und Türhaut
hf=felder(haut_);kl=max((j for j in np.unique(hf) if haut_.P[haut_.F[hf==j]][:,:,1].mean()>.5),key=lambda j:flaeche(haut_)[hf==j].sum());kr=max((j for j in np.unique(hf) if haut_.P[haut_.F[hf==j]][:,:,1].mean()<-.5),key=lambda j:flaeche(haut_)[hf==j].sum())
tuer=[t for t in hole('Port','Carosserie') if t.P[:,1].mean()>0][0];tf=felder(tuer);ta=flaeche(tuer);kt=max(np.unique(tf),key=lambda j:ta[tf==j].sum())
mulde=next(j for j in np.unique(tf) if (tf==j).sum()>100 and j!=kt);innenkante=next(j for j in np.unique(tf) if tuer.P[tuer.F[tf==j]][:,:,0].max()<-.45)
fein=dict(laenge=.030,knick=7,kurz=.010);W_=verfeinern(haut_,**fein);D_=verfeinern(tuer,**fein);wand_=W_.nur(hf[W_.her]==kl);haut2=D_.nur(tf[D_.her]==kt);hw=hoehe(haut_)[W_.her[hf[W_.her]==kl]];hd=hoehe(tuer)[D_.her[tf[D_.her]==kt]]
def verschweisst(t):u,ei,w=schweissen(t.P);return Teil(t.P[ei],t.N[ei],t.U[ei],w.ravel()[t.F])
wand_,haut2=verschweisst(wand_),verschweisst(haut2);UA,UD=umriss(wand_.P[:,XZ],wand_.F),umriss(haut2.P[:,XZ],haut2.F);LOCH=max((Polygon(r) for r in UD.interiors),key=lambda p:p.area) if UD.interiors else None
zu=unary_union([UA,UD]).buffer(.005,join_style=2).buffer(-.005,join_style=2).intersection(box(-.72,.30,-.40,1.0)).difference(unary_union([UA,UD])).buffer(1e-5)
SEITE=unary_union([UA,Polygon(UD.exterior),zu]);SEITE=max(getattr(SEITE,'geoms',[SEITE]),key=lambda p:p.area);SEITE=Polygon(SEITE.exterior,[r for r in SEITE.interiors if Polygon(r).area>1e-4])
V=np.vstack([wand_.P,haut2.P]);NN=np.vstack([wand_.N,haut2.N]);FF=np.vstack([wand_.F,haut2.F+len(wand_.P)]);HH=np.r_[hw,hd];lv=np.full(len(V),9.);[np.minimum.at(lv,FF[:,k],HH) for k in range(3)]
rd=np.array(SEITE.exterior.coords)[:-1];rd=rd[np.linalg.norm(rd-np.roll(rd,1,0),axis=1)>4e-4];SR=Polygon(rd)
q=V[:,XZ];nahrand=distance(SR.exterior,punkte(q));drin=nahrand>.0015
alt=contains_xy(zu.buffer(.010),*q.T);drin&=~alt;q=q[drin];_,i=np.unique(np.round(q/7e-3),axis=0,return_index=True);q=q[i];q=q[contains_xy(SR,*q.T)]
n=len(rd);tr=triangle.triangulate(dict(vertices=np.vstack([rd,q]),segments=np.c_[np.arange(n),(np.arange(n)+1)%n]),'pYq24a.0009');P2,F2=tr['vertices'],tr['triangles']
from scipy.interpolate import LinearNDInterpolator,NearestNDInterpolator
gut=~alt;yl=LinearNDInterpolator(V[gut][:,XZ],V[gut][:,1])(P2);nn=NearestNDInterpolator(V[:,XZ],np.arange(len(V)))(P2).astype(int);yl=np.where(np.isnan(yl),V[nn,1],yl)
for t_,U_ in((wand_,UA),(haut2,UD)):
    a=Auf(t_);j=a.finde(P2);ok=(j>=0)&~contains_xy(zu.buffer(.008),*P2.T);yl[ok]=a(P2[ok])[0][:,1]
P3=np.c_[P2[:,0],yl,P2[:,1]];F2=F2 if np.cross(P3[F2[:,1]]-P3[F2[:,0]],P3[F2[:,2]]-P3[F2[:,0]])[:,1].sum()>0 else F2[:,::-1]
hk=lv[nn];hk=np.where(contains_xy(zu.buffer(.03),*P2.T),np.maximum(hk,.05),hk);seite=straff_teil(P3,F2,hk[F2].min(1),1.1,(.004,.16),'Seite')
# Lange Bahnen: Türen und Kotflügel sind in Fahrtrichtung fast gerade. Die Wellen der groben Vorlage werden
# deshalb längs der Sicke herausgerechnet, auf einem Raster zwischen Schweller (0), Sicke (1) und Fensterkante (2).
from scipy.sparse import diags as diag_
from scipy.sparse.linalg import spsolve
from scipy.interpolate import RegularGridInterpolator
FAHR=max((j for j in np.unique(hf) if (lambda q:q[:,1].min()>.55 and .55<q[:,0].min()<.75 and 1.6<q[:,0].max()<1.9)(haut_.P[haut_.F[hf==j]].reshape(-1,3))),key=lambda j:flaeche(haut_)[hf==j].sum())
kotfluegel=glaetten(haut_,weg=[j for j in np.unique(hf) if j!=FAHR],mal=1.,grenzen=(.004,.14),**FEIN)[0]
XG=np.linspace(-1.36,1.05,242);dx=XG[1]-XG[0]
def saum(t,x,oben):
    q=t.P[rand(t.F)];q=q[(np.abs(q[:,0]-x)<.03)];q=q[(q[:,2]>.9)&(q[:,2]<1.03)] if oben else q[(q[:,2]<.45)];return (q[:,2].max() if oben else q[:,2].min()) if len(q) else np.nan
beide=zusammen(seite,kotfluegel);Y0=Auf(beide)
sick=[]
for x in XG[::6]:
    z=np.linspace(.82,.955,136);y=Y0(np.c_[np.full(136,x),z])[0][:,1];y=np.convolve(np.pad(y,6,'edge'),np.ones(13)/13,'valid');sick.append(z[10:-10][np.argmax(-(y[20:]-2*y[10:-10]+y[:-20]))])
SICKE=np.poly1d(np.polyfit(XG[::6],sick,2));print('Sicke',np.abs(SICKE(XG[::6])-sick).max().round(4),SICKE([-1.2,0,.9]).round(3))
OBEN=np.poly1d(np.polyfit(*np.array([(x,saum(beide,x,True)) for x in np.linspace(-1.25,.60,30) if not np.isnan(saum(beide,x,True))]).T,2));UNTEN=np.poly1d(np.polyfit(*np.array([(x,saum(beide,x,False)) for x in np.linspace(-.90,.66,30) if not np.isnan(saum(beide,x,False))]).T,2));print('oben',OBEN([-1.2,0,.6]).round(3),'unten',UNTEN([-.9,0,.6]).round(3))
TG=np.r_[np.linspace(0,1,70),np.linspace(1,2,24)[1:]]
def zt(x,t):return np.where(t<1,UNTEN(x)+(SICKE(x)-UNTEN(x))*t,SICKE(x)+(OBEN(x)-SICKE(x))*(t-1))
def tz(x,z):u,s,o=UNTEN(x),SICKE(x),OBEN(x);return np.where(z<s,(z-u)/(s-u),1+(z-s)/(o-s))
GX,GT=np.meshgrid(XG,TG,indexing='ij');GZ=zt(GX,GT);ROH=Y0(np.c_[GX.ravel(),GZ.ravel()])[0][:,1].reshape(GX.shape)
stufe=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
# Nähe zu den Radläufen: dort bleibt die Form der Vorlage
RAD=np.minimum(np.hypot(GX+1.33,GZ-RZ),np.hypot(GX-1.33,GZ-RZ));frei=stufe(.36,.62,RAD)*stufe(-1.36,-1.10,GX)*(1-stufe(.80,1.05,GX))
def whittaker(Y,w,l,h):
    n=len(Y);D=diag_([1.,-2.,1.],[0,1,2],shape=(n-2,n));L_=(l[1:-1]/h)**4;return spsolve((diag_(w)+D.T@diag_(L_)@D).tocsc(),w*Y)
GL=ROH.copy()
for j in range(len(TG)):GL[:,j]=whittaker(ROH[:,j],np.ones(len(XG)),.05+.40*frei[:,j],dx)
for i in range(len(XG)):
    h=np.gradient(GZ[i]);l=np.where(TG<1,.010+.05*stufe(.04,.30,1-TG)*stufe(0,.25,TG),.006);m=GL[i].copy()
    for A_ in(slice(0,70),slice(69,93)):m[A_]=whittaker(GL[i,A_],np.r_[50,np.ones(len(m[A_])-2),50],l[A_]*(.25+.75*frei[i].max()),h[A_].mean())
    GL[i]=m
VERSATZ=(GL-ROH)*stufe(0,.35,frei);print('Bahnen: Korrektur im Mittel',np.abs(VERSATZ).mean().round(5),'höchstens',np.abs(VERSATZ).max().round(4))
gitter_=lambda W:RegularGridInterpolator((XG,TG),W,bounds_error=False,fill_value=None)
versatz_,frei_=gitter_(VERSATZ),gitter_(stufe(.35,.95,frei));_t=np.gradient(GL,TG,axis=1);zt_=np.gradient(GZ,TG,axis=1);steil=_t/zt_;laengs=np.gradient(GL,XG,axis=0)-steil*np.gradient(GZ,XG,axis=0);steil_,laengs_=gitter_(steil),gitter_(laengs)
def richten(t):
    x,z=t.P[:,0],t.P[:,2];s=tz(x,z);q=np.c_[np.clip(x,XG[0],XG[-1]),np.clip(s,0,2)];d=versatz_(q)*np.where(s>2,1-stufe(2,3.2,s),1)*np.where(s<0,1-stufe(0,.12,-s),1);aussen=t.P[:,1]>.6;P=t.P.copy();P[:,1]+=d*aussen
    N=winkelnormalen(P,t.F);w=(frei_(q)*((s>-.02)&(s<2.02))*aussen*(N[:,1]>.6)).clip(0,1)[:,None];return Teil(P,nz(N*(1-w)+w*nz(np.c_[-laengs_(q),np.ones(len(x)),-steil_(q)])),t.U,t.F)
def reihen(t):
    """Netz der ruhigen Zone aus Punktreihen entlang der Sicke neu aufbauen, sonst zackt die Spiegelung an der Kante."""
    r=umriss(t.P[:,XZ],t.F);rd=np.array(r.exterior.coords)[:-1];n=len(rd);X_,T_=np.meshgrid(np.linspace(-1.30,1.02,70),[.03,.12,.21,.30,.39,.48,.57,.66,.75,.83,.90,.95,.98,1,1.03,1.08,1.16,1.30,1.50,1.72,1.90],indexing='ij');q=np.c_[X_.ravel(),zt(X_,T_).ravel()];fr=frei_(np.c_[q[:,0],T_.ravel()]);q=q[(fr>.3)&contains_xy(r,*q.T)];q=q[distance(r.exterior,punkte(q))>.004]
    p=t.P[:,XZ];s=tz(*p.T);w=frei_(np.c_[np.clip(p[:,0],XG[0],XG[-1]),np.clip(s,0,2)]);p=p[~((w>.3)&(s>0)&(s<1.95))&(distance(r.exterior,punkte(p))>1e-5)];tr=triangle.triangulate(dict(vertices=np.vstack([rd,p,q]),segments=np.c_[np.arange(n),(np.arange(n)+1)%n]),'pY');v,F=tr['vertices'],tr['triangles'];P=Auf(t)(v)[0]
    F=F if np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]])[:,1].sum()>0 else F[:,::-1];return Teil(P,winkelnormalen(P,F),np.zeros((len(P),2)),F)
print('Seite vorher',len(seite.F));seite=reihen(seite);print('nachher',len(seite.F))
seite=richten(seite);kotfluegel=richten(kotfluegel)
S=Auf(seite)
# Fugen und Fenster des Fünftürers, aus dem Foto der Seite übernommen
TUER_B=linie([(-.386,1.02),(-.330,.95),(-.300,.86),(-.285,.70),(-.272,.45),(-.262,.30)]);TUER_H=linie([(-1.312,1.03),(-1.250,.945),(-1.165,.835),(-1.055,.68),(-.955,.52),(-.880,.425),(-.815,.375),(-.795,.30)])
GRIFFE=[(np.array([.205,0]),'vorn'),(np.array([-.615,.012]),'hinten')]
def anpassen(d):
    """Lage von Griff und Mulde an neuer Stelle: starre Bewegung, die den Muldenrand auf die Fläche legt."""
    r=np.array(LOCH.exterior.segmentize(.01).coords)[:-1];A,NA=Auf(haut2)(r);B_,NB=S(r+d);A=np.vstack([A,A+NA*.03]);B_=np.vstack([B_,B_+NB*.03]);a,b=A.mean(0),B_.mean(0);u,_,vt=np.linalg.svd((A-a).T@(B_-b));R=(u@np.diag([1,1,np.sign(np.linalg.det(u@vt))])@vt).T
    return lambda t:Teil((t.P-a)@R.T+b,t.N@R.T,t.U,t.F)
griff=next(g for g in griffe if g.P[:,1].mean()>0);griff_f=verfeinern(griff,laenge=.03,knick=14,kurz=.004);mulde_f=D_.nur(tf[D_.her]==mulde)
from shapely.affinity import translate
fertig=seite;lose=[]
for d,_ in GRIFFE:
    fertig=schneiden(fertig,translate(LOCH,*d));f=anpassen(d);lose+=[('lack',f(griff_f)),('lack',f(mulde_f))]
for l in(TUER_B,TUER_H):
    l=l.intersection(SEITE.buffer(-.0005));l=max(getattr(l,'geoms',[l]),key=lambda g:g.length);fertig=schneiden(fertig,l.buffer(.0021,cap_style=3));lose+=list(fugenteil(S,l))
a=np.linspace(0,2*np.pi,72);TANK=LineString(np.c_[-1.560+.078*np.sign(np.cos(a))*np.abs(np.cos(a))**.8,.820+.078*np.sign(np.sin(a))*np.abs(np.sin(a))**.8])
for s in(1,-1):                                                             # der Tankdeckel sitzt nur rechts
    f=fertig;l_=list(lose)
    if s<0:f=schneiden(f,TANK.buffer(.0017));l_+=list(fugenteil(S,TANK,.0017))
    for m,t in[('lack',f)]+l_:dazu('karosserie',m,t if s>0 else t.spiegeln())
# übrige Türteile ohne die alte Hinterkante
for t in hole('Port','Carosserie'):
    s=t if t.P[:,1].mean()>0 else t.spiegeln();k=felder(s);
    for j in np.unique(k):
        q=s.nur(k==j)
        if flaeche(q).sum()<.03 and not (q.P[:,0].max()<-.45 or (k==j).sum()>100):dazu('karosserie','lack',t.nur(k==j))
# Fensterleisten ohne alte B-Säule, neue Säule, Steg und Scheiben
t=hole('Autres_2','Autre')[0];k=inseln(t)
for i in(6,7):
    q=t.nur(k==i);c=q.mitte();sx=np.interp(c[:,2],[.98,1.335],[-.57,-.67]);q=q.nur(~((np.abs(c[:,0]-sx)<.085)&(c[:,2]>1.03)&(c[:,2]<1.31)));verteile('karosserie',q,['zierleiste']*len(q.F),laenge=.05,knick=10,kurz=.006)
g=[t.P[t.P[:,1]>0] for t in hole('Port','Vitre')];v=hole('Vitre','Vitre')[0];k=inseln(v);sg=[v.nur(k==i) for i in(0,1)]+hole('Port','Vitre');sg=[t for t in sg if t.P[:,1].mean()>0];g=np.vstack([t.P for t in sg])
basis=lambda x,z:np.stack([x**a*z**b for a in range(4) for b in range(4-a)],-1);co=np.linalg.lstsq(basis(g[:,0],g[:,2]),g[:,1],rcond=None)[0]
def scheibe(q,h=1e-4):
    f=lambda x,z:basis(x,z)@co;x,z=np.asarray(q,float).T;y=f(x,z);return np.c_[x,y,z],nz(np.c_[-(f(x+h,z)-f(x-h,z))/2/h,np.ones(len(x)),-(f(x,z+h)-f(x,z-h))/2/h])
GLAS=unary_union([Polygon(d) for t in sg for d in t.P[t.F][:,:,XZ]]+[Polygon([(-.71,1.334),(-.62,1.334),(-.52,.984),(-.62,.988)])]).buffer(.002).buffer(-.002)
SAEULE=Polygon([(-.342,1.345),(-.432,1.345),(-.372,.97),(-.292,.97)]);STEG=Polygon([(-1.108,1.33),(-1.126,1.33),(-1.140,.98),(-1.122,.98)])
def netz2(p,h):
    p=max(getattr(p,'geoms',[p]),key=lambda q:q.area);r=np.array(p.exterior.segmentize(h).coords)[:-1];n=len(r);t=triangle.triangulate(dict(vertices=r,segments=np.c_[np.arange(n),(np.arange(n)+1)%n]),f'pq28a{h*h*.6:.6f}');return t['vertices'],t['triangles']
def tafel(p,mat,node,vor=0,h=.045,dick=0):
    q,F=netz2(p,h);P,N=scheibe(q);P=P+N*vor;F=F if np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]])[:,1].sum()>0 else F[:,::-1];l=[(P,N,F)]
    if dick:
        r=rand(F);c=np.array(p.exterior.segmentize(h).coords);P1,N1=scheibe(c);t_=nz(np.gradient(P1,axis=0));aus=nz(np.cross(t_,N1));aus*=np.sign((aus*(P1-P1.mean(0))).sum());V=np.vstack([P1+N1*vor,P1+N1*(vor-dick)]);m=len(c);i=np.arange(m-1);G_=np.vstack([np.c_[i,i+1,i+m],np.c_[i+1,i+m+1,i+m]]);G_=G_ if (np.cross(V[G_[:,1]]-V[G_[:,0]],V[G_[:,2]]-V[G_[:,0]])*aus[G_[:,0]%m]).sum()>0 else G_[:,::-1];l.append((V,np.vstack([aus,aus]),G_))
    for P,N,F in l:
        t=Teil(P,N,np.zeros((len(P),2)),F);dazu(node,mat,t);dazu(node,mat,t.spiegeln())
tafel(GLAS.difference(Polygon([(-.387,1.4),(-3,1.4),(-3,0),(-.332,.9)])),'seitenglas','glas');tafel(GLAS.intersection(Polygon([(-.387,1.4),(-3,1.4),(-3,0),(-.332,.9)])),'toenung','glas')
sp=LineString([(-.387,1.4),(-.332,.96)]).buffer(.0022);tafel(max(SAEULE.difference(sp).geoms,key=lambda p:p.centroid.x).intersection(GLAS),'zierleiste','karosserie',.0035,.05,.012);tafel(min(SAEULE.difference(sp).geoms,key=lambda p:p.centroid.x).intersection(GLAS),'zierleiste','karosserie',.0035,.05,.012);tafel(STEG.intersection(GLAS),'zierleiste','karosserie',.0025,.05,.006)

# ---------- Übrige Außenhaut ----------
hauben=sorted((j for j in np.unique(hf) if (lambda p:p[:,0].min()>.65 and p[:,2].min()>.7 and np.ptp(p[:,1])>1.4 and np.ptp(p[:,0])>1.)(haut_.P[haut_.F[hf==j]].reshape(-1,3))),key=lambda j:haut_.P[haut_.F[hf==j]][:,:,2].mean());t=haut_.nur(hf==hauben[0]);t.P=t.P-[.0,0,.03];dazu('karosserie','fuge',t)
FAHR_R=min(np.unique(hf),key=lambda j:np.linalg.norm(haut_.P[haut_.F[hf==j]].mean((0,1))-haut_.P[haut_.F[hf==FAHR]].mean((0,1))*[1,-1,1])+9*(abs(flaeche(haut_)[hf==j].sum()-flaeche(haut_)[hf==FAHR].sum())>.01))
dach=max((j for j in np.unique(hf) if haut_.P[haut_.F[hf==j]][:,:,2].min()>1.25),key=lambda j:flaeche(haut_)[hf==j].sum())
teile_=glaetten(haut_,weg=[kl,kr,FAHR,FAHR_R,*hauben[:-1]],mal=1.,grenzen=(.004,.15),**FEIN)
for t in(kotfluegel,kotfluegel.spiegeln()):dazu('karosserie','lack',t)
SD=box(-.635,-.42,-.155,.42).buffer(-.05).buffer(.05)
for q in teile_:
    if q.P[:,2].min()>1.25 and np.ptp(q.P[:,1])>1 and len(q.F)>3000:                                       # Glasdach
        D=Auf(q,XY);r=LineString(SD.exterior.coords);dazu('karosserie','dachglas',schneiden(q,SD.buffer(-.0025),XY,True))
        for m,x in fugenteil(D,r,.0025):dazu('karosserie',m,x)
        q=schneiden(q,SD.buffer(.0025),XY)
    dazu('karosserie','lack',q)
for t in hole('Autres','Carosserie'):
    for q in glaetten(t,**FEIN):dazu('karosserie','lack',q)

# ---------- Räder ----------
t=[t for t in hole('Jante','Jante') if t.P[:,0].mean()>0][0];t=t.nur(t.P[t.F][:,:,1].mean(1)>0);f,r_,m_=farben(t);t.P=t.P-[RX,0,RZ]
print('Felge y',t.P[:,1].min(),t.P[:,1].max(),'Radius',np.hypot(t.P[:,0],t.P[:,2]).max(),'dunkel',t.P[t.F[f[:,0]<60]].reshape(-1,3).min(0),t.P[t.F[f[:,0]<60]].reshape(-1,3).max(0))
q=[t for t in hole('Pneu','Pneu') if t.P[:,0].mean()>0][0];q=q.nur(q.P[q.F][:,:,1].mean(1)>0);print('Reifen y',q.P[:,1].min(),q.P[:,1].max());ym=(q.P[:,1].min()+q.P[:,1].max())/2
t.P[:,1]-=ym;verteile('rad',t,np.where((f[:,0]<60)&(np.hypot(t.P[t.F][:,:,0],t.P[t.F][:,:,2]).max(1)>.05),'schwarz','felge').astype(object),laenge=.04,knick=14,kurz=.006)
y0=t.P[np.hypot(t.P[:,0],t.P[:,2])<.05,1].max();roundel('rad',np.array([0,y0-.0005,0]),[0,1,0],.0335,(1,0,0),.003)
for i in range(5):                                                          # Radschrauben, Lochkreis 120 mm
    b=np.pi/2+i*np.pi*2/5;p=np.array([.060*np.cos(b),0,.060*np.sin(b)]);d=np.hypot(t.P[:,0]-p[0],t.P[:,2]-p[2]);p[1]=t.P[np.argsort(d)[:6],1].max();ringe('rad',p,np.array([0,1.,0]),[(.0125,.0005,'schwarz'),(.0085,.0006,'felge'),(.0070,.0045,'felge')],14,(1,0,0))
q.P=q.P-[RX,ym,RZ];verteile('rad',q,['reifen']*len(q.F),laenge=.04,knick=14,kurz=.006)
hy=[(p.P[p.P[:,1]>0,1].min()+p.P[:,1].max())/2 for p in hole('Pneu','Pneu') if p.P[:,0].mean()<0][0]
KNOTEN.update(rad_vl=(RX,ym,RZ),rad_vr=(RX,-ym,RZ),rad_hl=(-RX,hy,RZ),rad_hr=(-RX,-hy,RZ))
a=np.linspace(-.42,.42,12);T.add('sattel','sattel',*loft([np.c_[np.cos(b)*np.array([.108,.108,.158,.158]),[.036,-.02,-.02,.036],np.sin(b)*np.array([.108,.108,.158,.158])] for b in a]))
# Bremsscheibe hinter den Speichen
T.add('rad','scheibe',*drehteil([(.020,.070),(.030,.072),(.030,.150),(.018,.152)],56,'y'))
# dritte Bremsleuchte an der Hinterkante des Dachspoilers
T.add('karosserie','bremslicht',*quader((-1.7745,0,1.3135),(.010,.235,.009),.002))
import technik
if '-v' in sys.argv:
    for k,l in sorted(T.t.items(),key=lambda a:-sum(len(q[2]) for q in a[1]))[:24]:print(k,sum(len(q[2]) for q in l))
verschattung().save(os.path.join(os.path.dirname(ZIEL) or '.','boden.png'))
schreibe(ZIEL)
