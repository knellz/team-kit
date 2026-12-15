// Team Kit: the Make tab (one assembly line for any party) and Korey's approval screen.
// Pictures are made by the `make` function; the words on the picture are drawn here in the browser,
// so changing them is instant and free. Text from the server is only ever set with textContent.
(() => {
  "use strict";
  const API = "https://bdvkuskctthhdcejtxja.supabase.co/functions/v1/make";
  const CODE = "team_kit_code";
  const DRAFT = "team_kit_make_";
  const W = 1080, H = 1350, M = 70;
  const PINK = "#ff2d95", WHITE = "#fff", BLACK = "#000";

  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  const STYLES = { strips: "Pink strips", box: "Black box" };
  const SUB = { new: "Waiting on Korey", approved: "Approved", sent_back: "Sent back" };
  const WHERE = { page: "Our pages", ad: "Our ads" };
  const blankDraft = () => ({ genId: null, mediaId: null, finished: false, words: "", style: "strips", custom: "", kind: "", caption: "", mood: "Any", song: "", when: "asap", at: "" });

  const state = {
    ready: false, approver: false, songs: [], evs: [], base: null, blob: null, logo: null, polling: 0, view: "make", started: false,
    draft: blankDraft(),
  };
  const cur = () => state.evs.find((e) => e.id === window.Kit.eventId) || state.evs[0] || null;
  const evName = (id) => state.evs.find((e) => e.id === id)?.name || id || "";

  async function call(action, extra = {}) {
    let res;
    try {
      res = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action, event: cur()?.id,
          code: localStorage.getItem(CODE) || localStorage.getItem("rsvp_team_code") || "",
          name: localStorage.getItem("team_kit_name") || "",
          ...extra,
        }),
      });
    } catch {
      throw new Error("No connection. Check your signal and try again.");
    }
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(out.error || "Something went wrong. Try again."), { status: res.status });
    return out;
  }

  const save = () => { const e = cur(); if (e) localStorage.setItem(DRAFT + e.id, JSON.stringify(state.draft)); };
  const toast = (t) => window.Kit.toast(t);
  function msg(id, text, kind) {
    const n = $(id);
    n.textContent = text || "";
    n.className = "msg" + (kind ? " " + kind : "");
  }

  // ---------- Views ----------
  function show(view) {
    if (state.view === "ready" && view !== "ready") document.dispatchEvent(new Event("ready:close"));
    state.view = view;
    for (const v of ["make", "kit", "approve", "ready"]) $("view-" + v).hidden = v !== view;
    for (const b of document.querySelectorAll(".view-btn")) b.setAttribute("aria-selected", String(b.dataset.view === view));
    if (view === "approve") loadPending();
    if (view === "ready") document.dispatchEvent(new Event("ready:open"));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ---------- Drawing ----------
  const HERE = document.currentScript ? document.currentScript.src : location.href;
  function loadLogo(e) {
    state.logo = null;
    if (!e || !e.logo) return Promise.resolve();
    return new Promise((r) => {
      const img = new Image();
      img.onload = () => { state.logo = img; r(); };
      img.onerror = () => r();
      img.src = new URL(e.logo, HERE).href;
    });
  }
  const fontReady = () => document.fonts.load('100px "Anton"');

  // Same fix as the agents' pictures: pull down bright whites in the lower part of the frame.
  function tame(ctx) {
    const top = Math.round(H * 0.55);
    const img = ctx.getImageData(0, top, W, H - top);
    const d = img.data;
    for (let y = 0; y < H - top; y++) {
      const t = Math.min(1, Math.max(0, ((y + top) / H - 0.55) / 0.25));
      if (!t) continue;
      for (let i = y * W * 4, end = i + W * 4; i < end; i += 4) {
        for (let c = 0; c < 3; c++) {
          const v = d[i + c];
          if (v > 150) d[i + c] = v - (v - 150) * 0.6 * t;
        }
      }
    }
    ctx.putImageData(img, 0, top);
  }

  const font = (ctx, size) => { ctx.font = `${size}px "Anton", sans-serif`; };
  function fit(ctx, text, size, max) {
    font(ctx, size);
    while (size > 30 && ctx.measureText(text).width > max) { size -= 4; font(ctx, size); }
    return size;
  }

  function drawStrips(ctx, lines) {
    const pad = 16, gap = 14;
    const rows = lines.map(([text, size]) => {
      const s = fit(ctx, text, size, W - 2 * M - 2 * pad);
      const m = ctx.measureText(text);
      return { text, size: s, w: m.width, up: m.actualBoundingBoxAscent, h: m.actualBoundingBoxAscent + m.actualBoundingBoxDescent };
    });
    const total = rows.reduce((n, r) => n + r.h + 2 * pad + gap, -gap);
    let y = H - M - total;
    const shade = ctx.createLinearGradient(0, H * 0.35, 0, H);
    shade.addColorStop(0, "rgba(0,0,0,0)");
    shade.addColorStop(0.5, "rgba(0,0,0,.24)");
    shade.addColorStop(1, "rgba(0,0,0,.59)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, H * 0.35, W, H * 0.65);
    for (const r of rows) {
      ctx.fillStyle = PINK;
      ctx.fillRect(M, y, r.w + 2 * pad, r.h + 2 * pad);
      font(ctx, r.size);
      ctx.fillStyle = BLACK;
      ctx.fillText(r.text, M + pad, y + pad + r.up);
      y += r.h + 2 * pad + gap;
    }
    // one pink star, top right
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? 31 : 70;
      ctx.lineTo(W - 150 + rad * Math.cos(a), 200 + rad * Math.sin(a));
    }
    ctx.closePath();
    ctx.fillStyle = PINK;
    ctx.fill();
  }

  function drawBox(ctx, heading, lines) {
    const x0 = M, x1 = W - M, y1 = H - M;
    const head = fit(ctx, heading, 92, x1 - x0 - 80);
    const body = Math.min(40, ...lines.map((l) => fit(ctx, l, 40, x1 - x0 - 80)));
    const y0 = y1 - (head + lines.length * 50 + 90);
    ctx.fillStyle = BLACK;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.lineWidth = 6;
    ctx.strokeStyle = PINK;
    ctx.strokeRect(x0 + 3, y0 + 3, x1 - x0 - 6, y1 - y0 - 6);
    font(ctx, head);
    ctx.fillStyle = PINK;
    ctx.fillText(heading, x0 + 40, y0 + 30 + head);
    font(ctx, body);
    ctx.fillStyle = WHITE;
    lines.forEach((l, i) => ctx.fillText(l, x0 + 40, y0 + 30 + head + 62 + i * 50));
  }

  function wordsFor(e, d) {
    if (d.words === "custom") {
      const line = d.custom.trim().toUpperCase();
      if (!line) return {};
      return {
        strips: [[line, 100], ...(e.custom_strip ? [[e.custom_strip, 52]] : [])],
        box: [line, e.custom_box ? [e.custom_box] : []],
      };
    }
    return e.words[d.words] || {};
  }

  async function draw() {
    const canvas = $("m-canvas");
    const empty = !state.base;
    $("m-empty").hidden = !empty;
    $("m-save").disabled = empty;
    $("m-send").disabled = empty;
    $("step-words").hidden = state.draft.finished;
    $("step-done").hidden = !state.draft.finished;
    const ctx = canvas.getContext("2d");
    if (empty) { state.blob = null; ctx.clearRect(0, 0, W, H); return; }
    await fontReady();
    const e = cur();
    ctx.globalCompositeOperation = "source-over";
    ctx.imageSmoothingQuality = "high";
    const d = state.draft;
    if (d.finished) {
      // An approved picture is already finished: show it whole, change nothing, send the original file.
      ctx.fillStyle = BLACK;
      ctx.fillRect(0, 0, W, H);
      const k = Math.min(W / state.base.width, H / state.base.height);
      const w = state.base.width * k, h = state.base.height * k;
      ctx.drawImage(state.base, (W - w) / 2, (H - h) / 2, w, h);
      state.blob = state.original || null;
      return;
    }
    ctx.drawImage(state.base, 0, 0, W, H);
    tame(ctx);
    ctx.textBaseline = "alphabetic";
    const w = wordsFor(e, d);
    if (d.style === "box" && w.box) drawBox(ctx, w.box[0], w.box[1]);
    else if (w.strips) drawStrips(ctx, w.strips);
    if (state.logo) {
      ctx.globalCompositeOperation = "screen";
      ctx.drawImage(state.logo, M, M, 320, Math.round((320 * state.logo.height) / state.logo.width));
      ctx.globalCompositeOperation = "source-over";
    }
    canvas.toBlob((b) => { state.blob = b; }, "image/png");
  }

  async function useBase(url, genId) {
    const r = await fetch(url);
    if (!r.ok) throw new Error("Couldn't load that picture. Try again.");
    state.base = await createImageBitmap(await r.blob());
    Object.assign(state.draft, { genId, mediaId: null, finished: false });
    state.original = null;
    save();
    await draw();
    markRecent();
  }

  // An approved picture from the wall goes in as it is.
  async function useMedia(item, quiet) {
    try {
      msg("m-msg", "");
      state.polling++;
      waiting(false);
      const r = await fetch(item.full);
      if (!r.ok) throw new Error("Couldn't load that picture. Try again.");
      const blob = await r.blob();
      state.original = blob;
      state.base = await createImageBitmap(blob);
      Object.assign(state.draft, { genId: null, mediaId: item.id, finished: true });
      save();
      markRecent();
      show("make");
      await draw();
      if (!quiet) toast("Picture picked");
    } catch (e) {
      toast(e.message);
    }
  }

  // ---------- Pictures ----------
  function waiting(on, started) {
    $("m-wait").hidden = !on;
    $("m-new").disabled = on;
    $("m-new").textContent = on ? "Making it…" : state.base && !state.draft.finished ? "New picture" : "Make a picture";
    clearInterval(state.tick);
    if (!on) return;
    $("m-empty").hidden = true;
    const t0 = started ? Date.parse(started) : Date.now();
    const paint = () => { $("m-secs").textContent = `${Math.max(0, Math.round((Date.now() - t0) / 1000))}s · usually about 2 minutes`; };
    paint();
    state.tick = setInterval(paint, 1000);
  }

  async function poll(id, started) {
    const run = ++state.polling;
    waiting(true, started);
    let misses = 0;
    while (run === state.polling) {
      await new Promise((r) => setTimeout(r, 4000));
      if (run !== state.polling) return;
      try {
        const s = await call("gen_status", { id });
        misses = 0;
        if (run !== state.polling) return;
        if (s.status === "done") {
          await useBase(s.url, id);
          waiting(false);
          msg("m-msg", "Done. Look at hands and faces before you use it.", "ok");
          loadRecent();
          return;
        }
        if (s.status === "failed") throw Object.assign(new Error(s.error || "That didn't work. Try again."), { final: true });
      } catch (e) {
        if (!e.final && ++misses < 5) continue;
        if (run !== state.polling) return;
        waiting(false);
        draw();
        msg("m-msg", e.message, "err");
        return;
      }
    }
  }

  async function newPicture() {
    msg("m-msg", "");
    $("m-new").disabled = true;
    try {
      const out = await call("gen_start", { note: $("m-note").value.trim() });
      poll(out.id);
    } catch (e) {
      $("m-new").disabled = false;
      msg("m-msg", e.message, "err");
    }
  }

  function markRecent() {
    for (const b of $("m-recent").querySelectorAll("button")) b.setAttribute("aria-pressed", String(!state.draft.finished && b.dataset.id === state.draft.genId));
  }
  async function loadRecent() {
    const out = await call("gen_list");
    $("m-recent-h").hidden = !out.items.length;
    $("m-recent").replaceChildren(...out.items.map((it) => {
      const b = el("button", "recent-b");
      b.type = "button";
      b.dataset.id = it.id;
      b.setAttribute("aria-label", "Use this picture");
      const img = new Image();
      img.alt = "";
      img.loading = "lazy";
      img.src = it.url;
      b.append(img);
      b.addEventListener("click", () => useBase(it.url, it.id).catch((e) => msg("m-msg", e.message, "err")));
      return b;
    }));
    markRecent();
    return out;
  }

  // ---------- Choice chips ----------
  function chips(box, options, current, onPick) {
    box.replaceChildren(...Object.entries(options).map(([key, label]) => {
      const b = el("button", "pick", label);
      b.type = "button";
      b.setAttribute("aria-pressed", String(key === current));
      b.addEventListener("click", () => {
        for (const o of box.children) o.setAttribute("aria-pressed", String(o === b));
        onPick(key);
      });
      return b;
    }));
  }

  // ---------- Caption and song ----------
  async function writeCaption() {
    msg("m-cap-msg", "");
    $("m-write").disabled = true;
    $("m-write").textContent = "Writing…";
    try {
      const extra = { kind: state.draft.kind, note: $("m-note").value.trim() };
      if (state.draft.genId && !state.draft.finished) extra.gen_id = state.draft.genId;
      const out = await call("caption", extra);
      $("m-cap").value = state.draft.caption = out.caption;
      save();
    } catch (e) {
      msg("m-cap-msg", e.message, "err");
    } finally {
      $("m-write").disabled = false;
      $("m-write").textContent = state.draft.caption ? "Write another" : "Write caption";
    }
  }

  function paintSong() {
    const s = state.draft.song;
    $("m-song").textContent = s || "No song yet";
    $("m-song").classList.toggle("none", !s);
    $("m-another").textContent = s ? "Another" : "Pick one";
  }
  function pickSong() {
    const mood = state.draft.mood;
    const list = state.songs.filter((s) => mood === "Any" || s.mood === mood)
      .map((s) => `${s.song} · ${s.artist}`).filter((s) => s !== state.draft.song);
    if (!list.length) return;
    state.draft.song = list[Math.floor(Math.random() * list.length)];
    save();
    paintSong();
  }

  // ---------- When it goes up ----------
  function minAt() {
    const t = new Date(Date.now() + 15 * 60000 - new Date().getTimezoneOffset() * 60000);
    return t.toISOString().slice(0, 16);
  }
  function paintWhen() {
    const d = state.draft;
    for (const r of document.querySelectorAll('input[name="when"]')) r.checked = r.value === d.when;
    const at = $("m-at");
    at.hidden = d.when !== "later";
    at.min = minAt();
    at.value = d.at || "";
  }

  // ---------- Save, copy, send ----------
  function saveBlob(blob, name) {
    const file = new File([blob], name, { type: blob.type || "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file] }).catch(() => {});
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  async function copy(text, done) {
    try { await navigator.clipboard.writeText(text); toast(done); }
    catch { toast("Couldn't copy. Press and hold to select it."); }
  }
  const b64 = (blob) => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(",")[1]);
    r.onerror = rej;
    r.readAsDataURL(blob);
  });

  async function send() {
    const d = state.draft;
    const caption = $("m-cap").value.trim();
    if (!state.base) return msg("m-send-msg", "Pick a picture first (step 1).", "err");
    if (caption.length < 10) return msg("m-send-msg", "Add a caption first (step 3).", "err");
    if (!d.song) return msg("m-send-msg", "Pick a song first (step 4).", "err");
    const extra = { post_when: d.when };
    if (d.when === "later") {
      if (!d.at) return msg("m-send-msg", "Pick the day and time it should go up.", "err");
      const t = new Date(d.at);
      if (!(t.getTime() > Date.now() + 10 * 60000)) return msg("m-send-msg", "Pick a time at least 10 minutes from now.", "err");
      extra.post_at = t.toISOString();
    }
    if (d.finished && d.mediaId) extra.media_id = d.mediaId;
    else if (state.blob) extra.image_b64 = await b64(state.blob);
    else return msg("m-send-msg", "One second, the picture is still getting ready. Tap again.", "err");
    $("m-send").disabled = true;
    $("m-send").textContent = "Sending…";
    try {
      await call("submit", { destination: $("m-where").value, caption, song: d.song, note: $("m-sendnote").value.trim(), ...extra });
      $("m-sendnote").value = "";
      msg("m-send-msg", "Sent to Korey. Nothing goes up until he says yes.", "ok");
      loadSubs();
    } catch (e) {
      msg("m-send-msg", e.message, "err");
    } finally {
      $("m-send").disabled = false;
      $("m-send").textContent = "Send to Korey";
    }
  }

  const fmtAt = (iso) => new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const timing = (s) => (s.post_when === "later" && s.post_at ? `Goes up ${fmtAt(s.post_at)}` : "Goes up as soon as approved");

  async function loadSubs() {
    const { items } = await call("my_submissions");
    const ol = $("m-subs");
    if (!items.length) return ol.replaceChildren();
    ol.replaceChildren(el("li", "reqs-h", "What you sent"), ...items.map((s) => {
      const li = el("li", "req sub-row");
      const img = new Image();
      img.alt = "";
      img.src = s.url;
      const text = el("div");
      const top = el("div", "req-top");
      top.append(el("span", null, `${evName(s.event)} · ${WHERE[s.destination]}`), el("span", "pill " + (s.status === "approved" ? "done" : s.status === "new" ? "new" : "seen"), SUB[s.status]));
      text.append(top, el("div", "sub-first", s.caption.split("\n")[0]), el("div", "req-note", timing(s)));
      if (s.reply) text.append(el("div", "req-note", s.reply));
      li.append(img, text);
      return li;
    }));
  }

  // ---------- Korey's approvals ----------
  function card(s, decidedAlready) {
    const c = el("article", "ap");
    const img = new Image();
    img.alt = "Picture waiting for approval";
    img.src = s.url;
    const side = el("div", "ap-side");
    const when = new Date(s.created_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    side.append(el("div", "ap-who", `${s.from} · ${evName(s.event)} · for ${WHERE[s.destination].toLowerCase()}`), el("div", "ap-when", when));
    side.append(el("div", "ap-timing", timing(s)));
    if (s.note) side.append(el("div", "req-note", `Their note: ${s.note}`));
    side.append(el("pre", "ap-cap", s.caption), el("div", "ap-song", `Song (add it after it posts): ${s.song}`));
    const row = el("div", "ap-row");
    const btn = (label, cls, fn) => {
      const b = el("button", "btn " + cls, label);
      b.type = "button";
      b.addEventListener("click", () => fn(b));
      row.append(b);
      return b;
    };
    if (!decidedAlready) {
      const why = el("input", "field");
      why.placeholder = "What should they change?";
      why.maxLength = 500;
      why.hidden = true;
      btn("Approve", "btn-pink", (b) => decide(b, s.id, "approved", ""));
      btn("Send back", "btn-ghost", (b) => {
        if (why.hidden) { why.hidden = false; why.focus(); return; }
        decide(b, s.id, "sent_back", why.value.trim());
      });
      side.append(why, row);
    } else {
      side.append(el("div", "pill " + (s.status === "approved" ? "done" : "seen"), SUB[s.status]));
      if (s.status === "approved") {
        // fetched up front so the share sheet can open straight from the tap
        let blob = null;
        fetch(s.url).then((r) => r.blob()).then((b) => { blob = b; }).catch(() => {});
        btn("Save picture", "btn-pink", () => (blob ? saveBlob(blob, `${s.event}-approved.png`) : toast("Still loading. Tap again.")));
        btn("Copy caption", "btn-ghost", () => copy(s.caption, "Caption copied"));
        side.append(row);
      }
    }
    c.append(img, side);
    return c;
  }

  function paintPending(p) {
    $("a-count").textContent = p.waiting.length ? String(p.waiting.length) : "";
    $("a-spend").textContent = `Pictures made: ${p.spend.today} in the last 24 hours, ${p.spend.total} in all (about $${(p.spend.total * p.spend.each).toFixed(2)}).`;
    $("a-list").replaceChildren(...(p.waiting.length
      ? p.waiting.map((s) => card(s, false))
      : [el("div", "empty", "Nothing waiting on you.")]));
    $("a-done-h").hidden = !p.decided.length;
    $("a-done").replaceChildren(...p.decided.map((s) => card(s, true)));
  }
  async function loadPending() {
    try { paintPending(await call("pending")); }
    catch (e) { $("a-list").replaceChildren(el("div", "empty", e.message)); }
  }
  async function decide(button, id, status, reply) {
    button.disabled = true;
    try {
      paintPending(await call("decide", { id, status, reply }));
      toast(status === "approved" ? "Approved" : "Sent back");
    } catch (e) {
      button.disabled = false;
      toast(e.message);
    }
  }

  // ---------- Start, and switching parties ----------
  async function applyEvent() {
    const e = cur();
    if (!e) return;
    state.polling++;
    waiting(false);
    state.base = null;
    state.blob = null;
    state.original = null;
    msg("m-msg", "");
    msg("m-send-msg", "");
    $("m-subs").replaceChildren();
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(DRAFT + e.id) || "{}"); } catch {}
    state.draft = Object.assign(blankDraft(), saved);
    const d = state.draft;
    if (!e.words[d.words] && d.words !== "custom") d.words = e.words.date ? "date" : Object.keys(e.words)[0] || "";
    if (!e.kinds[d.kind]) d.kind = Object.keys(e.kinds)[0] || "";
    const labels = Object.fromEntries(Object.entries(e.words).map(([k, v]) => [k, v.label]));
    chips($("m-words"), labels, d.words, (k) => { d.words = k; $("m-custom").hidden = k !== "custom"; save(); draw(); });
    chips($("m-style"), STYLES, d.style, (k) => { d.style = k; save(); draw(); });
    chips($("m-kind"), e.kinds, d.kind, (k) => { d.kind = k; save(); });
    $("m-custom").value = d.custom;
    $("m-custom").hidden = d.words !== "custom";
    $("m-cap").value = d.caption;
    $("m-write").textContent = d.caption ? "Write another" : "Write caption";
    $("m-note").value = "";
    paintSong();
    paintWhen();
    const moods = ["Any", ...new Set(state.songs.map((s) => s.mood))];
    chips($("m-mood"), Object.fromEntries(moods.map((m) => [m, m])), d.mood, (k) => { d.mood = k; d.song = ""; save(); pickSong(); });
    await loadLogo(e);
    draw();

    const list = await loadRecent();
    if (list.running) poll(list.running.id, list.running.created_at);
    else if (d.finished && d.mediaId) {
      const it = window.Kit.items().find((i) => i.id === d.mediaId);
      if (it) await useMedia(it, true); else { d.finished = false; d.mediaId = null; }
    } else {
      const mine = list.items.find((i) => i.id === d.genId) || list.items[0];
      if (mine) await useBase(mine.url, mine.id);
    }
    waiting(!!list.running, list.running?.created_at);
    loadSubs();
  }

  async function start() {
    const options = await call("options");
    state.evs = options.events;
    state.songs = options.songs;
    state.approver = options.approver;
    if (!options.ready) msg("m-msg", "The picture maker isn't switched on yet. Korey has to add the key.", "err");
    if (state.approver) {
      $("view-btn-approve").hidden = false;
      call("pending").then(paintPending).catch(() => {});
      if (location.hash === "#approvals") show("approve");
    }
    state.started = true;
    await applyEvent();
  }

  for (const b of document.querySelectorAll(".view-btn")) b.addEventListener("click", () => show(b.dataset.view));
  $("m-new").addEventListener("click", newPicture);
  $("m-approved").addEventListener("click", () => {
    show("kit");
    toast("Tap a picture, then Use in a post");
  });
  $("m-custom").addEventListener("input", (e) => { state.draft.custom = e.target.value; save(); draw(); });
  $("m-write").addEventListener("click", writeCaption);
  $("m-cap").addEventListener("input", (e) => { state.draft.caption = e.target.value; save(); });
  $("m-another").addEventListener("click", pickSong);
  $("m-save").addEventListener("click", () => {
    if (!state.blob) return toast("One second, still getting ready. Tap again.");
    const ext = state.blob.type === "image/jpeg" ? "jpg" : "png";
    saveBlob(state.blob, `${cur()?.id || "team"}-post.${ext}`);
  });
  $("m-copy").addEventListener("click", () => copy($("m-cap").value, "Caption copied"));
  $("m-link").addEventListener("click", () => cur() && copy(cur().link, "Link copied"));
  $("m-send").addEventListener("click", send);
  for (const r of document.querySelectorAll('input[name="when"]')) {
    r.addEventListener("change", () => { state.draft.when = r.value; save(); paintWhen(); });
  }
  $("m-at").addEventListener("change", (e) => { state.draft.at = e.target.value; save(); });
  setInterval(() => {
    if (state.approver && !document.hidden) call("pending").then((p) => {
      if (state.view === "approve" && !$("a-list").contains(document.activeElement)) paintPending(p);
      else $("a-count").textContent = p.waiting.length ? String(p.waiting.length) : "";
    }).catch(() => {});
  }, 60000);

  window.Kit.use = (item) => useMedia(item);
  window.Kit.show = show;
  document.addEventListener("kit:event", () => { if (state.started) applyEvent().catch((e) => msg("m-msg", e.message, "err")); });

  let started = false;
  const go = () => {
    if (started) return;
    started = true;
    start().catch((e) => msg("m-msg", e.message, "err"));
  };
  document.addEventListener("kit:in", go);
  if (window.Kit?.signedIn) go();
})();
