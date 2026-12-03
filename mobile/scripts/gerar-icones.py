"""Gera os PNGs de ícone e splash do CombatePoint a partir da geometria do símbolo Tatame.

Uso (na pasta mobile/):  python3 scripts/gerar-icones.py
Precisa de Pillow. A geometria é a mesma de src/components/logo.tsx (grid 96).

- icon.png ............... 1024x1024, RGB sem transparência (App Store exige)
- android-icon-*.png ..... 1024x1024 (ícone adaptativo do Google Play). O símbolo
                           ocupa ~37% do quadro, dentro da zona segura de 66%.
- splash-icon.png ........ 1024x1024 transparente, só o símbolo, borda a borda do
                           grid 96. Em app.json, imageWidth = SPLASH_MARK_SIZE (120)
                           para casar com a abertura animada.
"""

from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "assets" / "images"
SS = 4  # supersampling para bordas suaves

BG = (7, 17, 19)  # #071113
BONE = (237, 230, 222)  # #EDE6DE
AMBER = (240, 179, 74)  # #F0B34A
WHITE = (255, 255, 255)

BARS = [(8, 8, 62, 22), (74, 8, 88, 62), (34, 74, 88, 88), (8, 34, 22, 88)]
POINT = (36, 36, 60, 60)
POINT_RADIUS = 3


def draw_mark(size, offset, scale, bar, point, bg=None):
    """Desenha o símbolo; `scale` em px por unidade do grid 96."""
    big = size * SS
    mode = "RGB" if bg else "RGBA"
    im = Image.new(mode, (big, big), bg if bg else (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    def box(r):
        return [
            (offset + r[0] * scale) * SS,
            (offset + r[1] * scale) * SS,
            (offset + r[2] * scale) * SS - 1,
            (offset + r[3] * scale) * SS - 1,
        ]

    for r in BARS:
        d.rectangle(box(r), fill=bar)
    d.rounded_rectangle(box(POINT), radius=POINT_RADIUS * scale * SS, fill=point)
    return im.resize((size, size), Image.LANCZOS)


def main():
    n = 1024
    # Ícone principal: mesmo enquadramento do icon.png atual (símbolo de 400 px).
    s = 400 / 80
    draw_mark(n, n / 2 - 48 * s, s, BONE, AMBER, bg=BG).save(OUT / "icon.png")

    # Adaptativo Android: símbolo com 37% do quadro (zona segura = círculo de 66%).
    s = (n * 0.371) / 80
    off = n / 2 - 48 * s
    draw_mark(n, off, s, BONE, AMBER).save(OUT / "android-icon-foreground.png")
    draw_mark(n, off, s, WHITE, WHITE).save(OUT / "android-icon-monochrome.png")
    Image.new("RGB", (n, n), BG).save(OUT / "android-icon-background.png")

    # Splash: o grid 96 inteiro ocupa o quadro, igual ao <TatameMark size={120}>.
    draw_mark(n, 0, n / 96, BONE, AMBER).save(OUT / "splash-icon.png")


if __name__ == "__main__":
    main()
