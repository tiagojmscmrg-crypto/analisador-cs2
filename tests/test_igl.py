"""Testes do módulo IGL (situações numéricas, conversões, tempo, pós-plant, trades, filtros e confiabilidade).

Usa uma partida sintética com nomes genéricos (sem dados de jogadores reais). Com CS2_DADOS_REAIS apontando para
a pasta de dados do programa, confere também a coerência dos números com as partidas reais analisadas.
"""
import json
import os
import sys
import tempfile

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from app.igl import analise, rounds  # noqa: E402
from app.igl.confiab import taxa  # noqa: E402
from app.correcoes import corrige_troca  # noqa: E402

MEU = ['m1', 'm2', 'm3', 'm4', 'm5']
ADV = ['a1', 'a2', 'a3', 'a4', 'a5']


def deb_sintetico():
    placar = [dict(partida=1, nome=n, steamid=str(100 + i), time='meu') for i, n in enumerate(MEU)] + \
             [dict(partida=1, nome=n, steamid=str(200 + i), time='inimigo') for i, n in enumerate(ADV)]
    R = [
        # R1 TR: 5x4 -> 5x3 -> plant aos 40 s -> 4x3 -> vence
        dict(partida=1, r=1, lado='TR', ganhou=True, motivo='bomb_exploded', t_fim=80.0, compra_meu='pistol', compra_adv='pistol', plant=40.0, plant_quem='m1'),
        # R2 TR: 4x5 -> 4x4 -> 3x4 ... perde por tempo
        dict(partida=1, r=2, lado='TR', ganhou=False, motivo='time_ran_out', t_fim=115.0, compra_meu='eco', compra_adv='full', plant=None, plant_quem=''),
        # R3 CT: adv planta aos 50 s com 4x4; perdemos o retake
        dict(partida=1, r=3, lado='CT', ganhou=False, motivo='bomb_exploded', t_fim=95.0, compra_meu='full', compra_adv='eco', plant=50.0, plant_quem='a1'),
    ]
    K = [
        dict(partida=1, r=1, t=10.0, a='m1', v='a1', valida=True), dict(partida=1, r=1, t=20.0, a='m2', v='a2', valida=True),
        dict(partida=1, r=1, t=45.0, a='a3', v='m3', valida=True), dict(partida=1, r=1, t=47.0, a='m4', v='a3', valida=True),  # troca de m3 em 2 s
        dict(partida=1, r=1, t=60.0, a='m4', v='a4', valida=True), dict(partida=1, r=1, t=61.0, a='m5', v='a5', valida=True),
        dict(partida=1, r=1, t=50.0, a='m1', v='a9', valida=True),  # vítima desconhecida: não muda a contagem
        dict(partida=1, r=1, t=99.0, a='x', v='m2', valida=True, pos_round=True),  # depois do fim: ignorada
        dict(partida=1, r=2, t=15.0, a='a1', v='m1', valida=True), dict(partida=1, r=2, t=30.0, a='m2', v='a1', valida=False),  # inválida
        dict(partida=1, r=2, t=31.0, a='m2', v='a2', valida=True), dict(partida=1, r=2, t=40.0, a='a3', v='m2', valida=True),
        dict(partida=1, r=3, t=20.0, a='a1', v='m1', valida=True), dict(partida=1, r=3, t=25.0, a='m2', v='a2', valida=True),
        dict(partida=1, r=3, t=70.0, a='a3', v='m2', valida=True),
    ]
    return dict(placar=placar, rounds_deb=R, kills_all=K)


def modelo():
    with tempfile.TemporaryDirectory() as d:
        os.makedirs(os.path.join(d, 'rp'))
        return rounds.partida(1, deb_sintetico(), d, dict(mapa='Mirage', data='01/01', ts=1000, placar='1-2'))


def test_estados():
    m = modelo()
    r1, r2, r3 = m['rounds']
    assert [(e['meu'], e['adv']) for e in r1['estados']] == [(5, 5), (5, 4), (5, 3), (4, 3), (4, 2), (4, 1), (4, 0)]
    assert r1['eventos_sem_time'] == 1, 'vítima fora do elenco não pode virar morte de um time'
    assert r1['vivos_plant'] == (5, 3) and r1['plant_time'] == 'meu'
    assert [e['pos_plant'] for e in r1['estados']] == [False, False, False, True, True, True, True]
    assert [(e['meu'], e['adv']) for e in r2['estados']] == [(5, 5), (4, 5), (4, 4), (3, 4)], 'kill inválida ignorada'
    assert r3['plant_time'] == 'adv' and r3['vivos_plant'] == (4, 4)
    # troca recalculada: m4 vingou m3 (a3 matou m3 e morreu 2 s depois para m4)
    mortes = {(x['matador'], x['vitima']): x for x in r1['mortes']}
    assert mortes[('m4', 'a3')]['troca'] and mortes[('a3', 'm3')]['trocado']
    assert not mortes[('m1', 'a1')]['troca']


def test_conversoes_primeira_ocorrencia():
    rs = modelo()['rounds']
    ind = {m['chave']: m for m in analise.indicadores_numericos(rs)}
    assert (ind['c5x4']['num'], ind['c5x4']['den']) == (1, 1)
    assert (ind['r4x5']['num'], ind['r4x5']['den']) == (0, 2)  # R2 e R3 chegaram a 4x5 e perderam
    assert ind['c3x2']['valor'] is None and ind['c3x2']['origem'] == 'INDISPONÍVEL', 'sem casos é indisponível, não 0%'
    cel = {(c['meu'], c['adv']): c for c in analise.situacoes(rs)}
    assert cel[(5, 5)]['n'] == 3, 'o estado inicial conta uma vez por round'
    assert cel[(4, 4)]['n'] == 2
    depois = {(c['meu'], c['adv']): c for c in analise.situacoes(rs, 'depois')}
    assert depois[(4, 3)]['n'] == 1 and depois[(5, 3)]['n'] == 0


def test_tempo_posplant_economia_trades():
    rs = modelo()['rounds']
    t = analise.tempo(rs)
    tm = {m['chave']: m for m in t['metricas']}
    assert (tm['por_tempo']['num'], tm['por_tempo']['den']) == (1, 2)
    assert tm['t_plant']['valor'] == 40.0
    fases = {f['fase']: f for f in t['fases']}
    assert fases['Desenvolvimento']['n'] == 1  # plant aos 40 s (1:15)
    pp = {m['chave']: m for m in analise.posplant(rs)['metricas']}
    assert (pp['posplant']['num'], pp['posplant']['den']) == (1, 1)
    assert (pp['retake']['num'], pp['retake']['den']) == (0, 1)
    # sem replay não há posições depois do plant: o retake fica inconclusivo, nunca "fracassado"
    cls = {c['classe']: c['n'] for c in analise.posplant(rs)['classes']}
    assert cls['inconclusivo'] == 1 and cls['fracassado'] == 0
    assert pp['retake_tentado']['valor'] is None and pp['retake_tentado']['origem'] == 'INDISPONÍVEL'
    eco = {m['chave']: m for m in analise.economia(rs)}
    assert (eco['pistol']['num'], eco['pistol']['den']) == (1, 1)
    assert (eco['antieco']['num'], eco['antieco']['den']) == (0, 1)
    T = analise.trades(rs)
    tr = {m['chave']: m for m in T['metricas']}
    assert tr['trocadas']['den'] == 5 and tr['trocadas']['num'] == 1  # só a morte de m3 foi trocada
    assert tr['kills_troca']['num'] == 1 and tr['trocadas']['ic'] is not None
    assert sum(x['n'] for x in T['distribuicao']) == 1 and T['distribuicao'][1]['n'] == 1  # troca em 2,0 s cai na faixa 1–2 s
    imp = {x['janela']: x for x in T['impacto']}
    assert imp[1.0]['trade_kills'] == 0 and imp[5.0]['trade_kills'] == 1


def test_filtros_e_confiabilidade():
    m = modelo()
    m2 = dict(m, partida=2, mapa='Nuke', ts=2000)
    sel, rs = analise.filtra([m, m2], mapa='Mirage')
    assert len(sel) == 1 and len(rs) == 3
    sel, rs = analise.filtra([m, m2], ultimas=1)
    assert sel[0]['mapa'] == 'Nuke'
    sel, rs = analise.filtra([m, m2], lado='CT')
    assert all(r['lado'] == 'CT' for r in rs) and len(rs) == 2
    x = taxa('k', 'n', 0, 0)
    assert x['valor'] is None and x['origem'] == 'INDISPONÍVEL' and x['confianca'] == 'nenhuma'
    vg = analise.visao_geral(sel, rs)
    assert all(i['valor'] is None for i in vg['indisponiveis'])
    assert len(vg['prioridades']) <= 5


def test_correcao_troca_legada():
    K = [dict(partida=1, r=1, t=10.0, a='a1', v='m1', troca=False), dict(partida=1, r=1, t=12.0, a='m2', v='a1', troca=False),
         dict(partida=1, r=1, t=30.0, a='m3', v='a2', troca=False)]
    P = [dict(partida=1, nome=n, time='meu') for n in MEU] + [dict(partida=1, nome=n, time='inimigo') for n in ADV]
    corrige_troca(K, P)
    assert [k['troca'] for k in K] == [False, True, False]


def test_dados_reais():
    pasta = os.environ.get('CS2_DADOS_REAIS')
    if not pasta:
        print('  (dados reais: CS2_DADOS_REAIS não definido, pulado)')
        return
    import json
    import glob
    from app import igl
    P = []
    for f in sorted(glob.glob(os.path.join(pasta, 'rp', 'deb_*.json'))):
        k = int(os.path.basename(f)[4:-5])
        P.append(dict(partida=k, mapa='?', data='', ts=k))
    ms = igl.modelos(P, pasta)
    total = 0
    for m in ms:
        deb = json.load(open(os.path.join(pasta, 'rp', f'deb_{m["partida"]}.json'), encoding='utf-8'))
        assert len(m['rounds']) == len(deb['rounds_deb'])
        venc = sum(1 for r in deb['rounds_deb'] if r['ganhou'] in (True, 'True', 'true'))
        assert venc == sum(1 for r in m['rounds'] if r['ganhou'])
        for r in m['rounds']:
            for e in r['estados']:
                assert 0 <= e['meu'] <= 5 and 0 <= e['adv'] <= 5
            assert all(a['meu'] >= b['meu'] and a['adv'] >= b['adv'] for a, b in zip(r['estados'], r['estados'][1:])), 'vivos só diminuem'
        total += len(m['rounds'])
    rs = [r for m in ms for r in m['rounds']]
    cel = {(c['meu'], c['adv']): c for c in analise.situacoes(rs)}
    inicio5 = sum(1 for r in rs if (r['estados'][0]['meu'], r['estados'][0]['adv']) == (5, 5))
    assert cel[(5, 5)]['n'] == inicio5, '5x5 conta uma vez em cada round que começou 5x5'
    assert all(r['estados'][0]['meu'] <= 5 and r['estados'][0]['adv'] <= 5 for r in rs)
    print(f'  dados reais: {len(ms)} partidas, {total} rounds conferidos ({total - inicio5} começaram com menos de 5 de um lado)')



# ---------------------------------------------------------------- motor estatístico único (Fase 2.5)
def test_regra_de_troca_casos_limite():
    from app.estat import trocas
    M = lambda t, a, v, ta, tv, **k: dict(t=t, a=a, v=v, ta=ta, tv=tv, **k)  # noqa: E731
    # o mesmo adversário mata dois colegas e morre: vinga só a morte mais recente; a outra fica "sem par"
    ms = trocas.classifica([M(10, 'A1', 'm1', 'adv', 'meu'), M(12, 'A1', 'm2', 'adv', 'meu'), M(13, 'm3', 'A1', 'meu', 'adv')])
    assert [m['trade_death'] for m in ms] == [False, True, False] and ms[2]['trade_kill'] and ms[0]['vingada_sem_par'] and ms[2]['dt'] == 1.0
    # matador vazio (desconhecido: decisão 4 da revisão P1 — não é suicídio sem evidência), team kill, jogador ambíguo e
    # suicídio (matador = vítima) não entram; duplicada é descartada
    ms = trocas.classifica([M(10, '', 'm1', None, 'meu'), M(11, 'm2', 'm3', 'meu', 'meu'), M(12, 'A1', 'm4', 'adv', 'meu', ambigua=True),
                            M(12, 'A1', 'm4', 'adv', 'meu', ambigua=True), M(13, 'm5', 'm5', 'meu', 'meu')])
    assert [m['tipo'] for m in ms] == ['desconhecido', 'team_kill', 'desconhecido', 'suicidio'] and not any(m['trade_kill'] or m['trade_death'] for m in ms)
    # morte no mesmo instante vale se veio antes na ordem dos eventos; fora da janela não vale
    ms = trocas.classifica([M(10, 'A1', 'm1', 'adv', 'meu'), M(10, 'm2', 'A1', 'meu', 'adv')])
    assert ms[1]['trade_kill'] and ms[1]['dt'] == 0
    ms = trocas.classifica([M(10, 'A1', 'm1', 'adv', 'meu'), M(15.5, 'm2', 'A1', 'meu', 'adv')], janela=5)
    assert not ms[1]['trade_kill']
    assert trocas.classifica([M(10, 'A1', 'm1', 'adv', 'meu'), M(15.5, 'm2', 'A1', 'meu', 'adv')], janela=6)[1]['trade_kill']
    # matar outro adversário não é troca
    ms = trocas.classifica([M(10, 'A1', 'm1', 'adv', 'meu'), M(11, 'm2', 'A2', 'meu', 'adv')])
    assert not ms[1]['trade_kill']


def test_identidade_por_steamid():
    from app.estat import ids
    P = [dict(partida=1, nome='Jose\u0301', steamid='76561190000000001', time='meu'), dict(partida=1, nome='Dup', steamid='76561190000000002', time='meu'),
         dict(partida=1, nome='Dup', steamid='76561190000000003', time='inimigo'), dict(partida=1, nome='BOT Ana', steamid='0', time='inimigo')]
    el = ids.elenco(P, 1)
    assert ids.norm('José') in el['time'], 'nome com acento em outra forma Unicode tem de casar'
    assert 'Dup' in el['ambiguos'] and 'Dup' not in el['time'], 'nome repetido com SteamIDs diferentes não pode ser associado'
    assert 'BOT Ana' in el['bots'] and el['sid']['BOT Ana'] == ''
    assert (el['n_meu'], el['n_adv']) == (2, 2)


def test_classificacao_de_compra():
    from app.estat import economia as e
    assert e.classe(900, 300) == 'eco' and e.classe(4200, 500) == 'full' and e.classe(3800, 200, pistol=True) == 'pistol'
    assert e.classe(2600, 300) == 'force', 'gastou tudo numa compra parcial'
    assert e.classe(2600, 2500) == 'semi', 'compra parcial guardando dinheiro é half buy, não force'


def test_wilson():
    from app.estat.prop import wilson
    assert wilson(62, 89) == (59.5, 78.2) and wilson(0, 0) is None and wilson(5, 5)[1] == 100.0


def test_estado_inicial_pela_presenca():
    from app.estat import numerico
    es, desc, _ = numerico.estados([dict(t=5, tv='adv'), dict(t=8, tv=None)], 5, 4)
    assert [(e['meu'], e['adv']) for e in es] == [(5, 4), (5, 3)] and desc == 1


def test_configuracoes_persistem_e_restauram():
    from app.igl import config
    with tempfile.TemporaryDirectory() as d:
        c, info = config.salva(d, {'janela_troca': 3, 'metas': {'c5x4': 75}})
        # D1 (P2): a janela do IGL só muda o estudo de sensibilidade, não o modelo de round
        assert c['janela_troca'] == 3.0 and c['metas']['c5x4'] == 75 and not info['recalcula_modelo']
        c, info = config.salva(d, {'retake': {'raio_tentativa_m': 10}})
        assert info['recalcula_modelo'] and info['mudou'] == ['retake']
        c, info = config.salva(d, {'metas': {'posplant': 70}})
        assert not info['recalcula_modelo'] and info['mudou'] == ['metas']
        assert config.carrega(d)['janela_troca'] == 3.0
        assert config.restaura(d)['janela_troca'] == 5.0 and os.path.exists(os.path.join(d, 'igl_config.anterior.json'))


def test_correcao_de_compras_na_leitura():
    from app.correcoes import corrige_compras
    R = [dict(partida=1, r=2, compra_meu='full', compra_adv='full'), dict(partida=1, r=3, compra_meu='full', compra_adv='full')]
    E = [dict(partida=1, r=2, time='meu', eq=2500, dinheiro=200, venceu=False, tipo='force'), dict(partida=1, r=2, time='adv', eq=4500, dinheiro=900, venceu=True, tipo='full'),
         dict(partida=1, r=3, time='meu', eq=800, dinheiro=1200, venceu=False, tipo='eco'), dict(partida=1, r=3, time='adv', eq=4500, dinheiro=900, venceu=True, tipo='full')]
    corrige_compras(R, E)
    assert R[0]['compra_meu'] == 'force' and R[0]['compra_meu_gravada'] == 'full' and E[0]['tipo'] == 'force_ruim'


def test_retake_por_criterios():
    from app.igl import analise
    analise.configura(__import__('app.igl.config', fromlist=['x']).PADRAO)
    base = dict(ganhou=False, defuse_t=None)
    assert analise.classifica_retake(dict(base, pp=dict(cobertura=True, ct_vivos_plant=2, ct_acertos=1, ct_dano=40, ct_min_dist_m=30)))[0] == 'fracassado'
    assert analise.classifica_retake(dict(base, pp=dict(cobertura=True, ct_vivos_plant=2, ct_acertos=0, ct_dano=0, ct_min_dist_m=40, ct_vivos_fim=2, ct_longe_fim=True)))[0] == 'abandonado'
    assert analise.classifica_retake(dict(base, pp=dict(cobertura=True, ct_vivos_plant=0)))[0] == 'sem_defensores'
    assert analise.classifica_retake(dict(base, pp=dict(cobertura=True, ct_vivos_plant=1, ct_acertos=0, ct_min_dist_m=15, ct_vivos_fim=0)))[0] == 'inconclusivo'
    assert analise.classifica_retake(dict(base, ganhou=True, defuse_t=60, pp=dict(cobertura=True, ct_vivos_plant=1, ct_acertos=0, ct_min_dist_m=1)))[0] == 'concluido'


# ---------------------------------------------------------------- Playbook (Fase 3) e snapshots
def test_playbook_ciclo_completo():
    from app.igl import playbook
    with tempfile.TemporaryDirectory() as d:
        A = lambda m, r, c=None, q=None: playbook.api(m, r, q or {}, c, [], d)  # noqa: E731
        r = A('POST', 'playbook/preset', {'conjunto': 'mirage', 'codigos': ['M04', 'MC06']})
        assert len(r['criadas']) == 2
        L = A('GET', 'playbook')
        e = next(x for x in L['estrategias'] if x['codigo'] == 'M04')
        assert e['tipo_origem'] == 'sugerida' and e['experimental'] and not e['quadro']['etapas'][0]['posicoes'], 'modelo não pode vir com posições inventadas'
        e = A('GET', 'playbook/estrategia', q={'id': e['id']})['estrategia']
        e['quadro']['etapas'][0]['posicoes'] = {'1': {'x': 500, 'y': 500}}
        e['quadro']['etapas'].append({'id': 'e2', 'nome': 'Entrada', 't': 30, 'posicoes': {'1': {'x': 540, 'y': 700}}, 'desenhos': [{'tipo': 'seta', 'pts': [[1, 2], [3, 4]]}]})
        s = A('POST', 'playbook/salvar', {'estrategia': e})['estrategia']
        assert len(s['versoes']) == 2 and 'quadro tático' in s['versoes'][-1]['resumo']
        assert A('POST', 'playbook/salvar', {'estrategia': s})['estrategia']['versoes'] == s['versoes'], 'salvar sem mudança não cria versão'
        v = A('POST', 'playbook/duplicar', {'id': s['id'], 'variacao': True})['estrategia']
        assert v['variacao_de'] == s['id'] and v['id'] != s['id']
        A('POST', 'playbook/excluir', {'id': v['id']})
        assert len(A('GET', 'playbook')['excluidas']) == 1
        A('POST', 'playbook/recuperar', {'id': v['id']})
        assert len(A('GET', 'playbook')['estrategias']) == 3
        r1 = A('POST', 'playbook/restaurar_versao', {'id': s['id'], 'v': 1})['estrategia']
        assert len(r1['quadro']['etapas']) == 1 and len(r1['versoes']) == 3
        x = A('GET', 'playbook/exportar')
        assert A('POST', 'playbook/importar', {'estrategias': x['estrategias'][:1]})['importadas'] == 1
        assert any(e['tipo_origem'] == 'importada' for e in A('GET', 'playbook')['estrategias'])
        lixo = playbook._limpa({'nome': 'x' * 9000, 'quadro': {'etapas': [{'t': 'abc', 'posicoes': {'1': {'x': 'q'}}}]}})
        assert len(lixo['nome']) == 4000 and lixo['quadro']['etapas'][0]['t'] == 0.0, 'importação malformada não pode quebrar o arquivo'


def test_snapshot_sem_informacao_futura():
    from app.igl import rounds, snapshot
    with tempfile.TemporaryDirectory() as d:
        os.makedirs(os.path.join(d, 'rp'))
        deb = deb_sintetico()
        deb['neblina'] = [dict(partida=1, r=1, nome='a2', iv='8.0-10.0')]
        json.dump(deb, open(os.path.join(d, 'rp', 'deb_1.json'), 'w'))
        nomes = MEU + ADV
        quadros = [[1, i, 2 if n in MEU else 3, 0.0, 0.25, [100 + i] * 400, [200] * 400, [0] * 400, [100] * 400] for i, n in enumerate(nomes)]
        rp = dict(partida=1, mapa='Mirage', radar='de_mirage', escala=5.0, quadros=quadros,
                  tabelas=dict(replay_jogadores=dict(c=['p', 'nome', 'eu'], v=[[i, n, 'False'] for i, n in enumerate(nomes)]),
                               replay_eventos=dict(c=['r', 't', 'tipo', 'x', 'y', 'a', 'v'], v=[]), replay_tiros=dict(c=['r', 't', 'p', 'tipo', 'v', 'dano'], v=[])))
        json.dump(rp, open(os.path.join(d, 'rp', 'rp_1.json'), 'w'))
        rounds._CACHE.clear()
        P = [dict(partida=1, mapa='Mirage', data='01/01', ts=1)]
        s = snapshot.estado(d, P, 1, 1, 15.0, 'time')
        assert s['sem_futuro'] and all(m['t'] <= 15.0 for m in s['mortes']) and len(s['mortes']) == 1, 'a morte dos 20 s não pode aparecer aos 15 s'
        assert s['vivos'] == (5, 4)
        a = {j['nome']: j for j in s['jogadores']}
        assert a['a1']['vivo'] is False and a['a2']['vivo'] is True, 'a2 só morre aos 20 s'
        assert a['a2']['conhecimento'] == 'última posição vista' and a['a2']['idade_s'] == 5.0
        assert a['a3']['conhecimento'] == 'desconhecido' and a['a3']['x'] is None
        assert s['compra']['adv'] is None, 'o time não sabe a compra do adversário'
        s2 = snapshot.estado(d, P, 1, 1, 9.0, 'time')
        assert {j['nome']: j for j in s2['jogadores']}['a2']['conhecimento'] == 'visto'
        e = snapshot.estado(d, P, 1, 1, 15.0, 'espectador')
        assert {j['nome']: j for j in e['jogadores']}['a3']['x'] is not None


# ---------------------------------------------------------------- backup do IGL em "Meus dados"
def _perfil_backup(d, mapa_k_sig):
    from app.igl import backup, playbook
    backup._assinaturas = lambda: ({str(k): s for k, s in mapa_k_sig.items()}, {s: int(k) for k, s in mapa_k_sig.items()},
                                   {str(k): dict(sig=s, mapa='Mirage', data='01/01', placar='13-9') for k, s in mapa_k_sig.items()})
    return backup, playbook


def test_backup_igl_exporta_e_restaura_em_perfil_vazio():
    from app.igl import config
    with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b:
        backup, playbook = _perfil_backup(a, {1: 'SIG1', 2: 'SIG2'})
        A = lambda m, r, c=None: playbook.api(m, r, {}, c, [], a)  # noqa: E731
        A('POST', 'playbook/preset', {'conjunto': 'mirage', 'codigos': ['M04', 'M05']})
        es = A('GET', 'playbook')['estrategias']
        e = playbook._le(a, 'estrategias.json', [])[0]
        e['nome'] = 'Exec A do time'
        playbook.salvar(a, e)
        A('POST', 'playbook/excluir', {'id': es[1]['id']})
        A('POST', 'playbook/associar', {'partida': 1, 'r': 4, 'estrategia': e['id']})
        A('POST', 'playbook/associar', {'partida': 2, 'r': 9, 'estrategia': e['id']})
        config.salva(a, {'janela_troca': 4})
        bloco = json.loads(json.dumps(backup.exporta(a)))  # passa pelo arquivo
        assert set(bloco['rounds']) == {'SIG1|4', 'SIG2|9'} and bloco['config']['janela_troca'] == 4.0
        # perfil vazio onde a mesma demo tem outro número local e a segunda ainda não chegou
        backup, _ = _perfil_backup(b, {7: 'SIG1'})
        pl = backup.plano(b, bloco)
        c = {x['cat']: x for x in pl['cats']}
        assert c['estrategias']['novos'] == 1 and c['excluidas']['novos'] == 1 and c['rounds']['novos'] == 1 and c['rounds']['aguardando'] == 1
        r = backup.restaura(b, bloco)
        assert r['ok'] and r['copia']
        eb = playbook._le(b, 'estrategias.json', [])
        assert eb[0]['nome'] == 'Exec A do time' and len(eb[0]['versoes']) == 2, 'estratégia volta com o histórico de versões'
        assert playbook._le(b, 'rounds.json', {}) == {'7:4': playbook._le(a, 'rounds.json', {})['1:4']}, 'vínculo religado pela assinatura'
        assert list(playbook._le(b, 'rounds_pendentes.json', {})) == ['SIG2|9']
        assert config.carrega(b)['janela_troca'] == 4.0 and len(playbook._le(b, 'excluidas.json', [])) == 1
        assert backup.restaura(b, bloco)['mudou'] == [], 'restaurar duas vezes não duplica'
        # a segunda demo chega: o vínculo pendente volta sozinho
        backup, _ = _perfil_backup(b, {7: 'SIG1', 8: 'SIG2'})
        assert backup.religa_pendentes(b) == 1 and '8:9' in playbook._le(b, 'rounds.json', {})


def test_backup_igl_conflitos_corrompido_e_falha_no_meio():
    with tempfile.TemporaryDirectory() as a:
        backup, playbook = _perfil_backup(a, {1: 'SIG1'})
        playbook.api('POST', 'playbook/preset', {}, {'conjunto': 'mirage', 'codigos': ['M04']}, [], a)
        e = playbook._le(a, 'estrategias.json', [])[0]
        bloco = json.loads(json.dumps(backup.exporta(a)))
        # o navegador grava 0.0 como 0: o mesmo conteúdo não pode virar "diferente"
        def int_js(v):
            return int(v) if isinstance(v, float) and v.is_integer() else {k: int_js(x) for k, x in v.items()} if isinstance(v, dict) else [int_js(x) for x in v] if isinstance(v, list) else v
        assert backup.plano(a, int_js(bloco))['nada']
        e['nome'] = 'mudada aqui'
        playbook.salvar(a, e)
        pl = backup.plano(a, bloco)
        assert len({x['cat']: x for x in pl['cats']}['estrategias']['diferentes']) == 1
        backup.restaura(a, bloco)
        assert playbook._le(a, 'estrategias.json', [])[0]['nome'] == 'mudada aqui', 'padrão: manter o daqui'
        antes = open(os.path.join(a, 'playbook', 'estrategias.json'), encoding='utf-8').read()
        bloco2 = dict(bloco, excluidas=[dict(id='xyz', nome='outra')])
        r = backup.restaura(a, bloco2, {f"estrategias:{e['id']}": 'usar'}, simular_falha=True)
        assert not r['ok'] and open(os.path.join(a, 'playbook', 'estrategias.json'), encoding='utf-8').read() == antes, 'falha no meio não altera nada'
        assert not os.path.exists(os.path.join(a, 'playbook', 'excluidas.json'))
        r = backup.restaura(a, bloco, {f"estrategias:{e['id']}": 'usar'})
        x = playbook._le(a, 'estrategias.json', [])[0]
        assert x['nome'] != 'mudada aqui' and x['versoes'][-1]['dados']['nome'] == 'mudada aqui', 'versão deste PC vai para o histórico'
        backup.restaura(a, dict(bloco, estrategias=[dict(bloco['estrategias'][0], nome='terceira')]), {f"estrategias:{e['id']}": 'ambos'})
        assert len(playbook._le(a, 'estrategias.json', [])) == 2
        for ruim in ({'estrategias': {}}, {'estrategias': [{'nome': 'sem id'}]}, {'versao': 99}, 'texto'):
            try:
                backup.plano(a, ruim)
                assert False, 'bloco inválido aceito'
            except ValueError:
                pass
        assert backup.plano(a, {})['nada'], 'backup antigo sem bloco do IGL não muda nada'

if __name__ == '__main__':
    n = 0
    for nome, f in list(globals().items()):
        if nome.startswith('test_') and callable(f):
            f()
            n += 1
    print(f'{n} testes do IGL passaram')
