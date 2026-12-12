# IGL — arquitetura

## Auditoria do que já existia (base reaproveitada)
- **Leitura da demo**: `app/motor/leitor.py` lê a demo uma vez; `app/motor/debrief.py` gera `rp/deb_<k>.json` (tabelas `rounds_deb`, `kills_all`, `placar`, `economia`, `eco_jog`…).
- **Replay**: `rp/rp_<k>.json` → `tabelas.replay_eventos` (colunar `c`/`v`: `r, t, tipo, x, y, a, v`). Usado para a posição do plant.
- **Lugares**: `app/lugares.py` (`nome(radar, x, y)`) dá o bombsite A/B pela posição no radar.
- **Servidor**: `app/servidor.py` (HTTP local, offline). Rotas `/api/...`.
- **Painel**: `build/gerar_web.py` monta `web/index.html` com as abas (`ABAS`, `data-aba`); `abMostrar(aba)` troca de tela; `rpIrPara(r, t, k, pausa)` abre o Replay num instante.
- **Visual HUD**: tokens em `web/recon.css` (amarelo de ação, CT azul, TR laranja, cantos retos, JetBrains Mono / Space Grotesk).
- **Sobreposição encontrada**: a tela Estudar já calcula `estudo.situacoes` (vantagem numérica simplificada). Não foi removida; está registrada como candidata à unificação.

Nada foi reescrito: o IGL é um módulo novo que só lê os arquivos já produzidos pela análise. Nenhuma reanálise é necessária.

## Módulo novo
```
app/igl/
  __init__.py   modelos(partidas, pasta) e consulta(partidas, pasta, q) → JSON da API
  confiab.py    metrica/taxa/indisponivel/evidencia; origem e confiança
  rounds.py     modelo de round por partida (estados numéricos, mortes, plant, troca)
  analise.py    filtros e indicadores (situações, conversões, tempo, pós-plant, economia, trades, visão geral)
app/correcoes.py  correção de leitura de kills_all.troca para partidas antigas
web/igl.js, web/igl.css  tela "IGL — Central estratégica"
```

## Fluxo
1. O painel chama `GET /api/igl?mapa=&lado=&ultimas=&de=&ate=`.
2. `igl.consulta` monta (ou pega do cache) o modelo de cada partida, aplica os filtros e calcula os blocos.
3. Cada indicador é um objeto `metrica` (valor, origem, método, n, num/den, confiança, limitações, evidências).
4. `web/igl.js` desenha; "Ver evidências" abre a gaveta; "Abrir" chama `abMostrar('replay')` + `rpIrPara(r, t-5, k, true)`.

## Cache
Em memória, chave `(VERSAO, partida, mtime do deb)`. Mudou o arquivo da partida ou a versão do módulo (`igl-1`), recalcula. Com 10 partidas / 201 rounds a consulta completa leva ~0,4 s.

## Regras de projeto seguidas
- Offline, sem login, sem leitura de memória do jogo, sem automação.
- Nenhum valor desconhecido vira zero: `valor = None` → INDISPONÍVEL.
- Sem viés de retrospecto: cada estado numérico é registrado no instante em que acontece, sem olhar o resultado para classificá-lo.
- Radares, ícones e estética do mapa intactos.
