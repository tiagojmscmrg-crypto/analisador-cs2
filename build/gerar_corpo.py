"""Gera as imagens do mapa do corpo (aba Mira) a partir dos contornos de frente dos agentes CT e TR.

corpo_<lado>_rot.png: cada parte do corpo num tom (valor/40 = 1 cabeça, 2 peito, 3 barriga, 4 braços, 5 pernas, 6 arma).
corpo_<lado>_linha.png: o contorno na cor do lado.
"""
import os
import numpy as np
from PIL import Image
from scipy import ndimage

AQUI = os.path.dirname(os.path.abspath(__file__))
COR = {'CT': (93, 156, 236), 'TR': (232, 150, 60)}
H = 400


def rotulo(n, x, y):  # coordenadas nos arquivos originais
    if n == 'CT':
        if x > 435 and y < 215:
            return 6
        if y < 150:
            return 1
        if x < 200 and 180 <= y <= 420:
            return 4
        if x > 480 and 300 <= y <= 480:
            return 4
    else:
        if y < 150:
            return 1
        if x < 200 and 220 <= y <= 400:
            return 4
        if x > 465 and 220 <= y <= 610:
            return 4
    if y < 450:
        return 2
    if y < 730:
        return 3
    return 5


for n in COR:
    im = Image.open(os.path.join(AQUI, 'contornos', f'{n}-Front.png')).convert('RGBA')
    al = np.array(im)[:, :, 3]
    fill = ndimage.binary_fill_holes(ndimage.binary_dilation(al > 40, iterations=3))
    h, w = fill.shape
    ys, xs = np.mgrid[0:h, 0:w]
    lab = np.where(fill, np.vectorize(lambda x, y: rotulo(n, x, y))(xs, ys), 0).astype(np.uint8)
    W = round(w * H / h)
    Image.fromarray(lab * 40).resize((W, H), Image.NEAREST).save(os.path.join(AQUI, 'corpo', f'corpo_{n}_rot.png'), optimize=True)
    o = np.zeros((h, w, 4), np.uint8)
    o[..., :3] = COR[n]
    o[..., 3] = al
    Image.fromarray(o).resize((W, H), Image.LANCZOS).save(os.path.join(AQUI, 'corpo', f'corpo_{n}_linha.png'), optimize=True)
