import os
AQUI = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(AQUI, '..', '..', '..', 'web')
import json
J=json.load(open(os.path.join(AQUI,'pontos.json')))
def catmull(pts):
    n=len(pts); s=f'M{pts[0][0]:.0f},{pts[0][1]:.0f}'
    for i in range(n):
        p0,p1,p2,p3=pts[i-1],pts[i],pts[(i+1)%n],pts[(i+2)%n]
        c1=(p1[0]+(p2[0]-p0[0])/6,p1[1]+(p2[1]-p0[1])/6); c2=(p2[0]-(p3[0]-p1[0])/6,p2[1]-(p3[1]-p1[1])/6)
        s+=f'C{c1[0]:.0f},{c1[1]:.0f} {c2[0]:.0f},{c2[1]:.0f} {p2[0]:.0f},{p2[1]:.0f}'
    return s+'Z'
D={k:catmull(v) for k,v in J.items()}
Y='#E6DF45'; BG='#15161A'; RED='#F03A3A'
DUR=2.0
BGP='M1900,0C1955.2,0 2000,44.8 2000,100L2000,1900C2000,1955.2 1955.2,2000 1900,2000L100,2000C44.8,2000 0,1955.2 0,1900L0,100C0,44.8 44.8,0 100,0Z'
def svg(fundo=True, vb='0 0 2000 2000', tam=512):
    vals=';'.join(D[k] for k in ('1','2','3','4','1'))
    f=f'<path d="{BGP}" fill="{BG}"/>' if fundo else ''
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" width="{tam}" height="{tam}" role="img" aria-label="Carregando">{f}'
            f'<path d="{D["1"]}" fill="{Y}"><animate attributeName="d" dur="{DUR}s" repeatCount="indefinite" calcMode="spline" keyTimes="0;0.25;0.5;0.75;1" keySplines="0.45 0 0.55 1;0.45 0 0.55 1;0.45 0 0.55 1;0.45 0 0.55 1" values="{vals}"/></path>'
            f'<circle cx="1000" cy="1000" r="149.2" fill="{BG}"/><circle cx="1000" cy="1000" r="85.3" fill="{RED}"/></svg>')
open(os.path.join(WEB,'carregando.svg'),'w').write(svg())
open(os.path.join(WEB,'carregando_neuronio.svg'),'w').write(svg(False,'180 180 1640 1640',128))
import os; print({n:os.path.getsize(os.path.join(WEB,n)) for n in ('carregando.svg','carregando_neuronio.svg')})
