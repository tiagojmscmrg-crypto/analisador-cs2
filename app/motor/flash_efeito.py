"""Efeito de cada flash sobre cada inimigo, a partir dos eventos da demo.

Separa quatro coisas que costumam ser misturadas:
  - cegou: o inimigo recebeu player_blind desta granada (mesma entidade) por pelo menos 1 s;
  - cego no contato: no primeiro contato dele com o time de quem lançou (dano dado/recebido ou tiro dele)
    ainda restava cegueira (estimado: início do player_blind + duração);
  - morto cego: ele morreu para o time de quem lançou antes de a cegueira acabar;
  - assistência oficial de flash: o próprio jogo marcou assistedflash na morte dele com quem lançou como assistente.
A ligação flash → efeito é pela entidade da granada, então a ordem dos eventos na demo não importa.
"""

TICK = 64
MIN_CEGO = 1.0  # menos de 1 s de cegueira não conta como "cegou"
JANELA_CONTATO = 6.0


def efeitos_flash(t, ent, quem, meu_tm, blinds, hurts, tiros, mortes, tm):
    """t: tick da explosão; ent: entidade da granada; quem: quem lançou; meu_tm: time de quem lançou.
    blinds: [dict(tick, user, dur, ent)]; hurts: [dict(tick, att, vit)]; tiros: [dict(tick, user)];
    mortes: [dict(tick, att, vit, assister, flash)]; tm(nome) -> time do jogador nesse tick.
    Devolve uma lista (um item por inimigo cegado), em ordem de nome."""
    meus = [b for b in blinds if b.get('ent') == ent and abs(int(b['tick']) - t) <= 2]
    out = []
    for b in sorted(meus, key=lambda x: (str(x['user']), int(x['tick']))):
        n, dur, tb = b['user'], float(b['dur']), int(b['tick'])
        if tm(n) == meu_tm or dur < MIN_CEGO:
            continue
        fim = tb + dur * TICK
        lim = t + JANELA_CONTATO * TICK
        cs = [int(h['tick']) for h in hurts if t < int(h['tick']) <= lim and (
            (h['att'] == n and tm(h['vit']) == meu_tm) or (h['vit'] == n and tm(h['att']) == meu_tm))]
        cs += [int(x['tick']) for x in tiros if x['user'] == n and t < int(x['tick']) <= lim]
        e = dict(nome=n, cego_s=round(dur, 1), contato='sem', resta_s=None, morto_cego=False, morto_por='', assist_oficial=False, assistente='', assist_tipo='',
                 tick_ini=tb, tick_fim=int(fim), ent=b.get('ent'))
        if cs:
            cc = min(cs)
            e['resta_s'] = round((fim - cc) / TICK, 1)
            e['contato'] = 'cego' if fim - cc > 0 else 'acabou'
        for m in mortes:
            if m['vit'] != n or int(m['tick']) <= t or tm(m['att']) != meu_tm:
                continue
            if int(m['tick']) <= fim:
                e['morto_cego'] = True
                e['morto_por'] = m['att']
            ass = m.get('assister')
            if isinstance(ass, str) and ass:  # assistência registrada pelo jogo nessa morte (de flash ou de dano)
                e['assistente'] = ass
                e['assist_tipo'] = 'flash' if m.get('flash') else 'dano'
                e['assist_oficial'] = bool(m.get('flash')) and ass == quem
            break  # cada jogador morre uma vez por round
        out.append(e)
    return out


def texto_contato(efs):
    """Mesmo texto que o programa já mostrava ("Fulano: contato com 2,1 s de cegueira restante")."""
    out = []
    for e in efs:
        if e['contato'] == 'sem':
            out.append(f"{e['nome']}: sem contato em {JANELA_CONTATO:.0f} s")
        elif e['contato'] == 'cego':
            out.append(f"{e['nome']}: contato com {e['resta_s']:.1f} s de cegueira restante".replace('.', ','))
        else:
            out.append(f"{e['nome']}: a cegueira acabou {-e['resta_s']:.1f} s antes do contato".replace('.', ','))
    return '; '.join(out)
