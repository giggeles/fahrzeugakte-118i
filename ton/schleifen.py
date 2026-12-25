"""Schneidet aus echten Motoraufnahmen Schleifen für feste Drehzahlen: python3 schleifen.py ordner_mit_wav ausgabeordner
Alle Schleifen sind auf die Zündung ausgerichtet, damit die App sie ohne Schwebung überblenden kann."""
import json,os,sys,wave
import numpy as np
from scipy.signal import butter,sosfiltfilt,resample_poly,firwin2,fftconvolve
SR=44100;ORDNER,AUS=sys.argv[1:3]
# Datei, Anfang, Ende, [Zeit, Zündfrequenz in Hz] als grober Verlauf (abgelesen aus dem Spektrogramm)
STELLEN={
 'bmw':('325817_5623921',[(.55,29),(5.6,29)]),
 'motor':('141240_581937',[(.3,25.6),(1.6,26.2),(3.1,25.6)]),
 'leer':('433584_5618682',[(3.,49),(10.2,49)]),
 'zieh':('433584_5618682',[(11.4,67),(12.1,63),(12.9,84),(13.3,72),(13.75,100),(14.3,90),(14.8,97),(15.35,80),(15.9,112),(16.5,86),(17.1,97),(18.,65),(19.,53)]),
 'voll3':('141240_581937',[(41.5,118),(43.35,208)]),
 'voll4':('141240_581937',[(44.75,126),(49.4,197)]),
 'hoch1':('141240_581937',[(4.45,140),(4.9,215)]),'hoch2':('141240_581937',[(5.25,180),(5.6,235)]),'hoch3':('141240_581937',[(6.6,130),(7.2,245)]),'hoch4':('141240_581937',[(7.6,200),(7.88,240)]),
 'schub1':('141240_581937',[(8.0,225),(9.0,135),(9.5,92)]),
 'schub2':('141240_581937',[(15.95,222),(17.0,122),(17.4,85)]),
}
def lies(n):
    w=wave.open(f'{ORDNER}/{n}.wav');return np.frombuffer(w.readframes(w.getnframes()),'<i2').astype(float)/32768
class Spur:
    """Kurbelwinkel zu jeder Zeit: erst die Zündfrequenz verfolgen, dann ihre Phase genau nachmessen."""
    def __init__(s,name):
        s.name=name;d,a=STELLEN[name];a=np.array(a,float);t0,t1=a[0,0],a[-1,0];x=lies(d);i0=max(0,int((t0-.3)*SR));s.x=x[i0:int((t1+.3)*SR)];s.t0=i0/SR;s.von,s.bis=t0,t1
        n=int(.12*SR) if a[:,1].max()>60 else int(.35*SR);h=int(.01*SR);N=2**17;w=np.hanning(n);T=np.arange(0,len(s.x)-n,h);g=np.interp((T+n/2)/SR+s.t0,a[:,0],a[:,1]);v=np.linspace(.86,1.16,121);S=[]
        for i,f in zip(T,g):
            X=np.log(np.abs(np.fft.rfft(s.x[i:i+n]*w,N))+1e-4);S.append(sum(q*np.interp(f*v*k,np.arange(len(X))*SR/N,X) for k,q in((1,1.),(2,.6),(3,.4))))
        S=np.array(S);c=S[0].copy();B=[];D=np.abs(np.arange(121)[:,None]-np.arange(121)[None])*.10
        for z in S[1:]:m=c[None]-D;b=m.argmax(1);B.append(b);c=m.max(1)+z
        j=[c.argmax()]
        for b in B[::-1]:j.append(b[j[-1]])
        f=g*v[np.array(j[::-1])];k=np.hanning(9);f=np.convolve(np.pad(f,4,'edge'),k/k.sum(),'valid');t=np.arange(len(s.x))/SR;s.f=np.interp(t,(T+n/2)/SR,f)
        ph=2*np.pi*np.cumsum(s.f)/SR;z=s.x*np.exp(-1j*ph);k=int(SR*2.2/f.mean());k=np.hanning(k);k/=k.sum();z=fftconvolve(z,k,'same');r=np.unwrap(np.angle(z));s.rest=r;s.ph=(ph+r)/(2*np.pi)      # in Zündungen
        s.ph=np.maximum.accumulate(s.ph+np.arange(len(t))*1e-9);s.t=t
    def rpm(s,p):return 30*np.interp(p,s.ph,s.f)
    def bereich(s,R,breit):
        """Zusammenhängende Stücke (in Zündungen), in denen die Drehzahl nahe R liegt."""
        gut=(np.abs(s.f*30/R-1)<breit)&(s.t+s.t0>=s.von)&(s.t+s.t0<=s.bis);d=np.diff(np.r_[0,gut.astype(int),0]);return [(s.ph[a],s.ph[b-1]) for a,b in zip(np.where(d==1)[0],np.where(d==-1)[0]) if s.ph[b-1]-s.ph[a]>=5]
    def winkel(s,p0,n,je):
        """n Zündungen ab p0 mit je Abtastwerten pro Zündung, gleich laut gemacht."""
        if not hasattr(s,'o'):s.o=resample_poly(s.x,4,1);e=np.sqrt(np.maximum(sosfiltfilt(butter(2,3,fs=SR,output='sos'),s.x**2),1e-9));s.e=e
        p=p0+np.arange(int(round(n*je)))/je;t=np.interp(p,s.ph,s.t);return np.interp(t*4*SR,np.arange(len(s.o)),s.o)/np.interp(t,s.t,s.e)
def bau(quellen,R,sek=1.7,breit=.12,ueb=2,seed=1):
    """Stücke echter Aufnahme zu einer nahtlosen Schleife aus ganzen Arbeitsspielen (vier Zündungen) verbinden."""
    je=SR*30/R;r=np.random.default_rng(seed);u=int(ueb*je);st=[(s,np.ceil(a),np.floor(b)) for s in quellen for a,b in s.bereich(R,breit)]
    if not st:raise SystemExit(f'keine Stelle für {R}')
    ziel=int(np.ceil(sek*R/120))*4;g=k=0;alt=None;folge=[];n=int(round(ziel*je));aus=np.zeros(n);gew=np.zeros(n);guete=[]
    while g<ziel:
        s,a,b=st[k%len(st)];k+=1;L=int(min((b-a-ueb)//4*4,32,ziel-g))
        if L<4:
            if k>200:raise SystemExit(f'zu kurz für {R}')
            continue
        kand=np.arange(a,b-L-ueb+1);kand=kand if len(kand)<16 else r.choice(kand,16,replace=False);best=None
        for p in kand:                                                      # Fortsetzung dort, wo die Welle am besten passt und noch nicht dran war
            y=s.winkel(p,L+ueb,je);c=0 if alt is None else (alt*y[:u]).sum()/np.sqrt((alt**2).sum()*(y[:u]**2).sum());m=c-.3*sum(max(0,L-abs(p-q)) for z,q in folge if z is s)/L
            if best is None or m>best[0]:best=(m,p,y,c)
        folge.append((s,best[1]));y=best[2];alt=y[-u:];guete.append(best[3]);h=np.ones(len(y));z=np.sin(np.linspace(0,np.pi/2,u))**2;h[:u]=z;h[-u:]=z[::-1];i=(int(round(g*je))+np.arange(len(y)))%n;np.add.at(aus,i,y*h);np.add.at(gew,i,h**2);g+=L
    aus/=np.sqrt(np.maximum(gew,.25));print(f'{R:5d}/min aus {"+".join(sorted({s.name for s,_,_ in st})):28s} {n/SR:.2f} s, {len(folge)} Stücke, Anschluss {np.mean(guete[1:]) if guete[1:] else 1:.2f}');return aus,je
def drehe(y,vor,je,jv):
    """Arbeitsspiel so ausrichten, dass benachbarte Drehzahlen zylindergleich laufen."""
    def spiel(x,j):k=int(len(x)/j/4);q=np.interp(np.arange(k*4*64)/64*j,np.arange(len(x)),x).reshape(k,256).mean(0);return q/np.linalg.norm(q)
    a,b=spiel(vor,jv),spiel(y,je);c=[(a*np.roll(b,-64*i)).sum() for i in range(4)];return np.roll(y,-int(round(np.argmax(c)*je)))
def terz(y):
    X=np.abs(np.fft.rfft(y))**2;f=np.fft.rfftfreq(len(y),1/SR);m=1000*2**(np.arange(-15,13)/3);return m,np.array([10*np.log10(X[(f>=c/2**(1/6))&(f<c*2**(1/6))].sum()/len(y)+1e-9) for c in m])
def filtern(y,m,db):
    f=np.fft.rfftfreq(len(y),1/SR);return np.fft.irfft(np.fft.rfft(y)*10**(np.interp(np.log(np.maximum(f,1)),np.log(m),db)/20),len(y))
def ziel(m,last):
    """Klangbild einer Aufnahme neben dem Auto: Bass bis 200 Hz, darüber gleichmäßig leiser."""
    return np.interp(np.log(m),np.log([31,45,63,200,400,1000,2000,4000,8000,16000]),[-14,-5,0,0,-4,-10,-16,-22,-31,-44])+(2.5 if last else -3)*np.clip(np.log2(m/500)/2,0,1)
def angleichen(y,last,anteil=.7,grenze=16):
    m,d=terz(y);w=np.hanning(11)[1:-1];g=lambda v:np.convolve(np.pad(v,4,'edge'),w/w.sum(),'valid');e=ziel(m,last)-10*np.log10(g(10**(d/10)));e-=e[(m>60)&(m<1500)].mean();return filtern(y,m,np.clip(anteil*g(e),-grenze,grenze))
def pegel(y):return y/np.sqrt((sosfiltfilt(butter(2,90,'high',fs=SR,output='sos'),np.tile(y,2))**2).mean())
Q={n:Spur(n) for n in STELLEN}
PLAN=[(870,1,['bmw']),(1450,1,['leer']),(2100,1,['zieh']),(2850,1,['zieh']),(3700,1,['voll3','voll4']),(4500,1,['voll3','voll4']),(5300,1,['voll4','voll3']),(6100,1,['voll4','voll3','hoch3']),(6900,1,['hoch3','hoch4','hoch2']),
      (870,0,['bmw']),(1450,0,['leer']),(2000,0,['zieh']),(2800,0,['schub1','schub2']),(3700,0,['schub1','schub2']),(4800,0,['schub1','schub2']),(6200,0,['schub1','schub2'])]
RATE=32000
if __name__=='__main__':
    os.makedirs(AUS,exist_ok=True);stuecke=[];pcm=[];vor=None;ab=0
    def ablegen(y,**k):
        global ab
        q=(np.clip(y,-1,1)*32767).round().astype('<i2');pcm.append(q);stuecke.append(dict(k,ab=ab,n=len(q)));ab+=len(q)
    for R,last,q in PLAN:
        y,je=bau([Q[n] for n in q],R,seed=R+last,breit=.16 if R>6000 or 'zieh' in q else .12)
        if R==870:                                                          # am Auspuff des 118i kaum Höhen: das Ticken im Motorraum kommt aus der zweiten Aufnahme dazu
            z,_=bau([Q['motor']],R,breit=.2,seed=3+last);f=np.fft.rfftfreq(len(z),1/SR);z=np.fft.irfft(np.fft.rfft(z)*np.clip((f-120)/200,0,1),len(z));y=pegel(angleichen(y,last))+.55*pegel(z);y=y[:len(z)]
        f=np.fft.rfftfreq(len(y),1/SR);X=np.fft.rfft(y);X[f<20]=0;y=np.fft.irfft(X,len(y));y=angleichen(y,last)
        if vor is not None and R>870:y=drehe(y,vor[0],je,vor[1])
        y=pegel(y);vor=(y,je);y=np.tanh(y*.30)/.30                          # Spitzen weich begrenzen
        n=int(round(len(y)*RATE/SR));X=np.fft.rfft(y);k=n//2+1;z=np.fft.irfft(X[:k] if k<=len(X) else X,n)*n/len(y);ablegen(z*.24,art='schleife',rpm=R,last=last)
        print('   ',R,last,'Spitze',np.abs(z*.24).max().round(2),'Bereich dB 60/250/1000/4000',np.interp([60,250,1000,4000],*terz(y)).round(0).tolist())
    # Anlasser und erster Zündstoß, am Stück aus der Aufnahme am Auspuff, dazu der Magnetschalter aus dem Innenraum
    def ausschnitt(n,a,b,auf,zu):y=lies(n)[int(a*SR):int(b*SR)].copy();i=int(auf*SR);o=int(zu*SR);y[:i]*=np.linspace(0,1,i);y[-o:]*=np.linspace(1,0,o)**2;return y
    a=pegel(angleichen(ausschnitt('433584_5618682',1.165,2.03,.03,.02),1,.8,24));b=ausschnitt('362942_6598647',8.985,9.50,.004,.2);b=pegel(filtern(b,np.array([20,90,180,8000,16000]),[-40,-12,0,0,-6]));a[:len(b)]+=.8*b[:len(a)]
    z=pegel(angleichen(ausschnitt('433584_5618682',2.0,2.42,.004,.25),1))
    for art,y,g in(('anlasser',a,.17),('zuendung',z,.24)):y=resample_poly(np.tanh(y*.3)/.3,320,441);ablegen(y*g,art=art);print(art,len(y)/RATE,np.abs(y*g).max().round(2))
    p=np.concatenate(pcm)
    with wave.open(AUS+'/motor.wav','wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(RATE);w.writeframes(p.tobytes())
    json.dump(dict(rate=RATE,stuecke=stuecke),open(AUS+'/motor.json','w'),separators=(',',':'));print(len(p)*2/1e6,'MB')
