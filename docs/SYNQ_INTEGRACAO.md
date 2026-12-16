# SYNQ — integração no aplicativo Windows (primeira fatia)

Branch `synq-central-1`, a partir de `main` em `09d3a86` (0.1.46 pronta, **não publicada**). Referência: protótipo
`SYNQ-Central-2.2C-4.html`, `LEIA-ME.md`, `teste.py` e `SYNQ-Tokens.css` (pacote SYNQ-Integracao-2.2C-4, SHA-256 dos
arquivos conferidos com `SHA256SUMS.txt`). Nada foi compilado, instalado, publicado ou migrado.

## 1. Estado conferido e divergências
| Ponto | Protótipo 2.2C-4 | Aplicativo (main) | Decisão nesta fatia |
|---|---|---|---|
| Dados | 2 partidas de exemplo embutidas (Dust II 13–5, Nuke 13–6) em base64 | partidas do usuário: `indice.json` + `rp/deb_<k>.json` + `rp/rp_<k>.json` | adaptador `app/synq` lê os dados reais; nada do protótipo é copiado |
| Jogador | `id` 0…9 de cada amostra; nome visível | `placar.steamid` (SteamID64) por partida; `kills_all` guarda **nomes** | chave = SteamID; nome só liga eventos dentro da mesma partida; nome repetido → "ambíguo", nada contado |
| Equipe | lado do round da amostra | `placar.time` = `meu`/`inimigo` (ou foco da partida) | `equipe` = `meu`/`adversario`; lado do adversário = inverso do lado do dono |
| Resultado | `won` por round; `uncertain` qualifica o horário do plant | `rounds_deb.ganhou` (pode faltar), `plant` (horário ou vazio), `motivo` | `resultado: null` (ausente) ≠ `plant.estado: incerto` (terminou por bomba sem horário) |
| Troca | resposta do aliado em (0, 5] s | coluna `kills_all.trocado` | regra do protótipo recalculada; **0 divergências** com `trocado` nas 143 mortes do perfil de teste |
| Abates/mortes | todos os abates com autor ≠ vítima | placar exclui abates em aliado; `valida = False` fora do round | abate em aliado registrado mas não contado; fora do round mostrado em "conciliação". **100 de 100** jogador×partida fecham com o placar do aplicativo |
| Relógio | arredonda para cima só na tela | mesma regra (`rpMmss`) | restante só com referência confiável; plant incerto → tempo decorrido |
| Recuo do Replay | 5 s, só no player, limitado a 0 | cada tela aplica o seu (3–5 s) | Central aplica 5 s **uma vez** em `SYNQ.abrirReplay` |
| Navegação | barra superior com 6 áreas e 21 destinos | barra lateral HUD com 17 telas | 6 áreas na barra lateral; "Outros módulos" + opção de voltar à navegação anterior |
| Armazenamento | `localStorage` de `file://` | servidor local `http://127.0.0.1` (outra origem) | as chaves do protótipo **não são visíveis** no aplicativo (origem diferente) |

## 2. O que esta fatia entrega
- **Navegação SYNQ** (`web/synq_central.js`): Início, Desempenho, Treino, Evolução, Explorer, IGL com os 21 destinos do
  protótipo; cada um encaminhado ao módulo existente (compatível / parcial com aviso na tela) ou a uma página de lacuna
  que aponta o módulo mais próximo. "Outros módulos" mantém Replay, Placar, Economia, Comparar, Execs, Lineups,
  Prancheta e Configurações a um clique. "Usar a navegação anterior" restaura a barra antiga (preferência em
  `localStorage['synq.nav']`).
- **Central pessoal** (dados reais por `/api/synq/central`): partida de referência, jogador (SteamID) e lado; 01 Como
  estou jogando (abates/mortes, rounds com abate e sobrevivência com numerador/denominador, conciliação com o placar,
  mini-radar com os eventos do round, faixa de rounds V/D/?, eventos com relógio); 02 encaminhamento ao treino (o plano
  diário é lacuna); 03 situações para rever com denominador e rounds; 04 evolução por partida (só partidas pessoais do
  mesmo SteamID).
- **Replay real**: "Rever" e cada evento abrem o Replay 2D no round e em `max(0, t − 5 s)`; "← Voltar para Central
  pessoal" retorna e devolve o foco ao botão.
- Contrato e regras em `app/synq/__init__.py` (versão do contrato 1).

### Destinos
| Área › destino | Destino no aplicativo | Situação |
|---|---|---|
| Início › Central pessoal | nova | novo |
| Desempenho › Perfil do jogador | Placar | parcial (sem radar de frequências) |
| › Por round | Nota por round | compatível |
| › Padrões | Debrief | parcial (casos com denominador na Central 03) |
| › Mortes e duelos / Mecânica e mira / Utilitárias | Duelos / Mira / Utilitárias | compatível |
| › Identidade competitiva | — | **lacuna** |
| Treino › Plano de hoje | — | **lacuna** (→ Treinar decisões) |
| › Academy individual | Treinar decisões | parcial |
| › Coach pessoal | — | **lacuna** (→ Debrief, Replay) |
| Evolução › Evolução e metas | Evolução | parcial (sem metas) |
| › Meu histórico | Visão geral (lista de partidas) | parcial (sem registro manual) |
| Explorer | Mapa de erros e acertos | parcial |
| IGL › Treinar decisões / Tentativas / Evolução do IGL | IGL › Treinar / Histórico de treinos / Evolução | compatível |
| › Biblioteca / Intelligence | IGL › Aprendizados e revisões / Visão geral | parcial |
| › Perfil IGL / Diagnóstico | — | **lacuna** (→ Funções / Padrões e previsibilidade) |

## 3. Chaves de armazenamento do protótipo
O protótipo grava no `localStorage` do arquivo aberto (`file://`). O aplicativo roda em `http://127.0.0.1:<porta>`:
**nenhuma dessas chaves é lida pelo aplicativo**, e esta fatia não grava em nenhuma delas.

| Chave | Conteúdo (pelo código do protótipo) | Transferível? | Como |
|---|---|---|---|
| `synq.personal.3e2` | Meu histórico manual: `{map, date, rounds, active, k, d, id}` | **Sim, com revisão** — dados autorrelatados, não são demos | futuro: importar o JSON exportado pelo protótipo para um arquivo separado (`synq/historico_manual.json`), nunca somado às demos |
| `synq.targets.v1` | metas por `fonte|mapa|dias|indicador` | **Parcial** — chaves com `fonte = demo` apontam para a simulação | só metas com fonte `mine`; recriar a chave com o indicador do aplicativo |
| `synq.review.3L` | marcações por `partida.jogador.round` | **Não** — índices das amostras embutidas | — |
| `synq.routine.v1` | plano/sessões por `partida/jogador/lado` | **Não** (mesmo motivo); exportação de sessões pode ser lida como histórico | — |
| `synq.academy.individual.1` | Academy individual por `partida:jogador` | **Não** | — |
| `synq.academy.3b.2` | Academy IGL do protótipo (`{idx, size, rows}`) | **Não** — o aplicativo tem o próprio `academy/tentativas.json` | — |
| `synq.coach.3i` | Coach pessoal por `demo-partida-jogador-lado` ou importação | **Não** para `demo-*`; importações: a avaliar | — |

**Regras para qualquer transferência futura:** ler só o JSON exportado pelo usuário; gravar em arquivo novo numa
**cópia** da pasta de dados; nunca escrever no `localStorage` do protótipo nem nos arquivos originais; manter o
original intacto para voltar atrás. Nesta fatia não há migração.

## 4. Testes
| Teste | O que cobre | Resultado |
|---|---|---|
| `tests/test_synq.py` (8) | contrato: SteamID, exemplo fora, resultado ausente × plant incerto, precisão, troca (0,5] s, primeira morte, denominadores, conciliação, perspectiva do adversário, filtro de lado, posições do Replay, nome repetido, abate em aliado | ok |
| `tests/test_synq_tela.py` | 21 destinos × 360/390/768/1366/1920; Central em 360/390/768/844/1024/1366/1440/1920/2560/3440 com fonte 100% e 130% (4 cartões, sem sobreposição, sem largura excedente); placar por jogador; Rever com recuo de 5 s e volta; recuo limitado a 0; navegação anterior com recarga; escala 125%/150% simulada | ok |
| Suíte existente (eventos, granadas, versões, leitor, IGL, Academy ×4, cs_jogador, espacial, validação, Fase 4, backup, painel) | sem regressão | ok |
| Dados reais (cópia local do perfil de teste, fora do repositório) | 10 partidas, 100 jogador×partida: placar confere 100/100; abates/mortes fecham 100/100; troca 0 divergências em 143 mortes | ok |

Equivalência com o `teste.py` do protótipo: rotas×larguras, Central em várias larguras e fontes, placar/perspectiva
por jogador, Replay no instante com recuo e retomada após recarga (aqui: preferência de navegação). **Não testado**:
o plano de treino e o Academy individual (não existem no aplicativo), a central dentro de iframe `srcdoc` (não se
aplica), dados de exemplo com 18/30 rounds ativos (substituídos pelo perfil sintético), escala real do Windows
(simulada por `device_scale_factor`), dispositivos físicos, leitor de tela, outros navegadores, o WebView2 do
executável e importação de demos brutas.

## 5. Como testar
```
git checkout synq-central-1
python build/gerar_web.py            # só se mudar arquivos de /home/claude/cs2
python tests/test_synq.py
python tests/test_synq_tela.py       # requer playwright + chromium
```
No aplicativo de desenvolvimento, a Central abre sozinha; "Usar a navegação anterior" volta à barra antiga.

## 6. Como reverter
- **Na tela:** "Usar a navegação anterior" (vale até escolher de novo).
- **No código:** não juntar a branch, ou `git revert` dos commits da branch. Arquivos novos: `app/synq/`,
  `web/synq_central.js/.css`, `tests/synq_fixture.py`, `tests/test_synq*.py`, este documento. Alterados:
  `app/servidor.py` (rota `/api/synq/`), `build/gerar_web.py` e `web/index.html` (inclusão do CSS/JS).
- **Dados:** esta fatia não grava dados de partida. Grava só `synq.nav`, `synq.destino` e `synq.central.sel` no
  `localStorage` do aplicativo; apagar essas chaves restaura o comportamento anterior.

## 7. Pendências
- Plano de hoje, Coach pessoal, Identidade competitiva, Perfil IGL e Diagnóstico (lacunas).
- Radar de frequências do perfil, regularidade, início × fim e padrões com seleção de situação/round do protótipo.
- Metas e registro manual (com importação revisada de `synq.personal.3e2` / `synq.targets.v1`).
- Em telas muito largas (2560/3440) a Central não aproveita todo o espaço (cartão 02 com pouco conteúdo).
- Tokens SYNQ aplicados só na Central e na navegação (proposta não aprovada); fontes e marca SYNQ não aplicadas.
- Testar no WebView2 do executável e com a escala real do Windows (candidata isolada, sob autorização).
