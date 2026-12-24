"""App-Symbol: 118i über drei M-Streifen."""
import io,os
from PIL import Image,ImageDraw,ImageFont
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
A=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','app')
f=TTFont(A+'/vendor/archivo.woff2');f.flavor=None;f=instantiateVariableFont(f,{'wght':800,'wdth':112});ttf=io.BytesIO();f.save(ttf);ttf.seek(0)
S=2048;im=Image.new('RGB',(S,S),'#000');d=ImageDraw.Draw(im)
for i,c in enumerate(('#81c4ff','#16588e','#e7222e')):
    x=424+i*400;d.polygon([(x+90,1200),(x+490,1200),(x+400,1540),(x,1540)],fill=c)
ft=ImageFont.truetype(ttf,640);b=d.textbbox((0,0),'118i',font=ft);d.text(((S-b[2]-b[0])/2,1060-b[3]),'118i',font=ft,fill='#fff')
for s in(192,512):im.resize((s,s),Image.LANCZOS).save(f'{A}/bilder/symbol-{s}.png')
