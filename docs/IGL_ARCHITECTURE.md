# IGL — arquitetura

Especificação: `IGL_ESPECIFICACAO.md` (índice 1–33) e `IGL_ACADEMY_34.md` (seção 34).

## Base existente reaproveitada (auditoria da 0.1.44, sem mudanças)
- Leitura da demo: `app/motor/leitor.py`; Debrief: `app/motor/debrief.py` → `rp/deb_<k>.json` (`rounds_deb`, `kills_all`, `placar`, `economia`, `eco_jog`, `neblina`…).
- Replay: `rp/rp_<k>.json` → `quadros` (posição de cada jogador a cada 0,25 s, time no round, vida) e tabelas colunares (`replay_eventos`, `replay_tiros`, `replay_estado`, `replay_jogadores`, `replay_rounds`).
- Radar: `/radar/<radar>.png` (1024×1024; `_lower` para andares inferiores); callouts em `window.CS_CALLOUTS` com os apelidos do jogador (`csNomeVis`).
- Painel: `build/gerar_web.py`; `abMostrar(aba)`; `rpIrPara(r, t, k, pausa)`.

## Motor estatístico único — `app/estat/` (Fase 2.5)
Uma fonte de verdade por indicador compartilhado:

| Módulo | O que decide | Quem usa |
|---|---|---|
| `ids.py` | identidade (nome normalizado → SteamID64 e time pelo elenco; ambíguos isolados; bots), presença por round pelo replay | IGL, correções de leitura, Estudar |
| `trocas.py` | trade kill / trade death, janela, distribuição | IGL, `correcoes.corrige_troca` (Debrief, listas de trocas, todas as telas que leem `kills_all`), `debrief.py` (análises novas) |
| `numerico.py` | estados numéricos do round | IGL, Estudar (`estudo.situacoes`) |
| `economia.py` | classe de compra (pistol, eco, half, force, full) | IGL, `correcoes.corrige_compras` (Debrief, Economia e demais telas que leem `rounds_deb`/`economia`) |
| `prop.py` | intervalo de Wilson 95% | todas as taxas do IGL, Playbook |

As correções são aplicadas **na leitura** (`servidor._deb`): nenhuma partida precisa ser reanalisada e os valores gravados ficam preservados em `*_gravada`. A chave do cache inclui `igl_config.json`, então mudar a janela de troca ou os limites de compra atualiza todas as telas.

## Módulo IGL — `app/igl/`
```
__init__.py    modelos, consulta (/api/igl), qualidade, api (/api/igl/<rota>)
config.py      configurações persistidas (igl_config.json), validação, o que cada parâmetro invalida
confiab.py     métrica auditável: origem, cobertura, n/num/den, IC de Wilson, confiança na interpretação
rounds.py      modelo de round (usa app/estat) + fatos de pós-plant pelas posições do replay
replaydata.py  leitura do rp_<k>.json (quadros, acertos, eventos), posição/trilha por jogador
analise.py     indicadores: situações, vantagens (com quebras), tempo, pós-plant/retake, economia, matriz, trades
playbook.py    estratégias, versões, lixeira, presets, rounds × estratégia, plano × execução, exportar/importar
funcoes.py     funções dos jogadores (regras explícitas) e montagem da equipe
snapshot.py    estado do round no instante t por perspectiva, checkpoints, antes/depois, exercícios
academy.py     Decisão rápida: momentos elegíveis, corte sem futuro (lista permitida), resposta, revelação, histórico
backup.py      bloco do IGL no backup de "Meus dados": exportar, prévia, restaurar tudo-ou-nada, desfazer, religar
teste_isolado.py  `--teste-restauracao` (só com ANALISADOR_TESTE_ISOLADO=1)
```
Arquivos do usuário: `igl_config.json` (+ `.anterior`), `playbook/estrategias.json`, `excluidas.json`, `rounds.json`, `funcoes.json` (cada um com `.anterior.json` antes de gravar), `academy/exercicios.json`.

## Fase 4 e Academy 2.0
- `app/igl/regioes.py` (regiões, editor, zonas), `espacial.py` (controle de mapa), `amostras.py` (trilhas e filtros
  comuns), `calor.py`, `padroes.py`, `ritmo.py`, `mapa_api.py` (rotas `/api/igl/mapa/*`), `academy2.py` (rotas
  `/api/igl/academy2/*`). Tela: `web/igl_mapa.js`, `web/igl_mapa2.js`, `web/igl_academy2.js`, `web/igl_integracao.js`.
- Dependência nova: `shapely` (dividir/mesclar/sobreposição). Sem ela, o resto funciona e essas ações avisam.

## Cache e recálculo seletivo
- Modelo de round: chave `(versão do algoritmo, partida, mtime do deb, mtime do rp, parâmetros de modelo)`. Parâmetros de modelo = janela de troca, critérios de retake, limites de compra. Mudar metas, fases, amostra mínima ou critérios de confiança não refaz modelos (só a leitura, a cada consulta).
- Leitura de Debrief (`_deb`): chave inclui o mtime de `igl_config.json`.
- Consulta completa no perfil de teste (10 partidas): ~0,6 s fria, ~0,06 s com cache.

## Interface
`web/igl.js` (telas de análise, dados e configurações), `web/igl_playbook.js` (Playbook e funções) e
`web/igl_academy.js` (Academy; integração com o Replay por `rpIrPara`), e `web/meusdados.js` (backup com o bloco do IGL), com `window.IGLCentral` compartilhando as peças (métrica, gaveta de evidências, tabelas). Estilos em `web/igl.css` e `web/igl_playbook.css`, mesma linguagem HUD.

## Regras de projeto
Offline, sem login, sem leitura de memória do jogo, sem automação; valor desconhecido nunca vira zero; sem viés de retrospecto; radares, ícones e estética do mapa intactos; nenhum dado fictício na interface (modelos de estratégia vêm marcados como "Modelo · experimental" e sem posições inventadas).
