import re
def tok(d): return re.findall(r'[MCLZmclz]|-?\d*\.?\d+(?:e-?\d+)?',d)
def segs(d):
    """lista de segmentos absolutos: ('M',x,y) / ('C',x1,y1,x2,y2,x,y) / ('L',x,y) / ('Z',)"""
    t=tok(d); i=0; out=[]; cx=cy=0; cmd=None; sx=sy=0
    while i<len(t):
        if re.match(r'[A-Za-z]',t[i]): cmd=t[i]; i+=1
        if cmd in 'Zz': out.append(('Z',)); cx,cy=sx,sy; continue
        n={'M':2,'L':2,'C':6}[cmd.upper()]
        v=[float(x) for x in t[i:i+n]]; i+=n
        if cmd.islower(): v=[v[j]+(cx if j%2==0 else cy) for j in range(n)]
        if cmd.upper()=='M':
            out.append(('M',*v)); cx,cy=v; sx,sy=v; cmd='l' if cmd=='m' else 'L'
        elif cmd.upper()=='L': out.append(('L',*v)); cx,cy=v
        else: out.append(('C',*v)); cx,cy=v[4],v[5]
    return out
