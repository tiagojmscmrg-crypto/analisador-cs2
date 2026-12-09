"""O que aconteceu no jogo durante o efeito de uma granada (flash e molotov/incendiária).

Origem de cada informação:
  - demo (evento): player_blind (vítima, duração, entidade da granada), player_hurt (dano e quem), player_death (+ assistência
    oficial assistedflash), weapon_fire (disparos), inferno_startburn / inferno_expire (início e fim do fogo), smokegrenade_detonate;
  - cálculo: intervalos em ticks (64 por segundo; arredonda só para mostrar), distâncias, velocidade, entrada numa região;
  - regra: leituras "sem combate", "parou", "recuou", "outra rota", "contenção de grupo";
  - indisponível: a demo não traz a área real do fogo (só o ponto): usamos um raio aproximado; não há evento de "smoke apagou o fogo",
    então o fim antecipado é inferido (fogo que acabou cedo + smoke estourando ali naquele instante).
A granada é identificada por tick da explosão + entidade (gid): duas flashes próximas, mesmo do mesmo jogador, ficam separadas.
"""
import math

TICK = 64
U_M = 39.37                  # unidades do jogo por metro
JANELA_CONTATO_POS = 5.0     # contato depois da cegueira: até 5 s após o fim, com a MESMA vítima (mesma disputa)
RAIO_FOGO = 150.0            # ~3,8 m: o fogo cobre mais ou menos isso a partir do ponto de explosão (aproximação)
NIVEL_FOGO_M = 3.0           # mais que isso acima/abaixo do fogo = outro andar
APROX_DIST_M = 25.0          # só conta como "vindo" quem estava a até 25 m do fogo quando ele acendeu
APROX_PROGRESSO_M = 2.0      # e tinha chegado pelo menos 2 m mais perto nos 3 s anteriores
PARADO_UPS = 40.0            # menos que isso (unidades/s) é parado
PARADA_MIN_S = 1.0           # parada só conta se durar 1 s ou mais (oscilação curta não é parada)
RECUO_M = 3.0
OUTRA_ROTA_M = 8.0
FOGO_NORMAL_S = 5.3          # molotov queima ~5,5 s e incendiária ~7 s: menos que isso, com smoke estourando perto, foi apagado


def _s(ticks):
    return round(ticks / TICK, 2)


# ------------------------------------------------------------------ flash
def leitura_flash(e, t, fim, meu_tm, tm, hurts, tiros, mortes, quem, pos=None, lugar=None, blinds_outros=None, aliados=None, rel=None):
    """Completa o efeito de uma vítima (dicionário de flash_efeito) com combate, contato posterior, travessias e sobreposição.
    t = tick da explosão; fim = tick em que a cegueira dessa vítima acaba; tudo em ticks."""
    n = e['nome']
    tb = e['tick_ini']
    rel = rel or (lambda x: x / TICK)
    comb = [h for h in hurts if tb <= h['tick'] <= fim and (
        (h['vit'] == n and tm(h['att']) == meu_tm) or (h['att'] == n and tm(h['vit']) == meu_tm))]
    comb.sort(key=lambda h: h['tick'])
    e['combate'] = [dict(t=round(rel(h['tick']), 3), att=h['att'], vit=h['vit'], dano=int(h.get('dano') or 0)) for h in comb[:8]]
    e['participantes'] = sorted({h['att'] if h['vit'] == n else h['vit'] for h in comb})
    e['dano_na_vitima'] = sum(int(h.get('dano') or 0) for h in comb if h['vit'] == n)
    e['dano_da_vitima'] = sum(int(h.get('dano') or 0) for h in comb if h['att'] == n)
    e['resta_combate_s'] = _s(fim - comb[0]['tick']) if comb else None
    e['t_combate'] = round(rel(comb[0]['tick']), 3) if comb else None
    e['disparos_vitima'] = sum(1 for x in tiros if x['user'] == n and tb <= x['tick'] <= fim)  # disparo: alvo desconhecido
    morte = next((m for m in mortes if m['vit'] == n and tb <= m['tick'] <= fim and tm(m['att']) == meu_tm), None)
    e['t_morte'] = round(rel(morte['tick']), 3) if morte else None
    e['resta_morte_s'] = _s(fim - morte['tick']) if morte else None
    e['tick_fim'] = int(fim)
    e['t_fim'] = round(rel(fim), 3)
    # contato depois: mesma vítima (mesma disputa), até 5 s depois do fim da cegueira
    e['contato_pos_s'] = e['t_contato_pos'] = None
    e['contato_pos_quem'] = ''
    if not comb and not morte:
        dep = sorted((h for h in hurts if fim < h['tick'] <= fim + JANELA_CONTATO_POS * TICK and (
            (h['vit'] == n and tm(h['att']) == meu_tm) or (h['att'] == n and tm(h['vit']) == meu_tm))), key=lambda h: h['tick'])
        if dep:
            e['contato_pos_s'] = _s(dep[0]['tick'] - fim)
            e['t_contato_pos'] = round(rel(dep[0]['tick']), 3)
            e['contato_pos_quem'] = dep[0]['att'] if dep[0]['vit'] == n else dep[0]['vit']
    # cobertura: a vítima precisa ter posição em boa parte do efeito para dizer "sem combate"
    cob = None
    if pos is not None:
        amostras = list(range(tb, fim + 1, 8)) or [tb]
        ok = sum(1 for k in amostras if pos(n, k) is not None)
        cob = ok / len(amostras)
    e['cobertura'] = None if cob is None else round(cob, 2)
    if morte:
        e['leitura'] = 'morto_cego'
    elif comb:
        e['leitura'] = 'combate_cego'
    elif cob is not None and cob < 0.5:
        e['leitura'] = 'indeterminado'
    else:
        e['leitura'] = 'sem_combate'
    # outra flash cegando a mesma vítima ao mesmo tempo: crédito ambíguo
    e['sobreposta'] = []
    for b in blinds_outros or []:
        if b['user'] != n or b.get('ent') == e.get('ent'):
            continue
        ini2, fim2 = int(b['tick']), int(b['tick']) + float(b['dur']) * TICK
        if ini2 <= fim and fim2 >= tb and float(b['dur']) >= 1:
            e['sobreposta'].append(dict(gid=b.get('gid', ''), ini=round(rel(ini2), 3), fim=round(rel(fim2), 3)))
    ev = [x for x in (e['t_combate'], e['t_morte']) if x is not None]
    e['ambiguo'] = bool(e['sobreposta']) and any(any(s['ini'] <= x <= s['fim'] for s in e['sobreposta']) for x in ev)
    # travessia: aliado que entrou na região (lugar do radar) onde a vítima estava cega, durante a cegueira
    e['regiao'] = ''
    e['travessias'] = []
    if pos is not None and lugar is not None:
        pv = pos(n, tb)
        reg = lugar(pv[0], pv[1]) if pv else ''
        e['regiao'] = reg or ''
        if reg:
            for a in aliados or []:
                p0 = pos(a, tb)
                if not p0 or not p0[3] or lugar(p0[0], p0[1]) == reg:
                    continue
                for k in range(tb, fim + 1, 8):
                    pk = pos(a, k)
                    if pk and pk[3] and lugar(pk[0], pk[1]) == reg:
                        e['travessias'].append(dict(nome=a, t=round(rel(k), 3)))
                        break
    return e


# ------------------------------------------------------------------ molotov / incendiária
def _dist(a, b):
    return math.hypot(a[0] - b[0], a[1] - b[1])


def movimento_fogo(t_ini, t_fim, fogo, inimigos, eventos=None, dano=None, rel=None, fim_inferido=None):
    """t_ini/t_fim: ticks do fogo; fogo = (x, y, z) em unidades do jogo; inimigos = {nome: [(tick, x, y, z, vivo), ...]} a cada 8 ticks,
    de 4 s antes do fogo até 5 s depois do fim; eventos = {nome: [(tick, 'cegado'|'perdeu_colega'|'combate')]}; dano = {nome: dano do fogo}."""
    rel = rel or (lambda x: x / TICK)
    eventos = eventos or {}
    dano = dano or {}
    out = []
    for nome, pts in sorted(inimigos.items()):
        P = sorted(p for p in pts if p[1] is not None)
        r = dict(nome=nome, dano=int(dano.get(nome, 0)), classe='inconclusivo', paradas=[], t_travessia=None, t_retomada=None, fatores=[],
                 observado_ate=None, dist_ini_m=None)
        em = {p[0]: p for p in P}
        p0 = em.get(t_ini) or next((p for p in P if abs(p[0] - t_ini) <= 8), None)
        if not p0 or not p0[4]:
            continue  # morto ou sem posição quando o fogo acendeu: não entra
        r['dist_ini_m'] = round(_dist(p0[1:3], fogo) / U_M, 1)
        if r['dist_ini_m'] > APROX_DIST_M:
            r['classe'] = 'sem_aproximacao'
            out.append(r)
            continue
        if abs(p0[3] - fogo[2]) / U_M > NIVEL_FOGO_M:
            r['classe'] = 'outro_andar'
            out.append(r)
            continue
        if _dist(p0[1:3], fogo) <= RAIO_FOGO:  # já estava dentro quando acendeu: não é travessia nem tentativa de passagem
            r['classe'] = 'estava_no_fogo'
            out.append(r)
            continue
        if False:
            r['classe'] = 'outro_andar'
            out.append(r)
            continue
        antes = [p for p in P if t_ini - 3 * TICK <= p[0] <= t_ini and p[4]]
        if len(antes) < 4:
            r['classe'] = 'inconclusivo'
            r['motivo'] = 'posições insuficientes antes do fogo'
            out.append(r)
            continue
        d_antes = _dist(antes[0][1:3], fogo) / U_M
        d0 = _dist(p0[1:3], fogo) / U_M
        ult1 = [p for p in antes if p[0] >= t_ini - TICK]
        vel1 = (_dist(ult1[0][1:3], ult1[-1][1:3]) / max(1e-6, (ult1[-1][0] - ult1[0][0]) / TICK)) if len(ult1) >= 2 else 0
        if vel1 < PARADO_UPS:
            r['classe'] = 'ja_parado'
            out.append(r)
            continue
        if d0 > APROX_DIST_M or d_antes - d0 < APROX_PROGRESSO_M:
            r['classe'] = 'sem_aproximacao'
            out.append(r)
            continue
        # vinha em direção ao fogo: o que fez depois
        depois = [p for p in P if p[0] >= t_ini]
        r['observado_ate'] = round(rel(depois[-1][0]), 3) if depois else None
        cruz = next((p for p in depois if p[4] and _dist(p[1:3], fogo) <= RAIO_FOGO), None)
        if cruz:
            r['t_travessia'] = round(rel(cruz[0]), 3)
        # paradas durante o fogo (velocidade baixa por 1 s ou mais)
        ini = None
        for a, b in zip(depois, depois[1:]):
            if b[0] > t_fim + TICK:
                break
            v = _dist(a[1:3], b[1:3]) / max(1e-6, (b[0] - a[0]) / TICK)
            if v < PARADO_UPS and b[4]:
                ini = a[0] if ini is None else ini
            else:
                if ini is not None and b[0] - ini >= PARADA_MIN_S * TICK:
                    r['paradas'].append(dict(ini=round(rel(ini), 3), fim=round(rel(a[0]), 3), dur_s=_s(a[0] - ini)))
                ini = None
        if ini is not None and depois and min(depois[-1][0], t_fim) - ini >= PARADA_MIN_S * TICK:
            f_ = min(depois[-1][0], t_fim)
            r['paradas'].append(dict(ini=round(rel(ini), 3), fim=round(rel(f_), 3), dur_s=_s(f_ - ini), ate_fim_observado=True))
        # recuo / outra rota: comparar o deslocamento depois com a direção em que vinha
        vind = (p0[1] - antes[0][1], p0[2] - antes[0][2])
        dentro = [p for p in depois if p[0] <= t_fim + TICK and p[4]]
        dmax_long = 0.0
        desl_fim = None
        if dentro:
            pf = dentro[-1]
            desl_fim = (pf[1] - p0[1], pf[2] - p0[2])
            dmax_long = max(_dist(p[1:3], fogo) / U_M - d0 for p in dentro)
        cls = None
        if cruz and cruz[0] <= t_fim:
            cls = 'atravessou'
        elif desl_fim is not None and dmax_long >= RECUO_M:
            n1 = math.hypot(*vind) or 1
            n2 = math.hypot(*desl_fim) or 1
            cos = -(vind[0] * desl_fim[0] + vind[1] * desl_fim[1]) / (n1 * n2)
            if cos >= 0.5:
                cls = 'recuou'
            elif math.hypot(*desl_fim) / U_M >= OUTRA_ROTA_M:
                cls = 'outra_rota'
            else:
                cls = 'recuou'
        elif r['paradas']:
            cls = 'parou'
        elif cruz:
            cls = 'atravessou_depois'
        elif depois and depois[-1][0] < t_fim:
            cls = 'inconclusivo'
            r['motivo'] = 'a posição some ou o round acaba antes do fim do fogo'
        else:
            cls = 'inconclusivo'
            r['motivo'] = 'movimento sem padrão claro'
        if cls == 'parou' and cruz and cruz[0] > t_fim:
            r['t_retomada'] = r['t_travessia']
        elif cls in ('parou', 'recuou') and r['paradas']:
            ult = r['paradas'][-1]
            nxt = next((p for p in depois if rel(p[0]) > ult['fim'] and _dist(p[1:3], fogo) / U_M < _dist([q for q in depois if rel(q[0]) <= ult['fim']][-1][1:3], fogo) / U_M - APROX_PROGRESSO_M), None)
            if nxt:
                r['t_retomada'] = round(rel(nxt[0]), 3)
        r['classe'] = cls
        # fatores ao mesmo tempo que a parada / recuo
        jan = [(p['ini'], p['fim']) for p in r['paradas']] or [(rel(t_ini), rel(t_fim))]
        for tk, tipo in eventos.get(nome, []):
            if any(a_ - 0.5 <= rel(tk) <= b_ for a_, b_ in jan):
                r['fatores'].append(dict(t=round(rel(tk), 3), tipo=tipo))
        out.append(r)
    vindo = [x for x in out if x['classe'] not in ('ja_parado', 'sem_aproximacao', 'outro_andar', 'estava_no_fogo')]
    inter = [x for x in vindo if x['classe'] in ('parou', 'recuou', 'outra_rota')]
    atrav = [x for x in vindo if x['classe'] == 'atravessou']
    grupo = dict(vindo=len(vindo), interromperam=len(inter), atravessaram=len(atrav),
                 inconclusivos=sum(1 for x in vindo if x['classe'] == 'inconclusivo'),
                 contencao_grupo=len(vindo) >= 2 and len(inter) >= 2)
    return dict(fogo=dict(t_ini=round(rel(t_ini), 3), t_fim=round(rel(t_fim), 3), dur_s=_s(t_fim - t_ini), fim_inferido=fim_inferido,
                          area=f'ponto da explosão com raio aproximado de {RAIO_FOGO / U_M:.1f} m'.replace('.', ',')),
                inimigos=out, grupo=grupo)
