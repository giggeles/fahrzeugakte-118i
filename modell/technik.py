"""Technik für die Durchsicht: Motor, Getriebe, Abgasanlage, NOx-Sensor, Batterie, Lenkradverriegelung, Combox."""
from hilfen import *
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
