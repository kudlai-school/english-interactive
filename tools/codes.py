"""Коди класів у assets/classes.json.

  python3 tools/codes.py list                    — показати класи й коди
  python3 tools/codes.py add 1-А 1-Б             — додати класи (кожен отримує випадковий код)
  python3 tools/codes.py new-year 2027/2028      — щовересня: усім класам нові коди, старі посилання перестають працювати

Після зміни файл треба опублікувати на GitHub; таблиця підхопить нові коди за ~10 хвилин.
"""
import json
import secrets
import sys
from pathlib import Path

FILE = Path(__file__).resolve().parent.parent / "assets" / "classes.json"
ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"  # без 0/o, 1/l/i, щоб не плутати


def load():
    return json.loads(FILE.read_text(encoding="utf-8"))


def save(data):
    FILE.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def new_code(taken):
    while True:
        code = "".join(secrets.choice(ALPHABET) for _ in range(6))
        if code not in taken:
            return code


def show(data):
    print(f"Навчальний рік: {data.get('year', '?')}")
    for code, name in sorted(data["classes"].items(), key=lambda kv: kv[1]):
        print(f"  {name:<8} {code}")


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    cmd, args = sys.argv[1], sys.argv[2:]
    data = load()
    classes = data["classes"]

    if cmd == "list":
        show(data)
    elif cmd == "add":
        for name in args:
            if name in classes.values():
                print(f"= {name}: уже є")
                continue
            classes[new_code(classes)] = name
            print(f"+ {name}")
        save(data)
        show(data)
    elif cmd == "new-year":
        if not args:
            sys.exit("Вкажіть рік, напр.: new-year 2027/2028")
        names = sorted(set(classes.values()))
        fresh = {}
        for name in names:
            fresh[new_code(fresh)] = name
        data["year"], data["classes"] = args[0], fresh
        save(data)
        show(data)
    else:
        print(__doc__)
        sys.exit(1)


if __name__ == "__main__":
    main()
