# Mechanical Masters #67741 website

Static site (HTML + CSS + a little JS) for FIRST LEGO League Challenge team
Mechanical Masters, Greensboro NC. Planned address: **mechanicalmasters.org**
through the Free For Charity (FFC) domain program, applied for by the
Indian Association of the Triad (IAT).

## Files
- `index.html` – the whole page (hero, about, robot, innovation, season, team, slides, support)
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

## Put it on GitHub Pages (free hosting FFC requires)
1. Create a public GitHub repo (e.g. `mechanical-masters-site`) and push this folder.
2. Repo → Settings → Pages → Source: *Deploy from a branch*, branch `main`, folder `/ (root)`.
3. The site appears at `https://<github-user>.github.io/mechanical-masters-site/`.
   This GitHub Pages address is what FFC asks for before it registers the .org.
4. After FFC registers mechanicalmasters.org and points it here, add the custom
   domain in Settings → Pages (this creates a `CNAME` file) and tick *Enforce HTTPS*.

## Still to fill in
- **Donations:** the support section has a commented-out block for a verified
  donation QR code / Zelle. Add it only once the team has verified details.
- Update the money numbers in the support section when the budget changes
  (total $2,761.91, families $1,500, still needed $1,261.91, bar width 54.3%).
- Confirm every family is OK with student photos on a public site.
