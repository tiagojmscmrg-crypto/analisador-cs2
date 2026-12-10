import sys,re,math; import os; AQUI=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,AQUI)
from parse import segs
P={}
for n in range(1,14):
    s=open(os.path.join(AQUI,f'quadro_{n:02d}.svg')).read(); d=re.findall(r'<path d="([^"]+)"',s)[-1]
    sg=segs(d)
    # lista cíclica de curvas: (x0,y0,x1,y1,x2,y2,x3,y3)
    cur=[]; px=py=None
    for g in sg:
        if g[0]=='M': px,py=g[1],g[2]; sx,sy=px,py
        elif g[0]=='C': cur.append((px,py)+g[1:]); px,py=g[5],g[6]
        elif g[0]=='L': cur.append((px,py,px,py,g[1],g[2],g[1],g[2])); px,py=g[1],g[2]
        elif g[0]=='Z':
            if abs(px-sx)>1 or abs(py-sy)>1: cur.append((px,py,px,py,sx,sy,sx,sy))
    P[n]=cur
def peq(a,b,tol=1.5): return all(abs(x-y)<tol for x,y in zip(a,b))
def rot(c,pt):
    for i,s in enumerate(c):
        if abs(s[0]-pt[0])<1.5 and abs(s[1]-pt[1])<1.5: return c[i:]+c[:i]
    return None
GRUPOS={'cima':[1,2,3,4,5],'direita':[1,6,7,8],'baixo':[1,9,10],'esquerda':[1,11,12,13]}
def regiao(frames):
    """gira todos para um ponto comum e acha prefixo/sufixo comuns a todos"""
    for s in P[1]:
        pt=s[:2]; R=[rot(P[n],pt) for n in frames]
        if any(r is None for r in R): continue
        pre=0
        while all(pre<len(r) for r in R) and all(peq(R[0][pre],r[pre]) for r in R): pre+=1
        suf=0
        while all(suf<len(r)-pre for r in R) and all(peq(R[0][-1-suf],r[-1-suf]) for r in R): suf+=1
        if pre+suf>=len(P[1])-60: return R,pre,suf
    raise SystemExit('sem região comum')
def bez(s,t):
    x0,y0,x1,y1,x2,y2,x3,y3=s; u=1-t
    return (u**3*x0+3*u*u*t*x1+3*u*t*t*x2+t**3*x3, u**3*y0+3*u*u*t*y1+3*u*t*t*y2+t**3*y3)
def amostra(curvas,N):
    pts=[]
    for s in curvas:
        for k in range(24): pts.append(bez(s,k/24))
    pts.append(curvas[-1][6:8])
    L=[0]
    for a,b in zip(pts,pts[1:]): L.append(L[-1]+math.hypot(b[0]-a[0],b[1]-a[1]))
    out=[]; j=0
    for i in range(N):
        d=L[-1]*i/(N-1)
        while j<len(L)-2 and L[j+1]<d: j+=1
        f=(d-L[j])/max(L[j+1]-L[j],1e-9)
        out.append((pts[j][0]+(pts[j+1][0]-pts[j][0])*f, pts[j][1]+(pts[j+1][1]-pts[j][1])*f))
    return out
T=(0.023687,0.42,510.632232)  # x' = a*x + e ; y' = -a*y + f
def tx(p): return (T[0]*p[0]+T[1], -T[0]*p[1]+T[2])
def fmt(v): return f'{v:.1f}'.rstrip('0').rstrip('.')
def cpath(curvas, fechar=True):
    p0=tx(curvas[0][:2]); s='M'+fmt(p0[0])+','+fmt(p0[1])
    for c in curvas:
        a,b,e=tx(c[2:4]),tx(c[4:6]),tx(c[6:8]); s+='C'+' '.join(fmt(v) for v in (*a,*b,*e))
    return s+('Z' if fechar else '')
def lpath(pts):
    pts=[tx(p) for p in pts]
    return 'M'+' '.join(fmt(x)+','+fmt(y) for x,y in pts)+'Z'
N=90
saida={}
for nome,fr in GRUPOS.items():
    R,pre,suf=regiao(fr)
    base=R[0][:pre]+R[0][len(R[0])-suf:]  # contorno sem o braço; a corda fecha
    # base fechada: sufixo + prefixo (sufixo termina onde o prefixo começa)
    base_c=R[0][len(R[0])-suf:]+R[0][:pre]
    meios=[r[pre:len(r)-suf] for r in R]
    # braço: o trecho do meio + corda de volta (mesma corda da base)
    bracos=[lpath(amostra(m,N)) for m in meios]
    saida[nome]=dict(base=cpath(base_c),bracos=bracos,frames=fr)
    print(nome,'pre',pre,'suf',suf,'meio',[len(m) for m in meios])
import json; json.dump(saida,open(os.path.join(AQUI,'partes.json'),'w'))
