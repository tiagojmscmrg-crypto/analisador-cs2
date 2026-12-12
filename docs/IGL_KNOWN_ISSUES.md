# IGL — problemas conhecidos

## Corrigidos na 0.1.45
1. **Jogador que sai no meio da partida.** O modelo começava todo round em 5x5; na partida #2 do perfil de teste um adversário saiu depois do round 8 e os rounds 9–22 eram 5x4. Agora os vivos iniciais vêm da presença no replay (IGL e Estudar).
2. **Duas regras de compra.** O Debrief (equipamento estimado pelos itens: eco/force/semi/full) e a Economia (equipamento do jogo: eco/force/full) classificavam diferente em 66 times-round. Agora há uma regra só, sobre os valores do jogo, e "half buy" separado de force pelo caixa.
3. **"Trocado" no kills_all** contava qualquer morte do matador (até por colega ou pelo mundo) e marcava todas as mortes que ele causou. Agora segue a regra única.
4. **Estudar** contava vítima desconhecida como morte do adversário e ignorava o estado inicial; agora usa a mesma contagem do IGL.

## Ainda abertos
1. **Placar de análises antigas**: em partidas analisadas antes da 0.1.34, quando o mesmo inimigo matou dois colegas, o "foi trocado" do placar pode estar no colega errado (o total está certo; o IGL e as listas usam a regra correta). Reanalisar o placar dessas partidas corrige (precisa da demo).
2. **Identidade por nome nos eventos** (ver roadmap). Nenhuma partida do perfil de teste tem nome ambíguo.
3. **Sem altura nos quadros**: em Nuke, Vertigo e Train distâncias (retake, lurker, plano × execução) são no plano.
4. **Retake por aproximação**: um CT que já estava perto do bomb no plant conta como tentativa.
5. **Caixa lido 0,5 s depois do freeze**: compras feitas depois disso não entram (6% dos times-round diferem do estado do replay em mais de 150).
6. **KAST** com regra própria de troca.
7. **Backup** de "Meus dados" não inclui Playbook/configurações do IGL.
8. **Seção 34** da especificação não recebida por escrito (só a lista das 15 subseções).
9. Não testado no aplicativo instalado no Windows.
