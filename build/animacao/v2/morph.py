import sys,re,math,json; import os; AQUI=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,os.path.join(AQUI,'..'))
from parse import segs
A=0.095511; E=-30.564516; F=2026.742871
C0=(1000.0,1000.0)
def bez(s,t):
    x0,y0,x1,y1,x2,y2,x3,y3=s; u=1-t
    return (u**3*x0+3*u*u*t*x1+3*u*t*t*x2+t**3*x3, u**3*y0+3*u*u*t*y1+3*u*t*t*y2+t**3*y3)
def contorno(n):
    s=open(os.path.join(AQUI,f'quadro_{n}.svg')).read(); d=re.findall(r'<path d="([^"]+)"',s)[1]
    pts=[]; px=py=sx=sy=0
    for g in segs(d):
        if g[0]=='M': px,py=g[1],g[2]; sx,sy=px,py
        elif g[0]=='C':
            c=(px,py)+g[1:]
            for k in range(40): pts.append(bez(c,k/40))
            px,py=g[5],g[6]
        elif g[0]=='L': pts.append((px,py)); px,py=g[1],g[2]
        elif g[0]=='Z': pts.append((px,py))
    pts=[(A*x+E,-A*y+F) for x,y in pts]
    # sentido horário consistente
    area=sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(pts,pts[1:]+pts[:1]))
    if area<0: pts=pts[::-1]
    return pts
def ang(p): return math.atan2(p[1]-C0[1],p[0]-C0[0])
def dist(p): return math.hypot(p[0]-C0[0],p[1]-C0[1])
def corta_diagonais(pts):
    """índices onde o contorno cruza as diagonais (no corpo, perto do centro)"""
    idx=[]
    for alvo in (-3*math.pi/4,-math.pi/4,math.pi/4,3*math.pi/4):
        best=None
        for i,p in enumerate(pts):
            da=abs((ang(p)-alvo+math.pi)%(2*math.pi)-math.pi)
            if da<0.03 and dist(p)<400:
                if best is None or dist(p)<dist(pts[best]): best=i
        idx.append(best)
    return idx
def reamostra(pl,N):
    L=[0]
    for a,b in zip(pl,pl[1:]): L.append(L[-1]+math.hypot(b[0]-a[0],b[1]-a[1]))
    out=[];j=0
    for i in range(N):
        d=L[-1]*i/(N-1)
        while j<len(L)-2 and L[j+1]<d: j+=1
        f=(d-L[j])/max(L[j+1]-L[j],1e-9)
        out.append((pl[j][0]+(pl[j+1][0]-pl[j][0])*f,pl[j][1]+(pl[j+1][1]-pl[j][1])*f))
    return out
RB=245
def partes(pts):
    idx=corta_diagonais(pts)
    o=sorted(range(4),key=lambda k:idx[k])
    # roda para começar na primeira diagonal (ângulo -135°)
    i0=idx[0]; P=pts[i0:]+pts[:i0]; n=len(pts)
    cortes=[(idx[k]-i0)%n for k in range(4)]+[n]
    pecas=[]
    for k in range(4):
        pc=P[cortes[k]:cortes[k+1]+1] if k<3 else P[cortes[3]:]+[P[0]]
        far=[i for i,p in enumerate(pc) if dist(p)>RB]
        a,b=far[0],far[-1]
        tip=max(range(a,b+1),key=lambda i:dist(pc[i]))
        pecas.append([reamostra(pc[:a+1],12),reamostra(pc[a:tip+1],110),reamostra(pc[tip:b+1],110),reamostra(pc[b:],12)])
    return pecas
def junta(pecas):
    out=[]
    for pc in pecas:
        for part in pc: out.extend(part[:-1])
    return out
Q={n:partes(contorno(n)) for n in (1,2,3,4)}
J={n:junta(Q[n]) for n in Q}
print({n:len(J[n]) for n in J}, [corta_diagonais(contorno(n)) for n in (1,2,3,4)])
json.dump({str(n):[[round(x,1),round(y,1)] for x,y in J[n]] for n in J},open(os.path.join(AQUI,'pontos.json'),'w'))
