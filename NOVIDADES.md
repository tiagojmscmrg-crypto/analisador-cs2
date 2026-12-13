IGL Academy completo no modo imersivo, regiões do mapa revisáveis, backup do Playbook e números mais precisos.

- Novo IGL › Academy › Decisão rápida: um momento de uma demo sua é congelado e você vê só o que o seu time sabia. Os jogadores aparecem sem nome. Adversário visto agora, última posição vista com a idade, ou nada. Sem o resultado e sem nada que veio depois.
  - Você escolhe o que o time deve fazer (ou escreve outra decisão) e justifica. Dá para usar tempo de 5, 10, 15 ou 30 s ou tempo livre, e rever os 5 s anteriores ao corte.
  - Ao confirmar, a resposta fica gravada e aparece a sequência real, com o que o time fez, quem era quem e o botão para assistir no Replay a partir do corte.
  - Desafio automático ou partida e round escolhidos por você. Histórico, favoritos e reflexão depois de ver o que aconteceu.
  - Sem nota por enquanto: a comparação é só descritiva, e uma decisão diferente da demo não é tratada como erro.
- Meus dados › Exportar backup agora leva também o Playbook (com o histórico de versões e a lixeira), os rounds ligados às estratégias, as funções que você definiu, as configurações do IGL e o histórico do Academy. Na restauração há prévia e escolha nos conflitos; a gravação é tudo ou nada, com cópia do estado anterior. Vínculos de partidas que ainda não estão no PC voltam sozinhos quando a demo chega.
- Compra do time classificada no fim do tempo de compra (20 s depois do freeze), e não mais aos 0,5 s, quando muita gente ainda está comprando. Em 47 de 402 casos a classe mudou (a maioria de half buy para full buy). Quando as duas leituras discordam, a compra fica marcada como incerta.
- Indicadores como "Conversão de 5x4" deixam claro quando somam rounds que já começaram 5x4 (jogador que saiu) e abrem os dois grupos separados.
- Conferência das trocas evento a evento: todas as 237 trocas batem com uma implementação independente.
- IGL Academy no modo imersivo: tela cheia com placar, radar grande e os cartões do Replay. O tempo só começa quando o radar e as alternativas estão prontos; no modo com tempo, a escolha fica travada no limite (a justificativa pode ser terminada depois) e recarregar não zera o relógio.
- Depois de responder, a revelação fica em quatro áreas: Decisão, Execução real, Análise e Aprendizado. Uma tabela compara o instante da decisão com 5, 10, 20 e 40 s depois, e dá para assistir à continuação ali mesmo (velocidades, quadro a quadro, períodos, visão do time ou do espectador).
- Alternativas escolhidas pela situação (lado, C4, vivos, relógio, compra e estratégia ligada ao round), sem opções repetidas.
- Coach: um resumo que separa fatos, cálculos, interpretações e hipóteses, sempre dizendo de onde veio cada item. Sem nota.
- Regiões do mapa: confiabilidade de cada região, contorno sugerido pelas posições das suas demos e separação de andares em Nuke, Train e Vertigo. Demos novas passam a guardar a altura dos jogadores.
- No celular, o mapa do treino fica compacto (ou grande, ou recolhido) para as alternativas caberem na tela.
- Antes de um exercício com tempo (e sempre no celular) há uma preparação: você escolhe o tamanho do mapa sem ver nada da situação, e o relógio só começa quando toca em Começar.
- Na continuação histórica, o painel de abates acompanha o quadro mostrado (abates de antes e de depois do corte). Quando não há dados, a tela diz que o histórico está indisponível, em vez de dizer que não houve abates.
- Coach reorganizado: resumo, informações disponíveis, decisão, justificativa, confiança, evidências, o que mudou, perguntas e aprendizado. Referências técnicas ficam em "Ver detalhes técnicos".
- Validação assistida: em Mapa › Regiões, "Revisão assistida" mostra cada região com as posições observadas e o contorno sugerido, e você aprova, corrige, rejeita ou deixa para depois. No Academy, cada alternativa pode ser marcada como adequada, redundante ou inadequada, com observação, e dá para sugerir uma alternativa que faltou. Tudo fica neste PC, com histórico, e entra no backup.

Versão 0.1.45 — IGL: números mais confiáveis em todas as telas e o Playbook visual.

- Uma regra só para trocas, compras e vivos de cada lado, usada pela Central Estratégica, Debrief, Estudar, Economia e listas de trocas. A mesma partida mostra o mesmo número em qualquer tela.
- Jogador que sai, entra ou reconecta no meio da partida: cada round começa com quem estava de fato em jogo. Numa das partidas de teste um adversário saiu no round 8 e os rounds seguintes eram 5 contra 4 (antes contavam como 5 contra 5).
- Jogadores identificados pelo SteamID64. Nome repetido com contas diferentes fica marcado como ambíguo e não é misturado. Nova tela "Qualidade dos dados" mostra isso por partida.
- Trocas: janela configurável (1 a 7 s ou personalizada), trade kill e trade death separados, distribuição do tempo até a troca e uma tabela com o efeito de cada janela. Suicídio e team kill ficam fora. Quando o mesmo adversário mata dois colegas, a troca vinga a morte mais recente.
- Compra: uma classificação só, pelo equipamento e pelo dinheiro lidos do jogo, com half buy separado de force buy. Nova matriz econômica (sua compra × a do adversário) e a origem de cada valor econômico.
- Vantagens e desvantagens: primeira eliminação, conversão após +2 e +3, vantagem devolvida, recuperação da igualdade e tempos, com separação por lado, antes/depois do plant, compra, mapa e bombsite.
- Retake: taxa geral e taxa de retakes tentados, com abandonados (save), inconclusivos e eliminação total. Round perdido sem tentativa não conta mais como retake fracassado.
- Cada número traz o intervalo de confiança de 95%. Prioridades com amostra ainda não conclusiva aparecem como "indicativas".
- Configurações do IGL: janela de troca, objetivos, amostra mínima, critérios de retake, limites de compra, fases do round, jogador e equipe principal, mapas favoritos e apelidos de posições.
- Playbook (IGL › Biblioteca de estratégias):
  - criar, editar, duplicar, variação, favoritos, tags, histórico de versões, exportar/importar e lixeira;
  - modelos gerais (Default, Exec, Split, Fake, Retake…) e o primeiro playbook da Mirage (M01–M12 e MC01–MC08), só com a estrutura e a posição inicial vista nas suas demos.
- Editor tático no radar do próprio programa: cinco jogadores, trajetórias, setas, regiões, textos, utilitárias, etapas com relógio e animação, andares em Nuke/Vertigo/Train e responsabilidades de cada jogador.
- Ligue rounds às estratégias para ver usos, vitórias e taxa de cada uma, e compare o planejado com o que o time fez no round (trajetórias reais, distância por etapa, abrir no Replay).
- Funções dos jogadores: função observada (entry, AWPer, lurker, trader, support, anchor, rotator), a sua definição, pontos fortes e de melhoria e montagem da equipe. IGL e caller nunca são deduzidos automaticamente.
- Ainda pendente: integração com a aba Execs, Playbook no backup de "Meus dados" e testes no Windows instalado.

Versão 0.1.44 — IGL — Central estratégica (fases 1 e 2) e correção das trocas.

- Nova tela "IGL › Central estratégica" na barra lateral, para estudar o jogo do time e não só o seu. Filtros por mapa, lado (CT/TR), últimas 5/10/20 partidas e período.
- Visão geral: resultado, vantagem numérica, tempo, pontos fortes e até cinco prioridades de melhoria, ordenadas pelo impacto estimado (distância do objetivo × rounds envolvidos), com frequência, recorrência e facilidade de correção.
- Situações numéricas: grade 5×5 (vivos do seu time × do adversário) com quantos rounds chegaram a cada estado e quantos viraram vitória. Dá para ver o round inteiro, só antes ou só depois do plant. Também mostra conversão de 5x4, 5x3, 4x3 e 3x2 e recuperação de 4x5, 3x5 e 2x3.
- Tempo dos rounds: tempo médio até o plant, rounds TR perdidos por tempo, fase em que o time plantou, ritmo de rounds vencidos e perdidos e uma linha do tempo de cada round TR.
- Pós-plant e retake: conversão por bombsite e pela situação numérica no plant. Saves CT aparecem como "inferido".
- Economia (pistol, anti-eco, force, eco) e trades (mortes trocadas em até 5 s).
- Cada número diz de onde veio (observado, calculado ou inferido), a amostra, a confiança e, no "?", como foi calculado. "Ver evidências" lista os rounds; cada um abre no Replay 5 s antes do momento.
- Quando não há caso suficiente, o número aparece como indisponível, nunca como 0%. Controle de mapa, utilitárias do time, previsibilidade e adaptação ainda não são medidos e estão listados assim, com o motivo.
- Os objetivos (ex.: converter 70% dos 5x4) são experimentais, não médias de profissionais, e ainda não podem ser editados.
- Correção: a marcação de "troca" nas mortes da partida estava errada (exigia que o assassino já tivesse morrido antes) e quase nenhuma morte aparecia como trocada. Agora vale: o assassino do colega é morto em até 5 s por alguém do time. As listas de trocas passam a mostrar os casos de verdade. A correção vale também para as partidas já analisadas, sem reanálise.

Versão 0.1.43 — Replay reorganizado: cada controle no seu grupo.

- Topo do Replay em dois grupos: ações (Estudar ▾, Ferramentas ▾) e visão (Camadas ▾, Foco, ⛶ tela cheia).
- Camadas ficou só com o que muda o desenho do mapa: seguir você, enquadrar, tiros, distância p/ troca e a legenda. "Salvar lance" foi para Ferramentas, "Tela cheia" virou o botão ⛶ ao lado de Foco e "Pausar antes de morrer" fica junto de Voltar ao evento / Repetir trecho / Playlist.
- "← Voltar para…" (quando o replay foi aberto de outra tela) virou um botão pequeno no começo do cabeçalho, sem ocupar um painel inteiro.
- Cores dos cartões: o seu continua amarelo e os jogadores do lance selecionado ganham borda branca. A etiqueta "VOCÊ" não corta mais.
- Painel do lance mais enxuto: "Limpar seleção" virou um ✕ ao lado de "Lance selecionado". Saiu o "Salvar lance" repetido (o "+ Playlist" fica sob a linha do tempo). "Ver pelo colega" e "Ver pelo adversário" seguem o mesmo estilo, e os nomes ficaram iguais aos dos menus (Treinar decisão, Comparar lances).

Versão 0.1.42 — Replay mais limpo e janela sempre maximizada.

- O programa abre com a janela maximizada.
- As ferramentas do Replay ficam em dois menus ao lado de Camadas e Foco. "Estudar" reúne O que você faria?, Ver a dupla e Comparar lances. "Ferramentas" reúne Neblina de guerra (mostra "ligada" quando ativa), Gravar vídeo deste trecho, Salvar acerto sem kill e Atalhos do teclado.
- Saíram a barra de botões sobre o mapa e a linha de atalhos em cima do replay. O mapa ganhou essa altura.
- O aviso da neblina fica no canto do mapa.
- "Voltar para…" (quando o replay foi aberto de outra tela) virou um botão discreto, sem ocupar um painel inteiro.
- A barra superior não mostra mais o nome do arquivo .dem. Mapa e placar já estão no cabeçalho.

Versão 0.1.41 — Contagem de granadas mais direta.

- A tabela "Suas granadas nesta partida" passa a ter só "Lançadas" e o efeito. As colunas "Estouraram" e "Sem estouro" repetiam o mesmo número quase sempre, porque flash, HE, smoke e decoy estouram sempre que saem da mão.
- "Lançadas" agora conta de verdade o que saiu da sua mão, inclusive a granada que não estourou. Antes só entravam as que estouravam.
- Quando alguma não estoura, a própria linha diz o motivo: o round acabou antes, a molotov apagou numa smoke ativa por perto, a molotov estourou no ar (jogada alta ou longa demais) ou a demo terminou antes.
- Esta atualização refaz só a parte de granadas das partidas já analisadas, numa passada rápida.

Versão 0.1.40 — Nova animação de carregamento: o neurônio pulsa girando.

- Um braço de cada vez se estica enquanto os outros encolhem, girando entre cima, direita, baixo e esquerda, num ciclo de 2 s com transição suave. Foi feita a partir dos 4 quadros desenhados.
- Aparece na abertura do programa e em todos os avisos de espera, inclusive "Analisando…" durante a leitura das demos. É vetorial (SVG animado) e fica nítida em qualquer tamanho.

Versão 0.1.39 — Animação de carregamento vetorial, feita a partir dos quadros-chave desenhados.

- Cada braço do neurônio recolhe e volta, um de cada vez (cima, direita, baixo, esquerda), com transição suave entre os 13 quadros-chave. O núcleo e o ponto vermelho ficam parados.
- Agora é vetorial (SVG animado): fica nítida em qualquer tamanho, da tela de abertura ao ícone pequeno ao lado de "Carregando…", e o arquivo é menor que o GIF anterior.

Versão 0.1.38 — Animação de carregamento com o neurônio do ícone.

- Ao abrir o programa aparece uma tela com o neurônio animado e "Carregando suas partidas…" até os dados chegarem. A janela também abre escura, sem o clarão branco.
- Todo aviso de espera ("Carregando…", "Carregando a partida…", "Analisando 2 de 5", "Procurando demos…", "Aguardando demo") ganha o neurônio animado ao lado. Em painéis vazios ele aparece maior e centralizado. Some sozinho quando o conteúdo chega.
- Com a opção do Windows de reduzir animações ligada, aparece o ícone parado.

Versão 0.1.37 — Ícone novo: um neurônio com o núcleo em mira e o centro vermelho.

- Quatro dendritos ramificados, como um neurônio de verdade, saem de um núcleo em anel com o ponto vermelho no centro, como a mira.
- O ícone aparece no programa, no instalador, no atalho, na barra de tarefas e no topo da barra lateral.
- Em 16–32 px entra uma versão simplificada (cruz com o núcleo e o ponto vermelho), para continuar legível na barra de tarefas.
- Alguns atalhos do Windows guardam o ícone antigo em cache. Se ele continuar aparecendo, recrie o atalho ou reinicie o Windows Explorer.

Versão 0.1.36 — Ícone novo "Sinapse": a mira é o neurônio.

- Os quatro traços da mira são axônios que terminam em sinapses, em volta de um núcleo em anel. De longe lê como mira; de perto, como neurônio.
- O ícone aparece no programa, no instalador, na barra de tarefas e no atalho, e também como marca no topo da barra lateral.
- Em 16–32 px entra a versão simplificada (a cruz com o núcleo, sem as sinapses), para continuar legível na barra de tarefas.
- Alguns atalhos do Windows guardam o ícone antigo em cache. Se ele continuar aparecendo, recrie o atalho ou reinicie o Windows Explorer.

Versão 0.1.34 — Análise mais rápida e atualizações sem reanalisar tudo.

- A demo passa a ser lida uma vez só: todos os eventos (mortes, tiros, danos, cegueiras, granadas, rounds) saem de uma única passada, e as posições, a visão e o dinheiro de todos os jogadores ficam numa tabela consultada por todas as partes. Antes, cada parte relia o arquivo inteiro, cerca de 60 vezes por demo.
- Uma demo nova de ~200 MB leva cerca de 35 s em vez de cerca de 2 min. Os resultados são os mesmos, conferidos byte a byte nas demos de teste.
- Cada parte das telas de partida (placar, economia, granadas, mira, duelos, spray, trocas, visão) tem a própria versão. Uma atualização que muda uma parte refaz só ela, mantém o resto como estava e leva cerca de 10–20 s por partida, em vez de mais de 1 min. Atualizações só de visual não reanalisam nada.
- A fila analisa suas partidas mais recentes primeiro. As de profissionais ficam por último.
- A memória da demo lida é liberada ao terminar cada uma. Durante a análise o uso de memória sobe um pouco (cerca de 0,4 GB a mais no pico).
- Correção: no placar, quando o mesmo inimigo matava dois colegas seguidos e era abatido logo depois, quem recebia o "foi trocado" (e o KAST daquele round) dependia do acaso. Agora é sempre a morte mais recente. Por isso, esta atualização refaz só o placar das partidas já analisadas, uma passada rápida.

Versão 0.1.33 — Replay ajustado para janelas menores, escala do Windows e tela cheia.

- Com pouca largura (janela menor, escala de 125–150% ou barra lateral aberta), o painel de Lances, Coach e Estudo desce para baixo do replay e o mapa fica com a largura toda. Antes ele ficava espremido entre os cartões.
- "O que você faria?", "Ver a dupla" e "Comparar lances" ficam numa barra acima do mapa, sem cobrir o radar. O aviso da neblina vai para essa mesma barra.
- No mapa, a chance de vitória fica embaixo à esquerda e a ficha do lance embaixo à direita, menor, sem cobrir uma à outra.
- Neblina de guerra: os cartões dos adversários continuam na coluna com o nome e "fora da visão". Vida e armas só aparecem quando o seu time os vê.
- A curva de chance de vitória segue tracejada até o fim da linha do tempo depois que o round é decidido, em vez de parecer cortada.
- Ações sob a linha do tempo numa linha só ("Voltar ao evento", "Repetir trecho", "+ Playlist"). Na tela cheia, mapa, linha do tempo, ações e rounds cabem na altura da janela.
- Ao abrir o Replay, a linha de atalhos aparece inteira no topo, sem ficar cortada pela barra superior. O título repetido saiu.
- A barra lateral fica mais compacta em janelas baixas e cabe sem rolagem própria. Com pouca altura, as demos recentes encolhem ou somem; "todas as partidas" continua no rodapé da lista.

Versão 0.1.32 — Visual "HUD tático": barra lateral numerada, cabeçalho da partida e painéis retos.

- Navegação numa barra lateral fixa com as telas numeradas em quatro grupos (Início, Partida, Estudar, Táticas), as 6 demos mais recentes (um clique abre a partida) e o jogador com o acesso às configurações no rodapé.
- Barra superior com a demo aberta (arquivo e rounds), "Demo analisada" e a busca (Ctrl+K).
- Cabeçalho da partida nas telas de uma partida: os dois times com o lado em que começaram, resultado, placar em azul (CT) e laranja (TR), mapa, 1º tempo e data. No Replay ele dá lugar ao radar, porque a barra do replay já mostra mapa, placar e round.
- Fundo quase preto, painéis com cantos retos e marcas de canto, títulos em monoespaçada ("// PLACAR DA PARTIDA"), números e rótulos curtos em JetBrains Mono e texto em Space Grotesk (incluídas no programa; funcionam sem internet; licenças em web/fontes).
- Amarelo passa a ser a cor de ação e de seleção no lugar do rosa (botões principais, aba e round selecionados, linha do tempo, "Treinar decisão"), sempre com texto escuro. Cores de dados (time, vitória, derrota, compra) continuam as mesmas.
- O radar original continua, escurecido dentro da moldura para os jogadores se destacarem.
- Utilitárias: o resumo do topo (inimigos cegados, cegueira média, aliados cegados, dano, granadas perdidas) virou uma faixa de indicadores; "granadas perdidas ao morrer" era sempre marcada como ruim e agora compara com a média do time.
- Placar e tabelas largas: cabeçalhos quebram em duas linhas em vez de se sobrepor, e o placar usa toda a largura.

Versão 0.1.31 — Visual novo: cabeçalho compacto, cores e fonte unificadas, replay inteiro na tela.

- Os botões "Voltar para o cálculo" e "Comparar este momento (A/B)" não ficam mais presos sobre as outras telas: aparecem numa faixa no topo do Replay só quando o lance veio de um cálculo, e somem ao sair dele. "Voltar" devolve o foco ao cálculo aberto.
- Mira › "Sua mira nesta partida" voltou a ter cartões (rótulo, valor, comparação e explicação); o tempo até o 1º tiro usa os duelos medidos e diz quando não há dado. Os minigráficos de evolução ficaram menores e mostram o valor mais recente, a média, a escala e o período.
- Cabeçalho numa faixa só, fixa no topo: nome, abas, busca e o seletor de partida, que só aparece nas telas que ele controla.
- Replay: o radar se ajusta à altura da janela, com reprodução e linha do tempo à vista (testado em 1920×1080 e 1366×768 a 125%).
- Início: suas partidas na coluna principal e a jogada recomendada ao lado; foco da semana e metas logo abaixo.
- Placar: as duas equipes usam as mesmas colunas. Economia: quadrado e número de cada round na mesma coluna, com o intervalo (e os meios da prorrogação) marcando a coluna inteira e "V" nos rounds vencidos.
- Prancheta com ferramentas agrupadas e o quadro centrado e dimensionado pela altura; mapas de análise com no máximo 900 px.
- Paleta nova (CT em azul, TR em âmbar, rosa para ação e seleção), fonte Open Sans incluída no programa (funciona sem internet; licença em web/fontes), botões padronizados e foco visível no teclado.

Versão 0.1.30 — O que cada granada causou: flash e molotov mesmo sem kill e sem dano.

- Utilitárias › O que cada granada causou: abra uma granada e veja a ficha. Vale para os dois times; "Minhas granadas" é o atalho.
  - Flash: uma linha por adversário cegado, com a duração da cegueira e a leitura: cegou sem combate observado, combate durante a cegueira (quem, quanto dano, quanta cegueira restava; inclui o cego acertando seu colega), abate durante a cegueira, ou combate indeterminado quando falta a posição dele. Mostra também o primeiro contato depois do fim da cegueira (+X s, só com a mesma vítima e até 5 s), os colegas que entraram no lugar onde ele estava cego, os disparos dele (disparo não é combate), a assistência oficial do jogo em campo próprio e os colegas cegados pela mesma flash.
  - Duas flashes cegando a mesma pessoa ao mesmo tempo ficam marcadas; se o combate caiu no trecho em comum, a ficha avisa que o crédito é ambíguo.
  - Molotov e incendiária: duração do fogo (com fim antecipado quando uma smoke estoura ali e apaga), dano, e para cada adversário perto: vinha ou não, parou (com o tempo parado durante o fogo), recuou, foi por outra rota, atravessou durante ou depois, retomou. Quem já estava parado, em outro andar ou dentro do fogo fica à parte e não vira crédito. O grupo aparece como "2 de 3 interromperam o avanço"; "possível contenção de uma entrada em grupo" só com 2 ou mais interrompendo. Flash, morte de colega ou combate na mesma hora aparecem como fatores simultâneos.
  - Filtros por jogador, mapa, lado e região, seis atalhos (flash sem combate, combate na cegueira, contato depois, aliado atravessou, molotov sem dano com avanço interrompido, adversário atravessou o fogo) e "Como foi calculado?" com as unidades separadas: granadas, vítimas e tentativas de passagem.
  - Replay: abre pausado alguns segundos antes, com lançador, jogadores e área destacados, e uma barra de saltos (explosão, fim da cegueira, 1º dano, contato, travessia, início e fim do fogo, parada, retomada). "Voltar" mantém filtros e a ficha aberta.
  - "Treinar esta decisão" pergunta antes de mostrar ("Sua flash vai estourar. Seu colega já consegue cruzar?"). Flash sem kill com travessia ou molotov sem dano que segurou o avanço podem ir para "Acerto para repetir".
- Comparar A/B: na molotov, o 0,0 s é o início do fogo, com a 1ª travessia adversária e a aproximação de cada lado.
- As partidas já analisadas são completadas sozinhas com esses dados; até lá aparecem como "aguardando reanálise" e ficam fora das contas.

Versão 0.1.29 — Condição de troca revista e posição desconhecida no replay.

- "Condição de troca" agora exige três coisas, conferidas na demo: você a até 15 m do colega no plano, no mesmo andar (até 2,5 m de diferença de altura) e o jogo marcou o assassino como visto por você nos 5 s seguintes. Só esses casos entram no denominador da meta "Trocar o colega".
  - Perto no radar mas em outro andar (comum na Nuke) ou sem ver o assassino aparece à parte, com a distância e a altura, e não conta como erro.
  - Partidas ainda não reanalisadas mostram só a proximidade observada no plano e o que falta conferir (altura e visão); ficam fora da conta até a reanálise, que é automática.
  - "Morte sozinho" (nota e aba Mira) passa a ignorar colega em outro andar. Debrief, Rever decisão e a meta "colega perto" dizem "no plano" e avisam que altura e visão não foram conferidas.
  - Flashes: "morto cego" e "assistência oficial" mostram "X de Y flashes com o dado"; as de partidas aguardando reanálise não contam como zero.
- Replay: quando a demo não tem a posição de um jogador, o radar não desenha mais um ponto falso no canto; mostra um círculo tracejado com "?" na última posição conhecida, o cartão do jogador avisa "posição desconhecida" e a linha de distância para troca some nesse trecho.

Versão 0.1.28 — Backup dos seus dados, "Como foi calculado?" e A/B por marco.

- Configurações › Meus dados: "Exportar backup" guarda num arquivo metas, revisões (respostas e confiança), foco da semana, anotações, acertos, playlists (na ordem), recortes, nomes das posições, correções de táticas, comparações A/B e o resto do que você construiu. A chave da FACEIT, as pastas e as demos não vão no arquivo.
  - "Restaurar backup…" mostra uma prévia antes de mudar qualquer coisa: o que é novo, o que já existe e o que está diferente. O padrão é manter o que já está neste PC; numa anotação diferente do mesmo lance dá para manter as duas.
  - Restaurar o mesmo arquivo duas vezes não duplica nada. Se algo falhar no meio, nada muda, e antes de restaurar o programa guarda uma cópia do estado atual.
  - As partidas são ligadas pela própria demo, não pelo número da partida. Itens de partidas que ainda não estão neste PC aparecem como "Aguardando demo" e voltam sozinhos quando a partida é importada, de qualquer pasta.
- "Como foi calculado?" nas metas de troca, flash, colega perto e granada, na nota de 0 a 100, no tempo até o 1º tiro e o 1º dano e no ranking de jogadas: a regra, a base, quantas oportunidades contaram, o que ficou de fora e por quê, se é registro da demo, cálculo ou interpretação, e os rounds da conta (abrem pausados no instante; "Voltar para o cálculo" traz você de volta).
  - Trocas: separa colega perto, em condição estimada de troca e troca de fato. Na Nuke avisa que o andar não é conhecido.
  - Flashes: separa inimigo cegado, ainda cego no contato, morto cego e a assistência de flash oficial do jogo.
  - "Reação" agora se chama tempo estimado do contato ao 1º tiro, separado do tempo até o 1º dano.
- Replay › Comparar A/B por marco: o 0,0 s é um marco escolhido em cada lado (explosão de uma granada, entrada numa região, 1º tiro, 1º dano, plant ou 1º contato visual). Cada lado mostra também o relógio do round, avisa quando passa do começo ou do fim da gravação e nunca troca o evento sozinho.
  - Diferenças para treinar: da explosão à entrada, chegada do 2º jogador e cegueira restante no contato.
  - Inverter A/B, ver A ou B na tela estreita no mesmo instante e salvar a comparação para reabrir depois. A partir de um caso do "Como foi calculado?", o botão "Comparar este momento (A/B)" já abre com a flash do caso.
- As partidas já analisadas são completadas sozinhas com os dados novos das flashes (morto cego e assistência oficial).
- Corrigido: nomes de jogadores com "|" travavam as telas Leitura do adversário e Relógio.
