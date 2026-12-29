"""Fato de troca por eliminação, lido do contrato canônico (correcoes.corrige_troca → estat.trocas.classifica e
estat.trocas.verificavel, janela estatística de 5 s). É a única tradução do contrato que as telas usam: Central,
Debrief (lances, rounds, momentos para rever), causas de morte e Replay (painel do lance e Coach). Nenhuma tela tem
regra própria de troca.

Duas camadas, sempre separadas:
- `estado` vem da camada VERIFICÁVEL (o que vale em todo mundo compatível com a fonte). É a que sustenta frases
  táticas ("sua morte foi trocada", "ninguém trocou"):
  `houve` (trocada, comprovado), `vingada_sem_par` (o assassino foi abatido na janela, mas a troca foi contada para
  outra morte: não é sinal de falta de apoio), `nao_houve` (comprovadamente não trocada), `nao_aplicavel` (team kill,
  suicídio, mundo com evidência explícita, evento pós-round) e `incerto` (depende do que a fonte não registra; os
  motivos ficam em `motivos`).
- `estatistica` é a marca HISTÓRICA (placar, totais, referências da P1): `trocada`, `vingada_sem_par`, `nao_trocada`
  ou None (evento fora do round, duplicado ou inválido). Não prova a ordem dos eventos.
Em `houve`, `troca.autoria` separa quem vingou: `colega_vivo` (apoio de colega), `auto_vinganca_postuma` (a própria
vítima, depois de morta: troca no placar, nunca apoio de colega), `colega_ja_morto` (abate póstumo de colega) e
`incerta` (não dá para afirmar se o autor já estava morto).

Do lado do abate, `vinga` (fato_abate) diz se a eliminação troca uma morte: `houve` (comprovado, com a morte vingada e
a autoria), `incerto` (troca em algum mundo compatível, não em todos) ou `nao_houve`.
"""
import re

from .correcoes import MOTIVO_LACUNA, fora_do_round, identidade, tempo
from .estat import trocas

# contrato (troca_verificavel) → estado do fato
ESTADO = {'trocada': 'houve', 'vingada_sem_par': 'vingada_sem_par', 'nao_trocada': 'nao_houve', 'indeterminado': 'incerto',
          'nao_aplicavel': 'nao_aplicavel', 'fora_do_round': 'nao_aplicavel', 'duplicada': 'incerto', 'invalida': 'incerto'}
AUTORIA = ('colega_vivo', 'auto_vinganca_postuma', 'colega_ja_morto', 'incerta')


def quem(v):
    """Nome da linha como está; ausente (None, NaN, booleano) → ''."""
    return v if isinstance(v, str) else identidade(v)


def estatistica(x):
    """Marca estatística histórica da morte (placar, totais, P1), preservada por compatibilidade: não prova a ordem."""
    if fora_do_round(x) or x.get('troca_verificavel') in ('fora_do_round', 'duplicada', 'invalida'):
        return None
    return 'trocada' if x.get('trocado') else ('vingada_sem_par' if x.get('vingada_sem_par') else 'nao_trocada')


def autoria(rel):
    if rel['autor_relacao'] == 'colega':
        return 'colega_vivo' if rel.get('apoio_colega') is True else 'incerta'
    if rel['autor_relacao'] == 'propria_vitima':
        return 'auto_vinganca_postuma' if rel.get('postumo') is True else 'incerta'
    return 'colega_ja_morto' if rel['autor_relacao'] == 'colega_ja_morto' else 'incerta'


def troca(rel, por_id):
    """A troca da morte, como o contrato canônico a registrou (`vingada_por_verificavel`)."""
    x = por_id.get(rel.get('evento')) or {}
    ordem = (rel.get('proveniencia') or {}).get('ordem')
    return dict(t=tempo(x), por=quem(x.get('a')), dt=rel.get('dt'), evento=rel.get('evento'), autoria=autoria(rel),
                postumo=rel.get('postumo'), motivos=list(rel.get('postumo_incerto') or []), ordem=ordem,
                ordem_comprovada=bool(rel.get('ordem_comprovada', ordem == 'tempo')))


def sem_par(rel, por_id):
    """Vingada sem par comprovada: quem abateu o assassino e qual morte levou o par (pareada_com None quando a fonte não
    comprova qual)."""
    if not rel:
        return None
    x = por_id.get(rel.get('evento')) or {}
    return dict(t=tempo(x), por=quem(x.get('a')), evento=rel.get('evento'), pareada_com=rel.get('pareada_com'), motivos=[])


def historica(x):
    """Relações da camada estatística histórica (ordem da lista), preservadas por compatibilidade: não provam nada."""
    vp = x.get('vingada_por') or {}
    return dict(estado=estatistica(x), vingada_por=vp.get('evento'), vinga=(x.get('vinga') or {}).get('evento'))


LACUNA = MOTIVO_LACUNA


def _lacuna(x):
    """O round da linha tem eliminações ausentes comprovadas (correcoes.cobertura_rounds, a mesma regra do KAST)?"""
    return x.get('cobertura_round') not in (None, 'completa')


def estado(x):
    """Estado do fato pela camada verificável e pela cobertura do round (estat.trocas.na_cobertura)."""
    return ESTADO.get(trocas.na_cobertura(x.get('troca_verificavel'), x.get('cobertura_round')), 'incerto')


def motivos(x):
    v = x.get('troca_verificavel')
    if v == 'fora_do_round':
        return ['evento depois do fim do round']
    if v == 'duplicada':
        return ['evento duplicado']
    if v is None:
        return ['sem o contrato de trocas']
    ms = list(x.get('troca_motivos') or [])
    if v == 'nao_aplicavel' and not ms:   # só team kill, suicídio ou mundo com evidência explícita chegam aqui
        from .correcoes import _mundo
        a, vv = identidade(x.get('a')), identidade(x.get('v'))
        ms = ['morte pelo mundo'] if _mundo(x) else (['suicídio'] if a and a == vv else ['eliminação por um colega (team kill)'])
    if trocas.na_cobertura(v, x.get('cobertura_round')) != v:
        ms.append(x.get('cobertura_motivo') or LACUNA)
    return ms


def _na_lacuna(rel, x):
    """Relação (troca, resposta ou sem par) num round com eliminações ausentes: preserva o que os eventos registrados
    comprovam (quem abateu o assassino, o intervalo, a autoria póstuma provada pela morte registrada do autor) e tira o
    que uma eliminação ausente poderia mudar — o pareamento (`pareada_com`) e o apoio de colega VIVO (a morte ausente
    pode ser a do próprio autor, antes do abate)."""
    if rel is None or not _lacuna(x):
        return rel
    mot = x.get('cobertura_motivo') or LACUNA
    rel = dict(rel, motivos=list(rel.get('motivos') or []) + [mot])
    if 'pareada_com' in rel:
        rel['pareada_com'] = None
    if rel.get('autoria') == 'colega_vivo':
        rel.update(autoria='incerta', postumo=None)
    return rel


def fato(x, por_id):
    """Fato de troca da MORTE da linha x (kills_all corrigido). Quando a lacuna do round tira a certeza de uma troca
    registrada, o que ela comprova continua em `resposta`: o assassino foi abatido por alguém do time da vítima na
    janela (o par é que pode ser de outra morte ausente do registro). Com lacuna, `resposta` e `sem_par` não afirmam o
    pareamento nem o apoio de colega vivo (_na_lacuna)."""
    e = estado(x)
    vp = x.get('vingada_por_verificavel')
    resposta = troca(vp, por_id) if vp and e == 'incerto' and x.get('troca_verificavel') == 'trocada' else None
    return dict(estado=e, motivos=motivos(x), evento=x.get('id_evento'), estatistica=estatistica(x),
                troca=_na_lacuna(troca(vp, por_id), x) if e == 'houve' and vp else None,
                sem_par=_na_lacuna(sem_par(x.get('vingada_sem_par_verificavel'), por_id), x) if e == 'vingada_sem_par' else None,
                resposta=_na_lacuna(resposta, x))


def fato_abate(x, por_id):
    """Fato de troca do ABATE da linha x. A EXISTÊNCIA (o abate é trade kill: troca_kill_verificavel, com a cobertura do
    round) fica separada da IDENTIFICAÇÃO da morte vingada e da autoria: um abate comprovadamente troca mesmo quando a
    fonte não permite dizer qual morte ele vingou (duas mortes no mesmo instante) — `identificada` False, sem escolher
    uma das vítimas. Com lacuna no round, a morte vingada e a autoria também deixam de ser identificáveis."""
    # abate que nunca pode ser trade kill (team kill, suicídio, mundo, pós-round, repetido, ilegível) não muda com a lacuna
    fixo = x.get('troca_verificavel') in ('nao_aplicavel', 'fora_do_round', 'duplicada', 'invalida')
    tk = x.get('troca_kill_verificavel') if fixo else trocas.troca_kill_na_cobertura(x.get('troca_kill_verificavel'), x.get('cobertura_round'))
    est = 'houve' if tk == 'comprovada' else ('incerto' if tk == 'indeterminada' else 'nao_houve')
    base = dict(estado=est, identificada=False, morte=None, vitima=None, t_morte=None, dt=None, autoria=None,
                estatistica=bool(x.get('troca')), motivos=[])
    if est != 'houve':
        if est == 'incerto':
            base['motivos'] = list(x.get('troca_motivos') or []) + ([x.get('cobertura_motivo') or LACUNA] if _lacuna(x) else [])
        return base
    vv = x.get('vinga_verificavel')
    d = por_id.get((vv or {}).get('evento'))
    f = fato(d, por_id) if d is not None else None
    if f and f['estado'] == 'houve' and f['troca'] and f['troca']['evento'] == x.get('id_evento') and not _lacuna(x):
        base.update(identificada=True, morte=d.get('id_evento'), vitima=quem(d.get('v')), t_morte=tempo(d), dt=f['troca']['dt'],
                    autoria=f['troca']['autoria'])
    else:
        base['motivos'] = [x.get('cobertura_motivo') or LACUNA] if _lacuna(x) else ['a fonte não permite dizer qual morte de colega este abate vingou']
    return base


def por_id(kills):
    return {x['id_evento']: x for x in kills if isinstance(x, dict) and x.get('id_evento')}


def anota(kills):
    """Grava em cada linha de kills_all (já corrigida) o fato da morte (`troca_fato`) e o do abate (`vinga_fato`)."""
    P = por_id(kills)
    for x in kills:
        if isinstance(x, dict):
            x['troca_fato'] = fato(x, P)
            x['vinga_fato'] = fato_abate(x, P)
    return kills


# ───────────── consumidores do Debrief, das causas de morte e do Coach (correção na leitura) ─────────────
# Cada tabela gravada pelo motor tinha regra própria de troca (lances: qualquer eliminação do matador em (t, t+5];
# causas de morte: time fixado pelo último tick da partida, errado depois da troca de lado; momentos: pareamento
# próprio). Na leitura, os campos que as telas já usam passam a carregar o fato canônico; o valor gravado fica ao
# lado em <campo>_gravado e a marca estatística histórica em `estatistica` / `*_estatistica`.
TOL_T = 0.006   # s: a tabela grava o tempo com 3 casas (lances) ou 2 (kills_all, causas, momentos)
NAO_LOCALIZADA = 'eliminação não localizada no registro de eliminações (kills_all)'


def _eu(placar):
    """{partida: nome normalizado do dono dos dados} pelo placar (eu verdadeiro); partida com mais de um, sem dono."""
    from .correcoes import logico
    from .estat import ids
    out = {}
    for p in placar:
        if not isinstance(p, dict) or logico(p.get('eu')) is not True:
            continue
        k = ids.partida(p, None)
        n = identidade(p.get('nome'))
        if k is None or not n:
            continue
        out[k] = None if k in out and out[k] != n else n
    return out


class _Indice:
    """Eliminações de kills_all por (partida, round, vítima), para localizar a de uma tabela do Debrief."""
    def __init__(self, kills):
        from .correcoes import rodada
        from .estat import ids
        self.m = {}
        for x in kills:
            if not isinstance(x, dict):
                continue
            k, r = ids.partida(x, None), rodada(x)
            if k is None or r is None:
                continue
            self.m.setdefault((k, r, identidade(x.get('v'))), []).append(x)

    def acha(self, k, r, vitima, t, matador=None):
        """A única eliminação compatível (tempo até TOL_T, mesma vítima e, se dado, mesmo matador), ou None."""
        from .correcoes import numero
        tt = numero(t)
        if k is None or r is None or tt is None or not identidade(vitima):
            return None
        c = [x for x in self.m.get((k, r, identidade(vitima)), [])
             if tempo(x) is not None and abs(tempo(x) - tt) <= TOL_T and (matador is None or identidade(x.get('a')) == identidade(matador))]
        if len(c) > 1:   # as outras são repetição registrada do mesmo evento: a regra é a mesma do Replay (web/js/troca.js)
            u = [x for x in c if x.get('troca_verificavel') != 'duplicada']
            c = u if len(u) == 1 else c
        return c[0] if len(c) == 1 else None


def _nao_localizada():
    return dict(estado='incerto', motivos=[NAO_LOCALIZADA], evento=None, estatistica=None, troca=None, sem_par=None)


def _grava(x, campos):
    """Guarda o valor gravado de cada campo uma vez (a correção é idempotente: lê sempre o gravado)."""
    for c in campos:
        if c + '_gravado' not in x:
            x[c + '_gravado'] = x.get(c)


def _fato_da_linha(x):
    f = x.get('troca_fato') if x is not None else None
    return f if isinstance(f, dict) else _nao_localizada()   # linha sem o fato (nunca depois de anota): desconhecida


def corrige_lances(lances, kills, placar):
    """Lances (duelos) do Debrief: t_troca / quem_troca vêm do fato canônico da eliminação do duelo (a morte de quem
    perdeu). Só `houve` preenche t_troca; os demais estados ficam em troca_estado (vingada sem par, incerto, não se
    aplica, não houve), com o fato completo em troca_fato e o gravado em t_troca_gravado / quem_troca_gravado."""
    from .correcoes import rodada
    from .estat import ids
    eu, I = _eu(placar), _Indice(kills)
    for l in lances:
        if not isinstance(l, dict):
            continue
        _grava(l, ('t_troca', 'quem_troca'))
        k, r = ids.partida(l, None), rodada(l)
        te = l.get('t_elim')
        if te in ('', None):   # duelo sem eliminação: não há morte para trocar
            l.update(troca_estado=None, troca_autoria=None, troca_fato=None, troca_evento=None, t_troca='', quem_troca='')
            continue
        dono = eu.get(k)
        venceu = l.get('resultado') == 'venceu'
        morto, mat = (l.get('adv'), dono) if venceu else (dono, l.get('adv'))
        x = I.acha(k, r, morto, te, mat) if dono and l.get('resultado') in ('venceu', 'morreu') else None
        f = _fato_da_linha(x)
        tr = f.get('troca') if f['estado'] == 'houve' else None
        l.update(troca_estado=f['estado'], troca_autoria=tr['autoria'] if tr else None, troca_fato=f,
                 troca_evento=f.get('evento'), t_troca=tr['t'] if tr and tr['t'] is not None else '', quem_troca=tr['por'] if tr else '')
    return lances


def corrige_rounds(rounds_deb, lances):
    """rounds_deb.trocas / f_troca: lances do round com troca canônica (houve); os incertos à parte em
    trocas_incertas; o gravado em trocas_gravado / f_troca_gravado."""
    from .correcoes import rodada
    from .estat import ids
    por = {}
    for l in lances:
        if isinstance(l, dict) and l.get('troca_estado') is not None:
            por.setdefault((ids.partida(l, None), rodada(l)), []).append(l['troca_estado'])
    for rd in rounds_deb:
        if not isinstance(rd, dict):
            continue
        _grava(rd, ('trocas', 'f_troca'))
        es = por.get((ids.partida(rd, None), rodada(rd)), [])
        n = sum(1 for e in es if e == 'houve')
        rd.update(trocas=n, f_troca=n > 0, trocas_incertas=sum(1 for e in es if e == 'incerto'))
    return rounds_deb


def corrige_decisoes(decisoes, lances):
    """Momentos para rever ligados a um lance: troca / quem_troca do lance já corrigido; na abertura em que você
    morreu, desfecho_bom (o motor o derivava da troca gravada) vem do fato: None quando a troca não é conhecida."""
    por = {l.get('id'): l for l in lances if isinstance(l, dict) and l.get('id')}
    for d in decisoes:
        if not isinstance(d, dict) or not d.get('lance'):
            continue
        _grava(d, ('troca', 'quem_troca'))
        l = por.get(d['lance'])
        if l is None or l.get('troca_estado') is None:
            d.update(troca_estado=None if l is not None else 'incerto', troca_autoria=None,
                     troca_fato=None if l is not None else dict(_nao_localizada(), motivos=['lance não localizado']),
                     troca=False, quem_troca='')
            if l is None and d.get('cat') == 'abertura' and d.get('res') == 'morreu':
                _grava(d, ('desfecho_bom',))
                d['desfecho_bom'] = None
            continue
        d.update(troca_estado=l['troca_estado'], troca_autoria=l['troca_autoria'], troca_fato=l['troca_fato'],
                 troca=l['troca_estado'] == 'houve', quem_troca=l['quem_troca'])
        if d.get('cat') == 'abertura' and d.get('res') == 'morreu':   # motor: desfecho bom = morreu e foi trocado
            _grava(d, ('desfecho_bom',))
            d['desfecho_bom'] = {'houve': True, 'nao_houve': False}.get(l['troca_estado'])
    return decisoes


def corrige_mortes_causa(mortes, kills, placar):
    """Causas de morte (suas mortes): `trocado` vem do fato canônico — True (houve), False (comprovadamente não
    houve) ou None (vingada sem par, incerto, não se aplica). Corrige o time fixado pelo último tick da partida (o
    contrato usa a equipe do placar, que não muda com a troca de lado). Gravado em trocado_gravado; marca histórica
    em trocado_estatistica."""
    from .correcoes import numero
    from .estat import ids
    eu, I = _eu(placar), _Indice(kills)
    for m in mortes:
        if not isinstance(m, dict):
            continue
        _grava(m, ('trocado',))
        k = ids.partida(m, None)
        rn = numero(m.get('round'))
        r = int(rn) if rn is not None and rn.is_integer() else None
        x = I.acha(k, r, eu.get(k), m.get('t'), m.get('assassino') or None) if eu.get(k) else None
        f = _fato_da_linha(x)
        tr = f.get('troca') if f['estado'] == 'houve' else None
        m.update(trocado={'houve': True, 'nao_houve': False}.get(f['estado']), troca_estado=f['estado'],
                 troca_autoria=tr['autoria'] if tr else None, troca_fato=f, troca_evento=f.get('evento'),
                 trocado_estatistica=None if f.get('estatistica') is None else f['estatistica'] == 'trocada')
    return mortes


# vocabulário único (docs/P2_TROCAS_TERMOS.md, web/js/troca.js); "trade" fica como termo do CS2 no título do Coach
_TITULOS_TROCA = {'colega_vivo': 'Trade do {v}', 'colega_ja_morto': 'Troca póstuma sua da morte do {v}',
                  'auto_vinganca_postuma': 'Troca póstuma da própria vítima (você)', 'incerta': 'Trade do {v} (autoria incerta)'}


def corrige_momentos(momentos, kills, placar):
    """Momentos do Coach (all_momentos e o Coach do Replay): "Trade do colega" só quando o abate troca a morte de um
    colega no contrato canônico (camada verificável), com o nome da morte vingada que o contrato registrou. Sem troca
    comprovada, o momento vira "Kill depois da morte do colega" (cat 'kill') com o motivo; o gravado fica em
    cat_gravado / titulo_gravado / texto_gravado / rotulo_gravado e o estado em troca_estado."""
    from .correcoes import rodada
    from .estat import ids
    eu, I = _eu(placar), _Indice(kills)
    meus = {}
    for lst in I.m.values():
        for x in lst:
            k = ids.partida(x, None)
            if eu.get(k) and identidade(x.get('a')) == eu[k]:
                meus.setdefault((k, rodada(x)), []).append(x)
    for m in momentos:
        if not isinstance(m, dict):
            continue
        cat0 = m.get('cat_gravado', m.get('cat'))
        if cat0 == 'sozinho' and m.get('tipo_gravado', m.get('tipo')) == 'erro':
            _sozinho(m, I, eu)
            continue
        if cat0 != 'troca':
            continue
        _grava(m, ('cat', 'titulo', 'texto', 'rotulo'))
        k, r = ids.partida(m, None), rodada(m)
        tt = tempo(m)
        c = [x for x in meus.get((k, r), []) if tt is not None and tempo(x) is not None and abs(tempo(x) - tt) <= TOL_T]
        if len(c) > 1:   # repetição registrada do mesmo abate: fica a linha que não é a repetição
            u = [x for x in c if x.get('troca_verificavel') != 'duplicada']
            c = u if len(u) == 1 else c
        if len(c) > 1:   # dois abates seus no mesmo instante: desempata pela vítima que o texto gravado nomeia
            vt = re.search(r'você matou (.+?) em seguida', str(m['texto_gravado']))
            c = [x for x in c if vt and identidade(x.get('v')) == identidade(vt.group(1))]
        x = c[0] if len(c) == 1 else None
        vf = x.get('vinga_fato') if x is not None else None
        col0 = str(m['titulo_gravado'])[len('Trade do '):] if str(m['titulo_gravado']).startswith('Trade do ') else 'colega'
        if vf and vf['estado'] == 'houve' and not vf.get('identificada'):
            # troca comprovada, mas sem dizer qual morte de colega ela vingou: nem nega a troca, nem escolhe uma vítima
            tit = 'Trade de um colega'
            tx = str(m['texto_gravado']).replace(f'Quando o {col0} morreu, você matou', 'Depois da morte de um colega, você matou').replace(' em seguida,', ',', 1)
            tx += ' A troca está comprovada, mas o registro não permite dizer qual morte de colega ela vingou.' + _placar_abate(vf)
            m.update(cat='troca', titulo=tit, rotulo=tit, texto=tx, troca_estado='houve', troca_autoria=None)
        elif vf and vf['estado'] == 'houve':
            v = vf['vitima'] or col0
            tit = _TITULOS_TROCA.get(vf['autoria'], _TITULOS_TROCA['incerta']).format(v=v)
            tx = str(m['texto_gravado'])
            if vf['autoria'] == 'auto_vinganca_postuma':   # a morte vingada é a sua: sem você em terceira pessoa
                tx = tx.replace(f'Quando o {col0} morreu', 'Depois da sua morte', 1).replace(' em seguida,', ',', 1)
            elif col0 != v:
                tx = tx.replace(f'Quando o {col0} morreu', f'Quando o {v} morreu')
            if vf['autoria'] in ('colega_ja_morto', 'auto_vinganca_postuma'):
                tx += (' Você já tinha morrido: é troca póstuma da própria vítima, não foi apoio de colega.'
                       if vf['autoria'] == 'auto_vinganca_postuma' else ' Você já tinha morrido: é troca póstuma, não foi apoio de colega vivo.')
            elif vf['autoria'] == 'incerta':
                tx += ' Não dá para afirmar se você ainda estava vivo nesse instante.'
            tx += _placar_abate(vf)
            m.update(cat='troca', titulo=tit, rotulo=tit, texto=tx, troca_estado='houve', troca_autoria=vf['autoria'])
        else:
            e = vf['estado'] if vf else 'incerto'
            mot = (vf or {}).get('motivos') or ([] if vf else [NAO_LOCALIZADA])
            tit = f'Kill depois da morte do {col0}'
            tx = str(m['texto_gravado']) + (' Troca desconhecida' + (f": {'; '.join(mot)}" if mot else '') + ' (falta informação no registro; não é um erro seu).' if e == 'incerto'
                                             else ' Pela fonte, este abate não trocou a morte do colega (sem troca).') + _placar_abate(vf)
            m.update(cat='kill', titulo=tit, rotulo=tit, texto=tx, troca_estado=e, troca_autoria=None)
    return momentos


def _placar_abate(vf):
    """Frase do placar para um abate seu: lê SÓ a marca histórica do abate (`estatistica`, a regra estatística pela ordem
    da lista), separada do fato verificável. Concorda com a fonte: frase curta; diverge: diz o que o placar conta."""
    if not vf:
        return ''
    est, e = vf.get('estatistica'), vf.get('estado')
    if e == 'houve':
        return ' Conta como troca no placar.' if est else ' No placar, a regra estatística, que segue a ordem da lista de eliminações, não conta este abate como troca.'
    if e == 'nao_houve':
        return ' No placar, a regra estatística, que segue a ordem da lista de eliminações, conta este abate como troca.' if est else ''
    return ' No placar, a regra estatística conta este abate como troca; a fonte não comprova isso.' if est else ''


_SOZINHO = {'colega_vivo': 'sua morte foi trocada por colega vivo',
            'auto_vinganca_postuma': 'troca póstuma sua: você mesmo eliminou quem te matou depois de morrer (não foi apoio de colega)',
            'colega_ja_morto': 'troca póstuma de colega que já tinha morrido (não foi apoio de colega vivo)',
            'incerta': 'sua morte foi trocada; autoria incerta'}


def _sozinho(m, I, eu):
    """Momento de erro "Sozinho" (o motor decidia "ninguém trocou" com regra própria): só continua erro com a falta de
    troca comprovada (nao_houve). Nos demais estados vira neutro, sem afirmar falta de troca; gravado em *_gravado."""
    from .correcoes import rodada
    from .estat import ids
    _grava(m, ('cat', 'tipo', 'titulo', 'texto', 'rotulo'))
    k, r = ids.partida(m, None), rodada(m)
    x = I.acha(k, r, eu.get(k), m.get('t')) if eu.get(k) else None
    f = _fato_da_linha(x)
    e, tr = f['estado'], f.get('troca')
    if e == 'nao_houve':
        m.update(tipo=m['tipo_gravado'], titulo=m['titulo_gravado'], texto=m['texto_gravado'], rotulo=m['rotulo_gravado'], troca_estado=e, troca_autoria=None)
        return
    frase = (_SOZINHO.get(tr['autoria'], _SOZINHO['incerta']) if e == 'houve' and tr else
             {'vingada_sem_par': 'vingada sem par: quem te matou caiu nos 5 s seguintes, mas a troca foi contada para outra morte (não é falta de apoio)',
              'nao_aplicavel': 'troca não se aplica a esta morte'}.get(e, 'troca desconhecida' + (f" ({'; '.join(f['motivos'])})" if f.get('motivos') else '') + ', não é um erro seu'))
    tx = str(m['texto_gravado'])
    tx = tx.replace(' e ninguém trocou: ', f'; {frase}; ') if ' e ninguém trocou: ' in tx else tx + f' Troca: {frase}.'
    tit0 = str(m['titulo_gravado'])
    tit = 'Longe do time' + tit0[len('Sozinho'):] if tit0.startswith('Sozinho') else tit0
    m.update(tipo='neutro', titulo=tit, rotulo=tit, texto=tx, troca_estado=e, troca_autoria=tr['autoria'] if tr else None)


def prepara(kills, placar, nota_rounds, cobertura=None, cob_rounds=None):
    """kills_all já corrigido (correcoes.corrige_troca) → cobertura do round em cada linha (correcoes.cobertura_rounds,
    a mesma do KAST) e o fato de troca da morte e do abate. É a entrada única para todo consumidor: servidor (Debrief,
    causas de morte, Coach, Replay), Central e, na migração tática, o IGL."""
    from .correcoes import anota_cobertura, cobertura_rounds
    anota_cobertura(kills, cob_rounds if cob_rounds is not None else cobertura_rounds(kills, nota_rounds, placar, cobertura))
    return anota(kills)


def corrige_telas(tudo, cobertura=None, cob_rounds=None):
    """Aplica todas as correções acima sobre as tabelas do Debrief já carregadas (servidor._deb)."""
    prepara(tudo['kills_all'], tudo['placar'], tudo.get('nota_rounds') or [], cobertura, cob_rounds)
    corrige_lances(tudo['lances'], tudo['kills_all'], tudo['placar'])
    corrige_rounds(tudo['rounds_deb'], tudo['lances'])
    corrige_decisoes(tudo['decisoes'], tudo['lances'])
    corrige_mortes_causa(tudo['mortes_causa'], tudo['kills_all'], tudo['placar'])
    return tudo


def sem_contrato(tudo):
    """Sem o contrato de trocas: lances, rounds, momentos para rever e causas de morte ficam com a troca desconhecida
    (o gravado preservado ao lado), nunca o valor gravado sem marca."""
    f = dict(estado='incerto', motivos=['sem o contrato de trocas'], evento=None, estatistica=None, troca=None, sem_par=None)
    for l in tudo.get('lances') or []:
        if isinstance(l, dict):
            _grava(l, ('t_troca', 'quem_troca'))
            el = l.get('t_elim') not in ('', None)
            l.update(troca_estado='incerto' if el else None, troca_autoria=None, troca_fato=dict(f) if el else None,
                     troca_evento=None, t_troca='', quem_troca='')
    corrige_rounds(tudo.get('rounds_deb') or [], tudo.get('lances') or [])
    corrige_decisoes(tudo.get('decisoes') or [], tudo.get('lances') or [])
    for m in tudo.get('mortes_causa') or []:
        if isinstance(m, dict):
            _grava(m, ('trocado',))
            m.update(trocado=None, troca_estado='incerto', troca_autoria=None, troca_fato=dict(f), troca_evento=None, trocado_estatistica=None)
    return tudo


def momentos_sem_contrato(momentos):
    for m in momentos:
        if isinstance(m, dict) and m.get('cat_gravado', m.get('cat')) == 'sozinho' and m.get('tipo_gravado', m.get('tipo')) == 'erro':
            _grava(m, ('cat', 'tipo', 'titulo', 'texto', 'rotulo'))
            tit0 = str(m['titulo_gravado'])
            tit = 'Longe do time' + tit0[len('Sozinho'):] if tit0.startswith('Sozinho') else tit0
            tx = str(m['texto_gravado'])
            fr = 'troca desconhecida (sem o contrato de trocas), não é um erro seu'
            m.update(tipo='neutro', titulo=tit, rotulo=tit, troca_estado='incerto', troca_autoria=None,
                     texto=tx.replace(' e ninguém trocou: ', f'; {fr}; ') if ' e ninguém trocou: ' in tx else tx + f' Troca: {fr}.')
            continue
        if isinstance(m, dict) and m.get('cat_gravado', m.get('cat')) == 'troca':
            _grava(m, ('cat', 'titulo', 'texto', 'rotulo'))
            col0 = str(m['titulo_gravado'])[len('Trade do '):] if str(m['titulo_gravado']).startswith('Trade do ') else 'colega'
            tit = f'Kill depois da morte do {col0}'
            m.update(cat='kill', titulo=tit, rotulo=tit, texto=str(m['texto_gravado']) + ' Troca desconhecida (sem o contrato de trocas): não é um erro seu.',
                     troca_estado='incerto', troca_autoria=None)
    return momentos
