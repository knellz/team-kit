// Team Kit: the Readiness tab. Money lines (what each thing costs, who put in what), the checklist,
// and a live feed of every change. Everything from the server is set with textContent, never innerHTML.
(() => {
  "use strict";
  const API = "https://bdvkuskctthhdcejtxja.supabase.co/functions/v1/ready";
  const POLL_MS = 15000;
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const state = { data: null, open: null, openTask: null, active: false, timer: 0, at: 0, busy: false, adding: "" };
  const STATUS_NEXT = { todo: "doing", doing: "done", done: "todo" };
  const STATUS_LABEL = { todo: "Not started", doing: "In the works", done: "Done" };

  const usd = (c) => "$" + (c / 100).toLocaleString("en-US", { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 });
  const ago = (iso) => {
    const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
    if (s < 45) return "just now";
    if (s < 3600) return Math.round(s / 60) + " min ago";
    if (s < 86400) return Math.round(s / 3600) + " hr ago";
    return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  };
  const evId = () => window.Kit?.eventId || "rsvp";

  async function call(action, extra = {}) {
    let res;
    try {
      res = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action, event: evId(),
          code: localStorage.getItem("team_kit_code") || localStorage.getItem("rsvp_team_code") || "",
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
  const toast = (t) => window.Kit?.toast(t);
  function msg(text, kind) {
    const n = $("r-msg");
    n.textContent = text || "";
    n.className = "msg" + (kind ? " " + kind : "");
  }

  // Run an action, take the fresh data it returns, repaint.
  async function act(action, extra, done) {
    if (state.busy) return;
    state.busy = true;
    msg("");
    try {
      state.data = await call(action, extra);
      state.at = Date.now();
      if (done) done();
      paint();
    } catch (e) {
      msg(e.message, "err");
      toast(e.message);
    } finally {
      state.busy = false;
    }
  }

  async function refresh(quiet) {
    if (state.busy) return;
    try {
      state.data = await call("ready_get");
      state.at = Date.now();
      if (!quiet || !editing()) paint();
      else paintLive();
    } catch (e) {
      // not signed in any more (or locked out): stop asking, so the poll can never pile up wrong tries
      if (e.status === 401 || e.status === 429) { stop(); msg(e.status === 401 ? "You're signed out. Reload the page and tap your name." : e.message, "err"); return; }
      if (!quiet) msg(e.message, "err");
    }
  }
  const editing = () => { const a = document.activeElement; return a && $("view-ready").contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName); };

  // ---------- Paint ----------
  function bar(frac, cls) {
    const b = el("div", "r-bar" + (cls ? " " + cls : ""));
    const i = el("i");
    i.style.width = Math.max(0, Math.min(100, Math.round(frac * 100))) + "%";
    b.appendChild(i);
    return b;
  }
  function field(label, input) {
    const w = el("label", "r-f");
    w.appendChild(el("span", "r-fl", label));
    w.appendChild(input);
    return w;
  }
  function input(type, value, ph, max) {
    const i = el("input", "field");
    i.type = type;
    if (type === "number") { i.inputMode = "decimal"; i.step = "0.01"; i.min = "0"; }
    if (value != null) i.value = value;
    if (ph) i.placeholder = ph;
    if (max) i.maxLength = max;
    return i;
  }

  function paint() {
    const d = state.data;
    if (!d) return;
    paintSummary(d);
    paintMoney(d);
    paintTasks(d);
    paintLive();
  }

  function paintLive() {
    const d = state.data;
    if (!d) return;
    const f = $("r-feed");
    f.replaceChildren();
    if (!d.feed.length) f.appendChild(el("li", "r-empty", "Nothing yet. The first change shows up here."));
    for (const x of d.feed) {
      const li = el("li", "r-feed-row");
      const t = el("span", "r-feed-t");
      t.appendChild(el("b", null, x.who));
      t.appendChild(document.createTextNode(" " + x.text));
      li.appendChild(t);
      li.appendChild(el("span", "r-feed-a", ago(x.created_at)));
      f.appendChild(li);
    }
    $("r-live").textContent = "Live · updated " + ago(new Date(state.at).toISOString());
  }

  function paintSummary(d) {
    const total = d.items.reduce((s, i) => s + i.total_cents, 0);
    const paid = d.items.reduce((s, i) => s + i.paid_cents, 0);
    const owed = Math.max(0, total - paid);
    const over = Math.max(0, paid - total);
    const done = d.tasks.filter((t) => t.status === "done").length;
    const box = $("r-sum");
    box.replaceChildren();
    const stats = el("div", "r-stats");
    for (const [k, v, cls] of [["Total cost", usd(total)], ["Paid", usd(paid), "ok"], [over ? "Paid over" : "Still owed", usd(over || owed), owed ? "hot" : ""]]) {
      const s = el("div", "r-stat" + (cls ? " " + cls : ""));
      s.appendChild(el("span", "r-k", k));
      s.appendChild(el("span", "r-v", v));
      stats.appendChild(s);
    }
    box.appendChild(stats);
    box.appendChild(bar(total ? paid / total : 0));
    const row = el("p", "r-line");
    row.textContent = `Money: ${total ? Math.round((Math.min(paid, total) / total) * 100) : 0}% paid`;
    box.appendChild(row);

    box.appendChild(bar(d.tasks.length ? done / d.tasks.length : 0, "tasks"));
    const tl = el("p", "r-line", `Checklist: ${done} of ${d.tasks.length} done`);
    box.appendChild(tl);

    if (d.by_who.length) {
      const w = el("div", "r-who");
      w.appendChild(el("span", "r-k", "Put in so far"));
      for (const p of d.by_who) {
        const c = el("span", "r-chip");
        c.appendChild(el("b", null, p.name));
        c.appendChild(document.createTextNode(" " + usd(p.cents)));
        w.appendChild(c);
      }
      box.appendChild(w);
    }
    const noAmt = d.items.filter((i) => !i.total_cents).length;
    if (noAmt) box.appendChild(el("p", "r-warn", `${noAmt} line${noAmt === 1 ? " has" : "s have"} no amount yet, so the total is not final.`));
  }

  // ---------- Money ----------
  function paintMoney(d) {
    const list = $("r-items");
    list.replaceChildren();
    $("r-pay-item").replaceChildren(...d.items.map((i) => { const o = el("option", null, i.name); o.value = i.id; return o; }));
    if (!d.items.length) list.appendChild(el("li", "r-empty", "No lines yet. Add the first cost."));
    for (const [cat, label] of [["cost", "Costs"], ["section", "Sections"]]) {
      const rows = d.items.filter((i) => i.category === cat);
      if (!rows.length) continue;
      list.appendChild(el("li", "r-grp", label));
      for (const i of rows) list.appendChild(itemRow(i));
    }
  }

  function itemRow(i) {
    const li = el("li", "r-item" + (state.open === i.id ? " open" : ""));
    const head = el("button", "r-item-head");
    head.type = "button";
    head.setAttribute("aria-expanded", String(state.open === i.id));
    const top = el("span", "r-item-top");
    const nm = el("span", "r-item-name", i.name);
    top.appendChild(nm);
    if (i.suggested) top.appendChild(el("span", "pill", "Suggested"));
    head.appendChild(top);
    const owed = i.total_cents - i.paid_cents;
    let status, cls;
    if (!i.total_cents) { status = i.paid_cents ? `${usd(i.paid_cents)} paid, no total` : "No amount yet"; cls = "unset"; }
    else if (owed <= 0) { status = owed < 0 ? `Paid ${usd(-owed)} over` : "Paid in full"; cls = "ok"; }
    else { status = `${usd(owed)} left`; cls = "hot"; }
    const nums = el("span", "r-item-nums");
    nums.appendChild(el("span", "r-item-of", i.total_cents ? `${usd(i.paid_cents)} of ${usd(i.total_cents)}` : usd(i.paid_cents) + " paid"));
    nums.appendChild(el("span", "r-item-st " + cls, status));
    head.appendChild(nums);
    head.appendChild(bar(i.total_cents ? i.paid_cents / i.total_cents : 0, cls === "ok" ? "full" : ""));
    if (i.qty > 1) head.appendChild(el("span", "r-item-note", `${i.qty} × ${usd(i.unit_cents)}`));
    if (i.note && !i.suggested) head.appendChild(el("span", /^NOTICE/.test(i.note) ? "r-item-notice" : "r-item-note", i.note));
    head.addEventListener("click", () => { state.open = state.open === i.id ? null : i.id; paintMoney(state.data); });
    li.appendChild(head);
    if (state.open === i.id) li.appendChild(itemPanel(i));
    return li;
  }

  function itemPanel(i) {
    const p = el("div", "r-panel");

    // who paid
    const h = el("p", "r-ph", "Payments");
    p.appendChild(h);
    if (!i.payments.length) p.appendChild(el("p", "r-none", "Nothing paid on this yet."));
    for (const x of i.payments) {
      const r = el("div", "r-pay");
      const t = el("span", "r-pay-t");
      t.appendChild(el("b", null, x.who));
      t.appendChild(document.createTextNode(` ${usd(x.amount_cents)}${x.note ? " · " + x.note : ""}`));
      r.appendChild(t);
      r.appendChild(el("span", "r-feed-a", ago(x.created_at)));
      const u = el("button", "link r-undo", "Remove");
      u.type = "button";
      u.addEventListener("click", () => { if (confirm(`Remove ${x.who}'s ${usd(x.amount_cents)} payment?`)) act("ready_pay_undo", { id: x.id }); });
      r.appendChild(u);
      p.appendChild(r);
    }
    const amt = input("number", "", "Amount in $");
    amt.setAttribute("aria-label", "Amount you paid in dollars");
    const note = input("text", "", "Note (optional, e.g. cash, Zelle)", 200);
    const add = el("button", "btn btn-pink r-small", "Add payment");
    add.type = "button";
    add.addEventListener("click", () => act("ready_pay", { item_id: i.id, amount: amt.value, note: note.value }, () => toast("Payment added")));
    const form = el("div", "r-form");
    form.appendChild(field("Put money toward this", amt));
    form.appendChild(field("Note", note));
    form.appendChild(add);
    p.appendChild(form);

    // edit the line
    const det = el("details", "r-edit");
    det.appendChild(el("summary", null, "Change this line"));
    const n = input("text", i.name, "Name", 80);
    const q = input("number", String(i.qty), "1");
    q.step = "1"; q.min = "1";
    const u = input("number", i.unit_cents ? String(i.unit_cents / 100) : "", "Price each in $");
    const nt = input("text", i.note || "", "Note", 200);
    const kind = el("select", "field");
    for (const [v, l] of [["cost", "A cost"], ["section", "A section"]]) { const o = el("option", null, l); o.value = v; kind.appendChild(o); }
    kind.value = i.category;
    const save = el("button", "btn btn-ghost r-small", "Save changes");
    save.type = "button";
    save.addEventListener("click", () => act("ready_item_save", { id: i.id, item_name: n.value, qty: q.value, unit: u.value || 0, note: nt.value, category: kind.value }, () => toast("Saved")));
    const rm = el("button", "link r-remove", "Remove this line");
    rm.type = "button";
    rm.addEventListener("click", () => { if (confirm(`Remove "${i.name}"? Its payments go with it.`)) act("ready_item_remove", { id: i.id }, () => { state.open = null; }); });
    det.appendChild(field("Name", n));
    det.appendChild(field("How many", q));
    det.appendChild(field("Price each ($)", u));
    det.appendChild(field("Type", kind));
    det.appendChild(field("Note", nt));
    det.appendChild(save);
    det.appendChild(rm);
    p.appendChild(det);
    return p;
  }

  // ---------- Checklist ----------
  function paintTasks(d) {
    const box = $("r-tasks");
    box.replaceChildren();
    $("r-cats").replaceChildren(...[...new Set(d.tasks.map((t) => t.category))].map((c) => { const o = el("option"); o.value = c; return o; }));
    if (!d.tasks.length) box.appendChild(el("p", "r-empty", "No tasks yet. Add the first one."));
    const cats = [...new Set(d.tasks.map((t) => t.category))];
    for (const c of cats) {
      const items = d.tasks.filter((t) => t.category === c);
      const done = items.filter((t) => t.status === "done").length;
      const g = el("section", "r-cat");
      const hd = el("h3", "r-grp");
      hd.textContent = c;
      hd.appendChild(el("span", "r-cat-n", `${done}/${items.length}`));
      g.appendChild(hd);
      const ul = el("ul", "r-list");
      for (const t of items) ul.appendChild(taskRow(t));
      g.appendChild(ul);
      box.appendChild(g);
    }
  }

  function taskRow(t) {
    const li = el("li", "r-task " + t.status);
    const row = el("div", "r-task-row");
    const st = el("button", "r-st " + t.status);
    st.type = "button";
    st.setAttribute("aria-label", `${t.title}: ${STATUS_LABEL[t.status]}. Tap to change.`);
    st.textContent = t.status === "done" ? "✓" : t.status === "doing" ? "…" : "";
    st.addEventListener("click", () => act("ready_task_status", { id: t.id, status: STATUS_NEXT[t.status] }));
    const body = el("button", "r-task-body");
    body.type = "button";
    const title = el("span", "r-task-title", t.title);
    body.appendChild(title);
    const meta = el("span", "r-task-meta");
    meta.appendChild(el("span", null, STATUS_LABEL[t.status]));
    if (t.owner) meta.appendChild(el("span", "r-owner", t.owner));
    if (t.suggested) meta.appendChild(el("span", "pill", "Suggested"));
    body.appendChild(meta);
    if (t.note && t.note !== "Suggested") body.appendChild(el("span", "r-item-note", t.note));
    body.addEventListener("click", () => { state.openTask = state.openTask === t.id ? null : t.id; paintTasks(state.data); });
    row.appendChild(st);
    row.appendChild(body);
    li.appendChild(row);
    if (state.openTask === t.id) {
      const p = el("div", "r-panel");
      const ti = input("text", t.title, "Task", 140);
      const ca = input("text", t.category, "Group", 40);
      ca.setAttribute("list", "r-cats");
      const ow = input("text", t.owner || "", "Who has it", 60);
      const nt = input("text", t.note && t.note !== "Suggested" ? t.note : "", "Note", 200);
      const save = el("button", "btn btn-ghost r-small", "Save changes");
      save.type = "button";
      save.addEventListener("click", () => act("ready_task_save", { id: t.id, title: ti.value, category: ca.value, owner: ow.value, note: nt.value }, () => { state.openTask = null; toast("Saved"); }));
      const rm = el("button", "link r-remove", "Remove this task");
      rm.type = "button";
      rm.addEventListener("click", () => { if (confirm(`Remove "${t.title}"?`)) act("ready_task_remove", { id: t.id }, () => { state.openTask = null; }); });
      p.appendChild(field("Task", ti));
      p.appendChild(field("Group", ca));
      p.appendChild(field("Who has it", ow));
      p.appendChild(field("Note", nt));
      p.appendChild(save);
      p.appendChild(rm);
      li.appendChild(p);
    }
    return li;
  }

  // ---------- Top buttons and forms ----------
  function toggleForm(which) {
    state.adding = state.adding === which ? "" : which;
    for (const f of ["pay", "line", "task"]) $("r-form-" + f).hidden = state.adding !== f;
    for (const f of ["pay", "line", "task"]) $("r-open-" + f).setAttribute("aria-pressed", String(state.adding === f));
    if (state.adding) $("r-form-" + state.adding).scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  $("r-open-pay").addEventListener("click", () => toggleForm("pay"));
  $("r-open-line").addEventListener("click", () => toggleForm("line"));
  $("r-open-task").addEventListener("click", () => toggleForm("task"));
  $("r-pay-go").addEventListener("click", () => {
    if (!$("r-pay-item").value) return msg("Add a cost line first.", "err");
    act("ready_pay", { item_id: $("r-pay-item").value, amount: $("r-pay-amt").value, note: $("r-pay-note").value }, () => {
      $("r-pay-amt").value = ""; $("r-pay-note").value = ""; toggleForm("pay"); toast("Added. Everyone sees it now.");
    });
  });
  $("r-line-go").addEventListener("click", () => {
    act("ready_item_save", { item_name: $("r-line-name").value, qty: $("r-line-qty").value || 1, unit: $("r-line-amt").value || 0, category: $("r-line-kind").value, note: $("r-line-note").value }, () => {
      for (const id of ["r-line-name", "r-line-amt", "r-line-note"]) $(id).value = "";
      $("r-line-qty").value = "1"; toggleForm("line"); toast("Line added");
    });
  });
  $("r-task-go").addEventListener("click", () => {
    act("ready_task_save", { title: $("r-task-title").value, category: $("r-task-cat").value, owner: $("r-task-owner").value, note: $("r-task-note").value }, () => {
      for (const id of ["r-task-title", "r-task-owner", "r-task-note"]) $(id).value = "";
      toggleForm("task"); toast("Task added");
    });
  });

  // ---------- Live ----------
  function start() {
    state.active = true;
    if (!state.data) $("r-sum").textContent = "Loading the numbers…";
    refresh(false);
    clearInterval(state.timer);
    state.timer = setInterval(() => { if (state.active && !document.hidden) refresh(true); }, POLL_MS);
  }
  function stop() { state.active = false; clearInterval(state.timer); }

  document.addEventListener("ready:open", start);
  document.addEventListener("ready:close", stop);
  document.addEventListener("kit:event", () => { state.data = null; state.open = null; if (state.active) refresh(false); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && state.active) refresh(true); });
  setInterval(() => { if (state.active && state.data) $("r-live").textContent = "Live · updated " + ago(new Date(state.at).toISOString()); }, 10000);
})();
