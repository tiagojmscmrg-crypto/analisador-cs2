"""Identidade permanente dos jogadores.

Os eventos gravados pelo analisador (kills_all, replay_eventos) trazem o nome do jogador; o elenco da partida
(placar, lido da demo por SteamID) liga nome -> SteamID64 e time. Regras:
- o nome é comparado depois de normalizar Unicode (NFC) e tirar espaços nas pontas; nada de comparação aproximada;
- nome repetido no elenco com SteamIDs diferentes é AMBÍGUO: não é associado a ninguém e as mortes dele contam como
  de jogador desconhecido (a partida fica marcada);
- SteamID que não é um SteamID64 (bot, '0', vazio) não vira identidade permanente;
- entre partidas, o jogador é sempre o SteamID64, nunca o nome.
"""
import decimal
import math
import os
import re
import unicodedata

# Gramática numérica dos campos da fonte (a mesma de correcoes.numero e de synq._num / rpNum): números e textos decimais
# simples; booleano, texto vazio, hexadecimal, 'nan' e 'inf' em texto não são números
# gramática numérica ÚNICA do programa (P2 etapa 6): dígitos e espaços só ASCII ('٥', '５', '\xa05' e '\x1f5' não são
# números). correcoes.numero, synq._num e web/js/troca.js usam esta mesma regex.
RE_NUM = re.compile(r'^[ \t\n\r\f\v]*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?[ \t\n\r\f\v]*$', re.ASCII)
_RE_NUM = RE_NUM

# Rótulos de equipe aceitos no placar (relativos ao dono da partida, como o motor grava). Qualquer outro valor — vazio,
# None, 'CT'/'T' (lado, que troca no intervalo) ou texto ambíguo — é equipe DESCONHECIDA: nunca vira adversário.
TIMES_MEU = frozenset({'meu'})
TIMES_ADV = frozenset({'inimigo', 'adv', 'adversario', 'adversário'})


def equipe(rotulo):
    """'meu', 'adv' ou None (desconhecida) para um rótulo de time do placar."""
    t = norm(rotulo).lower() if rotulo is not None else ''
    return 'meu' if t in TIMES_MEU else ('adv' if t in TIMES_ADV else None)


def norm(nome):
    return unicodedata.normalize('NFC', str(nome if nome is not None else '')).strip()


def steamid64(sid):
    s = str(sid or '').strip()
    return s if s.isdigit() and len(s) == 17 and s.startswith('7656') else ''


def inteiro(v):
    """Identificador inteiro EXATO pela gramática acima (3, 3.0, '3', ' 3 ', '3.0'), ou None: booleano, fração (1.5),
    texto, vazio e não finito não são inteiros — nada é truncado."""
    if v is None or isinstance(v, bool):
        return None
    if isinstance(v, int):
        return v
    if isinstance(v, float):
        return int(v) if math.isfinite(v) and v.is_integer() else None
    if isinstance(v, str) and _RE_NUM.match(v):
        try:   # decimal exato: '2.0000000000000001' não é inteiro e '9007199254740993' não perde dígito
            d = decimal.Decimal(v.strip())
        except decimal.InvalidOperation:
            return None
        return int(d) if d.is_finite() and d.adjusted() < 30 and d == d.to_integral_value() else None
    return None


def partida(x, origem=None):
    """Partida de uma linha: o campo `partida` pela gramática de `inteiro`; campo ausente ou vazio = `origem` (a
    partida do arquivo de onde a linha veio, quando houver). None = ilegível: a linha não pertence a partida nenhuma."""
    if not isinstance(x, dict):
        return None
    v = x.get('partida')
    if v is None or (isinstance(v, str) and not v.strip()):
        return origem
    return inteiro(v)


def _vazio(v):
    return v is None or (isinstance(v, str) and not v.strip())


TABELAS_DEB = ('kills_all', 'rounds_deb', 'placar', 'economia', 'eco_jog', 'nota_rounds', 'neblina', 'lances', 'mortes_causa', 'decisoes')


def tabelas_deb(deb):
    """As tabelas do deb_<k>.json como o servidor as lê: as do topo (o motor grava no topo); só sem nenhuma tabela no
    topo, as de `tabelas` (formato antigo). Conteúdo malformado: {}."""
    if not isinstance(deb, dict):
        return {}
    if any(n in deb for n in TABELAS_DEB) or not isinstance(deb.get('tabelas'), dict):
        return deb
    return deb['tabelas']


def da_partida(linhas, k):
    """Linhas de uma tabela de rp/deb_<k>.json que pertencem à partida k, pela regra única (a mesma de
    servidor._normaliza_partida e da Central): campo ausente, vazio ou ilegível vale a partida do arquivo; linha de
    outra partida fica de fora; o que não é registro fica de fora. Nunca altera as linhas recebidas (o conteúdo do
    arquivo pode estar em cache): a linha que precisa do número do arquivo vem como cópia rasa com `partida` = k."""
    kk = inteiro(k)
    out = []
    for x in linhas if isinstance(linhas, (list, tuple)) else []:
        if not isinstance(x, dict):
            continue
        q = None if _vazio(x.get('partida')) else inteiro(x.get('partida'))
        if q is not None and q != kk:
            continue
        out.append(x if q is not None else dict(x, partida=kk))
    return out


OUTRA_PARTIDA = 'arquivo identificado como de outra partida (cabeçalho)'
CABECALHO_ILEGIVEL = 'cabeçalho de partida ilegível no arquivo'


def assinatura(f):
    """Identidade de um arquivo para os caches: (origem absoluta, data de modificação em ns, tamanho, inode/índice e
    ctime em ns), ou None se não existe. Um arquivo substituído (outro conteúdo, outro tamanho ou outro arquivo no mesmo
    caminho) muda a assinatura mesmo quando a data de modificação é preservada. A mesma regra em todos os caches de
    deb_<k>.json / rp_<k>.json."""
    try:
        st = os.stat(f)
    except (OSError, TypeError, ValueError):
        return None
    return (os.path.abspath(f), st.st_mtime_ns, st.st_size, st.st_ino, st.st_ctime_ns)


def identidade_arquivo(d, k):
    """Por que o conteúdo `d` de rp_<k>.json / deb_<k>.json NÃO é da partida k (None quando é). Vem ANTES da
    normalização das linhas: o cabeçalho `partida` do arquivo, quando existe, tem de ser k — um arquivo de outra
    partida (ou com a identificação ilegível) fica inteiro de fora, e as linhas sem o campo nunca herdam o número do
    nome do arquivo. Sem o cabeçalho (arquivos antigos), vale o número do arquivo."""
    if not isinstance(d, dict):
        return 'arquivo sem tabelas'
    v = d.get('partida')
    if _vazio(v):
        return None
    q = inteiro(v)
    if q is None:
        return CABECALHO_ILEGIVEL
    return None if q == inteiro(k) else OUTRA_PARTIDA


def do_arquivo(d, k):
    """O conteúdo `d` de rp_<k>.json / deb_<k>.json é da partida k? (identidade_arquivo)"""
    return identidade_arquivo(d, k) is None


def elenco(placar, k=None):
    """Elenco de uma partida. Devolve dict(time, sid, ambiguos, bots, desconhecidos, avisos, n_meu, n_adv, n_desconhecido).
    `time[nome]` é 'meu', 'adv' ou None (equipe desconhecida: rótulo vazio ou fora do padrão, ver `equipe`)."""
    linhas = [x for x in placar if isinstance(x, dict)] if k is None else da_partida(placar, k)
    vistos = {}
    for x in linhas:
        vistos.setdefault(norm(x.get('nome')), []).append(x)
    time, sid, amb, bots, desc, avisos = {}, {}, set(), set(), set(), []
    for nm, xs in vistos.items():
        ids = {str(x.get('steamid') or '') for x in xs}
        if len(xs) > 1 and len(ids) > 1:
            amb.add(nm)
            avisos.append(f'nome repetido com SteamIDs diferentes: "{nm}" ({len(xs)} jogadores) — eventos desse nome não foram associados')
            continue
        x = xs[0]
        time[nm] = equipe(x.get('time'))
        if time[nm] is None:
            desc.add(nm)
        s = steamid64(x.get('steamid'))
        sid[nm] = s
        if not s:
            bots.add(nm)
    n_meu = sum(1 for v in time.values() if v == 'meu') + sum(1 for nm in amb for x in vistos[nm] if equipe(x.get('time')) == 'meu')
    n_adv = sum(1 for v in time.values() if v == 'adv') + sum(1 for nm in amb for x in vistos[nm] if equipe(x.get('time')) == 'adv')
    n_desc = len(desc) + sum(1 for nm in amb for x in vistos[nm] if equipe(x.get('time')) is None)
    if n_desc:
        avisos.append(f'{n_desc} jogador(es) sem equipe reconhecida no placar: eventos deles não contam como de nenhum dos times')
    if bots:
        avisos.append(f'{len(bots)} jogador(es) sem SteamID64 (bot ou identificador temporário): {", ".join(sorted(bots))}')
    if (n_meu, n_adv) != (5, 5):
        avisos.append(f'elenco com {n_meu} x {n_adv} jogadores: substituições e reconexões com outro nome não são acompanhadas')
    return dict(time=time, sid=sid, ambiguos=amb, bots=bots, desconhecidos=desc, avisos=avisos, n_meu=n_meu, n_adv=n_adv, n_desconhecido=n_desc)


def cobertura(kills, el):
    """Quantas mortes têm vítima e matador identificados no elenco (o matador pode faltar: mundo/queda)."""
    n = len(kills)
    vit = sum(1 for x in kills if norm(x.get('v')) in el['time'])
    mat = sum(1 for x in kills if norm(x.get('a')) in el['time'] or not norm(x.get('a')))
    return dict(mortes=n, vitima_identificada=vit, matador_identificado=mat,
                pct=round(100.0 * min(vit, mat) / n, 1) if n else None)


def presentes_por_round(rp, el):
    """{round: (vivos_meu_no_início, vivos_adv_no_início)} pela presença observada no replay (jogador com posição no
    round). Cobre desconexões, substituições e reconexões. Sem replay, devolve {} (usa o tamanho do elenco)."""
    if not rp:
        return {}
    cont = {}
    for (r, p) in rp['quadros']:
        nm = norm(rp['nomes'].get(p))
        t = el['time'].get(nm)
        if t is None:
            continue
        c = cont.setdefault(r, [0, 0])
        c[0 if t == 'meu' else 1] += 1
    return {r: tuple(v) for r, v in cont.items()}
