"""Werkzeug für das Modell: Teile sammeln, Körper formen, Schatten vorberechnen, GLB schreiben.
Achsen beim Bauen: x nach vorn, y nach links, z nach oben, Maße in Metern. Die GLB-Datei hat y oben."""
import json,os,struct
import numpy as np
from scipy.interpolate import CubicSpline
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
def roundel(node,c,n,r,oben_=(0,0,1),d=.004):
    n=nz(np.asarray(n,float));u=nz(np.cross(oben_,n));w=np.cross(n,u);c=np.asarray(c,float)
    def ring(r0,r1,a0,a1,h0,h1,mat,m=40):
        a=np.linspace(a0,a1,m);R=[c+n*h+(np.cos(a)[:,None]*u+np.sin(a)[:,None]*w)*q for q,h in((r0,h0),(r1,h1))];P=np.r_[R[0],R[1]];i=np.arange(m-1);F=np.r_[np.c_[i,i+m,i+1],np.c_[i+1,i+m,i+m+1]];
        if np.dot(np.cross(P[F[0,1]]-P[F[0,0]],P[F[0,2]]-P[F[0,0]]),n)<0:F=F[:,::-1]
        T.add(node,mat,P,np.tile(n,(len(P),1)),F)
    ring(r*.95,r,0,2*np.pi,d,d*.2,'chrom');ring(r*.62,r*.95,0,2*np.pi,d,d,'schwarz');ring(r*.585,r*.62,0,2*np.pi,d*1.1,d,'chrom')
    for k in range(4):ring(1e-5,r*.585,k*np.pi/2,(k+1)*np.pi/2,d*1.1,d*1.1,'blau' if k%2 else 'weiss',12)
def schild(node,c,n,oben_=(0,0,1)):
    n=nz(np.asarray(n,float));u=nz(np.cross(oben_,n));w=np.cross(n,u);c=np.asarray(c)
    def tafel(b,h,d,mat,uv):
        R=[c+n*d+u*sx*b/2+w*sy*h/2 for sx,sy in((-1,-1),(1,-1),(1,1),(-1,1))];T.add(node,mat,np.array(R),np.tile(n,(4,1)),[[0,1,2],[0,2,3]],np.array([[0,1],[1,1],[1,0],[0,0.]]) if uv else None)
        if not uv:
            Q=np.array(R);P,N,F=loft(np.stack([Q-n*.012,Q]),True,True);T.add(node,mat,P,N,F)
    tafel(.532,.122,0,'schwarz',False);tafel(.520,.110,.0015,'kennzeichen',True)
INNEN=('motor','getriebe','abgas','nox','batterie','elv','combox')
M=np.array([[1,0,0],[0,0,1],[0,-1,0.]])
AO={};KNOTEN={};BILDER={}   # Material -> JPEG, nur diese Materialien brauchen Texturkoordinaten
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
            Q=P+KNOTEN['rad_vl'] if n=='sattel' else P
            AO[(n,mat,j)]=ao(ganz,Q,nz(N),48,.8 if n!='innenraum' else 1.2)
    w,h=384,224;x,y=np.meshgrid(np.linspace(3.2,-3.2,w),np.linspace(-1.9,1.9,h));P=np.c_[x.ravel(),y.ravel(),np.zeros(w*h)];a=ao(ganz,P,np.tile([0,0,1.],(w*h,1)),160,2.2).reshape(h,w)
    from scipy.ndimage import gaussian_filter
    a=gaussian_filter(a,1.1);e=np.clip(np.minimum(np.minimum(np.arange(w),w-1-np.arange(w))[None]/40,np.minimum(np.arange(h),h-1-np.arange(h))[:,None]/40),0,1);a=1-(1-a)*e*e*(3-2*e)
    return Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8))
def schreibe(pfad):
    js=dict(asset=dict(version='2.0',generator='fahrzeugakte/modell'),scene=0,scenes=[dict(nodes=[])],nodes=[],meshes=[],materials=[],accessors=[],bufferViews=[],buffers=[]);buf=bytearray();mats={};tri=0;vz_=0
    js['extensionsUsed']=js['extensionsRequired']=['KHR_mesh_quantization']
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
            if mat not in mats:mats[mat]=len(mats);js['materials'].append(dict(name=mat,pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=.5)))
            o=0;P=[];N=[];F=[];U=[];A=np.concatenate([AO.get((nn,mat,j),np.ones(len(q[0]))) for j,q in enumerate(l)])
            for p,nr,f,uv in l:P.append(p);N.append(nr);F.append(f+o);o+=len(p);U.append(uv if uv is not None else np.zeros((len(p),2)))
            P=np.concatenate(P)@M.T;N=nz(np.concatenate(N))@M.T;F=np.concatenate(F).astype(np.uint32);U=np.concatenate(U).astype(np.float32)
            k=np.c_[np.round(P/Q),np.round(N*2000),np.round(U*999)];_,i,inv=np.unique(k,axis=0,return_index=True,return_inverse=True);P,N,U,A=P[i],N[i],U[i],A[i];F=inv.reshape(-1)[F];F=F[(F[:,0]!=F[:,1])&(F[:,1]!=F[:,2])&(F[:,0]!=F[:,2])];tri+=len(F);vz_+=len(P)
            at={}
            q=np.zeros((len(P),4),np.int16);q[:,:3]=np.round(P/Q);at['POSITION']=acc(bufferView=view(q,34962),componentType=5122,count=len(P),type='VEC3',min=q[:,:3].min(0).tolist(),max=q[:,:3].max(0).tolist())
            q=np.zeros((len(P),4),np.int16);q[:,:3]=np.round(N*32767);at['NORMAL']=acc(bufferView=view(q,34962),componentType=5122,normalized=True,count=len(P),type='VEC3')
            if n not in INNEN:
                q=np.zeros((len(P),4),np.uint8);q[:,0]=np.round(np.clip(A,0,1)*255);at['_AO']=acc(bufferView=view(q,34962),componentType=5121,normalized=True,count=len(P),type='VEC4')
            if mat=='kennzeichen' or mat in BILDER:at['TEXCOORD_0']=acc(bufferView=view(np.round(np.clip(U,0,1)*65535).astype(np.uint16),34962),componentType=5123,normalized=True,count=len(P),type='VEC2')
            ix=F.astype(np.uint16 if len(P)<65535 else np.uint32).ravel();prim.append(dict(attributes=at,indices=acc(bufferView=view(ix,34963),componentType=5123 if ix.dtype==np.uint16 else 5125,count=len(ix),type='SCALAR'),material=mats[mat]))
        js['meshes'].append(dict(name=n,primitives=prim));meshes[n]=len(js['meshes'])-1
    def knoten_(name,mesh,pos=(0,0,0),rot=None):
        d=dict(name=name,mesh=mesh,translation=list(map(float,M@np.array(pos))))
        d['scale']=[Q]*3
        if rot:d['rotation']=rot
        js['nodes'].append(d);js['scenes'][0]['nodes'].append(len(js['nodes'])-1)
    for n in names:
        if n not in('rad','sattel'):knoten_(n,meshes[n])
    for k in('rad_vl','rad_vr','rad_hl','rad_hr'):
        r=None if k.endswith('l') else [0,1,0,0];knoten_(k,meshes['rad'],KNOTEN[k],r);knoten_('sattel'+k[3:],meshes['sattel'],KNOTEN[k],r)
    for mat,b in BILDER.items():
        if mat not in mats:continue
        while len(buf)%4:buf.append(0)
        js['bufferViews'].append(dict(buffer=0,byteOffset=len(buf),byteLength=len(b)));buf.extend(b);js.setdefault('images',[]).append(dict(bufferView=len(js['bufferViews'])-1,mimeType='image/jpeg'));js.setdefault('textures',[]).append(dict(source=len(js['images'])-1))
        js['materials'][mats[mat]]['pbrMetallicRoughness']['baseColorTexture']=dict(index=len(js['textures'])-1)
    while len(buf)%4:buf.append(0)
    js['buffers']=[dict(byteLength=len(buf))];j=json.dumps(js,separators=(',',':')).encode();j+=b' '*(-len(j)%4)
    open(pfad,'wb').write(struct.pack('<III',0x46546C67,2,28+len(j)+len(buf))+struct.pack('<II',len(j),0x4E4F534A)+j+struct.pack('<II',len(buf),0x004E4942)+buf);print(pfad,round(os.path.getsize(pfad)/1e6,2),'MB',tri,'Dreiecke',vz_,'Punkte')
