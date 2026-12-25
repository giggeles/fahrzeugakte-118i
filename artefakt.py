"""Stellt die Dateien für das Artefakt auf claude.ai zusammen: python3 artefakt.py zielordner
Dort gibt es keine Service Worker und keine .glb-Dateien. Modell und Ton liegen deshalb als Base64 in JSON."""
import base64,json,os,shutil,sys
hier=os.path.dirname(os.path.abspath(__file__));ziel=sys.argv[1]
if os.path.exists(ziel):sys.exit('Zielordner gibt es schon: '+ziel)
shutil.copytree(hier+'/app',ziel,ignore=shutil.ignore_patterns('sw.js','manifest.webmanifest','*.glb','*.wav'))
with open(hier+'/app/modell/118i.glb','rb') as f,open(ziel+'/modell/118i.glb.json','w') as g:json.dump({'glb':base64.b64encode(f.read()).decode()},g)
with open(hier+'/app/ton/motor.wav','rb') as f,open(ziel+'/ton/motor.wav.json','w') as g:json.dump({'wav':base64.b64encode(f.read()).decode()},g)
print(ziel)
