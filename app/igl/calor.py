"""Mapas de calor táticos (Fase 4).

Grade de 64x64 células sobre o radar (1024 px; 16 px por célula). Cada camada soma pontos ou amostras de tempo; a
normalização divide por rounds ("por round") ou por segundos observados ("por minuto observado"). O retorno sempre traz
o número de rounds, de partidas, de pontos e os segundos observados, para a leitura não depender só da cor.

Definições (documentadas também em docs/IGL_FASE4.md):
- movimentacao: posição a cada 0,5 s de cada jogador vivo do lado escolhido;
- permanencia: amostras em que o jogador ficou parado ou quase (< 1 m/s);
- primeiros_contatos: posição de quem matou e de quem morreu no primeiro abate do round;
- primeiras_eliminacoes / primeiras_mortes: abate de abertura feito / sofrido pelo lado escolhido (posição de quem matou / morreu);
- mortes_isoladas: mortes do lado escolhido sem troca comprovada (camada verificável; desconhecida e vingada sem par
  ficam fora) e sem aliado vivo a até 15 m;
- trocas: posição de quem fez uma trade kill comprovada por colega vivo (as póstumas e as de autoria incerta ficam fora:
  a posição pode ser a de quem já tinha morrido);
- rotacoes: amostras de jogador que percorreu mais de 30 m nos 8 s seguintes, depois do primeiro contato;
- reagrupamentos: centro do grupo quando 3+ aliados ficam a até 12 m desse centro, tendo estado espalhados 8 s antes;
- perda_vantagem: mortes do lado escolhido quando ele tinha mais jogadores vivos;
- recuperacao: abates do lado escolhido quando ele tinha menos jogadores vivos;
- plant: ponto do plant; pos_plant: posições depois do plant; retakes: posições do lado que não plantou, depois do plant;
- rounds_vencidos / rounds_perdidos: movimentação só nos rounds vencidos / perdidos.
"""
import math

from . import amostras as am
from . import replaydata
from . import rounds as rounds_m

CEL = 16
N = 1024 // CEL
CAMADAS = ['movimentacao', 'permanencia', 'primeiros_contatos', 'primeiras_eliminacoes', 'primeiras_mortes', 'mortes_isoladas', 'trocas', 'rotacoes',
           'reagrupamentos', 'perda_vantagem', 'recuperacao', 'plant', 'pos_plant', 'retakes', 'rounds_vencidos', 'rounds_perdidos']
ROTULOS = dict(movimentacao='Movimentação', permanencia='Permanência', primeiros_contatos='Primeiros contatos', primeiras_eliminacoes='Primeiras eliminações',
               primeiras_mortes='Primeiras mortes', mortes_isoladas='Mortes isoladas', trocas='Trocas', rotacoes='Rotações', reagrupamentos='Reagrupamentos',
               perda_vantagem='Perda de vantagens', recuperacao='Recuperação', plant='Plant', pos_plant='Pós-plant', retakes='Retakes',
               rounds_vencidos='Rounds vencidos', rounds_perdidos='Rounds perdidos')
TEMPO = {'movimentacao', 'permanencia', 'rotacoes', 'pos_plant', 'retakes', 'rounds_vencidos', 'rounds_perdidos'}  # camadas que somam tempo


def _ok_t(f, t):
    try:
        if f.get('de') not in ('', None) and t < float(f['de']):
            return False
        if f.get('ate') not in ('', None) and t > float(f['ate']):
            return False
    except ValueError:
        pass
    return True


def _ok_sit(f, rd, t, eq):
    if not f.get('situacao'):
        return True
    a, b = am.estado_num(rd, t)
    if eq == 'adv':
        a, b = b, a
    return f['situacao'] == f'{a}x{b}'


def calcula(pasta, partidas, camada, f, normalizar='round'):
    if camada not in CAMADAS:
        return dict(erro='camada desconhecida')
    eq = f.get('equipe') or 'meu'
    g = [[0.0] * N for _ in range(N)]
    n_rounds, n_pts, seg, partidas_v, radar = 0, 0, 0.0, set(), None
    evid = []

    def soma(x, y, peso=1.0, k=None, r=None, t=None):
        nonlocal n_pts
        i, j = int(y // CEL), int(x // CEL)
        if 0 <= i < N and 0 <= j < N:
            g[i][j] += peso
            n_pts += 1
            if k is not None and len(evid) < 400 and camada not in TEMPO:
                evid.append(dict(k=k, r=r, t=round(t, 2), x=round(x, 1), y=round(y, 1)))

    for m, rd, rp in am.rounds_filtrados(pasta, partidas, f):
        if camada == 'rounds_vencidos' and not rd['ganhou']:
            continue
        if camada == 'rounds_perdidos' and rd['ganhou']:
            continue
        radar = radar or rp.get('radar')
        k, r = m['partida'], rd['r']
        mpp = replaydata.m_por_px(rp)
        tr = am.trilhas(m, rd, rp)
        meus = {p: x for p, x in tr.items() if x['time'] == eq and (not f.get('jogador') or x['nome'] == f['jogador'])}
        todos_eq = {p: x for p, x in tr.items() if x['time'] == eq}
        por_nome = {x['nome']: x for x in tr.values()}
        n_rounds += 1
        partidas_v.add(k)
        fim = rd['t_fim'] or 115.0
        seg += fim * max(1, len(meus))
        mortes = rd['mortes']
        quem = 'meu' if eq == 'meu' else 'adv'
        ok_jog = lambda nome: not f.get('jogador') or nome == f['jogador']  # noqa: E731
        pk = lambda nome, t: am.pos_em(por_nome[nome], t) if nome in por_nome else None  # noqa: E731

        if camada in ('movimentacao', 'rounds_vencidos', 'rounds_perdidos'):
            for x in meus.values():
                for t, px, py in x['pts']:
                    if _ok_t(f, t) and _ok_sit(f, rd, t, eq):
                        soma(px, py, am.PASSO)
        elif camada == 'permanencia':
            for x in meus.values():
                pts = x['pts']
                for a, b in zip(pts, pts[1:]):
                    dt = b[0] - a[0]
                    if 0 < dt <= 1.01 and math.hypot(b[1] - a[1], b[2] - a[2]) * mpp / dt < 1.0 and _ok_t(f, b[0]) and _ok_sit(f, rd, b[0], eq):
                        soma(b[1], b[2], dt)
        elif camada == 'rotacoes':
            ini = mortes[0]['t'] if mortes else fim
            for x in meus.values():
                pts = x['pts']
                for i, a in enumerate(pts):
                    if a[0] < ini or not _ok_t(f, a[0]):
                        continue
                    b = next((q for q in pts[i:] if q[0] >= a[0] + 8), None)
                    if b and math.hypot(b[1] - a[1], b[2] - a[2]) * mpp > 30:
                        soma(a[1], a[2], am.PASSO)
        elif camada in ('pos_plant', 'retakes'):
            pt = rd.get('plant_t')
            if pt is None:
                continue
            if camada == 'retakes' and rd.get('plant_time') == quem:
                continue
            for x in meus.values():
                for t, px, py in x['pts']:
                    if t > pt and _ok_t(f, t):
                        soma(px, py, am.PASSO)
        elif camada == 'plant':
            if rd.get('plant_xy') and rd.get('plant_time') == quem and _ok_t(f, rd['plant_t']):
                soma(rd['plant_xy'][0], rd['plant_xy'][1], 1, k, r, rd['plant_t'])
        elif camada == 'reagrupamentos':
            ult = -99
            for t in [x * 1.0 for x in range(10, int(fim))]:
                if t - ult < 10 or not _ok_t(f, t):
                    continue
                ps = [am.pos_em(x, t) for x in todos_eq.values()]
                ps = [p for p in ps if p]
                if len(ps) < 3:
                    continue
                cx, cy = sum(p[0] for p in ps) / len(ps), sum(p[1] for p in ps) / len(ps)
                perto = [p for p in ps if math.hypot(p[0] - cx, p[1] - cy) * mpp <= 12]
                if len(perto) < 3:
                    continue
                antes = [am.pos_em(x, t - 8) for x in todos_eq.values()]
                antes = [p for p in antes if p]
                if len(antes) >= 3:
                    ax, ay = sum(p[0] for p in antes) / len(antes), sum(p[1] for p in antes) / len(antes)
                    if sum(math.hypot(p[0] - ax, p[1] - ay) * mpp for p in antes) / len(antes) > 18:
                        soma(cx, cy, 1, k, r, t)
                        ult = t
        else:
            for i, mo in enumerate(mortes):
                t = mo['t']
                if not _ok_t(f, t) or not _ok_sit(f, rd, t, eq):
                    continue
                vit_eq, mat_eq = mo['time_vitima'] == quem, mo['time_matador'] == quem
                if camada == 'primeiros_contatos' and i == 0:
                    for nome in (mo['matador'], mo['vitima']):
                        p = pk(nome, t)
                        if p and ok_jog(nome):
                            soma(p[0], p[1], 1, k, r, t)
                elif camada == 'primeiras_eliminacoes' and i == 0 and mat_eq and ok_jog(mo['matador']):
                    p = pk(mo['matador'], t)
                    if p:
                        soma(p[0], p[1], 1, k, r, t)
                elif camada == 'primeiras_mortes' and i == 0 and vit_eq and ok_jog(mo['vitima']):
                    p = pk(mo['vitima'], t)
                    if p:
                        soma(p[0], p[1], 1, k, r, t)
                elif camada == 'mortes_isoladas' and vit_eq and rounds_m.sem_troca(mo) and ok_jog(mo['vitima']):
                    p = pk(mo['vitima'], t)
                    if not p:
                        continue
                    aliados = [am.pos_em(x, t) for x in todos_eq.values() if x['nome'] != mo['vitima']]
                    if all(math.hypot(a[0] - p[0], a[1] - p[1]) * mpp > 15 for a in aliados if a):
                        soma(p[0], p[1], 1, k, r, t)
                elif camada == 'trocas' and rounds_m.trade_kill_em_jogo(mo) and mat_eq and ok_jog(mo['matador']):
                    p = pk(mo['matador'], t)
                    if p:
                        soma(p[0], p[1], 1, k, r, t)
                elif camada in ('perda_vantagem', 'recuperacao'):
                    a, b = am.estado_num(rd, t)
                    if quem == 'adv':
                        a, b = b, a
                    if camada == 'perda_vantagem' and vit_eq and a > b and ok_jog(mo['vitima']):
                        p = pk(mo['vitima'], t)
                        if p:
                            soma(p[0], p[1], 1, k, r, t)
                    if camada == 'recuperacao' and mat_eq and a < b and ok_jog(mo['matador']):
                        p = pk(mo['matador'], t)
                        if p:
                            soma(p[0], p[1], 1, k, r, t)
    tot = sum(map(sum, g))
    if normalizar == 'round' and n_rounds:
        div = n_rounds
        unid = 'segundos por round' if camada in TEMPO else 'ocorrências por round'
    elif normalizar == 'minuto' and seg:
        div = seg / 60.0
        unid = 'segundos por minuto observado' if camada in TEMPO else 'ocorrências por minuto observado'
    else:
        div = 1
        unid = 'segundos (total)' if camada in TEMPO else 'ocorrências (total)'
    gn = [[round(v / div, 4) for v in lin] for lin in g]
    mx = max(max(lin) for lin in gn) if gn else 0
    return dict(camada=camada, rotulo=ROTULOS[camada], radar=radar, celula_px=CEL, n=N, grade=gn, maximo=mx, unidade=unid, total=round(tot, 2),
                rounds=n_rounds, partidas=len(partidas_v), pontos=n_pts, segundos_observados=round(seg, 1), equipe=eq, evidencias=evid[:200],
                visao='posições reais da demo (visão de espectador): o adversário não via tudo isso durante o round.' if eq == 'adv' else 'posições reais do seu time.',
                amostra='amostra pequena: use como pista, não como padrão' if n_rounds < 8 else '')


def api(q, partidas, pasta):
    f = am.filtros_de(q)
    g = lambda n, d='': ((q.get(n) or [''])[0] if isinstance(q.get(n), list) else q.get(n)) or d  # noqa: E731
    if g('camada') == 'lista':
        return dict(camadas=[dict(id=c, nome=ROTULOS[c], tempo=c in TEMPO) for c in CAMADAS])
    return calcula(pasta, partidas, g('camada', 'movimentacao'), f, g('normalizar', 'round'))
