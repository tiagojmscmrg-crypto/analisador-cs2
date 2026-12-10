import os
AQUI = os.path.dirname(os.path.abspath(__file__))
import json
D=json.load(open(os.path.join(AQUI,'partes.json')))
Y='#E6DF45'; BG='#15161A'; RED='#F03A3A'
ORDEM=['cima','direita','baixo','esquerda']
seq={k:list(range(len(D[k]['bracos'])))+list(range(len(D[k]['bracos'])-2,-1,-1)) for k in ORDEM}
passos={k:len(seq[k])-1 for k in ORDEM}
TOTAL=sum(passos.values()); DUR=TOTAL*0.17
def svg(fundo=True, vb='0 0 512 512', tam=512):
    partes=[]; t0=0
    for k in ORDEM:
        a=t0/TOTAL; b=(t0+passos[k])/TOTAL
        vals=[D[k]['bracos'][i] for i in seq[k]]
        # braço parado (cheio) fora da janela; movimento dentro dela
        kt=[0]+[a+(b-a)*i/passos[k] for i in range(passos[k]+1)]+[1]
        vv=[vals[0]]+vals+[vals[-1]]
        # remove tempos repetidos nas bordas
        KT=[];VV=[]
        for x,v in zip(kt,vv):
            if KT and abs(x-KT[-1])<1e-9: VV[-1]=v; continue
            KT.append(x);VV.append(v)
        spl=';'.join('0.45 0 0.55 1' for _ in range(len(KT)-1))
        # visível só na janela deste braço (o primeiro também antes de começar: começa cheio)
        vis_kt=['0']; vis_v=['visible' if t0==0 else 'hidden']
        if t0>0: vis_kt.append(f'{a:.5f}'); vis_v.append('visible')
        if b<1: vis_kt.append(f'{b:.5f}'); vis_v.append('hidden')
        partes.append(f'<g visibility="{"visible" if t0==0 else "hidden"}"><animate attributeName="visibility" dur="{DUR:.2f}s" repeatCount="indefinite" calcMode="discrete" keyTimes="{";".join(vis_kt)}" values="{";".join(vis_v)}"/>'
                      f'<path d="{D[k]["base"]}"/>'
                      f'<path d="{vals[0]}" stroke="{Y}" stroke-width="0.8" stroke-linejoin="round"><animate attributeName="d" dur="{DUR:.2f}s" repeatCount="indefinite" calcMode="spline" keyTimes="{";".join(f"{x:.5f}" for x in KT)}" keySplines="{spl}" values="{";".join(VV)}"/></path></g>')
        t0+=passos[k]
    f=f'<rect x="8" y="8" width="496" height="496" rx="100" fill="{BG}"/>' if fundo else ''
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" width="{tam}" height="{tam}" role="img" aria-label="Carregando">{f}<g fill="{Y}">'+''.join(partes)+
            f'</g><circle cx="256" cy="256" r="29.85" fill="{BG}"/><circle cx="256" cy="256" r="14.69" fill="{RED}"/></svg>')
open(os.path.join(AQUI,'..','..','web','carregando.svg'),'w').write(svg())
open(os.path.join(AQUI,'..','..','web','carregando_neuronio.svg'),'w').write(svg(False,'56 56 400 400',128))
import os; print(round(DUR,2),'s', {n:os.path.getsize(os.path.join(AQUI,'..','..','web',n)) for n in ('carregando.svg','carregando_neuronio.svg')})
