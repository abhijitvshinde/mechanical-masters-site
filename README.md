# Mechanical Masters #67741 website

Static site (HTML + CSS + a little JS) for FIRST LEGO League Challenge team
Mechanical Masters, Greensboro NC.

- Live: https://mechanicalmasters67741.com/ (github.io address redirects here)
- Domain registered at Spaceship; DNS = GitHub Pages records below; HTTPS enforced (cert renews automatically)

## Files
- `index.html` – home page (hero, about, robot, innovation, season, team, slides, support)
- `games.html` – links to the Pybricks Robot Lab and FLL Attachment Lab (hosted on abhijitvshinde.com)
- `team-hub.html` – project management: countdown to State, focus areas, links to the
  Project Board, Team Corner and team calendar feed (hosted on abhijitvshinde.com, need team logins)
- `fundraising.html` – budget breakdown, sponsor levels, ways to help, thank-you wall
- `style.css`, `script.js` – styling, mobile menu and slide lightbox
- `assets/` – photos (from the showcase deck), slide images, team portraits
- `.nojekyll` – tells GitHub Pages to serve the files as-is

When you change `style.css` or `script.js`, bump the `?v=` number in `index.html`
so browsers fetch the new copy.

## Preview locally
```
python -m http.server 8765
```
then open http://localhost:8765/

## Hosting: GitHub Pages
Repo `abhijitvshinde/mechanical-masters-site`, Settings → Pages: branch `main`, folder `/ (root)`.

## Connecting mechanicalmasters67741.com (Spaceship)
1. In Spaceship → Domains → mechanicalmasters67741.com → **DNS records**, delete any
   default/parking A, AAAA or CNAME records for `@` and `www`, then add:

   | Type  | Host | Value |
   |-------|------|-------|
   | A     | @    | 185.199.108.153 |
   | A     | @    | 185.199.109.153 |
   | A     | @    | 185.199.110.153 |
   | A     | @    | 185.199.111.153 |
   | AAAA  | @    | 2606:50c0:8000::153 |
   | AAAA  | @    | 2606:50c0:8001::153 |
   | AAAA  | @    | 2606:50c0:8002::153 |
   | AAAA  | @    | 2606:50c0:8003::153 |
   | CNAME | www  | abhijitvshinde.github.io |

2. In the GitHub repo → Settings → Pages → *Custom domain*, enter
   `mechanicalmasters67741.com` and save (this adds a `CNAME` file).
3. When the DNS check passes (minutes to a few hours), tick **Enforce HTTPS**.
4. Optional but recommended: verify the domain in GitHub → your profile Settings →
   Pages → *Add a domain* (a TXT record) so nobody else can claim it on GitHub.

## Still to fill in
- **Donations:** the support section has a commented-out block for a verified
  donation QR code / Zelle. Add it only once the team has verified details.
- Update the money numbers when the budget changes, in BOTH `index.html` (support
  section) and `fundraising.html` (totals, progress bar, "Where the money goes" rows).
  Currently: total $2,761.91, families $1,500, still needed $1,261.91, bar 54.3%.
- Confirm every family is OK with student photos on a public site.
