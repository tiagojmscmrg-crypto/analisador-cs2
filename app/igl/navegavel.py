"""Motor espacial — dados reais disponíveis offline, sem malha de navegação baixada.

O que existe de verdade:
- Separação de andares OFICIAL: os metadados de radar do jogo (verticalsections) dizem a altura que separa o andar
  inferior em Nuke, Train e Vertigo (e ar_baggage). Com a altura (z) gravada nas demos processadas a partir da 0.1.46,
  cada posição pode ser atribuída ao andar certo. Nas demos antigas não há z.
- Células OBSERVADAS: onde jogadores vivos estiveram nas suas demos (grade de 8 px do radar). Isso não é a malha de
  navegação do jogo: é uma amostra do que foi percorrido. Serve para medir quanto de cada região tem evidência de uso e
  para sugerir um contorno no editor. Nunca vira limite definitivo sozinho.
- Classificação de confiabilidade de cada região: validada pelo usuário / editada pelo usuário / proposta com evidência
  observada / proposta geométrica sem evidência / sem dados.

A malha oficial (arquivos .nav do jogo) não está nos dados do programa e não é baixada automaticamente.
"""
import json
import os
import time

TAM = 8            # px do radar por célula
LADO = 1024 // TAM
MIN_AMOSTRAS = 20  # posições observadas numa região para dizer "com evidência"
MIN_COBERTURA = 0.15
VERSAO = 1


def _md():
    try:
        from ..motor.mapdata import MD
        return MD
    except Exception:
        return {}


def secoes_verticais(radar):
    """(altura que separa o inferior, origem) ou (None, motivo)."""
    base = str(radar or '').replace('_lower', '')
    m = _md().get(base) or {}
    vs = m.get('verticalsections') or {}
    if 'lower' not in vs:
        return None, 'mapa de um andar só nos metadados do radar'
    try:
        return float(vs['lower']['AltitudeMax']), 'metadados de radar do jogo (verticalsections)'
    except (KeyError, TypeError, ValueError):
        return None, 'metadados de andar ilegíveis'


def andar_por_z(radar, z):
    """'inferior' | 'superior' | None (sem z ou mapa de um andar)."""
    lim, _ = secoes_verticais(radar)
    if lim is None or z is None:
        return None
    return 'inferior' if float(z) < lim else 'superior'


def _arq(pasta, radar):
    d = os.path.join(pasta, 'igl', 'navegavel')
    os.makedirs(d, exist_ok=True)
    return os.path.join(d, f'{radar}.json')


def observadas(pasta, partidas, radar, refazer=False):
    """Contagem de posições de jogadores vivos por célula, por andar quando há z. Cache por conjunto de partidas."""
    from . import replaydata
    base = str(radar).replace('_lower', '')
    ks = sorted(int(p['partida']) for p in partidas if (p.get('radar') or '') == base or ('de_' + str(p.get('mapa', '')).lower()) == base)
    f = _arq(pasta, base)
    if not refazer:
        try:
            c = json.load(open(f, encoding='utf-8'))
            if c.get('versao') == VERSAO and c.get('partidas') == ks:
                return c
        except (OSError, ValueError):
            pass
    cont = {'superior': {}, 'inferior': {}, 'sem_andar': {}}
    com_z = sem_z = 0
    lim, origem = secoes_verticais(base)
    for k in ks:
        rp = replaydata.carrega(pasta, k)
        if not rp or str(rp.get('radar') or '') != base:
            continue
        zs = rp.get('z') or {}
        for (r, p), segs in (rp.get('quadros') or {}).items():
            zseg = zs.get((r, p)) or []
            for tm, t0, dt, xs, ys, hs in segs:
                zl = next((z for (zt0, zdt, z) in zseg if abs(zt0 - t0) < 1e-6), None)
                for i in range(0, len(xs), 2):   # 0,5 s basta para cobertura
                    if hs is not None and i < len(hs) and not hs[i]:
                        continue
                    x, y = xs[i], ys[i]
                    if x is None or y is None:
                        continue
                    z = zl[i] if zl and i < len(zl) else None
                    if lim is None:
                        an = 'superior'
                    elif z is None:
                        an = 'sem_andar'
                        sem_z += 1
                    else:
                        an = 'inferior' if z < lim else 'superior'
                        com_z += 1
                    c = int(y // TAM) * LADO + int(x // TAM)
                    if 0 <= c < LADO * LADO:
                        cont[an][c] = cont[an].get(c, 0) + 1
    out = dict(versao=VERSAO, radar=base, tam=TAM, lado=LADO, partidas=ks, gerado=time.strftime('%Y-%m-%dT%H:%M:%S'),
               andares=dict(limite=lim, origem=origem, posicoes_com_z=com_z, posicoes_sem_z=sem_z),
               celulas={a: {str(c): n for c, n in d.items()} for a, d in cont.items()})
    json.dump(out, open(f + '.tmp', 'w', encoding='utf-8'))
    os.replace(f + '.tmp', f)
    return out


def _celulas_da_regiao(pol):
    from .regioes import contem
    xs = [p[0] for p in pol]
    ys = [p[1] for p in pol]
    out = []
    for cy in range(max(0, int(min(ys) // TAM)), min(LADO, int(max(ys) // TAM) + 1)):
        for cx in range(max(0, int(min(xs) // TAM)), min(LADO, int(max(xs) // TAM) + 1)):
            if contem(pol, cx * TAM + TAM / 2, cy * TAM + TAM / 2):
                out.append(cy * LADO + cx)
    return out


def _hull(pts):
    pts = sorted(set(pts))
    if len(pts) < 3:
        return pts
    cr = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])  # noqa: E731
    lo, up = [], []
    for p in pts:
        while len(lo) >= 2 and cr(lo[-2], lo[-1], p) <= 0:
            lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(up) >= 2 and cr(up[-2], up[-1], p) <= 0:
            up.pop()
        up.append(p)
    return lo[:-1] + up[:-1]


def classifica(reg, cob):
    """Confiabilidade de uma região. O status do usuário vem primeiro; a evidência observada só qualifica propostas."""
    st = reg.get('status') or 'proposta'
    if st == 'validada':
        return 'validada', 'Validada por você.'
    if st == 'editada':
        return 'editada', 'Editada por você; ainda não marcada como validada.'
    if cob['celulas'] == 0:
        return 'sem_dados', 'Região sem área útil.'
    if cob['amostras'] >= MIN_AMOSTRAS and cob['cobertura'] >= MIN_COBERTURA:
        return 'proposta_observada', f"Proposta automática; {round(cob['cobertura'] * 100)}% da área tem posições observadas nas suas demos."
    if cob['amostras'] == 0:
        return 'proposta_sem_evidencia', 'Proposta geométrica; nenhuma posição observada dentro dela.'
    return 'proposta_pouca_evidencia', f"Proposta geométrica; só {cob['amostras']} posição(ões) observada(s)."


ROTULOS = dict(rejeitada='Rejeitada por você (continua em uso até ser corrigida ou excluída)', validada='Validada', editada='Editada', proposta_observada='Proposta com evidência observada',
               proposta_pouca_evidencia='Proposta com pouca evidência', proposta_sem_evidencia='Proposta sem evidência', sem_dados='Sem dados')


def relatorio(pasta, partidas, radar):
    from . import regioes
    d = regioes.carrega(pasta, radar)
    if not d:
        return dict(erro='Sem regiões para este radar.')
    ob = observadas(pasta, partidas, radar)
    andar_radar = 'inferior' if str(radar).endswith('_lower') else 'superior'
    try:
        from . import validacao
        rev = {}
        for x in validacao._le(pasta, validacao.REG):
            if x.get('radar') == radar:
                rev[x['regiao']] = x['acao']
    except Exception:
        rev = {}
    out = []
    for r in d['regioes']:
        if len(r.get('poligono') or []) < 3:
            continue
        an = r.get('andar') or andar_radar
        mapa = dict(ob['celulas'].get(an) or {})
        for c, n in (ob['celulas'].get('sem_andar') or {}).items():   # sem z: conta nos dois andares, marcado
            mapa[c] = mapa.get(c, 0) + n
        cel = _celulas_da_regiao(r['poligono'])
        usadas = [c for c in cel if str(c) in mapa]
        cob = dict(celulas=len(cel), observadas=len(usadas), cobertura=round(len(usadas) / len(cel), 3) if cel else 0.0,
                   amostras=sum(mapa[str(c)] for c in usadas))
        cls, motivo = classifica(r, cob)
        if rev.get(r['id']) == 'rejeitar' and (r.get('status') or 'proposta') == 'proposta':
            cls, motivo = 'rejeitada', 'Você rejeitou esta proposta na revisão assistida.'
        out.append(dict(id=r['id'], nome=r['nome'], andar=an, status=r.get('status') or 'proposta', confiabilidade=cls, rotulo=ROTULOS[cls], motivo=motivo, **cob))
    tot = {}
    for x in out:
        tot[x['confiabilidade']] = tot.get(x['confiabilidade'], 0) + 1
    return dict(radar=radar, regioes=out, resumo=tot, rotulos=ROTULOS, andares=ob['andares'], partidas=len(ob['partidas']),
                aviso='Células observadas são onde jogadores estiveram nas suas demos, não a malha de navegação do jogo. Servem de evidência e de '
                      'sugestão no editor; nunca são limite validado nem base de avaliação definitiva.')


def sugestao(pasta, partidas, radar, rid):
    """Contorno sugerido para uma região: envoltória das células observadas dentro dela. Proposta; o editor decide."""
    from . import regioes
    d = regioes.carrega(pasta, radar)
    r = next((x for x in (d or {}).get('regioes', []) if x['id'] == rid), None)
    if not r:
        return dict(erro='Região não encontrada.')
    ob = observadas(pasta, partidas, radar)
    an = r.get('andar') or ('inferior' if str(radar).endswith('_lower') else 'superior')
    mapa = set((ob['celulas'].get(an) or {}).keys()) | set((ob['celulas'].get('sem_andar') or {}).keys())
    pts = []
    for c in _celulas_da_regiao(r['poligono']):
        if str(c) in mapa:
            cx, cy = c % LADO, c // LADO
            pts += [(cx * TAM, cy * TAM), ((cx + 1) * TAM, cy * TAM), ((cx + 1) * TAM, (cy + 1) * TAM), (cx * TAM, (cy + 1) * TAM)]
    h = _hull(pts)
    if len(h) < 3:
        return dict(erro='Poucas posições observadas nesta região para sugerir um contorno.', amostras=len(pts) // 4)
    return dict(id=rid, nome=r['nome'], poligono=[[float(x), float(y)] for x, y in h], status='proposta', origem='envoltória das células observadas',
                aviso='Sugestão: confira no radar antes de aplicar. O nome personalizado da região é mantido.')


def celulas_regiao(pasta, partidas, radar, rid):
    """Centros das células com posições observadas dentro de uma região (para mostrar no radar da revisão)."""
    from . import regioes
    d = regioes.carrega(pasta, radar)
    r = next((x for x in (d or {}).get('regioes', []) if x['id'] == rid), None)
    if not r:
        return dict(erro='Região não encontrada.')
    ob = observadas(pasta, partidas, radar)
    an = r.get('andar') or ('inferior' if str(radar).endswith('_lower') else 'superior')
    mapa = dict(ob['celulas'].get(an) or {})
    for c, n in (ob['celulas'].get('sem_andar') or {}).items():
        mapa[c] = mapa.get(c, 0) + n
    pts = []
    for c in _celulas_da_regiao(r['poligono']):
        n = mapa.get(str(c))
        if n:
            pts.append([(c % LADO) * TAM + TAM / 2, (c // LADO) * TAM + TAM / 2, n])
    return dict(id=rid, pontos=pts, tam=TAM, partidas=len(ob['partidas']), sem_altura=ob['andares']['posicoes_sem_z'] > 0 and ob['andares']['limite'] is not None,
                aviso='Pontos = lugares onde jogadores estiveram nas suas demos. Ausência de pontos não prova que a área é inacessível.')


def api(metodo, rota, q, corpo, partidas, pasta):
    import re
    g = lambda n: ((q.get(n) or [''])[0] if isinstance(q.get(n), list) else q.get(n)) or ''  # noqa: E731
    corpo = corpo or {}
    radar = re.sub(r'[^a-z0-9_]', '', (corpo.get('radar') or g('radar') or ''))
    if not radar:
        return dict(erro='informe o radar')
    if rota == 'navegavel/relatorio':
        return relatorio(pasta, partidas, radar)
    if rota == 'navegavel/sugestao':
        return sugestao(pasta, partidas, radar, corpo.get('id') or g('id'))
    if rota == 'navegavel/andares':
        lim, origem = secoes_verticais(radar)
        return dict(radar=radar, limite=lim, origem=origem)
    return dict(erro=f'rota desconhecida: {rota}')
