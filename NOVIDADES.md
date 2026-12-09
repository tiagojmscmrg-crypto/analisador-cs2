Condição de troca revista e posição desconhecida no replay.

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
