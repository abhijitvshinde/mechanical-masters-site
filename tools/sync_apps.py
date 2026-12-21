"""Copy the FLL apps from the portfolio repo into this site (apps/).

    python tools/sync_apps.py [path-to-abhijit-portfolio]

The portfolio (abhijit-portfolio) stays the source of truth. Run this after changing the
apps there, then commit and push this repo. Pages land in apps/.
Logins: vercel.json forwards /api/fll to the portfolio's server, so the browser sees one site
and accounts and saved work are shared.
"""
import pathlib
import re
import shutil
import sys

SITE = pathlib.Path(__file__).resolve().parent.parent
SRC = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else SITE.parent / "abhijit-portfolio")
APPS = SITE / "apps"

PAGES = ["game.html", "fll-projects.html", "fll-team.html", "fll-coach.html", "fll-chat.html", "fll-forms.html", "fll-approve.html"]
FILES = ["style.css", "fll.css", "script.js", "favicon.svg", "game.js", "fll-missions.js",
         "fll-lab.js", "fll-projects.js", "fll-team.js", "fll-coach.js", "fll-chat.js", "fll-forms.js", "fll-approval.js",
         "chat-sw.js", "chat.webmanifest", "chat-icon-192.png", "chat-icon-512.png", "chat-badge-72.png"]

NAV = ('<nav class="navbar">\n    <a href="/" target="_top" class="brand">Mechanical Masters #67741</a>\n'
       '    <div class="nav-links" id="navLinks"><a href="/team-hub.html" target="_top">← TEAM</a></div>\n  </nav>')
# Added to fll.css on this site only (the portfolio has a menu button, these pages don't).
TEAM_CSS = '''
/* Team tools: the "← TEAM" link stays visible on phones too (there is no menu button) */
.navbar #navLinks{position:static;display:flex;flex-direction:row;width:auto;padding:0;background:none;border:0;border-radius:0}
.navbar #navLinks a{white-space:nowrap}
'''
# Team-site colour theme: the apps come from the portfolio (near-black, blue/purple, Inter).
# On this site they take the home page's look (navy, lime/amber, Outfit). Only stylesheets and
# page <style> blocks are recoloured, never scripts, so task-area and game colours stay distinct.
THEME_SWAPS = [
    ("#38bdf8", "#a6e22e"), ("#7dd3fc", "#c8ef7d"), ("#0ea5e9", "#8cc21f"), ("#60a5fa", "#a6e22e"),
    ("#3b82f6", "#a6e22e"), ("#2563eb", "#6c9a1c"),
    ("#8b5cf6", "#ffc94a"), ("#a78bfa", "#ffd77a"), ("#c4b5fd", "#ffe3a3"), ("#7c3aed", "#e0a92a"),
    ("56,189,248", "166,226,46"), ("56, 189, 248", "166, 226, 46"),
    ("139,92,246", "255,201,74"), ("139, 92, 246", "255, 201, 74"),
    ("167,139,250", "255,215,122"), ("37,99,235", "108,154,28"),
    ("#05070f", "#071a2c"), ("#0c1220", "#0e2c45"), ("#111827", "#123a55"), ("#0b1222", "#0e2c45"),
    ("#070b16", "#0b2238"), ("rgba(2,6,23,", "rgba(7,26,44,"), ("rgba(12,18,32,", "rgba(14,44,69,"),
    ("family=Inter:", "family=Outfit:"), ("font-family:Inter", "font-family:Outfit"), ("font-family: Inter", "font-family: Outfit"),
]
THEME_CSS = '''
/* Team site look (same as the home page): navy with a faint grid, no blue/purple glows */
body{background:#071a2c;background-image:linear-gradient(rgba(255,255,255,.025) 1px,transparent 1px),
  linear-gradient(90deg,rgba(255,255,255,.025) 1px,transparent 1px);background-size:40px 40px;font-family:Outfit,system-ui,sans-serif}
.noise,.glow{display:none}
'''


def recolor(text):
    for old, new in THEME_SWAPS:
        text = re.sub(re.escape(old), new, text, flags=re.I)
    return text


def recolor_html(text):
    # only inside <style> blocks and the font link, not inline scripts
    text = re.sub(r"(<style[^>]*>)(.*?)(</style>)", lambda m: m.group(1) + recolor(m.group(2)) + m.group(3), text, flags=re.S)
    return re.sub(r'(<link[^>]+fonts\.googleapis\.com[^>]+>)', lambda m: recolor(m.group(1)), text)


FOOTER = ('<footer class="site-footer">\n    <p>Mechanical Masters &bull; FIRST LEGO League team #67741 '
          '&bull; Greensboro, NC</p>\n  </footer>')


# Every app page belongs to the one installable "Mechanical Masters" app (/app.webmanifest, /sw.js).
APP_HEAD = ('<link rel="manifest" href="/app.webmanifest">\n  <meta name="theme-color" content="#071a2c">\n'
            '  <link rel="apple-touch-icon" href="/assets/app/apple-touch-icon.png">\n'
            '  <meta name="apple-mobile-web-app-capable" content="yes">\n  <meta name="mobile-web-app-capable" content="yes">\n'
            '  <meta name="apple-mobile-web-app-title" content="Mech Masters">\n'
            '  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">\n'
            # Team-site apps are working tools: use the screen width (the portfolio caps it at 1180px).
            '  <style>main.section{width:calc(100% - 40px);max-width:1800px}'
            '@media(max-width:700px){main.section{width:calc(100% - 24px)}}</style>\n')
# Registers the site-wide worker; removes the old chat-only worker (/apps/ scope) so chat
# notifications arrive once, from the app.
APP_SCRIPT = ("<script>(function(){var s=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;"
              "if(s){document.querySelectorAll('a.brand').forEach(function(a){a.href='/app.html'})}"
              "if('serviceWorker' in navigator){navigator.serviceWorker.register('/sw.js').catch(function(){});"
              "navigator.serviceWorker.getRegistrations().then(function(rs){rs.forEach(function(r){"
              "if(/\\/apps\\/$/.test(r.scope))r.unregister()})})}})();</script>\n"
              '<script src="/app-nav.js?v=1"></script>\n')


def page(text):
    # drop any page-specific app tags (the chat had its own), then join the site app
    text = re.sub(r'\s*<link rel="manifest"[^>]*>', "", text)
    text = re.sub(r'\s*<link rel="apple-touch-icon"[^>]*>', "", text)
    text = re.sub(r'\s*<meta name="(apple-mobile-web-app-[a-z-]+|mobile-web-app-capable|theme-color)"[^>]*>', "", text)
    text = text.replace("</head>", "  " + APP_HEAD + "</head>", 1)
    text = text.replace("</body>", APP_SCRIPT + "</body>", 1)
    text = re.sub(r'<nav class="navbar">.*?</nav>', NAV, text, count=1, flags=re.S)
    text = re.sub(r'<footer class="site-footer">.*?</footer>', FOOTER, text, count=1, flags=re.S)
    text = re.sub(r'<link rel="canonical"[^>]*>\s*', "", text)
    text = text.replace('href="fll.css"', 'href="fll.css?v=3"').replace('href="style.css"', 'href="style.css?v=theme1"')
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

    css = (APPS / "fll.css").read_text(encoding="utf-8")
    (APPS / "fll.css").write_text(css + TEAM_CSS, encoding="utf-8")

    coach = (APPS / "fll-coach.js").read_text(encoding="utf-8")
    (APPS / "fll-coach.js").write_text(
        coach.replace('location.origin + "/game.html#fll"', 'location.origin + "/apps/game.html#fll"'),
        encoding="utf-8")

    chat = (APPS / "fll-chat.js").read_text(encoding="utf-8")
    assert 'register("chat-sw.js")' in chat, "chat service worker registration changed"
    (APPS / "fll-chat.js").write_text(chat.replace('register("chat-sw.js")', 'register("/sw.js")'), encoding="utf-8")

    # Home-page colours for every app page (stylesheets + page <style> blocks only)
    for path in APPS.rglob("*"):
        if path.suffix == ".css":
            path.write_text(recolor(path.read_text(encoding="utf-8")), encoding="utf-8")
        elif path.suffix == ".html":
            path.write_text(recolor_html(path.read_text(encoding="utf-8")), encoding="utf-8")
    style = APPS / "style.css"
    style.write_text(style.read_text(encoding="utf-8") + THEME_CSS, encoding="utf-8")

    print(f"Copied apps from {SRC}")


if __name__ == "__main__":
    main()
