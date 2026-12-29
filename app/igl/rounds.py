"""Modelo de round do módulo IGL, montado a partir do que o analisador já grava (sem reler a demo).

Fontes:
- rp/deb_<k>.json: rounds_deb (lado, resultado, motivo, plant), kills_all (sequência de mortes), placar (elenco com
  SteamID e time), economia (valor de equipamento e caixa observados no jogo).
- rp/rp_<k>.json (replaydata): posição do plant, posições a cada 0,25 s e acertos, para o pós-plant e o retake.

Identidade e trocas vêm do motor único (app/estat): o modelo não tem regra própria.
"""
import json
import os

from ..estat import economia as eco_e
from ..estat import ids, numerico, trocas
from ..correcoes import _rel, ids_evento
from . import config as cfg_m
from . import replaydata
from .confiab import VERSAO

TEMPO_ROUND = 115.0   # 1:55 de round regular no CS2 (MR12)
TEMPO_C4 = 40.0       # C4 explode 40 s depois do plant

_CACHE = {}


def _b(v):
    return v is True or str(v).lower() in ('true', '1', 'sim')


def _n(v):
    try:
        f = float(v)
        return f if f == f else None
    except (TypeError, ValueError):
        return None


def _site(radar, xy):
    if not xy or not radar or xy[0] is None:
        return None
    try:
        from ..motor import lugares
        nm = lugares.nome(radar, xy[0], xy[1]) or ''
    except Exception:
        return None
    s = nm.lower()
    if 'bombsite a' in s or s in ('a', 'site a', 'a site'):
        return 'A'
    if 'bombsite b' in s or s in ('b', 'site b', 'b site'):
        return 'B'
    return nm or None


def _mt(f):
    return ids.assinatura(f)   # a mesma identidade de cache do servidor e da Central


def partida(k, deb, pasta, p=None, cfg=None):
    """Rounds da partida `k` no modelo do IGL. `deb` é o conteúdo de deb_<k>.json (ou None para ler); `p` a linha da partida."""
    cfg = cfg or cfg_m.PADRAO
    k = int(k)
    chave = (VERSAO, k, _mt(os.path.join(pasta, 'rp', f'deb_{k}.json')), _mt(os.path.join(pasta, 'rp', f'rp_{k}.json')), cfg_m.chave_modelo(cfg), MODELO_TROCAS)
    direto = deb is not None   # conteúdo recebido direto: nunca sai do cache do arquivo nem entra nele
    c = _CACHE.get(k)
    if not direto and c and c[0] == chave and chave[2] is not None:
        return c[1]
    if deb is None:
        deb = json.load(open(os.path.join(pasta, 'rp', f'deb_{k}.json'), encoding='utf-8'))
    mot = ids.identidade_arquivo(deb, k) if isinstance(deb, dict) else None
    if mot:   # identidade do ARQUIVO antes das linhas: deb de outra partida fica inteiro de fora (sem herdar o número)
        out = dict(partida=k, mapa=(p or {}).get('mapa', ''), data=(p or {}).get('data', ''), ts=(p or {}).get('ts'), rounds=[],
                   avisos=[f'partida {k}: {mot}; ficou de fora'], elenco=[], cobertura=None, ambiguos=[], bots=[], replay=False)
    else:
        out = _monta(k, deb, pasta, p or {}, cfg)
    if chave[2] is not None and not direto:
        _CACHE[k] = (chave, out)
    return out


def _economia(deb, k, n_rounds, lim):
    """(r, 'meu'|'adv') -> dict da compra pela regra única (fim do tempo de compra; senão 0,5 s após o freeze)."""
    return eco_e.por_time(deb.get('economia'), deb.get('eco_jog'), deb.get('placar', []), k, n_rounds, lim)


def mortes_round(ks, el, janela, ide=None):
    """Mortes de um round já filtradas, com identidade e classificação de troca do motor único. `ide`: identidade
    estável de cada linha (correcoes.ids_evento), levada às relações `vinga`/`vingada_por`."""
    ms = []
    for x in ks:
        a, v = ids.norm(x.get('a')), ids.norm(x.get('v'))
        amb = a in el['ambiguos'] or v in el['ambiguos']
        ms.append(dict(id=x.get('id_evento') or (ide or {}).get(id(x)), t=_n(x.get('t')) or 0.0, tempo_invalido=_n(x.get('t')) is None, a=(el['sid'].get(a) or ('nome:' + a)) if a else '',
                       v=el['sid'].get(v) or ('nome:' + v), ta=el['time'].get(a), tv=el['time'].get(v), ambigua=amb,
                       matador=x.get('a'), vitima=x.get('v'), abertura_gravada=_b(x.get('abertura')), arma=x.get('arma') or ''))
    return trocas.classifica(ms, janela)


MODELO_TROCAS = 2   # 2: cada morte leva também a leitura tática da camada verificável (P2 etapa 7)
SEM_CONTRATO = 'eliminação sem o contrato de trocas'


def verificavel(x):
    """Leitura tática da linha canônica `x` (synq._canonico: o mesmo contrato do servidor, com a cobertura do round):
    a morte (`troca_*`, de fato_troca.fato) e o abate (`vinga_*`, de fato_troca.fato_abate). Sem a linha, tudo fica
    desconhecido — nunca vira falta de troca."""
    f, a = (x or {}).get('troca_fato') or {}, (x or {}).get('vinga_fato') or {}
    tr = f.get('troca') if f.get('estado') == 'houve' else None
    return dict(troca_estado=f.get('estado') or 'incerto', troca_autoria=(tr or {}).get('autoria'),
                troca_por=(tr or {}).get('por'), troca_t=(tr or {}).get('t'), troca_dt=(tr or {}).get('dt'),
                troca_motivos=list(f.get('motivos') or ([] if x else [SEM_CONTRATO])),
                vinga_estado=a.get('estado') or 'incerto', vinga_identificada=bool(a.get('identificada')),
                vinga_autoria=a.get('autoria'), vinga_vitima=a.get('vitima'), vinga_dt=a.get('dt'),
                vinga_motivos=list(a.get('motivos') or ([] if x else [SEM_CONTRATO])))


POSTUMAS = ('auto_vinganca_postuma', 'colega_ja_morto')


def trade_kill(m):
    """O abate m é trade kill comprovada pela fonte (camada verificável)?"""
    return m.get('vinga_estado') == 'houve'


AUTORIAS_CONHECIDAS = ('colega_vivo',) + POSTUMAS


def trade_kill_em_jogo(m):
    """Trade kill comprovada feita por quem comprovadamente estava em jogo (autoria colega vivo). As póstumas contam no
    placar, mas não descrevem a ação tática de trocar o colega; autoria incerta ou não identificada não é afirmada."""
    return trade_kill(m) and m.get('vinga_autoria') == 'colega_vivo'


def trade_kill_conhecida(m):
    """Base das trade kills em jogo: o abate sem troca comprovada ou com a autoria conhecida (incerta e não
    identificada ficam fora: a falta de informação não conta contra quem eliminou)."""
    return m.get('vinga_estado') == 'nao_houve' or (trade_kill(m) and m.get('vinga_autoria') in AUTORIAS_CONHECIDAS)


def apoio_conhecido(m):
    """Base do apoio de colega vivo: a morte sem troca comprovada ou trocada com a autoria conhecida (autoria incerta e
    resposta não identificada ficam fora: não se sabe se foi apoio)."""
    return m.get('troca_estado') == 'nao_houve' or (m.get('troca_estado') == 'houve' and m.get('troca_autoria') in AUTORIAS_CONHECIDAS)


def sem_troca(m):
    """A falta de troca da morte m é comprovada (sem troca). Desconhecida, vingada sem par e não se aplica: nunca."""
    return m.get('troca_estado') == 'nao_houve'


def apoio(m):
    """A morte m foi trocada por colega vivo (o único apoio tático)."""
    return m.get('troca_estado') == 'houve' and m.get('troca_autoria') == 'colega_vivo'


def conhecida(m, lado='troca'):
    return m.get(lado + '_estado') in ('houve', 'nao_houve')


def _canonicas(deb, k, avisos):
    """{id_evento: linha canônica} da partida (o mesmo contrato e a mesma cobertura do servidor e da Central)."""
    from ..synq import _canonico
    try:
        return {x['id_evento']: x for x in _canonico(deb, k) if isinstance(x, dict) and x.get('id_evento')}
    except Exception as e:  # sem o contrato, a leitura tática fica desconhecida (os indicadores históricos continuam)
        avisos.append(f'sem o contrato de trocas ({type(e).__name__}): a leitura tática das trocas fica desconhecida')
        return {}


TABELAS_DA_PARTIDA = ('kills_all', 'rounds_deb', 'placar', 'economia', 'eco_jog', 'nota_rounds', 'neblina')


def da_partida(deb, k):
    """Tabelas do deb_<k>.json só com as linhas da partida k (estat.ids.da_partida: a regra única do servidor e da
    Central; dados antigos sem o campo valem o número do arquivo, linhas de outra partida ficam de fora). Aceita o
    arquivo no formato com `tabelas`. Nunca altera o conteúdo recebido."""
    d = tabelas(deb)
    return dict(d, **{n: ids.da_partida(d.get(n), k) for n in TABELAS_DA_PARTIDA if n in d})


def tabelas(deb):
    """As tabelas do deb_<k>.json como o servidor as lê: as do topo; só sem nenhuma tabela no topo, as de `tabelas`
    (formato antigo). Conteúdo malformado: {}."""
    return ids.tabelas_deb(deb)


def _r(x):
    """Round da linha pela gramática única (inteiro exato); ilegível: None."""
    from ..correcoes import rodada
    return rodada(x) if isinstance(x, dict) else None


def _monta(k, deb, pasta, p, cfg):
    # o contrato canônico lê as tabelas cruas (a mesma entrada do servidor e da Central): linhas de outra partida ou que
    # não são registro deixam a cobertura parcial; o modelo do IGL usa só as linhas da partida
    bruto = tabelas(deb)
    deb = da_partida(deb, k)
    el = ids.elenco(deb.get('placar', []), k)
    avisos = list(el['avisos'])
    kills = {}
    for x in deb.get('kills_all', []):
        if not _b(x.get('valida', True)) or _b(x.get('pos_round')) or _r(x) is None:   # round ilegível: de round nenhum
            continue
        kills.setdefault(_r(x), []).append(x)
    rp = replaydata.carrega(pasta, k)
    radar = (rp or {}).get('radar') or p.get('radar')
    plants = {e['r']: (e['x'], e['y']) for e in (rp or {}).get('eventos', []) if e['tipo'] == 'plant'}
    rds = [rd for rd in deb.get('rounds_deb', []) if _r(rd) is not None]
    ecom = _economia(deb, k, len(rds), cfg['economia'])
    if not ecom:
        avisos.append('sem a tabela de economia do jogo: compra pela estimativa do Debrief')
    janela = trocas.JANELA_ESTATISTICA  # fixa (D1): a configuração do IGL só entra no estudo de sensibilidade
    pres = ids.presentes_por_round(rp, el)
    fora = sorted({r for r, (a, b) in pres.items() if (a, b) != (el['n_meu'], el['n_adv'])})
    if fora:
        avisos.append(f'{len(fora)} round(s) com outro número de jogadores (saída, entrada ou reconexão): começam pela presença observada no replay')
    ide = ids_evento(deb.get('kills_all', []), k)
    can = _canonicas(bruto, k, avisos)
    rounds = []
    for rd in rds:
        r = _r(rd)
        ks = sorted(kills.get(r, []), key=lambda x: _n(x.get('t')) or 0)
        plant_t = _n(rd.get('plant'))
        plant_time = el['time'].get(ids.norm(rd.get('plant_quem'))) if rd.get('plant_quem') else None
        if plant_t is not None and plant_time is None:
            plant_time = 'meu' if rd.get('lado') == 'TR' else 'adv'  # só o lado TR planta
        ms = mortes_round(ks, el, janela, ide)
        n0 = pres.get(r, (el['n_meu'], el['n_adv']))
        estados, desconhecidos, usadas = numerico.estados(ms, n0[0], n0[1], plant_t)
        mortes = [dict(t=m['t'], vitima=m['vitima'], vitima_sid=m['v'], time_vitima=m['tv'], matador=m['matador'],
                       matador_sid=m['a'], time_matador=m['ta'], tipo=m['tipo'], troca=m['trade_kill'], trocado=m['trade_death'],
                       dt_troca=m['dt'], vingada_sem_par=m['vingada_sem_par'], arma=m.get('arma', ''),
                       # relações independentes (P2): dt_troca acima fica só por compatibilidade
                       id_evento=m.get('id'), vinga=_rel(m['vinga']), vingada_por=_rel(m['vingada_por']),
                       # leitura TÁTICA (camada verificável, P2 etapa 7): é a que as avaliações usam
                       **verificavel(can.get(m.get('id')))) for m in usadas]
        prim = next((m for m in mortes if m['tipo'] == 'inimigo'), None)
        vivos_plant = None
        if plant_t is not None:
            e = [s for s in estados if s['t'] <= plant_t][-1]
            vivos_plant = (e['meu'], e['adv'])
        em, ea = ecom.get((r, 'meu')), ecom.get((r, 'adv'))
        compra_meu = em['classe'] if em else (rd.get('compra_meu') or None)
        compra_adv = ea['classe'] if ea else (rd.get('compra_adv') or None)
        xy = plants.get(r)
        rounds.append(dict(
            partida=k, r=r, placar_antes=rd.get('placar_antes') or '', mapa=p.get('mapa', '') or (rp or {}).get('mapa', ''), data=p.get('data', ''), ts=p.get('ts'), lado=rd.get('lado'),
            ganhou=_b(rd.get('ganhou')), motivo=rd.get('motivo') or '', t_fim=_n(rd.get('t_fim')),
            compra_meu=compra_meu, compra_adv=compra_adv, compra_origem='OBSERVADO' if em and ea else 'CALCULADO',
            compra_instante=(em or {}).get('instante'), compra_incerta=bool((em or {}).get('incerta') or (ea or {}).get('incerta')),
            eq_meu=em['eq'] if em else _n(rd.get('eq_meu')), eq_adv=ea['eq'] if ea else _n(rd.get('eq_adv')),
            caixa_meu=em['caixa'] if em else None, caixa_adv=ea['caixa'] if ea else None,
            plant_t=plant_t, plant_time=plant_time, plant_xy=xy, site=_site(radar, xy) if plant_t is not None else None,
            vivos_plant=vivos_plant, defuse_t=_n(rd.get('defuse')),
            primeira=None if not prim else ('meu' if prim['time_matador'] == 'meu' else 'adv'), primeira_t=prim['t'] if prim else None,
            estados=estados, mortes=mortes, eventos_sem_time=desconhecidos,
            pp=_posplant_fatos(rp, r, plant_t, xy, _n(rd.get('t_fim')), cfg['retake']) if plant_t is not None else None))
    cob = ids.cobertura([x for ks in kills.values() for x in ks], el)
    return dict(partida=k, mapa=p.get('mapa', '') or (rp or {}).get('mapa', ''), data=p.get('data', ''), ts=p.get('ts'), placar=p.get('placar', ''),
                rounds=rounds, avisos=avisos, cobertura=cob, replay=rp is not None,
                elenco=[dict(nome=n, steamid=el['sid'].get(n, ''), time=el['time'][n]) for n in el['time']],
                ambiguos=sorted(el['ambiguos']), bots=sorted(el['bots']))


def _posplant_fatos(rp, r, plant_t, xy, t_fim, crit):
    """Fatos observados depois do plant, do ponto de vista dos CT (quem defende a bomba)."""
    if not rp or not xy or xy[0] is None:
        return dict(cobertura=False)
    mpp = replaydata.m_por_px(rp)
    ps = [p for (rr, p) in rp['quadros'] if rr == r]
    ct = [p for p in ps if replaydata.time_no_round(rp, r, p) == 3]
    trs = [p for p in ps if replaydata.time_no_round(rp, r, p) == 2]
    if not ct:
        return dict(cobertura=False)
    fim = t_fim if t_fim is not None else plant_t + TEMPO_C4
    dano = [a for a in rp['acertos'] if a[0] == r and a[1] is not None and plant_t <= a[1] <= fim + 0.01 and a[2] in ct and a[3] in trs]
    min_d, vivos_fim, longe_fim, vivos_plant = None, 0, True, 0
    for p in ct:
        tr = [x for x in replaydata.trilha(rp, r, p) if x[0] >= plant_t - 0.01 and x[0] <= fim + 0.01]
        vivo = [x for x in tr if x[3] is None or x[3] > 0]
        if vivo and vivo[0][0] <= plant_t + 0.3:
            vivos_plant += 1
        for t, x, y, hp in vivo:
            d = ((x - xy[0]) ** 2 + (y - xy[1]) ** 2) ** 0.5 * mpp
            min_d = d if min_d is None or d < min_d else min_d
        ult = vivo[-1] if vivo else None
        if ult and ult[0] >= fim - 0.6:
            vivos_fim += 1
            d = ((ult[1] - xy[0]) ** 2 + (ult[2] - xy[1]) ** 2) ** 0.5 * mpp
            if d < crit['raio_save_m']:
                longe_fim = False
    kills_ct = [e for e in rp['eventos'] if e['r'] == r and e['tipo'] == 'kill' and e['t'] is not None and plant_t <= e['t'] <= fim + 0.01]
    return dict(cobertura=True, ct_vivos_plant=vivos_plant, ct_dano=round(sum(a[4] for a in dano)), ct_acertos=len(dano),
                ct_min_dist_m=None if min_d is None else round(min_d, 1), ct_vivos_fim=vivos_fim, ct_longe_fim=bool(vivos_fim and longe_fim),
                mortes_pos=len(kills_ct))


def vivos_no_fim(rd):
    e = rd['estados'][-1]
    return e['meu'], e['adv']
