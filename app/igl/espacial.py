"""Estados de controle de mapa por região (Fase 4).

Para cada região e cada segundo do round, um estado e a confiança, em duas perspectivas:
- 'time' (o que o seu time sabia): adversário só quando visto pelo time (neblina) ou pela última posição vista;
- 'espectador': todas as posições da demo.

Estados: ocupada_equipe, ocupada_adversario, contestada, observada, potencialmente_controlada, anteriormente_ocupada,
sem_informacao, indeterminada. Ocupação física e controle efetivo são campos separados: estar dentro não é controlar.

Regras (segundo t do round; parâmetros em REGRAS):
- contestada: aliado e adversário (conhecido na perspectiva) dentro ao mesmo tempo, ou abate dentro nos últimos 3 s;
- ocupada_equipe / ocupada_adversario: só um lado dentro;
- observada: nenhum aliado dentro, mas um aliado vivo a até 25 m do centro da região, mirando para ela (±35°), e sem
  smoke ativa na região. Sem a geometria das paredes, a linha de visão NÃO é conferida: confiança baixa;
- potencialmente_controlada: aliado saiu da região há até 10 s e não houve informação de adversário nela depois;
- anteriormente_ocupada: adversário visto nela há até 20 s (ou aliado há até 30 s), sem presença agora;
- indeterminada: o round não tem posições gravadas nesse segundo; sem_informacao: nada acima.
Controle efetivo da equipe: ocupada há 5 s ou mais, com apoio (2 aliados dentro, ou 1 dentro e 1 numa vizinha) e sem
abate na região nos últimos 5 s. Controle do adversário só na perspectiva de espectador (o time não tem como afirmar).
Obstáculos, altura e alcance de visão não estão nos dados: isso limita "observada" e "potencialmente controlada".
"""
import math

from . import regioes as reg
from . import replaydata

REGRAS = dict(contestada_s=3, observada_m=25.0, observada_graus=35.0, potencial_s=10, anterior_adv_s=20, anterior_eq_s=30,
              controle_s=5, smoke_s=18.0)
ESTADOS = ['ocupada_equipe', 'ocupada_adversario', 'contestada', 'observada', 'potencialmente_controlada', 'anteriormente_ocupada',
           'sem_informacao', 'indeterminada']
ROTULO = dict(ocupada_equipe='Ocupada pela equipe', ocupada_adversario='Ocupada pelo adversário', contestada='Contestada', observada='Observada',
              potencialmente_controlada='Potencialmente controlada', anteriormente_ocupada='Anteriormente ocupada', sem_informacao='Sem informação',
              indeterminada='Indeterminada')
CONF = dict(espectador=dict(ocupada_equipe='alta', ocupada_adversario='alta', contestada='alta', observada='baixa', potencialmente_controlada='baixa',
                            anteriormente_ocupada='média', sem_informacao='média', indeterminada='nenhuma'),
            time=dict(ocupada_equipe='alta', ocupada_adversario='média', contestada='média', observada='baixa', potencialmente_controlada='baixa',
                      anteriormente_ocupada='baixa', sem_informacao='baixa', indeterminada='nenhuma'))


def _modelo(partidas, pasta, k):
    from . import modelos
    return next((m for m in modelos([p for p in partidas if int(p['partida']) == int(k)], pasta)), None)


def _andar_radar(radar):
    return 'inferior' if str(radar).endswith('_lower') else 'superior'


def linha_do_tempo(pasta, partidas, k, r, perspectiva='time', passo=1.0):
    from .snapshot import _neblina
    k, r = int(k), int(r)
    m = _modelo(partidas, pasta, k)
    rp = replaydata.carrega(pasta, k)
    if not m or not rp:
        return dict(erro='partida sem replay gravado')
    rd = next((x for x in m['rounds'] if x['r'] == r), None)
    if not rd:
        return dict(erro='round não encontrado')
    radar = rp.get('radar')
    idx = reg.indice(pasta, radar)
    if not idx:
        return dict(erro='Este mapa ainda não tem regiões: crie-as em Mapa › Regiões do mapa.')
    regs = {z[1]: z[4] for z in idx}
    cent = {rid: reg.centroide(z[4]['poligono']) for rid, z in ((z[1], z) for z in idx)}
    mpp = replaydata.m_por_px(rp)
    el = {x['nome']: x['time'] for x in m['elenco']}
    neb = _neblina(pasta, k)
    ps = sorted(p for (rr, p) in rp['quadros'] if rr == r)
    nomes = {p: rp['nomes'].get(p, '') for p in ps}
    mortes = {x['vitima']: x['t'] for x in rd['mortes']}
    kills = [(e['t'], reg.localizar(idx, e['x'], e['y'])) for e in rp['eventos'] if e['r'] == r and e['tipo'] == 'kill' and e['t'] is not None]
    smokes = [(u['t'], u['t'] + (u['dur'] or REGRAS['smoke_s']), reg.localizar(idx, u['x'], u['y'])) for u in rp['util'] if u['r'] == r and u['tipo'] == 'smoke' and u['t'] is not None]
    fim = rd['t_fim'] or 115.0
    ult_eq, ult_adv, entrou = {}, {}, {}
    frames = []
    t = 0.0
    while t <= fim + 1e-6:
        dentro_eq, dentro_adv, perto = {}, {}, []
        tem_quadro = False
        for p in ps:
            nm = nomes[p]
            if nm in mortes and mortes[nm] < t:
                continue
            pos = replaydata.posicao_antes(rp, r, p, t + 1e-3)
            if not pos:
                continue
            tem_quadro = True
            meu = el.get(nm) == 'meu'
            if not meu and perspectiva == 'time':
                if not any(a <= t <= b + 0.26 for a, b in neb.get((r, nm), [])):
                    continue
            rid = reg.localizar(idx, pos[0], pos[1])
            if rid is None:
                continue
            (dentro_eq if meu else dentro_adv).setdefault(rid, []).append(p)
            if meu:
                perto.append((pos[0], pos[1], replaydata.yaw_antes(rp, r, p, t + 1e-3), rid))
        estados = {}
        for rid in regs:
            e_eq, e_adv = dentro_eq.get(rid, []), dentro_adv.get(rid, [])
            if e_eq:
                entrou.setdefault(rid, t)
                ult_eq[rid] = t
            else:
                entrou.pop(rid, None)
            if e_adv:
                ult_adv[rid] = t
            abate = any(t - REGRAS['contestada_s'] <= kt <= t and kr == rid for kt, kr in kills)
            smoke = any(a <= t <= b and sr == rid for a, b, sr in smokes)
            if not tem_quadro:
                st = 'indeterminada'
            elif (e_eq and e_adv) or abate:
                st = 'contestada'
            elif e_eq:
                st = 'ocupada_equipe'
            elif e_adv:
                st = 'ocupada_adversario'
            else:
                st = None
                if not smoke:
                    cx, cy = cent[rid]
                    for x, y, yw, r_al in perto:
                        if yw is None or r_al == rid:
                            continue
                        dist = math.hypot(cx - x, cy - y) * mpp
                        if dist > REGRAS['observada_m']:
                            continue
                        ang = math.degrees(math.atan2(cy - y, cx - x))
                        mira = -yw
                        if abs((ang - mira + 180) % 360 - 180) <= REGRAS['observada_graus']:
                            st = 'observada'
                            break
                if st is None:
                    if rid in ult_eq and t - ult_eq[rid] <= REGRAS['potencial_s'] and not (rid in ult_adv and ult_adv[rid] > ult_eq[rid]):
                        st = 'potencialmente_controlada'
                    elif rid in ult_adv and t - ult_adv[rid] <= REGRAS['anterior_adv_s']:
                        st = 'anteriormente_ocupada'
                    elif rid in ult_eq and t - ult_eq[rid] <= REGRAS['anterior_eq_s']:
                        st = 'anteriormente_ocupada'
                    else:
                        st = 'sem_informacao'
            controle = 'nenhum'
            if st == 'ocupada_equipe' and t - entrou.get(rid, t) >= REGRAS['controle_s']:
                apoio = len(e_eq) >= 2 or any(dentro_eq.get(v) for v in regs[rid].get('vizinhas') or [])
                if apoio and not any(t - REGRAS['controle_s'] <= kt <= t and kr == rid for kt, kr in kills):
                    controle = 'equipe'
            elif st == 'ocupada_adversario' and perspectiva == 'espectador' and rid in ult_adv:
                controle = 'adversario'
            elif st == 'contestada':
                controle = 'disputado'
            estados[rid] = [ESTADOS.index(st), len(e_eq), len(e_adv), controle[0] if controle != 'nenhum' else '']
        frames.append(dict(t=round(t, 2), e=estados))
        t += passo
    return dict(partida=k, r=r, radar=radar, perspectiva=perspectiva, lado=rd['lado'], t_fim=fim, estados=ESTADOS, rotulos=ROTULO,
                confianca=CONF[perspectiva], regras=REGRAS, frames=frames,
                regioes=[dict(id=rid, nome=z['nome'], poligono=z['poligono'], status=z.get('status'), categoria=z.get('categoria')) for rid, z in regs.items()],
                limitacoes=['Sem geometria de paredes, altura e alcance de visão: "observada" usa distância e direção da mira, sem conferir a linha de visão.',
                            'Perspectiva do time: adversário só quando visto pelo time (tabela de neblina da demo).',
                            'Regiões em status "proposta" são divisões geométricas pelos nomes do radar, ainda não validadas.'])


def controle_medio(pasta, partidas, mapa, lado=None, perspectiva='time', limite_rounds=200):
    """Por região: fração do tempo de round em cada estado e em controle efetivo da equipe, por lado."""
    from . import modelos
    ms = [m for m in modelos([p for p in partidas if p.get('mapa') == mapa], pasta) if m.get('replay')]
    acc, n_r, seg = {}, 0, 0.0
    radar = None
    for m in ms:
        for rd in m['rounds']:
            if lado and rd['lado'] != lado:
                continue
            if n_r >= limite_rounds:
                break
            tl = linha_do_tempo(pasta, partidas, m['partida'], rd['r'], perspectiva, passo=2.0)
            if tl.get('erro'):
                continue
            radar = tl['radar']
            n_r += 1
            for f in tl['frames']:
                seg += 2.0 / max(1, len(tl['regioes'])) * len(tl['regioes'])
                for rid, (ei, ne, na, c) in f['e'].items():
                    a = acc.setdefault(rid, [0] * (len(ESTADOS) + 1))
                    a[ei] += 1
                    if c == 'e':
                        a[-1] += 1
    regs = {z[1]: z[4] for z in reg.indice(pasta, radar)} if radar else {}
    out = []
    for rid, a in acc.items():
        tot = sum(a[:-1]) or 1
        out.append(dict(id=rid, nome=(regs.get(rid) or {}).get('nome', rid), amostras=tot,
                        estados={ESTADOS[i]: round(100.0 * a[i] / tot, 1) for i in range(len(ESTADOS))}, controle_equipe=round(100.0 * a[-1] / tot, 1)))
    out.sort(key=lambda x: -x['controle_equipe'])
    return dict(mapa=mapa, lado=lado, perspectiva=perspectiva, rounds=n_r, regioes=out, rotulos=ROTULO,
                metodo='percentual dos instantes (a cada 2 s, do fim do freeze ao fim do round) em cada estado, somando os rounds do recorte.')
