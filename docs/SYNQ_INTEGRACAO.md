# SYNQ — integração no aplicativo Windows (primeira fatia + Centrais 1.1, 1.2 e 1.2.1)

Branch `synq-central-1`, a partir de `main` em `09d3a86` (0.1.46 pronta, **não publicada**). Referência: protótipo
`SYNQ-Central-2.2C-4.html`, `LEIA-ME.md`, `teste.py` e `SYNQ-Tokens.css` (pacote SYNQ-Integracao-2.2C-4, SHA-256 dos
arquivos conferidos com `SHA256SUMS.txt`). Nada foi compilado, instalado, publicado ou migrado.

## 1. Estado conferido e divergências
| Ponto | Protótipo 2.2C-4 | Aplicativo (main) | Decisão nesta fatia |
|---|---|---|---|
| Dados | 2 partidas de exemplo embutidas (Dust II 13–5, Nuke 13–6) em base64 | partidas do usuário: `indice.json` + `rp/deb_<k>.json` + `rp/rp_<k>.json` | adaptador `app/synq` lê os dados reais; nada do protótipo é copiado |
| Jogador | `id` 0…9 de cada amostra; nome visível | `placar.steamid` (SteamID64) por partida; `kills_all` guarda **nomes** | chave = SteamID; nome só liga eventos dentro da mesma partida; nome repetido, SteamID vazio/repetido ou tabela ausente → indicadores **indisponíveis** com motivo (1.1) |
| Equipe | lado do round da amostra | `placar.time` = `meu`/`inimigo` (ou foco da partida) | `equipe` = `meu`/`adversario`/None; lado do adversário = inverso do lado do dono; equipe desconhecida **nunca** vira adversário (1.1) |
| Resultado | `won` por round; `uncertain` qualifica o horário do plant | `rounds_deb.ganhou` (pode faltar), `plant` (horário ou vazio), `motivo` | `resultado: null` (ausente) ≠ `plant.estado: incerto` (terminou por bomba sem horário) |
| Troca | resposta do aliado em (0, 5] s | coluna `kills_all.trocado` | regra do protótipo recalculada; 3 diferenças em 1461 mortes (seção 8) |
| Abates/mortes | todos os abates com autor ≠ vítima | placar exclui abates em aliado; `valida = False` fora do round | abate em aliado registrado mas não contado; fora do round mostrado em "conciliação". **100 de 100** jogador×partida fecham com o placar do aplicativo |
| Relógio | 115 s e 40 s fixos | 115/40 fixos (`rpMmss`, `csRelogio`, winprob) | decorrido com a mesma função do Replay; regressivo do round só quando a partida comprova a duração; depois do plant, decorrido (seção 9) |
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
- Contrato e regras em `app/synq/__init__.py` (versão do contrato 2 desde a 1.1).

### Destinos
| Área › destino | Destino no aplicativo | Situação |
|---|---|---|
| Início › Central pessoal | nova | novo |
| Desempenho › Perfil do jogador | Placar | parcial (sem radar de frequências) |
| › Por round | Nota por round | compatível |
| › Padrões | Debrief | parcial (casos com denominador na Central 03) |
| › Mortes e duelos / Mecânica e mira / Utilitárias | Duelos / Mira / Utilitárias | compatível |
| › Identidade competitiva | Placar | mais próximo (não existe) |
| Treino › Plano de hoje | IGL › Treinar | mais próximo (não existe) |
| › Academy individual | Treino | parcial |
| › Coach pessoal | Debrief | mais próximo (não existe) |
| Evolução › Evolução e metas | Evolução | parcial (sem metas) |
| › Meu histórico | Visão geral (lista de partidas) | parcial (sem registro manual) |
| Explorer | Mapa de erros e acertos | parcial |
| IGL › Treinar decisões / Tentativas / Evolução do IGL | IGL › Treinar / Histórico de treinos / Evolução | compatível |
| › Biblioteca / Intelligence | IGL › Aprendizados e revisões / Visão geral | parcial |
| › Perfil IGL / Diagnóstico | IGL › Funções / Padrões e previsibilidade | mais próximo (não existem) |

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
| `tests/test_synq.py` (8, originais preservados) | contrato: SteamID, exemplo fora, resultado ausente × plant incerto, precisão, troca (0,5] s, primeira morte, denominadores, conciliação, perspectiva do adversário, filtro de lado, posições do Replay, nome repetido, abate em aliado | ok |
| `tests/test_synq_revisao.py` (5, do revisor, sem alteração) | posições com eventos próximos e sem autor correspondente; nome repetido sem zeros, sem padrão inventado, fora da média | ok |
| `tests/test_synq_dados.py` (19) | morte/aliado/coordenada zero/inválida/correspondência dupla/sem Replay; SteamID vazio e repetido; apelido ambíguo entre equipes; tabela ausente × vazia; equipe desconhecida; troca por aliado, póstuma e incerta; relógio medido; conciliação bruta × ajustada | ok |
| `tests/test_synq_tela.py` | 21 destinos × 360/390/768/1366/1920; só a área ativa visível, aviso em parcial/mais próximo, sem "lacuna"; menu do celular; Central em 360/390/768/844/1024/1366/1440/1920/2560/3440 com fonte 100% e 130%; placar por jogador; Rever com recuo de 5 s conferido no player (`rpSt`) e volta; cada round de Situações; eventos simultâneos; nome repetido; Replay ausente; navegação anterior com recarga; escala 125%/150% simulada | ok |
| Suíte existente (eventos, granadas, versões, leitor, IGL, Academy ×4, cs_jogador, espacial, validação, Fase 4, backup, painel) | sem regressão | ok |
| Dados reais (cópia local, fora do repositório) | seção 8 | ok |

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
python tests/test_synq_revisao.py
python tests/test_synq_dados.py
python tests/test_synq_tela.py       # requer playwright + chromium
```
No aplicativo de desenvolvimento, a Central abre sozinha; "Usar a navegação anterior" volta à barra antiga.

## 6. Como reverter
- **Na tela:** "Usar a navegação anterior" (vale até escolher de novo).
- **No código:** não juntar a branch, ou `git revert` dos commits da branch. Arquivos novos: `app/synq/`,
  `web/synq_central.js/.css`, `web/fontes/synq-*.woff2` + `OFL-SYNQ.txt`, `tests/synq_fixture.py`, `tests/test_synq*.py`, este documento.
  Na 1.1 também mudou `web/igl_playbook.js` (Funções dos jogadores mostra o erro do servidor em vez de quebrar). Alterados:
  `app/servidor.py` (rota `/api/synq/`), `build/gerar_web.py` e `web/index.html` (inclusão do CSS/JS).
- **Dados:** esta fatia não grava dados de partida. Grava só `synq.nav`, `synq.destino` e `synq.central.sel` no
  `localStorage` do aplicativo; apagar essas chaves restaura o comportamento anterior.

## 7. Pendências
- Plano de hoje, Coach pessoal, Identidade competitiva, Perfil IGL e Diagnóstico (ainda abrem o módulo mais próximo).
- Radar de frequências do perfil, regularidade, início × fim e padrões com seleção de situação/round do protótipo.
- Metas e registro manual (com importação revisada de `synq.personal.3e2` / `synq.targets.v1`).
- Relógios: a Central, o Replay e o killfeed usam a referência medida (`csRelogioRef`, seção 10); as **demais abas** (Debrief, Coach,
  Treinar decisões e outras que usam `csRelogio`) continuam com 115 s / 40 s fixos — padronizar fica para decisão.
- Aba **Duelos** no celular: largura excedente anterior à SYNQ (`.rl-b` com 413 px fixos; 53 px a mais em 360 px e 23 px em 390 px),
  registrada como conhecida no teste de tela (seção 10).
- SYNQ-Tokens.css segue como proposta não aprovada e não é aplicado; marca e fontes SYNQ só na navegação e na Central.
- Testar no WebView2 do executável e com a escala real do Windows (candidata isolada, sob autorização).

## 8. SYNQ Central 1.1 — revisão independente
### Dados
- **Posições** (`posicoes_eventos`): `replay_eventos` não tem identificador compartilhado com `kills_all` (colunas
  `r, t, tipo, x, y, ox, oy, a, v, arma, hs, dur, eu`). A ligação exige mesmo round, tipo `kill`, autor e vítima na
  mesma direção e |Δt| ≤ 0,05 s. Sem correspondência, com duas ou mais, ou com coordenada fora de 0–1024 → `pos: null`
  e `pos_motivo` (`sem_correspondencia`, `correspondencia_ambigua`, `coordenada_invalida`, `sem_replay`); nada é
  desenhado. 0 é coordenada válida. Abate (inclusive em aliado) usa a posição do autor (`ox, oy`), morte a da vítima
  (`x, y`). Na cópia real: 1461 abates, todos com correspondência única e Δt = 0; 18 abates têm outro abate a menos de
  0,05 s (o caso que o algoritmo antigo podia trocar).
- **Cobertura**: nome repetido, SteamID vazio/repetido, jogador sem nome ou `kills_all` ausente → lado, resultado,
  plant e placar preservados; `abates`/`morreu` = None, `cobertura` = motivo; indicadores com `indisponivel`; esses
  rounds não entram em denominadores, situações nem na média da evolução. Tabela presente e vazia = rounds legítimos
  sem abate. Vítima com apelido de duas equipes ou de equipe desconhecida → `abate_incerto` (não conta, não é
  aliado). SteamID vazio não casa com dono sem SteamID.
- **Troca**: aliado da vítima abate o assassino em (0, 5] s. `troca_estado` = `houve` / `nao_houve` / `incerto`
  (respondedor de equipe desconhecida ou assassino com nome repetido) / `nao_aplicavel` (mundo, suicídio, aliado).

### Conciliação na cópia real (10 partidas, 100 jogador×partida)
| Comparação com o placar da partida | Totais | Casos com diferença |
|---|---|---|
| Abates brutos (`kills_all`, todas as linhas com autor ≠ vítima) | 1469 × 1462 | 7 (abates em aliado: o placar desconta) |
| Mortes brutas (`kills_all`, todas as linhas) | 1483 × 1483 | 0 |
| Abates nos rounds (sem aliado, sem fora do round) | 1454 × 1462 | 8 |
| Mortes nos rounds | 1461 × 1483 | 21 (22 mortes com `valida = False`, antes do início do round) |
| Abates ajustados = rounds + fora do round (8) | 1462 × 1462 | **0** |
| Mortes ajustadas = rounds + fora do round (22) | 1483 × 1483 | **0** |
| Troca × coluna `trocado` do aplicativo | 1461 mortes | 3: 2 abates póstumos da própria vítima (granada; o aplicativo conta como troca, a Central não) e 1 morte por aliado (não se aplica) |
| Abates de equipe incerta | — | 0 |

A Central mostra a conciliação só quando há diferença: "Placar da partida: X abates e Y mortes. Nos rounds: … Diferença: …".

### Regra de tempo
O aplicativo não guarda os convars do servidor (mp_roundtime, mp_c4timer). A referência é medida na própria partida:
`time_ran_out` → duração do round (10 rounds em 6 das 10 partidas, todos em 115,0 s); plant → explosão em
`replay_eventos` (19 pares em 9 partidas, todos em **41,0 s**, não 40). *Corrigido na 4ª revisão: o relatório da 1.1
informou 13 rounds e 28 explosões; os dois números saíram de um script exploratório meu, não do código. O código da
1.1 (646500f), rodado de novo na mesma cópia, mede 10 rounds e 19 pares (seção 11).* A Central usa o valor medido; sem medição
(4 partidas sem round por tempo; 1 sem explosão) ou com valores divergentes, mostra tempo decorrido. Na fixture
sintética não há referência, então tudo aparece como decorrido. O instante aberto é conferido no estado do player
(`rpSt.r`, `rpSt.t`), não só no registro de navegação.

### Interface
- Seis áreas sempre visíveis; só os destinos da área ativa aparecem (as outras abrem ao clicar). Cada destino diz o
  módulo que abre e "parcial" ou "mais próximo"; sem rótulo "lacuna". A página de lacuna foi retirada: o destino abre
  o módulo mais próximo com aviso.
- Marca SYNQ (símbolo do protótipo) no topo da navegação; fontes do protótipo (Manrope, Sora, IBM Plex Mono;
  Space Grotesk já existia) copiadas sem alteração para `web/fontes/` com a licença OFL.
- Cartão 01: resumo e indicadores à esquerda, radar proporcional (40%) à direita com legenda; faixa de rounds na
  largura do cartão (grade que quebra linha, sem cortar). Abaixo de 560 px de cartão, empilha.
- Área útil limitada a 1720 px e centralizada; títulos e números com `clamp`.
- Cartão 02: três ações existentes (Treinar decisões, Rever um round, Academy individual); nenhum plano sugerido.
- Cartão 03: cada round de cada situação tem "▶ R#" que abre o Replay nesse round.
- Cartão 04: "Série do jogador: todas as partidas pessoais, CT e TR"; partida filtrada marcada; partidas sem
  cobertura aparecem como × e ficam fora da média.

## 9. SYNQ Central 1.2 — segunda revisão independente
### Antes e depois (repositório completo)
| Teste | Antes (646500f) | Depois |
|---|---|---|
| `test_synq.py` (8) · `test_synq_revisao.py` (5) · `test_synq_dados.py` (19 → 20) | ok | ok |
| `test_synq_12.py` (5, do revisor, sem alteração) | **4 falhas** (borda 10,55 s, troca 12,1→17,1 s, autor sem equipe, série com 31 partidas) | ok |
| `test_synq_limites.py` (12, novo) | — | ok |
| `test_synq_tela.py` | ok | ok (ampliado) |

`test_synq_dados.test_referencia_de_relogio_medida_na_partida` mudou de propósito: antes esperava `bomba_s = 41`; agora
41 s é só observação (`observado.plant_explosao_s`) e `oficial.bomba_s` é sempre None.

### Dados
- Referência `ajustes-12.patch` aplicada (`git apply --check` sem conflito) e validada no repositório completo:
  `_ate()` inclui a borda com tolerância de 1e-9 (erro de representação), sem arredondar tempos; troca em (0, 5] s;
  autor da morte ou vítima sem equipe conhecida → troca `incerto`, fora só da base de "morte sem troca" (a morte
  continua registrada e na sobrevivência); mundo, suicídio e aliado → `nao_aplicavel`.
- Limites testados: posição em 10,45/10,50/10,55 s (dentro) e 10,449/10,551 s (fora); troca em 0 s (fora),
  4,999 s e 5 s (dentro) e 5,001 s (fora); 12,1 → 17,1 s (dentro).
- **Série completa**: o filtro por SteamID vem antes de qualquer limite; a Central usa todas as partidas pessoais.
  `resumo_partida` calcula os indicadores de todos os jogadores de uma partida uma vez e os mantém **só em memória**
  enquanto `deb_<k>.json` (data de modificação + tamanho) e o foco não mudarem. Nada é gravado nos dados.
  `evolucao_resumo` traz total ponderado (soma dos numeradores ÷ soma dos denominadores), partidas válidas, sem
  cobertura e a última com dados válidos. Partidas sem cobertura aparecem como × e ficam fora da média.
- O deb e os eventos do Replay da partida aberta também ficam num cache pequeno (6 arquivos) com a mesma invalidação.

### Tempo de resposta (`tests/bench_synq_serie.py`, partidas sintéticas de ~630 KB, chamada direta)
| Partidas | Sem cache (referência) | Primeira abertura | Trocar lado | Trocar jogador | Outra partida | 1 arquivo mudou |
|---|---|---|---|---|---|---|
| 10 | 123 ms | 112 ms | 0 ms | 0 ms | 1 ms | 10 ms |
| 100 | 1121 ms | 1089 ms | 1 ms | 1 ms | 1 ms | 11 ms |
| 500 | 5569 ms | 5661 ms | 3 ms | 3 ms | 3 ms | 14 ms |

Cópia real (10 partidas, por HTTP): 528 ms na primeira chamada do servidor, 2–3 ms nas seguintes. Com centenas de
partidas, a primeira abertura da sessão continua lenta (~11 ms por partida); um cache persistente exigiria gravar um
arquivo novo na pasta de dados e fica para decisão.

### Conciliação repetida na cópia real (código 1.2)
Mesmos totais da seção 8 (ajustados: 0 diferenças em abates e mortes). Trocas: 249 houve, 1205 não houve,
7 não se aplicam, **0 incertas**; as 3 divergências com `trocado` são as mesmas (partida 6 R6: morte por aliado;
partida 8 R11 e partida 10 R3: abate póstumo da vítima). Posições: 2921 de 2921 eventos com correspondência única.

### Relógio
- Os instantes contam do fim do freeze time (`round_freeze_end`), com 0,01 s de resolução (arredondamento do leitor
  de demos, não da Central); o fim é `t_fim` (término do round).
- Referência comum com o Replay: o tempo decorrido usa a própria `rpMmss` do Replay sobre o mesmo `t`; o teste abre o
  lance (recuo de 5 s descontado uma vez), leva o player ao instante e compara `.rp2-tempo` com a Central.
- `oficial.round_s`: regressivo do round só quando os rounds terminados por tempo da própria partida coincidem
  (6 das 10 partidas reais, 115 s). `oficial.bomba_s`: sempre None; o intervalo plant→explosão (41 s nas partidas
  reais) aparece só como observação em "Origem dos dados e limites". Depois do plant: "plant +m:ss".
- **Não alterado**: o relógio grande do Replay e `csRelogio` continuam com 115/40 fixos (mudar isso altera o Replay e
  várias telas; fica para decisão).

### Interface
- Replay ausente: todos os atalhos de rever (botão principal, eventos, cartão 02, rounds de Situações) ficam
  desativados com o motivo; `abrirReplay` recusa partida diferente da aberta ou sem Replay. Sem posição confiável, o
  acesso ao trecho continua. Sem evento atribuível, "Rever R# do início" e aviso; com eventos indisponíveis, a
  legenda diz "eventos indisponíveis" (não "sem eventos seus").
- Modos: `hidden` não era respeitado (`display:flex` das barras). Agora há reforço no CSS e o bloco escondido fica
  `inert`. No modo SYNQ só a assinatura SYNQ aparece; no clássico, "Analisador CS2" e a lista antiga. O teste confere
  a visibilidade real, as dimensões e o Tab nos dois modos, em 1366 px e na gaveta de 390 px.
- Faixa de rounds: uma linha se todos couberem (≥ 34 px); senão, uma linha por metade (a 1ª troca de lado marca a
  metade; prorrogações juntas); sem lado ou metade grande demais, linhas equilibradas. Placar sem quebra.
- Cartão 02 sem texto de implementação; "Treino individual" em destaque. Cartão 03: contagem e barra sempre visíveis,
  rounds em "Rever rounds (n)" sob demanda, cada um com o seu atalho. Explicações longas em "Origem dos dados e limites".

## 10. SYNQ Central 1.2.1 — terceira revisão independente
### Antes e depois
| Teste | Antes (7230086) | Depois |
|---|---|---|
| `test_synq_121.py` (4, do revisor, sem alteração) | **3 falhas + 1 erro** (sem quadros, outra partida, explosão antes do plant; plant sem round derrubava a Central) | ok |
| 50 anteriores (8 + 5 + 20 + 5 + 12) | ok | ok |
| `test_synq_replay.py` (17, novo) | — | ok |
| `test_synq_tela.py` | ok | ok (ampliado) |

A referência `ajustes.patch` aplica sem conflito; foi usada como base e adaptada (a mensagem nova de Replay
indisponível quebraria a verificação antiga do próprio teste de tela, e a verificação da partida não cobria os rounds).

### Replay reproduzível por round
`info_replay` espelha o player (`rpPacote`, `rpIndex`, `rpAplicaPendente`):
- arquivo ausente, vazio ou ilegível, sem `tabelas`, de outra partida (`partida` ≠ k; "1" e 1 são iguais) ou sem
  uma das tabelas que o player lê sem verificar → Replay indisponível, com o motivo;
- `quadros` presente (mesmo vazio) é o que o player usa; sem `quadros`, o formato antigo `tabelas.replay_frames`;
- segmento estruturalmente quebrado (listas ausentes) faria o player lançar exceção → Replay inteiro indisponível;
- um round só pode ser revisto se tiver ao menos um segmento válido (t0 e dt > 0, listas do mesmo tamanho, não
  vazias). O player ignora pedidos para rounds sem quadros; a Central agora desativa esses atalhos com
  "O Replay não tem quadros do R#" e `abrirReplay` recusa o pedido;
- falta de posição de um evento não descarta o Replay. Na cópia real: 10 de 10 Replays válidos, 201 de 201 rounds.

### Medições de tempo
- Pares plant/explosão: só com exatamente um plant e uma explosão no round, round inteiro existente na partida,
  tempos válidos e não negativos, plant antes da explosão. 41 s continua sendo só observação. *A explicação dos
  números reais desta seção estava errada e foi corrigida na seção 11.*
- Fim do round: o motor grava 0 quando não conhece o fim (`debrief.py`: `t_fim=_n(fim) or 0`); 0, vazio, negativo
  ou não finito = desconhecido. Cobertura na cópia real: 201 de 201 rounds com fim; 10 rounds por tempo, todos em
  115,0 s. A cobertura aparece em "Origem dos dados e limites".
- Linhas com round ou tempo ilegível em `kills_all`/`rounds_deb` são ignoradas; falha na referência de tempo deixa
  a Central em tempo decorrido. Nenhum dado auxiliar interrompe a Central.

### Rever: uma regra só
Sem lance atribuível → início do round; lance antes de 5 s → início do round ("o lance é aos 0:02"); lance aos 5 s
ou depois → 5 s antes do lance. A mesma regra gera o texto do botão, o título, o rótulo acessível, o cartão 02 e
os rounds de Situações. Testado no player (rpSt) com o lance aos 2, 5 e 7 s e sem lance. O aviso de Replay
indisponível continua ("Replay indisponível para esta partida (motivo)").

### Proposta (não implementada): série progressiva para bases grandes
Cache só em memória, como pedido. Para centenas de partidas, a proposta é:
1. `/api/synq/central` responde sem a série (`evolucao_estado: "carregando"`, `evolucao_resumo: null`).
2. O cartão 04 mostra "Calculando a série… n de N partidas" e chama `/api/synq/serie?jogador=&desde=` em páginas
   (p. ex. 50 partidas por vez, mais recentes primeiro), cada página preenchendo o resumo em memória.
3. Enquanto houver páginas, nenhuma média é mostrada como completa: "parcial: n de N partidas" ou nada.
4. Ao fim, `evolucao_estado: "completa"` e o resumo ponderado de sempre; trocar de jogador cancela as páginas
   pendentes. Nada em disco.

### Achados durante os testes (commit separado de correções)
- O perfil sintético dos testes grava as tabelas do Debrief no formato compacto `{c, v}`; o adaptador SYNQ lê os
  dois formatos, mas o carregador geral do aplicativo (`/api/dados/<tabela>`, `servidor._deb`) só lia listas de
  linhas (o formato das suas demos) e misturava lixo nas tabelas. Agora converte `{c, v}` em linhas; para os dados
  reais nada muda. Isso fez o perfil sintético alimentar de verdade as outras telas nos testes.
- Com isso apareceu um problema **anterior e fora da SYNQ**: a aba **Duelos** excede a largura no celular
  (lista `.rl-b` com 413 px fixos: 53 px a mais em 360 px, 23 px em 390 px). Conferido igual na `main` com a cópia
  dos dados reais. Não foi corrigido (escopo na Central); o teste de tela registra como aviso conhecido.
- Corrida na faixa de rounds: os botões só entravam no quadro de animação seguinte; agora a faixa nasce com os
  rounds e é reorganizada em seguida.

### Relógios do Replay e do killfeed (commit separado, autorizado)
Referência única `csRelogioRef(t, ctx)` em `replay3.js`, com `csRelogioCtx(k, r)` (lê `rounds_deb`, a mesma fonte da
Central) e `csDuracaoRound(k)` (mesma regra do servidor: rounds `time_ran_out` com fim válido, ±0,1 s):
| Situação | Relógio grande e killfeed | Central |
|---|---|---|
| duração do round validada na partida | regressivo (ex.: 1:47) | "0:08 · 1:47 no relógio" |
| sem duração validada | decorrido (ex.: 0:21) | "0:21 de round" |
| depois de plant confirmado | "plant +0:12" | "0:52 · plant +0:12" |
| plant incerto | decorrido | decorrido |
| depois do fim do round | "+1,0s" | "1:11 (1,0 s após o fim)" |
Na mesma tela do Replay também passaram a usar a referência: marcadores e prévia da linha do tempo e a ficha
"O que a demo registrou" (`app.js`), a lista de eventos (`onda15.js`) e o laboratório (`onda16.js`). O
arredondamento de exibição usa `ceil(toFixed(6))` (12,000000000000002 s → 0:12, não 0:13). Tempos do motor e dados
originais não mudam. **Fora do Replay** (Debrief, Coach, Treinar decisões e outras abas que usam `csRelogio`)
continua o 115/40 fixo; padronizar essas telas fica para decisão.

Comparação na cópia real (navegador, mesmo instante, 14 eventos em 10 partidas): duração calculada no navegador =
servidor em 10 de 10 partidas (6 com 115 s, 4 sem referência); relógio grande, killfeed, decorrido e Central
iguais em 14 de 14 eventos (10 depois do plant, 2 regressivos, 2 decorridos).

## 11. Quarta revisão independente (Central 1.2.1)
### Reprodução antes de alterar (ed3e9c5)
`tests/test_synq_rev4.py`: 4 falhas. `tests/sonda_rev4.cjs`: `rpPacote` lança "Cannot read properties of null
(reading 'c')" (tabela extra nula) e "(reading '0')" (linha nula); plant −1 com bomb_defused mostra "plant +0:03"
aos 2 s; um `time_ran_out` com r = '?' valida 115 s; fins 115,00 e 115,01 dão 115,00 no Python e 115,01 no JS
(1:40 × 1:41 aos 15 s). No navegador (mesmo roteiro, `ed3e9c5`): a Central deixava os atalhos ativos e o Replay
ficava em "Carregando a partida #1…" com o relógio e a linha do tempo da partida anterior.

### 1. Replay que falha ao abrir
Política: **recusar o arquivo inteiro**, a mesma regra no servidor (`_info_replay`) e no player
(`rpValidaPacote`, replay3.js), com o mesmo motivo. `rpPacote` percorre todas as tabelas (inclusive extras) e indexa
cada linha, então qualquer tabela fora de `{c: [...], v: [[...], ...]}` (tabela nula, colunas ausentes, linha nula
ou que não é lista) recusa o arquivo: "tabela malformada no arquivo do Replay (nome)". Tabela extra válida é aceita.
- Central: Replay indisponível com o motivo e todos os atalhos de rever desativados.
- Replay: o cabeçalho mostra a partida pedida e "REPLAY INDISPONÍVEL", sem faixa de rounds; o mapa, as listas, o
  killfeed, a curva, as marcas, os cursores e o radar da partida anterior são limpos; aviso visível sobre o mapa;
  reprodução e linha do tempo desativadas; nenhuma exceção. Abrir depois uma partida válida reativa tudo.
- Preservados e testados no navegador: formato antigo (`replay_frames`), rounds parciais e eventos sem posição.

### 2. Tempo
- Plant (`estado_plant` = `csEstadoPlant`): registrado só com horário finito, ≥ 0 e até o fim conhecido; registro
  com horário inválido (negativo, não finito, depois do fim) ou round terminado por bomba sem horário = incerto
  (tempo decorrido); sem registro = não houve. Na cópia real: 90 registrados, 111 não houve, 0 incertos.
- Duração do round: só `time_ran_out` com round inteiro positivo e fim válido, nos dois lados; '?' sozinho não
  valida; '?' com 100 s + R3 com 115 s → 115 s (o inválido não entra na tolerância de 0,1 s).
- Média: `media_centesimos` = `csMediaCentesimos`, média dos valores originais em microssegundos inteiros,
  arredondada em centésimos com meia unidade para cima (115,00 + 115,01 → 115,01 nos dois; aos 15 s, 1:41 na Central
  e no Replay). Tolerância de 0,1 s e cálculos continuam sobre os tempos originais.
- Mesma gramática numérica nos dois lados (`_num` = `rpNum`): números e textos decimais simples; booleanos, texto
  vazio, hexadecimal, "1_0", "nan" e "inf" em texto não são números.
- Paridade testada em `tests/test_synq_paridade.py`: os mesmos casos (19 arquivos de Replay, 14 plants, 12 conjuntos
  de rounds, 3005 médias, 19 números) passam pelo Python e pelo replay3.js real no node, com resultados idênticos.

### Contagem de plant/explosão: unidades separadas
`observado.plant_explosao_eventos_invalidos` conta **eventos** (um plant ou uma explosão sem round inteiro existente
ou sem tempo válido e não negativo); `observado.plant_explosao_rounds_rejeitados` conta **rounds** (grupo com plant
ou explosão repetidos ou explosão antes do plant). Antes os dois iam para o mesmo contador.

Cópia real: 21 explosões ao todo; **19 pares válidos** (41,0 s); **7 eventos inválidos** (5 plants e 2 explosões
com tempo negativo, registrados na transição entre rounds, p. ex. a explosão do R9 da partida 3 registrada no R10,
21 s antes do fim do freeze); **0 rounds rejeitados**. As 2 explosões negativas são as 2 que não formam par.
O código da 1.1 (646500f) também mede 19 pares nesta cópia (por partida: 2, 1, 4, 1, 2, 3, 0, 1, 1, 4); os 7 eventos
negativos nunca formaram par em nenhuma versão. O "28" do relatório da 1.1 e a frase "antes, esses registros
entravam na medição" estavam errados.

### Fora do escopo (tarefas separadas)
Aba Duelos no celular (excedente de largura anterior) e relógios das outras abas (`csRelogio`, 115/40 fixos).

## 12. Revisão interna de código (antes da revisão independente)
Executada com o plugin **Code Review** (Anthropic), adaptado ao diff local `main...synq-central-1` sem PR, como
autorizado: o passo do PR (fechado, rascunho, comentários) não se aplica e nada foi postado no GitHub. Não há
CLAUDE.md no repositório, então os dois revisores de conformidade não tiveram regra para conferir. Os dois revisores de
bugs (um só no diff, outro no código introduzido com o contexto do repositório, com os 12 pontos de atenção pedidos)
rodaram em paralelo, e cada achado passou por um validador independente, que reproduziu o problema no navegador ou no
node antes de entrar na lista. A partir desta etapa, a revisão interna roda antes de cada entrega; a revisão
independente continua obrigatória depois.

| # | Gravidade | Confiança | Arquivo e função | Problema | Evidência de reprodução |
|---|---|---|---|---|---|
| 1 | Média | Alta | `web/synq_central.js`, `carrega()` | Respostas fora de ordem: a última resposta a chegar, e não a do último pedido, virava a Central e era gravada como seleção | Resposta da partida 1 atrasada 1,5 s: escolher 1 e depois 2 terminava na partida 1 (gravada); TR→Ambos→CT terminava com CT marcado e dados dos dois lados |
| 2 | Média | Alta | `web/synq_central.js`, `desenha()` | Foco perdido: cada troca de filtro recriava a seção e o foco caía no body; a seta num select fechado só avançava uma opção | `activeElement` = BODY depois de ↓ no jogador e de Enter no CT; Tab recomeçava no primeiro filtro |
| 3 | Média | Alta | `web/js/replay3.js`, `csRelogioCtx` (+ onda13, `relRp`, onda15/16) | Sem a linha do round em `rounds_deb` (toda demo profissional; deb ausente), só o relógio grande usava o plant dos eventos; killfeed (reescrito pelo onda13), marcadores e listas mostravam decorrido | Demo pro, plant aos 50 s, abate aos 67 s, T = 70 s: relógio "plant +0:20", killfeed "1:07" |
| 4 | Média | Alta | `web/js/replay3.js`, `rpAtualiza` (erro) | Replay recusado deixava o Coach da partida anterior e controles ativos (‹ ›, Voltar ao evento, Repetir trecho, seletor de rounds) que lançavam TypeError e o aviso "Algo deu errado" | Partida 2 válida, depois a 1 recusada: clicar no Coach/‹ › → "Cannot read properties of null (reading 'get'/'keys')", "st.render is not a function" |

Correções:
1. Cada pedido recebe um número; só a resposta do último é aplicada e gravada; o anterior é cancelado
   (AbortController). Enquanto carrega, os filtros mostram a escolha (não os dados antigos), os cartões ficam
   esmaecidos e um `role=status` anuncia "Carregando o recorte escolhido…" (`aria-busy` na seção).
2. Os filtros têm `data-foco`; o foco é devolvido ao mesmo controle depois de cada redesenho (seta avança opção por
   opção; Enter no CT e Tab vai para TR).
3. `csRelogioCtx` usa os eventos do Replay carregado quando falta a linha do round: um único plant com horário finito
   ≥ 0 = registrado; mais de um ou só horários inválidos = incerto; nenhum = não houve. Todas as telas do Replay
   passam a receber o mesmo contexto (o ajuste que só o relógio grande fazia foi removido).
4. No erro: `st.render` e `st.goto` viram funções vazias; Coach esvaziado com aviso; chance de vitória oculta;
   seletor de rounds vazio; todos os controles do Replay desativados, menos a troca de partida e os botões de voltar;
   tudo é reativado ao abrir uma partida válida.

Testes permanentes (em `tests/test_synq_tela.py`): os quatro cenários falham no código anterior (99f541e) com os
sintomas da tabela e passam no corrigido.

Não confirmados (não corrigidos como defeito): `ResizeObserver` da faixa de rounds sem `unobserve` (o revisor não
conseguiu demonstrar retenção); `rpFimValido` usa `+v` (diverge de `rpNum` só com hexadecimal/booleano em `t_fim`).

### Pontos verificados sem achado
Rota `/api/synq` (parâmetros só selecionam entre partidas conhecidas; caminhos montados com o número interno; a
interface usa `textContent`); pacotes embarcados (`pro_901`, exemplo) passam na validação; `_deb` compatível com as
tabelas em lista; paridade Python × JS das regras de validação, plant, duração, média e números.

### Windows e WebView2 (não testado no executável)
APIs usadas pela Central e pelo Replay e o suporte no WebView2 (Chromium evergreen): `inert` (Chromium 102),
container queries (105), `AbortController`, `ResizeObserver`, `focus({preventScroll})` — todas disponíveis. Sem teste
no executável, na escala real do Windows nem com leitor de tela.

## 13. Fechamento (revisão independente de 89a8465)
Pacote SYNQ-Fechamento-89a8465 (substitui o SYNQ-Fechamento-Replay): sintomas reproduzidos antes da correção, patch
de referência revisado e aplicado (o `replay3.js` também na fonte do gerador; o arquivo gerado bate byte a byte com o patch).

| # | Arquivo e função | Sintoma em 89a8465 | Correção |
|---|---|---|---|
| 1 | `web/synq_central.js`, `abrirReplay` / `desenhaTudo` | Durante o carregamento da partida 2, os cartões da 1 aceitavam clique e `abrirReplay(1, …)` retornava `true` (a partida 1 tem Replay nos rounds 1–4) | `abrirReplay` recusa enquanto carrega; a grade fica `inert`; os filtros continuam ativos |
| 2 | `web/js/replay3.js`, `st.trocar` e erro em `rpAtualiza` | Replay recusado mantinha os 24 rótulos de regiões da partida anterior; depois de um erro **ou de uma troca simples entre partidas válidas**, os fantasmas (jogador sem posição) não voltavam: `gFant` apontava para um grupo removido | `gRot` também é esvaziado; `gFant` volta a `null` e é recriado no próximo desenho |
| 3 | `tests/synq_fixture.py` | O dono tinha `tm=2` também nos rounds CT e `side` vinha como `TR` (o player espera `T`): todos os rounds apareciam como CT e "Você" ficava na coluna do adversário | `tm` segue o lado do round (2 = TR, 3 = CT) e `side` usa `T`, como na exportação real |

O item 3 era só da fixture: o player está certo. Confirmado numa cópia dos dados reais (partidas 1, 5, 9 e 10; um round CT e um TR de
cada): "Você" e os 4 aliados ficam na coluna sob o nome do time foco; `side` real = `T`/`CT` e o `tm` do dono acompanha o lado.

Testes permanentes em `tests/test_synq_tela.py`: grade `inert`, `abrirReplay` e clique real recusados durante o carregamento (com
Replay disponível na partida mostrada) e filtros ativos; rótulos ausentes no erro e de volta na recuperação; fantasma 1 → 0 → 1 depois de
erro e depois de troca simples; equipes em rounds CT e TR. No código de 89a8465 com os testes novos falham grade, Rever, rótulos (2
casos) e fantasmas; o teste de equipes passa nos dois códigos (o defeito era da fixture).

Revisão interna: plugin Code Review adaptado ao diff local (sem PR; sem CLAUDE.md no repositório). Os dois revisores de bugs não
encontraram problemas de alta confiança, então não houve validação de achados.

## 14. Replay indisponível: títulos das equipes e mensagem (autorizado após a revisão de 76aa3c3)
- **Antes (76aa3c3):** no Replay recusado, os títulos das colunas ("SEU TIME · TR" / "ADVERSÁRIOS · CT", `onda15` `X.hA/hB`) e os
  nomes/placares do cabeçalho antigo (`st.nL/sL/nR/sR`) continuavam com os valores da partida anterior; a caixa mostrava só o
  texto técnico.
- **Agora:** no erro, `rpErroTopo` esvazia e oculta os títulos, e `poeTimes` não os redesenha enquanto há erro (mesmo com
  redimensionamento ou troca de orientação); `nL/sL/nR/sR` são esvaziados e `st.cards` volta a `null`. Numa partida válida, o
  primeiro desenho refaz cartões e títulos (lado do round atual) e `goto` refaz nomes e placar.
- **Mensagem:** título "Não foi possível abrir o Replay da partida #k.", explicação curta e "Detalhes técnicos" (`<details>`,
  fechado por padrão, acessível pelo teclado) com o texto técnico original. O motivo continua em `data-erro`, no topo
  (`.rp2-clock-r`) e nos detalhes. A caixa só é refeita quando o motivo muda (os detalhes abertos não fecham num novo
  desenho). Caixa centralizada sobre o mapa, com altura limitada e rolagem; em telas de até 600 px, margens e fonte menores.
- **Teste permanente** (`test_synq_tela.py`, casos "linha nula" e "tabela extra nula"): títulos e placar visíveis na partida
  válida; ocultos e vazios no erro; mensagem sem o texto técnico no título; detalhes fechados, que abrem e mostram o motivo
  exato; continuam abertos num novo desenho; na recuperação, títulos e placar iguais aos de antes do erro. No código de 76aa3c3
  o teste falha (títulos e placar residuais, sem mensagem amigável).
- **Encontrado e não corrigido (anterior, fora do pedido):** sem o arquivo `rp_k.json`, a camada de dados devolve
  `status: 'missing'` e o Replay fica em "Carregando a partida #k…" sem a caixa de erro. A Central já desativa o Rever nesse
  caso; o caminho é escolher a partida no seletor do próprio Replay. Proposta: tratar `missing` (depois de a lista de
  partidas confirmar que o arquivo não existe) como erro "arquivo do Replay não encontrado". Também anterior: com eventos
  sem a coluna `arma` (só na fixture; a exportação real tem `arma`), o destaque do abate desenha o ícone da arma enorme.

## 15. Replay indisponível: Coach, restos da partida anterior e arquivo ausente (revisão de 9d3d425)
Autorizado depois da revisão independente de 9d3d425 (pacote SYNQ-Revisao-Replay-9d3d425). Os problemas foram reproduzidos
antes da correção: `conferir.py` do pacote sobre as evidências da validação final dá 10 verificações falhando, e o teste
novo dá 150 falhas no código de 9d3d425.

**Causas**
- **Coach:** o ramo de erro de `rpAtualiza` fazia `st.coachEl.replaceChildren()`. A interface do Coach (cabeçalho, "Ao vivo",
  "Partida inteira" e a lista `st.coachLista`) é montada uma única vez por `rpCoachInit` (`coach.js`, `st.coachUI`). Depois
  do erro, a lista ficava desligada da página e o aviso nunca saía.
- **Faixa, ações e etiquetas:** a faixa de fim de round e as etiquetas (`st.banner` e `st.gTag`, de `coach.js`) e as ações
  "Rever o round / Próximo round" (`st.x3.fim`, de `onda3.js`) só são atualizadas no desenho, que vira função vazia no erro.
  A troca de partida (`st.trocar`) tinha a mesma lacuna durante o carregamento.
- **Lances:** produzidos por `lances()` em `onda15.js`, que saía cedo com `st.idx` nulo e deixava a lista da partida
  anterior. Os grupos de round (`<details>`) continuavam alcançáveis pelo teclado, e o preenchimento tardio de cada round
  (no `toggle`) chamaria `st.idx.get` sem Replay.
- **Arquivo ausente:** o shim de dados (`build/gerar_web.py` → `web/index.html`) marca `missing` depois que a resposta
  chega: 404, corpo que não é JSON ou falha de rede. O Replay tratava `missing` como "carregando", e a tela ficava em
  "Carregando a partida #k…" para sempre.
- **Erro → carregando:** os controles desativados no erro eram reativados antes de verificar se havia dados.

**Correções**
- `replay3.js`:
  - `rpLimpaPartida` é a limpeza única da partida mostrada, usada na troca, no carregamento e no erro. Ela limpa as camadas,
    o feed, as colunas, as marcas, a faixa, as etiquetas, a lista do Coach, a chance de vitória, o seletor de rounds, a
    curva e os extras registrados em `window.rpLimpaExtras`.
  - `rpCoachAviso`: o Coach mantém a interface e mostra um aviso único, que sai na recuperação.
  - `rpDesativa`: os controles só voltam com dados reproduzíveis.
  - `missing` vira erro com o motivo da fonte ("Arquivo do Replay não encontrado" ou "arquivo do Replay ilegível (JSON
    inválido)"), só depois que a resposta chega e a lista de partidas também já chegou. Não há prazo fixo.
  - Durante o carregamento, o cabeçalho mostra a partida pedida com "CARREGANDO…".
- `onda15.js`: `limpaLances` deixa a aba vazia com um aviso. O preenchimento tardio não roda sem Replay ou depois de uma
  troca de partida. `rpErroTopo` aceita o rótulo e limpa os Lances.
- `onda3.js`: registra a limpeza das ações de fim de round, da faixa de compra e do cartão do jogador.
- `build/gerar_web.py` (shim): guarda o motivo do `missing` (`nao_encontrado`, `ilegivel`, `rede`). A mudança é só um campo a
  mais: o comportamento das outras abas não muda.
- Achados da revisão interna (Code Review), reproduzidos e corrigidos:
  - `coach.css`: `.cs .rp2-cin[hidden]{display:none}`. A regra `display:flex` do Coach anulava o atributo `hidden`, então
    os comandos e a lista continuavam na tela, por cima do aviso.
  - `onda15.js` (`poeTimes`): os títulos das equipes também ficam ocultos enquanto a partida carrega (`!st.idx`). Antes,
    um resize durante o carregamento trazia de volta os títulos da partida anterior.
- Fontes do gerador sincronizadas: `replay3.js`, `onda15.js`, `onda3.js` e `coach.css`. `coach.js` não precisou mudar.

**Teste permanente** `tests/test_synq_replay_erro.py` (incluído na CI), em 1366 e 390 px, com a fixture enriquecida por
`synq_fixture.enriquece_coach` (resumo de round, três momentos com etiqueta, dois abates de "Você novo", nome que só existe
na partida 2):
- válida → recusada → válida e recusada como primeira abertura, três ciclos sem recarregar: mesmos cartões do Coach da
  referência, um "Ao vivo" e um "Partida inteira" que alternam o modo, sem aviso residual, play ativo;
- na recusa, nada de "Você novo" no HTML do Replay nem pelo teclado; faixa, ações, etiquetas e Lances ausentes. Conferido na
  hora, após 2,5 s, após resize e após novo desenho. Seletor e Detalhes técnicos funcionam, e o play fica desativado;
- faixa e etiqueta voltam só no fim do round de uma partida válida (e não no começo);
- arquivo ausente: só "Carregando" enquanto a resposta está pendente, depois "Arquivo do Replay não encontrado", e continua
  assim. JSON inválido gera erro com motivo próprio. Válido lento: carregando sem erro e com as ações desativadas, depois
  válido. Uma resposta antiga atrasada não apaga o Replay válido;
- renderização real, não só o atributo: na recusa e no carregamento o Coach tem `display:none` e não há títulos de equipe,
  inclusive após resize; na recuperação os dois voltam.

**Arquivos alterados:** `web/js/replay3.js`, `web/js/onda15.js`, `web/js/onda3.js`, `web/painel.css`, `web/index.html` (gerados),
`build/gerar_web.py`, `tests/synq_fixture.py`, `tests/test_synq_replay_erro.py`, `.github/workflows/testes.yml` e este
documento.
