/* Mechanical Masters — Robot Tools (BIOGLOW 2026-27)
   Our own scorer, timer, strategy planner, rubric practice and tournament scorer.
   Point values: 2026-27 BIOGLOW Robot Game Rulebook + Challenge Updates (Oct 14, 2026).
   All data stays in this browser (localStorage). */
(function () {
  "use strict";

  /* ---------- helpers ---------- */
  function h(tag, attrs) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k === "class") el.className = v;
      else if (k === "html") el.innerHTML = v;
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const c of [].slice.call(arguments, 2).flat(Infinity)) {
      if (c == null || c === false) continue;
      el.append(c.nodeType ? c : document.createTextNode(String(c)));
    }
    return el;
  }
  const load = (k, d) => { try { const v = localStorage.getItem("mm-rt-" + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem("mm-rt-" + k, JSON.stringify(v)); } catch (e) { /* storage off */ } };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const esc = (s) => String(s).replace(/"/g, '""');
  function download(name, text, type) {
    const a = h("a", { href: URL.createObjectURL(new Blob([text], { type: type || "text/csv" })), download: name });
    document.body.append(a); a.click(); a.remove();
  }
  function seg(options, value, onPick, disabledFn) {
    return h("div", { class: "rt-seg", role: "group" }, options.map(([v, label]) =>
      h("button", { type: "button", class: v === value ? "on" : null, "aria-pressed": v === value ? "true" : "false",
        disabled: disabledFn && disabledFn(v), onclick: () => onPick(v) }, label)));
  }
  const yesNo = (value, onPick, disabled) => seg([[false, "No"], [true, "Yes"]], !!value, onPick, disabled ? (v) => v === true : null);
  const count = (max, value, onPick) => seg(Array.from({ length: max + 1 }, (_, i) => [i, String(i)]), value, onPick);
  const today = () => new Date().toISOString().slice(0, 10);

  /* ---------- tabs ---------- */
  const tabs = document.querySelectorAll(".rt-tabs .tab");
  function showTab(id) {
    tabs.forEach((t) => { const on = t.dataset.tab === id; t.classList.toggle("active", on); t.setAttribute("aria-selected", on); });
    document.querySelectorAll(".rt-panel").forEach((p) => p.classList.toggle("on", p.id === "rt-" + id));
    if (id === "planner") drawField();
    if (id === "tournament") renderTournament();
    try { history.replaceState(null, "", "#" + id); } catch (e) { /* ignore */ }
  }
  tabs.forEach((t) => t.addEventListener("click", () => showTab(t.dataset.tab)));

  /* =====================================================================
     1. SCORER
     ===================================================================== */
  const NO_EQUIP = "No equipment constraint: the model can't score if it touches your equipment at the end.";
  const TOKENS = [0, 10, 15, 25, 35, 50, 50];
  const RGR = "https://firstinspires.blob.core.windows.net/fll/challenge/2026-27/fll-challenge-bioglow-rgr.pdf";
  const VIDEO = "https://youtu.be/uhZZ8O1StiQ";
  const rgrPage = (id) => { const n = +id.slice(1); return n ? 9 + Math.floor((n - 1) / 4) : 8; };

  // Default match state: what the field looks like before the robot moves.
  const BLANK = {
    inspect: false, m01: false, m01b: false, m02: 0, m03: false, m03b: false,
    m04: 0, m04kat: "start", m04left: false, m05: "none", m06ant: false, m06: 0,
    m07: false, m07b: false, m08: false, m09a: false, m09b: false, m09c: false,
    m10a: true, m10b: true, m11: false, m12a: false, m12b: false, m13: false,
    m14: 0, m14b: 0, m15a: false, m15b: false, m15c: false, m15dock: "", tokens: 6, gp: 3
  };

  // Each mission: title, max, rows(state, set) -> DOM, points(state) -> number
  const MISSIONS = [
    { id: "EI", name: "Equipment Inspection", score: (s) => s.inspect ? 20 : 0, max: 20,
      rows: (s, set) => [cond("Robot and all equipment fit in ONE launch area, under 12 in. (305 mm), at the pre-match inspection", 20, yesNo(s.inspect, (v) => set({ inspect: v })))] },
    { id: "M01", name: "Drone Survey", noEquip: true, max: 30,
      score: (s) => (s.m01 ? 20 : 0) + (s.m01 && s.m01b ? 10 : 0),
      rows: (s, set) => [
        cond("Drone is no longer touching the mat", 20, yesNo(s.m01, (v) => set({ m01: v, m01b: v && s.m01b }))),
        cond("Bonus: LiDAR map completely flipped, scan marker at least partly in the survey area", "+10", yesNo(s.m01b, (v) => set({ m01b: v }), !s.m01))] },
    { id: "M02", name: "Exploding Seeds", max: 30, score: (s) => s.m02 * 10,
      rows: (s, set) => [cond("Seeds no longer touching the stalk", "10 each", count(3, s.m02, (v) => set({ m02: v })))] },
    { id: "M03", name: "Flip the Rock", max: 30,
      score: (s) => (s.m03 ? 20 : 0) + (s.m03 && s.m03b ? 10 : 0),
      rows: (s, set) => [
        cond("The research flag is down", 20, yesNo(s.m03, (v) => set({ m03: v, m03b: v && s.m03b }))),
        cond("Bonus: the rock is back in its original starting position", "+10", yesNo(s.m03b, (v) => set({ m03b: v }), !s.m03))] },
    { id: "M04", name: "Lucky Leaves", noEquip: true, max: 30,
      score: (s) => {
        if (s.m04kat === "out") return 0;
        let p = s.m04 >= 1 ? 10 : 0;
        if (s.m04 === 2 && s.m04kat === "start" && !s.m04left) p += 20;
        return p;
      },
      rows: (s, set) => [
        cond("Leaves completely removed, no longer touching the nest", "10 + 20 bonus", count(2, s.m04, (v) => set({ m04: v }))),
        cond("Where is the katydid at the end?", "", seg([["start", "Original spot"], ["habitat", "Moved, in habitat"], ["out", "Completely out"]], s.m04kat, (v) => set({ m04kat: v }))),
        cond("Was the katydid ever completely outside the leaf habitat during the match?", "", yesNo(s.m04left, (v) => set({ m04left: v }))),
        note("Bonus needs the 2nd leaf removed AND the katydid in its original spot. Katydid completely outside the leaf habitat at the end = 0 points (Challenge Update 01).")] },
    { id: "M05", name: "Reaching Roots", noEquip: true, max: 20,
      score: (s) => ({ none: 0, part: 10, full: 20 })[s.m05],
      rows: (s, set) => [cond("The plant root is…", "10 / 20", seg([["none", "Not extended"], ["part", "Partly"], ["full", "Completely"]], s.m05, (v) => set({ m05: v })))] },
    { id: "M06", name: "Leafcutter Frenzy", max: 40,
      score: (s) => s.m06ant ? s.m06 * 10 : 0,
      rows: (s, set) => [
        cond("The ant is touching the nest", "", yesNo(s.m06ant, (v) => set({ m06ant: v }))),
        cond("Leaf fragments contained within the nest", "10 each", count(4, s.m06, (v) => set({ m06: v }))),
        note("Fragments only score when the ant is also touching the nest.")] },
    { id: "M07", name: "Humongous Fungus", noEquip: true, max: 30,
      score: (s) => (s.m07 ? 20 : 0) + (s.m07 && s.m07b ? 10 : 0),
      rows: (s, set) => [
        cond("The mycelium is completely extended", 20, yesNo(s.m07, (v) => set({ m07: v, m07b: v && s.m07b }))),
        cond("Bonus: the other team's plant root is also fully extended (connection)", "+10", yesNo(s.m07b, (v) => set({ m07b: v }), !s.m07)),
        note("They don't need to touch. Not possible at remote events or without an opposing team.")] },
    { id: "M08", name: "Tangled", max: 30, score: (s) => s.m08 ? 30 : 0,
      rows: (s, set) => [cond("The vine is touching the mat", 30, yesNo(s.m08, (v) => set({ m08: v })))] },
    { id: "M09", name: "Research Platform", noEquip: true, max: 30,
      score: (s) => (s.m09a ? 10 : 0) + (s.m09b ? 10 : 0) + (s.m09c ? 10 : 0),
      rows: (s, set) => [
        cond("The research platform is raised", 10, yesNo(s.m09a, (v) => set({ m09a: v }))),
        cond("The camera trap is deployed", 10, yesNo(s.m09b, (v) => set({ m09b: v }))),
        cond("The seed is no longer touching the tree", 10, yesNo(s.m09c, (v) => set({ m09c: v })))] },
    { id: "M10", name: "Fragile Microhabitats", noEquip: true, max: 20,
      score: (s) => (s.m10a ? 10 : 0) + (s.m10b ? 10 : 0),
      rows: (s, set) => [
        cond("Spider habitat is in its original starting position", 10, yesNo(s.m10a, (v) => set({ m10a: v }))),
        cond("Snail habitat is in its original starting position", 10, yesNo(s.m10b, (v) => set({ m10b: v }))),
        note("These start as Yes — you keep the points unless the robot moves them.")] },
    { id: "M11", name: "Window to the Past", max: 20, score: (s) => s.m11 ? 20 : 0,
      rows: (s, set) => [cond("The root cover is down, touching the mat", 20, yesNo(s.m11, (v) => set({ m11: v })))] },
    { id: "M12", name: "Forest Elder", noEquip: true, max: 30,
      score: (s) => (s.m12a ? 20 : 0) + (s.m12b ? 10 : 0),
      rows: (s, set) => [
        cond("The cane is completely raised, touching the tree", 20, yesNo(s.m12a, (v) => set({ m12a: v }))),
        cond("The support tie is around the post", 10, yesNo(s.m12b, (v) => set({ m12b: v })))] },
    { id: "M13", name: "Keystone Species", max: 30, score: (s) => s.m13 ? 30 : 0,
      rows: (s, set) => [
        cond("Your keystone species is on the restoration platform AND the young trees are raised", 30, yesNo(s.m13, (v) => set({ m13: v }))),
        note("Build it from the bricks in bag 20. It counts as equipment at the inspection.")] },
    { id: "M14", name: "Seeds of Renewal", max: 40,
      score: (s) => s.m14 * 5 + Math.min(s.m14b, s.m14) * 5,
      rows: (s, set) => [
        cond("Seeds contained within the replantation station", "5 each", count(4, s.m14, (v) => set({ m14: v, m14b: Math.min(s.m14b, v) }))),
        cond("Bonus: of those, seeds also touching the mat", "+5 each", count(4, s.m14b, (v) => set({ m14b: Math.min(v, s.m14) }))),
        note("Only seeds inside the station can earn the bonus.")] },
    { id: "M15", name: "Biocentric Architecture", noEquip: true, max: 40,
      score: (s) => {
        let p = (s.m15a ? 10 : 0) + (s.m15b ? 10 : 0) + (s.m15c ? 10 : 0);
        const need = { mine: s.m15a, city: s.m15b, farm: s.m15c }[s.m15dock];
        return p + (need ? 10 : 0);
      },
      rows: (s, set) => [
        cond("The nesting canopy is raised", 10, yesNo(s.m15a, (v) => set({ m15a: v }))),
        cond("The garden skylight is completely in", 10, yesNo(s.m15b, (v) => set({ m15b: v }))),
        cond("The compost hatch is completely opened, touching the mat", 10, yesNo(s.m15c, (v) => set({ m15c: v }))),
        cond("Environmental bonus: which dock is the building on?", "+10",
          seg([["", "—"], ["mine", "Mine"], ["city", "City"], ["farm", "Farm"]], s.m15dock, (v) => set({ m15dock: v }))),
        note("Bonus when the dock's greatest need is done: Mine → canopy, City → skylight, Farm → compost hatch. Only one bonus.")] },
    { id: "PT", name: "Precision Tokens", max: 50, score: (s) => TOKENS[s.tokens],
      rows: (s, set) => [
        cond("Tokens left at the end (you lose one each time you interrupt the robot outside home)", "", count(6, s.tokens, (v) => set({ tokens: v }))),
        note("1: 10 · 2: 15 · 3: 25 · 4: 35 · 5: 50 · 6: 50")] }
  ];
  const MAX = MISSIONS.reduce((a, m) => a + m.max, 0);

  function cond(text, pts, control) {
    return h("div", { class: "rt-cond" }, h("span", {}, text, pts !== "" ? h("span", { class: "rt-pts" }, "  " + pts) : null), control);
  }
  function note(text) { return h("div", { class: "rt-note" }, text); }
  const total = (s) => MISSIONS.reduce((a, m) => a + m.score(s), 0);

  // Shared link: #scorer&s=<base64 json>
  let match = Object.assign(clone(BLANK), load("match", {}));
  try {
    const m = location.hash.match(/s=([^&]+)/);
    if (m) match = Object.assign(clone(BLANK), JSON.parse(atob(decodeURIComponent(m[1]))));
  } catch (e) { /* bad link */ }
  let saves = load("saves", []);

  const scorer = document.getElementById("rt-scorer");
  function renderScorer() {
    const set = (patch) => { Object.assign(match, patch); save("match", match); renderScorer(); };
    const pts = total(match);
    const list = h("div", { class: "rt-card" },
      h("h2", {}, "Robot game scorer"),
      h("p", { class: "rt-muted" }, "Tap what the field looks like when the match ends. Maximum ", MAX, " points."),
      MISSIONS.map((m) => h("div", { class: "rt-mission" + (m.id.startsWith("M") ? " has-photo" : "") },
        m.id.startsWith("M") ? h("img", { class: "rt-photo", src: "assets/missions/" + m.id + ".jpg", alt: m.name + " mission model", loading: "lazy",
          onerror: (e) => { e.target.closest(".rt-mission").classList.remove("has-photo"); e.target.remove(); },
          onclick: (e) => e.target.classList.toggle("big") }) : null,
        h("div", { class: "rt-mhead" },
          h("b", {}, (m.id.startsWith("M") ? m.id + " · " : "") + m.name, m.noEquip ? h("span", { class: "rt-badge", title: NO_EQUIP }, "no equipment") : null),
          h("span", { class: "rt-pts" }, m.score(match) + " / " + m.max)),
        m.id.startsWith("M") ? h("div", { class: "rt-note" },
          h("a", { href: RGR + "#page=" + rgrPage(m.id), target: "_blank", rel: "noopener" }, "See the official picture (rulebook p. " + rgrPage(m.id) + ")"), " · ",
          h("a", { href: VIDEO, target: "_blank", rel: "noopener" }, "missions video")) : null,
        m.rows(match, set))),
      h("div", { class: "rt-mission" },
        h("div", { class: "rt-mhead" }, h("b", {}, "Gracious Professionalism® at the table"), h("span", { class: "rt-pts" }, match.gp + " (Core Values)")),
        cond("Referee's GP score — added to Core Values judging, not to the robot score", "",
          seg([[2, "2 Developing"], [3, "3 Accomplished"], [4, "4 Exceeds"]], match.gp, (v) => set({ gp: v })))));

    const nameIn = h("input", { type: "text", placeholder: "e.g. Practice run 3", "aria-label": "Name for this score", maxlength: 40 });
    const side = h("div", { class: "rt-side" },
      h("div", { class: "rt-card" },
        h("div", { class: "rt-muted" }, "Total"),
        h("div", { class: "rt-total" }, pts),
        h("div", { class: "rt-muted rt-small" }, "of " + MAX + " · GP " + match.gp),
        h("div", { class: "rt-row", style: "margin-top:12px" },
          h("button", { class: "rt-btn", type: "button", onclick: () => { if (confirm("Reset the scorer to a fresh field?")) { match = clone(BLANK); save("match", match); renderScorer(); } } }, "Reset"),
          h("button", { class: "rt-btn", type: "button", onclick: shareScore }, "Copy share link"))),
      timerCard(),
      h("div", { class: "rt-card rt-noprint" },
        h("h3", {}, "Saved scores"),
        h("div", { class: "rt-row" }, nameIn,
          h("button", { class: "rt-btn primary", type: "button", onclick: () => {
            saves.unshift({ name: nameIn.value.trim() || "Run " + (saves.length + 1), date: today(), pts, state: clone(match) });
            saves = saves.slice(0, 200); save("saves", saves); renderScorer();
          } }, "Save")),
        saves.length ? h("ul", { class: "rt-list" }, saves.map((sv, i) => h("li", {},
          h("span", {}, h("b", {}, sv.pts), " · ", sv.name, h("span", { class: "rt-muted rt-small" }, " " + sv.date)),
          h("span", { class: "rt-row" },
            h("button", { class: "rt-btn", type: "button", onclick: () => { match = Object.assign(clone(BLANK), sv.state); save("match", match); renderScorer(); } }, "Load"),
            h("button", { class: "rt-btn danger", type: "button", "aria-label": "Delete " + sv.name, onclick: () => { saves.splice(i, 1); save("saves", saves); renderScorer(); } }, "✕"))))) :
          h("p", { class: "rt-muted rt-small" }, "No saved scores yet."),
        saves.length ? h("div", { class: "rt-row", style: "margin-top:10px" },
          h("button", { class: "rt-btn", type: "button", onclick: exportSaves }, "Download CSV"),
          h("span", { class: "rt-muted rt-small" }, "Average " + Math.round(saves.reduce((a, s) => a + s.pts, 0) / saves.length) + " · Best " + Math.max(...saves.map((s) => s.pts)))) : null));
    scorer.replaceChildren(h("div", { class: "rt-grid" }, list, side));
  }
  function shareScore() {
    const url = location.origin + location.pathname + "#scorer&s=" + encodeURIComponent(btoa(JSON.stringify(match)));
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(
      () => alert("Link copied. Anyone who opens it sees this score."), () => prompt("Copy this link:", url));
  }
  function exportSaves() {
    const head = ["Name", "Date", "Total"].concat(MISSIONS.map((m) => m.id), ["GP"]);
    const rows = saves.map((s) => [s.name, s.date, s.pts].concat(MISSIONS.map((m) => m.score(Object.assign(clone(BLANK), s.state))), [s.state.gp]));
    download("robot-scores.csv", [head].concat(rows).map((r) => r.map((c) => '"' + esc(c) + '"').join(",")).join("\n"));
  }

  /* ---------- match timer + run stopwatch ---------- */
  const MATCH = 150;
  const timer = { left: MATCH, running: false, t0: 0, base: MATCH, laps: [], id: null };
  let audio;
  function beep(freq, ms) {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = freq; o.connect(g); g.connect(audio.destination);
      g.gain.value = 0.15; o.start(); o.stop(audio.currentTime + ms / 1000);
    } catch (e) { /* no audio */ }
  }
  const fmt = (sec) => { sec = Math.max(0, sec); const m = Math.floor(sec / 60), s = sec - m * 60; return m + ":" + (s < 10 ? "0" : "") + s.toFixed(1); };
  function tick() {
    const el = document.getElementById("rt-clock");
    const left = timer.running ? timer.base - (performance.now() - timer.t0) / 1000 : timer.left;
    if (timer.running && left <= 0) { timer.running = false; timer.left = 0; clearInterval(timer.id); beep(440, 900); renderScorer(); return; }
    if (timer.running && Math.ceil(left) === 30 && !timer.warned) { timer.warned = true; beep(880, 200); }
    if (el) { el.textContent = fmt(left); el.classList.toggle("end", left <= 30); }
  }
  function timerCard() {
    const elapsed = () => MATCH - (timer.running ? timer.base - (performance.now() - timer.t0) / 1000 : timer.left);
    return h("div", { class: "rt-card rt-noprint" },
      h("h3", {}, "Match timer · 2:30"),
      h("div", { id: "rt-clock", class: "rt-timer" + (timer.left <= 30 ? " end" : "") }, fmt(timer.left)),
      h("div", { class: "rt-row", style: "justify-content:center" },
        timer.running
          ? h("button", { class: "rt-btn", type: "button", onclick: () => { timer.left = timer.base - (performance.now() - timer.t0) / 1000; timer.running = false; clearInterval(timer.id); renderScorer(); } }, "Pause")
          : h("button", { class: "rt-btn primary", type: "button", onclick: () => {
            if (timer.left <= 0) return;
            if (timer.left === MATCH) { timer.laps = []; timer.warned = false; beep(660, 250); }
            timer.base = timer.left; timer.t0 = performance.now(); timer.running = true; timer.id = setInterval(tick, 100); renderScorer();
          } }, timer.left === MATCH ? "Start" : "Resume"),
        h("button", { class: "rt-btn", type: "button", disabled: !timer.running, onclick: () => { timer.laps.push(elapsed()); renderScorer(); } }, "Robot home (lap)"),
        h("button", { class: "rt-btn", type: "button", onclick: () => { clearInterval(timer.id); Object.assign(timer, { left: MATCH, running: false, laps: [], warned: false }); renderScorer(); } }, "Reset")),
      timer.laps.length ? h("ul", { class: "rt-list" }, timer.laps.map((t, i) =>
        h("li", {}, h("span", {}, "Run " + (i + 1)), h("span", { class: "rt-pts" }, (t - (timer.laps[i - 1] || 0)).toFixed(1) + " s  @" + fmt(MATCH - t))))) :
        h("p", { class: "rt-muted rt-small" }, "Tap “Robot home” each time the robot is back, to time every run."));
  }

  /* =====================================================================
     2. STRATEGY PLANNER  (runs + field sketch)
     ===================================================================== */
  // Rough mission spots on the mat (0..1 from the left / top), from the rulebook field map.
  const SPOTS = {
    M01: [0.44, 0.86], M02: [0.32, 0.5], M03: [0.05, 0.39], M04: [0.08, 0.14], M05: [0.2, 0.07], M06: [0.75, 0.07],
    M07: [0.81, 0.07], M08: [0.27, 0.07], M09: [0.33, 0.07], M10: [0.39, 0.1], M11: [0.69, 0.45], M12: [0.95, 0.31],
    "10b": [0.54, 0.31]
  };
  const DOCKS = [[0.94, 0.1], [0.49, 0.42], [0.63, 0.87]];
  const RUN_COLORS = ["#a6e22e", "#38bdf8", "#ffc94a", "#f472b6", "#a78bfa", "#fb923c", "#34d399", "#f87171"];
  const MISSION_IDS = MISSIONS.filter((m) => m.id.startsWith("M")).map((m) => m.id);
  const missionMax = Object.fromEntries(MISSIONS.map((m) => [m.id, m.max]));
  const missionName = Object.fromEntries(MISSIONS.map((m) => [m.id, m.name]));

  let plan = load("plan", null) || { name: "Plan A", runs: [{ side: "left", missions: [], attach: "", secs: 25, note: "", paths: [] }] };
  let plans = load("plans", []);
  let activeRun = 0;
  const planner = document.getElementById("rt-planner");
  const savePlan = () => save("plan", plan);

  function renderPlanner() {
    const used = {};
    plan.runs.forEach((r, i) => r.missions.forEach((m) => { used[m] = i; }));
    const pts = Object.keys(used).reduce((a, m) => a + (missionMax[m] || 0), 0);
    const left = MISSION_IDS.filter((m) => !(m in used));

    const runsCard = h("div", { class: "rt-card" },
      h("div", { class: "rt-row", style: "justify-content:space-between" },
        h("h2", {}, "Strategy planner"),
        h("input", { type: "text", value: plan.name, "aria-label": "Plan name", maxlength: 40, oninput: (e) => { plan.name = e.target.value; savePlan(); } })),
      h("p", { class: "rt-muted" }, "Split the missions into runs. Each run starts in a launch area, does its missions and comes home. Pick a run, then draw its path on the field."),
      plan.runs.map((r, i) => h("div", { class: "rt-mission", style: "--run:" + RUN_COLORS[i % RUN_COLORS.length] },
        h("div", { class: "rt-mhead" },
          h("b", {}, h("span", { class: "rt-dot", style: "background:" + RUN_COLORS[i % RUN_COLORS.length] }), "Run " + (i + 1)),
          h("span", { class: "rt-row" },
            h("button", { class: "rt-btn" + (activeRun === i ? " primary" : ""), type: "button", onclick: () => { activeRun = i; renderPlanner(); } }, activeRun === i ? "Drawing this run" : "Draw this run"),
            i > 0 ? h("button", { class: "rt-btn", type: "button", "aria-label": "Move run up", onclick: () => { plan.runs.splice(i - 1, 0, plan.runs.splice(i, 1)[0]); activeRun = i - 1; savePlan(); renderPlanner(); } }, "↑") : null,
            h("button", { class: "rt-btn danger", type: "button", "aria-label": "Remove run " + (i + 1), onclick: () => { if (plan.runs.length > 1 && confirm("Remove run " + (i + 1) + "?")) { plan.runs.splice(i, 1); activeRun = 0; savePlan(); renderPlanner(); } } }, "✕"))),
        h("div", { class: "rt-chips", style: "margin-top:8px" }, MISSION_IDS.map((m) => h("button", {
          type: "button", title: missionName[m] + " (up to " + missionMax[m] + ")",
          class: "rt-chip" + (r.missions.includes(m) ? " on" : used[m] != null && used[m] !== i ? " taken" : ""),
          onclick: () => {
            if (r.missions.includes(m)) r.missions = r.missions.filter((x) => x !== m);
            else { plan.runs.forEach((o) => { o.missions = o.missions.filter((x) => x !== m); }); r.missions.push(m); }
            savePlan(); renderPlanner();
          } }, m))),
        h("div", { class: "rt-row", style: "margin-top:8px" },
          h("label", { class: "rt-small" }, "Start ", h("select", { onchange: (e) => { r.side = e.target.value; savePlan(); drawField(); } },
            h("option", { value: "left", selected: r.side === "left" }, "Left home"), h("option", { value: "right", selected: r.side === "right" }, "Right home"))),
          h("label", { class: "rt-small" }, "Seconds ", h("input", { type: "number", min: 0, max: 150, value: r.secs, oninput: (e) => { r.secs = e.target.value; savePlan(); updateTotals(); } })),
          h("input", { type: "text", placeholder: "Attachment", value: r.attach, maxlength: 40, "aria-label": "Attachment for run " + (i + 1), oninput: (e) => { r.attach = e.target.value; savePlan(); } }),
          h("input", { type: "text", placeholder: "Notes", value: r.note, maxlength: 80, style: "flex:1 1 160px", "aria-label": "Notes for run " + (i + 1), oninput: (e) => { r.note = e.target.value; savePlan(); } })),
        h("div", { class: "rt-note" }, r.missions.length ? "Up to " + r.missions.reduce((a, m) => a + missionMax[m], 0) + " points" : "No missions yet"))),
      h("div", { class: "rt-row", style: "margin-top:12px" },
        h("button", { class: "rt-btn primary", type: "button", onclick: () => { plan.runs.push({ side: "left", missions: [], attach: "", secs: 25, note: "", paths: [] }); activeRun = plan.runs.length - 1; savePlan(); renderPlanner(); } }, "+ Add run")));

    const fieldCard = h("div", { class: "rt-card" },
      h("div", { class: "rt-row", style: "justify-content:space-between" },
        h("h3", {}, "Field sketch · Run " + (activeRun + 1)),
        h("span", { class: "rt-row rt-noprint" },
          h("button", { class: "rt-btn", type: "button", onclick: () => { plan.runs[activeRun].paths.pop(); savePlan(); drawField(); } }, "Undo"),
          h("button", { class: "rt-btn", type: "button", onclick: () => { plan.runs[activeRun].paths = []; savePlan(); drawField(); } }, "Clear run"),
          h("button", { class: "rt-btn", type: "button", onclick: () => { const c = document.getElementById("rt-field"); const a = h("a", { href: c.toDataURL("image/png"), download: (plan.name || "plan") + ".png" }); document.body.append(a); a.click(); a.remove(); } }, "Save picture"))),
      h("canvas", { id: "rt-field", class: "rt-canvas", width: 1200, height: 600, "aria-label": "Field sketch. Drag to draw the robot's path." }),
      h("p", { class: "rt-muted rt-small" }, "Simplified map: mission numbers are approximate spots, white squares are the model docks for M13–M15, red and blue corners are the two home areas. ",
        h("a", { href: RGR + "#page=8", target: "_blank", rel: "noopener" }, "Official field map (rulebook p. 8)")));

    const side = h("div", { class: "rt-side" },
      h("div", { class: "rt-card", id: "rt-plan-totals" }),
      h("div", { class: "rt-card rt-noprint" },
        h("h3", {}, "Saved plans"),
        h("div", { class: "rt-row" },
          h("button", { class: "rt-btn primary", type: "button", onclick: () => { plans = plans.filter((p) => p.name !== plan.name); plans.unshift(clone(plan)); save("plans", plans); renderPlanner(); } }, "Save plan"),
          h("button", { class: "rt-btn", type: "button", onclick: () => { if (confirm("Start a new empty plan? (Save this one first.)")) { plan = { name: "Plan " + String.fromCharCode(65 + plans.length % 26), runs: [{ side: "left", missions: [], attach: "", secs: 25, note: "", paths: [] }] }; activeRun = 0; savePlan(); renderPlanner(); } } }, "New"),
          h("button", { class: "rt-btn", type: "button", onclick: () => window.print() }, "Print")),
        plans.length ? h("ul", { class: "rt-list" }, plans.map((p, i) => h("li", {},
          h("span", {}, p.name, h("span", { class: "rt-muted rt-small" }, " · " + p.runs.length + " runs")),
          h("span", { class: "rt-row" },
            h("button", { class: "rt-btn", type: "button", onclick: () => { plan = clone(p); activeRun = 0; savePlan(); renderPlanner(); } }, "Open"),
            h("button", { class: "rt-btn danger", type: "button", "aria-label": "Delete " + p.name, onclick: () => { plans.splice(i, 1); save("plans", plans); renderPlanner(); } }, "✕"))))) :
          h("p", { class: "rt-muted rt-small" }, "No saved plans yet.")));

    planner.replaceChildren(h("div", { class: "rt-grid" }, h("div", {}, runsCard, fieldCard), side));
    updateTotals();
    setupCanvas();
    drawField();

    function updateTotals() {
      const s = plan.runs.reduce((a, r) => a + (Number(r.secs) || 0), 0);
      const box = document.getElementById("rt-plan-totals");
      if (!box) return;
      box.replaceChildren(
        h("div", { class: "rt-muted" }, "Planned points (if every mission is perfect)"),
        h("div", { class: "rt-total" }, pts),
        h("div", { class: "rt-muted rt-small" }, "plus up to 20 inspection + 50 precision"),
        h("div", { class: "rt-stat" },
          h("div", {}, h("b", { style: s > MATCH ? "color:#ff8080" : null }, s + " s"), h("span", { class: "rt-small rt-muted" }, s > MATCH ? "Over 2:30!" : (MATCH - s) + " s spare")),
          h("div", {}, h("b", {}, plan.runs.length), h("span", { class: "rt-small rt-muted" }, "runs"))),
        h("p", { class: "rt-small rt-muted", style: "margin-top:10px" }, left.length ? "Not planned: " + left.join(", ") : "Every mission is in a run."));
    }
  }

  // Real mat photo (assets/field-mat.jpg, top-down, cropped to the mat) replaces the simple map when present.
  let fieldImg = null;
  (function () { const im = new Image(); im.onload = () => { fieldImg = im; drawField(); }; im.src = "assets/field-mat.jpg"; })();
  let drawing = null;
  function setupCanvas() {
    const c = document.getElementById("rt-field");
    if (!c) return;
    const pos = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    c.addEventListener("pointerdown", (e) => { c.setPointerCapture(e.pointerId); drawing = [pos(e)]; plan.runs[activeRun].paths.push(drawing); });
    c.addEventListener("pointermove", (e) => { if (!drawing) return; drawing.push(pos(e)); drawField(); });
    const end = () => { if (!drawing) return; plan.runs[activeRun].paths[plan.runs[activeRun].paths.length - 1] =
      drawing.filter((p, i) => i % 2 === 0 || i === drawing.length - 1).map((p) => [+p[0].toFixed(4), +p[1].toFixed(4)]);
      drawing = null; savePlan(); drawField(); };
    c.addEventListener("pointerup", end);
    c.addEventListener("pointercancel", end);
  }
  function drawField() {
    const c = document.getElementById("rt-field");
    if (!c) return;
    const g = c.getContext("2d"), W = c.width, H = c.height;
    g.clearRect(0, 0, W, H);
    if (fieldImg) { g.drawImage(fieldImg, 0, 0, W, H); drawPaths(g, W, H); return; }
    g.fillStyle = "#14532d"; g.fillRect(0, 0, W, H);
    g.strokeStyle = "rgba(255,255,255,.06)"; g.lineWidth = 1;
    for (let x = 0; x < W; x += 50) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    for (let y = 0; y < H; y += 50) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    // Home areas: quarter circles in the bottom corners (left red, right blue)
    [["#ef4444", 0, 0], ["#3b82f6", W, Math.PI * 1.5]].forEach(([col, x]) => {
      g.fillStyle = col + "33"; g.strokeStyle = col; g.lineWidth = 4; g.beginPath();
      g.moveTo(x, H); g.arc(x, H, H * 0.42, x ? Math.PI : Math.PI * 1.5, x ? Math.PI * 1.5 : Math.PI * 2); g.closePath(); g.fill(); g.stroke();
    });
    g.fillStyle = "rgba(255,255,255,.75)"; g.font = "600 20px Outfit, sans-serif"; g.textAlign = "center";
    g.fillText("LEFT HOME", W * 0.1, H - 16); g.fillText("RIGHT HOME", W * 0.9, H - 16);
    DOCKS.forEach(([x, y]) => { g.strokeStyle = "#fff"; g.lineWidth = 3; g.strokeRect(x * W - 18, y * H - 18, 36, 36); });
    g.font = "700 18px 'JetBrains Mono', monospace";
    const done = new Set(plan.runs.flatMap((r) => r.missions));
    Object.entries(SPOTS).forEach(([id, [x, y]]) => {
      const mid = id === "10b" ? "M10" : id;
      g.fillStyle = done.has(mid) ? "#a6e22e" : "#dc2626"; g.beginPath(); g.roundRect(x * W - 24, y * H - 15, 48, 30, 8); g.fill();
      g.fillStyle = done.has(mid) ? "#06121f" : "#fff"; g.fillText(mid.slice(1), x * W, y * H + 6);
    });
    drawPaths(g, W, H);
  }
  function drawPaths(g, W, H) {
    plan.runs.forEach((r, i) => {
      g.strokeStyle = RUN_COLORS[i % RUN_COLORS.length]; g.lineWidth = i === activeRun ? 6 : 3; g.lineCap = g.lineJoin = "round";
      g.globalAlpha = i === activeRun ? 1 : 0.55;
      r.paths.forEach((p) => {
        if (p.length < 2) return;
        g.beginPath(); g.moveTo(p[0][0] * W, p[0][1] * H); p.forEach(([x, y]) => g.lineTo(x * W, y * H)); g.stroke();
        const [a, b] = [p[p.length - 2], p[p.length - 1]], ang = Math.atan2((b[1] - a[1]) * H, (b[0] - a[0]) * W);
        g.beginPath(); g.moveTo(b[0] * W, b[1] * H);
        g.lineTo(b[0] * W - 16 * Math.cos(ang - 0.5), b[1] * H - 16 * Math.sin(ang - 0.5));
        g.moveTo(b[0] * W, b[1] * H);
        g.lineTo(b[0] * W - 16 * Math.cos(ang + 0.5), b[1] * H - 16 * Math.sin(ang + 0.5)); g.stroke();
      });
      g.globalAlpha = 1;
    });
  }

  /* =====================================================================
     3. JUDGING RUBRICS  (official 2026-27 structure, our own short wording)
     ===================================================================== */
  // [area, [row text, counts toward Core Values?], [row text, cv?]]
  const RUBRICS = {
    ip: { name: "Innovation Project", hue: "ip", areas: [
      ["IDENTIFY", "Team clearly defined a problem and researched it well.", [
        ["Problem definition", false, ["Problem is not clear yet", "Problem is partly clear", "Problem is clearly defined"]],
        ["Research", true, ["Little research shown", "Some research, one or more sources", "Detailed research, many kinds of sources"]]]],
      ["DESIGN", "Team planned the project together and developed their ideas.", [
        ["Project plan", false, ["Little sign of a working plan", "Some sign of a working plan", "Clear, working project plan"]],
        ["Everyone involved", true, ["Few members took part in developing it", "Some members took part", "Every member clearly took part"]]]],
      ["CREATE", "Team made an original or improved idea and a model or drawing of it.", [
        ["What is innovative", true, ["Innovation barely explained", "Innovation simply explained", "Innovation explained in detail"]],
        ["Model / drawing", false, ["Model or drawing is unclear", "Simple model or drawing", "Detailed model or drawing"]]]],
      ["ITERATE", "Team shared ideas, got feedback and improved the solution.", [
        ["Sharing", false, ["Barely shared with others", "Shared with one person or group", "Shared with several people or groups"]],
        ["Improving from feedback", false, ["Few improvements from feedback", "Some improvements from feedback", "Clear improvements from feedback"]]]],
      ["COMMUNICATE", "Team presented the solution, its impact, and celebrated their progress.", [
        ["Solution and impact", true, ["Solution and impact unclear", "Solution and impact partly clear", "Solution and impact clearly explained"]],
        ["Pride and enthusiasm", true, ["Little pride or enthusiasm", "Some pride or enthusiasm", "Lots of pride and enthusiasm"]]]]
    ] },
    rd: { name: "Robot Design", hue: "rd", areas: [
      ["IDENTIFY", "Team chose missions, explored building and coding resources, and asked for help when needed.", [
        ["Mission strategy", false, ["Little sign of a strategy", "Some sign of a strategy", "Clear mission strategy"]],
        ["Building and coding resources", true, ["Barely used resources", "Used some resources", "Clearly used resources to support the strategy"]]]],
      ["DESIGN", "Team designed together and everyone built up building and coding skills.", [
        ["Everyone's ideas", true, ["Few members added ideas", "Some members added ideas", "Every member clearly added ideas"]],
        ["Skills in every member", false, ["Few members show the skills", "Some members show the skills", "Every member clearly shows the skills"]]]],
      ["CREATE", "Team made original or improved designs that fit their strategy.", [
        ["Attachments and purpose", false, ["Attachments unclear", "Attachments simply explained", "Innovative attachments clearly explained"]],
        ["Code and sensors", false, ["Code and sensors unclear", "Code and sensors simply explained", "Innovative code and sensors clearly explained"]]]],
      ["ITERATE", "Team tested the robot and code again and again and improved them.", [
        ["Testing", false, ["Little testing shown", "Some testing shown", "Repeated testing clearly shown"]],
        ["Improving from testing", true, ["Few improvements from testing", "Some improvements from testing", "Clear improvements from testing"]]]],
      ["COMMUNICATE", "Team explained what they learned and celebrated their progress.", [
        ["Process and lessons", true, ["Process and lessons unclear", "Process and lessons simply explained", "Process and lessons explained in detail"]],
        ["Pride and enthusiasm", true, ["Little pride or enthusiasm", "Some pride or enthusiasm", "Lots of pride and enthusiasm"]]]]
    ] }
  };
  const GEAR = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" d="M12 2.8l1.4 2.4 2.7-.8.5 2.8 2.7.9-.9 2.6 2 1.9-2 1.9.9 2.6-2.7.9-.5 2.8-2.7-.8L12 21.2l-1.4-2.4-2.7.8-.5-2.8-2.7-.9.9-2.6-2-1.9 2-1.9-.9-2.6 2.7-.9.5-2.8 2.7.8z"/><circle cx="12" cy="12" r="3.4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
  const LEVELS = [[1, "Beginning", "Minimal / unclear"], [2, "Developing", "Partial / simple"], [3, "Accomplished", "Clear / detailed"], [4, "Exceeds", "Beyond accomplished — say how"]];
  let rub = load("rubric", null) || { title: "Practice judging " + today(), ip: {}, rd: {}, notes: {}, gp: 3 };
  let rubSaves = load("rubrics", []);
  const rubricsEl = document.getElementById("rt-rubrics");

  function rubScores(r) {
    const out = { ip: 0, rd: 0, cv: 0, cvCount: 0, filled: 0 };
    for (const key of ["ip", "rd"]) {
      RUBRICS[key].areas.forEach((a, ai) => a[2].forEach((row, ri) => {
        const v = r[key][ai + "-" + ri];
        if (!v) return;
        out[key] += v; out.filled++;
        if (row[1]) { out.cv += v; out.cvCount++; }
      }));
    }
    return out;
  }
  function renderRubrics() {
    const set = () => { save("rubric", rub); renderRubrics(); };
    const sc = rubScores(rub);
    const table = (key) => {
      const R = RUBRICS[key];
      const box = (on, cv, label, pick) => h("button", { type: "button", class: "rb-box" + (cv ? " gear" : "") + (on ? " on" : ""),
        "aria-pressed": on ? "true" : "false", "aria-label": label, onclick: pick, html: cv ? GEAR : "" });
      return h("div", { class: "rb-sheet rb-" + R.hue },
        h("div", { class: "rb-title" }, h("h2", {}, R.name), h("span", {}, sc[key] + " / 40")),
        h("p", { class: "rb-inst" }, "Tick one box on every row. If the team EXCEEDS, write how in the Exceeds column."),
        h("div", { class: "rt-tablewrap" }, h("table", { class: "rb-table" },
          h("thead", {}, h("tr", {}, LEVELS.map(([n, name]) => h("th", { class: "rb-h" + n }, name.toUpperCase(), h("br"), n,
            n === 4 ? h("div", { class: "rb-how" }, "How has the team exceeded?") : null)))),
          h("tbody", {}, R.areas.map((a, ai) => [
            h("tr", { class: "rb-area" }, h("td", { colspan: 4 }, h("b", {}, a[0]), " – " + a[1])),
            a[2].map(([text, cv, desc], ri) => {
              const k = ai + "-" + ri;
              const pick = (n) => () => { rub[key][k] = rub[key][k] === n ? 0 : n; set(); };
              return h("tr", { class: "rb-row" },
                desc.map((d, di) => h("td", {}, h("label", { class: "rb-cell" }, box(rub[key][k] === di + 1, cv, text + ": " + LEVELS[di][1], pick(di + 1)), h("span", {}, d)))),
                h("td", { class: "rb-ex" }, h("div", { class: "rb-cell" }, box(rub[key][k] === 4, cv, text + ": Exceeds", pick(4)),
                  rub[key][k] === 4 ? h("textarea", { rows: 2, placeholder: "How?", "aria-label": "How the team exceeded: " + text,
                    oninput: (e) => { rub.notes[key + k] = e.target.value; save("rubric", rub); } }, rub.notes[key + k] || "") : null)));
            })])))),
        h("p", { class: "rb-foot" }, h("span", { html: GEAR }), " Rows with this kind of box also count toward Core Values awards. Core Values are 25% of the Champion's score."));
    };
    const cvAvg = sc.cvCount ? (sc.cv / sc.cvCount).toFixed(2) : "–";
    const side = h("div", { class: "rt-side" },
      h("div", { class: "rt-card" },
        h("input", { type: "text", value: rub.title, maxlength: 60, style: "width:100%", "aria-label": "Rubric title", oninput: (e) => { rub.title = e.target.value; save("rubric", rub); } }),
        h("div", { class: "rt-stat" },
          h("div", {}, h("b", {}, sc.ip), h("span", { class: "rt-small rt-muted" }, "Innovation Project / 40")),
          h("div", {}, h("b", {}, sc.rd), h("span", { class: "rt-small rt-muted" }, "Robot Design / 40")),
          h("div", {}, h("b", {}, sc.cv), h("span", { class: "rt-small rt-muted" }, "Core Values rows / 40 (avg " + cvAvg + ")"))),
        h("p", { class: "rt-small rt-muted", style: "margin-top:10px" }, sc.filled + " of 20 rows filled. Core Values are 25% of the Champion's score; Gracious Professionalism® points from the robot game are added to Core Values."),
        h("div", { class: "rt-row rt-noprint", style: "margin-top:10px" },
          h("button", { class: "rt-btn primary", type: "button", onclick: () => { rubSaves = rubSaves.filter((r) => r.title !== rub.title); rubSaves.unshift(clone(rub)); save("rubrics", rubSaves); renderRubrics(); } }, "Save"),
          h("button", { class: "rt-btn", type: "button", onclick: () => window.print() }, "Print"),
          h("button", { class: "rt-btn", type: "button", onclick: () => { if (confirm("Start a blank rubric?")) { rub = { title: "Practice judging " + today(), ip: {}, rd: {}, notes: {}, gp: 3 }; set(); } } }, "New"))),
      h("div", { class: "rt-card rt-noprint" },
        h("h3", {}, "Saved rubrics"),
        rubSaves.length ? h("ul", { class: "rt-list" }, rubSaves.map((r, i) => { const s = rubScores(r); return h("li", {},
          h("span", {}, r.title, h("span", { class: "rt-muted rt-small" }, " · IP " + s.ip + " · RD " + s.rd + " · CV " + s.cv)),
          h("span", { class: "rt-row" },
            h("button", { class: "rt-btn", type: "button", onclick: () => { rub = clone(r); set(); } }, "Open"),
            h("button", { class: "rt-btn danger", type: "button", "aria-label": "Delete " + r.title, onclick: () => { rubSaves.splice(i, 1); save("rubrics", rubSaves); renderRubrics(); } }, "✕"))); })) :
          h("p", { class: "rt-muted rt-small" }, "Save practice rubrics to see how the team improves.")),
      h("div", { class: "rt-card rt-noprint" },
        h("h3", {}, "Levels"),
        h("ul", { class: "rt-list" }, LEVELS.map(([n, name, hint]) => h("li", {}, h("span", {}, h("b", {}, n + " " + name)), h("span", { class: "rt-muted rt-small" }, hint)))),
        h("p", { class: "rt-small rt-muted", style: "margin-top:8px" }, "Read the full wording in the ",
          h("a", { href: "https://firstinspires.blob.core.windows.net/fll/challenge/2026-27/fll-challenge-bioglow-rubrics-color.pdf", target: "_blank", rel: "noopener" }, "official rubrics (PDF)"), ".")));
    rubricsEl.replaceChildren(h("div", { class: "rt-grid" }, h("div", {}, table("ip"), table("rd")), side));
  }

  /* =====================================================================
     4. TOURNAMENT SCORER  (best of 3; ties broken by 2nd, then 3rd best)
     ===================================================================== */
  let tour = load("tournament", { name: "Scrimmage " + today(), teams: [] });
  const tourEl = document.getElementById("rt-tournament");
  const sorted = (t) => t.scores.filter((v) => v !== "" && v != null).map(Number).sort((a, b) => b - a);
  function ranking() {
    return tour.teams.map((t) => ({ t, s: sorted(t) })).sort((a, b) => {
      for (let i = 0; i < 3; i++) { const d = (b.s[i] ?? -1) - (a.s[i] ?? -1); if (d) return d; }
      return 0;
    });
  }
  function renderTournament() {
    const saveT = () => save("tournament", tour);
    const num = h("input", { type: "text", placeholder: "Team #", maxlength: 8, style: "width:90px", "aria-label": "Team number" });
    const nm = h("input", { type: "text", placeholder: "Team name", maxlength: 40, "aria-label": "Team name" });
    const add = () => {
      if (!num.value.trim() && !nm.value.trim()) return;
      tour.teams.push({ num: num.value.trim(), name: nm.value.trim(), scores: ["", "", ""], gp: ["", "", ""] });
      saveT(); renderTournament();
    };
    const ranked = ranking();
    const tieKey = (r) => r.s.slice(0, 3).join("/");
    const entry = h("div", { class: "rt-card" },
      h("div", { class: "rt-row", style: "justify-content:space-between" },
        h("h2", {}, "Tournament scorer"),
        h("input", { type: "text", value: tour.name, maxlength: 50, "aria-label": "Tournament name", oninput: (e) => { tour.name = e.target.value; saveT(); } })),
      h("p", { class: "rt-muted" }, "Enter each team's three match scores. Only the best counts; ties are broken by the 2nd best, then the 3rd best (Robot Game Rulebook)."),
      h("form", { class: "rt-row rt-noprint", onsubmit: (e) => { e.preventDefault(); add(); } }, num, nm, h("button", { class: "rt-btn primary", type: "submit" }, "+ Add team")),
      tour.teams.length ? h("div", { class: "rt-tablewrap", style: "margin-top:12px" }, h("table", { class: "rt-table" },
        h("thead", {}, h("tr", {}, h("th", {}, "Team"), h("th", {}, "Match 1"), h("th", {}, "Match 2"), h("th", {}, "Match 3"), h("th", {}, "GP 1-3"), h("th", {}))),
        h("tbody", {}, tour.teams.map((t, i) => h("tr", {},
          h("td", {}, h("b", {}, t.num), " ", t.name),
          [0, 1, 2].map((m) => h("td", {}, h("input", { type: "number", min: 0, max: MAX, value: t.scores[m], "aria-label": (t.name || t.num) + " match " + (m + 1),
            onchange: (e) => { t.scores[m] = e.target.value === "" ? "" : Math.max(0, Math.min(MAX, Math.round(+e.target.value))); saveT(); renderTournament(); } }),
            h("button", { class: "rt-btn rt-noprint", type: "button", title: "Use the score that is in the Scorer tab now", style: "margin-left:4px;padding:4px 8px",
              onclick: () => { t.scores[m] = total(match); saveT(); renderTournament(); } }, "⇠ " + total(match)))),
          h("td", {}, [0, 1, 2].map((m) => h("select", { "aria-label": (t.name || t.num) + " GP match " + (m + 1), onchange: (e) => { t.gp[m] = e.target.value; saveT(); } },
            ["", "2", "3", "4"].map((v) => h("option", { value: v, selected: String(t.gp[m]) === v }, v || "–"))))),
          h("td", {}, h("button", { class: "rt-btn danger rt-noprint", type: "button", "aria-label": "Remove " + (t.name || t.num), onclick: () => { if (confirm("Remove " + (t.name || t.num) + "?")) { tour.teams.splice(i, 1); saveT(); renderTournament(); } } }, "✕"))))))) :
        h("p", { class: "rt-muted", style: "margin-top:12px" }, "Add the teams at your scrimmage to start."));

    const rank = h("div", { class: "rt-card" },
      h("h2", {}, "Rankings"),
      ranked.length ? h("div", { class: "rt-tablewrap" }, h("table", { class: "rt-table" },
        h("thead", {}, h("tr", {}, h("th", {}, "#"), h("th", {}, "Team"), h("th", {}, "Best"), h("th", {}, "2nd"), h("th", {}, "3rd"), h("th", {}, "GP avg"))),
        h("tbody", {}, ranked.map((r, i) => {
          const tied = ranked.some((o) => o !== r && o.s.length && tieKey(o) === tieKey(r));
          const gps = r.t.gp.filter(Boolean).map(Number);
          return h("tr", { class: i === 0 && r.s.length ? "rt-rank1" : null },
            h("td", {}, i + 1, tied ? h("span", { class: "rt-badge", title: "All three scores tied — tournament officials decide" }, "tie") : null),
            h("td", {}, h("b", {}, r.t.num), " ", r.t.name),
            h("td", {}, h("b", {}, r.s[0] ?? "–")), h("td", {}, r.s[1] ?? "–"), h("td", {}, r.s[2] ?? "–"),
            h("td", {}, gps.length ? (gps.reduce((a, b) => a + b, 0) / gps.length).toFixed(1) : "–"));
        })))) : h("p", { class: "rt-muted" }, "No teams yet."),
      h("div", { class: "rt-row rt-noprint", style: "margin-top:12px" },
        h("button", { class: "rt-btn", type: "button", disabled: !ranked.length, onclick: () => {
          const rows = [["Rank", "Team #", "Team", "Match 1", "Match 2", "Match 3", "Best", "2nd", "3rd"]].concat(ranked.map((r, i) =>
            [i + 1, r.t.num, r.t.name].concat(r.t.scores, [r.s[0] ?? "", r.s[1] ?? "", r.s[2] ?? ""])));
          download((tour.name || "tournament") + ".csv", rows.map((r) => r.map((c) => '"' + esc(c) + '"').join(",")).join("\n"));
        } }, "Download CSV"),
        h("button", { class: "rt-btn", type: "button", onclick: () => window.print() }, "Print"),
        h("button", { class: "rt-btn danger", type: "button", onclick: () => { if (confirm("Clear all teams and scores?")) { tour = { name: "Scrimmage " + today(), teams: [] }; saveT(); renderTournament(); } } }, "Clear all")));
    tourEl.replaceChildren(entry, rank);
  }

  /* ---------- start ---------- */
  renderScorer();
  renderPlanner();
  renderRubrics();
  renderTournament();
  const start = (location.hash.match(/^#(scorer|planner|rubrics|tournament)/) || [])[1];
  if (start) showTab(start);
})();
