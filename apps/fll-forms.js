/* Team Forms (fll-forms.html): Google-Forms style questions for the Mechanical Masters team.
   - The coach, Captain and Vice Captain build forms; anyone logged in answers (students,
     parents through their child's login, mentors).
   - Results: the coach always; Captain / Vice Captain for their own forms, and for the
     coach's forms only when the coach shares them. */
(function () {
  "use strict";
  const root = document.getElementById("formsApp");
  if (!root) return;

  const TYPES = { short: "Short answer", long: "Paragraph", choice: "Multiple choice", checks: "Checkboxes",
    dropdown: "Dropdown", scale: "Scale 1–5", date: "Date" };
  const AUDIENCE = { everyone: "Everyone", students: "Students", parents: "Parents", mentors: "Mentors" };
  const WHO = { self: "Myself (student)", mother: "Mother", father: "Father" };
  const state = { me: null, forms: null, view: "list", form: null, mine: {}, who: "self", results: null, draft: null, msg: "" };

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") el.className = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, "");
      else el.setAttribute(k, v);
    }
    for (const kid of kids.flat()) {
      if (kid === null || kid === undefined || kid === false) continue;
      el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }
  const icon = (n) => h("i", { class: "fa-solid " + n, "aria-hidden": "true" });

  async function api(action, opts = {}) {
    const method = opts.method || "GET";
    const q = opts.query ? "&" + new URLSearchParams(opts.query).toString() : "";
    const res = await fetch("/api/fll?action=" + action + q, {
      method, credentials: "same-origin",
      headers: method === "POST" ? { "Content-Type": "application/json", "X-FLL-Request": "1" } : {},
      body: method === "POST" ? JSON.stringify(opts.body || {}) : undefined
    });
    let data = {};
    try { data = await res.json(); } catch (e) { /* not JSON */ }
    if (!res.ok) { const err = new Error(data.error || "Something went wrong. Try again."); err.status = res.status; throw err; }
    return data;
  }
  async function act(action, body) {
    try { const r = await api(action, { method: "POST", body }); state.msg = ""; return r; }
    catch (err) { state.msg = err.message; render(); if (err.status === 401) renderLogin(); return null; }
  }
  const day = (d) => d ? new Date(d + "T12:00:00").toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }) : "";
  const when = (ts) => new Date(ts * 1000).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const setUrl = (id) => { try { history.replaceState(null, "", id ? "?f=" + id : location.pathname); } catch (e) { /* ignore */ } };

  // Shareable link to a form (always the team site address).
  const formLink = (id) => "https://www.mechanicalmasters67741.com/apps/fll-forms.html?f=" + id;
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* fall back below */ }
    const ta = h("textarea", { style: "position:fixed;left:-9999px;top:0" }); ta.value = text;
    document.body.append(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }
  function linkButtons(f) {
    const copy = h("button", { class: "fll-tool-btn", type: "button", title: formLink(f.id), onclick: async () => {
      const ok = await copyText(formLink(f.id));
      copy.replaceChildren(icon(ok ? "fa-check" : "fa-link"), ok ? " Copied!" : " Copy failed");
      if (!ok) prompt("Copy this link:", formLink(f.id));
      setTimeout(() => copy.replaceChildren(icon("fa-link"), " Copy link"), 2000);
    } }, icon("fa-link"), " Copy link");
    const share = navigator.share ? h("button", { class: "fll-tool-btn", type: "button", title: "Share", onclick: () => {
      navigator.share({ title: f.title, text: f.title + " – Mechanical Masters form", url: formLink(f.id) }).catch(() => {});
    } }, icon("fa-share-nodes"), " Share") : null;
    return [copy, share];
  }

  /* ---------- login ---------- */
  function renderLogin(note) {
    const msg = h("p", { class: "fll-msg", role: "alert" }, note || "");
    const user = h("input", { type: "text", autocomplete: "username", autocapitalize: "none", required: true });
    const pass = h("input", { type: "password", autocomplete: "current-password", required: true });
    const btn = h("button", { class: "btn primary", type: "submit" }, icon("fa-right-to-bracket"), " Log in");
    root.replaceChildren(h("div", { class: "fll-login" }, h("div", { class: "fll-card fll-login-card" },
      h("div", { class: "fll-login-icon" }, icon("fa-clipboard-list")), h("h3", {}, "Team Forms"),
      h("p", { class: "fll-muted" }, "Students and parents: use the student's FLL login. Mentors and the coach: use your own login."),
      h("form", { class: "fll-login-form", onsubmit: async (e) => {
        e.preventDefault(); btn.disabled = true; msg.textContent = "Checking…";
        try { await api("login", { method: "POST", body: { username: user.value, password: pass.value } }); await start(); }
        catch (err) { msg.textContent = err.message; btn.disabled = false; }
      } }, h("label", {}, "Username"), user, h("label", {}, "Password"), pass, btn, msg))));
  }

  /* ---------- views ---------- */
  function header() {
    return h("div", { class: "fll-header" },
      h("span", { class: "fll-who" }, icon(state.me.role === "coach" ? "fa-clipboard-user" : "fa-user"), " ", state.me.name),
      h("span", { style: "flex:1" }),
      state.view !== "list" ? h("button", { class: "fll-tool-btn", type: "button", onclick: () => { state.view = "list"; setUrl(); loadList(); } },
        icon("fa-arrow-left"), " All forms") : null,
      h("button", { class: "fll-tool-btn", type: "button", onclick: logout }, icon("fa-right-from-bracket"), " Log out"));
  }

  function render() {
    if (!state.me) return;
    const views = { list: viewList, fill: viewFill, build: viewBuild, results: viewResults };
    const kids = [header()];
    if (state.msg) kids.push(h("p", { class: "fll-note warn", role: "alert" }, icon("fa-circle-exclamation"), " ", state.msg));
    kids.push(views[state.view]());
    root.replaceChildren(...kids);
  }

  function viewList() {
    const wrap = h("div", {});
    if (!state.forms) { wrap.append(h("p", { class: "fll-muted" }, "Loading…")); return wrap; }
    const open = state.forms.filter((f) => f.open);
    const card = h("div", { class: "fll-card" }, h("h3", {}, icon("fa-clipboard-list"), " Forms to fill in"));
    if (!open.length) card.append(h("p", { class: "fll-muted" }, "No open forms right now."));
    for (const f of open) {
      card.append(h("div", { class: "form-row" },
        h("div", { style: "flex:1 1 240px" }, h("b", {}, f.title),
          h("div", { class: "fll-muted small" }, "For ", AUDIENCE[f.audience] || "everyone", " · by ", f.byName,
            f.closes ? " · answer by " + day(f.closes) : ""),
          f.desc ? h("div", { class: "small" }, f.desc) : null),
        f.answered ? h("span", { class: "form-done" }, icon("fa-circle-check"), " Answered") : null,
        linkButtons(f),
        h("button", { class: "btn primary fll-small-btn", type: "button", onclick: () => openForm(f.id) }, f.answered ? "View / change" : "Fill in")));
    }
    wrap.append(card);
    if (state.me.canCreate || state.forms.some((f) => f.canResults)) {
      const mng = h("div", { class: "fll-card" }, h("h3", {}, icon("fa-chart-simple"), " Manage forms & results"),
        state.me.canCreate ? h("p", {}, h("button", { class: "btn primary fll-small-btn", type: "button", onclick: () => newForm() }, icon("fa-plus"), " New form")) : null);
      const list = state.forms.filter((f) => f.canEdit || f.canResults);
      if (!list.length) mng.append(h("p", { class: "fll-muted" }, "No forms yet."));
      for (const f of list) {
        const badge = f.status === "draft" ? "Draft" : f.open ? "Open" : "Closed";
        mng.append(h("div", { class: "form-row" },
          h("div", { style: "flex:1 1 240px" }, h("b", {}, f.title), " ", h("span", { class: "form-badge " + badge.toLowerCase() }, badge),
            h("div", { class: "fll-muted small" }, "by ", f.byName,
              f.responses !== null && f.responses !== undefined ? " · " + f.responses + " response" + (f.responses === 1 ? "" : "s") : "",
              f.byRole === "coach" && state.me.role === "coach" ? (f.shareResults ? " · results shared with captains" : " · results: coach only") : "",
              f.byRole !== "coach" && f.coachOnly ? " · results locked to the coach" : "")),
          f.status !== "draft" ? linkButtons(f) : null,
          f.canResults ? h("button", { class: "fll-tool-btn", type: "button", onclick: () => openResults(f.id) }, icon("fa-chart-simple"), " Results") : null,
          f.canEdit ? h("button", { class: "fll-tool-btn", type: "button", onclick: () => editForm(f.id) }, icon("fa-pen"), " Edit") : null,
          state.me.role === "coach" && f.byRole !== "coach" ? h("button", { class: "fll-tool-btn", type: "button",
            title: f.coachOnly ? "Let the Captain and Vice Captain see and edit this form again" : "Only the coach can see the answers or edit this form",
            onclick: async () => { if (await act("form_save", { op: "lock", id: f.id, locked: !f.coachOnly })) loadList(); } },
            icon(f.coachOnly ? "fa-unlock" : "fa-user-lock"), f.coachOnly ? " Unlock results" : " Lock results to coach") : null,
          f.canEdit && f.status !== "draft" ? h("button", { class: "fll-tool-btn", type: "button", onclick: async () => {
            if (await act("form_save", { op: "status", id: f.id, status: f.status === "open" ? "closed" : "open" })) loadList();
          } }, icon(f.status === "open" ? "fa-lock" : "fa-lock-open"), f.status === "open" ? " Close" : " Reopen") : null,
          f.canEdit ? h("button", { class: "fll-tool-btn", type: "button", onclick: async () => {
            if (confirm("Delete “" + f.title + "” and all its answers?") && await act("form_save", { op: "delete", id: f.id })) loadList();
          } }, icon("fa-trash")) : null));
      }
      wrap.append(mng);
    }
    return wrap;
  }

  /* ---------- fill in ---------- */
  async function openForm(id) {
    try {
      const r = await api("form_get", { query: { id } });
      state.form = r.form; state.mine = r.mine || {};
      if (state.me.role === "kid") state.who = r.form.audience === "parents" ? (state.mine.father && !state.mine.mother ? "father" : "mother") : "self";
      else state.who = "self";
      state.view = "fill"; setUrl(id); state.msg = ""; render(); window.scrollTo(0, 0);
    } catch (err) { state.msg = err.message; state.view = "list"; render(); }
  }

  function field(q, value) {
    const name = "q_" + q.id;
    if (q.type === "short") return h("input", { type: "text", maxlength: "300", name, value: value || "" });
    if (q.type === "long") { const t = h("textarea", { rows: "4", maxlength: "3000", name }); t.value = value || ""; return t; }
    if (q.type === "date") return h("input", { type: "date", name, value: value || "" });
    if (q.type === "dropdown") return h("select", { name }, h("option", { value: "" }, "— choose —"),
      q.options.map((o) => h("option", { value: o, selected: value === o }, o)));
    if (q.type === "choice") return h("div", { class: "form-opts" }, q.options.map((o) =>
      h("label", {}, h("input", { type: "radio", name, value: o, checked: value === o }), " ", o)));
    if (q.type === "checks") return h("div", { class: "form-opts" }, q.options.map((o) =>
      h("label", {}, h("input", { type: "checkbox", name, value: o, checked: Array.isArray(value) && value.includes(o) }), " ", o)));
    if (q.type === "scale") return h("div", { class: "form-opts scale" }, [1, 2, 3, 4, 5].map((n) =>
      h("label", {}, h("input", { type: "radio", name, value: String(n), checked: String(value) === String(n) }), " ", n)));
    return h("span", {});
  }

  function readAnswers(formEl, f) {
    const out = {};
    for (const q of f.questions) {
      const name = "q_" + q.id;
      if (q.type === "checks") out[q.id] = [...formEl.querySelectorAll('[name="' + name + '"]:checked')].map((i) => i.value);
      else if (q.type === "choice" || q.type === "scale") { const c = formEl.querySelector('[name="' + name + '"]:checked'); out[q.id] = c ? c.value : ""; }
      else { const el = formEl.querySelector('[name="' + name + '"]'); out[q.id] = el ? el.value : ""; }
    }
    return out;
  }

  // Unsent answers are kept as a draft on this device (per user, form and "answering as"),
  // so a page redraw, a missed question or closing the tab never loses them.
  const draftKey = (f) => "fll-form-draft:" + (state.me && state.me.username) + ":" + f.id + ":" + state.who;
  function loadDraft(f) { try { const s = localStorage.getItem(draftKey(f)); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
  function saveDraft(f, answers) { try { localStorage.setItem(draftKey(f), JSON.stringify(answers)); } catch (e) { /* private mode */ } }
  function clearDraft(f) { try { localStorage.removeItem(draftKey(f)); } catch (e) { /* private mode */ } }
  const isEmpty = (v) => v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length);

  function viewFill() {
    const f = state.form;
    const draft = f.open ? loadDraft(f) : null;
    const prev = draft || state.mine[state.who] || {};
    const card = h("div", { class: "fll-card form-card" }, h("h3", {}, f.title),
      f.desc ? h("p", { class: "form-desc" }, f.desc) : null,
      h("p", { class: "fll-muted small" }, "For ", AUDIENCE[f.audience] || "everyone", " · by ", f.byName, f.closes ? " · answer by " + day(f.closes) : ""),
      f.status !== "draft" ? h("div", { class: "form-linkbar" }, linkButtons(f)) : null);
    if (!f.open) card.append(h("p", { class: "fll-note warn" }, icon("fa-lock"), " This form is closed."));
    if (state.me.role === "kid") {
      card.append(h("div", { class: "form-who" }, "Answering as: ",
        Object.entries(WHO).map(([k, l]) => h("button", { type: "button", class: "fll-tool-btn" + (state.who === k ? " on" : ""),
          onclick: () => { state.who = k; render(); } }, l, state.mine[k] ? " ✓" : ""))));
    }
    const formEl = h("form", { class: "form-fill", onsubmit: async (e) => {
      e.preventDefault();
      const answers = readAnswers(formEl, f);
      saveDraft(f, answers);
      // Missed a required question: point at it and keep every answer on the page.
      formEl.querySelectorAll(".form-q.missing").forEach((x) => x.classList.remove("missing"));
      const missed = f.questions.map((q, i) => ({ q, i })).filter(({ q }) => q.required && isEmpty(answers[q.id]));
      if (missed.length) {
        const sets = formEl.querySelectorAll(".form-q");
        missed.forEach(({ i }) => sets[i] && sets[i].classList.add("missing"));
        const first = sets[missed[0].i];
        if (first) first.scrollIntoView({ behavior: "smooth", block: "center" });
        alert("Please answer question " + missed.map(({ i }) => i + 1).join(", ") + " (marked in red). Your other answers are still here.");
        return;
      }
      const r = await act("form_respond", { id: f.id, who: state.who, answers });
      if (r) { clearDraft(f); state.mine[state.who] = answers; state.msg = ""; card.replaceWith(h("div", { class: "fll-card" },
        h("h3", {}, icon("fa-circle-check"), " Thank you!"), h("p", {}, "Your answers were saved. You can change them until the form closes."),
        h("p", {}, h("button", { class: "fll-tool-btn", type: "button", onclick: () => render() }, "Change my answers"), " ",
          h("button", { class: "btn primary fll-small-btn", type: "button", onclick: () => { state.view = "list"; setUrl(); loadList(); } }, "Back to all forms")))); }
    } },
      f.questions.map((q, i) => h("fieldset", { class: "form-q" },
        h("legend", {}, (i + 1) + ". ", q.label, q.required ? h("span", { class: "req", title: "Required" }, " *") : null),
        q.help ? h("div", { class: "fll-muted small" }, q.help) : null,
        field(q, prev[q.id]))),
      f.open ? h("button", { class: "btn primary", type: "submit" }, icon("fa-paper-plane"), state.mine[state.who] ? " Update my answers" : " Submit") : null);
    if (!f.open) formEl.querySelectorAll("input,textarea,select").forEach((x) => { x.disabled = true; });
    else {
      // Autosave while typing, and clear the red mark once a missed question is answered.
      const keep = (e) => { saveDraft(f, readAnswers(formEl, f)); const q = e.target.closest(".form-q"); if (q) q.classList.remove("missing"); };
      formEl.addEventListener("input", keep);
      formEl.addEventListener("change", keep);
      if (draft) card.append(h("p", { class: "fll-note" }, icon("fa-floppy-disk"),
        " Your unsent answers were kept on this device. Press ", state.mine[state.who] ? "Update my answers" : "Submit", " to send them."));
    }
    card.append(formEl);
    return card;
  }

  /* ---------- builder ---------- */
  function newForm() {
    state.draft = { title: "", desc: "", audience: "everyone", closes: "", shareResults: false, announce: true,
      questions: [{ type: "choice", label: "", required: true, options: ["", ""] }] };
    state.view = "build"; state.msg = ""; render();
  }
  async function editForm(id) {
    try {
      const r = await api("form_get", { query: { id } });
      const f = r.form;
      state.draft = { id: f.id, status: f.status, title: f.title, desc: f.desc || "", audience: f.audience, closes: f.closes || "",
        shareResults: !!f.shareResults, byRole: f.byRole, announce: f.status === "draft",
        questions: f.questions.map((q) => ({ ...q, options: q.options ? q.options.slice() : undefined })) };
      state.view = "build"; state.msg = ""; render();
    } catch (err) { state.msg = err.message; render(); }
  }

  function viewBuild() {
    const d = state.draft;
    const coachForm = state.me.role === "coach" && (!d.id || d.byRole === "coach");
    const card = h("div", { class: "fll-card form-card" }, h("h3", {}, icon(d.id ? "fa-pen" : "fa-plus"), d.id ? " Edit form" : " New form"));
    const bind = (el, key) => { el.addEventListener("input", () => { d[key] = el.type === "checkbox" ? el.checked : el.value; }); return el; };
    const title = bind(h("input", { type: "text", maxlength: "100", value: d.title, placeholder: "Form title, e.g. Robot run practice survey" }), "title");
    const desc = bind(h("textarea", { rows: "2", maxlength: "600", placeholder: "Description (optional)" }), "desc"); desc.value = d.desc;
    const aud = h("select", { onchange: (e) => { d.audience = e.target.value; } }, Object.entries(AUDIENCE).map(([k, l]) => h("option", { value: k, selected: d.audience === k }, l)));
    const closes = bind(h("input", { type: "date", value: d.closes }), "closes");
    card.append(h("div", { class: "form-grid" }, h("label", { class: "wide" }, "Title", title), h("label", { class: "wide" }, "Description", desc),
      h("label", {}, "Who is it for?", aud), h("label", {}, "Answer by (optional)", closes)));
    if (coachForm) {
      const share = h("input", { type: "checkbox", checked: d.shareResults, onchange: (e) => { d.shareResults = e.target.checked; } });
      card.append(h("label", { class: "form-check" }, share, " Share the results with the Captain and Vice Captain",
        h("span", { class: "fll-muted small" }, " (if unticked, only you see the results)")));
    }
    const qs = h("div", { class: "form-builder" });
    const redraw = () => { qs.replaceChildren(...d.questions.map(qEditor)); };
    function qEditor(q, i) {
      const label = h("input", { type: "text", maxlength: "200", value: q.label || "", placeholder: "Question" });
      label.addEventListener("input", () => { q.label = label.value; });
      const type = h("select", { onchange: (e) => {
        q.type = e.target.value;
        if (["choice", "checks", "dropdown"].includes(q.type) && !(q.options && q.options.length)) q.options = ["", ""];
        redraw();
      } }, Object.entries(TYPES).map(([k, l]) => h("option", { value: k, selected: q.type === k }, l)));
      const req = h("input", { type: "checkbox", checked: !!q.required, onchange: (e) => { q.required = e.target.checked; } });
      const box = h("div", { class: "form-qedit" },
        h("div", { class: "form-qhead" }, h("b", {}, (i + 1) + "."), label, type),
        h("input", { type: "text", maxlength: "200", value: q.help || "", placeholder: "Hint (optional)", oninput: (e) => { q.help = e.target.value; } }));
      if (["choice", "checks", "dropdown"].includes(q.type)) {
        const opts = h("div", { class: "form-optedit" }, (q.options || []).map((o, k) => h("div", { class: "form-optrow" },
          h("span", { class: "fll-muted" }, q.type === "checks" ? "☐" : q.type === "choice" ? "◯" : (k + 1) + "."),
          h("input", { type: "text", maxlength: "100", value: o, placeholder: "Choice " + (k + 1), oninput: (e) => { q.options[k] = e.target.value; } }),
          h("button", { class: "fll-tool-btn", type: "button", title: "Remove choice", onclick: () => { q.options.splice(k, 1); redraw(); } }, icon("fa-xmark")))),
          h("button", { class: "fll-tool-btn", type: "button", onclick: () => { q.options.push(""); redraw(); } }, icon("fa-plus"), " Choice"));
        box.append(opts);
      }
      box.append(h("div", { class: "form-qtools" },
        h("label", { class: "form-check" }, req, " Required"),
        h("button", { class: "fll-tool-btn", type: "button", title: "Move up", disabled: i === 0, onclick: () => { d.questions.splice(i - 1, 0, d.questions.splice(i, 1)[0]); redraw(); } }, icon("fa-arrow-up")),
        h("button", { class: "fll-tool-btn", type: "button", title: "Move down", disabled: i === d.questions.length - 1, onclick: () => { d.questions.splice(i + 1, 0, d.questions.splice(i, 1)[0]); redraw(); } }, icon("fa-arrow-down")),
        h("button", { class: "fll-tool-btn", type: "button", title: "Copy", onclick: () => { d.questions.splice(i + 1, 0, JSON.parse(JSON.stringify({ ...q, id: undefined }))); redraw(); } }, icon("fa-copy")),
        h("button", { class: "fll-tool-btn", type: "button", title: "Delete question", disabled: d.questions.length === 1, onclick: () => { d.questions.splice(i, 1); redraw(); } }, icon("fa-trash"))));
      return box;
    }
    redraw();
    card.append(h("h4", { class: "form-sub" }, "Questions"), qs,
      h("button", { class: "fll-tool-btn", type: "button", onclick: () => { d.questions.push({ type: "short", label: "", required: false }); redraw(); } }, icon("fa-plus"), " Add question"));
    const announce = h("input", { type: "checkbox", checked: d.announce, onchange: (e) => { d.announce = e.target.checked; } });
    const published = d.id && d.status !== "draft";
    if (!published) card.append(h("label", { class: "form-check", style: "margin-top:14px" }, announce,
      " When publishing, post the link in #announcements (this also emails parents)"));
    const save = async (publish) => {
      const body = { op: d.id ? "update" : "create", id: d.id, title: d.title, desc: d.desc, audience: d.audience, closes: d.closes,
        shareResults: d.shareResults, publish, announce: publish && d.announce, questions: d.questions };
      const r = await act("form_save", body);
      if (!r) return;
      const a = r.announced;
      state.msg = "";
      state.view = "list"; setUrl(); await loadList();
      if (a) state.msg = a.error ? "Published. Couldn't post to #announcements: " + a.error
        : "Published and posted in #announcements" + (a.emailed && a.emailed.sent ? " (emailed " + a.emailed.sent + " parents)." : ".");
      else if (publish) state.msg = "Published.";
      render();
    };
    card.append(h("div", { class: "form-actions" },
      published ? h("button", { class: "btn primary", type: "button", onclick: () => save(false) }, icon("fa-floppy-disk"), " Save changes")
        : [h("button", { class: "fll-tool-btn", type: "button", onclick: () => save(false) }, icon("fa-floppy-disk"), " Save draft"),
           h("button", { class: "btn primary", type: "button", onclick: () => save(true) }, icon("fa-paper-plane"), " Publish")],
      h("button", { class: "fll-tool-btn", type: "button", onclick: () => { state.view = "list"; loadList(); } }, "Cancel")));
    return card;
  }

  /* ---------- results ---------- */
  async function openResults(id, tab) {
    try {
      state.results = await api("form_results", { query: { id } });
      state.resTab = tab || "summary"; state.sheet = { sort: "at", dir: 1, q: "", size: 15 }; state.readIdx = 0;
      state.view = "results"; state.msg = ""; render(); window.scrollTo(0, 0);
    } catch (err) { state.msg = err.message; render(); }
  }

  // Coach / Captain / Vice Captain: remove one person's response (asks first).
  function delBtn(f, r) {
    if (!state.results.canDelete) return null;
    return h("button", { class: "fll-tool-btn res-del", type: "button", title: "Delete " + r.name + "'s response",
      onclick: async (e) => {
        e.stopPropagation();
        if (!confirm("Delete " + r.name + "'s response to \u201c" + f.title + "\u201d? This can't be undone.")) return;
        const ok = await act("form_response_delete", { id: f.id, key: r.key });
        if (ok) {
          state.results.responses = state.results.responses.filter((x) => x.key !== r.key);
          state.msg = "Deleted " + r.name + "'s response.";
          render();
        }
      } }, icon("fa-trash-can"));
  }

  const whoLabel = (r) => r.who === "self" ? (r.role === "kid" ? "Student" : r.role === "mentor" ? "Mentor" : r.role === "coach" ? "Coach" : "")
    : r.who === "mother" ? "Mother" : "Father";
  const cellText = (q, v) => v === undefined || v === null ? "" : Array.isArray(v) ? v.join(", ") : q.type === "date" ? day(v) : String(v);

  // One spreadsheet per form: a row per person, name first, a column per question.
  function viewSheet(f, rows) {
    const sh = state.sheet;
    const cols = [{ key: "name", label: "Name" }, { key: "who", label: "Answered as" }, { key: "at", label: "When" }]
      .concat(f.questions.map((q) => ({ key: q.id, label: q.label, q })));
    const val = (r, c) => c.key === "name" ? r.name : c.key === "who" ? whoLabel(r) : c.key === "at" ? r.at : cellText(c.q, r.answers[c.key]);
    const q = sh.q.trim().toLowerCase();
    let list = rows.filter((r) => !q || cols.some((c) => String(c.key === "at" ? when(r.at) : val(r, c)).toLowerCase().includes(q)));
    const sc = cols.find((c) => c.key === sh.sort) || cols[2];
    list = list.slice().sort((a, b) => {
      const x = val(a, sc), y = val(b, sc);
      return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true })) * sh.dir;
    });
    const search = h("input", { type: "search", placeholder: "Search names or answers", value: sh.q, class: "sheet-search" });
    search.addEventListener("input", () => { sh.q = search.value; const pos = search.selectionStart; render(); const s2 = document.querySelector(".sheet-search"); if (s2) { s2.focus(); s2.setSelectionRange(pos, pos); } });
    const head = cols.map((c) => h("th", { class: c.key === "name" ? "sticky" : "", onclick: () => { sh.dir = sh.sort === c.key ? -sh.dir : 1; sh.sort = c.key; render(); },
      title: "Sort by " + c.label }, c.label, sh.sort === c.key ? (sh.dir > 0 ? " ▲" : " ▼") : ""));
    const table = h("div", { class: "sheet-wrap", style: "font-size:" + sh.size + "px" }, h("table", { class: "sheet" },
      h("thead", {}, h("tr", {}, h("th", { class: "rownum" }, "#"), head, state.results.canDelete ? h("th", {}, "") : null)),
      h("tbody", {}, list.map((r, i) => h("tr", {}, h("td", { class: "rownum" }, String(i + 1)),
        cols.map((c) => h("td", { class: c.key === "name" ? "sticky name" : "" }, c.key === "at" ? when(r.at) : val(r, c))),
        state.results.canDelete ? h("td", {}, delBtn(f, r)) : null)))));
    return h("div", {},
      h("div", { class: "sheet-tools" }, search,
        h("span", { class: "fll-muted small" }, list.length + " of " + rows.length + " people"),
        h("span", { style: "flex:1" }),
        h("button", { class: "fll-tool-btn", type: "button", title: "Smaller text", onclick: () => { sh.size = Math.max(11, sh.size - 2); render(); } }, "A−"),
        h("button", { class: "fll-tool-btn", type: "button", title: "Bigger text", onclick: () => { sh.size = Math.min(32, sh.size + 2); render(); } }, "A+")),
      rows.length ? table : h("p", { class: "fll-muted" }, "No responses yet."));
  }

  // Read-out mode: one person at a time, large, to read names and answers aloud.
  function viewReadOut(f, rows) {
    if (!rows.length) return h("p", { class: "fll-muted" }, "No responses yet.");
    const list = rows.slice().sort((a, b) => a.name.localeCompare(b.name));
    const i = Math.min(Math.max(0, state.readIdx), list.length - 1);
    const r = list[i];
    const go = (n) => { state.readIdx = (n + list.length) % list.length; render(); };
    return h("div", { class: "readout" },
      h("div", { class: "readout-nav" },
        h("button", { class: "fll-tool-btn", type: "button", onclick: () => go(i - 1) }, icon("fa-arrow-left"), " Previous"),
        h("span", { class: "fll-muted" }, (i + 1) + " of " + list.length),
        h("button", { class: "btn primary fll-small-btn", type: "button", onclick: () => go(i + 1) }, "Next ", icon("fa-arrow-right"))),
      h("div", { class: "readout-name" }, r.name, whoLabel(r) ? h("span", { class: "readout-who" }, whoLabel(r)) : null),
      f.questions.map((q) => h("div", { class: "readout-q" }, h("div", { class: "readout-label" }, q.label),
        h("div", { class: "readout-ans" + (cellText(q, r.answers[q.id]) ? "" : " empty") }, cellText(q, r.answers[q.id]) || "(no answer)"))));
  }
  document.addEventListener("keydown", (e) => {
    if (state.view !== "results" || state.resTab !== "read" || /INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || "")) return;
    if (e.key === "ArrowRight") { state.readIdx++; render(); }
    if (e.key === "ArrowLeft") { state.readIdx--; render(); }
  });

  function csv(f, rows) {
    const esc = (v) => '"' + String(v === undefined || v === null ? "" : v).replace(/"/g, '""') + '"';
    const head = ["Submitted", "Name", "Answered as"].concat(f.questions.map((q) => q.label));
    const lines = [head.map(esc).join(",")].concat(rows.map((r) => [when(r.at), r.name, r.who === "self" ? (r.role === "kid" ? "Student" : r.role) : r.who]
      .concat(f.questions.map((q) => { const v = r.answers[q.id]; return Array.isArray(v) ? v.join("; ") : v; })).map(esc).join(",")));
    const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv" });
    const a = h("a", { href: URL.createObjectURL(blob), download: f.title.replace(/[^\w\- ]+/g, "").trim() + " responses.csv" });
    document.body.append(a); a.click(); a.remove();
  }

  function viewResults() {
    const { form: f, responses: rows } = state.results;
    const tab = state.resTab || "summary";
    const tabs = h("div", { class: "res-tabs", role: "tablist" }, [["summary", "Summary", "fa-chart-simple"], ["sheet", "Spreadsheet", "fa-table"], ["read", "Read out", "fa-microphone"]]
      .map(([k, l, ic]) => h("button", { type: "button", role: "tab", class: tab === k ? "on" : "", "aria-selected": tab === k ? "true" : "false",
        onclick: () => { state.resTab = k; try { history.replaceState(null, "", "?f=" + f.id + "&view=" + k); } catch (e) { /* ignore */ } render(); } }, icon(ic), " ", l)));
    const card = h("div", { class: "fll-card form-card" + (tab === "summary" ? "" : " wide") }, h("h3", {}, icon("fa-chart-simple"), " ", f.title),
      h("p", { class: "fll-muted" }, rows.length + " response" + (rows.length === 1 ? "" : "s"),
        f.byRole === "coach" ? (f.shareResults ? " · shared with the Captain and Vice Captain" : " · only the coach sees these results") : " · seen by the coach, Captain and Vice Captain"),
      h("div", { class: "res-bar" }, tabs,
        h("span", { style: "flex:1" }),
        h("a", { class: "fll-tool-btn", href: "?f=" + f.id + "&view=" + (tab === "summary" ? "sheet" : tab), target: "_blank", rel: "noopener" }, icon("fa-up-right-from-square"), " Open in new tab"),
        h("button", { class: "fll-tool-btn", type: "button", disabled: !rows.length, onclick: () => csv(f, rows) }, icon("fa-file-csv"), " Download CSV")));
    if (tab === "sheet") { card.append(viewSheet(f, rows)); return card; }
    if (tab === "read") { card.append(viewReadOut(f, rows)); return card; }
    for (const q of f.questions) {
      const vals = rows.map((r) => r.answers[q.id]).filter((v) => v !== undefined && v !== "" && !(Array.isArray(v) && !v.length));
      const block = h("div", { class: "form-res" }, h("b", {}, q.label), h("div", { class: "fll-muted small" }, vals.length + " answer" + (vals.length === 1 ? "" : "s")));
      if (["choice", "checks", "dropdown", "scale"].includes(q.type)) {
        const opts = q.type === "scale" ? ["1", "2", "3", "4", "5"] : q.options;
        const count = (o) => vals.filter((v) => Array.isArray(v) ? v.includes(o) : String(v) === o).length;
        const max = Math.max(1, ...opts.map(count));
        block.append(h("div", { class: "form-bars" }, opts.map((o) => {
          const n = count(o);
          return h("div", { class: "form-bar" }, h("span", { class: "lbl" }, o), h("span", { class: "track" }, h("span", { class: "fill", style: "width:" + (n / max * 100) + "%" })),
            h("span", { class: "n" }, n + (vals.length ? " (" + Math.round(n / vals.length * 100) + "%)" : "")));
        })));
        if (q.type === "scale" && vals.length) block.append(h("div", { class: "small" }, "Average: ", (vals.reduce((a, b) => a + Number(b), 0) / vals.length).toFixed(1)));
      } else {
        block.append(h("ul", { class: "form-texts" }, rows.filter((r) => r.answers[q.id]).map((r) =>
          h("li", {}, q.type === "date" ? day(r.answers[q.id]) : r.answers[q.id], h("span", { class: "fll-muted small" }, " — " + r.name)))));
      }
      card.append(block);
    }
    const table = h("div", { class: "form-table-wrap" }, h("table", { class: "form-table" },
      h("thead", {}, h("tr", {}, h("th", {}, "Name"), h("th", {}, "When"), f.questions.map((q) => h("th", {}, q.label)),
        state.results.canDelete ? h("th", {}, "") : null)),
      h("tbody", {}, rows.map((r) => h("tr", {}, h("td", {}, r.name), h("td", {}, when(r.at)),
        f.questions.map((q) => { const v = r.answers[q.id]; return h("td", {}, Array.isArray(v) ? v.join(", ") : q.type === "date" ? day(v) : (v || "")); }),
        state.results.canDelete ? h("td", {}, delBtn(f, r)) : null)))));
    card.append(h("h4", { class: "form-sub" }, "Every response"), rows.length ? table : h("p", { class: "fll-muted" }, "No responses yet."));
    return card;
  }

  /* ---------- start ---------- */
  async function loadList() {
    try { const r = await api("forms_list"); state.forms = r.forms; state.me = r.me; }
    catch (err) { if (err.status === 401) return renderLogin(); state.msg = err.message; }
    render();
  }
  async function logout() {
    try { await api("logout", { method: "POST" }); } catch (e) { /* ignore */ }
    state.me = null; renderLogin();
  }
  async function start() {
    root.replaceChildren(h("p", { class: "fll-muted" }, "Loading…"));
    await loadList();
    if (!state.me) return;
    const params = new URLSearchParams(location.search);
    const id = params.get("f"), view = params.get("view");
    const f = id && state.forms.find((x) => x.id === id);
    if (f && view && f.canResults) openResults(id, ["summary", "sheet", "read"].includes(view) ? view : "sheet");
    else if (f) openForm(id);
  }
  (async function init() {
    try {
      const st = await api("status");
      if (!st.ready) { root.replaceChildren(h("p", { class: "fll-card" }, "The team server is not set up yet.")); return; }
      await api("me");
      await start();
    } catch (err) { renderLogin(); }
  })();
})();
