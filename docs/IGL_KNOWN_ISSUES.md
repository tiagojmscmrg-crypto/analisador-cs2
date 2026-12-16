# IGL — problemas conhecidos

## Corrigidos na 0.1.45
1. **Jogador que sai no meio da partida.** O modelo começava todo round em 5x5; na partida #2 do perfil de teste um adversário saiu depois do round 8 e os rounds 9–22 eram 5x4. Agora os vivos iniciais vêm da presença no replay (IGL e Estudar).
2. **Duas regras de compra.** O Debrief (equipamento estimado pelos itens: eco/force/semi/full) e a Economia (equipamento do jogo: eco/force/full) classificavam diferente em 66 times-round. Agora há uma regra só, sobre os valores do jogo, e "half buy" separado de force pelo caixa.
3. **"Trocado" no kills_all** contava qualquer morte do matador (até por colega ou pelo mundo) e marcava todas as mortes que ele causou. Agora segue a regra única.
4. **Estudar** contava vítima desconhecida como morte do adversário e ignorava o estado inicial; agora usa a mesma contagem do IGL.

## Corrigidos depois da 0.1.45 (não publicado)
5. **Compra lida cedo demais**: a classificação usava o dinheiro 0,5 s depois do freeze; o tempo de compra vai até 20 s
   e 20% dos jogadores-round ainda mexem no dinheiro depois disso. Agora usa o fim do tempo de compra (47 de 402
   times-round mudaram de classe; 46 rounds ficam marcados como "compra incerta" e não entram em exercícios avaliados).
6. **"94%" da economia** comparava instantes diferentes (0,5 s × 1 s). No mesmo instante: 402 de 402.
7. **5x4 desde o início × conquistado**: o agregado agora diz isso no nome e abre os dois grupos.
8. **Backup** sem Playbook/configurações do IGL.

## Corrigidos nesta rodada (não publicado)
- Barra lateral passava da tela a 420 px (margem do HUD, seletor do Início, botões de Utilitárias, linhas do IGL).
- A 1366 px a visão geral do IGL estourava em duas colunas: vira uma coluna até 1500 px.
- Academy: tentativa antiga apontava para outra partida depois de mudanças no histórico (agora pela assinatura da demo).
- Exportar regiões falhava (campo `versao` duplicado).

## Corrigidos no refinamento do Academy (não publicado)
- Revisão anterior ao corte congelava cabeçalho, cartões, idade da informação e killfeed no instante da decisão.
- Relógio arredondado de jeitos diferentes no Replay (para cima) e no Academy/IGL/Playbook (mais próximo): 1:27 × 1:28.
- No modo cronometrado, o tempo continuava contando enquanto se digitava a justificativa.
- Revelação comparava a decisão com um plant 85 s depois.
- A 420 px a barra superior ficava por cima do conteúdo ao rolar; matriz numérica passava da largura a 360–390 px.

## Corrigidos na consolidação do Academy (não publicado)
- Relógio do exercício começava antes de o radar carregar; recarregar zerava o tempo; dava para mudar a escolha depois
  do limite. "8 s / 8,1 s / 8,2 s" das capturas anteriores eram do script de teste (limite 10 s), não erro.
- Alternativas redundantes ("Manter as posições" × "Manter o plano atual").
- Tabela da revelação estourava a coluna a 1920 px (corrigido antes da entrega).

## Corrigidos antes da publicação da 0.1.46 (rc da revisão final)
- O painel de abates mostrava só os 6 últimos (`slice(-6)`), sem nenhum aviso: na partida #10 R9 a 1:18 havia 7 abates
  e o abate de antes do corte (1:37, Aliado 5 → Adversário 2) sumia. O dado sempre esteve no servidor. Agora a lista é
  completa, em ordem, com separador "instante da decisão", rolagem quando não cabe, dica "role para ver os anteriores"
  e posição no abate mais recente. O teste visual antigo também tinha o limite de 6 embutido e foi corrigido.
- Celular: a descrição "Continuação histórica da demo, dentro do Academy" era cortada com reticências; agora quebra a
  linha (nenhum texto de instrução usa reticências).

## Corrigidos na consolidação final da 0.1.46
- Continuação histórica mostrava "Nenhum abate até aqui" com jogadores já eliminados (o killfeed era zerado ao entrar na
  continuação).
- Abas da revelação cortadas na borda direita no celular (Confiança).
- No celular, o relógio de um exercício com tempo podia começar antes de o usuário ajustar o mapa.

## Ainda abertos
1. **Placar de análises antigas**: em partidas analisadas antes da 0.1.34, quando o mesmo inimigo matou dois colegas, o "foi trocado" do placar pode estar no colega errado (o total está certo; o IGL e as listas usam a regra correta). Reanalisar o placar dessas partidas corrige (precisa da demo).
2. **Identidade por nome nos eventos** (ver roadmap). Nenhuma partida do perfil de teste tem nome ambíguo.
3. **Sem altura nas demos antigas**: em Nuke, Vertigo e Train distâncias (retake, lurker, plano × execução) são no plano. Demos processadas a partir da 0.1.46 gravam a altura; as telas ainda não usam a altura nas distâncias (só no motor espacial).
4. **Retake por aproximação**: um CT que já estava perto do bomb no plant conta como tentativa.
5. **Caixa lido 0,5 s depois do freeze**: compras feitas depois disso não entram (6% dos times-round diferem do estado do replay em mais de 150).
6. **KAST** com regra própria de troca.
7. Desconexão **no meio** do round não é acompanhada (a presença é por round inteiro).
8. Em 420 px a barra lateral do programa estoura a largura (já acontecia antes, inclusive no Início).
9. Academy: limites do isolamento local, pista de relevância da escolha automática e lista de rounds no modo
   manual (ver IGL_ACADEMY_34.md).
10. Não testado no aplicativo instalado no Windows (kit pronto em build/windows_teste_isolado/).
- Regiões propostas são geométricas e alguns nomes do radar se repetem (ex.: dois "Banco" na Mirage): valide no editor.
- Modo EVENTO do Academy tem pista intrínseca (corte antes de um ponto de decisão); o padrão é o ALEATÓRIO.
- Replay 2D migrado para o bloco de equipamento de `web/cs_jogador.js`; o editor tático do Playbook ainda desenha os próprios marcadores.
- Celular: a 360×740 e no Galaxy S23 a 6ª alternativa fica abaixo da dobra (5 visíveis); em paisagem 780×360, 4 visíveis. Todas alcançáveis com rolagem curta; com "Recolher" todas cabem.
- Rejeitar uma região na revisão não a tira de uso: continua valendo até ser corrigida ou excluída no editor.
- Player da continuação: passo de 0,5 s (resolução das posições é 0,25 s); sem interpolação.
- Coach: só regras determinísticas; sem rubrica, nenhuma conclusão sobre qual decisão era melhor.
