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
    text = text.replace('href="fll.css"', 'href="fll.css?v=2"')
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

    print(f"Copied apps from {SRC}")


if __name__ == "__main__":
    main()
