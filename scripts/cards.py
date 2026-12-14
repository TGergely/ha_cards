"""Card index tool.  cards.json is the single list of cards.

  python scripts/cards.py check    fail if a card lacks its file, doc, screenshot or README row, or dist/ha_cards.js is stale
  python scripts/cards.py readme   regenerate the card table in README.md
"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
START, END = "<!-- cards:start -->", "<!-- cards:end -->"


def cards():
    return json.loads((ROOT / "cards.json").read_text(encoding="utf8"))


def slug(title):
    """GitHub heading anchor: lower case, punctuation removed, spaces to hyphens."""
    return re.sub(r"\s", "-", re.sub(r"[^\w\s-]", "", title.lower()))


def table():
    """Clickable menu of card types, then one section per type with a preview of every card."""
    groups = {}
    for c in cards():
        groups.setdefault(c["category"], []).append(c)
    menu = " · ".join(f"**[{g}](#{slug(g)})**" for g in groups)
    out = [f"**Card types:** {menu}", ""]
    for g, items in groups.items():
        out += [f"### {g}", ""]
        for c in items:
            n = c["name"]
            out += [
                f"#### {c['title']}",
                "",
                f"{c['description']}. Card type: `custom:{n}`",
                "",
                f'<a href="docs/cards/{n}.md"><img src="{c["screenshot"]}" width="460" alt="{c["title"]}"></a>',
                "",
                f"[Options and examples](docs/cards/{n}.md)",
                "",
            ]
    return "\n".join(out).rstrip("\n")


def readme_text():
    text = (ROOT / "README.md").read_text(encoding="utf8")
    block = f"{START}\n{table()}\n{END}"
    return re.sub(re.escape(START) + r".*?" + re.escape(END), lambda _: block, text, flags=re.S)


def check():
    errors = []
    names = [c["name"] for c in cards()]
    for c in cards():
        n = c["name"]
        if not c.get("category"):
            errors.append(f"{n}: missing category in cards.json")
        for label, path in (("card file", SRC / "cards" / f"{n}.js"),
                            ("doc page", ROOT / "docs" / "cards" / f"{n}.md"),
                            ("screenshot", ROOT / c["screenshot"])):
            if not path.is_file():
                errors.append(f"{n}: missing {label} {path.relative_to(ROOT)}")
    for f in (SRC / "cards").glob("*.js"):
        if f.stem not in names:
            errors.append(f"{f.name}: card file not listed in cards.json")
    if (ROOT / "README.md").read_text(encoding="utf8") != readme_text():
        errors.append("README card table is out of date: run python scripts/cards.py readme")
    errors += check_translations(names)
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import build
    if not build.DIST.is_file() or build.DIST.read_text(encoding="utf8") != build.build_bundle():
        errors.append("dist/ha_cards.js is out of date: run python scripts/build.py")
    return errors


def check_translations(names):
    """Every language file must be valid JSON and have exactly the keys of en.json."""
    errors, tdir = [], SRC / "translations"
    try:
        en = json.loads((tdir / "en.json").read_text(encoding="utf8"))
    except (OSError, ValueError) as e:
        return [f"translations/en.json: {e}"]
    for n in names:
        if n not in en:
            errors.append(f"en.json: no strings for card {n}")
    for f in sorted(tdir.glob("*.json")):
        if f.stem == "en":
            continue
        try:
            data = json.loads(f.read_text(encoding="utf8"))
        except ValueError as e:
            errors.append(f"{f.name}: invalid JSON ({e})")
            continue
        for card, keys in en.items():
            have = data.get(card, {})
            for k in keys:
                if k not in have:
                    errors.append(f"{f.name}: missing {card}.{k}")
            for k in have:
                if k not in keys:
                    errors.append(f"{f.name}: unknown key {card}.{k}")
        for card in data:
            if card not in en:
                errors.append(f"{f.name}: unknown card {card}")
    return errors


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "readme":
        (ROOT / "README.md").write_text(readme_text(), encoding="utf8")
    elif cmd == "check":
        errs = check()
        print("\n".join(errs) or "OK")
        sys.exit(1 if errs else 0)
    else:
        print(__doc__)
        sys.exit(2)
