"""Gera os PNG/SVG do Brand Kit do CombatePoint a partir dos vetores oficiais.

Fontes da verdade:
- Vetores: docs/brand/logos/*.svg (mesma geometria de mobile/src/components/logo.tsx)
- Ícone e splash do app: mobile/assets/images/icon.png e splash-icon.png (mobile/app.json)

Uso (na raiz do repositório):
    python brand-kit/gerar_brand_kit.py
Precisa de Pillow e de um Chrome/Chromium para rasterizar SVG
(variável CHROME, ou o Chromium do Playwright em %LOCALAPPDATA%/ms-playwright).
"""

import glob
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "brand-kit"
LOGOS = ROOT / "docs" / "brand" / "logos"
APP_IMG = ROOT / "mobile" / "assets" / "images"

BG = "#071113"
BONE = "#EDE6DE"
AMBER = "#F0B34A"
BARS = "M8 8H62V22H8Z M74 8H88V62H74Z M34 74H88V88H34Z M8 34H22V88H8Z"

# O símbolo ocupa 80 de 96 unidades (8 a 88). No avatar ele fica com 54% da largura:
# a ponta mais distante fica a 0,38 do lado, dentro do círculo de raio 0,5 do Gmail.
AVATAR_SYMBOL_RATIO = 0.54


def find_chrome() -> str:
    if os.environ.get("CHROME"):
        return os.environ["CHROME"]
    base = os.path.join(os.environ.get("LOCALAPPDATA", ""), "ms-playwright")
    found = sorted(glob.glob(os.path.join(base, "chromium-*", "chrome-win64", "chrome.exe")))
    if found:
        return found[-1]
    for name in ("chrome", "chromium", "google-chrome"):
        if shutil.which(name):
            return shutil.which(name)
    raise SystemExit("Chrome não encontrado: defina a variável CHROME")


def render_svg(svg: str, width: int, height: int, out: Path) -> None:
    """Rasteriza o SVG em `width`x`height` px, com fundo transparente."""
    page = (
        '<!DOCTYPE html><html><head><style>html,body{margin:0;background:transparent}'
        "svg{display:block;width:100vw;height:100vh}</style></head><body>"
        f"{svg}</body></html>"
    )
    with tempfile.TemporaryDirectory() as tmp:
        html_path = Path(tmp) / "page.html"
        html_path.write_text(page, encoding="utf-8")
        subprocess.run(
            [
                find_chrome(),
                "--headless",
                "--disable-gpu",
                "--hide-scrollbars",
                "--default-background-color=00000000",
                f"--window-size={width},{height}",
                f"--screenshot={out}",
                html_path.as_uri(),
            ],
            check=True,
            capture_output=True,
        )
    with Image.open(out) as im:
        assert im.size == (width, height), f"{out.name}: {im.size}"


def strip_svg(svg: str) -> str:
    """Conteúdo interno de um SVG (sem a tag <svg> e o <title>)."""
    inner = svg[svg.index(">") + 1 : svg.rindex("</svg>")]
    if "<title>" in inner:
        inner = inner[: inner.index("<title>")] + inner[inner.index("</title>") + 8 :]
    return inner


def avatar_svg() -> str:
    scale = 1024 * AVATAR_SYMBOL_RATIO / 80
    offset = 512 - 48 * scale
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" role="img" '
        'aria-label="CombatePoint"><title>CombatePoint</title>'
        f'<rect width="1024" height="1024" fill="{BG}"/>'
        f'<g transform="translate({offset:.2f} {offset:.2f}) scale({scale:.4f})">'
        f'<path fill="{BONE}" d="{BARS}"/>'
        f'<rect fill="{AMBER}" x="36" y="36" width="24" height="24" rx="3"/></g></svg>'
    )


def framed(svg_inner: str, vb_w: float, vb_h: float, pad_x: float, pad_y: float, bg: str | None):
    """Coloca um logo (viewBox vb_w x vb_h) com margem, opcionalmente sobre fundo."""
    w, h = vb_w + 2 * pad_x, vb_h + 2 * pad_y
    back = f'<rect width="{w}" height="{h}" fill="{bg}"/>' if bg else ""
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}">{back}'
        f'<g transform="translate({pad_x} {pad_y})">{svg_inner}</g></svg>'
    )


def main() -> None:
    OUT.mkdir(exist_ok=True)
    svg_dir = OUT / "svg"
    svg_dir.mkdir(exist_ok=True)
    for f in LOGOS.glob("*.svg"):
        shutil.copy2(f, svg_dir / f.name)

    # Avatar do Gmail
    avatar = avatar_svg()
    (OUT / "avatar-gmail.svg").write_text(avatar, encoding="utf-8")
    render_svg(avatar, 1024, 1024, OUT / "avatar-gmail-1024.png")
    with Image.open(OUT / "avatar-gmail-1024.png") as im:
        im.convert("RGB").save(OUT / "avatar-gmail-1024.png", optimize=True)
        im.convert("RGB").resize((512, 512), Image.LANCZOS).save(
            OUT / "avatar-gmail-512.png", optimize=True
        )

    # Logo horizontal (viewBox 482 x 96)
    horizontal = (LOGOS / "tatame-horizontal.svg").read_text(encoding="utf-8")
    shutil.copy2(LOGOS / "tatame-horizontal.svg", OUT / "logo-horizontal.svg")
    inner = strip_svg(horizontal)
    dark = framed(inner, 482, 96, 59, 52, BG)  # 600 x 200 -> 2400 x 800
    render_svg(dark, 2400, 800, OUT / "logo-horizontal-dark.png")
    transparent = framed(inner, 482, 96, 12, 12, None)  # 506 x 120 -> 2024 x 480
    render_svg(transparent, 2024, 480, OUT / "logo-horizontal-transparent.png")

    # Ícone do app: cópia byte a byte do asset oficial
    shutil.copy2(APP_IMG / "icon.png", OUT / "icon-app-1024.png")

    # Splash: como o expo-splash-screen desenha (fundo #071113, imagem com 120 dp de
    # largura), em 1284 x 2778 (iPhone 6,7", 3x -> 360 px).
    canvas = Image.new("RGB", (1284, 2778), BG)
    with Image.open(APP_IMG / "splash-icon.png") as icon:
        icon = icon.convert("RGBA").resize((360, 360), Image.LANCZOS)
        canvas.paste(icon, ((1284 - 360) // 2, (2778 - 360) // 2), icon)
    canvas.save(OUT / "splash-screen.png", optimize=True)
    print("Brand Kit gerado em", OUT)


if __name__ == "__main__":
    main()
