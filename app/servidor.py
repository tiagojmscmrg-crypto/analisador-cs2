"""Servidor local (só neste computador) que entrega o painel e os dados analisados."""
import json
import mimetypes
import os
import re
import threading
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from . import analisador, atualizador, backup, config
from .motor.recursos import recurso, web
from .versao import VERSAO

mimetypes.add_type('application/javascript', '.js')
mimetypes.add_type('text/css', '.css')
mimetypes.add_type('image/png', '.png')
mimetypes.add_type('font/woff2', '.woff2')
mimetypes.add_type('image/svg+xml', '.svg')
mimetypes.add_type('image/webp', '.webp')
mimetypes.add_type('image/gif', '.gif')
JANELA = {'w': None}  # janela do pywebview (para o seletor de pasta)


def _exemplo(arq, vazio):
    try:
        return json.load(open(recurso(arq), encoding='utf-8'))
    except (OSError, ValueError):
        return vazio


NOME_ERRO = {
    'sozinho': ('Morreu sozinho, longe do time', 'Jogue a até uns 10 m de um colega, perto o bastante para ele trocar a sua morte.'),
    'flash_aliado': ('Flash que cegou o próprio time', 'Avise antes de soltar e jogue a flash por cima do colega, não na frente dele.'),
    'abertura': ('Perdeu o primeiro duelo do round', 'Na abertura, jogue com apoio ou com utilitária antes de pegar o ângulo.'),
    'entrada': ('Entrou no bomb sem utilitária', 'Antes de entrar, gaste ao menos uma flash ou smoke para cobrir o ângulo principal.'),
    'he': ('Ficou parado na linha da HE', 'Ao ouvir a HE quicar, saia do lugar.'),
    'bolso': ('Morreu com granadas no bolso', 'Use a utilitária antes de pegar o duelo: uma granada guardada não ajuda o time depois que você morre.'),
    'fogo': ('Ficou parado no fogo', 'Saia do molotov na hora, mesmo perdendo a posição.'),
}
_CACHE_TREINO = {}


def _treino(n=10):
    """Os erros que mais se repetem nas últimas partidas, a partir do Coach."""
    P = analisador.partidas()[-n:]
    pd_ = config.pasta_dados()
    from .estat.ids import assinatura
    # os erros "Sozinho" dependem do kills_all (deb_<k>.json) além do Coach (rp_<k>.json); a assinatura muda quando o
    # arquivo é substituído, mesmo com a data de modificação preservada
    chave = tuple((r['partida'], assinatura(os.path.join(pd_, 'rp', f"rp_{r['partida']}.json")), assinatura(os.path.join(pd_, 'rp', f"deb_{r['partida']}.json"))) for r in P)
    if _CACHE_TREINO.get('k') == chave:
        return _CACHE_TREINO['v']
    from .motor.pacote import ler_json
    grupos = {}
    com_coach = 0
    for r in P:
        p = os.path.join(pd_, 'rp', f"rp_{r['partida']}.json")
        if not os.path.exists(p) or _rp_fora(pd_, r['partida']):   # Replay de outra partida: nunca entra nesta
            continue
        T = ler_json(p)['tabelas'].get('replay_momentos') or {'c': [], 'v': []}
        if T['v']:
            com_coach += 1
        # os erros "Sozinho" (o motor decidia "ninguém trocou" com regra própria) pelo fato canônico de troca
        for m in _momentos([dict(zip(T['c'], v), partida=r['partida']) for v in T['v']]):
            if m.get('tipo') != 'erro':
                continue
            g = grupos.setdefault(m.get('cat') or 'outro', {'cat': m.get('cat') or 'outro', 'n': 0, 'partidas': set(), 'titulos': {}, 'dica': '', 'lances': []})
            g['n'] += 1
            g['partidas'].add(r['partida'])
            g['titulos'][m.get('titulo', '')] = g['titulos'].get(m.get('titulo', ''), 0) + 1
            if not g['dica'] and m.get('corrigir'):
                g['dica'] = m['corrigir']
            g['lances'].append({'k': r['partida'], 'r': m.get('r'), 't': m.get('t'), 'titulo': m.get('titulo', ''), 'mapa': r['mapa'], 'radar': r.get('radar'), 'data': r.get('data', ''), 'delta': m.get('delta')})
    out = []
    for g in sorted(grupos.values(), key=lambda g: -g['n']):
        nome, dica = NOME_ERRO.get(g['cat'], (max(g['titulos'], key=g['titulos'].get) if g['titulos'] else g['cat'], ''))
        top = sorted(g['titulos'].items(), key=lambda x: -x[1])[:3]
        out.append({'cat': g['cat'], 'nome': nome, 'n': g['n'], 'partidas': len(g['partidas']), 'dica': dica or g['dica'],
                    'onde': [{'titulo': t, 'n': c, 'radar': next((l['radar'] for l in g['lances'] if l['titulo'] == t), None)} for t, c in top],
                    'lances': sorted(g['lances'], key=lambda l: (-l['k'], l['r'] or 0))})
    res = {'n_partidas': len(P), 'com_coach': com_coach, 'erros': out}
    _CACHE_TREINO.update(k=chave, v=res)
    return res


_ID_RP = {}   # caminho -> (mtime_ns, tamanho, motivo): a identidade de cada rp_<k>.json, lida uma vez enquanto não mudar


def _rp_fora(pd_, k):
    """Motivo pelo qual rp_<k>.json NÃO é da partida k (estat.ids.identidade_arquivo: cabeçalho de outra partida ou
    ilegível), ou None (é da partida, ou não existe). Vale para o Replay, o Coach, o treino e as assistências do KAST."""
    from .estat.ids import identidade_arquivo
    from .motor.pacote import ler_json
    f = os.path.join(pd_, 'rp', f'rp_{k}.json')
    from .estat.ids import assinatura
    a = assinatura(f)
    if a is None:
        return None
    c = _ID_RP.get(f)
    if c and c[0] == a:
        return c[1]
    try:
        mot = identidade_arquivo(ler_json(f), k)
    except Exception:   # ilegível: cada leitor trata como já tratava (arquivo ilegível)
        mot = None
    _ID_RP[f] = (a, mot)
    return mot


_CACHE_DEB = {}
DEB = ('lances', 'rounds_deb', 'decisoes', 'gran_efeito', 'gran_sem_estouro', 'placar', 'kills_all', 'nota_rounds', 'economia', 'eco_jog', 'compras_conselho',
       'posicao_tempo', 'lineups', 'mira_jogadores', 'mortes_causa', 'duelos', 'mira_trilha', 'lances_vis', 'lances_traj', 'neblina', 'corpo', 'spray', 'trocas_ctx')
# tabelas do Coach de cada partida, juntas (o painel chama de all_momentos, all_resumo e all_prob)
ALL = {'all_momentos': 'replay_momentos', 'all_resumo': 'replay_resumo', 'all_prob': 'replay_prob'}
# conjuntos do painel online que o programa não gera: vazios, para as telas mostrarem o aviso em vez de "Carregando"
VAZIOS = ('posicoes', 'custo_mortes', 'custo_causas', 'custo_decisoes', 'quiz', 'metas', 'metas_partida', 'lupa')
_CACHE_ALL = {}


def _all(nome):
    """Momentos, veredito e chance de vitória de todas as partidas, com a coluna partida."""
    pd_ = config.pasta_dados()
    ks = sorted(r['partida'] for r in analisador.partidas())
    arqs = [(k, os.path.join(pd_, 'rp', f'rp_{k}.json')) for k in ks]
    from .estat.ids import assinatura
    chave = (nome, tuple((k, assinatura(a)) for k, a in arqs))   # muda com o arquivo substituído (mesmo com a data preservada)
    if _CACHE_ALL.get(nome, {}).get('k') == chave:
        return _momentos(_CACHE_ALL[nome]['v']) if nome == 'all_momentos' else _CACHE_ALL[nome]['v']
    from .motor.pacote import ler_json
    out = []
    for k, a in arqs:
        if not os.path.exists(a):
            continue
        try:
            if _rp_fora(pd_, k):   # Replay de outra partida: nunca entra nesta
                continue
            t = ler_json(a)['tabelas'].get(ALL[nome])
        except (OSError, ValueError):
            continue
        if not t:
            continue
        for v in t['v']:
            row = dict(zip(t['c'], v))
            if nome == 'all_prob':
                try:  # meio segundo de resolução basta para as curvas da partida
                    if round(float(row['t']) * 2) % 2:
                        continue
                except (TypeError, ValueError, KeyError):
                    pass
            row['partida'] = k
            out.append(row)
    _CACHE_ALL[nome] = {'k': chave, 'v': out}
    return _momentos(out) if nome == 'all_momentos' else out


def _momentos(out):
    """Momentos do Coach com a troca do contrato canônico (fato_troca.corrige_momentos, idempotente: lê o gravado).
    Sem o contrato, o momento de troca fica marcado como não conferido."""
    from .fato_troca import corrige_momentos, momentos_sem_contrato
    try:
        ks = _deb('kills_all')
        if not any(isinstance(x, dict) and 'troca_fato' in x for x in ks) and ks:
            raise RuntimeError('sem o contrato de trocas')
        return corrige_momentos(out, ks, _deb('placar'))
    except Exception:
        return momentos_sem_contrato(out)


def _agrupa_lineups(L):
    """Mesmo mapa e tipo, lançamento a menos de 80 u e destino a menos de 200 u: o mesmo lineup."""
    import math
    gid = 0
    for x in L:
        x['grupo'] = -1
    for i, a in enumerate(L):
        if a['grupo'] >= 0:
            continue
        a['grupo'] = gid
        for b in L[i + 1:]:
            if b['grupo'] < 0 and b['radar'] == a['radar'] and b['tipo'] == a['tipo'] and \
                    math.hypot(b['wx'] - a['wx'], b['wy'] - a['wy']) < 80 and math.hypot(b['lwx'] - a['lwx'], b['lwy'] - a['lwy']) < 200:
                b['grupo'] = gid
        gid += 1
    return L


_CONTAS = {}


def _contas():
    import time as _t
    if _t.time() - _CONTAS.get('t', 0) > 60:
        try:
            _CONTAS.update(t=_t.time(), v=config.contas_steam())
        except Exception:
            _CONTAS.update(t=_t.time(), v=[])
    return _CONTAS['v']


# tabelas do Debrief que as telas e as notas agrupam por partida: a linha sem o campo recebe a partida do arquivo
PARTIDA_DO_ARQUIVO = ('kills_all', 'placar', 'nota_rounds', 'rounds_deb', 'mortes_causa', 'lances', 'mira_jogadores', 'compras_conselho',
                      'economia', 'eco_jog')


def _normaliza_partida(linhas, k, tabela, exclusoes, preenche=False):
    """Partida de cada linha de rp/deb_<k>.json pela gramática única (estat.ids.partida: inteiro exato). O arquivo é a
    origem confiável: campo ausente (só nas tabelas em que o contrato o prevê) ou ilegível vale a partida do arquivo;
    linha de outra partida fica de fora (nunca se misturam eventos de partidas diferentes). Devolve (linhas, motivo da
    cobertura parcial ou None)."""
    from .estat import ids
    out, parcial = [], None
    for x in linhas:
        if not isinstance(x, dict):
            exclusoes.append(dict(partida=k, tabela=tabela, motivo='linha que não é registro'))
            parcial = 'linha que não é registro'
            continue
        v = x.get('partida')
        if v is None or (isinstance(v, str) and not v.strip()):
            if preenche:
                # partida antiga sem o campo: a linha recebe o número do arquivo. Sem isso, o contrato de troca
                # juntava todas essas partidas na partida 0 (rounds de jogos diferentes misturados, id_evento 0:r:o)
                x['partida'] = k
        else:
            kk = ids.inteiro(v)
            if kk is None:
                exclusoes.append(dict(partida=k, tabela=tabela, motivo='partida ilegível; vale a do arquivo', valor=repr(v)[:20]))
                x['partida'] = k
            elif kk != k:
                exclusoes.append(dict(partida=k, tabela=tabela, motivo='linha de outra partida no arquivo', valor=kk))
                parcial = 'linha de outra partida no arquivo'
                continue
            else:
                x['partida'] = kk
        out.append(x)
    return out, parcial


def _deb(nome):
    """Junta o Debrief de todas as partidas (rp/deb_<k>.json) num conjunto só."""
    pd_ = config.pasta_dados()
    ks = sorted(r['partida'] for r in analisador.partidas())
    arqs = [(k, os.path.join(pd_, 'rp', f'deb_{k}.json')) for k in ks]
    fc = os.path.join(pd_, 'igl_config.json')

    from .estat.ids import assinatura
    # a assinatura de cada deb_<k>.json e rp_<k>.json (identidade do Replay e assistências do KAST) e do igl_config:
    # muda com o arquivo substituído, mesmo com a data de modificação preservada
    chave = tuple((k, assinatura(a)) for k, a in arqs) + (assinatura(fc),) + \
        tuple((k, assinatura(os.path.join(pd_, 'rp', f'rp_{k}.json'))) for k in ks)
    if _CACHE_DEB.get('k') != chave:
        tudo = {n: [] for n in DEB}
        # o que cada arquivo trouxe, para o KAST não tomar fonte ausente por ausência comprovada; e o que ficou de fora
        cobertura, exclusoes = {}, []
        for k, a in arqs:
            if not os.path.exists(a):
                continue
            try:
                d = json.load(open(a, encoding='utf-8'))
                if not isinstance(d, dict):
                    raise ValueError('arquivo sem tabelas')
            except (OSError, ValueError):
                exclusoes.append(dict(partida=k, tabela='*', motivo='arquivo do Debrief ilegível'))
                continue
            # identidade do ARQUIVO antes da normalização das linhas: deb_<k>.json com o cabeçalho de outra partida
            # (ou ilegível) fica inteiro de fora — as linhas sem o campo nunca herdam o número do nome do arquivo
            from .estat.ids import identidade_arquivo
            mot = identidade_arquivo(d, k)
            if mot:
                exclusoes.append(dict(partida=k, tabela='*', motivo=mot))
                continue
            for n in DEB:
                tem = n in d
                v = d.get(n, [])
                try:
                    if isinstance(v, dict) and isinstance(v.get('c'), list):   # tabela compacta {c, v}: vira linhas como as demais
                        vv = v.get('v')   # só lista é tabela: {}, 0, '' ou None não são "tabela vazia"
                        v = [dict(zip(v['c'], x)) if isinstance(x, list) else x for x in vv] if isinstance(vv, list) else None
                except Exception:
                    v = None
                invalida = tem and not isinstance(v, list)
                if invalida:   # tabela que não dá para ler: só ela fica de fora (as outras partidas e tabelas seguem)
                    exclusoes.append(dict(partida=k, tabela=n, motivo='tabela inválida'))
                v = v if isinstance(v, list) else []
                v, parcial = _normaliza_partida(v, k, n, exclusoes, preenche=n in PARTIDA_DO_ARQUIVO)
                if n == 'kills_all':
                    cobertura[k] = dict(kills='ausente' if not tem else ('invalida' if invalida else 'ok'), parcial=parcial)
                tudo[n].extend(v)
        for k, _a in arqs:   # o Replay (rp_<k>.json) de outra partida também fica registrado
            mot = _rp_fora(pd_, k)
            if mot:
                exclusoes.append(dict(partida=k, tabela='replay', motivo=mot))
        tudo['exclusoes'] = exclusoes
        try:
            _agrupa_lineups(tudo['lineups'])
        except Exception:
            pass
        # motor estatístico único: troca (janela estatística fixa de 5 s, em todas as telas) e compra pelos parâmetros do IGL
        try:
            from .igl import config as igl_cfg
            cfg = igl_cfg.carrega(pd_)
        except Exception:
            cfg = None
        try:
            from .correcoes import corrige_troca
            from .estat.trocas import JANELA_ESTATISTICA
            corrige_troca(tudo['kills_all'], tudo['placar'], JANELA_ESTATISTICA)
            contrato = True
        except Exception:
            contrato = False
        # cobertura de cada round (correcoes.cobertura_rounds): calculada UMA vez, a mesma para o KAST e o fato de troca
        try:
            from .correcoes import cobertura_rounds
            cob_r = cobertura_rounds(tudo['kills_all'], tudo['nota_rounds'], tudo['placar'], cobertura) if contrato else None
        except Exception:
            cob_r = None
        # fato de troca por eliminação (fato_troca): Debrief (lances, rounds, momentos para rever) e causas de morte
        # passam a ler o contrato acima; o gravado fica em <campo>_gravado. Sem o contrato, a troca fica desconhecida
        # nessas tabelas (nunca o valor gravado sem marca)
        try:
            if not contrato:
                raise RuntimeError('sem o contrato de trocas')
            from .fato_troca import corrige_telas
            corrige_telas(tudo, cobertura, cob_r)
        except Exception:
            from .fato_troca import sem_contrato
            sem_contrato(tudo)
        # KAST v2 (definição única, estat.kast): lê o contrato de trocas acima; o valor gravado fica em kast_gravado
        tudo['kast_rounds'] = []
        try:
            if not contrato:
                raise RuntimeError('sem o contrato de trocas')
            from .correcoes import contadores_assist_replay, corrige_kast
            from .motor.pacote import ler_json

            def _assist_replay(k):
                f = os.path.join(pd_, 'rp', f'rp_{k}.json')
                if not os.path.exists(f) or _rp_fora(pd_, k):   # Replay de outra partida: sem as assistências dele
                    return {}
                return contadores_assist_replay(ler_json(f).get('tabelas') or {})
            tudo['kast_rounds'] = corrige_kast(tudo['kills_all'], tudo['nota_rounds'], tudo['placar'], _assist_replay, cobertura, exclusoes, cob_r)
        except Exception:
            # sem o cálculo (ou sem o contrato de trocas), o placar fica sem KAST (o gravado preservado ao lado), nunca a
            # versão gravada sem marca
            for p in tudo['placar']:
                if isinstance(p, dict):
                    if 'kast_gravado' not in p:
                        p['kast_gravado'], p['kast_pct_gravado'] = p.get('kast'), p.get('kast_pct')
                    p.update(kast=None, kast_pct=None, kast_v=None, kast_estado='sem_dados')
        try:
            from .correcoes import corrige_compras
            corrige_compras(tudo['rounds_deb'], tudo['economia'], cfg['economia'] if cfg else None, tudo['eco_jog'], tudo['placar'])
        except Exception:
            pass
        _CACHE_DEB.clear()
        _CACHE_DEB.update(k=chave, v=tudo)
    return _CACHE_DEB['v'][nome]


def _partidas_kast(P):
    """KAST do histórico (indice.linha.kast_rounds, gravado pelo motor) pela mesma versão do placar (KAST v2, calculado na
    leitura): o gravado fica em kast_rounds_gravado; partida sem o cálculo fica sem KAST, nunca com a versão antiga
    misturada às novas."""
    from .correcoes import _partida, logico
    try:
        eu = {_partida(x): x for x in _deb('placar') if logico(x.get('eu')) is True and _partida(x) is not None}
    except Exception:
        eu = {}   # sem o placar: o histórico fica sem KAST, nunca com o gravado como se fosse a versão nova
    for r in P:
        x = eu.get(_partida(r))
        if 'kast_rounds_gravado' not in r:
            r['kast_rounds_gravado'] = r.get('kast_rounds')
        if x is None or x.get('kast_v') is None:
            r.update(kast_rounds=None, kast_pct=None, kast_v=None, kast_estado='sem_dados', kast_base=None)
            continue
        # com rounds indeterminados o valor é só um limite: fica fora das médias e da evolução (faixa em min/max)
        ind = x.get('kast_estado') == 'indeterminado'
        # denominador único: a base do placar (rounds presentes do jogador), a mesma do placar, da Evolução e das notas
        base = x.get('kast_base')
        r.update(kast_rounds=None if ind else x.get('kast'), kast_v=x.get('kast_v'), kast_estado=x.get('kast_estado'),
                 kast_indeterminados=x.get('kast_indeterminados'), kast_estimados=x.get('kast_estimados'), kast_base=base,
                 kast_rounds_min=x.get('kast'), kast_rounds_max=None if x.get('kast') is None else x['kast'] + (x.get('kast_indeterminados') or 0))
        r['kast_pct'] = round(100 * r['kast_rounds'] / base, 1) if r['kast_rounds'] is not None and base else None
    return P


def _dados(nome):
    """Conteúdo de um conjunto de dados pelo nome que o painel usa (dash.data)."""
    pd_ = config.pasta_dados()
    if nome == 'partidas':
        return _partidas_kast(analisador.partidas())
    if nome in DEB or nome in ('kast_rounds', 'exclusoes'):
        return _deb(nome)
    m_ = re.match(r'rt_(\d+)_(\d+)$', nome)
    if m_:  # um round completo (Comparar rounds, A/B)
        from . import estudo
        return estudo.round_detalhe(int(m_.group(1)), int(m_.group(2)), pd_)
    if nome in ('reacao', 'situacoes', 'quando', 'mortes_treino', 'rounds_busca', 'trilhas', 'oportunidades', 'trilhas_pro', 'faceit', 'leitura', 'quiz_eco', 'relogio', 'jogadas_rank'):  # telas de estudo
        from . import estudo, notas
        P = analisador.partidas()
        if nome == 'rounds_busca':
            return estudo.rounds_busca(_deb, P, config.pasta_dados())
        if nome == 'trilhas':
            return estudo.trilhas(P, config.pasta_dados())
        if nome == 'trilhas_pro':
            return estudo.trilhas_pro(_exemplo('replays_pro_exemplo.json', []) + analisador.replays_pro(), config.pasta_dados())
        if nome == 'leitura':
            return estudo.leitura(_deb, P, config.pasta_dados())
        if nome == 'jogadas_rank':
            from . import jogadas_rank
            return jogadas_rank.rounds(_deb, P, _exemplo('replays_pro_exemplo.json', []) + analisador.replays_pro(), config.pasta_dados())
        if nome == 'relogio':
            return estudo.relogio(_deb, P, config.pasta_dados())
        if nome == 'quiz_eco':
            return estudo.quiz_economia(_deb, P, config.pasta_dados())
        if nome == 'faceit':
            from . import faceit
            return faceit.partidas(P)
        if nome == 'oportunidades':
            return estudo.oportunidades(_deb, P, config.pasta_dados())
        if nome == 'reacao':
            return estudo.reacao(_deb, P, config.pasta_dados())
        if nome == 'situacoes':
            return estudo.situacoes(_deb, P)
        if nome == 'quando':
            return estudo.quando(P, notas.calcula(P, _deb))
        return estudo.mortes_treino(_deb, P)
    if nome == 'notas':  # nota da partida, pilares e "Faça isto primeiro"
        from . import notas
        from collections import Counter
        L = notas.calcula(analisador.partidas(), _deb)
        f = notas.foco_geral(L)
        if f and f['k'] in notas.ONDE:
            ks = set(f['partidas'])
            c = Counter(m.get('lugar', '') for m in _deb('mortes_causa') if int(m.get('partida', 0)) in ks and notas.ONDE[f['k']](m) and m.get('lugar'))
            if c:
                f['onde'] = c.most_common(1)[0][0]
                f['onde_n'] = c.most_common(1)[0][1]
        return {'partidas': L, 'foco': f}
    if nome == 'callouts_extra':  # nomes dos lugares nos radares que o programa desenhou
        from .motor import mapa_novo
        from .motor.mapdata import MD, carrega_extras
        carrega_extras()
        return {r: mapa_novo.callouts(r) for r, v in MD.items() if isinstance(v, dict) and v.get('gerado')}
    if nome in ALL:
        return _all(nome)
    if nome in VAZIOS:
        return []
    if nome == 'treino':
        return _treino()
    if nome == 'replays_pro':
        return _exemplo('replays_pro_exemplo.json', []) + analisador.replays_pro()
    if nome == 'jogadas':
        p = os.path.join(pd_, 'jogadas.json')
        J = json.load(open(p, encoding='utf-8')) if os.path.exists(p) else {'demos': [], 'jogadas': [], 'setups': []}
        E = _exemplo('jogadas_exemplo.json', {'demos': [], 'jogadas': [], 'setups': []})
        return {k: E.get(k, []) + J.get(k, []) for k in ('demos', 'jogadas', 'setups')}
    if nome in ('taticas', 'catalogo'):
        p = recurso(nome + '.json')
        return json.load(open(p, encoding='utf-8')) if os.path.exists(p) else None
    if nome.startswith('rp_') and nome[3:].isdigit():
        k = int(nome[3:])
        if k == 901:
            return recurso('pro_901.json')  # demo de exemplo que vem com o programa
        p = os.path.join(pd_, 'rp', 'pro', f'compacto_{k}.json') if 900 <= k < 9000 else os.path.join(pd_, 'rp', f'rp_{k}.json')
        if not os.path.exists(p) or (not 900 <= k < 9000 and _rp_fora(pd_, k)):   # Replay de outra partida: não é servido
            return None
        try:  # arquivo grande: vai direto do disco (os antigos, gravados fora do UTF-8, são convertidos antes)
            with open(p, 'rb') as f:
                f.read().decode('utf-8')
        except UnicodeDecodeError:
            from .motor.pacote import ler_json
            ler_json(p)
        return p
    return None


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _env(self, codigo, corpo, tipo='application/json; charset=utf-8'):
        if isinstance(corpo, (dict, list)) or corpo is None:
            corpo = json.dumps(corpo, ensure_ascii=False).encode('utf-8')
        elif isinstance(corpo, str):
            corpo = corpo.encode('utf-8')
        self.send_response(codigo)
        self.send_header('Content-Type', tipo)
        self.send_header('Content-Length', str(len(corpo)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(corpo)

    def _arquivo(self, caminho):
        if not os.path.isfile(caminho):
            return self._env(404, {'erro': 'não encontrado'})
        tipo = mimetypes.guess_type(caminho)[0] or 'application/octet-stream'
        if tipo.startswith('text/') or tipo.endswith('javascript'):
            tipo += '; charset=utf-8'
        with open(caminho, 'rb') as f:
            self._env(200, f.read(), tipo)

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        p = urllib.parse.unquote(u.path)
        if p in ('/', '/index.html'):
            return self._arquivo(web('index.html'))
        if p.startswith('/web/'):
            return self._arquivo(web(*p[5:].split('/')))
        if p.startswith('/radar/'):
            f = recurso('radares', os.path.basename(p))
            if not os.path.isfile(f):  # mapa novo: radar desenhado pelo programa a partir da demo
                from .motor import mapa_novo
                f = mapa_novo.radar_png(os.path.basename(p)) or f
            return self._arquivo(f)
        if p.startswith('/recursos/'):
            return self._arquivo(recurso(os.path.basename(p)))
        if p.startswith('/api/dados/'):
            nome = p[len('/api/dados/'):]
            d = _dados(nome)
            if d is None:
                return self._env(404, None)
            if isinstance(d, str):
                return self._arquivo(d)
            return self._env(200, d)
        if p.startswith('/api/synq/'):  # SYNQ: adaptadores da Central pessoal (contrato estável para a interface)
            from . import synq
            try:
                return self._env(200, synq.api('GET', p[len('/api/synq/'):], urllib.parse.parse_qs(u.query), None, config.pasta_dados(), config.ler().get('steam_id', '')))
            except Exception as e:
                import traceback
                traceback.print_exc()
                return self._env(200, dict(erro=f'Não foi possível: {e}'))
        if p.startswith('/api/igl/'):  # IGL: configurações, playbook, snapshots
            from . import igl
            try:
                return self._env(200, igl.api('GET', p[len('/api/igl/'):], urllib.parse.parse_qs(u.query), None, analisador.partidas(), config.pasta_dados()))
            except Exception as e:
                import traceback
                traceback.print_exc()
                return self._env(200, dict(erro=f'Não foi possível: {e}'))
        if p == '/api/igl':  # IGL — Central Estratégica (cálculos determinísticos em app/igl)
            from . import igl
            try:
                return self._env(200, igl.consulta(analisador.partidas(), config.pasta_dados(), urllib.parse.parse_qs(u.query)))
            except Exception as e:  # o módulo não pode derrubar o resto do programa
                import traceback
                traceback.print_exc()
                return self._env(200, dict(erro=f'Não foi possível calcular: {e}'))
        if p == '/api/estado':
            c = config.ler()
            return self._env(200, dict(versao=VERSAO, config=c, analise=analisador.ESTADO, atualizacao=atualizador.ESTADO,
                                       pendentes=len(analisador.pendentes()) if not analisador.ESTADO['rodando'] else None,
                                       erros=analisador.erros(), sugestoes=config.pastas_sugeridas(), pasta_pro_sugerida=config.PASTA_PRO,
                                       dados=config.pasta_dados(), contas=_contas(), exemplo=analisador.EXEMPLO in analisador.ler_indice()['demos']))
        if p == '/api/contar_demos':
            q = urllib.parse.parse_qs(u.query)
            return self._env(200, {'n': config.contar_demos((q.get('pasta') or [''])[0])})
        if p == '/api/atualizacao':
            return self._env(200, atualizador.verificar())
        if p == '/api/assinaturas':  # k local → assinatura da demo (backup e religação de dados)
            return self._env(200, backup.assinaturas())
        if p == '/api/backup/lista':
            return self._env(200, backup.lista())
        return self._env(404, {'erro': 'não encontrado'})

    def do_POST(self):
        u = urllib.parse.urlparse(self.path)
        p = u.path
        n = int(self.headers.get('Content-Length') or 0)
        if p.startswith('/api/igl/'):
            from . import igl
            try:
                corpo = json.loads(self.rfile.read(n) or b'{}')
                return self._env(200, igl.api('POST', p[len('/api/igl/'):], urllib.parse.parse_qs(u.query), corpo, analisador.partidas(), config.pasta_dados()))
            except Exception as e:
                import traceback
                traceback.print_exc()
                return self._env(200, dict(erro=f'Não foi possível: {e}'))
        if p == '/api/salvar_video':  # vídeo gravado no Replay 2D: vai para a pasta Vídeos do jogador
            dados = self.rfile.read(n)
            q = urllib.parse.parse_qs(u.query)
            nome = re.sub(r'[^\w\-. ]', '_', (q.get('nome') or ['lance'])[0])[:80] or 'lance'
            pasta = os.path.join(os.path.expanduser('~'), 'Videos', 'Analisador CS2')
            try:
                os.makedirs(pasta, exist_ok=True)
                destino = os.path.join(pasta, nome)
                base_, ext = os.path.splitext(destino)
                i = 2
                while os.path.exists(destino):
                    destino = f'{base_} ({i}){ext}'
                    i += 1
                with open(destino, 'wb') as f:
                    f.write(dados)
                try:
                    os.startfile(pasta)  # só existe no Windows
                except Exception:
                    pass
                return self._env(200, {'arquivo': destino})
            except OSError as e:
                return self._env(200, {'erro': str(e)})
        try:
            corpo = json.loads(self.rfile.read(n) or b'{}')
        except ValueError:
            corpo = {}
        if p == '/api/config':
            return self._env(200, config.salvar(corpo))
        if p == '/api/abrir_faceit':  # só a sala de partida da FACEIT, no navegador do jogador
            url = str(corpo.get('url', ''))
            if url.startswith('https://www.faceit.com/'):
                import webbrowser
                webbrowser.open(url)
                return self._env(200, {'ok': True})
            return self._env(400, {'ok': False})
        if p == '/api/exemplo':
            return self._env(200, {'ok': analisador.remover_exemplo() if corpo.get('acao') == 'remover' else analisador.instalar_exemplo()})
        if p == '/api/erro_js':  # erro na tela: vai para o registro.txt
            print('ERRO NA TELA:', str(corpo.get('msg', ''))[:2000])
            return self._env(200, {'ok': True})
        if p == '/api/backup/salvar':
            try:
                r = backup.salvar(corpo.get('nome'), corpo.get('texto'))
                if r.get('pasta') and corpo.get('abrir'):
                    try:
                        os.startfile(r['pasta'])  # só existe no Windows
                    except Exception:
                        pass
                return self._env(200, r)
            except OSError as e:
                return self._env(200, {'erro': str(e)})
        if p == '/api/backup/ler':
            try:
                return self._env(200, backup.ler(corpo.get('nome')))
            except OSError as e:
                return self._env(200, {'erro': str(e)})
        if p == '/api/analisar':
            return self._env(200, {'iniciou': analisador.analisar_tudo()})
        if p == '/api/atualizar':
            return self._env(200, {'iniciou': atualizador.instalar()})
        if p == '/api/escolher_pasta':
            w = JANELA['w']
            if not w:
                return self._env(200, {'pasta': None})
            try:
                import webview
                r = w.create_file_dialog(webview.FOLDER_DIALOG)
                return self._env(200, {'pasta': r[0] if r else None})
            except Exception as e:
                return self._env(200, {'pasta': None, 'erro': str(e)})
        if p == '/api/criar_pasta_pro':
            try:
                return self._env(200, {'pasta': config.criar_pasta_pro()})
            except OSError as e:
                return self._env(200, {'pasta': None, 'erro': str(e)})
        if p == '/api/abrir_pasta':
            try:
                os.startfile(config.pasta_dados())  # só existe no Windows
            except Exception:
                pass
            return self._env(200, {})
        return self._env(404, {'erro': 'não encontrado'})


def iniciar(porta=0):
    srv = ThreadingHTTPServer(('127.0.0.1', porta), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, srv.server_address[1]
