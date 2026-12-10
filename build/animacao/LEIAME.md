# Animação de carregamento (neurônio)

`quadro_01.svg` é o ícone completo e `quadro_02` a `quadro_13` são os quadros-chave desenhados à mão: cada braço recolhe em etapas (cima 2–5, direita 6–8, baixo 9–10, esquerda 11–13).

Para gerar `web/carregando.svg` (com fundo) e `web/carregando_neuronio.svg` (sem fundo):

    python build/animacao/anim.py       # separa o braço que muda em cada grupo e o reamostra (partes.json)
    python build/animacao/svg_anim.py   # monta o SVG animado (SMIL): cada braço recolhe e volta, um de cada vez

O SVG fica vetorial, com cerca de 60 KB, e a transição entre os quadros-chave é suave (interpolação do contorno do braço).
