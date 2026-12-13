"""IGL Academy — Decisão rápida: sem informação futura antes da resposta, fluxo de resposta e histórico.

Usa replays SINTÉTICOS (nomes genéricos), restritos a este teste. Dois replays com o mesmo começo e futuros
diferentes têm de produzir exatamente o mesmo conteúdo antes da resposta.
"""
import copy
import json
import os
import sys
import tempfile

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from app.igl import academy, rounds  # noqa: E402

MEU = ['m1', 'm2', 'm3', 'm4', 'm5']
ADV = ['a1', 'a2', 'a3', 'a4', 'a5']
CORTE = 30.0


def base():
    placar = [dict(partida=1, nome=n, steamid=str(76561190000000000 + i), time='meu') for i, n in enumerate(MEU)] + \
             [dict(partida=1, nome=n, steamid=str(76561190000000100 + i), time='inimigo') for i, n in enumerate(ADV)]
    deb = dict(placar=placar,
               rounds_deb=[dict(partida=1, r=1, lado='TR', ganhou=True, motivo='bomb_exploded', t_fim=95.0, compra_meu='full', compra_adv='full',
                                placar_antes='3-2', plant=60.0, plant_quem='m1')],
               kills_all=[dict(partida=1, r=1, t=12.0, a='m1', v='a1', valida=True), dict(partida=1, r=1, t=20.5, a='a2', v='m2', valida=True),
                          dict(partida=1, r=1, t=45.0, a='m3', v='a2', valida=True), dict(partida=1, r=1, t=70.0, a='a3', v='m4', valida=True)],
               neblina=[dict(partida=1, r=1, nome='a2', iv='18.0-21.0'), dict(partida=1, r=1, nome='a3', iv='28.0-40.0')],
               economia=[dict(partida=1, r=1, time='meu', eq=4500, dinheiro=800), dict(partida=1, r=1, time='adv', eq=4600, dinheiro=500)])
    nomes = MEU + ADV
    n = 400
    quadros = []
    for i, nm in enumerate(nomes):
        xs = [100.0 + i * 20 + j * 0.5 for j in range(n)]
        ys = [200.0 + j * 0.25 for j in range(n)]
        hp = [100] * n
        quadros.append([1, i, 2 if nm in MEU else 3, 0.0, 0.25, xs, ys, [0] * n, hp])
    ev = [[1, 12.0, 'kill', 300, 300, 'm1', 'a1'], [1, 20.5, 'kill', 300, 300, 'a2', 'm2'], [1, 45.0, 'kill', 300, 300, 'm3', 'a2'],
          [1, 60.0, 'plant', 500, 600, 'm1', ''], [1, 70.0, 'kill', 300, 300, 'a3', 'm4']]
    rp = dict(partida=1, mapa='Mirage', radar='de_mirage', escala=5.0, quadros=quadros,
              tabelas=dict(replay_jogadores=dict(c=['p', 'nome', 'eu'], v=[[i, nm, 'False'] for i, nm in enumerate(nomes)]),
                           replay_eventos=dict(c=['r', 't', 'tipo', 'x', 'y', 'a', 'v'], v=ev),
                           replay_tiros=dict(c=['r', 't', 'p', 'tipo', 'v', 'dano'], v=[]),
                           replay_estado=dict(c=['r', 't', 'p', 'ar', 'hl', 'din', 'k', 'a', 'd', 'inv', 'c4', 'kit', 'arma'],
                                              v=[[1, 0, i, 100, 1, 800, 0, 0, 0, 'knife_t|AK-47|Flashbang', 1 if i == 0 else 0, 0, 'AK-47'] for i in range(5)])))
    return deb, rp


def futuro_diferente(deb, rp):
    """Mesmo começo até o corte; tudo depois muda: mortes (inclusive uma NO instante do corte), plant, fim, vencedor,
    duração, visibilidade depois do corte, estado e posições depois do corte."""
    deb, rp = copy.deepcopy(deb), copy.deepcopy(rp)
    rd = deb['rounds_deb'][0]
    rd.update(ganhou=False, motivo='t_killed', t_fim=CORTE + 0.4, plant=None, plant_quem='')
    deb['kills_all'] = [k for k in deb['kills_all'] if k['t'] < CORTE] + [dict(partida=1, r=1, t=CORTE, a='a3', v='m1', valida=True),
                                                                          dict(partida=1, r=1, t=CORTE + 0.2, a='a4', v='m3', valida=True)]
    deb['neblina'] = [dict(partida=1, r=1, nome='a2', iv='18.0-21.0'), dict(partida=1, r=1, nome='a3', iv='28.0-30.2'), dict(partida=1, r=1, nome='a5', iv='31.0-33.0')]
    rp['tabelas']['replay_eventos']['v'] = [e for e in rp['tabelas']['replay_eventos']['v'] if e[1] < CORTE] + [[1, CORTE, 'kill', 1, 1, 'a3', 'm1']]
    i0 = int(CORTE / 0.25)
    for q in rp['quadros']:
        for j in range(i0, len(q[5])):
            q[5][j] = 900.0
            q[6][j] = 900.0
            q[8][j] = 0
    rp['tabelas']['replay_estado']['v'].append([1, CORTE, 0, 0, 0, 9999, 0, 0, 0, 'knife_t', 0, 0, 'knife'])
    return deb, rp


def perfil(d, deb, rp):
    os.makedirs(os.path.join(d, 'rp'), exist_ok=True)
    json.dump(deb, open(os.path.join(d, 'rp', 'deb_1.json'), 'w'))
    json.dump(rp, open(os.path.join(d, 'rp', 'rp_1.json'), 'w'))
    rounds._CACHE.clear()
    from app.igl import replaydata
    replaydata._C.clear()
    return [dict(partida=1, mapa='Mirage', data='01/01', ts=1, placar='13-9')]


def _sem_id(x):
    x = copy.deepcopy(x)
    for k in ('id', 'criada', 'pergunta_just'):
        x.pop(k, None)
    return x


def test_mesmo_comeco_futuros_diferentes_mesmo_conteudo():
    deb, rp = base()
    with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b:
        PA = perfil(a, deb, rp)
        ea = academy.api('POST', 'academy/iniciar', {}, {'partida': 1, 'r': 1, 'relogio': '1:25'}, PA, a)
        deb2, rp2 = futuro_diferente(deb, rp)
        PB = perfil(b, deb2, rp2)
        eb = academy.api('POST', 'academy/iniciar', {}, {'partida': 1, 'r': 1, 'relogio': '1:25'}, PB, b)
        assert 'erro' not in ea and 'erro' not in eb, (ea, eb)
        ja, jb = json.dumps(_sem_id(ea), sort_keys=True), json.dumps(_sem_id(eb), sort_keys=True)
        assert ja == jb, 'o conteúdo antes da resposta depende do futuro'
        texto = json.dumps(_sem_id(ea), ensure_ascii=False)
        for proibido in ('"m1"', '"a3"', '"partida"', 't_fim', 'ganhou', 'resultado', '13-9', '01/01', 'placar_final', 'sequencia', 'rotulos'):
            assert proibido not in texto, f'campo ou nome proibido antes da resposta: {proibido}'
        s = ea['situacao']
        assert s['vivos'] == [4, 4] and len(s['abates']) == 2, 'o abate no instante do corte não pode entrar'
        adv = {x['rotulo']: x for x in s['adversarios']}
        assert adv['Adversário 3']['conhecimento'] == 'visto agora'
        assert adv['Adversário 2']['vivo'] and adv['Adversário 2']['conhecimento'] == 'última posição vista' and adv['Adversário 2']['idade_s'] == 9.0
        assert adv['Adversário 5']['conhecimento'] == 'desconhecido' and adv['Adversário 5']['x'] is None, 'adversário só visto depois do corte não aparece'
        assert s['compra_time'] == 'pistol' and s['c4']['plantada'] is False and s['c4']['com_aliado'] is True
        assert all(p[3] in ('a', 'v') for f in s['revisao'] for p in f['pos'])
        # a revelação só vem depois da resposta, e cada perfil revela o seu próprio futuro
        ra = academy.api('POST', 'academy/responder', {}, {'id': ea['id'], 'opcao': 'exec_a', 'justificativa': 'x'}, PA, a)['revelacao']
        rb = academy.api('POST', 'academy/responder', {}, {'id': eb['id'], 'opcao': 'exec_a'}, PB, b)['revelacao']
        assert ra['ganhou'] is True and rb['ganhou'] is False and rb['coincide'] is False
        assert ra['coincide'] is None and ra['acao_t_depois'] == 30.0, 'plant 30 s depois do corte fica fora do horizonte de comparação (20 s)'
        assert ra['rotulos']['Aliado 1'] == 'm1'


def test_resposta_original_historico_favorito_e_retomar():
    deb, rp = base()
    with tempfile.TemporaryDirectory() as d:
        P = perfil(d, deb, rp)
        A = lambda m, r, c=None, q=None: academy.api(m, r, q or {}, c, P, d)  # noqa: E731
        e = A('POST', 'academy/iniciar', {'partida': 1, 'r': 1, 'relogio': '1:25', 'tempo_limite': 10})
        assert e['tempo_limite'] == 10 and e['rating'] == 'Em calibração' and e['categoria'] == 'Estudo livre'
        ab = A('GET', 'academy/abrir', q={'id': e['id']})
        assert 'situacao' in ab and 'revelacao' not in ab and 'resposta' not in ab, 'retomar uma tentativa aberta não revela nada'
        assert A('POST', 'academy/responder', {'id': e['id'], 'opcao': 'inexistente'}).get('erro')
        r = A('POST', 'academy/responder', {'id': e['id'], 'opcao': 'outra', 'outra': 'Lurk no B', 'justificativa': 'meio vazio', 'tempo_resposta_s': 3.1, 'expirou': True})
        assert r['tentativa']['resposta']['outra'] == 'Lurk no B' and r['tentativa']['resposta']['expirou']
        assert A('POST', 'academy/responder', {'id': e['id'], 'opcao': 'save'})['erro'], 'a resposta original não pode mudar'
        A('POST', 'academy/reflexao', {'id': e['id'], 'texto': 'depois de ver'})
        A('POST', 'academy/favorito', {'id': e['id'], 'valor': True})
        h = A('GET', 'academy/historico')['tentativas'][0]
        assert h['favorito'] and h['reflexao'] and h['decisao'] == 'Outra decisão' and h['replay_disponivel']
        x = json.load(open(os.path.join(d, 'academy', 'tentativas.json')))[0]
        assert x['resposta']['opcao'] == 'outra' and x['reflexao'] == 'depois de ver' and x['t'] == 30.0 and x['versao'] == 'academy-1'
        assert x['ordem_evento'] == 2 and x['perspectiva'] == 'time'
        # demo apagada: histórico preservado, replay indisponível
        os.remove(os.path.join(d, 'rp', 'deb_1.json'))
        assert not A('GET', 'academy/historico')['tentativas'][0]['replay_disponivel']
        assert A('POST', 'academy/iniciar', {'partida': 1, 'r': 1, 'relogio': '0:01'}).get('erro')


def test_momento_inelegivel_e_alternativas_fixas():
    deb, rp = base()
    with tempfile.TemporaryDirectory() as d:
        P = perfil(d, deb, rp)
        assert 'erro' in academy.api('POST', 'academy/iniciar', {}, {'partida': 1, 'r': 1, 'relogio': '0:10'}, P, d), 'depois do fim do round'
        e = academy.api('POST', 'academy/iniciar', {}, {'partida': 1, 'r': 1, 'relogio': '0:40'}, P, d)
        assert e['situacao']['c4']['plantada'] and [o['id'] for o in e['opcoes']][-1] == 'outra'
        ids = [o['id'] for o in e['opcoes']]
        assert ids[:2] == ['segurar', 'cobrir'] and 'manter' not in ids, 'pós-plant TR; sem estratégia registrada não há "manter o plano" duplicado'
        textos = [o['texto'] for o in e['opcoes']]
        assert len(set(textos)) == len(textos)


if __name__ == '__main__':
    n = 0
    for nome, f in list(globals().items()):
        if nome.startswith('test_') and callable(f):
            f()
            n += 1
    print(f'{n} testes do Academy passaram')
