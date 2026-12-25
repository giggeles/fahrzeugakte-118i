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
        elif s.path.endswith('.wav.json'):
            b=json.dumps({'wav':base64.b64encode(open(APP+'/ton/motor.wav','rb').read()).decode()}).encode();s.send_response(200);s.send_header('Content-Length',str(len(b)));s.end_headers();s.wfile.write(b)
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
        # Tanken: zweite volle Tankung ergibt den Verbrauch
        def tanke(datum,km,l,preis=None,summe=None):
            g.click('#s-tanken .kopf button');g.fill('#f-date',datum);g.fill('#f-km',km);g.fill('#f-liters',l)
            if preis:g.fill('#f-price',preis)
            if summe:g.fill('#f-total',summe)
        def ok():g.click('#fOk');g.wait_for_timeout(350)
        g.click('#reiter a[href="#tanken"]');tanke('2027-01-02','129.400','40,5');ok();pruefe('Literpreis' in g.inner_text('#fFehler'),'Tankung ohne Preis abgelehnt');g.fill('#f-price','1,799');ok();pruefe('72,86' in g.inner_text('#tankListe'),'Gesamtpreis ergänzt')
        tanke('2027-01-20','129.950','41,8',summe='75,20');h=g.inner_text('#fHilfe');pruefe('7,6 l auf 100 km' in h and '550 km' in h,'Rechnet beim Tippen: '+h);bild('tankdialog');ok();pruefe('7,6' in g.inner_text('#tankZahlen'),'Verbrauch: '+g.inner_text('#tankZahlen').replace('\n',' '))
        for d,k,l,p_ in [('2027-02-05','130.480','42,1','1,769'),('2027-02-24','131.090','44,0','1,819'),('2027-03-12','131.600','39,9','1,789')]:tanke(d,k,l,p_);ok()
        g.wait_for_timeout(200);bild('tanken');pruefe(g.locator('#tankKurve circle').count()==4,'Verbrauchskurve');g.click('[data-kurve=preis]');pruefe(g.locator('#tankKurve circle').count()==5,'Preiskurve');pruefe(breit(),'kein Querscrollen, Tanken')
        # CSV-Import: Spalten erkannt, Doppelte erkannt, Rückgängig, ohne km-Stand
        n=g.locator('#tankListe li').count();g.click('#csvAuf');bild('csv-start');csv='Datum;Tachostand;Liter;Preis/l;Gesamt;Tankstelle\n05.11.2026;127.400;40,10;1,749;70,13;Müller <i>\n21.11.2026;128.010;43,20;1,769;76,42;Jet\n12.12.2026;;30,00;1,70;51,00;Aral\n02.01.2027;129.400;40,50;1,799;72,86;Doppelt\nSumme;;;;270,41;\n'
        g.set_input_files('#csvDatei',dict(name='tanken.csv',mimeType='text/csv',buffer=csv.encode('cp1252')));g.wait_for_timeout(300);bild('csv');h=g.inner_text('#csvDialog');pruefe('3 Tankungen importieren' in h and 'Schon im Tankbuch' in h and 'Müller <i>' in h and '5 Zeilen' in h,'CSV-Vorschau');pruefe(breit() and g.evaluate("(d=>d.scrollWidth<=d.clientWidth)(document.getElementById('csvDialog'))"),'kein Querscrollen, CSV')
        g.click('#csvMehr summary');bild('csv-spalten');g.select_option('[data-feld=date]','');pruefe(g.locator('#csvOk').is_disabled(),'Ohne Datum kein Import');g.select_option('[data-feld=date]','0');g.click('#csvOk');g.wait_for_timeout(600);pruefe(g.locator('#tankListe li').count()==n+3,'CSV importiert');bild('csv-fertig')
        g.click('#tankListe li:has-text("Aral") button');g.fill('#f-note','geprüft');ok();pruefe('geprüft' in g.inner_text('#tankListe'),'Import ohne km-Stand bearbeiten')
        g.click('#csvAuf');g.fill('#csvFeld',csv);g.wait_for_timeout(200);pruefe(g.locator('#csvOk').is_disabled(),'Zweiter Import findet nichts Neues');g.click('#csvZu')
        g.click('#csvAuf');g.fill('#csvFeld','Datum,Betrag\n2026-10-01,55.20\n2026-10-15,48.10');g.click('#csvOk');g.wait_for_timeout(400);pruefe(g.locator('#tankListe li').count()==n+5,'Nur Datum und Betrag');g.click('#hZurueck');g.wait_for_timeout(400);pruefe(g.locator('#tankListe li').count()==n+3,'Import rückgängig')
        for _ in range(3):g.click('#tankListe li:has-text("%s") button'%['Müller','Jet','Aral'][_]);g.click('#fWeg');g.wait_for_timeout(250)
        # Wunschzettel: Link, Suche, Kauf
        g.click('#reiter a[href="#wuensche"]');g.fill('#linkFeld','https://www.kleinanzeigen.de/s-anzeige/bmw-e87-styling-felgen-17-zoll/2712345678-223-1234?utm_source=x');g.click('#linkForm button');pruefe('BMW E87' in g.input_value('#f-title'),'Titel aus dem Link: '+g.input_value('#f-title'));g.fill('#f-price','1.250');g.select_option('#f-type','Umbau');ok()
        pruefe('Kleinanzeigen öffnen' in g.inner_text('#wunschListe') and '1.250,00' in g.inner_text('#wunschListe'),'Wunsch mit Laden und Preis');g.click('#wunschListe [data-suche]');pruefe(g.locator('#suchZiele a').count()==4 and 'ebay.de/sch' in g.locator('#suchZiele a').first.get_attribute('href'),'Suche bei Shops');bild('wuensche');pruefe(breit(),'kein Querscrollen, Wünsche')
        g.click('#wunschListe [data-gekauft]');pruefe(g.input_value('#f-type')=='Umbau' and g.input_value('#f-cost')=='1250','Kauf vorausgefüllt');ok();pruefe(g.locator('#wunschListe li').count()==0 and g.locator('#wunschFertig li').count()==1,'Wunsch ist gekauft')
        # Kosten bündeln Logbuch und Sprit
        g.click('#reiter a[href="#kosten"]');k=g.inner_text('#kostenGruppen');pruefe('Umbau' in k and 'Sprit' in k,'Kostengruppen: '+k.replace('\n',' '));bild('kosten');g.click('[data-gruppe=Umbau]');pruefe(g.locator('#kostenListe li').count()==1,'Gruppe filtert');pruefe(breit(),'kein Querscrollen, Kosten')
        # Termine
        g.click('#reiter a[href="#punkte"]');g.click('#unter-reiter a[href="#termine"]');g.locator('#terminVorschlag button',has_text='Ölwechsel').click();g.fill('#f-due','2026-01-10');ok();pruefe('überfällig' in g.inner_text('#terminListe'),'Termin überfällig');bild('termine')
        g.click('#terminListe [data-erledigt]');g.fill('#f-km','131.700');g.fill('#f-cost','89,90');ok();t=g.inner_text('#terminListe');pruefe('überfällig' not in t and 'alle 12 Monate' in t,'Nächster Termin berechnet: '+t.replace('\n',' '));pruefe(breit(),'kein Querscrollen, Termine')
        # Fehlerspeicher
        g.click('#unter-reiter a[href="#fehler"]');vor=g.locator('#fehlerListe li').count();g.click('#s-fehler .kopf button');g.fill('#f-date','2027-03-20');g.fill('#f-text','2AF4 Stickoxidsensor elektrisch\n30E9 Lambdasonde vor Kat');pruefe('2AF4, 30E9' in g.inner_text('#fHilfe'),'Codes erkannt');ok();t=g.inner_text('#fehlerListe');pruefe('30E9' in t and (vor==0 or ('Neu' in t and 'Weg' in t and 'Weiter da' in t)),'Fehlerverlauf');bild('fehler');pruefe(breit(),'kein Querscrollen, Fehler')
        # Mängelliste
        g.click('#reiter a[href="#auto"]');g.click('#mappe');t=g.inner_text('#mappeText');pruefe('Offene Mängel' in t and '30E9' in t and 'Einschätzung' not in t,'Mängelliste');bild('mappe')
        if not mock:
            with g.expect_download() as dl:g.click('#mappePdf')
            dl.value.save_as(f'{AUS}/mappe.pdf');pruefe(open(f'{AUS}/mappe.pdf','rb').read(5)==b'%PDF-','PDF gespeichert')
        g.click('#mappeZu');g.evaluate('scrollTo(0,0)');g.wait_for_timeout(300);bild('auto2')
        g.click('#reiter a[href="#punkte"]');g.click('#unter-reiter a[href="#logbuch"]');g.click('#neuEintrag2');g.fill('#f-title','Ölwechsel');g.fill('#f-cost','60');g.click('#fOk');g.wait_for_timeout(300);pruefe('Ölwechsel' in g.inner_text('#logbuch'),'Eintrag anlegen: '+g.inner_text('#summe'));g.fill('#suche','kupplung');g.wait_for_timeout(100);pruefe('Ölwechsel' not in g.inner_text('#logbuch'),'Suche');g.fill('#suche','');g.wait_for_timeout(100);bild('logbuch');pruefe(breit(),'kein Querscrollen, Logbuch')
        # Fahren
        zustand=lambda:g.evaluate("[document.querySelector('#gang').textContent,...[...document.querySelectorAll('#uhren .wert')].map(x=>+x.textContent)]")
        g.click('#reiter a[href="#auto"]');g.click('#zumFahren');g.wait_for_timeout(1500);bild('fahren0');mucken=name!='desktop'
        g.click('#zuendung')
        try:
            g.wait_for_function("/noch mal starten|läuft/i.test(document.querySelector('#funk').textContent)",timeout=25000);t=g.inner_text('#funk');pruefe(('neulich' in t),'Erster Start scheitert: '+t)
            if 'neulich' in t:g.click('#zuendung');g.wait_for_function("/läuft/i.test(document.querySelector('#funk').textContent)",timeout=25000)
            r=g.locator('#gas').bounding_box();g.mouse.move(r['x']+r['width']/2,r['y']+12);g.mouse.down();g.wait_for_function("+document.querySelector('#tacho .wert').textContent>45",timeout=40000);bild('fahren');pruefe(True,'Fährt: '+str(zustand()));g.mouse.up()
            pruefe(g.evaluate("performance.getEntriesByType('resource').some(r=>/ton.motor.wav/.test(r.name)&&r.responseStatus===200)&&!/nicht laden/.test(document.querySelector('#funk').textContent)"),'Motorton geladen')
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
