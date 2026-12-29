"""Análises fundamentais do módulo IGL (Fase 2), todas determinísticas e auditáveis.

Entram rounds no modelo de `rounds.py`; saem métricas no formato de `confiab.metrica`.
Nenhuma conclusão usa o resultado do round para julgar a decisão: aqui só se mede o que aconteceu.
"""
import math
from collections import defaultdict

from ..estat import trocas as trocas_e
from ..estat.economia import ROTULO as ROT_COMPRA
from . import config as cfg_m
from .confiab import CALCULADO, INFERIDO, OBSERVADO, evidencia, indisponivel, metrica, taxa
from .rounds import TEMPO_ROUND, apoio_conhecido, vivos_no_fim

# fases do round TR (segundos desde o fim do freeze; 1:55 = 0 s) e objetivos experimentais (não são médias
# profissionais). Os dois vêm das configurações do IGL; `configura` é chamado a cada consulta.
FASES = [tuple(f) for f in cfg_m.PADRAO['fases']]
METAS = dict(cfg_m.PADRAO['metas'])
CFG = cfg_m.PADRAO


def configura(c):
    global FASES, METAS, CFG
    from . import confiab
    CFG = c
    FASES = [tuple(f) for f in c['fases']]
    METAS = dict(c['metas'])
    confiab.PARAM.update(minimo=c['amostra_minima'], multiplo=c['confianca_alta_multiplo'])

FONTE_ESTADOS = ('Sequência de mortes válidas do round (kills_all), times pelo elenco do placar. '
                 'Cada estado numérico conta uma vez por round: a primeira vez em que aparece.')


def fase_de(t):
    for nome, a, b in FASES:
        if t is not None and a <= t < b:
            return nome
    return None


def filtra(modelos, mapa=None, lado=None, ultimas=None, de=None, ate=None):
    """Rounds das partidas escolhidas. `modelos` em ordem cronológica; `ultimas` = só as N mais recentes do recorte."""
    ms = [m for m in modelos if not mapa or m['mapa'] == mapa]
    if de is not None:
        ms = [m for m in ms if m.get('ts') and m['ts'] >= de]
    if ate is not None:
        ms = [m for m in ms if m.get('ts') and m['ts'] <= ate]
    if ultimas:
        ms = ms[-int(ultimas):]
    rs = [r for m in ms for r in m['rounds'] if not lado or r['lado'] == lado]
    return ms, rs


# ---------------------------------------------------------------- situações numéricas
def _primeiras(rd, momento):
    """Primeira ocorrência de cada estado (meu, adv) no round, respeitando antes/depois do plant."""
    vistos = {}
    for e in rd['estados']:
        if momento == 'antes' and e['pos_plant']:
            continue
        if momento == 'depois' and not e['pos_plant']:
            continue
        if e['meu'] <= 0 or e['adv'] <= 0:
            continue
        vistos.setdefault((e['meu'], e['adv']), e['t'])
    return vistos


def _grupos_inicio(casos, ganhou, ev):
    """Separa as ocorrências: situação conquistada durante o round x round que já começou nela (saída/ausência de jogador).
    `casos`: [(rd, t)]; `ganhou(rd)` -> bool de sucesso; `ev(rd, t)` -> evidência."""
    out = []
    for nome, filtro in (('conquistada durante o round', lambda rd, t: t > 0), ('round já começou assim (saída ou ausência de jogador)', lambda rd, t: t == 0)):
        xs = [(rd, t) for rd, t in casos if filtro(rd, t)]
        v = sum(1 for rd, t in xs if ganhou(rd))
        out.append(dict(nome=nome, num=v, den=len(xs), taxa=round(100.0 * v / len(xs), 1) if xs else None, evidencias=[ev(rd, t) for rd, t in xs]))
    return out


def situacoes(rounds, momento='todos'):
    """Matriz 5x5 de estados numéricos: ocorrências (rounds), vitórias, taxa, tempo médio do round em que surgiu."""
    acc = defaultdict(lambda: dict(n=0, v=0, ts=[], ev=[], ni=0, vi=0))
    for rd in rounds:
        for (a, b), t in _primeiras(rd, momento).items():
            c = acc[(a, b)]
            c['n'] += 1
            c['v'] += 1 if rd['ganhou'] else 0
            if t == 0 and (a, b) != (5, 5):
                c['ni'] += 1
                c['vi'] += 1 if rd['ganhou'] else 0
            c['ts'].append(t)
            ev = evidencia(rd['partida'], rd['r'], t, f"{a}x{b} aos {_mmss(t)} · {'venceu' if rd['ganhou'] else 'perdeu'}")
            ev.update(ganhou=bool(rd['ganhou']), inicio=(t == 0 and (a, b) != (5, 5)))
            c['ev'].append(ev)
    cel = []
    for a in range(5, 0, -1):
        for b in range(5, 0, -1):
            c = acc.get((a, b))
            if not c:
                cel.append(dict(meu=a, adv=b, n=0, v=0, taxa=None, t_medio=None, evidencias=[], n_inicio=0, v_inicio=0))
                continue
            cel.append(dict(meu=a, adv=b, n=c['n'], v=c['v'], taxa=round(100.0 * c['v'] / c['n'], 1), n_inicio=c['ni'], v_inicio=c['vi'],
                            t_medio=round(sum(c['ts']) / len(c['ts']), 1), evidencias=c['ev'][-60:]))
    return cel


def _conv(rounds, a, b, chave, nome, momento='todos', alvo=None):
    casos = [(rd, _primeiras(rd, momento).get((a, b))) for rd in rounds]
    casos = [(rd, t) for rd, t in casos if t is not None]
    v = sum(1 for rd, _ in casos if rd['ganhou'])
    perdidos = [evidencia(rd['partida'], rd['r'], t, f'{a}x{b} aos {_mmss(t)} e perdeu') for rd, t in casos if not rd['ganhou']]
    ganhos = [evidencia(rd['partida'], rd['r'], t, f'{a}x{b} aos {_mmss(t)} e venceu') for rd, t in casos if rd['ganhou']]
    m = taxa(chave, nome, v, len(casos), metodo=f'rounds que chegaram a {a}x{b} (primeira vez no round) e terminaram em vitória ÷ rounds que chegaram a {a}x{b}. ' + FONTE_ESTADOS,
             evidencias=perdidos if a >= b else ganhos,
             limitacoes=['Não considera a posição dos jogadores nem a economia no momento.', 'Saídas e entradas de jogadores no meio do round não são acompanhadas.'])
    m['alvo'] = alvo
    m['perdidos'], m['ganhos'] = perdidos, ganhos
    m['grupos'] = _grupos_inicio(casos, lambda rd: rd['ganhou'], lambda rd, t: evidencia(rd['partida'], rd['r'], t, f"{a}x{b} {'desde o início' if t == 0 else 'aos ' + _mmss(t)} · {'venceu' if rd['ganhou'] else 'perdeu'}"))
    if m['grupos'][1]['den']:
        m['nome'] = f'{nome} (agregado: conquistado ou desde o início)'
    return m


def indicadores_numericos(rounds, momento='todos'):
    out = [
        _conv(rounds, 5, 4, 'c5x4', 'Conversão de 5x4', momento, METAS.get('c5x4')),
        _conv(rounds, 5, 3, 'c5x3', 'Conversão de 5x3', momento, METAS.get('c5x3')),
        _conv(rounds, 4, 3, 'c4x3', 'Conversão de 4x3', momento),
        _conv(rounds, 3, 2, 'c3x2', 'Conversão de 3x2', momento),
        _conv(rounds, 4, 5, 'r4x5', 'Recuperação de 4x5', momento),
        _conv(rounds, 3, 5, 'r3x5', 'Recuperação de 3x5', momento),
        _conv(rounds, 2, 3, 'r2x3', 'Recuperação de 2x3', momento),
    ]
    # vantagem final, desvantagem e 2+ vêm da mesma definição da tela de vantagens (uma fonte só)
    out += [m for m in vantagens(rounds)['indicadores'] if m['chave'] in ('conv_vant', 'rec_desv', 'devolvidas2', 'recuperados2')]
    return out


# ---------------------------------------------------------------- tempo dos rounds
def tempo(rounds):
    tr = [rd for rd in rounds if rd['lado'] == 'TR']
    nossos = [rd for rd in tr if rd['plant_t'] is not None and rd['plant_time'] == 'meu']
    por_fase = []
    for nome, a, b in FASES:
        rs = [rd for rd in nossos if a <= rd['plant_t'] < b]
        v = sum(1 for rd in rs if rd['ganhou'])
        por_fase.append(dict(fase=nome, de=a, ate=min(b, TEMPO_ROUND), n=len(rs), v=v, taxa=round(100.0 * v / len(rs), 1) if rs else None,
                             evidencias=[evidencia(rd['partida'], rd['r'], rd['plant_t'], f"plant aos {_mmss(rd['plant_t'])} · {'venceu' if rd['ganhou'] else 'perdeu'}") for rd in rs]))
    sem_plant = [rd for rd in tr if rd['plant_t'] is None]
    por_tempo = [rd for rd in tr if not rd['ganhou'] and rd['motivo'] in ('time_ran_out', 'target_saved')]
    primeiro = lambda rd: next((m['t'] for m in rd['mortes']), None)  # noqa: E731

    def media(vals):
        vals = [v for v in vals if v is not None]
        return (round(sum(vals) / len(vals), 1), len(vals)) if vals else (None, 0)

    pm_v, n_pv = media([rd['plant_t'] for rd in nossos if rd['ganhou']])
    pm_p, n_pp = media([rd['plant_t'] for rd in nossos if not rd['ganhou']])
    fk_v, n_fv = media([primeiro(rd) for rd in tr if rd['ganhou']])
    fk_p, n_fp = media([primeiro(rd) for rd in tr if not rd['ganhou']])
    tp, n_tp = media([rd['plant_t'] for rd in nossos])
    dur, n_dur = media([rd['t_fim'] for rd in rounds])
    ms = [
        metrica('t_plant', 'Tempo médio até o plant (TR)', tp, unidade='s', n=n_tp, metodo='média do segundo do round em que o seu time plantou (0 s = fim do freeze; 1:55 de round).', origem=OBSERVADO),
        taxa('por_tempo', 'Rounds TR perdidos por tempo', len(por_tempo), len(tr), metodo='rounds TR perdidos com o motivo "tempo esgotado" ÷ rounds TR.',
             evidencias=[evidencia(rd['partida'], rd['r'], rd['t_fim'], 'perdeu por tempo') for rd in por_tempo], origem=OBSERVADO),
        taxa('tr_sem_plant', 'Rounds TR sem plant', len(sem_plant), len(tr), metodo='rounds TR em que o seu time não plantou ÷ rounds TR.', origem=OBSERVADO),
        metrica('duracao', 'Duração média dos rounds', dur, unidade='s', n=n_dur, metodo='média do segundo em que o round terminou.', origem=OBSERVADO),
    ]
    ms[1]['alvo'], ms[1]['menor_melhor'] = METAS.get('por_tempo'), True
    ritmo = dict(plant_vencidos=pm_v, n_plant_vencidos=n_pv, plant_perdidos=pm_p, n_plant_perdidos=n_pp,
                 contato_vencidos=fk_v, n_contato_vencidos=n_fv, contato_perdidos=fk_p, n_contato_perdidos=n_fp)
    linha = [dict(partida=rd['partida'], r=rd['r'], ganhou=rd['ganhou'], plant_t=rd['plant_t'] if rd['plant_time'] == 'meu' else None,
                  fim=rd['t_fim'], primeiro=primeiro(rd), motivo=rd['motivo']) for rd in tr]
    return dict(metricas=ms, fases=por_fase, ritmo=ritmo, linha=linha, fases_def=[dict(fase=n, de=a, ate=min(b, TEMPO_ROUND)) for n, a, b in FASES])


# ---------------------------------------------------------------- vantagens numéricas (aprofundado)
def _dif_series(rd):
    """[(t_inicio, t_fim, diferença meu - adv)] dos estados com os dois times vivos."""
    es = rd['estados']
    fim = rd['t_fim'] if rd['t_fim'] is not None else (es[-1]['t'] if es else 0)
    out = []
    for i, e in enumerate(es):
        if e['meu'] <= 0 or e['adv'] <= 0:
            break
        t1 = es[i + 1]['t'] if i + 1 < len(es) else fim
        out.append((e['t'], max(t1, e['t']), e['meu'] - e['adv']))
    return out


def perfil_vantagem(rd):
    """Fatos de vantagem/desvantagem de um round, sem olhar o resultado para classificar nada."""
    s = _dif_series(rd)
    p = dict(inicial=f"{rd['estados'][0]['meu']}x{rd['estados'][0]['adv']}", maior_vant=max([d for _, _, d in s] + [0]),
             maior_desv=min([d for _, _, d in s] + [0]), t_primeira_vant=None, t_primeira_desv=None, t_vant=0.0,
             devolveu=False, t_ate_perder=None, recuperou=False, t_ate_igualar=None, t_v2=None, t_v3=None, t_d2=None)
    for t0, t1, d in s:
        if d > 0:
            p['t_vant'] += t1 - t0
            if p['t_primeira_vant'] is None:
                p['t_primeira_vant'] = t0
        if d < 0 and p['t_primeira_desv'] is None:
            p['t_primeira_desv'] = t0
        if d >= 2 and p['t_v2'] is None:
            p['t_v2'] = t0
        if d >= 3 and p['t_v3'] is None:
            p['t_v3'] = t0
        if d <= -2 and p['t_d2'] is None:
            p['t_d2'] = t0
        if p['t_primeira_vant'] is not None and d <= 0 and not p['devolveu'] and t0 > p['t_primeira_vant']:
            p['devolveu'], p['t_ate_perder'] = True, round(t0 - p['t_primeira_vant'], 2)
        if p['t_primeira_desv'] is not None and d >= 0 and not p['recuperou'] and t0 > p['t_primeira_desv']:
            p['recuperou'], p['t_ate_igualar'] = True, round(t0 - p['t_primeira_desv'], 2)
    p['t_vant'] = round(p['t_vant'], 2)
    return p


# definição de cada indicador de vantagem: chave -> (nome, ocorrência(rd, perfil) -> t ou None, sucesso(rd, perfil) -> bool, método)
VANT_DEF = [
    ('prim_elim', 'Rounds em que o seu time fez a primeira eliminação', lambda rd, p: rd['primeira_t'] if rd['primeira'] else None,
     lambda rd, p: rd['primeira'] == 'meu', 'rounds em que a primeira eliminação entre os times foi do seu time ÷ rounds com alguma eliminação entre os times.'),
    ('conv_prim_elim', 'Conversão após a primeira eliminação', lambda rd, p: rd['primeira_t'] if rd['primeira'] == 'meu' else None,
     lambda rd, p: rd['ganhou'], 'rounds vencidos ÷ rounds em que o seu time fez a primeira eliminação.'),
    ('rec_prim_morte', 'Recuperação após a primeira morte', lambda rd, p: rd['primeira_t'] if rd['primeira'] == 'adv' else None,
     lambda rd, p: rd['ganhou'], 'rounds vencidos ÷ rounds em que o seu time sofreu a primeira morte.'),
    ('conv_v2', 'Conversão após vantagem de 2 jogadores', lambda rd, p: p['t_v2'], lambda rd, p: rd['ganhou'],
     'rounds vencidos ÷ rounds em que o seu time chegou a ter 2 ou mais jogadores a mais.'),
    ('conv_v3', 'Conversão após vantagem de 3 jogadores', lambda rd, p: p['t_v3'], lambda rd, p: rd['ganhou'],
     'rounds vencidos ÷ rounds em que o seu time chegou a ter 3 ou mais jogadores a mais.'),
    ('devolvidas2', 'Rounds perdidos após vantagem de 2+', lambda rd, p: p['t_v2'], lambda rd, p: not rd['ganhou'],
     'rounds perdidos ÷ rounds com vantagem de 2 ou mais jogadores.'),
    ('recuperados2', 'Rounds vencidos após desvantagem de 2+', lambda rd, p: p['t_d2'], lambda rd, p: rd['ganhou'],
     'rounds vencidos ÷ rounds com desvantagem de 2 ou mais jogadores.'),
    ('vant_devolvida', 'Vantagem devolvida (voltou à igualdade ou pior)', lambda rd, p: p['t_primeira_vant'], lambda rd, p: p['devolveu'],
     'rounds em que a vantagem numérica voltou a igualdade ou desvantagem ÷ rounds com vantagem, independente do resultado.'),
    ('igualdade_rec', 'Recuperação da igualdade numérica', lambda rd, p: p['t_primeira_desv'], lambda rd, p: p['recuperou'],
     'rounds em que, depois de ficar em desvantagem, o seu time voltou à igualdade ou à frente ÷ rounds com desvantagem.'),
    ('conv_vant', 'Conversão final de vantagens', lambda rd, p: p['t_primeira_vant'], lambda rd, p: rd['ganhou'],
     'rounds vencidos ÷ rounds com vantagem numérica em algum momento.'),
    ('rec_desv', 'Vitória após desvantagem', lambda rd, p: p['t_primeira_desv'], lambda rd, p: rd['ganhou'],
     'rounds vencidos ÷ rounds com desvantagem numérica em algum momento.'),
]

QUEBRAS = {
    'lado': ('Lado', lambda rd, t: rd['lado'] or '—'),
    'momento': ('Antes/depois do plant', lambda rd, t: 'depois do plant' if rd['plant_t'] is not None and t is not None and t >= rd['plant_t'] else 'antes do plant ou sem plant'),
    'compra': ('Compra do seu time', lambda rd, t: ROT_COMPRA.get(rd['compra_meu'], rd['compra_meu'] or 'sem dado')),
    'mapa': ('Mapa', lambda rd, t: rd['mapa'] or '—'),
    'site': ('Bombsite do plant', lambda rd, t: rd['site'] or ('sem plant' if rd['plant_t'] is None else 'região não identificada')),
}


def vantagens(rounds, quebra=None):
    perfis = [(rd, perfil_vantagem(rd)) for rd in rounds]
    ind = []
    for chave, nome, occ, suc, met in VANT_DEF:
        casos = [(rd, p, occ(rd, p)) for rd, p in perfis]
        casos = [(rd, p, t) for rd, p, t in casos if t is not None]
        ok = [(rd, p, t) for rd, p, t in casos if suc(rd, p)]
        nok = [(rd, p, t) for rd, p, t in casos if not suc(rd, p)]
        mostra = ok if chave in ('devolvidas2', 'vant_devolvida') else nok if chave.startswith('conv') or chave == 'prim_elim' else ok
        m = taxa(chave, nome, len(ok), len(casos), metodo=met + ' ' + FONTE_ESTADOS,
                 evidencias=[evidencia(rd['partida'], rd['r'], t, f"{_mmss(t)} · {'venceu' if rd['ganhou'] else 'perdeu'}") for rd, p, t in mostra])
        if chave == 'conv_vant':
            m['alvo'] = None
        m['grupos'] = _grupos_inicio([(rd, t) for rd, p, t in casos], lambda rd, _s=suc, _p=dict((id(r_), p_) for r_, p_ in perfis): _s(rd, _p[id(rd)]),
                                     lambda rd, t: evidencia(rd['partida'], rd['r'], t, f"{'desde o início' if t == 0 else _mmss(t)} · {'venceu' if rd['ganhou'] else 'perdeu'}"))
        if m['grupos'][1]['den']:
            m['nome'] = nome + ' (agregado: conquistado ou desde o início)'
        if quebra in QUEBRAS:
            g = defaultdict(lambda: [0, 0])
            for rd, p, t in casos:
                x = g[QUEBRAS[quebra][1](rd, t)]
                x[0] += 1
                x[1] += 1 if suc(rd, p) else 0
            m['quebra'] = [dict(grupo=k, den=n, num=v, taxa=round(100.0 * v / n, 1)) for k, (n, v) in sorted(g.items())]
        ind.append(m)
    # tempos (médias) e distribuições
    def med(vals):
        vals = [v for v in vals if v is not None]
        return (round(sum(vals) / len(vals), 1), len(vals)) if vals else (None, 0)
    tv, ntv = med([p['t_vant'] for rd, p in perfis if p['t_primeira_vant'] is not None])
    tp, ntp = med([p['t_ate_perder'] for rd, p in perfis])
    ti, nti = med([p['t_ate_igualar'] for rd, p in perfis])
    tempos = [
        metrica('t_mant_vant', 'Tempo de manutenção da vantagem', tv, unidade='s', n=ntv, metodo='média, nos rounds com vantagem, do tempo somado com mais jogadores vivos que o adversário.'),
        metrica('t_perder_vant', 'Tempo até perder a vantagem', tp, unidade='s', n=ntp, metodo='média, nos rounds em que a vantagem foi devolvida, do tempo entre a primeira vantagem e a volta à igualdade ou desvantagem.'),
        metrica('t_igualar', 'Tempo até recuperar a igualdade', ti, unidade='s', n=nti, metodo='média, nos rounds em que o seu time voltou à igualdade, do tempo entre a primeira desvantagem e a igualdade.'),
    ]
    dist_v = defaultdict(int)
    dist_d = defaultdict(int)
    for rd, p in perfis:
        dist_v[p['maior_vant']] += 1
        dist_d[p['maior_desv']] += 1
    inicial = defaultdict(int)
    for rd, p in perfis:
        inicial[p['inicial']] += 1
    return dict(indicadores=ind, tempos=tempos, quebra=quebra, quebras=[dict(chave=k, nome=v[0]) for k, v in QUEBRAS.items()],
                maior_vantagem=[dict(d=k, n=v) for k, v in sorted(dist_v.items())],
                maior_desvantagem=[dict(d=k, n=v) for k, v in sorted(dist_d.items())],
                inicial=[dict(estado=k, n=v) for k, v in sorted(inicial.items(), reverse=True)])


# ---------------------------------------------------------------- pós-plant e retake
RETAKE_CLASSES = {
    'concluido': 'Retake tentado e concluído',
    'fracassado': 'Retake tentado sem sucesso',
    'abandonado': 'Abandonado — save inferido',
    'sem_defensores': 'Sem defensores vivos no plant',
    'inconclusivo': 'Inconclusivo',
}


def classifica_retake(rd, crit=None):
    """Classe do round CT com bomba plantada pelo adversário, pelos critérios configuráveis (ver IGL_DATA_DICTIONARY)."""
    crit = crit or CFG['retake']
    pp = rd.get('pp') or {}
    if not pp.get('cobertura'):
        return 'inconclusivo', 'sem posições do replay depois do plant'
    if pp.get('ct_vivos_plant', 0) == 0:
        return 'sem_defensores', 'nenhum CT vivo no momento do plant'
    motivos = []
    if rd.get('defuse_t') is not None:
        motivos.append('desarmou')
    if crit.get('usar_dano', True) and pp.get('ct_acertos', 0) > 0:
        motivos.append(f"causou {pp['ct_dano']} de dano em TR depois do plant")
    if crit.get('usar_aproximacao', True) and pp.get('ct_min_dist_m') is not None and pp['ct_min_dist_m'] <= crit['raio_tentativa_m']:
        motivos.append(f"chegou a {pp['ct_min_dist_m']:.0f} m da bomba")
    if motivos:
        return ('concluido' if rd['ganhou'] else 'fracassado'), '; '.join(motivos)
    if pp.get('ct_vivos_fim', 0) > 0 and pp.get('ct_longe_fim'):
        return 'abandonado', f"{pp['ct_vivos_fim']} CT vivo(s) no fim, todos a mais de {crit['raio_save_m']:.0f} m da bomba, sem dano depois do plant"
    return 'inconclusivo', 'sem dano, sem aproximação e sem sobrevivente longe: a intenção não aparece na demo'


def posplant(rounds):
    nossos = [rd for rd in rounds if rd['lado'] == 'TR' and rd['plant_t'] is not None and rd['plant_time'] == 'meu']
    deles = [rd for rd in rounds if rd['lado'] == 'CT' and rd['plant_t'] is not None and rd['plant_time'] == 'adv']

    def ev(rd, txt):
        return evidencia(rd['partida'], rd['r'], rd['plant_t'], txt)

    v = [rd for rd in nossos if rd['ganhou']]
    ms = [taxa('posplant', 'Vitória após plant próprio', len(v), len(nossos), metodo='rounds em que o seu time plantou e venceu ÷ rounds em que o seu time plantou.',
               evidencias=[ev(rd, 'plantou e perdeu') for rd in nossos if not rd['ganhou']], origem=CALCULADO)]
    ms[0]['alvo'] = METAS.get('posplant')
    rv = [rd for rd in deles if rd['ganhou']]
    ms.append(taxa('retake', 'Taxa geral de recuperação (vitória após plant adversário)', len(rv), len(deles),
                   metodo='rounds CT vencidos depois do plant adversário ÷ rounds com plant adversário. Inclui rounds sem tentativa de retake.',
                   evidencias=[ev(rd, 'retomou') for rd in rv]))
    ms[-1]['alvo'] = METAS.get('retake')
    cls = [(rd,) + classifica_retake(rd) for rd in deles]
    tent = [(rd, c, mt) for rd, c, mt in cls if c in ('concluido', 'fracassado')]
    conc = [x for x in tent if x[1] == 'concluido']
    crit = CFG['retake']
    crit_txt = (f"Tentativa = desarme{', dano de CT em TR depois do plant' if crit['usar_dano'] else ''}"
                f"{', ou CT vivo a até %.0f m da bomba' % crit['raio_tentativa_m'] if crit['usar_aproximacao'] else ''}. Critérios nas configurações do IGL.")
    ms.append(taxa('retake_tentado', 'Sucesso em retakes tentados', len(conc), len(tent), origem=INFERIDO,
                   metodo='retakes concluídos ÷ retakes classificados como tentados. ' + crit_txt,
                   limitacoes=['Um CT que já estava perto do bomb no plant conta como aproximação.', 'Sem altura: em mapas de vários andares a distância é no plano.'],
                   evidencias=[ev(rd, f'{RETAKE_CLASSES[c]} · {mt}') for rd, c, mt in tent]))
    ms[-1]['alvo'] = METAS.get('retake_tentado')
    for chave, nome in (('abandonado', 'Retakes abandonados (save inferido)'), ('inconclusivo', 'Retakes inconclusivos'), ('sem_defensores', 'Plant com todos os CT já mortos')):
        xs = [(rd, c, mt) for rd, c, mt in cls if c == chave]
        ms.append(taxa('rt_' + chave, nome, len(xs), len(deles), origem=INFERIDO if chave == 'abandonado' else CALCULADO,
                       metodo=f'rounds classificados como "{RETAKE_CLASSES[chave]}" ÷ rounds com plant adversário. ' + crit_txt,
                       evidencias=[ev(rd, mt) for rd, c, mt in xs]))
    elim = [rd for rd in deles if not rd['ganhou'] and vivos_no_fim(rd)[0] == 0 and any(m['t'] >= rd['plant_t'] and m['time_vitima'] == 'meu' for m in rd['mortes'])]
    ms.append(taxa('rt_eliminados', 'Plant seguido de eliminação de todos os defensores', len(elim), len(deles),
                   metodo='rounds com plant adversário em que todos os CT do seu time morreram depois do plant ÷ rounds com plant adversário.',
                   evidencias=[ev(rd, 'todos os CT eliminados depois do plant') for rd in elim]))

    def grupo(rs, chave):
        g = defaultdict(list)
        for rd in rs:
            g[chave(rd)].append(rd)
        def ordem(kv):
            k = kv[0]
            return (0, -int(k[0]), -int(k[2])) if len(k) == 3 and k[1] == 'x' and k[0].isdigit() else (1, 0, str(k))
        return [dict(grupo=k, n=len(x), v=sum(1 for rd in x if rd['ganhou']), taxa=round(100.0 * sum(1 for rd in x if rd['ganhou']) / len(x), 1),
                     evidencias=[ev(rd, ('venceu' if rd['ganhou'] else 'perdeu') + (f" · {rd['vivos_plant'][0]}x{rd['vivos_plant'][1]} no plant" if rd['vivos_plant'] else '')) for rd in x])
                for k, x in sorted(g.items(), key=ordem)]

    def num(rd):
        if not rd['vivos_plant']:
            return 'sem dado'
        a, b = rd['vivos_plant']
        d = a - b
        return 'em vantagem' if d > 0 else 'em igualdade' if d == 0 else 'em desvantagem'

    def estado(rd):
        return f"{rd['vivos_plant'][0]}x{rd['vivos_plant'][1]}" if rd['vivos_plant'] else 'sem dado'

    classes = []
    for c, nome in RETAKE_CLASSES.items():
        xs = [(rd, mt) for rd, cc, mt in cls if cc == c]
        classes.append(dict(classe=c, nome=nome, n=len(xs), v=sum(1 for rd, _ in xs if rd['ganhou']),
                            evidencias=[ev(rd, mt) for rd, mt in xs]))
    return dict(metricas=ms, classes=classes, criterio=crit_txt,
                por_site=grupo(nossos, lambda rd: rd['site'] or 'região não identificada'),
                por_numero=grupo(nossos, num), por_estado=grupo(nossos, estado),
                retake_por_site=grupo(deles, lambda rd: rd['site'] or 'região não identificada'),
                retake_por_numero=grupo(deles, num), retake_por_estado=grupo(deles, estado))


# ---------------------------------------------------------------- economia e trades
ORDEM_COMPRA = ['pistol', 'eco', 'semi', 'force', 'full']


def economia(rounds):
    def conv(chave, nome, filtro, metodo, alvo=None):
        rs = [rd for rd in rounds if filtro(rd)]
        v = [rd for rd in rs if rd['ganhou']]
        m = taxa(chave, nome, len(v), len(rs), metodo=metodo,
                 limitacoes=['Compra pela classificação única do programa (valor de equipamento e caixa do jogo, média por jogador); limites nas configurações do IGL.'],
                 evidencias=[evidencia(rd['partida'], rd['r'], 0, f"{ROT_COMPRA.get(rd['compra_meu'], rd['compra_meu'])} x {ROT_COMPRA.get(rd['compra_adv'], rd['compra_adv'])} · {'venceu' if rd['ganhou'] else 'perdeu'}") for rd in (rs if alvo is None else [x for x in rs if not x['ganhou']])])
        m['alvo'] = alvo
        return m
    return [
        conv('pistol', 'Eficiência em pistol rounds', lambda rd: rd['compra_meu'] == 'pistol', 'pistol rounds vencidos ÷ pistol rounds.'),
        conv('antieco', 'Conversão de anti-eco', lambda rd: rd['compra_adv'] == 'eco' and rd['compra_meu'] in ('full', 'semi', 'force'),
             'rounds com o adversário em eco e o seu time com compra (full, half ou force), vencidos ÷ esses rounds.', METAS.get('antieco')),
        conv('force', 'Vitórias em force buy', lambda rd: rd['compra_meu'] == 'force', 'rounds em force buy vencidos ÷ rounds em force buy.'),
        conv('semi', 'Vitórias em half buy', lambda rd: rd['compra_meu'] == 'semi', 'rounds em half buy vencidos ÷ rounds em half buy.'),
        conv('eco_v', 'Vitórias em eco', lambda rd: rd['compra_meu'] == 'eco', 'rounds em eco vencidos ÷ rounds em eco.'),
        conv('full_vs_full', 'Vitórias em full buy x full buy', lambda rd: rd['compra_meu'] == 'full' and rd['compra_adv'] == 'full', 'rounds full x full vencidos ÷ esses rounds.'),
    ]


def matriz_economica(rounds):
    """Compra do seu time x compra do adversário: rounds, vitórias, taxa e intervalo, só com as duas compras conhecidas."""
    from ..estat.prop import wilson
    g = defaultdict(list)
    for rd in rounds:
        if rd['compra_meu'] and rd['compra_adv']:
            g[(rd['compra_meu'], rd['compra_adv'])].append(rd)
    cel = []
    for a in ORDEM_COMPRA:
        for b in ORDEM_COMPRA:
            xs = g.get((a, b), [])
            v = sum(1 for rd in xs if rd['ganhou'])
            cel.append(dict(meu=a, adv=b, n=len(xs), v=v, taxa=round(100.0 * v / len(xs), 1) if xs else None, ic=wilson(v, len(xs)) if xs else None,
                            evidencias=[evidencia(rd['partida'], rd['r'], 0, f"{ROT_COMPRA[a]} x {ROT_COMPRA[b]} · {'venceu' if rd['ganhou'] else 'perdeu'}"
                                                  + (f" · equipamento {rd['eq_meu']:.0f} x {rd['eq_adv']:.0f}" if rd.get('eq_meu') is not None and rd.get('eq_adv') is not None else '')) for rd in xs]))
    sem = sum(1 for rd in rounds if not (rd['compra_meu'] and rd['compra_adv']))
    obs = sum(1 for rd in rounds if rd.get('compra_origem') == 'OBSERVADO')
    dif_v = [rd['eq_meu'] - rd['eq_adv'] for rd in rounds if rd.get('eq_meu') is not None and rd.get('eq_adv') is not None and rd['ganhou']]
    dif_p = [rd['eq_meu'] - rd['eq_adv'] for rd in rounds if rd.get('eq_meu') is not None and rd.get('eq_adv') is not None and not rd['ganhou']]
    return dict(ordem=ORDEM_COMPRA, rotulos=ROT_COMPRA, celulas=cel, sem_classificacao=sem, observados=obs, total=len(rounds),
                limites=CFG['economia'],
                dif_vencidos=round(sum(dif_v) / len(dif_v)) if dif_v else None, n_dif_vencidos=len(dif_v),
                dif_perdidos=round(sum(dif_p) / len(dif_p)) if dif_p else None, n_dif_perdidos=len(dif_p))


AUDITORIA_ECONOMICA = [
    ('Dinheiro inicial', 'OBSERVADO', 'eco_jog.din_ini — caixa do jogador no começo do round, lido da demo.'),
    ('Dinheiro após a compra', 'OBSERVADO', 'eco_jog.saldo e economia.dinheiro — caixa lido 0,5 s depois do fim do freeze (compras no início do round, após esse instante, não entram).'),
    ('Equipamentos preservados', 'OBSERVADO', 'eco_jog.eq_ini — valor do que o jogador já tinha ao começar o round (sobreviveu com a arma).'),
    ('Drops', 'INFERIDO', 'eco_jog.drop_de/para/item com grau de certeza em drop_conf: o jogo não grava "quem comprou para quem"; é deduzido de pegar a arma no freeze.'),
    ('Investimento individual', 'CALCULADO', 'eco_jog.gasto — diferença de caixa no freeze.'),
    ('Investimento coletivo', 'OBSERVADO', 'economia.eq — valor de equipamento do jogo (current_equip_value), média do time.'),
    ('Loss bonus', 'INDISPONÍVEL', 'Não é gravado; a reconstrução pela sequência de derrotas ainda não foi implementada.'),
    ('Projeção econômica', 'INDISPONÍVEL', 'Depende do loss bonus e do dinheiro de cada jogador no fim do round; ainda não implementada.'),
    ('Classificação de compra', 'CALCULADO', 'Regra única (app/estat/economia.py) sobre equipamento e caixa observados: pistol, eco, half buy, force, full.'),
    ('Diferença econômica entre equipes', 'OBSERVADO', 'Diferença do valor médio de equipamento dos dois times no início do round.'),
]


def _mortes_para(rd):
    return [dict(t=m['t'], a=m['matador_sid'], v=m['vitima_sid'], ta=m['time_matador'], tv=m['time_vitima'], ambigua=m['tipo'] == 'desconhecido') for m in rd['mortes']]


def trades(rounds, janela=None):
    """Indicadores de troca pela janela estatística fixa (5 s, D1) e, à parte, o estudo de sensibilidade: as mesmas
    mortes reclassificadas com 1–7 s, sempre com 3, 5 e 7 s, e com a janela configurada no IGL (`janela`, ou a da
    configuração). O estudo nunca muda os indicadores."""
    estudo_j = float(janela or CFG['janela_troca'])
    janela = trocas_e.JANELA_ESTATISTICA
    mortes = [(rd, m) for rd in rounds for m in rd['mortes'] if m['time_vitima'] == 'meu' and m['tipo'] == 'inimigo']
    troc = [(rd, m) for rd, m in mortes if m['trocado']]
    nao = [(rd, m) for rd, m in mortes if not m['trocado']]
    kills = [(rd, m) for rd in rounds for m in rd['mortes'] if m['time_matador'] == 'meu' and m['tipo'] == 'inimigo']
    tk = [(rd, m) for rd, m in kills if m['troca']]
    lim = [f'Regra única do programa: o matador do colega é eliminado por alguém do time em até {janela:g} s, no mesmo round; '
           'cada eliminação vinga só a morte mais recente que ela pode vingar.',
           'Suicídios, team kills e mortes com jogador ambíguo ficam fora.',
           'Não diferencia tentativa de troca de ausência de possibilidade; para isso, use a condição estimada de troca em Debrief.']
    nomes = {m.get('id_evento'): m['vitima'] for rd in rounds for m in rd['mortes'] if m.get('id_evento')}

    def kill_ev(rd, m):
        # relação de trade kill (`vinga`, P2): 1º evento = a morte vingada; 2º = esta eliminação, `dt` s depois
        v = m.get('vinga') or {}
        dt = v.get('dt', m.get('dt_troca'))
        vingado = nomes.get(v.get('evento')) or 'um colega'
        incerto = ', '.join(v.get('postumo_incerto') or ['evidência incompleta'])
        if v.get('autor_relacao') == 'propria_vitima' and v.get('postumo') is True:
            txt = (f"{m['matador']} eliminou o próprio matador, {m['vitima']}, {_s(dt)} depois de morrer: troca póstuma da própria vítima "
                   "(conta no placar, não foi apoio de colega)")
        elif v.get('autor_relacao') == 'propria_vitima':
            txt = (f"{m['matador']} e o próprio matador, {m['vitima']}, se eliminaram ({_s(dt)}): conta no placar, não foi apoio de colega; "
                   f"não dá para afirmar quem morreu antes ({incerto})")
        elif v.get('autor_relacao') == 'colega_ja_morto':
            txt = (f"{m['matador']}, que já tinha morrido, eliminou {m['vitima']}, matador de {vingado}, {_s(dt)} depois: troca póstuma de colega "
                   "(conta no placar, não foi apoio de colega vivo)")
        elif v.get('apoio_colega') is None and v:
            txt = (f"{m['matador']} eliminou {m['vitima']}, matador de {vingado}, {_s(dt)} depois (conta no placar); não dá para afirmar "
                   f"se {m['matador']} ainda estava vivo ({incerto})")
        else:
            txt = f"{m['matador']} eliminou {m['vitima']}, matador de {vingado}, {_s(dt)} depois"
        return evidencia(rd['partida'], rd['r'], (m['t'] - dt) if dt is not None else m['t'], txt, t2=m['t'] if dt is not None else None)
    adv_m = [(rd, m) for rd in rounds for m in rd['mortes'] if m['time_vitima'] == 'adv' and m['tipo'] == 'inimigo']
    out = [
        taxa('trocadas', 'Trade deaths: mortes do seu time trocadas', len(troc), len(mortes),
             metodo=f'regra estatística do placar: mortes do seu time com o matador eliminado por alguém do time em até {janela:g} s ÷ mortes do seu time por adversário.', limitacoes=lim,
             evidencias=[evidencia(rd['partida'], rd['r'], m['t'], f"{m['vitima']} morreu para {m['matador']}; não trocada pela regra do placar") for rd, m in nao]),
        taxa('kills_troca', 'Trade kills: eliminações que foram troca', len(tk), len(kills),
             metodo=f'regra estatística do placar: eliminações do seu time do matador de um colega em até {janela:g} s ÷ eliminações do seu time.', limitacoes=lim,
             evidencias=[kill_ev(rd, m) for rd, m in tk]),
        taxa('adv_trocadas', 'Trade deaths do adversário', sum(1 for _, m in adv_m if m['trocado']), len(adv_m),
             metodo=f'regra estatística do placar: mortes do adversário com o matador eliminado pelo time dele em até {janela:g} s ÷ mortes do adversário pelo seu time.', limitacoes=lim),
    ]
    out[0]['evidencias_rotulo'] = 'mortes não trocadas pela regra do placar'
    out[1]['evidencias_rotulo'] = 'trade kills pela regra do placar'
    # tempos das trade kills pela relação `vinga` (numa cadeia, dt_troca guarda a relação seguinte)
    dts = [(m.get('vinga') or {}).get('dt', m.get('dt_troca')) for rd, m in tk]
    dts = [d for d in dts if d is not None]
    excl = defaultdict(int)
    for rd in rounds:
        for m in rd['mortes']:
            if m['tipo'] != 'inimigo':
                excl[m['tipo']] += 1
    sem_par = sum(1 for _, m in mortes if m.get('vingada_sem_par'))
    # impacto da janela: reclassifica as mesmas mortes com cada janela
    imp = []
    for j in sorted(set(trocas_e.JANELAS) | set(trocas_e.JANELAS_ESTUDO) | {estudo_j}):
        tm = td = nm = nk = 0
        for rd in rounds:
            ms = trocas_e.classifica(_mortes_para(rd), j)
            for m in ms:
                if m['tipo'] != 'inimigo':
                    continue
                if m['tv'] == 'meu':
                    nm += 1
                    td += m['trade_death']
                if m['ta'] == 'meu':
                    nk += 1
                    tm += m['trade_kill']
        imp.append(dict(janela=j, trade_deaths=td, mortes=nm, pct_deaths=round(100.0 * td / nm, 1) if nm else None,
                        trade_kills=tm, kills=nk, pct_kills=round(100.0 * tm / nk, 1) if nk else None,
                        estatistica=j == janela, configurada=j == estudo_j, atual=j == estudo_j))
    return dict(metricas=out, distribuicao=trocas_e.distribuicao(dts, janela), janela=janela, janela_estudo=estudo_j, impacto=imp,
                excluidas=dict(excl), vingadas_sem_par=sem_par, taticas=taticas(rounds))


def _s(dt):
    return f'{dt:.1f} s'.replace('.', ',') if dt is not None else 'algum tempo'


# ------------------------------------------------- leitura tática das trocas (camada verificável, P2 etapa 7)
# As avaliações táticas (apoio, resposta, trade kill como evidência) leem só a camada verificável do contrato, com a
# cobertura do round (rounds.verificavel → fato_troca): troca comprovada, apoio de colega VIVO, póstumas, vingada sem par,
# sem troca e desconhecida ficam separados. Só a troca CONHECIDA (houve ou não houve) entra na base: a falta de
# informação no registro nunca vira falta de troca nem penaliza o jogador. Os indicadores históricos acima (regra do
# placar, ordem da lista) e o estudo de sensibilidade das janelas continuam à parte e não mudam.
CATEGORIAS = (
    ('apoio', 'Trocadas por colega vivo (apoio tático)'),
    ('auto_vinganca_postuma', 'Troca póstuma da própria vítima (não foi apoio de colega)'),
    ('colega_ja_morto', 'Troca póstuma de colega que já tinha morrido (não foi apoio de colega vivo)'),
    ('autoria_incerta', 'Trocadas, com autoria incerta (não dá para afirmar se o autor estava vivo)'),
    ('resposta_nao_identificada', 'Trocadas, sem identificar qual abate foi a resposta'),
    ('vingada_sem_par', 'Vingadas sem par: houve resposta, mas o abate trocou outra morte (não é falta de apoio)'),
    ('sem_troca', 'Sem troca: ninguém do time eliminou o matador na janela'),
    ('desconhecida', 'Troca desconhecida: o registro não basta para afirmar (fora da base; não é erro do jogador)'),
    ('nao_aplicavel', 'Troca não se aplica (team kill, suicídio, mundo ou fim do round)'),
)


def categoria(m):
    """Categoria tática da MORTE m (modelo do IGL) pela camada verificável."""
    e = m.get('troca_estado') or 'incerto'
    if e == 'houve':
        return {'colega_vivo': 'apoio', 'auto_vinganca_postuma': 'auto_vinganca_postuma', 'colega_ja_morto': 'colega_ja_morto',
                'incerta': 'autoria_incerta'}.get(m.get('troca_autoria'), 'resposta_nao_identificada')
    return {'vingada_sem_par': 'vingada_sem_par', 'nao_houve': 'sem_troca', 'nao_aplicavel': 'nao_aplicavel'}.get(e, 'desconhecida')


def _ev_morte(rd, m):
    c, mat, vit = categoria(m), m['matador'] or 'alguém', m['vitima']
    if c in ('apoio', 'auto_vinganca_postuma', 'colega_ja_morto', 'autoria_incerta') and m.get('troca_t') is not None:
        por = m.get('troca_por') or 'alguém do time'
        txt = {'apoio': f'{vit} morreu para {mat}; {por}, colega vivo, eliminou {mat} {_s(m.get("troca_dt"))} depois (apoio tático)',
               'auto_vinganca_postuma': f'{vit} morreu para {mat} e eliminou {mat} {_s(m.get("troca_dt"))} depois de morrer (troca póstuma da própria vítima; não foi apoio de colega)',
               'colega_ja_morto': f'{vit} morreu para {mat}; {por}, que já tinha morrido, eliminou {mat} {_s(m.get("troca_dt"))} depois (troca póstuma de colega; não foi apoio de colega vivo)',
               'autoria_incerta': f'{vit} morreu para {mat}; {por} eliminou {mat} {_s(m.get("troca_dt"))} depois, sem dar para afirmar se ainda estava vivo'}[c]
        return evidencia(rd['partida'], rd['r'], m['t'], txt, t2=m['troca_t'])
    mot = '; '.join(m.get('troca_motivos') or [])
    txt = {'resposta_nao_identificada': f'{vit} morreu para {mat}; alguém do time eliminou {mat} a tempo, sem dar para dizer qual abate foi a resposta',
           'vingada_sem_par': f'{vit} morreu para {mat}; houve resposta, mas o abate trocou outra morte (não é falta de apoio)',
           'sem_troca': f'{vit} morreu para {mat}; ninguém do time eliminou {mat} na janela (sem troca)',
           'desconhecida': f'{vit} morreu para {mat}; troca desconhecida' + (f' ({mot})' if mot else '') + ': falta informação no registro, não é erro do jogador',
           'nao_aplicavel': f'{vit} morreu para {mat}; troca não se aplica' + (f' ({mot})' if mot else '')}.get(c, f'{vit} morreu para {mat}')
    return evidencia(rd['partida'], rd['r'], m['t'], txt)


def _ev_abate(rd, m):
    alvo = m.get('vinga_vitima')
    if m.get('vinga_identificada') and alvo:
        aut = {'colega_vivo': '', 'auto_vinganca_postuma': ' (troca póstuma da própria vítima)', 'colega_ja_morto': ' (troca póstuma de colega)',
               'incerta': ' (autoria incerta)'}.get(m.get('vinga_autoria'), '')
        dt = m.get('vinga_dt')
        return evidencia(rd['partida'], rd['r'], (m['t'] - dt) if dt is not None else m['t'],
                         f"{m['matador']} eliminou {m['vitima']}, matador de {alvo}, {_s(dt)} depois{aut}", t2=m['t'] if dt is not None else None)
    return evidencia(rd['partida'], rd['r'], m['t'], f"{m['matador']} eliminou {m['vitima']}: trade kill comprovada, mas o registro não permite dizer qual morte de colega ela vingou")


def taticas(rounds):
    """Leitura tática das trocas (camada verificável): taxas com a base só nas trocas conhecidas e as categorias com
    as evidências (cada uma abre no Replay)."""
    meu_m = [(rd, m) for rd in rounds for m in rd['mortes'] if m['time_vitima'] == 'meu']
    adv_m = [(rd, m) for rd in rounds for m in rd['mortes'] if m['time_vitima'] == 'adv']
    conh = lambda xs: [(rd, m) for rd, m in xs if m.get('troca_estado') in ('houve', 'nao_houve')]  # noqa: E731
    meu_k = [(rd, m) for rd in rounds for m in rd['mortes'] if m['time_matador'] == 'meu' and m['tipo'] == 'inimigo']
    k_conh = [(rd, m) for rd, m in meu_k if m.get('vinga_estado') in ('houve', 'nao_houve')]
    cat = defaultdict(list)
    for rd, m in meu_m:
        cat[categoria(m)].append((rd, m))
    houve = [x for x in conh(meu_m) if x[1]['troca_estado'] == 'houve']
    base = ('Leitura tática pela fonte (camada verificável do contrato de trocas), com a cobertura do round. '
            'Só as mortes com a troca conhecida (houve ou não houve) entram na base; vingada sem par, troca desconhecida e não se aplica ficam fora, '
            'nunca como falta de troca. No apoio de colega vivo, a base tem só as trocas com a autoria conhecida.')
    lim = [base, 'A falta de informação no registro (eliminações ausentes, ordem sem tick, equipe desconhecida) nunca conta contra o jogador.',
           'Ausência de troca não prova que havia chance real de trocar.']
    out = [
        taxa('tat_trocadas', 'Mortes do seu time com troca comprovada', len(houve), len(conh(meu_m)),
             metodo='mortes do seu time com troca comprovada pela fonte ÷ mortes do seu time com a troca conhecida.', limitacoes=lim,
             evidencias=[_ev_morte(rd, m) for rd, m in cat['sem_troca']]),
        taxa('tat_apoio', 'Mortes do seu time trocadas por colega vivo (apoio tático)', len(cat['apoio']), sum(1 for _, m in meu_m if apoio_conhecido(m)),
             metodo='mortes do seu time trocadas por um colega vivo ÷ mortes do seu time sem troca ou trocadas com a autoria conhecida. As trocas póstumas não são apoio; '
                    'as de autoria incerta e as sem a resposta identificada ficam fora da base (não se sabe se foram apoio).',
             limitacoes=lim, evidencias=[_ev_morte(rd, m) for rd, m in cat['apoio']]),
        taxa('tat_kills_troca', 'Trade kills comprovadas do seu time', sum(1 for _, m in k_conh if m['vinga_estado'] == 'houve'), len(k_conh),
             metodo='eliminações do seu time que comprovadamente trocaram a morte de um colega ÷ eliminações do seu time com esse fato conhecido.',
             limitacoes=lim, evidencias=[_ev_abate(rd, m) for rd, m in k_conh if m['vinga_estado'] == 'houve']),
        taxa('tat_adv_trocadas', 'Mortes do adversário com troca comprovada', sum(1 for _, m in conh(adv_m) if m['troca_estado'] == 'houve'), len(conh(adv_m)),
             metodo='mortes do adversário com troca comprovada pela fonte ÷ mortes do adversário com a troca conhecida.', limitacoes=lim),
    ]
    for m, r in zip(out, ('mortes sem troca', 'trocas por colega vivo', 'trade kills comprovadas', None)):
        if r:
            m['evidencias_rotulo'] = r   # a gaveta diz o que lista (em tat_trocadas são as mortes sem troca, não o numerador)
    return dict(metricas=out, mortes=len(meu_m), base=len(conh(meu_m)), base_apoio=sum(1 for _, m in meu_m if apoio_conhecido(m)),
                categorias=[dict(chave=c, nome=n, n=len(cat[c]), evidencias=[_ev_morte(rd, m) for rd, m in cat[c]]) for c, n in CATEGORIAS],
                abates=dict(total=len(meu_k), comprovadas=sum(1 for _, m in meu_k if m.get('vinga_estado') == 'houve'),
                            sem_vitima_identificada=sum(1 for _, m in meu_k if m.get('vinga_estado') == 'houve' and not m.get('vinga_identificada')),
                            desconhecidas=sum(1 for _, m in meu_k if m.get('vinga_estado') not in ('houve', 'nao_houve'))))


# ---------------------------------------------------------------- visão geral
INDISPONIVEIS = [
    ('controle_mapa', 'Controle de mapa', 'Fase 4: precisa das regiões do mapa e de visibilidade por round.'),
    ('eficiencia_util', 'Eficiência de utilitárias do time', 'Fase 4: hoje há só a contagem individual (aba Utilitárias), sem ligação com o objetivo do round.'),
    ('regularidade', 'Regularidade das estratégias', 'Fase 3/4: depende do Playbook e de rounds com estratégia registrada.'),
    ('previsibilidade', 'Previsibilidade tática', 'Fase 4: depende do reconhecimento de distribuições iniciais.'),
    ('adaptacao', 'Capacidade de adaptação', 'Fase 4: depende da comparação entre planejamento e execução.'),
    ('mudancas', 'Frequência de mudanças de estratégia', 'Precisa de chamadas registradas (anotações manuais ou comunicação).'),
    ('equipe', 'Partidas com equipe completa x aleatórios', 'Defina a sua equipe (SteamIDs) para separar as partidas; ainda não há esse cadastro.'),
]


def _mmss(t):
    if t is None:
        return '—'
    s = max(0, int(math.ceil(round(TEMPO_ROUND - float(t), 6))))  # mesma regra do Replay: arredonda para cima
    return f'{s // 60}:{s % 60:02d}'


def visao_geral(modelos, rounds):
    v = [rd for rd in rounds if rd['ganhou']]
    tr = [rd for rd in rounds if rd['lado'] == 'TR']
    ct = [rd for rd in rounds if rd['lado'] == 'CT']
    base = [
        metrica('partidas', 'Partidas analisadas', len(modelos), n=len(modelos), origem=OBSERVADO, metodo='partidas no recorte.'),
        metrica('rounds', 'Rounds analisados', len(rounds), n=len(rounds), origem=OBSERVADO, metodo='rounds no recorte.'),
        taxa('win', 'Taxa de vitória (rounds)', len(v), len(rounds), metodo='rounds vencidos ÷ rounds.', origem=CALCULADO),
        taxa('win_tr', 'Vitória no TR', sum(1 for rd in tr if rd['ganhou']), len(tr), metodo='rounds TR vencidos ÷ rounds TR.'),
        taxa('win_ct', 'Vitória no CT', sum(1 for rd in ct if rd['ganhou']), len(ct), metodo='rounds CT vencidos ÷ rounds CT.'),
    ]
    num = indicadores_numericos(rounds)
    tem = tempo(rounds)
    pp = posplant(rounds)
    eco = economia(rounds)
    T = trades(rounds)
    trd = T['taticas']['metricas'] + T['metricas']   # leitura tática (verificável) e, à parte, os indicadores históricos
    vt = vantagens(rounds)['indicadores']
    todas = base + num + tem['metricas'] + pp['metricas'] + eco + trd + [m for m in vt if m['chave'] in ('prim_elim', 'conv_prim_elim', 'rec_prim_morte')]
    fortes, prioridades = _leitura(todas, modelos)
    avisos = sorted({a for m in modelos for a in m.get('avisos', [])})
    return dict(metricas=todas, fortes=fortes, prioridades=prioridades,
                indisponiveis=[indisponivel(k, n, mt) for k, n, mt in INDISPONIVEIS], avisos=avisos)


FACIL = {'tat_trocadas': 'alta', 'trocadas': 'alta', 'antieco': 'alta', 'por_tempo': 'média', 'posplant': 'média', 'c5x4': 'média', 'c5x3': 'média', 'conv_vant': 'média', 'retake': 'baixa'}


def _leitura(metricas, modelos, minimo=None):
    """Pontos fortes e até 5 prioridades, só com objetivos explícitos (METAS) e amostra mínima."""
    from .confiab import PARAM
    minimo = minimo or PARAM['minimo']
    fortes, prio = [], []
    for m in metricas:
        alvo = m.get('alvo')
        if alvo is None or m['valor'] is None or (m['n'] or 0) < minimo:
            continue
        menor = m.get('menor_melhor')
        bom = m['valor'] <= alvo if menor else m['valor'] >= alvo
        ev = m.get('evidencias') or []
        recorr = len({e['partida'] for e in ev})
        if bom:
            ic = m.get('ic')
            ind_ = ' Indicativo: o objetivo ainda cabe no intervalo de incerteza.' if ic and ic[0] <= alvo <= ic[1] else ''
            fortes.append(dict(chave=m['chave'], texto=f"{m['nome']}: {m['valor']:.1f}% ({m['num']} de {m['den']}), dentro do objetivo de {'até ' if menor else ''}{alvo:.0f}%.{ind_}",
                               confianca=m['confianca'], metrica=m['chave']))
        else:
            falta = abs(m['valor'] - alvo) / 100.0
            casos = len(ev)
            ic = m.get('ic')
            prio.append(dict(chave=m['chave'], titulo=m['nome'], indicativa=bool(ic and ic[0] <= alvo <= ic[1]),
                             texto=f"{m['valor']:.1f}% ({m['num']} de {m['den']}); objetivo experimental {'até ' if menor else ''}{alvo:.0f}%.",
                             frequencia=casos, impacto=round(falta * (m['den'] or 0), 1), recorrencia=recorr, facilidade=FACIL.get(m['chave'], 'média'),
                             confianca=m['confianca'], evidencias=ev, metrica=m['chave']))
    prio.sort(key=lambda p: (p['indicativa'], -p['impacto'], -p['recorrencia']))
    return fortes, prio[:5]
