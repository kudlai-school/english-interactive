"""Посилання й QR-код на завдання для класу.

  ~/.local/share/kokoro-tts/.venv/bin/python tools/qr.py farm/vocabulary-1.html 1-А 1-Б

Для кожного класу друкує посилання й зберігає QR-картинку (PNG) у папку «QR-коди»
поруч із репозиторієм: «Готові уроки/QR-коди/farm-vocabulary-1-1-А.png».
"""
import json
import sys
from pathlib import Path

import segno

SITE = "https://kudlai-school.github.io/english-interactive/"
REPO = Path(__file__).resolve().parent.parent
OUT = REPO.parent / "QR-коди"


def main() -> None:
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(1)
    page = sys.argv[1].strip("/")
    if not (REPO / page).is_file():
        sys.exit(f"Немає такої сторінки: {page}")
    classes = json.loads((REPO / "assets/classes.json").read_text(encoding="utf-8"))["classes"]
    code_of = {name: code for code, name in classes.items()}

    OUT.mkdir(exist_ok=True)
    for cls in sys.argv[2:]:
        code = code_of.get(cls)
        if not code:
            print(f"✗ {cls}: немає коду. Додайте клас: python3 tools/codes.py add {cls}")
            continue
        url = f"{SITE}{page}?k={code}"
        name = page.removesuffix(".html").replace("/", "-") + f"-{cls}.png"
        segno.make(url, error="m").save(OUT / name, scale=16, border=2, dark="#2B2340")
        print(f"{cls}: {url}\n     QR → {OUT / name}")


if __name__ == "__main__":
    main()
