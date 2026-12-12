/* Parent approval for student logins, shared by every login form on the site.
   When the server answers a login with {pending}, this shows a "waiting for a parent" screen,
   checks every few seconds, and hands the page the normal {user} answer once a parent approves
   (or an error if they deny, it expires, or the student cancels). Pages need no changes. */
(function () {
  if (window.__fllApproval) return;
  window.__fllApproval = true;
  var realFetch = window.fetch.bind(window);

  function post(action, body) {
    return realFetch("/api/fll?action=" + action, { method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-FLL-Request": "1" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { status: r.status, data: d }; }); });
  }
  function reply(status, data) {
    return new Response(JSON.stringify(data), { status: status, headers: { "Content-Type": "application/json" } });
  }

  function waitForApproval(info) {
    return new Promise(function (resolve) {
      var css = document.createElement("style");
      css.textContent =
        ".fa-wrap{position:fixed;inset:0;z-index:9999;background:rgba(2,6,23,.82);display:grid;place-items:center;padding:18px;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}" +
        ".fa-card{width:min(430px,100%);background:#0e2c45;color:#e9f1f7;border:1px solid #1f5272;border-radius:18px;padding:24px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.5)}" +
        ".fa-card h2{margin:6px 0;font-size:22px}.fa-card p{margin:8px 0;color:#a9bccb;line-height:1.5;font-size:15px}" +
        ".fa-spin{width:46px;height:46px;margin:4px auto 8px;border-radius:50%;border:5px solid rgba(166,226,46,.25);border-top-color:#a6e22e;animation:fa-r 1s linear infinite}" +
        "@keyframes fa-r{to{transform:rotate(360deg)}}.fa-to{color:#e9f1f7!important;font-weight:700}.fa-t{font-variant-numeric:tabular-nums}" +
        ".fa-card button{margin-top:12px;font:inherit;font-weight:700;padding:10px 18px;border-radius:10px;border:1px solid #1f5272;background:transparent;color:#e9f1f7;cursor:pointer}";
      document.head.appendChild(css);
      var wrap = document.createElement("div");
      wrap.className = "fa-wrap";
      wrap.setAttribute("role", "dialog");
      wrap.setAttribute("aria-label", "Waiting for a parent to approve");
      var left = info.expires || 600;
      wrap.innerHTML = '<div class="fa-card"><div class="fa-spin" aria-hidden="true"></div>' +
        "<h2>Waiting for a parent to approve</h2>" +
        "<p>We emailed a QR code to <span class=\"fa-to\"></span>.</p>" +
        "<p>Ask your parent to scan it with their phone (or tap <b>Approve</b> in the email). This screen continues by itself.</p>" +
        '<p class="fa-t"></p><button type="button">Cancel</button></div>';
      wrap.querySelector(".fa-to").textContent = (info.to || []).join(" and ") || "your parent";
      document.body.appendChild(wrap);
      var timeEl = wrap.querySelector(".fa-t");
      var stopped = false;
      function finish(status, data) {
        if (stopped) return;
        stopped = true;
        clearInterval(tick); clearTimeout(poller);
        wrap.remove(); css.remove();
        resolve(reply(status, data));
      }
      var tick = setInterval(function () {
        left -= 1;
        if (left <= 0) finish(410, { error: "Nobody approved in time. Please log in again." });
        timeEl.textContent = "Code expires in " + Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0");
      }, 1000);
      var poller;
      function poll() {
        post("login_poll", { pid: info.pending }).then(function (r) {
          if (stopped) return;
          if (r.status === 200 && r.data.user) finish(200, r.data);
          else if (r.status === 200 && r.data.pending) poller = setTimeout(poll, 3000);
          else finish(r.status || 403, { error: r.data.error || "Login was not approved." });
        }).catch(function () { if (!stopped) poller = setTimeout(poll, 5000); });
      }
      poller = setTimeout(poll, 3000);
      wrap.querySelector("button").onclick = function () {
        post("login_cancel", { pid: info.pending });
        finish(403, { error: "Login cancelled." });
      };
    });
  }

  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : (input && input.url) || "";
    var p = realFetch(input, init);
    if (!/[?&]action=login(&|$)/.test(url)) return p;
    return p.then(function (res) {
      if (!res.ok) return res;
      return res.clone().json().then(function (data) {
        return data && data.pending ? waitForApproval(data) : res;
      }, function () { return res; });
    });
  };
})();
