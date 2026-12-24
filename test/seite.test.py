"""Prüft die Seite im echten Chrome: python3 test/seite.test.py [Bildordner]
Einmal mit nachgebauter Artefakt-Datenbank, einmal ohne (Browser-Speicher)."""
import base64,http.server,json,os,sys,threading
from concurrent.futures import ThreadPoolExecutor
from playwright.sync_api import sync_playwright
HIER=os.path.dirname(os.path.abspath(__file__));APP=os.path.join(HIER,'..','app');AUS=sys.argv[1] if len(sys.argv)>1 else '/tmp'
SAAT=json.load(open(os.environ['SAAT'])) if os.environ.get('SAAT') else {
 'car/main':{'warranty':'2027-04-01','plate':'M X 118','year':'2011','engine':'N43B20, 105 kW'},
 'issues/start':{'order':1,'status':'Offen','title':'Motor ging aus','codes':'2AF4 Sensor','text':'Beispieltext','next':'Auslesen','spot':'Motorraum'},
 'issues/nox':{'order':2,'status':'Offen','title':'NOx-Sensor','codes':'2AF4 a, 2AF2 b','text':'Beispiel','next':'Prüfen','spot':'Unterboden'},
 'issues/combox':{'order':3,'status':'Beobachten','title':'Combox','text':'Beispiel','spot':'Innenraum'},
 'entries/a':{'type':'Reparatur','date':'2026-08-11','at':1,'title':'Kupplung','km':129000,'cost':900,'text':'Beispiel'}}
MOCK="""(()=>{const D=%s,L=[];const doc=p=>({id:p.split('/')[1],exists:p in D,data:()=>D[p]});
const fire=()=>L.forEach(f=>f());window.__D=D;window.claude={use:async n=>({collection:k=>({onSnapshot(f){const g=()=>f({docs:Object.keys(D).filter(p=>p.startsWith(k+'/')).map(doc)});L.push(g);setTimeout(g,30)}}),
doc:p=>({onSnapshot(f){const g=()=>f(doc(p));L.push(g);setTimeout(g,30)},async set(v){D[p]=JSON.parse(JSON.stringify(v));fire()},async delete(){delete D[p];fire()}})})}})()"""%json.dumps(SAAT)
class S(http.server.SimpleHTTPRequestHandler):
    extensions_map={**http.server.SimpleHTTPRequestHandler.extensions_map,'.js':'text/javascript','.webmanifest':'application/manifest+json'}
    def __init__(s,*a):super().__init__(*a,directory=APP)
    def do_GET(s):
        if s.path.endswith('.glb.json'):  # Fassung fuer das Artefakt
            b=json.dumps({'glb':base64.b64encode(open(APP+'/modell/118i.glb','rb').read()).decode()}).encode();s.send_response(200);s.send_header('Content-Length',str(len(b)));s.end_headers();s.wfile.write(b)
        else:super().do_GET()
    def log_message(s,*a):pass
sv=http.server.ThreadingHTTPServer(('127.0.0.1',0),S);threading.Thread(target=sv.serve_forever,daemon=True).start();URL=f'http://127.0.0.1:{sv.server_address[1]}/index.html'
def lauf(fall):
    name,b,h,thema,mock,handy=fall;P=[]
    def pruefe(ok,was):P.append(('ok   ' if ok else 'FEHLT')+' '+was)
    with sync_playwright() as p:
        br=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'])
        cx=br.new_context(viewport=dict(width=b,height=h),color_scheme=thema,has_touch=handy,is_mobile=handy,reduced_motion='reduce' if name=='ruhig' else 'no-preference');g=cx.new_page();fehler=[]
        g.on('pageerror',lambda e:fehler.append(str(e)[:300]));g.on('console',lambda m:fehler.append(m.text[:300]) if m.type=='error' else 0);g.set_default_timeout(20000)
        if mock:g.add_init_script(MOCK)
        g.goto(URL);g.wait_for_selector('#laden.fertig',state='attached',timeout=50000);g.wait_for_timeout(2500);bild=lambda n:g.screenshot(path=f'{AUS}/{name}-{n}.png');bild('auto')
        breit=lambda:g.evaluate('document.documentElement.scrollWidth')<=b;pruefe(breit(),'kein Querscrollen, Auto')
        if mock:
            pruefe(g.inner_text('#km')!='–','Kilometer '+g.inner_text('#km'));pruefe(g.inner_text('#tage').isdigit(),'Tage '+g.inner_text('#tage'))
            g.locator('#naechstes a').nth(1).click();g.wait_for_timeout(1800);pruefe(g.locator('.punkt article').count()==1,'Punkt offen aus der Übersicht');bild('punkte');pruefe(breit(),'kein Querscrollen, Punkte')
            n=g.locator('#marken button').count();g.locator('#stand').select_option('Erledigt');g.wait_for_timeout(400);pruefe(g.locator('#marken button').count()<n or g.locator('.punkt.zu').count()>0,'Status ändern')
            g.click('#neuPunkt');g.fill('#f-title','Bremse quietscht <b>');g.select_option('#f-spot','Räder und Bremsen');g.wait_for_timeout(200);bild('dialog');g.click('#fOk');g.wait_for_timeout(500);pruefe('Bremse quietscht <b>' in g.inner_text('#punkte'),'Punkt anlegen, Text sicher');pruefe(g.locator('[data-teil=raeder]').count()==1,'Marke am Rad')
            g.click('#pAendern');g.click('#fWeg');g.wait_for_timeout(300);pruefe('Bremse quietscht' not in g.inner_text('#punkte'),'Löschen');g.click('#hZurueck');g.wait_for_timeout(300);pruefe('Bremse quietscht' in g.inner_text('#punkte'),'Rückgängig')
        else:
            pruefe('nur in diesem Browser' in g.inner_text('#ort'),'Hinweis Browser-Speicher')
            g.evaluate("localStorage.setItem('x','1')");g.click('#sichern');g.fill('#siText','kaputt');g.click('#siLesen');pruefe('keine gültige' in g.inner_text('#siFehler'),'Falsche Sicherung abgelehnt');g.fill('#siText',json.dumps(SAAT));g.click('#siLesen');g.wait_for_timeout(500);pruefe(g.inner_text('#tage').isdigit(),'Sicherung einspielen');g.reload();g.wait_for_timeout(1500);pruefe(g.inner_text('#tage').isdigit(),'Daten nach Neuladen da')
        g.click('#reiter a[href="#logbuch"]');g.click('#neuEintrag2');g.fill('#f-title','Ölwechsel');g.fill('#f-cost','60');g.click('#fOk');g.wait_for_timeout(300);pruefe('Ölwechsel' in g.inner_text('#logbuch'),'Eintrag anlegen: '+g.inner_text('#summe'));g.fill('#suche','kupplung');g.wait_for_timeout(100);pruefe('Ölwechsel' not in g.inner_text('#logbuch'),'Suche');g.fill('#suche','');g.wait_for_timeout(100);bild('logbuch');pruefe(breit(),'kein Querscrollen, Logbuch')
        # Fahren
        zustand=lambda:g.evaluate("[document.querySelector('#gang').textContent,...[...document.querySelectorAll('#uhren .wert')].map(x=>+x.textContent)]")
        g.click('#reiter a[href="#fahren"]');g.wait_for_timeout(1500);bild('fahren0');mucken=name!='desktop'
        g.click('#zuendung')
        try:
            g.wait_for_function("/noch mal starten|läuft/i.test(document.querySelector('#funk').textContent)",timeout=25000);t=g.inner_text('#funk');pruefe(('neulich' in t),'Erster Start scheitert: '+t)
            if 'neulich' in t:g.click('#zuendung');g.wait_for_function("/läuft/i.test(document.querySelector('#funk').textContent)",timeout=25000)
            r=g.locator('#gas').bounding_box();g.mouse.move(r['x']+r['width']/2,r['y']+12);g.mouse.down();g.wait_for_function("+document.querySelector('#tacho .wert').textContent>45",timeout=40000);bild('fahren');pruefe(True,'Fährt: '+str(zustand()));g.mouse.up()
            r=g.locator('#bremse').bounding_box();g.mouse.move(r['x']+r['width']/2,r['y']+8);g.mouse.down();g.wait_for_function("+document.querySelector('#tacho .wert').textContent<2",timeout=40000);g.mouse.up();pruefe(True,'Bremst bis zum Stand')
            g.click('#schaltHand');pruefe(g.is_visible('#hoch'),'Handschaltung zeigt Tasten');g.click('#kamera');pruefe(g.inner_text('#kamera')=='Seite','Kamera wechselt');g.click('#ton');pruefe(g.inner_text('#ton')=='Ton aus','Ton aus')
        except Exception as e:pruefe(False,'Fahren: '+str(e)[:200]+str(zustand()))
        pruefe(breit(),'kein Querscrollen, Fahren')
        klein=g.evaluate("[...document.querySelectorAll('button,a,input,select')].filter(e=>e.offsetParent&&e.getBoundingClientRect().height>0&&e.getBoundingClientRect().height<43&&!e.closest('p')).map(e=>e.id||e.textContent)");pruefe(not klein,'Tippflächen ab 44 px '+str(klein))
        g.click('#ende');g.wait_for_timeout(1200);pruefe(g.evaluate("!document.body.classList.contains('faehrt')"),'Beenden')
        fehler=[f for f in fehler if '404' not in f];pruefe(not fehler,'keine Skriptfehler '+str(fehler[:3]));br.close()
    return name,P
F=[('desktop',1280,800,'light',True,False),('handy',390,844,'dark',True,True),('allein',390,700,'light',False,True)]
if __name__=='__main__':
    nur=os.environ.get('NUR');F=[f for f in F if not nur or f[0] in nur.split(',')]
    with ThreadPoolExecutor(3) as ex:R=list(ex.map(lauf,F))
    for n,P in R:print('\n'+n,*P,sep='\n  ')
    sys.exit(any('FEHLT' in x for _,P in R for x in P))
