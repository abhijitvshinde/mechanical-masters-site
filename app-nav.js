/* In the installed "Mechanical Masters" app there is no browser toolbar, so add a Back button
   next to the MM logo on every page (site pages and the /apps/ pages). Only in app mode,
   never inside an embedded frame. Also keeps the header clear of the phone's status bar. */
(function () {
  var standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  var framed = false;
  try { framed = window.top !== window.self; } catch (e) { framed = true; }
  if (!standalone || framed) return;
  document.documentElement.classList.add("is-app");

  var css = document.createElement("style");
  css.textContent =
    "html.is-app header.nav, html.is-app nav.navbar{padding-top:max(env(safe-area-inset-top), 10px)}" +
    ".app-back-wrap{display:flex;align-items:center;gap:8px;min-width:0}" +
    ".app-back{display:inline-flex;align-items:center;justify-content:center;gap:4px;height:38px;min-width:44px;padding:0 12px;" +
    "border-radius:10px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.06);color:inherit;" +
    "font:inherit;font-weight:700;font-size:15px;cursor:pointer;-webkit-tap-highlight-color:transparent}" +
    ".app-back:active{transform:scale(.96)}" +
    "@media (max-width:420px){.app-back span{display:none}}";
  document.head.appendChild(css);

  function add() {
    if (location.pathname === "/app.html" || document.querySelector(".app-back")) return;
    var header = document.querySelector("header.nav, nav.navbar");
    var brand = header && header.querySelector(".brand");
    if (!brand) return;
    brand.setAttribute("href", "/app.html");
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "app-back";
    btn.setAttribute("aria-label", "Back");
    btn.innerHTML = "&#8249;<span> Back</span>";
    btn.addEventListener("click", function () {
      var cameFromApp = document.referrer && document.referrer.indexOf(location.origin) === 0;
      if (history.length > 1 && cameFromApp) history.back();
      else location.href = "/app.html";
    });
    var wrap = document.createElement("div");
    wrap.className = "app-back-wrap";
    brand.parentNode.insertBefore(wrap, brand);
    wrap.appendChild(btn);
    wrap.appendChild(brand);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", add);
  else add();
})();
