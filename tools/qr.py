"""Посилання й QR-коди на урок для класів + сторінка з усіма посиланнями.

  ~/.local/share/kokoro-tts/.venv/bin/python tools/qr.py happy-holidays/lesson-1.html 3-В 3-Г
  ~/.local/share/kokoro-tts/.venv/bin/python tools/qr.py --index      # лише перебудувати сторінку

Усе зберігається поза репозиторієм (він публічний), у «Готові уроки/QR-коди/»:
  <клас>/<тема>-<урок>.png  — QR-картинка
  links.json                — список усіх посилань (з нього будується сторінка)
  index.html                — сторінка: клас → тема → урок, копіювання, QR на весь екран
"""
import html
import json
import re
import sys
from datetime import date
from pathlib import Path

import segno

SITE = "https://kudlai-school.github.io/english-interactive/"
REPO = Path(__file__).resolve().parent.parent
OUT = REPO.parent / "QR-коди"
LINKS = OUT / "links.json"


def literal(text: str, key: str) -> str | None:
    m = re.search(key + r"""\s*:\s*(['"])(.+?)\1""", text)
    return m.group(2) if m else None


def names_of(page: str) -> tuple[str, str]:
    """Тема й назва уроку — з Lesson.create({ topic, task }) на сторінці."""
    path = REPO / page
    text = path.read_text(encoding="utf-8")
    task = literal(text, "task") or path.stem
    topic = literal(text, "topic")
    if not topic:  # topic: T.topic → беремо з topic.js теми
        shared = path.parent / "topic.js"
        if shared.is_file():
            topic = literal(shared.read_text(encoding="utf-8"), "topic")
    return topic or path.parent.name, task


def load_links() -> list[dict]:
    return json.loads(LINKS.read_text(encoding="utf-8")) if LINKS.is_file() else []


def natural(s: str) -> list:
    return [int(p) if p.isdigit() else p.lower() for p in re.split(r"(\d+)", s)]


def add(page: str, classes_wanted: list[str]) -> None:
    if not (REPO / page).is_file():
        sys.exit(f"Немає такої сторінки: {page}")
    classes = json.loads((REPO / "assets/classes.json").read_text(encoding="utf-8"))["classes"]
    code_of = {name: code for code, name in classes.items()}
    topic, task = names_of(page)
    links = load_links()

    for cls in classes_wanted:
        code = code_of.get(cls)
        if not code:
            print(f"✗ {cls}: немає коду. Додайте клас: python3 tools/codes.py add {cls}")
            continue
        url = f"{SITE}{page}?k={code}"
        rel = f"{cls}/{page.removesuffix('.html').replace('/', '-')}.png"
        (OUT / cls).mkdir(parents=True, exist_ok=True)
        segno.make(url, error="m").save(OUT / rel, scale=16, border=2, dark="#2B2340")

        old = next((l for l in links if l["class"] == cls and l["page"] == page), None)
        entry = {"class": cls, "page": page, "topic": topic, "task": task, "url": url, "qr": rel,
                 "added": old["added"] if old else date.today().isoformat()}
        if old:
            links[links.index(old)] = entry
        else:
            links.append(entry)
        print(f"{cls}: {url}\n     QR → {OUT / rel}")

    LINKS.write_text(json.dumps(links, ensure_ascii=False, indent=1), encoding="utf-8")
    build_index(links)


def build_index(links: list[dict]) -> None:
    # Порядок: класи за назвою («Тест» в кінці), теми — за датою першого уроку, уроки — за номером.
    first_added: dict[str, str] = {}
    for l in links:
        first_added[l["topic"]] = min(first_added.get(l["topic"], l["added"]), l["added"])
    classes = sorted({l["class"] for l in links}, key=lambda c: (c == "Тест", natural(c)))

    sections = []
    for cls in classes:
        mine = [l for l in links if l["class"] == cls]
        topics = sorted({l["topic"] for l in mine}, key=lambda t: (first_added[t], t))
        blocks = []
        for topic in topics:
            rows = sorted((l for l in mine if l["topic"] == topic), key=lambda l: natural(l["page"]))
            items = "".join(ROW.format(
                task=html.escape(l["task"]), url=html.escape(l["url"]), qr=html.escape(l["qr"]),
                cls=html.escape(cls), added=l["added"]) for l in rows)
            blocks.append(f'<div class="topic"><h3>{html.escape(topic)}</h3>{items}</div>')
        sections.append(f'<section class="cls" data-class="{html.escape(cls)}">'
                        f'<h2>{html.escape(cls)}</h2>{"".join(blocks)}</section>')

    chips = "".join(f'<button type="button" class="chip" data-class="{html.escape(c)}">{html.escape(c)}</button>'
                    for c in classes)
    page = PAGE.replace("{chips}", chips).replace("{sections}", "".join(sections) or
                                                   '<p class="empty">Ще немає жодного посилання.</p>')
    (OUT / "index.html").write_text(page, encoding="utf-8")
    print(f"Сторінка з посиланнями → {OUT / 'index.html'}")


ROW = """
<div class="row" data-search="{task} {url}">
  <button type="button" class="qr" data-qr="{qr}" data-title="{cls} · {task}" data-url="{url}" title="Показати на весь екран">
    <img src="{qr}" alt="QR-код" loading="lazy">
  </button>
  <div class="info">
    <div class="task">{task}</div>
    <a class="url" href="{url}" target="_blank" rel="noopener">{url}</a>
    <div class="added">додано {added}</div>
  </div>
  <button type="button" class="copy" data-url="{url}">Копіювати</button>
</div>"""

PAGE = """<!DOCTYPE html>
<html lang="uk">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Посилання й QR-коди</title>
<style>
  :root { --ink: #2B2340; --muted: #6E6585; --bg: #FFF7EC; --card: #fff; --line: #EFE6D6; --accent: #E8743B; --ok: #3E9C6E; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 16px/1.4 "Nunito", system-ui, -apple-system, sans-serif; color: var(--ink); background: var(--bg); }
  header { position: sticky; top: 0; z-index: 2; background: var(--bg); padding: 20px 24px 12px; border-bottom: 1px solid var(--line); }
  h1 { margin: 0 0 12px; font-size: 24px; }
  .tools { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  input[type=search] { flex: 1 1 220px; max-width: 360px; padding: 9px 14px; border: 2px solid var(--line); border-radius: 12px; font: inherit; background: #fff; }
  .chip { padding: 7px 14px; border: 2px solid var(--line); border-radius: 999px; background: #fff; font: inherit; font-weight: 700; cursor: pointer; color: var(--ink); }
  .chip.on { background: var(--ink); border-color: var(--ink); color: #fff; }
  main { padding: 8px 24px 48px; max-width: 980px; }
  .cls h2 { margin: 28px 0 8px; font-size: 22px; }
  .topic { background: var(--card); border: 1px solid var(--line); border-radius: 18px; padding: 6px 16px 10px; margin-bottom: 14px; }
  .topic h3 { margin: 10px 0 4px; font-size: 15px; color: var(--accent); text-transform: uppercase; letter-spacing: .03em; }
  .row { display: flex; align-items: center; gap: 16px; padding: 10px 0; border-top: 1px solid var(--line); }
  .topic h3 + .row { border-top: 0; }
  .qr { flex: none; width: 76px; height: 76px; padding: 4px; border: 2px solid var(--line); border-radius: 12px; background: #fff; cursor: zoom-in; }
  .qr img { width: 100%; height: 100%; image-rendering: pixelated; display: block; }
  .info { flex: 1; min-width: 0; }
  .task { font-weight: 800; font-size: 17px; }
  .url { display: block; color: var(--muted); font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .added { color: var(--muted); font-size: 12px; }
  .copy { flex: none; padding: 9px 16px; border: 0; border-radius: 12px; background: var(--accent); color: #fff; font: inherit; font-weight: 800; cursor: pointer; }
  .copy.done { background: var(--ok); }
  .hidden { display: none !important; }
  .empty { color: var(--muted); }
  #big { position: fixed; inset: 0; z-index: 9; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2vh; background: #fff; cursor: zoom-out; }
  #big img { width: min(82vh, 92vw); height: min(82vh, 92vw); image-rendering: pixelated; }
  #big .t { font-size: clamp(20px, 3.4vh, 40px); font-weight: 800; text-align: center; padding: 0 16px; }
  #big .h { color: var(--muted); font-size: 14px; }
  @media (max-width: 600px) { header, main { padding-left: 14px; padding-right: 14px; } .row { gap: 10px; } .qr { width: 60px; height: 60px; } }
</style>
</head>
<body>
<header>
  <h1>Посилання й QR-коди</h1>
  <div class="tools">
    <input type="search" id="q" placeholder="Пошук: урок, тема…">
    <button type="button" class="chip on" data-class="">Усі класи</button>{chips}
  </div>
</header>
<main>{sections}</main>
<div id="big" class="hidden" role="dialog" aria-label="QR-код"><img alt="QR-код"><div class="t"></div><div class="h">Натисни будь-де або Esc, щоб закрити</div></div>
<script>
  var cls = '', q = document.getElementById('q'), big = document.getElementById('big');
  function apply() {
    var words = q.value.trim().toLowerCase();
    document.querySelectorAll('.cls').forEach(function (s) {
      var shown = 0;
      s.querySelectorAll('.topic').forEach(function (t) {
        var n = 0;
        t.querySelectorAll('.row').forEach(function (r) {
          var hay = (r.dataset.search + ' ' + t.querySelector('h3').textContent).toLowerCase();
          var ok = !words || hay.indexOf(words) !== -1;
          r.classList.toggle('hidden', !ok); if (ok) n++;
        });
        t.classList.toggle('hidden', !n); shown += n;
      });
      s.classList.toggle('hidden', !shown || (cls && s.dataset.class !== cls));
    });
  }
  document.querySelectorAll('.chip').forEach(function (c) {
    c.addEventListener('click', function () {
      cls = c.dataset.class;
      document.querySelectorAll('.chip').forEach(function (x) { x.classList.toggle('on', x === c); });
      apply();
    });
  });
  q.addEventListener('input', apply);

  function copy(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    var a = document.createElement('textarea'); a.value = text; document.body.appendChild(a); a.select();
    document.execCommand('copy'); a.remove(); return Promise.resolve();
  }
  document.querySelectorAll('.copy').forEach(function (b) {
    b.addEventListener('click', function () {
      copy(b.dataset.url).then(function () {
        b.textContent = 'Скопійовано ✓'; b.classList.add('done');
        setTimeout(function () { b.textContent = 'Копіювати'; b.classList.remove('done'); }, 1600);
      });
    });
  });

  document.querySelectorAll('.qr').forEach(function (b) {
    b.addEventListener('click', function () {
      big.querySelector('img').src = b.dataset.qr;
      big.querySelector('.t').textContent = b.dataset.title;
      big.classList.remove('hidden');
    });
  });
  function close() { big.classList.add('hidden'); }
  big.addEventListener('click', close);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
</script>
</body>
</html>
"""


def main() -> None:
    args = sys.argv[1:]
    if args == ["--index"]:
        build_index(load_links())
        return
    if len(args) < 2:
        print(__doc__)
        sys.exit(1)
    add(args[0].strip("/"), args[1:])


if __name__ == "__main__":
    main()
