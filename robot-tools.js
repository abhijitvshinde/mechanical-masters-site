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
    if (id === "lab") mountLab();
    try { history.replaceState(null, "", "#" + id); } catch (e) { /* ignore */ }
  }
  tabs.forEach((t) => t.addEventListener("click", () => showTab(t.dataset.tab)));

  /* =====================================================================
     1. SCORER
     ===================================================================== */
  const NO_EQUIP = "No equipment constraint: the model can't score if it touches your equipment at the end.";
  const TOKENS = [0, 10, 15, 25, 35, 50, 50];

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
  const RUN_COLORS = ["#ff2bd6", "#ffd400", "#00e5ff", "#ff6a00", "#ffffff", "#b388ff", "#ff3b3b", "#7cff00"];  // bright, easy to see on the green mat
  const MISSION_IDS = MISSIONS.filter((m) => m.id.startsWith("M")).map((m) => m.id);
  const missionMax = Object.fromEntries(MISSIONS.map((m) => [m.id, m.max]));
  const missionName = Object.fromEntries(MISSIONS.map((m) => [m.id, m.name]));

  let plan = load("plan", null) || { name: "Plan A", runs: [{ side: "left", missions: [], attach: "", secs: 25, note: "", items: [] }] };
  let plans = load("plans", []);
  let activeRun = 0;
  const planner = document.getElementById("rt-planner");
  const savePlan = () => save("plan", plan);

  function renderPlanner() {
    anim = null;   // re-drawing the planner stops any playback
    normPlan();
    const used = {};
    plan.runs.forEach((r, i) => r.missions.forEach((m) => { used[m] = i; }));
    const pts = Object.keys(used).reduce((a, m) => a + (missionMax[m] || 0), 0);
    const left = MISSION_IDS.filter((m) => !(m in used));

    const runsCard = h("div", { class: "rt-card" },
      h("div", { class: "rt-row", style: "justify-content:space-between" },
        h("h2", {}, "Strategy planner"),
        h("input", { type: "text", value: plan.name, "aria-label": "Plan name", maxlength: 40, oninput: (e) => { plan.name = e.target.value; savePlan(); } })),
      h("p", { class: "rt-muted" }, "Split the missions into runs. Each run starts in a launch area, does its missions and comes home. Pick a run, then plan it on the field with lines, angles and robot positions."),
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
        h("button", { class: "rt-btn primary", type: "button", onclick: () => { plan.runs.push({ side: "left", missions: [], attach: "", secs: 25, note: "", items: [] }); activeRun = plan.runs.length - 1; savePlan(); renderPlanner(); } }, "+ Add run")));

    const R = plan.robot;
    const num = (key, label, min, max) => h("label", { class: "rt-small" }, label + " ",
      h("input", { type: "number", min, max, value: R[key], "aria-label": label + " in mm", oninput: (e) => { R[key] = Math.max(min, Math.min(max, +e.target.value || 0)); savePlan(); drawField(); } }));
    const portSel = (key, label) => h("label", { class: "rt-small" }, label + " ",
      h("select", { onchange: (e) => { R[key] = e.target.value; savePlan(); updateCode(); } },
        ["A", "B", "C", "D", "E", "F"].map((p) => h("option", { value: p, selected: R[key] === p }, p))));
    const toolBtn = (id, label, tip) => h("button", { class: "rt-btn" + (tool === id ? " primary" : ""), type: "button", title: tip,
      onclick: () => { tool = id; draft = null; renderPlanner(); } }, label);
    const fieldCard = h("div", { class: "rt-card rt-fieldwrap" + (fullScreen ? " rt-fs" : ""), id: "rt-fieldwrap" },
      h("div", { class: "rt-row", style: "justify-content:space-between" },
        h("h3", {}, h("span", { class: "rt-dot", style: "background:" + RUN_COLORS[activeRun % RUN_COLORS.length] }), "Run " + (activeRun + 1) + " · field"),
        h("span", { class: "rt-row rt-noprint" },
          fullScreen ? h("select", { "aria-label": "Run to draw", onchange: (e) => { activeRun = +e.target.value; renderPlanner(); } },
            plan.runs.map((r, i) => h("option", { value: i, selected: i === activeRun }, "Run " + (i + 1)))) : null,
          h("button", { class: "rt-btn", type: "button", onclick: () => { setFull(!fullScreen); } }, fullScreen ? "Exit full screen" : "Full screen"))),
      h("div", { class: "rt-row rt-noprint", style: "margin:8px 0" },
        toolBtn("line", "Line", "Drag a straight line. Shows length (mm) and heading. Hold Shift to snap to 15 degrees."),
        toolBtn("angle", "Angle", "Click 3 points: start, corner, end. Shows the angle and the turn."),
        toolBtn("robot", "Robot", "Click to place the robot, drag to point it. Hold Shift to snap to 15 degrees."),
        toolBtn("pen", "Pen", "Freehand drawing"),
        h("span", { style: "flex:1" }),
        h("button", { class: "rt-btn", type: "button", onclick: () => { plan.runs[activeRun].items.pop(); draft = null; savePlan(); drawField(); } }, "Undo"),
        h("button", { class: "rt-btn", type: "button", onclick: () => { if (confirm("Clear everything drawn for run " + (activeRun + 1) + "?")) { plan.runs[activeRun].items = []; savePlan(); drawField(); } } }, "Clear run"),
        h("label", { class: "rt-small" }, h("input", { type: "checkbox", checked: showNums, onchange: (e) => { showNums = e.target.checked; drawField(); } }), " Mission numbers"),
        h("label", { class: "rt-small" }, h("input", { type: "checkbox", checked: showBot, onchange: (e) => { showBot = e.target.checked; drawField(); } }), " Robot on path"),
        h("button", { class: "rt-btn", type: "button", onclick: () => { const c = document.getElementById("rt-field"); const a = h("a", { href: c.toDataURL("image/png"), download: (plan.name || "plan") + " run " + (activeRun + 1) + ".png" }); document.body.append(a); a.click(); a.remove(); } }, "Save picture"),
        h("button", { id: "rt-play", class: "rt-btn primary", type: "button", onclick: () => { anim ? stopAnim() : playRun(); } }, anim ? "\u25a0 Stop" : "\u25b6 Play run"),
        h("label", { class: "rt-small" }, "Speed ", h("select", { "aria-label": "Play speed", onchange: (e) => { playSpeed = +e.target.value; } },
          [[0.25, "\u00bc\u00d7"], [0.5, "\u00bd\u00d7"], [1, "Real"], [2, "2\u00d7"]].map(([v, l]) => h("option", { value: v, selected: v === playSpeed }, l))))),
      h("div", { class: "rt-row rt-noprint", style: "margin:0 0 8px" },
        h("button", { class: "rt-btn" + (show3d ? "" : " primary"), type: "button", onclick: () => { show3d = false; renderPlanner(); } }, "2D map"),
        h("button", { class: "rt-btn" + (show3d ? " primary" : ""), type: "button", onclick: () => { show3d = true; renderPlanner(); } }, "3D map"),
        show3d ? h("span", { class: "rt-row" },
          h("span", { class: "rt-muted rt-small" }, "View: "),
          [["angle", "Angled"], ["top", "Top"], ["home", "From home"]].map(([k, l]) => h("button", { class: "rt-btn", type: "button", onclick: () => { if (field3d) field3d.view(k); } }, l)),
          h("span", { class: "rt-muted rt-small" }, " · drag to turn, scroll to zoom, click a mission for its photo. Draw in 2D; the 3D map follows.")) : null),
      h("div", { id: "rt-3d", class: "rt-3dbox", hidden: !show3d }),
      h("div", { class: "rt-canvasbox", hidden: show3d },
        h("canvas", { id: "rt-field", class: "rt-canvas", width: 1600, height: Math.round(1600 * MAT_H / MAT_W), "aria-label": "Field. Use the tools to draw lines, angles and robot positions." }),
        h("div", { id: "rt-readout", class: "rt-readout" }, "Move over the mat")),
      h("details", { class: "rt-noprint", open: sizeOpen, ontoggle: (e) => { sizeOpen = e.target.open; } },
        h("summary", {}, h("b", {}, "Our robot size (mm)"), h("span", { class: "rt-muted rt-small" }, " · the robot is drawn at the end of every line, facing the way it drove")),
        h("div", { class: "rt-row", style: "margin-top:8px" },
          num("w", "Width", 50, 400), num("l", "Length", 50, 400),
          num("arm", "Front arm length", 0, 400), num("armW", "Arm width", 5, 300),
          h("label", { class: "rt-small" }, "Side block ", h("select", { onchange: (e) => { R.side = e.target.value; savePlan(); drawField(); } },
            [["none", "None"], ["left", "Left"], ["right", "Right"], ["both", "Both"]].map(([v, t]) => h("option", { value: v, selected: R.side === v }, t)))),
          num("sideW", "Block sticks out", 5, 300), num("sideL", "Block length", 5, 400)),
        h("div", { class: "rt-row", style: "margin-top:8px" },
          portSel("rightPort", "Right motor port"), portSel("leftPort", "Left motor port (reversed)"),
          num("wheel", "Wheel diameter", 20, 200), num("axle", "Axle track", 50, 400))),
      h("p", { class: "rt-muted rt-small" }, "Official BIOGLOW mat, about 2019 x 1143 mm (79.5 x 45 in). X is measured from the left wall, Y from the home (bottom) wall. Heading 0\u00b0 points straight up the mat, 90\u00b0 to the right."));

    const side = h("div", { class: "rt-side" },
      h("div", { class: "rt-card", id: "rt-plan-totals" }),
      h("div", { class: "rt-card rt-noprint" },
        h("h3", {}, "Saved plans"),
        h("div", { class: "rt-row" },
          h("button", { class: "rt-btn primary", type: "button", onclick: () => { plans = plans.filter((p) => p.name !== plan.name); plans.unshift(clone(plan)); save("plans", plans); renderPlanner(); } }, "Save plan"),
          h("button", { class: "rt-btn", type: "button", onclick: () => { if (confirm("Start a new empty plan? (Save this one first.)")) { plan = { name: "Plan " + String.fromCharCode(65 + plans.length % 26), runs: [{ side: "left", missions: [], attach: "", secs: 25, note: "", items: [] }] }; activeRun = 0; savePlan(); renderPlanner(); } } }, "New"),
          h("button", { class: "rt-btn", type: "button", onclick: () => window.print() }, "Print")),
        plans.length ? h("ul", { class: "rt-list" }, plans.map((p, i) => h("li", {},
          h("span", {}, p.name, h("span", { class: "rt-muted rt-small" }, " · " + p.runs.length + " runs")),
          h("span", { class: "rt-row" },
            h("button", { class: "rt-btn", type: "button", onclick: () => { plan = clone(p); activeRun = 0; savePlan(); renderPlanner(); } }, "Open"),
            h("button", { class: "rt-btn danger", type: "button", "aria-label": "Delete " + p.name, onclick: () => { plans.splice(i, 1); save("plans", plans); renderPlanner(); } }, "✕"))))) :
          h("p", { class: "rt-muted rt-small" }, "No saved plans yet.")));

    const codeCard = h("div", { class: "rt-card rt-noprint" },
      h("div", { class: "rt-row", style: "justify-content:space-between" },
        h("h3", {}, "Pybricks code for run " + (activeRun + 1)),
        h("button", { class: "rt-btn primary", type: "button", onclick: (e) => {
          const t = document.getElementById("rt-code").textContent, b = e.target;
          const done = () => { b.textContent = "Copied ✓"; setTimeout(() => { b.textContent = "Copy code"; }, 1500); };
          if (navigator.clipboard) navigator.clipboard.writeText(t).then(done, () => {}); } }, "Copy code")),
      h("p", { class: "rt-muted rt-small" }, "Made from the lines you drew, in order. Turns go from the robot's heading to each new line. Paste it into code.pybricks.com, then test and fine-tune on the real mat."),
      h("pre", { id: "rt-code", class: "rt-code" }),
      h("details", { style: "margin-top:10px", open: true },
        h("summary", {}, h("b", {}, "Paste our code \u2192 draw it on the field")),
        h("p", { class: "rt-muted rt-small" }, "Paste a Pybricks program. Every robot.straight() and robot.turn() is drawn for run " + (activeRun + 1) + ". It starts from the first robot you placed on this run (use the Robot tool first), or else from the " + (plan.runs[activeRun].side === "right" ? "right" : "left") + " home area facing up the mat. Negative straights are drawn as backing up."),
        h("textarea", { id: "rt-import", rows: 8, spellcheck: "false", class: "rt-code", style: "width:100%;box-sizing:border-box", placeholder: "robot.straight(200)\nrobot.turn(40)\n..." }),
        h("div", { class: "rt-row", style: "margin-top:8px" },
          h("button", { class: "rt-btn primary", type: "button", onclick: () => importCode(document.getElementById("rt-import").value) }, "Draw this code"))));

    planner.replaceChildren(h("div", { class: "rt-grid" }, h("div", {}, runsCard, fieldCard, codeCard), side));
    updateTotals();
    setupCanvas();
    if (field3d) { field3d.dispose(); field3d = null; }
    if (show3d) mount3d();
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

  // ---------- field drawing (all positions in mm; origin = top-left corner of the mat) ----------
  const MAT_W = 2019, MAT_H = 1143;     // mat about 79.5 x 45 in (93 in table minus two 6.75 in storage areas)
  let show3d = false, field3d = null, anim = null, playSpeed = 0.5, tool = "line", draft = null, showNums = true, showBot = true, sizeOpen = true, fullScreen = false, lastHeading = 0;
  let fieldImg = null;
  (function () { const im = new Image(); im.onload = () => { fieldImg = im; drawField(); }; im.src = "assets/field-mat.jpg?v=2"; })();
  function normPlan() {
    plan.robot = Object.assign({ w: 180, l: 200, arm: 100, armW: 40, side: "none", sideW: 40, sideL: 80,
      rightPort: "B", leftPort: "F", wheel: 60, axle: 121 }, plan.robot || {});   // ports + wheels from the team's Dec 2026 robot code
    plan.runs.forEach((r) => {
      if (!r.items) r.items = (r.paths || []).filter((q) => q.length > 1).map((q) => ({ t: "pen", pts: q.map(([x, y]) => [x * MAT_W, y * MAT_H]) }));
      delete r.paths;
    });
  }
  function setFull(on) {
    fullScreen = on;
    try {
      if (on && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
      else if (!on && document.fullscreenElement) document.exitFullscreen();
    } catch (e) { /* not supported */ }
    document.body.classList.toggle("rt-noscroll", on);
    renderPlanner();
  }
  document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && fullScreen) { fullScreen = false; document.body.classList.remove("rt-noscroll"); renderPlanner(); } });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && fullScreen && !document.fullscreenElement) setFull(false);
    if (e.key === "Escape" && draft) { draft = null; drawField(); }
  });

  const heading = (a, b) => ((Math.atan2(b[0] - a[0], a[1] - b[1]) * 180 / Math.PI) + 360) % 360;
  const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const lineH = (it) => (heading(it.a, it.b) + (it.back ? 180 : 0)) % 360;   // the way the robot faces on this line
  function snapDir(a, b, on) {
    if (!on) return b;
    const len = dist(a, b), hd = Math.round(heading(a, b) / 15) * 15 * Math.PI / 180;
    return [a[0] + len * Math.sin(hd), a[1] - len * Math.cos(hd)];
  }
  function snapPoint(q) {   // stick to line ends / robot centres already on this run
    let best = null, bd = 25;
    for (const it of plan.runs[activeRun].items) {
      const pts = it.t === "line" ? [it.a, it.b] : it.t === "robot" ? [[it.x, it.y]] : it.t === "angle" ? [it.a, it.b, it.c] : [];
      for (const z of pts) { const d = dist(q, z); if (d < bd) { bd = d; best = z; } }
    }
    return best ? best.slice() : q;
  }
  const fmtH = (x) => Math.round(x) % 360 + "\u00b0";
  // Turn the drawn lines of the active run into a Pybricks program (DriveBase straight / turn).
  function updateCode() {
    const box = document.getElementById("rt-code");
    if (!box) return;
    const R = plan.robot, items = plan.runs[activeRun].items;
    const out = [
      "from pybricks.hubs import PrimeHub",
      "from pybricks.pupdevices import Motor",
      "from pybricks.parameters import Direction, Port",
      "from pybricks.robotics import DriveBase",
      "",
      "hub = PrimeHub()",
      "right_motor = Motor(Port." + R.rightPort + ")",
      "left_motor = Motor(Port." + R.leftPort + ", Direction.COUNTERCLOCKWISE)",
      "",
      "robot = DriveBase(left_motor, right_motor, " + R.wheel + ", " + R.axle + ")",
      "",
      "robot.settings(",
      "straight_speed=800,",
      "straight_acceleration=600,",
      "turn_rate=200,",
      "turn_acceleration=160",
      ")",
      "robot.use_gyro(True)",
      "",
      "# " + (plan.name || "Plan") + " - run " + (activeRun + 1) + (plan.runs[activeRun].missions.length ? " (" + plan.runs[activeRun].missions.join(", ") + ")" : "")];
    let h0 = null, end = null, n = 0;
    items.forEach((it) => {
      if (it.t === "robot") { h0 = it.h; end = [it.x, it.y]; return; }
      if (it.t !== "line") return;
      const hd = lineH(it);
      if (end && dist(end, it.a) > 20) out.push("# note: this line starts " + Math.round(dist(end, it.a)) + " mm away from where the robot stopped");
      if (h0 != null) { const d = Math.round(((hd - h0 + 540) % 360) - 180); if (d) out.push("robot.turn(" + d + ")"); }
      out.push("robot.straight(" + (it.back ? "-" : "") + Math.round(dist(it.a, it.b)) + ")");
      h0 = hd; end = it.b; n++;
    });
    if (!n) out.push("# Draw lines on the field for this run and the moves appear here.");
    box.textContent = out.join("\n");
  }

  // Read robot.straight / robot.turn from a pasted program and draw them as lines for the active run.
  function importCode(src) {
    const moves = [];
    src.split(/\r?\n/).forEach((ln) => {
      const s = ln.replace(/#.*/, "");
      const m = s.match(/\.\s*(straight|turn)\s*\(\s*(-?\d+(?:\.\d+)?)\s*\)/);
      if (m) moves.push([m[1], +m[2]]);
    });
    if (!moves.length) { alert("No robot.straight(...) or robot.turn(...) found in that code."); return; }
    const r = plan.runs[activeRun];
    const start = r.items.find((it) => it.t === "robot") ||
      { t: "robot", x: r.side === "right" ? MAT_W - 200 : 200, y: MAT_H - 150, h: 0 };
    if (r.items.some((it) => it !== start) && !confirm("Replace what is drawn for run " + (activeRun + 1) + " with this code?")) return;
    let x = start.x, y = start.y, hd = start.h, turned = false;
    const items = [{ t: "robot", x: start.x, y: start.y, h: start.h }];
    moves.forEach(([kind, v]) => {
      if (kind === "turn") { hd = (hd + v + 3600) % 360; turned = true; return; }
      const rad = hd * Math.PI / 180, nx = x + v * Math.sin(rad), ny = y - v * Math.cos(rad);
      const r1 = (v) => Math.round(v * 10) / 10, a = [r1(x), r1(y)], b = [r1(nx), r1(ny)];
      items.push(v < 0 ? { t: "line", a, b, back: true } : { t: "line", a, b });
      x = nx; y = ny; turned = false;
    });
    if (turned) items.push({ t: "robot", x: Math.round(x), y: Math.round(y), h: Math.round(hd * 10) / 10 });
    r.items = items; lastHeading = hd; draft = null; savePlan(); drawField();
  }

  // ---------- 3D map (extra view; the 2D map stays the drawing surface) ----------
  window.rtPlanner = { plan: () => plan, activeRun: () => activeRun, anim: () => anim, lineH, SPOTS, missionName, MAT_W, MAT_H, RUN_COLORS };
  function mount3d() {
    const box = document.getElementById("rt-3d");
    if (!box) return;
    box.textContent = "Loading 3D map\u2026";
    import("./planner3d.js?v=1").then((m) => {
      if (!show3d || !document.body.contains(box)) return;
      box.textContent = ""; field3d = new m.Field3D(box);
    }).catch(() => { box.textContent = "The 3D map could not load (it needs an internet connection and WebGL)."; });
  }

  // ---------- Robot Lab tab: code -> 3D robot (robotlab.js loads on first open) ----------
  function mountLab() {
    const box = document.getElementById("rt-lab");
    if (!box || mountLab.done) return;
    mountLab.done = true; box.textContent = "Loading Robot Lab\u2026";
    import("./robotlab.js?v=1").then((m) => m.mount(box))
      .catch(() => { mountLab.done = false; box.textContent = "Robot Lab could not load (it needs an internet connection and WebGL)."; });
  }

  // ---------- play the run: the robot drives the drawn path on the mat ----------
  // Speeds come from the robot.settings in our code (800 mm/s straight, 200 deg/s turns).
  const STRAIGHT_SPEED = 800, TURN_RATE = 200;
  function buildSteps() {
    const items = plan.runs[activeRun].items, steps = [];
    let pose = null;
    items.forEach((it) => {
      if (it.t === "robot") {
        if (pose && dist([pose.x, pose.y], [it.x, it.y]) < 20) {
          const d = ((it.h - pose.h + 540) % 360) - 180;
          if (Math.abs(d) > 0.5) steps.push({ kind: "turn", from: pose, d, cmd: "robot.turn(" + Math.round(d) + ")" });
        }
        pose = { x: it.x, y: it.y, h: it.h }; return;
      }
      if (it.t !== "line") return;
      const hd = lineH(it);
      if (!pose || dist([pose.x, pose.y], it.a) > 20) pose = { x: it.a[0], y: it.a[1], h: hd };
      const d = ((hd - pose.h + 540) % 360) - 180;
      if (Math.abs(d) > 0.5) { steps.push({ kind: "turn", from: pose, d, cmd: "robot.turn(" + Math.round(d) + ")" }); pose = { x: pose.x, y: pose.y, h: hd }; }
      const len = dist(it.a, it.b);
      steps.push({ kind: "move", from: { x: it.a[0], y: it.a[1], h: hd }, to: { x: it.b[0], y: it.b[1], h: hd }, len,
        cmd: "robot.straight(" + (it.back ? "-" : "") + Math.round(len) + ")" });
      pose = { x: it.b[0], y: it.b[1], h: hd };
    });
    steps.forEach((s) => { s.ms = (s.kind === "move" ? s.len / STRAIGHT_SPEED : Math.abs(s.d) / TURN_RATE) * 1000 + 150; });
    return steps;
  }
  function playRun() {
    const steps = buildSteps();
    if (!steps.length) { alert("Draw some lines for run " + (activeRun + 1) + " first (or paste code below the field)."); return; }
    anim = { steps, i: 0, t: 0, last: performance.now(), pose: steps[0].from, trail: [[steps[0].from.x, steps[0].from.y]], cmd: steps[0].cmd };
    const btn = document.getElementById("rt-play"); if (btn) btn.textContent = "\u25a0 Stop";
    requestAnimationFrame(frame);
  }
  function stopAnim() {
    anim = null;
    const btn = document.getElementById("rt-play"); if (btn) btn.textContent = "\u25b6 Play run";
    drawField();
  }
  function frame(now) {
    if (!anim) return;
    if (!document.getElementById("rt-field")) { anim = null; return; }
    anim.t += (now - anim.last) * playSpeed; anim.last = now;
    let s = anim.steps[anim.i];
    while (s && anim.t >= s.ms) { anim.t -= s.ms; anim.i++; s = anim.steps[anim.i]; }
    if (!s) {                       // finished: hold the last pose for a moment, then stop
      const end = anim.steps[anim.steps.length - 1];
      anim.pose = end.kind === "move" ? end.to : { x: end.from.x, y: end.from.y, h: end.from.h + end.d };
      anim.cmd = "Run " + (activeRun + 1) + " done"; drawField();
      setTimeout(() => { if (anim && anim.i >= anim.steps.length) stopAnim(); }, 1500); return;
    }
    const f = Math.min(1, anim.t / (s.ms - 150 || 1)), e = f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;   // speed up, then slow down
    if (s.kind === "move") {
      anim.pose = { x: s.from.x + (s.to.x - s.from.x) * e, y: s.from.y + (s.to.y - s.from.y) * e, h: s.from.h };
      anim.trail.push([anim.pose.x, anim.pose.y]);
    } else anim.pose = { x: s.from.x, y: s.from.y, h: s.from.h + s.d * e };
    anim.cmd = (anim.i + 1) + "/" + anim.steps.length + "  " + s.cmd;
    drawField();
    requestAnimationFrame(frame);
  }

  function headingBefore(items, idx) {
    for (let j = idx - 1; j >= 0; j--) { const p = items[j]; if (p.t === "line") return lineH(p); if (p.t === "robot") return p.h; }
    return null;
  }
  const turnText = (from, to) => { let d = ((to - from + 540) % 360) - 180; d = Math.round(d); return d === 0 ? "straight" : (d > 0 ? "turn right " : "turn left ") + Math.abs(d) + "\u00b0"; };
  function angleAt(a, b, c) {
    let d = Math.abs(Math.atan2(a[1] - b[1], a[0] - b[0]) - Math.atan2(c[1] - b[1], c[0] - b[0])) * 180 / Math.PI;
    return d > 180 ? 360 - d : d;
  }

  function setupCanvas() {
    const c = document.getElementById("rt-field");
    if (!c) return;
    const out = document.getElementById("rt-readout");
    const mm = (e) => { const r = c.getBoundingClientRect(); return [Math.max(0, Math.min(MAT_W, (e.clientX - r.left) / r.width * MAT_W)), Math.max(0, Math.min(MAT_H, (e.clientY - r.top) / r.height * MAT_H))]; };
    const where = (q) => "X " + Math.round(q[0]) + " mm \u00b7 Y " + Math.round(MAT_H - q[1]) + " mm";
    const run = () => plan.runs[activeRun];
    const commit = (it) => { run().items.push(it); draft = null; savePlan(); drawField(); };
    let down = false;
    c.addEventListener("pointerdown", (e) => {
      const q = mm(e); c.setPointerCapture(e.pointerId); down = true;
      if (tool === "pen") draft = { t: "pen", pts: [q] };
      else if (tool === "line") { const s0 = snapPoint(q); draft = { t: "line", a: s0, b: s0 }; }
      else if (tool === "robot") { const s0 = snapPoint(q); const hb = headingBefore(run().items, run().items.length); draft = { t: "robot", x: s0[0], y: s0[1], h: hb == null ? lastHeading : hb }; }
      else if (tool === "angle") {
        const s0 = snapPoint(q);
        if (!draft || draft.t !== "angle") draft = { t: "angle", pts: [s0, s0] };
        else { draft.pts[draft.pts.length - 1] = s0; if (draft.pts.length === 3) { commit({ t: "angle", a: draft.pts[0], b: draft.pts[1], c: draft.pts[2] }); return; } draft.pts.push(s0); }
      }
      drawField();
    });
    c.addEventListener("pointermove", (e) => {
      const q = mm(e);
      let msg = where(q);
      if (draft && draft.t === "pen" && down) draft.pts.push(q);
      if (draft && draft.t === "line" && down) { draft.b = snapDir(draft.a, q, e.shiftKey); const hb = headingBefore(run().items, run().items.length); msg = Math.round(dist(draft.a, draft.b)) + " mm \u00b7 heading " + fmtH(heading(draft.a, draft.b)) + (hb == null ? "" : " \u00b7 " + turnText(hb, heading(draft.a, draft.b))); }
      if (draft && draft.t === "robot" && down && dist([draft.x, draft.y], q) > 15) {
        draft.h = e.shiftKey ? Math.round(heading([draft.x, draft.y], q) / 15) * 15 : heading([draft.x, draft.y], q);
        msg = "Robot at " + where([draft.x, draft.y]) + " \u00b7 heading " + fmtH(draft.h);
      }
      if (draft && draft.t === "angle") {
        draft.pts[draft.pts.length - 1] = q;
        if (draft.pts.length === 3) { const d = angleAt(draft.pts[0], draft.pts[1], draft.pts[2]); msg = "Angle " + d.toFixed(1) + "\u00b0 \u00b7 turn " + (180 - d).toFixed(1) + "\u00b0"; }
        else msg = "Now click the corner point";
      }
      if (out) out.textContent = msg;
      if (draft) drawField();
    });
    const up = () => {
      if (!down) return; down = false;
      if (!draft) return;
      if (draft.t === "pen") { if (draft.pts.length > 1) commit({ t: "pen", pts: draft.pts.filter((z, i) => i % 2 === 0 || i === draft.pts.length - 1).map((z) => [Math.round(z[0]), Math.round(z[1])]) }); else draft = null; }
      else if (draft.t === "line") { if (dist(draft.a, draft.b) > 5) { lastHeading = heading(draft.a, draft.b); commit({ t: "line", a: draft.a.map(Math.round), b: draft.b.map(Math.round) }); } else draft = null; }
      else if (draft.t === "robot") { lastHeading = draft.h; commit({ t: "robot", x: Math.round(draft.x), y: Math.round(draft.y), h: Math.round(draft.h * 10) / 10 }); }
      drawField();
    };
    c.addEventListener("pointerup", up);
    c.addEventListener("pointercancel", up);
  }

  function drawField() {
    const c = document.getElementById("rt-field");
    if (!c) return;
    const g = c.getContext("2d"), W = c.width, H = c.height, k = W / MAT_W;
    g.clearRect(0, 0, W, H);
    if (fieldImg) g.drawImage(fieldImg, 0, 0, W, H);
    else { g.fillStyle = "#14532d"; g.fillRect(0, 0, W, H); }
    if (showNums) {
      DOCKS.forEach(([x, y]) => { g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 3; g.strokeRect(x * W - 20, y * H - 20, 40, 40); });
      g.font = "700 16px 'JetBrains Mono', monospace"; g.textAlign = "center";
      const done = new Set(plan.runs.flatMap((r) => r.missions));
      Object.entries(SPOTS).forEach(([id, [x, y]]) => {
        const mid = id === "10b" ? "M10" : id;
        g.globalAlpha = 0.9;
        g.fillStyle = done.has(mid) ? "#a6e22e" : "#dc2626"; g.beginPath(); g.roundRect(x * W - 20, y * H - 13, 40, 26, 7); g.fill();
        g.globalAlpha = 1; g.fillStyle = done.has(mid) ? "#06121f" : "#fff"; g.fillText(mid.slice(1), x * W, y * H + 6);
      });
    }
    updateCode();
    plan.runs.forEach((r, i) => {
      const col = RUN_COLORS[i % RUN_COLORS.length], on = i === activeRun;
      g.globalAlpha = on ? 1 : 0.4;
      r.items.forEach((it, j) => drawItem(g, it, col, k, on, headingBefore(r.items, j)));
      g.globalAlpha = 1;
    });
    if (anim && anim.pose) {
      const col = RUN_COLORS[activeRun % RUN_COLORS.length], p = anim.pose;
      if (anim.trail.length > 1) {
        g.lineWidth = 4; g.beginPath(); g.moveTo(anim.trail[0][0] * k, anim.trail[0][1] * k);
        anim.trail.forEach(([x, y]) => g.lineTo(x * k, y * k)); haloStroke(g, "#ffffff");
      }
      robotShape(g, p.x, p.y, p.h, col, k, false);
      label(g, anim.cmd, p.x * k, (p.y - plan.robot.l / 2 - 50) * k);
    }
    if (draft) {
      const col = RUN_COLORS[activeRun % RUN_COLORS.length];
      if (draft.t === "angle") { const [a, b, c2] = draft.pts; drawItem(g, draft.pts.length === 3 ? { t: "angle", a, b, c: c2 } : { t: "line", a, b, ghost: true }, col, k, true); }
      else drawItem(g, draft, col, k, true, headingBefore(plan.runs[activeRun].items, plan.runs[activeRun].items.length));
    }
  }
  function label(g, text, x, y) {
    g.save(); g.globalAlpha = 1;
    g.font = "700 22px Outfit, sans-serif"; g.textAlign = "center";
    const w = g.measureText(text).width + 14;
    g.fillStyle = "rgba(6,18,31,.85)"; g.beginPath(); g.roundRect(x - w / 2, y - 16, w, 26, 6); g.fill();
    g.fillStyle = "#fff"; g.fillText(text, x, y + 4);
    g.restore();
  }
  function arrowHead(g, a, b, k) {
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), x = b[0] * k, y = b[1] * k;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x - 18 * Math.cos(ang - 0.45), y - 18 * Math.sin(ang - 0.45));
    g.moveTo(x, y); g.lineTo(x - 18 * Math.cos(ang + 0.45), y - 18 * Math.sin(ang + 0.45)); g.stroke();
  }
  // Dark outline first, then the colour on top, so lines stand out on any part of the mat.
  function haloStroke(g, col) {
    const w = g.lineWidth; g.save(); g.strokeStyle = "rgba(0,0,0,.8)"; g.lineWidth = w + 5; g.stroke(); g.restore();
    g.strokeStyle = col; g.stroke();
  }
  function robotShape(g, x, y, h, col, k, ghost) {
    const R = plan.robot;
    g.save(); g.translate(x * k, y * k); g.rotate(h * Math.PI / 180); g.scale(k, k);
    if (ghost) g.setLineDash([12, 8]);
    const rect = (rx, ry, w, hh) => { g.fillStyle = col + (ghost ? "33" : "55"); g.fillRect(rx, ry, w, hh); g.lineWidth = 6 / k; g.strokeStyle = "rgba(0,0,0,.8)"; g.strokeRect(rx, ry, w, hh); g.lineWidth = 3 / k; g.strokeStyle = col; g.strokeRect(rx, ry, w, hh); };
    rect(-R.w / 2, -R.l / 2, R.w, R.l);
    if (R.arm > 0) rect(-R.armW / 2, -R.l / 2 - R.arm, R.armW, R.arm);
    if (R.side === "left" || R.side === "both") rect(-R.w / 2 - R.sideW, -R.l / 2, R.sideW, R.sideL);
    if (R.side === "right" || R.side === "both") rect(R.w / 2, -R.l / 2, R.sideW, R.sideL);
    g.setLineDash([]);
    g.fillStyle = "#fff"; g.beginPath(); g.moveTo(0, -R.l / 2 + 12); g.lineTo(-R.w / 6, -R.l / 2 + 12 + R.w / 5); g.lineTo(R.w / 6, -R.l / 2 + 12 + R.w / 5); g.closePath(); g.fill();
    g.restore();
  }
  function drawItem(g, it, col, k, on, hBefore) {
    g.strokeStyle = col; g.fillStyle = col; g.lineCap = g.lineJoin = "round";
    if (it.t === "pen") {
      if (it.pts.length < 2) return;
      g.lineWidth = on ? 5 : 3; g.beginPath(); g.moveTo(it.pts[0][0] * k, it.pts[0][1] * k);
      it.pts.forEach(([x, y]) => g.lineTo(x * k, y * k)); haloStroke(g, col);
      arrowHead(g, it.pts[it.pts.length - 2], it.pts[it.pts.length - 1], k);
    } else if (it.t === "line") {
      const hd = lineH(it);
      if (!it.ghost && on && showBot && !anim) robotShape(g, it.b[0], it.b[1], hd, col, k, true);
      g.lineWidth = on ? 6 : 4; g.setLineDash(it.ghost ? [10, 8] : []);
      g.beginPath(); g.moveTo(it.a[0] * k, it.a[1] * k); g.lineTo(it.b[0] * k, it.b[1] * k); haloStroke(g, col); g.setLineDash([]);
      [it.a, it.b].forEach(([x, y]) => { g.beginPath(); g.arc(x * k, y * k, 5, 0, Math.PI * 2); g.fill(); });
      if (!it.ghost) {
        arrowHead(g, it.a, it.b, k);
        if (on && !anim) label(g, (it.back ? "back " : "") + Math.round(dist(it.a, it.b)) + " mm \u00b7 " + fmtH(hd) + (hBefore == null ? "" : " \u00b7 " + turnText(hBefore, hd)), (it.a[0] + it.b[0]) / 2 * k, (it.a[1] + it.b[1]) / 2 * k - 18);
      }
    } else if (it.t === "angle") {
      g.lineWidth = 3; g.setLineDash([8, 6]);
      g.beginPath(); g.moveTo(it.a[0] * k, it.a[1] * k); g.lineTo(it.b[0] * k, it.b[1] * k); g.lineTo(it.c[0] * k, it.c[1] * k); haloStroke(g, col); g.setLineDash([]);
      const a1 = Math.atan2(it.a[1] - it.b[1], it.a[0] - it.b[0]), a2 = Math.atan2(it.c[1] - it.b[1], it.c[0] - it.b[0]);
      let d = a2 - a1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      g.beginPath(); g.arc(it.b[0] * k, it.b[1] * k, 40, a1, a1 + d, d < 0); haloStroke(g, col);
      const deg = angleAt(it.a, it.b, it.c);
      if (on) label(g, deg.toFixed(1) + "\u00b0 (turn " + (180 - deg).toFixed(1) + "\u00b0)", it.b[0] * k + 70 * Math.cos(a1 + d / 2), it.b[1] * k + 70 * Math.sin(a1 + d / 2));
    } else if (it.t === "robot") {
      if (anim) return;   // while playing, only the moving robot is shown
      robotShape(g, it.x, it.y, it.h, col, k, false);
      g.fillStyle = "#fff"; g.beginPath(); g.arc(it.x * k, it.y * k, 4, 0, Math.PI * 2); g.fill();
      if (on) label(g, fmtH(it.h), it.x * k, it.y * k + (plan.robot.l / 2 + 40) * k);
    }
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
  const start = (location.hash.match(/^#(scorer|planner|lab|rubrics|tournament)/) || [])[1];
  if (start) showTab(start);
})();
