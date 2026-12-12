"""Ritmo e sincronização (Fase 4).

Por round, do fim do freeze (t = 0):
- primeiro_contato: primeiro acerto entre os times (tabela de tiros; precisão de 0,01 s); sem tiros, o primeiro abate;
- primeiro_abate / primeira_morte: primeiro abate feito / sofrido pelo time;
- primeiro_reagrupamento: primeiro instante (após 10 s) em que 3+ jogadores ficam a até 12 m do centro do grupo depois
  de estarem espalhados (> 18 m em média) 8 s antes;
- acao_coletiva: primeiro instante depois do primeiro contato (e após 10 s, para não contar a saída da base) com 3+
  jogadores correndo (> 3,5 m/s) ao mesmo tempo;
- plant: instante do plant do time (lado TR);
- intervalo_intra_acao: tempo entre abates consecutivos do time no mesmo confronto (abates a menos de 6 s um do outro);
- intervalo_entre_grupos: entre o primeiro abate do time e o primeiro abate de outro jogador do time a mais de 20 m dele;
- tempo_mudanca: rounds em que 3+ jogadores estiveram juntos perto de um bombsite e o plant saiu no outro: do momento
  em que o grupo deixa o primeiro bombsite até o plant;
- mudancas_velocidade: quantas vezes a intensidade coletiva passa de lenta (< 1,5 m/s) para rápida (> 3,5 m/s).
Intensidade coletiva = velocidade média dos vivos do time, a cada 0,5 s (base para o gráfico).

Categorias (muito lento … muito rápido) são relativas à amostra do mesmo mapa e lado (e contexto, se filtrado), pelos
quantis configuráveis; com menos de 10 rounds na amostra a categoria fica "amostra insuficiente". Nenhum limite universal.
Rounds sem o evento (ex.: sem plant) ficam fora daquela métrica e entram no denominador como "não ocorreu".
"""
import math

from . import amostras as am
from . import replaydata
from . import regioes as reg

CORTES = [0.10, 0.35, 0.65, 0.90]
CATEGORIAS = ['muito rápido', 'rápido', 'normal', 'lento', 'muito lento']   # tempo menor = mais rápido
METRICAS = ['primeiro_contato', 'primeiro_abate', 'primeira_morte', 'primeiro_reagrupamento', 'acao_coletiva', 'plant', 'intervalo_intra_acao',
            'intervalo_entre_grupos', 'tempo_mudanca', 'mudancas_velocidade']
ROTULOS = dict(primeiro_contato='Primeiro contato', primeiro_abate='Primeiro abate', primeira_morte='Primeira morte', primeiro_reagrupamento='Primeiro reagrupamento',
               acao_coletiva='Primeira ação coletiva', plant='Plant', intervalo_intra_acao='Intervalo dentro de uma ação', intervalo_entre_grupos='Intervalo entre grupos',
               tempo_mudanca='Tempo perdido ao mudar de bombsite', mudancas_velocidade='Mudanças de velocidade')


def _site_de(idx, zm, x, y):
    rid = reg.localizar(idx, x, y) if idx else None
    z = zm.get(rid) if rid else None
    return {'Bomb A': 'A', 'Bomb B': 'B'}.get(z)


def round_ritmo(m, rd, rp, eq, idx, zm):
    tr = am.trilhas(m, rd, rp)
    mpp = replaydata.m_por_px(rp)
    meus = [x for x in tr.values() if x['time'] == eq]
    fim = rd['t_fim'] or 115.0
    out = {}
    tm_de = {p: x['time'] for p, x in tr.items()}
    tiros = [a[1] for a in rp.get('acertos') or [] if a[0] == rd['r'] and a[1] is not None and a[1] >= 0 and tm_de.get(a[2]) and tm_de.get(a[3]) and tm_de[a[2]] != tm_de[a[3]]]
    if tiros:
        out['primeiro_contato'] = round(min(tiros), 2)
    elif rd['mortes']:
        out['primeiro_contato'] = rd['mortes'][0]['t']
    quem = eq
    ab = [mo for mo in rd['mortes'] if mo['time_matador'] == quem and mo['tipo'] == 'inimigo']
    mo_ = [mo for mo in rd['mortes'] if mo['time_vitima'] == quem]
    if ab:
        out['primeiro_abate'] = ab[0]['t']
    if mo_:
        out['primeira_morte'] = mo_[0]['t']
    if rd.get('plant_t') is not None and rd.get('plant_time') == quem:
        out['plant'] = rd['plant_t']
    # intensidade coletiva
    serie = []
    vel = {id(x): dict(am.velocidade(x, mpp)) for x in meus}
    t = 0.5
    while t <= fim:
        vs = [v[t] for v in vel.values() if t in v]
        vs = [min(v, 9.0) for v in vs]
        serie.append((round(t, 1), round(sum(vs) / len(vs), 2) if vs else None, sum(1 for v in vs if v > 3.5)))
        t = round(t + am.PASSO, 2)
    t_ini = max(10.0, out.get('primeiro_contato') or 10.0)
    for tt, _med, corr in serie:
        if tt >= t_ini and corr >= 3:
            out['acao_coletiva'] = tt
            break
    mud, lento = 0, True
    for _tt, med, _c in serie:
        if med is None:
            continue
        if med < 1.5:
            lento = True
        elif med > 3.5 and lento:
            mud += 1
            lento = False
    out['mudancas_velocidade'] = mud
    # reagrupamento
    for tt in range(10, int(fim)):
        ps = [p for p in (am.pos_em(x, tt) for x in meus) if p]
        if len(ps) < 3:
            continue
        cx, cy = sum(p[0] for p in ps) / len(ps), sum(p[1] for p in ps) / len(ps)
        if sum(1 for p in ps if math.hypot(p[0] - cx, p[1] - cy) * mpp <= 12) < 3:
            continue
        an = [p for p in (am.pos_em(x, tt - 8) for x in meus) if p]
        if len(an) >= 3:
            ax, ay = sum(p[0] for p in an) / len(an), sum(p[1] for p in an) / len(an)
            if sum(math.hypot(p[0] - ax, p[1] - ay) * mpp for p in an) / len(an) > 18:
                out['primeiro_reagrupamento'] = float(tt)
                break
    # intervalos
    gaps = [b['t'] - a['t'] for a, b in zip(ab, ab[1:]) if b['t'] - a['t'] < 6]
    if gaps:
        out['intervalo_intra_acao'] = round(sum(gaps) / len(gaps), 2)
    por_nome = {x['nome']: x for x in meus}
    if ab and ab[0]['matador'] in por_nome:
        p0 = am.pos_em(por_nome[ab[0]['matador']], ab[0]['t'])
        for b in ab[1:]:
            if b['matador'] != ab[0]['matador'] and b['matador'] in por_nome and p0:
                p1 = am.pos_em(por_nome[b['matador']], b['t'])
                if p1 and math.hypot(p1[0] - p0[0], p1[1] - p0[1]) * mpp > 20:
                    out['intervalo_entre_grupos'] = round(b['t'] - ab[0]['t'], 2)
                    break
    # mudança de bombsite
    if out.get('plant') is not None and idx and rd.get('site') in ('A', 'B'):
        outro = 'B' if rd['site'] == 'A' else 'A'
        saiu, junto = None, False
        for tt in range(5, int(out['plant'])):
            ps = [p for p in (am.pos_em(x, tt) for x in meus) if p]
            if sum(1 for p in ps if _site_de(idx, zm, p[0], p[1]) == outro) >= 3:
                junto, saiu = True, None
            elif junto and saiu is None:
                saiu = tt
        if saiu is not None:
            out['tempo_mudanca'] = round(out['plant'] - saiu, 1)
    return out, serie


def categorias(valores, cortes=CORTES):
    v = sorted(x for x in valores if x is not None)
    if len(v) < 10:
        return None
    q = [v[min(len(v) - 1, int(c * (len(v) - 1) + 0.5))] for c in cortes]
    return dict(limites=[round(x, 2) for x in q], n=len(v))


def classifica(x, lim):
    if x is None or not lim:
        return 'amostra insuficiente' if x is not None else None
    for i, c in enumerate(lim['limites']):
        if x <= c:
            return CATEGORIAS[i]
    return CATEGORIAS[-1]


def api(q, partidas, pasta):
    f = am.filtros_de(q)
    g = lambda n, d='': ((q.get(n) or [''])[0] if isinstance(q.get(n), list) else q.get(n)) or d  # noqa: E731
    eq = 'adv' if g('equipe') == 'adv' else 'meu'
    try:
        cortes = [float(x) for x in g('cortes', '').split(',')] if g('cortes') else CORTES
        if len(cortes) != 4 or sorted(cortes) != cortes or not all(0 < c < 1 for c in cortes):
            cortes = CORTES
    except ValueError:
        cortes = CORTES
    linhas, series = [], {}
    idx, zm = None, {}
    for m, rd, rp in am.rounds_filtrados(pasta, partidas, f):
        if idx is None:
            idx = reg.indice(pasta, rp.get('radar')) or []
            zm = reg.zonas_macro(idx) if idx else {}
        val, serie = round_ritmo(m, rd, rp, eq, idx, zm)
        ch = f"{m['partida']}:{rd['r']}"
        linhas.append(dict(k=m['partida'], r=rd['r'], lado=rd['lado'], ganhou=rd['ganhou'], mapa=m['mapa'], valores=val))
        series[ch] = serie
    lims = {}
    for lado in ('TR', 'CT'):
        for mt in METRICAS:
            if mt == 'mudancas_velocidade':
                continue
            lims[f'{lado}:{mt}'] = categorias([x['valores'].get(mt) for x in linhas if x['lado'] == lado], cortes)
    for x in linhas:
        x['categorias'] = {mt: classifica(v, lims.get(f"{x['lado']}:{mt}")) for mt, v in x['valores'].items() if mt != 'mudancas_velocidade'}
    resumo = []
    for lado in ('TR', 'CT'):
        ls = [x for x in linhas if x['lado'] == lado]
        for mt in METRICAS:
            vs = sorted(x['valores'][mt] for x in ls if x['valores'].get(mt) is not None)
            if not ls:
                continue
            resumo.append(dict(lado=lado, metrica=mt, nome=ROTULOS[mt], ocorreu=am.prop(len(vs), len(ls)),
                               mediana=vs[len(vs) // 2] if vs else None, p25=vs[len(vs) // 4] if vs else None, p75=vs[(3 * len(vs)) // 4] if vs else None,
                               limites=lims.get(f'{lado}:{mt}')))
    sel = g('round')
    return dict(equipe=eq, rounds=len(linhas), cortes=cortes, categorias=CATEGORIAS, rotulos=ROTULOS, resumo=resumo, linhas=linhas,
                serie=series.get(sel) if sel else None,
                metodo='Categorias relativas à amostra do mesmo mapa e lado (quantis ' + ', '.join(f'{int(c * 100)}%' for c in cortes) + '); menos de 10 rounds = amostra insuficiente. Tempos a partir do fim do freeze.')
