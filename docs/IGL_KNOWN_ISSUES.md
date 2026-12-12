# IGL — problemas conhecidos

1. **Troca marcada errada em `kills_all` (corrigido na 0.1.44).** A regra antiga conferia se o assassino já tinha morrido antes, e não depois; só 7 de 1483 mortes do perfil de teste saíam como troca. Com a regra correta são 235. Afetava as listas de trocas da tela de partida (`onda11.js`). Corrigido em `debrief.py` e, para partidas antigas, na leitura (`app/correcoes.py`), sem reanálise.
2. **Identidade por nome nos eventos.** Eventos de morte e do replay trazem o nome; o elenco (`placar`) liga nome→SteamID. Dois jogadores com o mesmo nome na partida ou troca de nome no meio geram aviso no modelo e podem distorcer a contagem daquela partida.
3. **Elenco diferente de 5×5** (desconexão, substituição): aviso no modelo; a contagem começa pelo tamanho real do elenco.
4. **Sobreposição com `estudo.situacoes`** (tela Estudar): duas implementações de vantagem numérica. Unificar numa etapa futura.
5. **Objetivos fixos** e **janela de troca fixa (5 s)**, ainda não editáveis.
6. **Bombsite pelo nome do lugar**: quando o lugar do plant não é A nem B no mapa de lugares, aparece o nome do lugar.
7. **Saves CT** são inferência (CT vivo no fim de round perdido com explosão), não intenção observada.
8. Não testado no aplicativo instalado no Windows.
