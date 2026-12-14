"""Озвучка англійського тексту голосом Kokoro → файл .m4a для сторінок завдань.

Запуск (Kokoro встановлено в ~/.local/share/kokoro-tts):
  ~/.local/share/kokoro-tts/.venv/bin/python tools/tts.py "Find the cat." test/audio/cat.m4a --voice bf_emma
  ~/.local/share/kokoro-tts/.venv/bin/python tools/tts.py --list farm/audio/words.txt --voice bf_emma

Формат списку: у кожному рядку «назва-файлу | текст», файли лягають поруч зі списком.
Голоси: af_heart (амер., жін.), bf_emma (брит., жін.), bm_george (брит., чол.) та інші з Kokoro.
"""
import argparse
import os
import subprocess
import sys
import tempfile
from pathlib import Path

import soundfile as sf
from kokoro_onnx import Kokoro

HOME = Path(os.path.expanduser("~/.local/share/kokoro-tts"))
MODEL = HOME / "kokoro-v1.0.onnx"
VOICES = HOME / "voices-v1.0.bin"


def lang_for(voice: str) -> str:
    return "en-gb" if voice[:1] == "b" else "en-us"


def synth(kokoro: Kokoro, text: str, out: Path, voice: str, speed: float) -> None:
    samples, rate = kokoro.create(text, voice=voice, speed=speed, lang=lang_for(voice))
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        wav = Path(tmp.name)
    try:
        sf.write(wav, samples, rate)
        # afconvert вбудований у macOS: AAC у контейнері m4a грає в усіх браузерах, зокрема на iPhone
        subprocess.run(["afconvert", "-f", "m4af", "-d", "aac", "-b", "64000", str(wav), str(out)], check=True)
    finally:
        wav.unlink(missing_ok=True)
    print(f"✓ {out}  ({len(samples) / rate:.1f} с, {voice})")


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("text", nargs="?", help="текст англійською")
    p.add_argument("out", nargs="?", help="куди зберегти .m4a")
    p.add_argument("--list", help="файл зі списком «назва | текст»")
    p.add_argument("--voice", default="bf_emma")
    p.add_argument("--speed", type=float, default=0.9, help="1.0 — звичайна швидкість, 0.9 — трохи повільніше")
    a = p.parse_args()

    kokoro = Kokoro(str(MODEL), str(VOICES))
    if a.list:
        src = Path(a.list)
        for line in src.read_text(encoding="utf-8").splitlines():
            if not line.strip() or line.lstrip().startswith("#"):
                continue
            name, _, text = line.partition("|")
            name = name.strip()
            if not name.endswith(".m4a"):
                name += ".m4a"
            synth(kokoro, text.strip(), src.parent / name, a.voice, a.speed)
    elif a.text and a.out:
        synth(kokoro, a.text, Path(a.out), a.voice, a.speed)
    else:
        p.print_help()
        sys.exit(1)


if __name__ == "__main__":
    main()
