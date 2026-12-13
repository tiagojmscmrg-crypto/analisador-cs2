"""Componente compartilhado de jogador (web/cs_jogador.js): não busca dados, perfis explícitos e uso no Replay 2D.

1) Estático: o arquivo não faz fetch/XHR nem lê estado do Replay, tabelas ou armazenamento.
2) No navegador: cada perfil desenha só o que pode; o adversário no Academy nunca mostra vida; o Replay usa o bloco
   de equipamento compartilhado (mesmas classes rp15-*)."""
import os
import re
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
sys.path.insert(0, AQUI)


def test_estatico():
    src = open(os.path.join(RAIZ, 'web', 'cs_jogador.js'), encoding='utf-8').read()
    codigo = re.sub(r'/\*.*?\*/', '', src, flags=re.S)
    codigo = re.sub(r'//[^\n]*', '', codigo)
    for proibido in ('fetch(', 'XMLHttpRequest', 'rpSt', 'tabela(', 'localStorage', 'sessionStorage', 'IGLAcademy', '/api/'):
        assert proibido not in codigo, f'cs_jogador.js não pode usar {proibido}'
    assert set(re.findall(r"^\s{4}(\w+): \{ equip", src, flags=re.M)) == {'replay', 'academy_antes', 'academy_depois', 'playbook', 'compacta', 'mobile'}
    rp = open(os.path.join(RAIZ, 'web', 'js', 'onda15.js'), encoding='utf-8').read()
    assert 'CSJogador.equipamento' in rp, 'Replay 2D usa o bloco de equipamento compartilhado'


JS = r"""()=>{
  const J=window.CSJogador; const o={};
  const al={rotulo:'Aliado 1',voce:true,vivo:true,vida:64,arma:'AK-47',inventario:['knife_t','AK-47','Glock-18','Smoke Grenade','Flashbang','Flashbang'],colete:true,capacete:true,c4:true,kit:false};
  const ad={rotulo:'Adversário 2',vivo:true,vida:40,conhecimento:'última posição vista',visto_relogio:'1:30',idade_s:2.5};
  for(const p of Object.keys(J.PERFIS)){const c=J.aliado(al,{lado:'TR',perfil:p}); o['al_'+p]={eq:!!c.querySelector('.csj-at'),ic:c.querySelectorAll('.csj-it').length,comp:c.classList.contains('compacto'),txt:c.innerText};}
  o.adv_antes=J.adversarioCompleto(ad,{perfil:'academy_antes'}).innerText;
  o.adv_replay=J.adversarioCompleto(ad,{perfil:'replay'}).innerText;
  o.adv_simples=J.adversario(ad,{}).innerText;
  o.flash=[...J.aliado(al,{perfil:'replay'}).querySelectorAll('.csj-x')].map(e=>e.textContent);
  const E=J.equipamento({arma:'AK-47',itens:['AK-47','Glock-18'],colete:true},{prefixo:'rp15',apagadas:true,facaPadrao:true,incluiArma:false});
  o.rp15=[E.armas.className, E.armas.querySelectorAll('.rp15-it').length, E.semGranadas];
  o.pb=J.funcao({slot:2,funcao:'Entry',lugar:'Rampa'},{lado:'TR'}).innerText;
  return o;}"""


def test_perfis_no_navegador():
    from playwright.sync_api import sync_playwright
    from test_academy_tela import monta_perfil, porta_livre, sobe
    import tempfile
    import test_academy as T
    deb, rp = T.base()
    with tempfile.TemporaryDirectory() as a:
        monta_perfil(a, deb, rp)
        porta = porta_livre()
        sv = sobe(a, porta)
        try:
            with sync_playwright() as p:
                nav = p.chromium.launch()
                pg = nav.new_page()
                pg.goto(f'http://127.0.0.1:{porta}/')
                pg.wait_for_timeout(2500)
                o = pg.evaluate(JS)
                nav.close()
        finally:
            sv.kill()
    assert o['al_replay']['eq'] and o['al_academy_antes']['eq'] and o['al_mobile']['comp']
    assert not o['al_playbook']['eq'] and not o['al_compacta']['eq'], 'Playbook e compacta não mostram equipamento'
    assert '40' not in o['adv_antes'] and 'há 2,5 s' in o['adv_antes'], 'Academy: adversário sem vida, só o que o time sabia'
    assert '40' in o['adv_replay']
    assert o['flash'] == ['×2']
    assert o['rp15'][0] == 'rp15-at' and o['rp15'][2] is True
    assert 'Jogador 2 · Entry' in o['pb'] and 'Rampa' in o['pb']


if __name__ == '__main__':
    test_estatico()
    test_perfis_no_navegador()
    print('cs_jogador: sem busca de dados; perfis replay/academy/playbook/compacta/mobile e uso no Replay OK')
