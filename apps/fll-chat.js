/* Team Chat (fll-chat.html): Slack-style channels for the Mechanical Masters team.
   - Kids, mentors and the coach log in with their FLL logins. No private messages:
     every channel can be read by the whole team and the coach.
   - Channels, threads, emoji reactions, @mentions, unread dots, edit/delete own messages,
     photos, pinned messages, polls and search. Coach/mentors can delete any message;
     the coach adds channels and can pause a student's chat.
   - Live updates by polling a cheap change counter (chat_sync) every few seconds. */
(function () {
  "use strict";

  const root = document.getElementById("chatApp");
  if (!root) return;

  const EMOJI = ["\u{1F44D}", "❤️", "\u{1F602}", "\u{1F389}", "\u{1F62E}", "\u{1F916}", "\u{1F525}", "✅", "\u{1F440}", "\u{1F64C}"];
  const POLL_MS = 5000, POLL_HIDDEN_MS = 45000;
  const IMG_MAX_CHARS = 235000;

  const state = {
    me: null, channels: [], cur: null, view: "channel", msgs: [], pinned: [], canPin: false,
    showPins: false, thread: null, members: [], memberMap: {}, mentions: 0, mentionList: [],
    search: { q: "", results: null }, revs: {}, seen: {}, menSeen: 0, editing: null,
    pendingImg: { main: null, thread: null }, msg: "", muted: [], adminOpen: false
  };
  const imgCache = {};
  let pollTimer = null, syncing = false;

  /* ---------- helpers ---------- */

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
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
  const icon = (name) => h("i", { class: "fa-solid " + name, "aria-hidden": "true" });

  async function api(action, opts = {}) {
    const method = opts.method || "GET";
    const q = opts.query ? "&" + new URLSearchParams(opts.query).toString() : "";
    const res = await fetch("/api/fll?action=" + action + q, {
      method,
      credentials: "same-origin",
      headers: method === "POST" ? { "Content-Type": "application/json", "X-FLL-Request": "1" } : {},
      body: method === "POST" ? JSON.stringify(opts.body || {}) : undefined
    });
    let data = {};
    try { data = await res.json(); } catch (e) { /* not JSON */ }
    if (!res.ok) {
      const err = new Error(data.error || "Something went wrong. Try again.");
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function store(key, value) {
    try {
      if (value === undefined) return JSON.parse(localStorage.getItem(key) || "null");
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) { /* private mode */ }
    return null;
  }
  const seenKey = () => "fllChatSeen:" + (state.me ? state.me.u : "");

  function flash(text) {
    state.msg = text;
    const bar = document.getElementById("chatFlash");
    if (bar) { bar.textContent = text; bar.hidden = !text; }
    if (text) setTimeout(() => { if (state.msg === text) flash(""); }, 6000);
  }

  function colorFor(u) {
    let n = 0;
    for (const c of u || "") n = (n * 31 + c.charCodeAt(0)) >>> 0;
    return "hsl(" + (n % 360) + " 70% 55%)";
  }
  function initials(name) {
    return (name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
  }
  function niceTime(ts) {
    const d = new Date(ts * 1000);
    return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  function dayLabel(ts) {
    const d = new Date(ts * 1000), now = new Date();
    const key = (x) => x.toDateString();
    const y = new Date(now); y.setDate(now.getDate() - 1);
    if (key(d) === key(now)) return "Today";
    if (key(d) === key(y)) return "Yesterday";
    return d.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" });
  }
  function fullTime(ts) {
    return new Date(ts * 1000).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  }
  const chanById = (id) => state.channels.find((c) => c.id === id);
  const nameOf = (u) => (state.memberMap[u] && state.memberMap[u].name) || u;

  // Safe text formatting: links, `code`, *bold*, _italic_, @mentions. Never uses innerHTML.
  function fmt(text) {
    const out = [];
    const re = /(https?:\/\/[^\s<>"]+[^\s<>".,!?)])|`([^`\n]+)`|\*([^*\n]+)\*|(^|[\s(])_([^_\n]+)_(?=$|[\s.,!?)])|@([A-Za-z0-9_.-]{2,24})/g;
    (text || "").split("\n").forEach((line, i) => {
      if (i) out.push(h("br"));
      let last = 0, m;
      re.lastIndex = 0;
      while ((m = re.exec(line))) {
        if (m.index > last) out.push(line.slice(last, m.index));
        if (m[1]) out.push(h("a", { href: m[1], target: "_blank", rel: "noopener noreferrer" }, m[1]));
        else if (m[2]) out.push(h("code", {}, m[2]));
        else if (m[3]) out.push(h("strong", {}, m[3]));
        else if (m[5]) { out.push(m[4] || ""); out.push(h("em", {}, m[5])); }
        else if (m[6]) {
          const u = m[6].toLowerCase();
          const known = state.memberMap[u] || u === "here" || u === "team";
          out.push(known ? h("span", { class: "chat-at" + (state.me && u === state.me.u ? " me" : ""),
            title: state.memberMap[u] ? state.memberMap[u].name : "everyone" }, "@" + m[6]) : "@" + m[6]);
        }
        last = re.lastIndex;
      }
      if (last < line.length) out.push(line.slice(last));
    });
    return out;
  }

  // Shrink a photo in the browser so it fits the server limit.
  function shrinkImage(file) {
    return new Promise((resolve, reject) => {
      if (!/^image\//.test(file.type)) { reject(new Error("Pick a photo (JPG or PNG).")); return; }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        let scale = Math.min(1, 1280 / Math.max(img.width, img.height));
        let quality = 0.82, data = "";
        for (let i = 0; i < 12; i++) {
          const c = document.createElement("canvas");
          c.width = Math.max(1, Math.round(img.width * scale));
          c.height = Math.max(1, Math.round(img.height * scale));
          const g = c.getContext("2d");
          g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
          g.drawImage(img, 0, 0, c.width, c.height);
          data = c.toDataURL("image/jpeg", quality);
          if (data.length <= IMG_MAX_CHARS) { resolve(data); return; }
          if (quality > 0.55) quality -= 0.1; else scale *= 0.8;
        }
        reject(new Error("That photo is too big, even after shrinking."));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That photo couldn't be opened.")); };
      img.src = url;
    });
  }

  /* ---------- data ---------- */

  async function loadMembers() {
    try {
      state.members = (await api("chat_members")).members;
      state.memberMap = Object.fromEntries(state.members.map((m) => [m.u, m]));
    } catch (e) { /* mentions just won't autocomplete */ }
  }

  async function sync() {
    if (syncing) return;
    syncing = true;
    try {
      const r = await api("chat_sync");
      state.me = r.me;
      state.channels = r.channels;
      state.mentions = r.mentions;
      if (!state.seen.__init) {
        state.seen = store(seenKey()) || {};
        if (!state.seen.__init) {   // first visit: start with everything read
          state.channels.forEach((c) => { state.seen[c.id] = c.last; });
          state.seen.__men = r.mentions;
          state.seen.__init = 1;
          store(seenKey(), state.seen);
        }
        state.menSeen = state.seen.__men || 0;
      }
      if (!state.cur || !chanById(state.cur)) state.cur = state.channels[0] && state.channels[0].id;
      const c = chanById(state.cur);
      if (c && state.revs[c.id] !== c.rev) {
        state.revs[c.id] = c.rev;
        await loadChannel(false);
        if (state.thread) await loadThread(state.thread.root.id, false);
      }
      renderSidebar();
      updateTitle();
    } catch (err) {
      if (err.status === 401 || err.status === 403) { stopPolling(); state.me = null; renderLogin(err.status === 403 ? err.message : ""); }
    } finally {
      syncing = false;
    }
  }

  async function loadChannel(resetScroll) {
    const list = document.getElementById("chatList");
    const nearBottom = !list || list.scrollHeight - list.scrollTop - list.clientHeight < 120;
    const r = await api("chat_channel", { query: { ch: state.cur } });
    state.msgs = r.messages;
    state.pinned = r.pinned;
    state.canPin = r.canPin;
    const c = chanById(state.cur);
    if (c && state.view === "channel" && !document.hidden) markSeen(c);
    renderMain(resetScroll || nearBottom);
  }

  async function loadThread(id, scroll = true) {
    const r = await api("chat_thread", { query: { id } });
    state.thread = r;
    renderThread(scroll);
  }

  function markSeen(c) {
    if ((state.seen[c.id] || 0) < c.last) {
      state.seen[c.id] = c.last;
      store(seenKey(), state.seen);
    }
  }

  function updateTitle() {
    const unread = state.channels.filter((c) => c.last > (state.seen[c.id] || 0)).length;
    const men = Math.max(0, state.mentions - state.menSeen);
    document.title = (men ? "(" + men + ") " : unread ? "• " : "") + "Team Chat | Mechanical Masters";
  }

  function startPolling() {
    stopPolling();
    const tick = async () => {
      await sync();
      pollTimer = setTimeout(tick, document.hidden ? POLL_HIDDEN_MS : POLL_MS);
    };
    pollTimer = setTimeout(tick, POLL_MS);
  }
  function stopPolling() { clearTimeout(pollTimer); pollTimer = null; }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && state.me) { sync(); } });

  async function act(action, body) {
    try {
      const r = await api(action, { method: "POST", body });
      flash("");
      return r;
    } catch (err) {
      flash(err.message);
      if (err.status === 401) { state.me = null; renderLogin(); }
      return null;
    }
  }

  async function edit(id, body) {
    const r = await act("chat_edit", { id, ...body });
    if (r) await refreshAfterChange();
    return r;
  }
  async function refreshAfterChange() {
    await loadChannel(false);
    if (state.thread) await loadThread(state.thread.root.id, false);
    if (state.view === "search" && state.search.q) await runSearch(state.search.q);
  }

  /* ---------- login ---------- */

  function renderLogin(note) {
    stopPolling();
    const msg = h("p", { class: "fll-msg", role: "alert" }, note || "");
    const user = h("input", { type: "text", autocomplete: "username", autocapitalize: "none", spellcheck: "false", required: true });
    const pass = h("input", { type: "password", autocomplete: "current-password", required: true });
    const btn = h("button", { class: "btn primary", type: "submit" }, icon("fa-right-to-bracket"), " Log in");
    root.replaceChildren(h("div", { class: "fll-login" },
      h("div", { class: "fll-card fll-login-card" },
        h("div", { class: "fll-login-icon" }, icon("fa-comments")),
        h("h3", {}, "Team Chat"),
        h("p", { class: "fll-muted" }, "Students: log in with your FLL login. Mentors and the coach: use your own login. " +
          "Everything here can be seen by the whole team and the coach, so keep it kind and on topic."),
        h("form", { class: "fll-login-form", onsubmit: async (e) => {
          e.preventDefault();
          btn.disabled = true; msg.textContent = "Checking…";
          try {
            await api("login", { method: "POST", body: { username: user.value, password: pass.value } });
            await start();
          } catch (err) { msg.textContent = err.message; btn.disabled = false; }
        } },
          h("label", {}, "Username"), user, h("label", {}, "Password"), pass, btn, msg))));
  }

  /* ---------- layout ---------- */

  function renderShell() {
    root.replaceChildren(
      h("div", { class: "chat-app" + (state.thread ? " has-thread" : "") },
        h("aside", { class: "chat-side", id: "chatSide" }),
        h("section", { class: "chat-main", id: "chatMain" }),
        h("section", { class: "chat-thread", id: "chatThread", hidden: !state.thread })),
      h("p", { class: "chat-flash", id: "chatFlash", role: "alert", hidden: true }));
    renderSidebar();
    renderMain(true);
    renderThread(true);
  }

  function renderSidebar() {
    const side = document.getElementById("chatSide");
    if (!side || !state.me) return;
    const men = Math.max(0, state.mentions - state.menSeen);
    const q = h("input", { type: "search", placeholder: "Search messages", value: state.search.q, "aria-label": "Search messages" });
    side.replaceChildren(
      h("div", { class: "chat-me" },
        h("span", { class: "chat-avatar sm", style: "background:" + colorFor(state.me.u) }, initials(state.me.name)),
        h("div", {}, h("strong", {}, state.me.name),
          h("small", {}, state.me.role === "kid" ? "Student" : state.me.role === "mentor" ? "Mentor" : "Coach")),
        h("button", { class: "chat-icon-btn", type: "button", title: "Log out", onclick: logout }, icon("fa-right-from-bracket"))),
      h("form", { class: "chat-search", onsubmit: (e) => { e.preventDefault(); openSearch(q.value); } }, icon("fa-magnifying-glass"), q),
      h("button", { class: "chat-nav" + (state.view === "mentions" ? " on" : "") + (men ? " unread" : ""), type: "button", onclick: openMentions },
        icon("fa-at"), " Mentions", men ? h("span", { class: "chat-badge" }, String(men)) : null),
      h("div", { class: "chat-side-head" }, "Channels",
        state.me.role === "coach" ? h("button", { class: "chat-icon-btn", type: "button", title: "Manage channels & chat",
          onclick: () => { state.adminOpen = !state.adminOpen; state.view = "channel"; renderMain(false); } }, icon("fa-gear")) : null),
      ...state.channels.map((c) => {
        const unread = c.last > (state.seen[c.id] || 0) && !(c.id === state.cur && state.view === "channel");
        return h("button", { class: "chat-nav" + (c.id === state.cur && state.view === "channel" ? " on" : "") + (unread ? " unread" : ""),
          type: "button", onclick: () => openChannel(c.id) },
          c.readonly ? icon("fa-bullhorn") : h("span", { class: "chat-hash" }, "#"), " ", c.name,
          unread ? h("span", { class: "chat-dot", "aria-label": "new messages" }) : null);
      }),
      h("p", { class: "chat-side-note" }, icon("fa-shield-heart"), " Everyone on the team and the coach can see every channel."));
  }

  function channelHeader(c) {
    return h("header", { class: "chat-head" },
      h("button", { class: "chat-icon-btn chat-menu-btn", type: "button", title: "Channels", onclick: () => document.getElementById("chatSide").classList.toggle("open") }, icon("fa-bars")),
      h("div", { class: "chat-head-title" },
        h("strong", {}, c.readonly ? "" : "# ", c.name),
        c.topic ? h("span", { class: "chat-topic" }, c.topic) : null),
      h("button", { class: "chat-head-btn" + (state.showPins ? " on" : ""), type: "button", onclick: () => { state.showPins = !state.showPins; renderMain(false); } },
        icon("fa-thumbtack"), " ", String(state.pinned.length)));
  }

  // Redrawing replaces the text boxes; put the cursor back where the user was typing.
  function keepFocus(draw) {
    const a = document.activeElement;
    const sel = a && a.matches && a.matches("#chatMain .chat-input, #chatThread .chat-input, .chat-edit-box")
      ? (a.closest("#chatThread") ? "#chatThread " : "#chatMain ") + (a.classList.contains("chat-edit-box") ? ".chat-edit-box" : ".chat-input") : null;
    const pos = sel ? [a.selectionStart, a.selectionEnd] : null;
    draw();
    if (sel) {
      const b = document.querySelector(sel);
      if (b) { b.focus(); try { b.setSelectionRange(pos[0], pos[1]); } catch (e) { /* ignore */ } }
    }
  }

  function renderMain(scrollBottom) {
    keepFocus(() => drawMain(scrollBottom));
  }

  function drawMain(scrollBottom) {
    const main = document.getElementById("chatMain");
    if (!main || !state.me) return;
    if (state.view === "mentions") return renderMentions(main);
    if (state.view === "search") return renderSearch(main);
    const c = chanById(state.cur);
    if (!c) { main.replaceChildren(h("p", { class: "fll-muted chat-empty" }, "No channels yet.")); return; }
    const list = h("div", { class: "chat-list", id: "chatList" });
    let lastDay = "", prev = null;
    if (!state.msgs.length) list.append(h("div", { class: "chat-empty" }, icon("fa-comments"),
      h("p", {}, "This is the start of #", c.name, ". Say hi!")));
    for (const m of state.msgs) {
      const day = dayLabel(m.ts);
      if (day !== lastDay) { list.append(h("div", { class: "chat-day" }, h("span", {}, day))); lastDay = day; prev = null; }
      const compact = prev && prev.u === m.u && m.ts - prev.ts < 300 && !prev.deleted && !m.deleted && !prev.replies;
      list.append(messageEl(m, { compact, inThread: false }));
      prev = m;
    }
    const kids = [channelHeader(c)];
    if (state.adminOpen && state.me.role === "coach") kids.push(adminPanel());
    if (state.showPins) kids.push(pinsPanel());
    kids.push(list, composerFor("main", c));
    main.replaceChildren(...kids);
    if (scrollBottom) list.scrollTop = list.scrollHeight;
  }

  function pinsPanel() {
    return h("div", { class: "chat-pins" },
      h("div", { class: "chat-pins-head" }, icon("fa-thumbtack"), " Pinned in this channel",
        h("button", { class: "chat-icon-btn", type: "button", title: "Close", onclick: () => { state.showPins = false; renderMain(false); } }, icon("fa-xmark"))),
      state.pinned.length ? state.pinned.map((m) => messageEl(m, { compact: false, inThread: false, pinView: true }))
        : h("p", { class: "fll-muted small" }, state.canPin ? "Nothing pinned yet. Use the pin button on a message to keep it here." :
          "Nothing pinned yet. The coach, mentors and captains can pin important messages."));
  }

  function renderThread(scroll) {
    keepFocus(() => drawThread(scroll));
  }

  function drawThread(scroll) {
    const pane = document.getElementById("chatThread");
    const app = root.querySelector(".chat-app");
    if (!pane) return;
    pane.hidden = !state.thread;
    if (app) app.classList.toggle("has-thread", !!state.thread);
    if (!state.thread) { pane.replaceChildren(); return; }
    const t = state.thread;
    const c = chanById(t.root.ch) || { name: "", id: t.root.ch };
    const list = h("div", { class: "chat-list" },
      messageEl(t.root, { compact: false, inThread: true, isRoot: true }),
      h("div", { class: "chat-day" }, h("span", {}, t.replies.length + (t.replies.length === 1 ? " reply" : " replies"))),
      t.replies.map((m) => messageEl(m, { compact: false, inThread: true })));
    pane.replaceChildren(
      h("header", { class: "chat-head" },
        h("div", { class: "chat-head-title" }, h("strong", {}, "Thread"), h("span", { class: "chat-topic" }, "#" + c.name)),
        h("button", { class: "chat-icon-btn", type: "button", title: "Close thread", onclick: () => { state.thread = null; renderThread(); } }, icon("fa-xmark"))),
      list,
      t.root.deleted ? null : composerFor("thread", c));
    if (scroll) list.scrollTop = list.scrollHeight;
  }

  /* ---------- one message ---------- */

  function messageEl(m, opts) {
    const mine = state.me && m.u === state.me.u;
    const roleTag = m.role === "coach" ? h("span", { class: "chat-role coach" }, "Coach") :
      m.role === "mentor" ? h("span", { class: "chat-role" }, "Mentor") : null;
    const body = h("div", { class: "chat-body" });
    if (m.deleted) {
      body.append(h("p", { class: "chat-deleted" }, icon("fa-ban"), m.deletedBy ? " Removed by " + m.deletedBy : " This message was deleted."));
    } else if (state.editing === m.id) {
      body.append(editForm(m));
    } else {
      if (m.text) body.append(h("div", { class: "chat-text" }, fmt(m.text), m.edited ? h("span", { class: "chat-edited" }, " (edited)") : null));
      if (m.img) body.append(photoEl(m));
      if (m.poll) body.append(pollEl(m));
      const reacts = Object.entries(m.reactions || {}).filter(([, who]) => who.length);
      if (reacts.length) {
        body.append(h("div", { class: "chat-reacts" }, reacts.map(([e, who]) =>
          h("button", { class: "chat-react" + (who.includes(state.me.u) ? " mine" : ""), type: "button",
            title: who.map(nameOf).join(", "), onclick: () => edit(m.id, { op: "react", emoji: e }) }, e, " ", String(who.length))),
          h("button", { class: "chat-react add", type: "button", title: "Add reaction", onclick: (ev) => emojiPicker(ev.currentTarget, (e) => edit(m.id, { op: "react", emoji: e })) }, icon("fa-face-smile"), "+")));
      }
    }
    if (!opts.inThread && !opts.pinView && m.replies) {
      body.append(h("button", { class: "chat-replies", type: "button", onclick: () => loadThread(m.id) },
        icon("fa-comment-dots"), " ", m.replies + (m.replies === 1 ? " reply" : " replies"),
        m.replyBy && m.replyBy.length ? h("span", { class: "chat-reply-by" }, " · " + m.replyBy.join(", ")) : null,
        m.lastReply ? h("span", { class: "chat-reply-by" }, " · last " + fullTime(m.lastReply)) : null));
    }
    if (opts.pinView) {
      body.append(h("button", { class: "chat-replies", type: "button", onclick: () => { state.showPins = false; loadThread(m.id); } },
        icon("fa-arrow-up-right-from-square"), " Open"));
    }
    const actions = m.deleted || opts.pinView ? null : h("div", { class: "chat-actions" },
      h("button", { type: "button", title: "React", onclick: (ev) => emojiPicker(ev.currentTarget, (e) => edit(m.id, { op: "react", emoji: e })) }, icon("fa-face-smile")),
      !opts.inThread ? h("button", { type: "button", title: "Reply in thread", onclick: () => loadThread(m.id) }, icon("fa-comment-dots")) : null,
      state.canPin && !m.parent ? h("button", { type: "button", title: m.pinned ? "Unpin" : "Pin to channel",
        onclick: () => edit(m.id, { op: m.pinned ? "unpin" : "pin" }) }, icon("fa-thumbtack")) : null,
      mine ? h("button", { type: "button", title: "Edit", onclick: () => { state.editing = m.id; state.editDraft = undefined; refreshViews(); } }, icon("fa-pen")) : null,
      mine || (state.me && state.me.canModerate) ? h("button", { type: "button", title: mine ? "Delete" : "Remove (moderator)",
        onclick: () => { if (confirm(mine ? "Delete this message?" : "Remove " + m.name + "'s message for everyone?")) edit(m.id, { op: "delete" }); } }, icon("fa-trash")) : null);
    const time = h("span", { class: "chat-time", title: fullTime(m.ts) }, niceTime(m.ts));
    if (opts.compact) {
      return h("div", { class: "chat-msg compact" + (mine ? " mine" : ""), "data-id": m.id },
        h("div", { class: "chat-gutter" }, time), h("div", { class: "chat-content" }, body), actions);
    }
    return h("div", { class: "chat-msg" + (mine ? " mine" : "") + (m.pinned && !opts.pinView ? " pinned" : ""), "data-id": m.id },
      h("span", { class: "chat-avatar", style: "background:" + colorFor(m.u) }, initials(m.name)),
      h("div", { class: "chat-content" },
        h("div", { class: "chat-meta" }, h("strong", {}, m.name), roleTag, time,
          m.pinned && !opts.pinView ? h("span", { class: "chat-pinned" }, icon("fa-thumbtack"), " pinned") : null,
          opts.pinView || state.view !== "channel" ? h("span", { class: "chat-where" }, "#" + ((chanById(m.ch) || {}).name || "")) : null),
        body),
      actions);
  }

  function refreshViews() { renderMain(false); renderThread(false); }

  function editForm(m) {
    const ta = h("textarea", { rows: "3", class: "chat-edit-box" });
    const fresh = state.editDraft === undefined;
    ta.value = fresh ? (m.text || "") : state.editDraft;
    ta.addEventListener("input", () => { state.editDraft = ta.value; });
    if (fresh) {
      state.editDraft = ta.value;
      setTimeout(() => { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }, 0);
    }
    const save = async () => { const r = await edit(m.id, { op: "edit", text: ta.value }); if (r) { state.editing = null; state.editDraft = undefined; refreshViews(); } };
    ta.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); save(); }
      if (e.key === "Escape") { state.editing = null; state.editDraft = undefined; refreshViews(); }
    });
    return h("div", { class: "chat-edit" }, ta,
      h("div", { class: "chat-edit-btns" },
        h("button", { class: "fll-tool-btn", type: "button", onclick: () => { state.editing = null; state.editDraft = undefined; refreshViews(); } }, "Cancel"),
        h("button", { class: "btn primary fll-small-btn", type: "button", onclick: save }, "Save")));
  }

  function photoEl(m) {
    const img = h("img", { class: "chat-photo", alt: "Photo from " + m.name, loading: "lazy" });
    const show = (src) => {
      const list = img.closest(".chat-list");
      const atBottom = !list || list.scrollHeight - list.scrollTop - list.clientHeight < 150;
      img.addEventListener("load", () => { if (list && atBottom) list.scrollTop = list.scrollHeight; }, { once: true });
      img.src = src;
    };
    if (imgCache[m.id]) show(imgCache[m.id]);
    else api("chat_img", { query: { id: m.id } }).then((r) => { imgCache[m.id] = r.data; show(r.data); })
      .catch(() => { img.replaceWith(h("p", { class: "fll-muted small" }, "Photo not available.")); });
    img.addEventListener("click", () => { if (img.src) lightbox(img.src); });
    return img;
  }

  function lightbox(src) {
    const box = h("div", { class: "chat-lightbox", role: "dialog", "aria-label": "Photo", onclick: () => box.remove() },
      h("img", { src, alt: "" }), h("button", { class: "chat-icon-btn", type: "button", title: "Close" }, icon("fa-xmark")));
    document.addEventListener("keydown", function esc(e) { if (e.key === "Escape") { box.remove(); document.removeEventListener("keydown", esc); } });
    document.body.append(box);
  }

  function pollEl(m) {
    const p = m.poll, sess = p.session, done = p.decided;
    const total = p.options.reduce((n, o) => n + o.votes.length, 0);
    const top = Math.max(0, ...p.options.map((o) => o.votes.length));
    const canDecide = sess && !done && state.me.canPlan;
    const confirm1 = async (k) => {
      const o = p.options[k];
      const what = sess.title || TYPES[sess.type] || "the session";
      if (!window.confirm("Confirm " + what + " on " + o.t + "?\n\nThis adds it to Team Corner as Confirmed and emails all parents.")) return;
      const r = await edit(m.id, { op: "decide", option: k });
      if (r && r.message.poll.decided) {
        const d = r.message.poll.decided;
        flash(d.emailError ? "Confirmed and added to Team Corner, but the email didn't go out: " + d.emailError
          : "Confirmed! Added to Team Corner and emailed " + d.emailed + " parent" + (d.emailed === 1 ? "" : "s") + ".");
      }
    };
    return h("div", { class: "chat-poll" + (sess ? " session" : "") },
      sess ? h("div", { class: "chat-poll-tag" }, icon("fa-calendar-plus"), " Session poll \u00b7 ", sess.title || TYPES[sess.type] || "Team session",
        sess.place ? " \u00b7 " + sess.place : "") : null,
      h("div", { class: "chat-poll-q" }, icon(sess ? "fa-calendar-days" : "fa-square-poll-horizontal"), " ", p.q),
      sess && sess.note ? h("div", { class: "fll-muted small" }, sess.note) : null,
      p.options.map((o, k) => {
        const pct = total ? Math.round((o.votes.length / total) * 100) : 0;
        const mineVote = o.votes.includes(state.me.u);
        const won = done && done.option === k;
        const opt = h("button", { class: "chat-poll-opt" + (mineVote ? " mine" : "") + (won ? " won" : ""), type: "button", disabled: !!done,
          title: o.votes.length ? o.votes.map(nameOf).join(", ") : "No votes yet",
          onclick: () => edit(m.id, { op: "vote", option: k }) },
          h("span", { class: "chat-poll-bar", style: "width:" + pct + "%" }),
          h("span", { class: "chat-poll-t" }, won ? icon("fa-calendar-check") : mineVote ? icon("fa-circle-check") : icon("fa-circle"), " ", o.t),
          h("span", { class: "chat-poll-n" }, o.votes.length + " \u00b7 " + pct + "%"));
        if (!canDecide) return opt;
        return h("div", { class: "chat-poll-row" }, opt,
          h("button", { class: "chat-decide" + (o.votes.length === top && top > 0 ? " lead" : ""), type: "button",
            title: "Confirm this date and email parents", onclick: () => confirm1(k) }, icon("fa-paper-plane"), " Confirm & email parents"));
      }),
      done ? h("div", { class: "chat-poll-done" }, icon("fa-circle-check"), " Confirmed by ", done.by, ": ", p.options[done.option].t,
        " \u00b7 added to Team Corner", done.emailed ? " \u00b7 emailed " + done.emailed + " parents" : done.emailError ? " \u00b7 email not sent" : "")
        : h("div", { class: "fll-muted small" }, total + (total === 1 ? " vote" : " votes") + " \u00b7 tap a choice to vote, tap again to take it back" +
          (sess && !state.me.canPlan ? " \u00b7 the coach or a captain confirms the final date" : "")));
  }

  /* ---------- emoji picker ---------- */

  function emojiPicker(anchor, onPick) {
    document.querySelectorAll(".chat-emoji-pop").forEach((p) => p.remove());
    const pop = h("div", { class: "chat-emoji-pop", role: "menu" },
      EMOJI.map((e) => h("button", { type: "button", role: "menuitem", onclick: (ev) => { ev.stopPropagation(); pop.remove(); onPick(e); } }, e)));
    document.body.append(pop);
    const r = anchor.getBoundingClientRect();
    pop.style.top = Math.max(8, r.top + window.scrollY - pop.offsetHeight - 6) + "px";
    pop.style.left = Math.min(window.innerWidth - pop.offsetWidth - 8, Math.max(8, r.left + window.scrollX - 20)) + "px";
    setTimeout(() => document.addEventListener("click", function close(ev) {
      if (!pop.contains(ev.target)) { pop.remove(); document.removeEventListener("click", close); }
    }), 0);
  }

  /* ---------- composer (channel or thread) ---------- */

  const drafts = { main: {}, thread: {} };

  // Keep one composer per channel / thread so live redraws don't wipe a half-filled poll form.
  const composers = {};
  function composerFor(where, c) {
    const key = where + ":" + (where === "main" ? c.id : state.thread.root.id);
    if (!composers[key]) composers[key] = composer(where, c);
    return composers[key];
  }

  const TYPES = { meeting: "Team meeting", zoo: "Zoo visit", fundraiser: "Fundraiser", team_visit: "Visit another team",
    outreach: "Outreach", competition: "Competition", other: "Other activity" };

  function composer(where, c) {
    const kidReadonly = c.readonly && state.me.role === "kid" && where === "main";
    if (kidReadonly) {
      return h("div", { class: "chat-compose locked" }, icon("fa-bullhorn"),
        " Only the coach and mentors post in #" + c.name + ". You can react and reply in threads.");
    }
    const draftKey = where === "main" ? c.id : (state.thread ? state.thread.root.id : "");
    const ta = h("textarea", { rows: "1", class: "chat-input", placeholder: where === "main" ? "Message #" + c.name : "Reply…",
      "aria-label": where === "main" ? "Message #" + c.name : "Reply in thread" });
    ta.value = drafts[where][draftKey] || "";
    const pop = h("div", { class: "chat-mention-pop", hidden: true });
    const preview = h("div", { class: "chat-img-preview" });
    const pollBox = h("div", { class: "chat-poll-form", hidden: true });
    const fileIn = h("input", { type: "file", accept: "image/*", hidden: true });
    let menu = [], sel = 0;

    const grow = () => { ta.style.height = "auto"; ta.style.height = Math.min(180, ta.scrollHeight) + "px"; };
    setTimeout(grow, 0);

    function showPreview() {
      const data = state.pendingImg[where];
      preview.replaceChildren(data ? h("div", { class: "chat-img-chip" }, h("img", { src: data, alt: "Photo to send" }),
        h("button", { class: "chat-icon-btn", type: "button", title: "Remove photo", onclick: () => { state.pendingImg[where] = null; showPreview(); } }, icon("fa-xmark"))) : "");
    }
    showPreview();

    fileIn.addEventListener("change", async () => {
      const f = fileIn.files[0];
      fileIn.value = "";
      if (!f) return;
      flash("Getting the photo ready…");
      try { state.pendingImg[where] = await shrinkImage(f); flash(""); showPreview(); }
      catch (err) { flash(err.message); }
    });

    function mentionQuery() {
      const before = ta.value.slice(0, ta.selectionStart);
      const m = before.match(/(^|\s)@([A-Za-z0-9_.-]{0,24})$/);
      return m ? m[2].toLowerCase() : null;
    }
    function updateMentions() {
      const q = mentionQuery();
      if (q === null) { pop.hidden = true; return; }
      const extra = state.me.role !== "kid" ? [{ u: "here", name: "Everyone in the team", role: "all" }] : [];
      menu = state.members.concat(extra).filter((m) => m.u !== state.me.u &&
        (m.u.toLowerCase().startsWith(q) || m.name.toLowerCase().split(/\s+/).some((w) => w.startsWith(q)))).slice(0, 7);
      sel = 0;
      if (!menu.length) { pop.hidden = true; return; }
      drawMenu();
      pop.hidden = false;
    }
    function drawMenu() {
      pop.replaceChildren(...menu.map((m, i) => h("button", { type: "button", class: i === sel ? "on" : "",
        onmousedown: (e) => { e.preventDefault(); pick(m); } },
        h("span", { class: "chat-avatar xs", style: "background:" + colorFor(m.u) }, initials(m.name)),
        h("strong", {}, m.name), h("small", {}, " @" + m.u))));
    }
    function pick(m) {
      const pos = ta.selectionStart;
      const before = ta.value.slice(0, pos).replace(/@([A-Za-z0-9_.-]{0,24})$/, "@" + m.u + " ");
      ta.value = before + ta.value.slice(pos);
      ta.setSelectionRange(before.length, before.length);
      pop.hidden = true;
      drafts[where][draftKey] = ta.value;
      ta.focus();
    }

    async function send() {
      const text = ta.value.trim();
      const img = state.pendingImg[where];
      if (!text && !img) return;
      const body = { ch: c.id, text };
      if (img) body.img = img;
      if (where === "thread") body.parent = state.thread.root.id;
      ta.disabled = true;
      const r = await act("chat_post", body);
      ta.disabled = false;
      if (!r) { ta.focus(); return; }
      ta.value = ""; drafts[where][draftKey] = ""; state.pendingImg[where] = null;
      showPreview(); grow();
      if (where === "thread") await loadThread(state.thread.root.id);
      await loadChannel(where === "main");
      const box = document.querySelector(where === "main" ? "#chatMain .chat-input" : "#chatThread .chat-input");
      if (box) box.focus();
    }

    ta.addEventListener("input", () => { drafts[where][draftKey] = ta.value; grow(); updateMentions(); });
    ta.addEventListener("click", updateMentions);
    ta.addEventListener("keydown", (e) => {
      if (!pop.hidden && menu.length) {
        if (e.key === "ArrowDown") { e.preventDefault(); sel = (sel + 1) % menu.length; drawMenu(); return; }
        if (e.key === "ArrowUp") { e.preventDefault(); sel = (sel - 1 + menu.length) % menu.length; drawMenu(); return; }
        if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); pick(menu[sel]); return; }
        if (e.key === "Escape") { pop.hidden = true; return; }
      }
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
    });
    ta.addEventListener("blur", () => setTimeout(() => { pop.hidden = true; }, 150));
    ta.addEventListener("paste", async (e) => {
      const item = [...(e.clipboardData || {}).items || []].find((i) => i.type.startsWith("image/"));
      if (!item) return;
      e.preventDefault();
      try { state.pendingImg[where] = await shrinkImage(item.getAsFile()); showPreview(); } catch (err) { flash(err.message); }
    });

    function openPollForm() {
      if (!pollBox.hidden) { pollBox.hidden = true; return; }
      drawPollForm(state.me.canPlan ? "session" : "plain");
      pollBox.hidden = false;
    }

    function drawPollForm(mode) {
      const session = mode === "session";
      const q = h("input", { type: "text", maxlength: "200", placeholder: session ? "Question (optional), e.g. When should we meet next week?" :
        "Question, e.g. Which attachment should we build first?" });
      const opts = h("div", { class: "chat-poll-opts" });
      const addOpt = () => {
        if (opts.children.length >= 6) return;
        if (session) {
          opts.append(h("div", { class: "chat-slot" },
            h("input", { type: "date", "aria-label": "Date" }),
            h("input", { type: "time", value: "16:00", "aria-label": "Start" }),
            h("span", {}, "to"),
            h("input", { type: "time", value: "18:00", "aria-label": "End" }),
            h("button", { class: "chat-icon-btn", type: "button", title: "Remove", onclick: (e) => { if (opts.children.length > 2) e.currentTarget.parentNode.remove(); } }, icon("fa-xmark"))));
        } else {
          opts.append(h("input", { type: "text", maxlength: "80", placeholder: "Choice " + (opts.children.length + 1) }));
        }
      };
      addOpt(); addOpt();
      const type = h("select", {}, Object.entries(TYPES).map(([id, label]) => h("option", { value: id }, label)));
      const title = h("input", { type: "text", maxlength: "60", placeholder: "Title (optional), e.g. Robot run practice" });
      const place = h("input", { type: "text", maxlength: "60", placeholder: "Place, e.g. Coach's home" });
      const note = h("input", { type: "text", maxlength: "120", placeholder: "Note (optional)" });
      const tabs = state.me.canPlan ? h("div", { class: "chat-poll-tabs" },
        h("button", { type: "button", class: session ? "on" : "", onclick: () => drawPollForm("session") }, icon("fa-calendar-plus"), " Pick a session date"),
        h("button", { type: "button", class: session ? "" : "on", onclick: () => drawPollForm("plain") }, icon("fa-square-poll-horizontal"), " Regular poll")) : null;
      pollBox.replaceChildren(
        tabs || h("strong", {}, icon("fa-square-poll-horizontal"), " New poll"),
        session ? h("p", { class: "fll-muted small" }, "The team votes on the dates. When it's decided, press \u201cConfirm & email parents\u201d on the winner: " +
          "it's added to Team Corner as Confirmed and every parent gets an email.") : null,
        session ? h("div", { class: "chat-session-fields" }, type, title, place, note) : null,
        q, opts,
        h("div", { class: "chat-edit-btns" },
          h("button", { class: "fll-tool-btn", type: "button", onclick: addOpt }, icon("fa-plus"), session ? " Date" : " Choice"),
          h("button", { class: "fll-tool-btn", type: "button", onclick: () => { pollBox.hidden = true; } }, "Cancel"),
          h("button", { class: "btn primary fll-small-btn", type: "button", onclick: async () => {
            let poll;
            if (session) {
              const options = [...opts.querySelectorAll(".chat-slot")].map((row) => {
                const [d, s1, s2] = row.querySelectorAll("input");
                return { date: d.value, start: s1.value, end: s2.value };
              }).filter((o) => o.date);
              poll = { q: q.value, options, session: { type: type.value, title: title.value, place: place.value, note: note.value } };
            } else {
              poll = { q: q.value, options: [...opts.querySelectorAll("input")].map((i) => i.value.trim()).filter(Boolean) };
            }
            const r = await act("chat_post", { ch: c.id, text: "", poll });
            if (r) { pollBox.hidden = true; await loadChannel(true); }
          } }, "Post poll")));
      (session ? title : q).focus();
    }

    return h("div", { class: "chat-compose" },
      pollBox, preview, pop,
      h("div", { class: "chat-compose-row" },
        h("button", { class: "chat-icon-btn", type: "button", title: "Add a photo", onclick: () => fileIn.click() }, icon("fa-image")),
        where === "main" ? h("button", { class: "chat-icon-btn", type: "button", title: "Make a poll", onclick: openPollForm }, icon("fa-square-poll-horizontal")) : null,
        h("button", { class: "chat-icon-btn", type: "button", title: "Emoji", onclick: (ev) => emojiPicker(ev.currentTarget, (e) => {
          const p = ta.selectionStart;
          ta.value = ta.value.slice(0, p) + e + ta.value.slice(p);
          drafts[where][draftKey] = ta.value; ta.focus();
        }) }, icon("fa-face-smile")),
        ta,
        h("button", { class: "chat-send", type: "button", title: "Send (Enter)", onclick: send }, icon("fa-paper-plane")),
        fileIn),
      h("div", { class: "chat-hint" }, "Enter to send · Shift+Enter for a new line · @ to mention · *bold* _italic_ `code`"));
  }

  /* ---------- mentions & search ---------- */

  async function openMentions() {
    state.view = "mentions";
    state.menSeen = state.mentions;
    state.seen.__men = state.mentions;
    store(seenKey(), state.seen);
    renderSidebar(); updateTitle();
    const main = document.getElementById("chatMain");
    main.replaceChildren(h("p", { class: "fll-muted chat-empty" }, "Loading…"));
    try { state.mentionList = (await api("chat_mentions")).messages; } catch (err) { flash(err.message); state.mentionList = []; }
    renderMain(false);
  }

  function resultList(msgs, empty) {
    if (!msgs.length) return h("div", { class: "chat-empty" }, icon("fa-inbox"), h("p", {}, empty));
    return h("div", { class: "chat-results" }, msgs.map((m) => h("div", { class: "chat-result" },
      messageEl(m, { compact: false, inThread: true, pinView: false }),
      h("button", { class: "chat-replies", type: "button", onclick: () => jumpTo(m) }, icon("fa-arrow-right"),
        m.parent ? " Open thread" : " Go to #" + ((chanById(m.ch) || {}).name || "channel")))));
  }

  function renderMentions(main) {
    main.replaceChildren(
      h("header", { class: "chat-head" },
        h("button", { class: "chat-icon-btn chat-menu-btn", type: "button", title: "Channels", onclick: () => document.getElementById("chatSide").classList.toggle("open") }, icon("fa-bars")),
        h("div", { class: "chat-head-title" }, h("strong", {}, "@ Mentions"), h("span", { class: "chat-topic" }, "Messages that mention you"))),
      h("div", { class: "chat-list" }, resultList(state.mentionList, "No one has mentioned you yet.")));
  }

  async function runSearch(q) {
    state.search.q = q;
    try { state.search.results = (await api("chat_search", { query: { q } })).messages; }
    catch (err) { flash(err.message); state.search.results = []; }
  }
  async function openSearch(q) {
    if (!q.trim()) return;
    state.view = "search";
    state.search.results = null;
    renderSidebar(); renderMain(false);
    await runSearch(q.trim());
    renderMain(false);
  }
  function renderSearch(main) {
    main.replaceChildren(
      h("header", { class: "chat-head" },
        h("button", { class: "chat-icon-btn chat-menu-btn", type: "button", title: "Channels", onclick: () => document.getElementById("chatSide").classList.toggle("open") }, icon("fa-bars")),
        h("div", { class: "chat-head-title" }, h("strong", {}, icon("fa-magnifying-glass"), " “", state.search.q, "”"),
          h("span", { class: "chat-topic" }, state.search.results ? state.search.results.length + " found" : "Searching…"))),
      h("div", { class: "chat-list" }, state.search.results ? resultList(state.search.results, "Nothing found. Try other words.") : null));
  }

  async function jumpTo(m) {
    await openChannel(m.ch);
    await loadThread(m.parent || m.id);
  }

  async function openChannel(id) {
    state.view = "channel";
    state.cur = id;
    state.showPins = false;
    state.editing = null; state.editDraft = undefined;
    document.getElementById("chatSide").classList.remove("open");
    const c = chanById(id);
    renderSidebar();
    await loadChannel(true);
    if (c) { state.revs[c.id] = c.rev; markSeen(c); }
    renderSidebar(); updateTitle();
    const box = document.querySelector("#chatMain .chat-input");
    if (box && window.matchMedia("(min-width: 800px)").matches) box.focus();
  }

  /* ---------- coach tools ---------- */

  function adminPanel() {
    const panel = h("div", { class: "chat-admin" },
      h("div", { class: "chat-pins-head" }, icon("fa-gear"), " Manage chat (coach)",
        h("button", { class: "chat-icon-btn", type: "button", title: "Close", onclick: () => { state.adminOpen = false; renderMain(false); } }, icon("fa-xmark"))));
    const name = h("input", { type: "text", maxlength: "30", placeholder: "channel-name" });
    const topic = h("input", { type: "text", maxlength: "120", placeholder: "Topic (optional)" });
    const ro = h("input", { type: "checkbox" });
    panel.append(h("form", { class: "team-form", onsubmit: async (e) => {
      e.preventDefault();
      const r = await act("chat_admin", { op: "add_channel", name: name.value, topic: topic.value, readonly: ro.checked });
      if (r) { await sync(); flash("Channel added."); renderMain(false); }
    } }, h("label", {}, "New channel", name), h("label", {}, "Topic", topic),
      h("label", { class: "chat-check" }, ro, " Only coach & mentors post"),
      h("button", { class: "btn primary fll-small-btn", type: "submit" }, icon("fa-plus"), " Add")));
    panel.append(h("div", { class: "chat-admin-list" }, state.channels.map((c) => h("div", { class: "chat-admin-row" },
      h("span", {}, "#" + c.name, c.readonly ? " (announcements)" : ""),
      h("button", { class: "fll-tool-btn", type: "button", onclick: async () => {
        const nn = prompt("Channel name", c.name); if (nn === null) return;
        const tt = prompt("Topic", c.topic || ""); if (tt === null) return;
        if (await act("chat_admin", { op: "edit_channel", id: c.id, name: nn, topic: tt, readonly: !!c.readonly })) { await sync(); renderMain(false); }
      } }, icon("fa-pen"), " Rename"),
      h("button", { class: "fll-tool-btn", type: "button", onclick: async () => {
        if (!confirm("Archive #" + c.name + "? It disappears for everyone (messages are kept).")) return;
        if (await act("chat_admin", { op: "archive_channel", id: c.id })) { await sync(); renderMain(false); }
      } }, icon("fa-box-archive"), " Archive")))));
    const kids = state.members.filter((m) => m.role === "kid");
    panel.append(h("p", { class: "fll-muted small" }, "Pause a student's chat (they can still read and react, but not post):"),
      h("div", { class: "chat-admin-list" }, kids.map((k) => {
        const muted = state.muted.includes(k.u);
        return h("div", { class: "chat-admin-row" }, h("span", {}, k.name, muted ? " — paused" : ""),
          h("button", { class: "fll-tool-btn", type: "button", onclick: async () => {
            const r = await act("chat_admin", { op: muted ? "unmute" : "mute", u: k.u });
            if (r) { state.muted = r.muted; renderMain(false); }
          } }, icon(muted ? "fa-play" : "fa-pause"), muted ? " Allow posting" : " Pause"));
      })));
    return panel;
  }

  /* ---------- start ---------- */

  async function logout() {
    try { await api("logout", { method: "POST" }); } catch (e) { /* ignore */ }
    state.me = null; state.seen = {}; state.thread = null;
    renderLogin();
  }

  async function start() {
    root.replaceChildren(h("p", { class: "fll-muted" }, "Loading chat…"));
    state.seen = {};
    await sync();
    if (!state.me) return;
    await loadMembers();
    if (state.me.role === "coach") {
      try { state.muted = (await api("chat_admin_state")).muted; } catch (e) { /* ignore */ }
    }
    renderShell();
    const c = chanById(state.cur);
    if (c) { await loadChannel(true); state.revs[c.id] = c.rev; markSeen(c); renderSidebar(); updateTitle(); }
    startPolling();
  }

  (async function init() {
    try {
      const status = await api("status");
      if (!status.ready) { root.replaceChildren(h("p", { class: "fll-card" }, "The team server is not set up yet.")); return; }
      await api("me");
      await start();
    } catch (err) {
      renderLogin();
    }
  })();
})();
