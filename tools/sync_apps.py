"""Copy the FLL apps and their login server from the portfolio repo into this site.

    python tools/sync_apps.py [path-to-abhijit-portfolio]

The portfolio (abhijit-portfolio) stays the source of truth. Run this after changing the
apps there, then commit and push this repo. Pages land in apps/, the server in api/fll.py.
Both sites use the same Upstash Redis database, so accounts and saved work are shared.
"""
import pathlib
import re
import shutil
import sys

SITE = pathlib.Path(__file__).resolve().parent.parent
SRC = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else SITE.parent / "abhijit-portfolio")
APPS = SITE / "apps"

PAGES = ["game.html", "fll-projects.html", "fll-team.html", "fll-coach.html"]
FILES = ["style.css", "fll.css", "script.js", "favicon.svg", "game.js", "fll-missions.js",
         "fll-lab.js", "fll-projects.js", "fll-team.js", "fll-coach.js"]

NAV = ('<nav class="navbar">\n    <a href="/" target="_top" class="brand">Mechanical Masters #67741</a>\n'
       '    <div class="nav-links" id="navLinks"><a href="/" target="_top">TEAM SITE</a></div>\n  </nav>')
FOOTER = ('<footer class="site-footer">\n    <p>Mechanical Masters &bull; FIRST LEGO League team #67741 '
          '&bull; Greensboro, NC</p>\n  </footer>')


def page(text):
    text = re.sub(r'<nav class="navbar">.*?</nav>', NAV, text, count=1, flags=re.S)
    text = re.sub(r'<footer class="site-footer">.*?</footer>', FOOTER, text, count=1, flags=re.S)
    text = re.sub(r'<link rel="canonical"[^>]*>\s*', "", text)
    return text.replace('href="/favicon.svg"', 'href="favicon.svg"')


def main():
    if not (SRC / "api" / "fll.py").exists():
        sys.exit(f"Portfolio not found at {SRC}")
    if APPS.exists():
        shutil.rmtree(APPS)
    APPS.mkdir()
    for name in PAGES:
        (APPS / name).write_text(page((SRC / name).read_text(encoding="utf-8")), encoding="utf-8")
    for name in FILES:
        shutil.copy2(SRC / name, APPS / name)
    shutil.copytree(SRC / "pybricks", APPS / "pybricks", ignore=shutil.ignore_patterns("README.md"))

    coach = (APPS / "fll-coach.js").read_text(encoding="utf-8")
    (APPS / "fll-coach.js").write_text(
        coach.replace('location.origin + "/game.html#fll"', 'location.origin + "/apps/game.html#fll"'),
        encoding="utf-8")

    api = (SRC / "api" / "fll.py").read_text(encoding="utf-8")
    api = api.replace('TEAM_PAGE_URL = "https://www.abhijitvshinde.com/fll-team.html"',
                      'TEAM_PAGE_URL = "https://mechanicalmasters67741.com/team-hub.html"')
    (SITE / "api").mkdir(exist_ok=True)
    (SITE / "api" / "fll.py").write_text(api, encoding="utf-8")
    print(f"Copied apps from {SRC}")


if __name__ == "__main__":
    main()
