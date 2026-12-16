# IGL Academy — refinamento visual e funcional (modo imersivo)

Código posterior à 0.1.45, **não publicado**. Complementa `IGL_FASE4.md` e vale como base visual das próximas fases.

## 1. Modo imersivo
- Ao abrir um exercício (decisão, revisão, round completo, exercício salvo do Replay), a tela do exercício cobre o
  programa inteiro (`web/igl_academy_im.js`, `#ac-im`). Menus, filtros do IGL, barra superior, demos recentes e placares
  de partidas somem e ficam inertes (`inert`), sem pistas do resultado.
- Sai pelo botão **← Voltar** ou pela tecla **Esc**. A tentativa fica guardada (inclusive a alternativa já escolhida);
  a central de treino mostra "Exercício em andamento · Voltar ao exercício / Descartar".

## 2. Layout
CSS Grid com áreas: cabeçalho (72 px; 64 px abaixo de 1500 px de largura), painel esquerdo (`clamp(220px, 15vw, 300px)`),
radar (área central, quadrado por *container query*: `min(100cqw, 100cqh)`), painel direito (`clamp(320px, 20vw, 420px)`;
na revelação `clamp(360px, 25vw, 520px)`) e controles inferiores (60 px). O painel direito ocupa a altura toda, com a
confirmação fixa no rodapé dele.
Medido (viewport exato): radar de 906 px em 1920×1080; tudo o que é essencial dentro da janela em 1366×768, 1440×900,
1600×900, 2560×1440, 3440×1440 e com escala do Windows de 125% (1536×864 CSS) e 150% (1280×720 CSS).

## 3. Componentes compartilhados de jogador (`web/cs_jogador.js`)
**Perfis explícitos** (`CSJogador.PERFIS`): replay, academy_antes, academy_depois, playbook, compacta, mobile — cada um
diz se mostra equipamento, vida/posição do adversário e se é compacto. O componente não busca nada (sem fetch, sem
estado do Replay, sem armazenamento; conferido por `test_cs_jogador.py`). O **Replay 2D** passou a usar o bloco de
equipamento compartilhado (`CSJogador.equipamento`, mesmas classes `rp15-*`, mesma ordem de granadas do Replay):
conferido ícone a ícone nas 10 fichas da partida #10 R9 antes × depois (iguais). Playbook: cartão de função
(`CSJogador.funcao`); o editor tático ainda desenha os próprios marcadores no radar.

`CSJogador.aliado()` e `CSJogador.adversario()`: nome/rótulo, barra de vida, HP, armas (a que está em mãos acesa),
proteção, utilitárias, C4, kit, eliminado e destaque de "você", com os **ícones vetoriais do Replay** (`rpIcone`,
SVG oficiais; silhuetas enquanto carregam). Recebem só o que a tela pode mostrar: no Academy, rótulos anônimos e, do
adversário, apenas o conhecimento do time (visto agora / última posição vista com a idade / sem informação / eliminado).
Usados no Academy; o Replay continua com os próprios cartões (mesmos ícones e cores) — migrar o Replay e o Playbook
para estes componentes fica para a próxima fase visual.

## 4. Cabeçalho em forma de placar
CT e TR com o lado de cada equipe, jogadores vivos (barras), placar, relógio do round grande ao centro (vermelho quando é
o tempo da C4; azul claro quando se está revendo um quadro anterior), mapa e round, perspectiva, modalidade, progresso da
sessão e o **temporizador do exercício** num bloco amarelo separado ("Tempo para decidir" → "Decidido em 3,2 s").
Saiu do cabeçalho: "Dificuldade: Em calibração". Nunca mostra o resultado da partida.

## 5. Radar configurável (⚙ no cabeçalho; guardado neste PC)
Brilho, contraste, tamanho dos marcadores, tamanho dos textos, zoom (1–3×), centralização (mapa inteiro, em você, no
time), nomes das posições, idioma (português com os seus apelidos ou inglês oficial), usar seus apelidos, aliados,
adversários, direção dos aliados (mesma convenção do Replay), última posição vista e idade da informação. A arte do
radar não é alterada (só filtro de brilho/contraste por cima). Nada fora da perspectiva do exercício é desenhado.

## 6. Consistência temporal — investigação e regra
**O que estava errado.** Na revisão dos 5 s anteriores ao corte, só o radar mudava; o cabeçalho, os cartões, a lista de
adversários (última posição e idade) e o killfeed ficavam congelados no instante da decisão. Por isso a captura mostrava
cabeçalho 1:28, radar em 1:32 e "visto às 1:36, há 8,6 s" (a idade correta para o corte, não para o quadro).
**Duas regras de relógio diferentes.** O Replay 2D (e o HUD do jogo) arredonda os segundos restantes para **cima**;
o Academy, o IGL e o Playbook arredondavam para o mais próximo. Um corte com 87,6 s restantes aparecia 1:28 no Replay e
podia aparecer 1:28 ou 1:27 em outras telas. O relatório anterior citou 1:27 porque o controle de mapa usou t = 28,0 s
(87,0 s restantes); as capturas usavam um corte com ~87,6 s restantes (1:28).
**Regra única agora** (`academy._mm`, `analise._mmss`, `igl.js`, `igl_mapa.js`, `igl_playbook.js`): segundos restantes
arredondados para cima, como o Replay. Ex.: 87,6 s → 1:28; 87,0 s → 1:27; 0,2 s → 0:01. Depois do plant, o relógio é o
da C4 (40 s), também arredondado para cima. Os cálculos usam o tempo exato: eventos com 0,01 s, posições/mira/vida a
cada 0,25 s, estado do jogador quando muda. Idades da informação: uma casa decimal.
**Instante-alvo × instante atual.** O servidor manda o estado completo de cada quadro da revisão (posições, vida, vivos,
equipamento, abates até ali, conhecimento de cada adversário com a idade calculada no próprio quadro, relógio, C4),
sempre antes do corte. A tela usa o quadro atual em tudo; o cabeçalho diz "revendo · decisão em 1:28".
Tentativas antigas (só posições na revisão) mostram um aviso e mantêm os cartões do instante da decisão.
Testes: `test_consistencia_temporal_relogio_e_revisao` (regra do relógio, 10 quadros completos, abates/vivos/idade por
quadro, quadros idênticos com futuros diferentes) e a verificação automática da tela (cabeçalho, idade e killfeed
acompanham o quadro).

## 6b. Auditoria do temporizador (5 s × 8 s × 8,1 s × 8,2 s)
**De onde vinham os números.** O cartão "Decisão rápida" da central oferece 5 s. As capturas da rodada anterior foram
feitas por um script que criava o exercício pela API com `tempo_limite: 10`, esperava a revisão e apertava uma tecla
cerca de 8 s depois: daí "8 s restantes" na captura e "decidido em 8,1 s / 8,2 s" nos relatórios. Era configuração do
teste, não erro de conta.
**Problemas reais encontrados e corrigidos.** (1) O relógio começava ao montar a tela, antes de o radar carregar:
tempo de carregamento entrava no tempo de decisão. (2) Recarregar a página zerava o tempo. (3) Depois do limite ainda dava
para trocar a escolha.
**Regra agora.** O relógio começa quando dados, radar e alternativas estão prontos (a imagem do radar carregou, ou 4 s
no máximo): a tela avisa o servidor (`academy/pronto`), que guarda o instante e devolve o tempo já decorrido em
reaberturas. Até lá as alternativas e o confirmar ficam desativados e o relógio mostra "Preparando". A contagem na tela
usa `performance.now()` (monotônico); o servidor usa o relógio do sistema só para sobreviver a recarregar/fechar.
Cada escolha vai ao servidor (`academy/escolha`). No modo cronometrado: a escolha existente no limite fica **travada**;
sem escolha até o limite, a primeira depois dele vale e trava (marcada "fora do tempo"). A justificativa pode ser
terminada depois. Sem limite, nada trava.
**Gravado separadamente** (`tempos` da tentativa; aparece em Decisão › Confiança): carregamento até ficar utilizável,
limite configurado, primeira escolha, última alteração, decisão definitiva (confirmar), tempo de justificativa,
número de alterações, alterações bloqueadas depois do limite, tempo com a janela fora de foco, maior travamento da
tela, aberturas (recarregar/voltar).
**Testes.** `test_academy_tempo.py` (relógio simulado): carregamento lento não conta; recarregar continua; mudar antes
do limite, no limite exato e depois (bloqueada); sem escolha → primeira depois do limite; sem limite. 
`test_academy_tempo_tela.py` (navegador): escolher, mudar, Esc, voltar, passar do limite, tentar mudar, recarregar,
justificar depois do limite, conferir os tempos gravados. Janela minimizada/troca de aba: o tempo continua e o período
oculto fica registrado; travamento: maior intervalo entre ticks registrado (não pausa a contagem).

## 6c. Preparação antes do relógio
Exercício com tempo (qualquer tela) e todo exercício no celular começam por "Preparar exercício": tempo disponível e
tamanho do mapa no celular (Compacto, Grande, Recolher), sem nada da situação (nem radar, nem cartões, nem relógio do
round — a tela nem monta esses elementos). "Começar" (ou Enter) libera; o relógio começa quando o mapa termina de
carregar. Recarregar ou voltar a um exercício já começado não repete a preparação (o servidor diz `iniciado`).

## 7. Painel de decisão
Pergunta (18 px), alternativas com atalho numérico, "Outra decisão", justificativa, confiança (20–100% ou pular),
confirmar e pular. **Tempo de decisão = até a primeira escolha**: no modo cronometrado o limite vale só para escolher;
a justificativa digitada depois não conta. Também ficam gravados o instante da última escolha e quantas vezes a escolha
mudou. Explicações longas foram para os ⓘ.

## 8. Revelação
**Desde a rodada de consolidação: quatro áreas**, cada uma com as suas seções (o conteúdo anterior foi mantido e
redistribuído; Favoritar continua à parte):
- **Decisão**: Minha decisão · Informações disponíveis · Confiança (com todos os tempos) · Justificativa (+ Linha do
  tempo no round guiado).
- **Execução real**: Consequências imediatas (tabela instante da decisão × fim de 5/10/20/40 s ou resultado histórico:
  relógio, vivos, situação numérica, C4, posições do time por zona, vida somada, utilitárias, adversários já vistos,
  eventos; lista de eventos do período; deslocamentos em 10 s) · Novas informações · Sequência histórica · Resultado.
- **Análise**: Evidências (▶ leva o player até o momento) · Alternativas (apresentadas e as não apresentadas, com o
  motivo) · Limitações · Comparações objetivas · Coach.
- **Aprendizado**: Reflexão estruturada · Anotações (texto livre) · Revisões (revisão espaçada) · Histórico de
  aprendizagem (reflexões anteriores e outras tentativas no mesmo round).
Nada na tabela atribui causa à sua escolha: a sequência é histórica e aconteceu igual qualquer que fosse a resposta.

**Killfeed na continuação (corrigido na 0.1.46 final).** A versão rc3 zerava a lista de abates ao entrar na
continuação ("Nenhum abate até aqui" com 2x1 no relógio). Agora o servidor manda o killfeed do round inteiro (antes e
depois do corte, visível a todos no jogo, por isso igual nas duas perspectivas) e cada quadro diz quantos abates já
tinham acontecido (mesma regra dos vivos: antes do instante do quadro). Avançar, voltar, repetir período, trocar de
perspectiva e reiniciar recalculam pelo quadro. Sem dados (tentativa antiga), a tela diz "Histórico de abates
indisponível neste instante". Teste de regressão: `test_continuacao_killfeed_acumulado_por_quadro` + tela.

**Lista de abates completa.** Sem limite de quantidade: todos os abates até o quadro, em ordem, os anteriores ao
corte em cinza e separados pela linha "instante da decisão" (só na continuação). Quando não cabe, a lista rola, ganha
a dica "role para ver os anteriores" e fica posicionada no mais recente (também ao abrir o painel no celular).

**Player da continuação (só depois da resposta).** "Assistir a continuação" carrega `academy2/continuacao`, que o
servidor recusa para tentativa aberta. Reproduzir/pausar, 0,25/0,5/1/2x, quadro a quadro, período (0–5, 5–10, 10–20,
20–40, 40+), repetir o período, voltar ao instante da decisão, marcas de abates/plant/informação na linha do tempo, e
visão do time (adversário só quando visto, última posição ou desconhecido) × visão do espectador (todas as posições).

Texto da rodada anterior, mantido como referência: Abas: Minha decisão · O que eu sabia · Consequências imediatas (10 s: eventos, vivos e deslocamento de cada aliado com
região/zona de origem e destino) · Novas informações (adversários vistos pela primeira vez depois do corte) · Sequência
histórica (Primeiros 5 s · 5–10 s · 10–20 s · 20–40 s · depois de 40 s · resultado, com vivos ao fim de cada período) ·
Alternativas · Evidências · Aprendizado (+ Linha do tempo no round completo). Fatos da demo marcados como **fato**.
**Horizonte de comparação**: uma ação registrada mais de 20 s depois do corte não é usada para comparar a decisão
(ex.: partida #10, Mirage, R9: corte em 1:28, plant em 0:03 → 85 s depois: "Sem comparação automática").

## 9. Central de treino
Indicadores reais (decisões, memória, revisões para hoje, confiança média, último treino); blocos compactos: Decisão
rápida, Análise profunda, Round completo, Revisar minhas partidas (partida/round, momento sugerido ou relógio,
revisões pendentes), Memória tática, Minha evolução, Favoritos (exercícios ★ e situações favoritas da matriz) e "Treino
personalizado" recolhido. Desafio profissional aparece só como "ainda não disponível". Roteiro e seções do documento
foram para a tela Status e próximas etapas.

## 10. Matriz de situações numéricas → Academy
Cada célula abre um menu: ver rounds, vitórias, derrotas, comparar (vitórias × derrotas lado a lado), ver só os que
começaram assim, criar treinamento (conquistado no round / desde o início / os dois — sempre cego), estudar situações
semelhantes (vantagem, desvantagem ou igualdade) e adicionar aos favoritos. Conquistado e desde o início continuam
separados (filtro `origem_situacao` na seleção). Aviso: em situações extremas, a taxa de vitória da célula já sugere o
desfecho provável.

## 10c. Coach (apresentação)
Seções: Resumo da situação · Informações disponíveis · Decisão registrada · Justificativa · Confiança · Evidências
observadas · O que mudou depois · Perguntas de reflexão · Aprendizado · Limitações. Frases em português simples; fatos
sem etiqueta, e "Calculado", "Leitura por regra", "Hipótese" e "Sugestão de estudo" marcados. "Ver detalhes técnicos"
mostra, em cada frase, o identificador, a origem (demo, resposta, servidor), o instante, o valor e a regra usada.

## 10d. Validação assistida das alternativas
Análise › Alternativas: cada alternativa pode ser marcada Adequada, Redundante ou Inadequada, com observação; dá para
sugerir uma alternativa que faltou. Fica em `academy/avaliacao_alternativas.json` (só acréscimo; vale a marcação mais
recente; entra no backup). A sua marcação não muda as regras nem vira validação estatística.

## 10b. Alternativas contextuais
As alternativas vêm só do estado no corte: lado, C4 (plantada, com aliado vivo), vivos, relógio, compra, utilitárias,
modalidade e estratégia registrada para o round no Playbook. Regras em `academy.alternativas` (TR antes/depois do plant,
CT antes/depois do plant). "Manter as posições" e "Seguir a estratégia registrada (nome)" não aparecem juntas: a segunda só
existe quando há estratégia associada. Ordem fixa por família; nenhuma é destacada; "Outra decisão" sempre. As não
apresentadas ficam gravadas com o motivo e só aparecem depois da resposta (Análise › Alternativas).

## 11. Telas estreitas
**Celular (0.1.46 final):** abas da revelação quebram em linhas (nada cortado nem escondido em rolagem lateral);
mapa compacto um pouco menor. Contagem real com tempo de 10 s: 360×740 → 5 de 6 alternativas visíveis; 390, 412 → 6
de 6; Galaxy S23 360×780 → 5 de 6; paisagem 780×360 → 4 de 6 e 844×390 → 5 de 6 (as demais com rolagem curta). Todas
alcançáveis acima do botão fixo, mesma altura, nenhuma desativada depois de começar.
**Celular (rodada de consolidação):** mapa compacto por padrão antes da resposta (≈ 58% da largura), com botões
Compacto / Grande / Recolher (guardado neste aparelho); alternativas e pergunta compactas; revisão em uma linha. Contagem
real a 360×740: 4 alternativas inteiras e a 5ª parcial acima do botão fixo; 390×844: 6 de 6. Rolando até o fim, nenhuma
alternativa, justificativa ou confiança fica coberta pelo botão fixo. O relógio só começa quando as alternativas estão
utilizáveis. Paisagem continua em duas colunas.

Menu hambúrguer (a barra lateral vira gaveta, com as demos recentes dentro dela), telas do IGL e filtros recolhidos em
dois botões, barra superior sem ficar por cima do conteúdo. No exercício: cabeçalho compacto, radar na largura toda,
controles da revisão logo abaixo, alternativas em seguida, painel do time recolhível e barra de confirmação fixa no
rodapé; paisagem com radar e respostas lado a lado. Validado em 360, 390, 768 e 844×390.

## 12. Tipografia
Título principal 24 px; títulos de seção 15–18 px; texto principal 14–16 px; secundário 13–14 px; mínimo 12 px (rótulos
técnicos em 11 px só em maiúsculas monoespaçadas). Monoespaçada só em números, relógios e rótulos técnicos. Contraste
dos textos secundários subiu (#AEB6BF / #9AA3AD sobre #101317). Fundo escuro, amarelo e cores das equipes mantidos.

## 13. Testes visuais (executados)
Script de capturas e verificações (viewport visível, não página inteira) em 12 tamanhos: overflow horizontal,
sobreposição das áreas, essenciais dentro da janela, elementos cortados no cabeçalho e nos controles, nomes reais e
palavras de resultado antes da resposta, demos recentes acessíveis durante o treino, relógio/idade/killfeed do quadro
na revisão, atalho numérico, Ctrl+Enter, Esc, menu da matriz dentro da tela, rolagem horizontal da página. Resultado:
nenhum problema nos 12 tamanhos (detalhes em IGL_TEST_RESULTS.md).
