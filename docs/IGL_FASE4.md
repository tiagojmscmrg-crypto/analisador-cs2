# IGL — Fase 4 (motor espacial) e IGL Academy 2.0

Código posterior à 0.1.45, **não publicado**. Compilação candidata: `0.1.46-rc1` (workflow `build.yml` com `candidata`,
sem release).

## 1. Regiões táticas (`app/igl/regioes.py`, tela Mapa › Regiões do mapa)
- Arquivo por radar: `<dados>/regioes/<radar>.json`, com até 50 versões e cópia `.anterior`.
- Cada região tem: ID permanente (`radar:slug-xxxxxx`), nome, nomes alternativos, polígono (pixels do radar 1024),
  mapa/radar, versão do mapa (texto livre), andar (`_lower` = inferior), altura (vazia: os dados não têm Z),
  vizinhas (calculadas), categoria, zona macro (editável) e histórico de alterações.
- **Proposta automática**: células de Voronoi a partir dos nomes de posição PT-BR do radar (`cs_callouts_mw.js`).
  Os nomes oficiais em inglês que caem dentro de uma célula viram nomes alternativos. A proposta é geométrica, não
  são limites reais: todas as regiões ficam com o status "proposta" (tracejado) até você editar ou validar.
- **Editor**: criar (clique nos vértices, duplo clique fecha), mover vértices, renomear, aliases, categoria, status,
  zona, dividir por uma linha, mesclar vizinhas, excluir, exportar/importar (formato `analisador-cs2/regioes`, mantém os
  IDs), histórico de versões com restauração, voltar à proposta automática (a atual fica no histórico).
  Dividir e mesclar usam a biblioteca `shapely` (incluída no instalador).
- **Sobreposição**: detectada e listada. Num ponto que está em duas regiões, vale a menor.
- **Zona macro** (Bomb A, Bomb B, Meio, Base TR, Base CT): campo da região; vazio = âncora mais próxima (regiões
  cujo nome/alias é Bombsite A/B, T/CT Spawn, Mid/Meio). Usada para distribuições comparáveis entre rounds.
- Mapas com proposta: todos os que têm nomes de posição (Mirage, Dust2, Nuke e Nuke inferior, Inferno, Ancient, Anubis,
  Vertigo, Cache…). Overpass e Train não têm nomes no radar: as regiões precisam ser desenhadas.

## 2. Estados de controle de mapa (`app/igl/espacial.py`, tela Mapa › Controle de mapa)
Por região, a cada segundo do round, em duas perspectivas: **o que o time sabia** (adversário só quando visto pelo
time, pela tabela de neblina da demo) e **espectador** (todas as posições).

| Estado | Regra | Confiança (time / espectador) |
|---|---|---|
| Contestada | aliado e adversário dentro, ou abate na região nos últimos 3 s | média / alta |
| Ocupada pela equipe | só aliados dentro | alta / alta |
| Ocupada pelo adversário | só adversários (conhecidos na perspectiva) dentro | média / alta |
| Observada | nenhum aliado dentro; aliado vivo a até 25 m do centro, mirando para ela (±35°), sem smoke ativa | baixa |
| Potencialmente controlada | aliado saiu há até 10 s e não houve informação de adversário depois | baixa |
| Anteriormente ocupada | adversário visto há até 20 s (ou aliado há até 30 s) | baixa / média |
| Sem informação | nada acima | baixa / média |
| Indeterminada | sem posições gravadas naquele segundo | nenhuma |

**Ocupação × controle efetivo** são campos separados. Controle efetivo da equipe: ocupada há 5 s ou mais, com apoio
(2 aliados dentro, ou 1 dentro e 1 numa vizinha) e sem abate na região nos últimos 5 s. O time nunca "sabe" que o
adversário controla uma região: esse controle só aparece na perspectiva de espectador.
Fatores usados: presença, permanência, visibilidade (neblina), informação recente, movimento (entrada/saída),
geometria (polígonos e vizinhança), smokes (recurso) e apoio. **Não usados** (não estão nos dados): paredes/linha de
visão, altura, alcance de visão. Por isso "observada" é estimativa de confiança baixa.
Também: controle médio por região (percentual dos instantes, a cada 2 s, em cada estado e em controle efetivo), por lado.

## 3. Mapas de calor (`app/igl/calor.py`, tela Mapa › Mapas de calor)
Grade 64×64 (16 px do radar por célula). Camadas e definições:
movimentação (posição a cada 0,5 s), permanência (< 1 m/s), primeiros contatos (quem matou e quem morreu no 1º abate),
primeiras eliminações / primeiras mortes (abertura feita / sofrida), mortes isoladas (não trocadas e sem aliado vivo a
até 15 m), trocas (quem fez o abate de troca), rotações (percorreu > 30 m nos 8 s seguintes, depois do primeiro contato),
reagrupamentos (3+ a até 12 m do centro, espalhados > 18 m 8 s antes), perda de vantagens (mortes com mais vivos),
recuperação (abates com menos vivos), plant, pós-plant, retakes, rounds vencidos e rounds perdidos.
Filtros: jogador, equipe, mapa, lado, estratégia (Playbook), situação numérica, compra, compra adversária, resultado,
intervalo (s). Normalização: por round, por minuto observado (jogador × tempo) ou total. Comparação lado a lado A × B
com escala comum ou própria. Sempre mostra rounds, partidas, pontos e tempo observado; abaixo de 8 rounds avisa
"amostra pequena". Posições do adversário = visão de espectador (aviso na tela).

## 4. Padrões do adversário e previsibilidade (`app/igl/padroes.py`, tela Mapa › Padrões e previsibilidade)
Cada indicador: numerador / denominador / % / IC de Wilson 95% / partidas / rounds / evidências clicáveis (abrem o Replay).
- Distribuições iniciais por lado (zonas ocupadas aos 15/20/30/45 s), zonas ocupadas, finalizações por bombsite
  (geral, após vitória/derrota, por compra), ritmo (primeiro contato, plant, rotação), mudança de distribuição em relação
  ao round anterior, dependência de jogadores (aberturas), padrões individuais (zona mais frequente).
- Adversários agrupados por SteamID (3+ em comum = mesma equipe); "Todos os adversários" por padrão.
- **Rótulo automático só de amostra**: amostra pequena (n < 8), indício (n < 20), tendência observada (n ≥ 20).
  "Confirmado" e "descartado" só por classificação manual (`<dados>/padroes/classificacao.json`).
- Previsibilidade do seu time: as mesmas medidas + repetição de estratégias do Playbook + **diversidade** =
  exp(entropia de Shannon) ÷ rounds (0 a 1; leitura: muito repetitivo < 0,25 ≤ repetitivo < 0,5 ≤ variado < 0,8 ≤
  muito variado), por lado + repetição × desempenho (vitórias com a distribuição mais usada × demais, com IC).
- **"Como o adversário enxergaria nosso time?"**: só o que um adversário observa: local dos plants, onde nossos
  jogadores morreram e de onde mataram (killfeed + posição do confronto), primeiro contato, armas vistas. Nossas
  posições fora dos confrontos não entram.

## 5. Ritmo e sincronização (`app/igl/ritmo.py`, tela Mapa › Ritmo e sincronização)
Por round: primeiro contato (primeiro acerto entre os times, precisão 0,01 s), primeiro abate, primeira morte, primeiro
reagrupamento, primeira ação coletiva (3+ correndo > 3,5 m/s depois do primeiro contato), plant, intervalo dentro de
uma ação (abates do time a < 6 s), intervalo entre grupos, tempo perdido ao mudar de bombsite, mudanças de velocidade.
Gráfico de intensidade coletiva (velocidade média dos vivos a cada 0,5 s) com marcas dos eventos.
**Cinco categorias** (muito rápido … muito lento) relativas à amostra do mesmo mapa e lado (e contexto filtrado), pelos
quantis configuráveis (10/35/65/90 por padrão); menos de 10 rounds = "amostra insuficiente". Nenhum limite universal.

## 6. IGL Academy 2.0 (`app/igl/academy2.py`, `web/igl_academy*.js`)
- **Modalidades**: treinar dificuldades (situações que você marcou como "mudaria/preciso estudar"), revisar decisões,
  vantagens desperdiçadas (mais vivos no corte), recuperar desvantagens, relógio, economia, pós-plant, retake, memória
  tática, leitura de mapa, decisão rápida (5 s), análise profunda (sem tempo), desafio aleatório, round completo guiado.
  Filtros: situação no corte (incluindo "5x4 conquistado durante o round"), mapa, resultado.
- **Resultado**: "cego" mistura vencidos e perdidos (padrão). "Só vencidos"/"só perdidos" revela o desfecho: a tentativa
  fica marcada e o painel conta essas tentativas à parte.
- **Seleção**: ALEATÓRIO (qualquer segundo elegível pelo passado; padrão), EVENTO (2,5 s antes de pontos de decisão,
  com variação), MISTO (sorteia a cada escolha). O método fica gravado e só aparece depois da resposta. Primeiro sorteia o
  round, depois o corte. Alternativas contextuais desde a consolidação (ver IGL_ACADEMY_UI.md §10b).
  Medição nas 10 partidas reais (201 rounds): probabilidade de haver abate nos 5 s seguintes ao corte = 0,407 em qualquer
  segundo elegível; **0,407 no aleatório** (sem pista); 0,430 no misto; 0,692 no evento (o evento por si só sugere que algo
  vai acontecer — por isso o aleatório é o padrão).
- **Confiança** 20/40/60/80/100% ou pular, gravada com a resposta antes da revelação. Matriz de calibração indisponível
  enquanto não houver avaliação validada; evolução da confiança por semana.
- **Reflexão estruturada** depois da revelação: decisão, justificativa original, confiança, tempo de resposta,
  informação disponível, o observado e o resultado; manteria / mudaria parcialmente / mudaria completamente / preciso
  estudar; o que percebi / deixei de perceber / aprendi / farei diferente. A resposta original nunca muda (reflexões
  anteriores ficam guardadas). Biblioteca de aprendizados com filtro.
- **Revisão espaçada** 1/3/7/14/30/60 dias (inclusão manual ou "preciso estudar"); revisar avança o intervalo; refletir
  "mudaria" numa revisão volta ao primeiro. Tipos separados: primeira tentativa, inédita, revisão, semelhante
  (situação parecida com as que estão em revisão, round diferente). Revisões não contam como progresso estratégico.
- **Memória tática / leitura de mapa**: 5/10/15/20/30 s de replay pela visão do time, depois o mapa some. Perguntas:
  vivos, relógio, placar, compra (se conhecida), posição de cada companheiro (clicando no radar), C4 (TR), região do
  último contato, regiões com informação. Só entra o que esteve na tela. Indicadores determinísticos: espacial (até 8 m;
  erro médio), temporal (até 5 s), atenção (último contato, C4, regiões com informação — Jaccard ≥ 50%), retenção (vivos,
  placar, compra), prioridades (itens críticos: vivos, relógio, C4). Medem memória, não decisão.
- **Round completo guiado**: pontos numa grade que não depende do futuro (começa entre 12 e 20 s, a cada 18–25 s,
  enquanto o corte for elegível pelo passado; o total não é mostrado). Cada resposta é gravada sem revelar nada; o round
  segue os eventos reais até o próximo ponto; no fim, a linha do tempo: decisão, confiança e tempo em cada ponto × o
  que o time fez e os eventos entre os pontos. Nenhuma decisão é simulada.
- **Painel de evolução**: totais, sessões, tempo de treino, resposta média, favoritos, revisados, confiança média,
  decisões mudadas após reflexão, mais e menos treinadas, retenção objetiva (memória), memória ao longo do tempo,
  revisões pendentes. Rating "Em calibração"; nenhuma nota.

## 7. Playbook × Execs e táticas × Replay
Uma biblioteca só (o Playbook da Central estratégica):
- Execs e táticas › seção **"Playbook do time (IGL)"**: as mesmas estratégias, com estatísticas, abrir no Playbook,
  criar variação, nova estratégia, Replay do último round associado. Os estudos prontos e o Livro continuam iguais.
- Replay › bloco **"Playbook e Academy (IGL)"**: associar o round a uma estratégia (com nota), abrir a estratégia,
  plano × execução deste round, criar variação, histórico de resultados, salvar o instante como exercício do Academy
  (marcado "resultado conhecido", porque foi escolhido assistindo).
- Academy › Reflexão: vincular o exercício a uma estratégia.

## 8. Investigação dos dados temporais e espaciais
| Dado | Hoje | Observação |
|---|---|---|
| Tick | usado na análise (64/s) e descartado; eventos gravados em segundos com 0,01 s; posições a cada 0,25 s | os efeitos de granada já calculam em ticks |
| Tempo abaixo de 1 s | eventos 0,01 s; posição/mira/vida 0,25 s; estado do jogador só quando muda | a tela nunca mostra mais precisão que isso |
| Z (altura) | **gravado nas demos processadas a partir da 0.1.46** (índice 9 opcional dos quadros, unidades do jogo); demos antigas continuam sem | andares pela separação oficial do radar (Nuke −495, Train −50, Vertigo 11700); ver §11 |
| ID permanente nos eventos | eventos e quadros por nome/índice do replay; identidade resolvida pelo elenco (SteamID) | migração do núcleo para SteamID segue pendente |
| Visibilidade | intervalos em que cada adversário era visto pelo time (neblina) | sem linha de visão por geometria |

**Para demos novas** (proposta, não implementada nesta rodada): gravar Z a cada 0,25 s (+4 bytes por amostra), tick do
evento ao lado do segundo, SteamID no evento. Partidas antigas continuam funcionando com os campos atuais (nada é
reprocessado); a reanálise seletiva de uma partida já existe pelo Início e passaria a preencher os campos novos.

## 9. Caso reproduzível — Partida #10, Mirage, round 9, CT, relógio 1:27 (t = 28 s)
- Academy no corte: 5 x 4, placar 5-3, compra full; Adversário 3 com última posição vista, os outros sem informação.
- Controle de mapa, visão do time: 5 regiões ocupadas pela equipe (1 em controle efetivo), 7 observadas, 10
  potencialmente controladas, 11 anteriormente ocupadas, 19 sem informação, nenhuma ocupada pelo adversário.
- Espectador: as mesmas 5 + 3 ocupadas pelo adversário (Passagem L com 2, Torneira, Tapete) que o time não via.
- Antes (0.1.45): não havia estado por região nem diferença de perspectiva nessa tela; o Academy mostrava a mesma
  situação no corte (sem mudança: os campos do corte não foram alterados).

## 10. Limitações e dados indisponíveis
- Sem paredes/linha de visão, altura e alcance de visão: "observada" e "potencialmente controlada" são estimativas.
- Regiões propostas são geométricas: corrija no editor. Nuke/Vertigo/Train: andares se sobrepõem no mapa de calor.
- Padrões de adversário com 1 partida por equipe (matchmaking) ficam quase sempre em "amostra pequena".
- Decisões continuam sem avaliação de qualidade (sem rubrica validada): só a memória tem indicadores objetivos.

## 11. Motor espacial — rodada de consolidação (`app/igl/navegavel.py`)
Detalhes completos, limites e a investigação da malha de navegação: [`IGL_GEOMETRIA.md`](IGL_GEOMETRIA.md).
Revisão assistida das regiões (aprovar/corrigir/rejeitar/depois): `app/igl/validacao.py`, Mapa › Regiões ›
"Revisão assistida".
- **Dados reais disponíveis offline**: separação oficial de andares nos metadados de radar do jogo (`verticalsections`:
  Nuke, Train, Vertigo); altura gravada nas demos novas; posições observadas nas suas demos.
- **Não disponível**: a malha de navegação do jogo (.nav) não está nos dados do programa e não é baixada.
- **Células observadas** (grade de 8 px, por andar quando há altura; sem altura contam nos dois andares e ficam
  marcadas): evidência de onde jogadores estiveram — não é a malha de navegação.
- **Confiabilidade por região**: Validada (você) › Editada (você) › Proposta com evidência observada (≥ 20 posições e
  ≥ 15% da área) › Proposta com pouca evidência › Proposta sem evidência. Mirage (3 partidas): 41 com evidência, 11 com
  pouca. Nenhuma proposta automática vira base de avaliação definitiva.
- **Editor assistido** (Mapa › Regiões, painel da região): confiabilidade, andares, "Sugerir contorno pelas posições
  observadas" (envoltória das células, tracejado verde) e "Aplicar sugestão" (vai para o rascunho; você confere e salva;
  o nome personalizado é mantido). Rotas `navegavel/relatorio`, `navegavel/sugestao`, `navegavel/andares`.
- Testes: `test_espacial_nav.py` (andares oficiais, z opcional e demo antiga sem z, classificação respeita o usuário,
  relatório e sugestão não gravam regiões).
