"""Fase 4 e IGL Academy 2.0: regiões, controle de mapa, mapas de calor, padrões, ritmo, seleção sem pistas, confiança,
reflexão, revisão espaçada, memória tática, round guiado, integração com o Playbook e compatibilidade do backup.

Dados SINTÉTICOS (nomes genéricos m1..m5 / a1..a5), os mesmos de tests/test_academy.py. Com CS2_DADOS_REAIS=<pasta de
dados> também roda o teste estatístico de pistas da seleção nas partidas reais (só leitura, numa cópia).
"""
import copy
import json
import os
import random
import shutil
import sys
import tempfile

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
sys.path.insert(0, os.path.dirname(__file__))
import test_academy as T  # noqa: E402
from app.igl import academy as ac  # noqa: E402
from app.igl import academy2 as a2  # noqa: E402
from app.igl import backup as bk  # noqa: E402
from app.igl import calor, espacial, padroes, ritmo  # noqa: E402
from app.igl import regioes as reg  # noqa: E402

R1 = [[90, 150], [195, 150], [195, 400], [90, 400]]
R2 = [[195, 150], [295, 150], [295, 400], [195, 400]]


def _perfil(d, futuro=False):
    deb, rp = T.base()
    if futuro:
        deb, rp = T.futuro_diferente(deb, rp)
    P = T.perfil(d, deb, rp)
    return P


def _duas_regioes(d):
    a = reg.api('POST', 'regioes/salvar', {}, {'radar': 'de_mirage', 'regiao': {'nome': 'Lado A', 'poligono': R1}}, d)
    b = reg.api('POST', 'regioes/salvar', {}, {'radar': 'de_mirage', 'regiao': {'nome': 'Lado B', 'poligono': R2}}, d)
    assert a.get('ok') and b.get('ok'), (a, b)
    # deixa só as duas regiões de teste
    for r in reg.api('GET', 'regioes', {'radar': 'de_mirage'}, None, d)['regioes']:
        if r['nome'] not in ('Lado A', 'Lado B'):
            reg.api('POST', 'regioes/excluir', {}, {'radar': 'de_mirage', 'id': r['id']}, d)
    ids = {r['nome']: r['id'] for r in reg.api('GET', 'regioes', {'radar': 'de_mirage'}, None, d)['regioes']}
    return ids


# ---------------------------------------------------------------- regiões
def test_geometria_e_sobreposicao():
    assert reg.area(R1) == 105 * 250
    assert reg.contem(R1, 100, 200) and not reg.contem(R1, 250, 200)
    cel = reg.voronoi([(100, 100), (500, 500), (900, 100)])
    assert len(cel) == 3 and abs(sum(reg.area(c) for c in cel) - 1024 * 1024) < 1
    sob = reg.sobreposicoes([dict(id='x', poligono=R1), dict(id='y', poligono=[[150, 150], [250, 150], [250, 300], [150, 300]])])
    assert sob and sob[0]['a'] == 'x' and sob[0]['area_px2'] > 0, 'sobreposição não detectada'
    # num ponto das duas, vale a menor
    pequeno = [[100, 190], [120, 190], [120, 210], [100, 210]]
    idx = sorted([(reg.area(p), i, p, 'superior', {}) for i, p in (('grande', R1), ('pequena', pequeno))])
    assert reg.localizar(idx, 110, 200) == 'pequena' and reg.localizar(idx, 150, 300) == 'grande' and reg.localizar(idx, 600, 600) is None


def test_editor_de_regioes_versoes_dividir_mesclar_importar():
    with tempfile.TemporaryDirectory() as d:
        prop = reg.api('GET', 'regioes', {'radar': 'de_mirage'}, None, d)
        assert prop['regioes'] and not prop['salvo'] and not prop['sobreposicoes'], 'proposta automática sem regiões ou com sobreposição'
        assert all(r['status'] == 'proposta' for r in prop['regioes'])
        ids = _duas_regioes(d)
        r = reg.api('POST', 'regioes/salvar', {}, {'radar': 'de_mirage', 'regiao': {'id': ids['Lado A'], 'nome': 'Lado A1', 'aliases': ['Alfa', 'alfa ', 'Alfa'], 'zona': 'Bomb A'}}, d)
        assert r.get('ok')
        g = reg.api('GET', 'regioes', {'radar': 'de_mirage'}, None, d)
        a = next(x for x in g['regioes'] if x['id'] == ids['Lado A'])
        assert a['nome'] == 'Lado A1' and a['aliases'] == ['Alfa', 'alfa'] and a['zona'] == 'Bomb A', 'ID permanente, nome e aliases'
        assert a['historico'] and g['versoes'], 'histórico e versões'
        dv = reg.api('POST', 'regioes/dividir', {}, {'radar': 'de_mirage', 'id': ids['Lado B'], 'linha': [[245, 100], [245, 450]]}, d)
        assert dv.get('ok'), dv
        g = reg.api('GET', 'regioes', {'radar': 'de_mirage'}, None, d)
        assert len(g['regioes']) == 3 and not g['sobreposicoes']
        novas = [x['id'] for x in g['regioes'] if x['id'] != ids['Lado A']]
        mg = reg.api('POST', 'regioes/mesclar', {}, {'radar': 'de_mirage', 'ids': novas}, d)
        assert mg.get('ok'), mg
        g = reg.api('GET', 'regioes', {'radar': 'de_mirage'}, None, d)
        assert len(g['regioes']) == 2 and abs(sum(reg.area(x['poligono']) for x in g['regioes']) - (reg.area(R1) + reg.area(R2))) < 2
        ex = reg.api('GET', 'regioes/exportar', {'radar': 'de_mirage'}, None, d)
        v_antes = len(g['versoes'])
        assert reg.api('POST', 'regioes/excluir', {}, {'radar': 'de_mirage', 'id': ids['Lado A']}, d).get('ok')
        assert reg.api('POST', 'regioes/importar', {}, {'radar': 'de_mirage', 'dados': ex}, d).get('ok')
        g = reg.api('GET', 'regioes', {'radar': 'de_mirage'}, None, d)
        assert any(x['id'] == ids['Lado A'] for x in g['regioes']), 'importação perdeu o ID permanente'
        rs = reg.api('POST', 'regioes/restaurar', {}, {'radar': 'de_mirage', 'v': g['versoes'][v_antes - 1]['v']}, d)
        assert rs.get('ok'), rs
        assert 'erro' in reg.api('POST', 'regioes/importar', {}, {'radar': 'de_mirage', 'dados': {'formato': 'outro'}}, d)


def test_mudanca_de_regiao_durante_o_round():
    with tempfile.TemporaryDirectory() as d:
        _perfil(d)
        ids = _duas_regioes(d)
        idx = reg.indice(d, 'de_mirage')
        # o aliado 5 (x = 180 + 0,5 por quadro) sai da região A e entra na B: x = 195 em t = 7,5 s
        assert reg.localizar(idx, 180 + 0.5 * 20, 205) == ids['Lado A'] and reg.localizar(idx, 180 + 0.5 * 40, 210) == ids['Lado B']


# ---------------------------------------------------------------- controle de mapa
def test_estados_de_controle_e_perspectiva():
    with tempfile.TemporaryDirectory() as d:
        P = _perfil(d)
        ids = _duas_regioes(d)
        tl = espacial.linha_do_tempo(d, P, 1, 1, 'time')
        te = espacial.linha_do_tempo(d, P, 1, 1, 'espectador')
        assert not tl.get('erro'), tl
        E = tl['estados']
        f5, e5 = tl['frames'][5]['e'], te['frames'][5]['e']
        assert E[f5[ids['Lado A']][0]] == 'ocupada_equipe' and f5[ids['Lado A']][3] == 'e', 'aliados juntos há 5 s com apoio = controle efetivo'
        assert E[f5[ids['Lado B']][0]] != 'ocupada_adversario', 'perspectiva do time não pode mostrar adversário não visto'
        assert E[e5[ids['Lado B']][0]] == 'ocupada_adversario', 'espectador vê o adversário'
        f2 = tl['frames'][2]['e']
        assert f2[ids['Lado A']][3] == '', 'ocupar não é controlar: antes de 5 s não há controle efetivo'
        # adversário a2 visto entre 18 e 21 s; depois vira "anteriormente ocupada" se ninguém estiver lá
        f19 = tl['frames'][19]['e']
        assert f19[ids['Lado B']][2] >= 1, 'adversário visto conta na perspectiva do time'
        assert tl['confianca']['observada'] == 'baixa' and tl['confianca']['indeterminada'] == 'nenhuma'
        assert all(len(f['e']) == 2 for f in tl['frames'])


# ---------------------------------------------------------------- mapas de calor
def test_mapas_de_calor_normalizacao_e_visao():
    with tempfile.TemporaryDirectory() as d:
        P = _perfil(d)
        b = calor.calcula(d, P, 'movimentacao', dict(mapa='Mirage'), 'bruto')
        r = calor.calcula(d, P, 'movimentacao', dict(mapa='Mirage'), 'round')
        m = calor.calcula(d, P, 'movimentacao', dict(mapa='Mirage'), 'minuto')
        assert b['rounds'] == 1 and b['pontos'] > 0 and abs(sum(map(sum, b['grade'])) - b['total']) < 0.01
        assert abs(sum(map(sum, r['grade'])) - b['total']) < 0.05, 'por round com 1 round = total'
        assert m['segundos_observados'] > 0 and m['unidade'].endswith('minuto observado')
        adv = calor.calcula(d, P, 'movimentacao', dict(mapa='Mirage', equipe='adv'), 'round')
        assert 'espectador' in adv['visao'], 'posições do adversário são visão de espectador'
        assert b['amostra'], 'amostra pequena precisa ser sinalizada'
        pe = calor.calcula(d, P, 'primeiras_eliminacoes', dict(mapa='Mirage'), 'bruto')
        pm = calor.calcula(d, P, 'primeiras_mortes', dict(mapa='Mirage'), 'bruto')
        assert pe['pontos'] == 1 and pe['evidencias'][0]['t'] == 12.0 and pm['pontos'] == 0, 'abertura: o time matou primeiro (m1 aos 12 s)'
        pa = calor.calcula(d, P, 'primeiras_mortes', dict(mapa='Mirage', equipe='adv'), 'bruto')
        assert pa['pontos'] == 1, 'do lado do adversário, a abertura é uma primeira morte'
        for c in calor.CAMADAS:
            assert 'erro' not in calor.calcula(d, P, c, dict(mapa='Mirage'), 'round'), c
        assert calor.calcula(d, P, 'movimentacao', dict(mapa='Mirage', resultado='perdidos'), 'round')['rounds'] == 0


# ---------------------------------------------------------------- padrões e ritmo
def test_padroes_amostra_e_classificacao_manual():
    with tempfile.TemporaryDirectory() as d:
        P = _perfil(d)
        _duas_regioes(d)
        a = padroes.analisa(d, P, dict(mapa='Mirage'), 'adv', 5.0, 'regiao')
        assert a['rounds'] == 1 and a['distribuicoes']
        x = a['distribuicoes'][0]
        assert {'k', 'n', 'pct', 'ic', 'amostra', 'partidas', 'evidencias'} <= set(x) and x['amostra'] == 'amostra pequena'
        rots = {x['amostra'] for k in ('distribuicoes', 'regioes', 'finalizacoes', 'dependencia', 'individuais', 'mudanca_apos') for x in a[k]}
        assert rots <= {'sem amostra', 'amostra pequena', 'indício', 'tendência observada'}, 'nunca confirmar automaticamente'
        assert a['distribuicoes'][0]['chave'].startswith('CT:'), 'distribuição sempre por lado'
        p = padroes.api('POST', 'mapa/padroes/classificar', {}, {'chave': 'adv:Mirage:dist:x', 'status': 'tendência', 'nota': 'n'}, P, d)
        assert p['classificacao']['adv:Mirage:dist:x']['status'] == 'tendência'
        assert padroes.analisa(d, P, dict(mapa='Mirage'), 'adv')['classificacao']['adv:Mirage:dist:x']['status'] == 'tendência'
        v = padroes.visao_do_adversario(d, P, dict(mapa='Mirage'))
        assert 'Nossas posições fora dos confrontos não entram' in v['fontes']


def test_ritmo_sem_limite_universal():
    with tempfile.TemporaryDirectory() as d:
        P = _perfil(d)
        rt = ritmo.api({'mapa': 'Mirage', 'round': '1:1'}, P, d)
        assert rt['rounds'] == 1 and rt['serie']
        l0 = rt['linhas'][0]
        assert l0['valores']['primeiro_abate'] == 12.0 and l0['valores']['primeira_morte'] == 20.5 and l0['valores']['plant'] == 60.0
        assert all(c in ('amostra insuficiente', None) for c in l0['categorias'].values()), 'com menos de 10 rounds não há categoria'
        assert ritmo.categorias([float(i) for i in range(20)])['limites'] == [2.0, 7.0, 12.0, 17.0]
        assert ritmo.classifica(1.0, dict(limites=[2, 7, 12, 17])) == 'muito rápido' and ritmo.classifica(30, dict(limites=[2, 7, 12, 17])) == 'muito lento'


# ---------------------------------------------------------------- Academy 2.0
def test_selecao_sem_pistas_e_metodo_oculto():
    with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b:
        PA, PB = _perfil(a), _perfil(b, futuro=True)
        ma, mb = ac._modelo(PA, a, 1), ac._modelo(PB, b, 1)
        ra, rb = ma['rounds'][0], mb['rounds'][0]
        ca, _ = a2.cortes_round(ra, 'aleatorio', random.Random(1))
        cb, _ = a2.cortes_round(rb, 'aleatorio', random.Random(1))
        assert [t for t in ca if t < T.CORTE] == [t for t in cb if t < T.CORTE], 'no modo aleatório, cortes antes do fim não dependem do futuro'
        # contexto usado na seleção só olha o passado
        assert a2.contexto(ra, 25.0) == a2.contexto(rb, 25.0)
        e = a2.nova(a, PA, dict(modalidade='decisao_rapida', selecao='misto'))
        assert 'erro' not in e, e
        texto = json.dumps(e, ensure_ascii=False)
        for proibido in ('selecao', 'evento', 'aleatorio', '"partida"', 'ganhou', 'revela_resultado'):
            assert proibido not in texto, f'antes da resposta: {proibido}'
        r = a2.api('POST', 'academy2/responder', {}, {'id': e['id'], 'opcao': e['opcoes'][0]['id'], 'confianca': 80}, PA, a)
        assert r['tentativa']['selecao']['metodo'] in ('evento', 'aleatorio') and r['tentativa']['selecao']['revela_resultado'] is False
        # "só perdidos" fica marcado como seleção que revela o resultado
        e2 = a2.nova(a, PA, dict(modalidade='decisao_rapida', resultado='vencidos'))
        assert 'erro' not in e2
        x = next(t for t in ac._le(a) if t['id'] == e2['id'])
        assert x['selecao']['revela_resultado'] is True
        assert 'erro' in a2.nova(a, PA, dict(modalidade='decisao_rapida', resultado='perdidos')), 'não há round perdido'


def test_confianca_gravada_antes_da_revelacao():
    with tempfile.TemporaryDirectory() as d:
        P = _perfil(d)
        e = a2.nova(d, P, dict(modalidade='decisao_rapida'))
        r = a2.api('POST', 'academy2/responder', {}, {'id': e['id'], 'opcao': e['opcoes'][0]['id'], 'confianca': 60}, P, d)
        assert r['revelacao']['disponivel']
        x = next(t for t in ac._le(d) if t['id'] == e['id'])
        assert x['resposta']['confianca'] == 60 and x['resposta']['opcao'] == e['opcoes'][0]['id']
        e2 = a2.nova(d, P, dict(modalidade='decisao_rapida'))
        a2.api('POST', 'academy2/responder', {}, {'id': e2['id'], 'opcao': 'outra', 'confianca': 55}, P, d)
        assert next(t for t in ac._le(d) if t['id'] == e2['id'])['resposta']['confianca'] is None, 'só 20/40/60/80/100 ou pular'
        # segunda resposta não muda a original
        a2.api('POST', 'academy2/responder', {}, {'id': e['id'], 'opcao': 'save', 'confianca': 20}, P, d)
        x = next(t for t in ac._le(d) if t['id'] == e['id'])
        assert x['resposta']['opcao'] == e['opcoes'][0]['id'] and x['resposta']['confianca'] == 60


def test_reflexao_biblioteca_e_revisao_espacada():
    import datetime
    with tempfile.TemporaryDirectory() as d:
        P = _perfil(d)
        e = a2.nova(d, P, dict(modalidade='analise_profunda'))
        a2.api('POST', 'academy2/responder', {}, {'id': e['id'], 'opcao': e['opcoes'][0]['id'], 'justificativa': 'original'}, P, d)
        assert 'erro' in a2.refletir(d, {'id': e['id'], 'decisao': 'talvez'})
        assert a2.api('POST', 'academy2/refletir', {}, {'id': e['id'], 'decisao': 'estudar', 'aprendi': 'x'}, P, d)['ok']
        x = next(t for t in ac._le(d) if t['id'] == e['id'])
        assert x['resposta']['justificativa'] == 'original' and x['reflexao2']['decisao'] == 'estudar', 'a resposta original não muda'
        assert len(a2.biblioteca(d)) == 1
        rv = a2.revisoes(d)
        assert len(rv['revisoes']) == 1 and rv['revisoes'][0]['intervalo'] == 1, '"preciso estudar" entra na revisão'
        hoje = str(datetime.date.today())
        L = a2._le(d, 'revisoes.json', [])
        L[0]['proxima'] = hoje
        a2._grava(d, 'revisoes.json', L)
        rr = a2.api('POST', 'academy2/revisao/iniciar', {}, {}, P, d)
        assert rr.get('tipo') == 'revisao', rr
        a2.api('POST', 'academy2/responder', {}, {'id': rr['id'], 'opcao': rr['opcoes'][0]['id']}, P, d)
        L = a2._le(d, 'revisoes.json', [])
        assert L[0]['nivel'] == 1 and L[0]['proxima'] == str(datetime.date.today() + datetime.timedelta(days=3))
        a2.api('POST', 'academy2/refletir', {}, {'id': rr['id'], 'decisao': 'mudaria_total'}, P, d)
        assert a2._le(d, 'revisoes.json', [])[0]['nivel'] == 0, 'mudaria na revisão: volta ao primeiro intervalo'
        ev = a2.evolucao(d)
        assert ev['por_tipo']['revisao'] == 1 and ev['rating'] == 'Em calibração' and 'indisponível' in ev['calibracao']


def test_memoria_tatica_so_o_que_foi_mostrado_e_deterministica():
    with tempfile.TemporaryDirectory() as d:
        P = _perfil(d)
        _duas_regioes(d)
        random.seed(3)
        m = a2.memoria_iniciar(d, P, dict(exposicao=10, partida=1, r=1))
        assert 'erro' not in m, m
        reg_m = a2._le(d, 'memoria.json', [])[-1]
        v, t = reg_m['verdade'], reg_m['t']
        assert len(m['quadros']) == 21
        # adversários na janela só quando vistos (neblina: a2 18–21 s, a3 28–40 s)
        for i, q in enumerate(m['quadros']):
            tt = t - 10 + i * 0.5
            vis = [p for p in q['pos'] if p[3] == 'v']
            if not any(a < tt <= b + 0.26 for a, b in ((18, 21), (28, 40))):
                assert not vis, f'adversário não visto apareceu em {tt}'
        texto = json.dumps(m, ensure_ascii=False)
        assert '"m1"' not in texto and '"a1"' not in texto and 'verdade' not in texto
        rsp = dict(vivos=v['vivos'], relogio=v['relogio_txt'], placar=v['placar'], companheiros={k: [x + 10, y] for k, (x, y) in v['companheiros'].items()},
                   ultimo_contato=v['ultimo_contato'] or 'nenhum contato', regioes_info=v['regioes_info'])
        r1 = a2.memoria_responder(d, dict(id=m['id'], respostas=rsp))
        ind = r1['resultado']['indicadores']
        assert ind['retencao']['acertos'] == ind['retencao']['itens'] and ind['espacial']['acertos'] == ind['espacial']['itens']
        assert 'erro' in a2.memoria_responder(d, dict(id=m['id'], respostas={})), 'resposta original não muda'
        # determinística: a mesma resposta dá o mesmo resultado
        ms = a2._le(d, 'memoria.json', [])
        ms[-1]['estado'] = 'aberta'
        a2._grava(d, 'memoria.json', ms)
        r2 = a2.memoria_responder(d, dict(id=m['id'], respostas=rsp))
        assert r1['resultado'] == r2['resultado']


def test_round_guiado_decisoes_consecutivas_sem_vazar():
    with tempfile.TemporaryDirectory() as d:
        P = _perfil(d)
        g = a2.guiado_iniciar(d, P, dict(partida=1, r=1))
        assert 'erro' not in g and g['guiado']['ponto'] == 1
        n = 0
        while True:
            n += 1
            o = a2.guiado_responder(d, P, {'id': g['id'], 'opcao': g['opcoes'][0]['id'], 'confianca': 40})
            if o.get('proxima'):
                p = o['proxima']
                txt = json.dumps(p, ensure_ascii=False)
                assert 'ganhou' not in txt and '"partida"' not in txt and 'revelacao' not in txt, 'ponto intermediário vazou'
                assert p['situacao']['relogio'] < g['situacao']['relogio'] or p['situacao']['relogio_tipo'] != g['situacao']['relogio_tipo']
                g = p
                continue
            break
        assert o['fim'] and len(o['linha_do_tempo']) == n >= 2 and o['revelacao']['disponivel']
        assert all(x['confianca'] == 40 for x in o['linha_do_tempo'])
        assert 'nenhuma decisão foi simulada' in o['aviso']
        # pontos da grade não dependem do futuro (mesma semente)
        ma, mb = ac._modelo(P, d, 1), None
        with tempfile.TemporaryDirectory() as b:
            PB = _perfil(b, futuro=True)
            mb = ac._modelo(PB, b, 1)
            pa, pb = a2._pontos(ma['rounds'][0], random.Random(5)), a2._pontos(mb['rounds'][0], random.Random(5))
            assert [t for t in pa if t < T.CORTE] == [t for t in pb if t < T.CORTE]


def test_integracao_playbook_e_exercicio_do_replay():
    with tempfile.TemporaryDirectory() as d:
        P = _perfil(d)
        r = a2.api('POST', 'academy2/de_replay', {}, {'partida': 1, 'r': 1, 't': 25, 'estrategia': 'abc'}, P, d)
        assert r.get('ok'), r
        x = next(t for t in ac._le(d) if t['id'] == r['id'])
        assert x['estrategia'] == 'abc' and x['selecao']['revela_resultado'] is True
        a2.api('POST', 'academy2/estrategia', {}, {'id': r['id'], 'estrategia': 'def'}, P, d)
        assert next(t for t in ac._le(d) if t['id'] == r['id'])['estrategia'] == 'def'


def test_backup_compativel_para_tras_e_com_os_dados_novos():
    with tempfile.TemporaryDirectory() as d, tempfile.TemporaryDirectory() as e:
        P = _perfil(d)
        _duas_regioes(d)
        t = a2.nova(d, P, dict(modalidade='decisao_rapida'))
        a2.api('POST', 'academy2/responder', {}, {'id': t['id'], 'opcao': t['opcoes'][0]['id']}, P, d)
        a2.incluir_revisao(d, t['id'])
        a2.memoria_iniciar(d, P, dict(exposicao=5, partida=1, r=1))
        padroes.api('POST', 'mapa/padroes/classificar', {}, {'chave': 'k1', 'status': 'descartado'}, P, d)
        bl = bk.exporta(d)
        for n in ('revisoes', 'memoria', 'padroes_cls', 'regioes', 'tentativas'):
            assert bl.get(n), f'backup sem {n}'
        bk.valida(bl)
        _perfil(e)
        pl = bk.plano(e, bl)
        assert any(c['cat'] == 'regioes' and c['novos'] == 1 for c in pl['cats'])
        assert bk.restaura(e, bl)['ok']
        assert len(a2._le(e, 'revisoes.json', [])) == 1 and reg.carrega(e, 'de_mirage')['regioes']
        assert bk.restaura(e, bl)['mudou'] == [], 'restaurar de novo não muda nada'
        # backup antigo (antes da Fase 4): sem as chaves novas
        velho = {k: v for k, v in copy.deepcopy(bl).items() if k not in ('revisoes', 'memoria', 'sessoes', 'guiados', 'padroes_cls', 'regioes')}
        with tempfile.TemporaryDirectory() as f:
            _perfil(f)
            bk.valida(velho)
            assert bk.restaura(f, velho)['ok'] and not os.path.exists(os.path.join(f, 'regioes', 'de_mirage.json'))


# ---------------------------------------------------------------- consistência temporal
def test_consistencia_temporal_relogio_e_revisao():
    assert ac._mm(87.6) == '1:28' and ac._mm(87.0) == '1:27' and ac._mm(86.99) == '1:27' and ac._mm(0.2) == '0:01' and ac._mm(0) == '0:00', 'relógio arredonda para cima, como o Replay'
    with tempfile.TemporaryDirectory() as d:
        P = _perfil(d)
        e = ac.api('POST', 'academy/iniciar', {}, {'partida': 1, 'r': 1, 'relogio': '1:25'}, P, d)   # t = 30 s
        s = e['situacao']
        assert s['relogio_txt'] == '1:25' and s['t_rel'] == 0.0
        rev = s['revisao']
        assert len(rev) == 10 and rev[-1]['t_rel'] == -0.5 and rev[0]['t_rel'] == -5.0
        por = {f['t_rel']: f for f in rev}
        for f in rev:
            assert {'aliados', 'adversarios', 'abates', 'vivos', 'relogio_txt', 'pos', 'c4'} <= set(f), 'cada quadro traz o estado completo'
            assert f['relogio_txt'] == ac._mm(115 - (30 + f['t_rel'])), 'o relógio do quadro é o do instante atual da reprodução'
        # abates e vivos: só o que aconteceu antes de cada quadro (abates aos 12 s e 20,5 s; o corte é aos 30 s)
        assert len(por[-5.0]['abates']) == 2 and por[-5.0]['vivos'] == [4, 4]
        # idade da última informação calculada no próprio quadro (a2 visto até 21 s)
        a2q = lambda f: next(x for x in f['adversarios'] if x['rotulo'] == 'Adversário 2')  # noqa: E731
        assert a2q(por[-5.0])['idade_s'] == 4.0 and a2q(s)['idade_s'] == 9.0, (a2q(por[-5.0]), a2q(s))
        # a3 visto entre 28 e 40 s: no quadro de 26,5 s ainda não foi visto; aos 29,5 s está "visto agora"
        a3q = lambda f: next(x for x in f['adversarios'] if x['rotulo'] == 'Adversário 3')  # noqa: E731
        assert a3q(por[-3.5])['conhecimento'] == 'desconhecido' and a3q(por[-0.5])['conhecimento'] == 'visto agora'
        # nada depois do corte em nenhum quadro: o futuro diferente produz os mesmos quadros
    with tempfile.TemporaryDirectory() as d2:
        P2 = _perfil(d2, futuro=True)
        e2 = ac.api('POST', 'academy/iniciar', {}, {'partida': 1, 'r': 1, 'relogio': '1:25'}, P2, d2)
        assert json.dumps(e2['situacao']['revisao'], sort_keys=True) == json.dumps(rev, sort_keys=True)


def test_revelacao_por_periodos_e_horizonte():
    with tempfile.TemporaryDirectory() as d:
        P = _perfil(d)
        e = ac.api('POST', 'academy/iniciar', {}, {'partida': 1, 'r': 1, 'relogio': '1:40'}, P, d)   # t = 15 s; plant aos 60 s (45 s depois)
        r = ac.api('POST', 'academy/responder', {}, {'id': e['id'], 'opcao': 'exec_a'}, P, d)['revelacao']
        assert r['coincide'] is None and 'depois do corte' in r['comparacao'], 'ação 45 s depois não é atribuída à decisão'
        nomes = [p['nome'] for p in r['periodos']]
        assert nomes[:4] == ['Primeiros 5 s', 'De 5 a 10 s', 'De 10 a 20 s', 'De 20 a 40 s']
        p1 = r['periodos'][0]
        assert [x['t'] for x in p1['eventos'] if x['tipo'] == 'abate'] == [] and any(x['t'] == 20.5 for x in r['periodos'][1]['eventos'])
        assert all(x['depois_s'] >= 0 for pz in r['periodos'] for x in pz['eventos'])
        assert r['consequencias'] and r['consequencias']['vivos_10s'] == [4, 4]
        e2 = ac.api('POST', 'academy/iniciar', {}, {'partida': 1, 'r': 1, 'relogio': '1:05'}, P, d)   # t = 50 s; plant 10 s depois
        r2 = ac.api('POST', 'academy/responder', {}, {'id': e2['id'], 'opcao': 'exec_a'}, P, d)['revelacao']
        assert r2['acao_t_depois'] == 10.0 and r2['coincide'] in (True, False)


# ---------------------------------------------------------------- dados reais (opcional)
def teste_estatistico_dados_reais():
    pasta = os.environ.get('CS2_DADOS_REAIS')
    if not pasta:
        print('  (seleção com dados reais: CS2_DADOS_REAIS não definido, pulado)')
        return
    with tempfile.TemporaryDirectory() as d:
        shutil.copytree(pasta, os.path.join(d, 'c'))
        c = os.path.join(d, 'c')
        idx = json.load(open(os.path.join(c, 'indice.json'), encoding='utf-8'))['demos']
        P = [v['linha'] for v in idx.values()]
        rng = random.Random(7)
        base, ale, evt, mis = [0, 0], [0, 0], [0, 0], [0, 0]
        for p in P:
            m = ac._modelo(P, c, p['partida'])
            if not m or not m.get('replay'):
                continue
            for rd in m['rounds']:
                ks = [x['t'] for x in rd['mortes']]
                prox = lambda t: any(t <= k < t + 5 for k in ks)  # noqa: E731
                for t in [x + 0.5 for x in range(5, 150)]:
                    if ac.elegivel(rd, t):
                        base[0] += prox(t)
                        base[1] += 1
                for nome, acc in (('aleatorio', ale), ('evento', evt), ('misto', mis)):
                    ts, _ = a2.cortes_round(rd, nome, rng)
                    for t in ts:
                        if ac.elegivel(rd, t):
                            acc[0] += prox(t)
                            acc[1] += 1
        pb, pa, pe, pm = base[0] / base[1], ale[0] / ale[1], evt[0] / evt[1], mis[0] / mis[1]
        print(f'  abate nos 5 s seguintes: todos os segundos {pb:.3f} · aleatório {pa:.3f} · misto {pm:.3f} · evento {pe:.3f}')
        assert abs(pa - pb) < 0.02, 'o modo aleatório deve ter a mesma taxa que qualquer segundo elegível'


if __name__ == '__main__':
    n = 0
    for nome, f in list(globals().items()):
        if nome.startswith('test_') and callable(f):
            f()
            n += 1
    teste_estatistico_dados_reais()
    print(f'{n} testes da Fase 4 / Academy 2.0 passaram')
