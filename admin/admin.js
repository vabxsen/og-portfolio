/* global FORMAT, ART */
/* The edit page. It works on a copy of what's in content.js, keeps that copy in this browser while you edit, and sends it
   to /api/admin to publish (on this computer: to save). Reading, checking and writing content.js is in format.js. */
(() => {
  const ASK = "/api/admin";
  const DRAFT_KEY = "vs-admin-draft"; // the unpublished changes
  const PREVIEW_KEY = "vs-admin-preview"; // what /?draft shows (DRAFT_KEY in script.js)
  const app = document.querySelector("#app");

  const SECTIONS = {
    projects: { title: "Projects", keys: ["projects", "github"], look: "#work", note: "Drag to reorder projects. Use the eye to keep a project and its new pictures as a draft in this browser. Previously published files may still be public." },
    hero: { title: "Hero posters", keys: ["posters"], look: "", note: "The five projects at the top of your site, left to right." },
    toolkit: { title: "Toolkit", keys: ["tools"], look: "#skills", note: "The big moving words. The small number is how many of your projects use each one." },
    numbers: { title: "Numbers", keys: ["stats"], look: "#about", note: "The big circles under “Always building”. They count themselves. Type over one to set your own, or clear it to count again." },
    journey: { title: "Journey", keys: ["journey", "journeyEnd"], look: "#journey", note: "Your timeline, oldest first. The black card always comes last." },
    links: { title: "Links", keys: ["bigLinks"], look: "#links", note: "The big moving links near the bottom of your site." },
    contact: { title: "Contact", keys: ["email", "chat", "copyright"], look: "#links", note: "Your email address, and what the Let’s Talk chat says. {name} becomes the visitor’s name, {email} your address." },
  };
  const CHAT = {
    hello: "Says hello and asks for a name", message: "Asks what it’s about", email: "Asks for their email", badEmail: "When the email looks wrong",
    ready: "When everything is filled in", opened: "When their email app opens", sent: "After sending", failed: "When sending doesn’t work",
  };
  const SHOTS = { phone: "In a phone", browser: "In a browser window", icon: "As an app icon", plain: "As it is", wide: "As it is, wide" };

  /* ---------- Small helpers ---------- */
  function h(tag, props, ...children) {
    const node = document.createElement(tag);
    Object.entries(props || {}).forEach(([name, value]) => {
      if (value === undefined || value === null || value === false) return;
      if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
      else if (name === "class") node.className = value;
      else if (name === "value" || name === "checked" || name === "disabled" || name === "hidden") node[name] = value;
      else node.setAttribute(name, value === true ? "" : value);
    });
    node.append(...children.flat(2).filter((child) => child !== undefined && child !== null && child !== false));
    return node;
  }
  function svg(d, className = "") {
    const box = h("span", { class: `ico ${className}`, "aria-hidden": "true" });
    box.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
    return box;
  }
  const ICONS = {
    grip: "M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01", eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
    shut: "M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.500 0 10 7 10 7a18 18 0 0 1-3 3.900M6.600 6.600A17 17 0 0 0 2 12s3.500 7 10 7a10 10 0 0 0 4.400-1M9.900 9.900a3 3 0 0 0 4.200 4.200",
    bin: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3", plus: "M12 5v14M5 12h14", back: "M19 12H5M11 6l-6 6 6 6", next: "M9 6l6 6-6 6", out: "M7 17L17 7M8 7h9v9",
    close: "M6 6l12 12M18 6L6 18", tick: "M5 12.500l4.500 4.500L19 7",
  };
  const button = (className, label, onclick, icon) => h("button", { type: "button", class: className, onclick }, icon && svg(ICONS[icon]), label);
  const iconButton = (icon, label, onclick, className = "") => h("button", { type: "button", class: `round ${className}`, "aria-label": label, title: label, onclick }, svg(ICONS[icon]));
  const keep = (key, value) => { try { localStorage.setItem(key, value); return true; } catch { return false; } };
  const kept = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const forget = (...keys) => { try { keys.forEach((key) => localStorage.removeItem(key)); } catch { /* storage is blocked: nothing was kept */ } };
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

  const toastBox = document.querySelector(".toast");
  let toastTimer = 0;
  function toast(words, action, run) {
    clearTimeout(toastTimer);
    toastBox.replaceChildren(h("span", {}, words), action ? button("toast-go", action, () => { toastBox.hidden = true; run(); }) : "");
    toastBox.hidden = false;
    toastTimer = setTimeout(() => { toastBox.hidden = true; }, action ? 9000 : 4000);
  }

  async function ask(body) {
    let reply;
    try {
      reply = await fetch(ASK, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
    } catch { throw new Error("I couldn’t reach your site. Check your internet and try again"); }
    const answer = await reply.json().catch(() => null);
    if (!reply.ok || !answer) throw Object.assign(new Error(answer?.say || "That didn’t work, and nothing was changed"), { status: reply.status, answer });
    return answer;
  }

  /* ---------- The copy being edited ---------- */
  // `base` is what's published; `work` the copy being edited. In `work` each project has an id and its own line of the Open
  // Source board, and the posters are ids, so renaming a project doesn't lose anything
  let base = null; // { version, site, direct }
  let work = null;
  let pictures = {}; // new pictures that aren't published yet: "new:3" -> { name, data }
  let where = "live";
  let clash = []; // parts that were changed here and on the site at the same time
  let strict = false; // show what's wrong, after trying to publish
  let busy = false;
  let nextId = 0;

  const isNew = (src) => src.startsWith("new:");
  const pictureUrl = (src) => (isNew(src) ? pictures[src]?.data || "" : `/${src}`);

  function toWork(site) {
    const copy = structuredClone(site);
    copy.projects = copy.projects.map((p) => {
      const board = site.github.projects.findIndex((item) => item.project === p.name);
      const { does = "", language = "", stars = 0 } = site.github.projects[board] || {};
      return { ...p, id: ++nextId, features: p.features || [], gallery: p.gallery || [], board: board < 0 ? Infinity : board, does, language, stars, first: p.art || p.name };
    });
    copy.posters = site.posters.map((name) => copy.projects.find((p) => p.name === name)?.id);
    return copy;
  }

  /** Public content for preview or publication. Drafts and their Open Source entries stay in the editor. */
  function toSite(path = (src) => src) {
    const tidy = (text) => String(text || "").replace(/\s+/g, " ").trim();
    const address = (text) => { const url = tidy(text); return url && !/^[a-z][a-z\d+.-]*:/i.test(url) && /^[\w-]+(\.[\w-]+)+(\/|$)/.test(url) ? `https://${url}` : url; };
    const shot = ({ src, kind, wide }) => ({ src: path(src), kind, ...(wide && { wide }) });
    const visible = work.projects.filter((p) => !p.hidden);
    const projects = visible.map((p) => {
      const [live, liveLabel, source] = [address(p.live), tidy(p.liveLabel), address(p.source)];
      const features = p.features.map(tidy).filter(Boolean);
      return {
        name: tidy(p.name), tagline: tidy(p.tagline), platform: tidy(p.platform), cats: p.cats, stack: tidy(p.stack),
        ...(live && { live }), ...(live && liveLabel && { liveLabel }), ...(source && { source }),
        ...(p.gallery.length && { gallery: p.gallery.map(shot) }),
        summary: tidy(p.summary), ...(features.length && { features }), ...(p.art && { art: p.art }),
      };
    });
    const step = ({ when, text, title, sub }) => ({ ...(tidy(when) && { when: tidy(when) }), text: tidy(text), title: tidy(title), sub: tidy(sub) });
    const board = visible.map((p, i) => ({ p, i })).filter(({ p, i }) => tidy(p.does) && projects[i].source).sort((a, b) => (a.p.board === b.p.board ? 0 : a.p.board - b.p.board));
    return {
      stats: work.stats.map((s) => (s.value === undefined ? { count: s.count, label: tidy(s.label) } : { value: tidy(s.value), label: tidy(s.label) })),
      posters: work.posters.map((id) => projects[visible.findIndex((p) => p.id === id)]?.name || ""),
      projects,
      tools: work.tools.map(tidy),
      github: { ...work.github, projects: board.map(({ p, i }) => ({ project: projects[i].name, does: tidy(p.does), language: p.language, stars: p.stars })) },
      journey: work.journey.map(step),
      journeyEnd: step(work.journeyEnd),
      bigLinks: work.bigLinks.map(({ label, url }) => {
        const mail = tidy(url).replace(/^mailto:/i, "");
        return { label: tidy(label), url: FORMAT.EMAIL.test(mail) ? `mailto:${mail}` : address(url) };
      }),
      email: tidy(work.email),
      chat: Object.fromEntries(Object.entries(work.chat).map(([name, text]) => [name, tidy(text)])),
      copyright: tidy(work.copyright),
    };
  }
  // For checking only: any new picture will get a proper name when it's published
  function editorProblems(list) {
    const indices = work.projects.flatMap((p, i) => p.hidden ? [] : [i]);
    return list.map((problem) => {
      const [key, index, ...field] = problem.at;
      return key === "projects" && Number.isInteger(index) ? { ...problem, at: [key, indices[index], ...field] } : problem;
    });
  }
  const problems = () => editorProblems(FORMAT.check(toSite((src) => (isNew(src) ? "assets/projects/new.webp" : src))));
  const changes = () => FORMAT.changes(base.site, toSite());
  const browserDrafts = () => work.projects.flatMap((project, index) => project.hidden ? [{ index, project }] : []);

  function openContent({ text, version }, draft) {
    const whole = FORMAT.parse(text), site = FORMAT.editable(whole);
    let content = site;
    clash = [];
    if (draft?.content && draft.base) {
      content = Object.fromEntries(FORMAT.EDITABLE.map((name) => {
        const mine = draft.content[name], before = draft.base[name];
        if (mine === undefined || FORMAT.same(mine, before)) return [name, site[name]];
        if (!FORMAT.same(before, site[name]) && !FORMAT.same(mine, site[name])) clash.push(name);
        return [name, mine];
      }));
    }
    pictures = draft?.pictures || {};
    base = { version, site, direct: Boolean(whole.formEndpoint) };
    work = toWork(content);
    for (const { index, project } of draft?.drafts || []) {
      work.projects.splice(index, 0, { ...project, id: ++nextId, hidden: true, board: project.board ?? Infinity });
    }
  }

  let saveTimer = 0;
  let warned = false;
  function saveDraft() {
    clearTimeout(saveTimer);
    const content = toSite();
    const drafts = browserDrafts();
    if (!drafts.length && FORMAT.same(content, base.site)) { forget(DRAFT_KEY); return true; }
    const used = new Set(work.projects.flatMap((p) => p.gallery.map((s) => s.src)));
    const wanted = Object.fromEntries(Object.entries(pictures).filter(([src]) => used.has(src)));
    const ok = keep(DRAFT_KEY, JSON.stringify({ base: base.site, content, drafts, pictures: wanted }));
    if (!ok && !warned) toast(drafts.length ? "This browser couldn’t save your drafts. Free up browser storage or remove some draft pictures before closing this page." : "This browser couldn’t save your changes. Publish them before closing this page.");
    warned = !ok;
    return ok;
  }
  /** Call after every change */
  function touch() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { saveDraft(); showState(); }, 200);
  }
  addEventListener("pagehide", () => { if (work && base) saveDraft(); });

  /* ---------- Parts of forms ---------- */
  /** @param {{ label: string, value?: string, set: (text: string) => void, at?: string, max?: number, lines?: number, hint?: string, placeholder?: string, type?: string, plain?: boolean }} options */
  function field({ label, value = "", set, at, max, lines, hint, placeholder, type = "text", plain }) {
    const left = max && h("span", { class: "left", "aria-hidden": "true" });
    const count = () => { if (left) { const n = max - input.value.length; left.textContent = n < Math.min(20, max / 3) ? n : ""; left.classList.toggle("over", n < 0); } };
    const input = h(lines ? "textarea" : "input", {
      ...(lines ? { rows: lines } : { type }), value, placeholder, spellcheck: type === "text" ? "true" : "false", "aria-label": plain ? label : undefined,
      oninput: () => { set(input.value); count(); touch(); },
    });
    if (!lines) input.addEventListener("keydown", (e) => { if (e.key === "Enter") input.blur(); });
    count();
    return h("label", { class: plain ? "field is-plain" : "field", "data-at": at }, !plain && h("span", { class: "name" }, label, left), input, hint && h("small", {}, hint));
  }

  function picker(label, value, options, set, at) {
    const select = h("select", { "aria-label": label, onchange: () => { set(select.value); touch(); } }, Object.entries(options).map(([key, name]) => h("option", { value: key }, name)));
    select.value = value;
    return h("span", { class: "pick", "data-at": at }, select, svg(ICONS.next));
  }

  /** Words you can add, take out and drag */
  function chips({ list, add, at, changed }) {
    const input = h("input", { type: "text", placeholder: add, "aria-label": add });
    const take = () => {
      const words = input.value.split(/[,·]/).map((word) => word.trim()).filter((word) => word && !list.some((old) => old.toLowerCase() === word.toLowerCase()));
      if (!input.value.trim()) return;
      list.push(...words);
      changed();
      draw();
      input.value = "";
      input.focus();
    };
    const box = h("div", { class: "chips" });
    const form = h("form", { class: "chip-add", onsubmit: (e) => { e.preventDefault(); take(); } }, input, h("button", { class: "round", "aria-label": "Add" }, svg(ICONS.plus)));
    input.addEventListener("blur", (e) => { if (!form.contains(e.relatedTarget)) take(); });
    function draw() {
      box.replaceChildren(...list.map((word, i) => h("span", { class: "chip", "data-i": i, "data-at": at && `${at}.${i}` },
        h("button", { type: "button", class: "grip word", "aria-label": `${word}. Drag, or use the arrow keys, to move it` }, word),
        iconButton("close", `Remove ${word}`, () => { list.splice(i, 1); changed(); draw(); }))));
    }
    sortable(box, (from, to) => { move(list, from, to); changed(); draw(); });
    draw();
    return h("div", { class: "chips-box" }, box, form);
  }

  /* ---------- Dragging ---------- */
  const move = (list, from, to) => list.splice(to, 0, ...list.splice(from, 1));

  /** Lets the [data-i] children of a box be moved by their .grip, with a finger, a mouse or the arrow keys */
  function sortable(box, done) {
    box.addEventListener("keydown", (e) => {
      const grip = e.target.closest(".grip"), step = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key];
      if (!grip || !step) return;
      e.preventDefault();
      const from = Number(grip.closest("[data-i]").dataset.i), to = from + step;
      if (to < 0 || to >= box.children.length) return;
      done(from, to);
      document.querySelector(".sorted-focus")?.classList.remove("sorted-focus");
      const now = document.contains(box) ? box : app.querySelector("[data-sort]");
      now?.querySelectorAll(".grip")[to]?.focus();
    });
    box.addEventListener("pointerdown", (e) => {
      const grip = e.target.closest(".grip");
      if (!grip || e.button) return;
      const item = grip.closest("[data-i]"), from = [...box.children].indexOf(item);
      const start = { x: e.clientX + scrollX, y: e.clientY + scrollY }, home = { x: item.offsetLeft, y: item.offsetTop };
      let last = e, moved = false, frame = 0;
      const place = () => {
        const dx = last.clientX + scrollX - start.x, dy = last.clientY + scrollY - start.y;
        if (!moved && Math.hypot(dx, dy) < 5) return;
        if (!moved) { moved = true; item.classList.add("is-dragged"); document.body.classList.add("is-dragging"); }
        const x = home.x + dx + item.offsetWidth / 2, y = home.y + dy + item.offsetHeight / 2;
        const over = [...box.children].find((other) => other !== item && x > other.offsetLeft && x < other.offsetLeft + other.offsetWidth && y > other.offsetTop && y < other.offsetTop + other.offsetHeight);
        if (over) {
          const after = [...box.children].indexOf(over) > [...box.children].indexOf(item);
          box.insertBefore(item, after ? over.nextSibling : over);
        }
        item.style.transform = `translate(${home.x + dx - item.offsetLeft}px, ${home.y + dy - item.offsetTop}px)`;
      };
      const roll = () => { // near the top or bottom of the window: scroll along
        const edge = 90, by = last.clientY < edge ? last.clientY - edge : Math.max(0, last.clientY - innerHeight + edge);
        if (moved && by) { scrollBy(0, by * 0.16); place(); }
        frame = requestAnimationFrame(roll);
      };
      const go = (next) => { if (next.pointerId === e.pointerId) { last = next; place(); } };
      const stop = (end) => {
        if (end.pointerId !== e.pointerId) return;
        cancelAnimationFrame(frame);
        removeEventListener("pointermove", go);
        removeEventListener("pointerup", stop);
        removeEventListener("pointercancel", stop);
        item.style.transform = "";
        item.classList.remove("is-dragged");
        document.body.classList.remove("is-dragging");
        const to = [...box.children].indexOf(item);
        if (moved && to !== from) done(from, to);
      };
      addEventListener("pointermove", go);
      addEventListener("pointerup", stop);
      addEventListener("pointercancel", stop);
      frame = requestAnimationFrame(roll);
    });
    return box;
  }
  const grip = (what) => h("button", { type: "button", class: "grip", "aria-label": `Move ${what}. Drag it, or use the arrow keys` }, svg(ICONS.grip));

  /* ---------- A project's artwork ---------- */
  function projectIcon(p, i) {
    const { bg, ink, letter, art } = ART.icon({ name: p.name || "?", art: p.art }, i);
    const box = h("span", { class: "app-icon", style: `background:${bg};color:${ink || ""}`, "aria-hidden": "true" }, letter);
    if (art) box.innerHTML = `<svg viewBox="0 0 100 100">${art}</svg>`;
    return box;
  }
  function posterOf(p, i) {
    const look = ART.poster({ name: p.name || "?", art: p.art }, i);
    const box = h("div", { class: "poster", "aria-hidden": "true" });
    box.innerHTML = `<svg viewBox="0 0 500 700"><rect width="500" height="700" fill="${look.bg}"/>${look.draw()}</svg>`;
    [["poster-name", look.y, look.ink, p.name], ["poster-tagline", look.y + 42, look.ink2 || look.ink, p.tagline]].forEach(([name, y, fill, words]) => {
      const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
      Object.entries({ class: name, x: 30, y, fill }).forEach(([key, value]) => text.setAttribute(key, value));
      if (name === "poster-name" && look.size) text.style.fontSize = `${look.size}px`;
      text.textContent = words;
      box.firstChild.append(text);
    });
    return box;
  }

  /* ---------- The sections ---------- */
  const kindsLabel = (cats) => Object.keys(FORMAT.KINDS).filter((cat) => cats.includes(cat)).sort((a, b) => (a === "ai") - (b === "ai")).map((cat) => FORMAT.KINDS[cat]).join(" · ");

  function newProject(from = {}) {
    const { name = "", tagline = "", platform = "", cats = [], stack = "", live = "", liveLabel = "", source = "", summary = "", features = [], does = "", language = "", stars = 0 } = from;
    const p = { id: ++nextId, name, tagline, platform, cats, stack, live, liveLabel, source, summary, features, gallery: [], board: Infinity, does, language, stars, first: "" };
    work.projects.unshift(p);
    touch();
    location.hash = `project-${p.id}`;
  }

  function removeProject(p) {
    const i = work.projects.indexOf(p), posters = [...work.posters];
    work.projects.splice(i, 1);
    work.posters = work.posters.map((id) => (id === p.id ? undefined : id));
    touch();
    location.hash = "projects";
    draw();
    toast(`${p.name || "The new project"} is removed`, "Undo", () => { work.projects.splice(i, 0, p); work.posters = posters; touch(); draw(); });
  }

  const DRAW = {
    projects(box) {
      const link = h("input", { type: "text", inputmode: "url", placeholder: "https://github.com/vabxsen/…", "aria-label": "GitHub link" });
      const say = h("p", { class: "wrong", role: "alert", hidden: true });
      const fill = h("button", { class: "dark" }, "Fill it in");
      const form = h("form", { class: "adder", hidden: true, onsubmit: async (e) => {
        e.preventDefault();
        fill.disabled = true;
        fill.textContent = "Reading…";
        say.hidden = true;
        try {
          const found = await ask({ do: "project", link: link.value });
          if (work.projects.some((p) => p.source && p.source.toLowerCase() === found.source.toLowerCase())) throw new Error("That project is already on your site");
          newProject(found);
          toast("Filled in from GitHub. Check it, and add pictures");
        } catch (error) {
          if (error.status === 401) { signIn(error.message); return; }
          say.textContent = error.message;
          say.hidden = false;
        }
        fill.disabled = false;
        fill.textContent = "Fill it in";
      } },
      h("p", { class: "adder-title" }, "Paste its GitHub link and I’ll fill in most of it for you."),
      h("div", { class: "adder-row" }, link, fill), say,
      button("quiet", "Or start with an empty one", () => newProject()));
      const list = h("ul", { class: "rows", "data-sort": true });
      work.projects.forEach((p, i) => {
        const poster = work.posters.includes(p.id);
        list.append(h("li", { class: p.hidden ? "row is-hidden" : "row", "data-i": i, "data-at": `projects.${i}` },
          grip(p.name || "this project"),
          h("a", { class: "row-main", href: `#project-${p.id}` }, projectIcon(p, i),
            h("span", { class: "row-words" }, h("b", {}, p.name || "New project"), h("span", {}, p.tagline))),
          poster && h("span", { class: "tag" }, "Hero"),
          p.hidden && h("span", { class: "tag" }, "Browser draft"),
          iconButton(p.hidden ? "shut" : "eye", p.hidden ? `Include ${p.name || "this project"} in the next publish` : `Keep ${p.name || "this project"} as a browser draft`, () => {
            if (poster && !p.hidden) { toast(`${p.name} is on the hero. Pick another poster there first`, "Open posters", () => { location.hash = "hero"; }); return; }
            p.hidden = !p.hidden;
            touch();
            draw();
          })));
      });
      sortable(list, (from, to) => { move(work.projects, from, to); touch(); draw(); });
      box.append(button("dark add", "New project", () => { form.hidden = !form.hidden; if (!form.hidden) link.focus(); }, "plus"), form, list);
    },

    hero(box) {
      const names = Object.fromEntries(work.projects.filter((p) => !p.hidden).map((p) => [p.id, p.name || "New project"]));
      const list = h("ol", { class: "posters", "data-sort": true }, work.posters.map((id, i) => {
        const at = work.projects.findIndex((p) => p.id === id), p = work.projects[at];
        return h("li", { "data-i": i, "data-at": `posters.${i}` },
          p ? posterOf(p, at) : h("div", { class: "poster is-empty" }, "Pick one"),
          h("div", { class: "poster-side" }, grip(p ? p.name : "this poster"), picker(`Poster ${i + 1}`, p ? String(id) : "", { ...(p ? {} : { "": "Pick a project" }), ...names }, (value) => {
            const other = work.posters.indexOf(Number(value));
            if (other >= 0) work.posters[other] = id; // already on the hero: they swap places
            work.posters[i] = Number(value);
            draw();
          })));
      }));
      sortable(list, (from, to) => { move(work.posters, from, to); touch(); draw(); });
      box.append(list);
    },

    toolkit(box) { box.append(chips({ list: work.tools, add: "Add a tool", at: "tools", changed: touch })); },

    numbers(box) {
      const counts = { projects: "All projects", tools: "Tools in the toolkit", ...Object.fromEntries(Object.entries(FORMAT.KINDS).map(([cat, name]) => [cat, `${name} projects`])), own: "My own number" };
      const shown = work.projects.filter((p) => !p.hidden);
      const count = (s) => ({ projects: shown.length, tools: work.tools.length })[s.count] ?? shown.filter((p) => p.cats.includes(s.count)).length;
      const row = (s, i) => {
        // What it goes back to when its own number is cleared: what it counted before, or what the word under it sounds like
        let counted = s.count || ["tools", ...Object.keys(FORMAT.KINDS)].find((what) => new RegExp(`\\b${what}\\b`, "i").test(s.label)) || "projects";
        const own = (v) => { s.value = v; delete s.count; };
        const picks = picker("What it counts", s.value === undefined ? s.count : "own", counts, (v) => {
          if (v === "own") own(String(count(s))); else { s.count = v; delete s.value; }
          draw();
          if (v === "own") document.querySelector(`[data-at="stats.${i}.value"] input`).select();
        }, `stats.${i}.count`);
        const number = field({ label: `The number for ${s.label || "this circle"}`, plain: true, value: s.value ?? String(count(s)), at: `stats.${i}.value`, max: 6, set: (v) => {
          if (s.count) counted = s.count;
          own(v);
          picks.firstChild.value = "own";
        } });
        const input = number.querySelector("input");
        input.addEventListener("focus", () => input.select());
        input.addEventListener("blur", () => {
          if (input.value.trim()) return;
          s.count = counted;
          delete s.value;
          input.value = count(s);
          picks.firstChild.value = counted;
          touch();
        });
        return h("li", { class: "row number", "data-i": i, "data-at": `stats.${i}` }, grip(s.label), number,
          field({ label: "The word under it", plain: true, value: s.label, at: `stats.${i}.label`, max: 24, set: (v) => { s.label = v; } }), picks,
          iconButton("bin", `Remove ${s.label}`, () => { work.stats.splice(i, 1); touch(); draw(); }));
      };
      const list = h("ul", { class: "rows", "data-sort": true }, work.stats.map(row));
      sortable(list, (from, to) => { move(work.stats, from, to); touch(); draw(); });
      box.append(list, button("light add", "Add a number", () => { work.stats.push({ count: "projects", label: "" }); touch(); draw(); }, "plus"));
    },

    journey(box) {
      const card = (s, i, at) => h("li", { class: i === null ? "card is-end" : `card tint-${i % 3}`, "data-i": i, "data-at": at },
        i !== null && h("div", { class: "card-top" }, grip(s.title), h("b", {}, String(i + 1).padStart(2, "0")), iconButton("bin", `Remove ${s.title}`, () => {
          work.journey.splice(i, 1);
          touch();
          draw();
          toast(`${s.title || "The stage"} is removed`, "Undo", () => { work.journey.splice(i, 0, s); touch(); draw(); });
        })),
        i === null && h("div", { class: "card-top" }, h("b", {}, "The last card")),
        field({ label: "Title", value: s.title, at: `${at}.title`, max: 30, set: (v) => { s.title = v; } }),
        h("div", { class: "pair" },
          field({ label: "Small line", value: s.sub, at: `${at}.sub`, max: 40, set: (v) => { s.sub = v; } }),
          field({ label: "Year", value: s.when, at: `${at}.when`, max: 20, placeholder: "None", set: (v) => { s.when = v; } })),
        field({ label: "Text", value: s.text, at: `${at}.text`, max: 200, lines: 4, set: (v) => { s.text = v; } }));
      const list = h("ol", { class: "cards", "data-sort": true }, work.journey.map((s, i) => card(s, i, `journey.${i}`)));
      sortable(list, (from, to) => { move(work.journey, from, to); touch(); draw(); });
      box.append(list, button("light add", "Add a stage", () => { work.journey.push({ text: "", title: "", sub: "" }); touch(); draw(); }, "plus"), h("ol", { class: "cards" }, card(work.journeyEnd, null, "journeyEnd")));
    },

    links(box) {
      const list = h("ul", { class: "rows", "data-sort": true }, work.bigLinks.map((link, i) => h("li", { class: "row link", "data-i": i, "data-at": `bigLinks.${i}` },
        grip(link.label),
        field({ label: "Name", plain: true, placeholder: "Name", value: link.label, at: `bigLinks.${i}.label`, max: 24, set: (v) => { link.label = v; } }),
        field({ label: "Link or email address", plain: true, placeholder: "https://… or an email address", type: "url", value: link.url.replace(/^mailto:/i, ""), at: `bigLinks.${i}.url`, set: (v) => { link.url = v; } }),
        iconButton("bin", `Remove ${link.label}`, () => {
          work.bigLinks.splice(i, 1);
          touch();
          draw();
          toast(`${link.label || "The link"} is removed`, "Undo", () => { work.bigLinks.splice(i, 0, link); touch(); draw(); });
        }))));
      sortable(list, (from, to) => { move(work.bigLinks, from, to); touch(); draw(); });
      box.append(list, button("light add", "Add a link", () => { work.bigLinks.push({ label: "", url: "" }); touch(); draw(); app.querySelector(".rows li:last-child input").focus(); }, "plus"));
    },

    contact(box) {
      box.append(
        h("div", { class: "form" }, field({ label: "Your email address", type: "email", value: work.email, at: "email", hint: "Where the chat’s messages go, and what the copy button at the bottom copies.", set: (v) => {
          const old = work.email.trim();
          work.bigLinks.forEach((link) => { if (link.url.replace(/^mailto:/i, "") === old) link.url = `mailto:${v.trim()}`; });
          work.email = v;
        } })),
        h("h3", {}, "What the chat says"),
        h("div", { class: "form talk" }, Object.entries(CHAT).filter(([name]) => base.direct ? name !== "opened" : !["sent", "failed"].includes(name))
          .map(([name, label]) => field({ label, value: work.chat[name], at: `chat.${name}`, max: 240, lines: 2, set: (v) => { work.chat[name] = v; } }))),
        h("h3", {}, "The very bottom"),
        h("div", { class: "form" }, field({ label: "Moving line", value: work.copyright, at: "copyright", max: 100, set: (v) => { work.copyright = v; } })));
    },
  };

  /** One project's form */
  function drawProject(box, p) {
    const i = work.projects.indexOf(p), at = `projects.${i}`;
    const set = (name) => (value) => { p[name] = value; };
    const head = h("div", { class: "project-head" }, projectIcon(p, i), h("h2", {}, p.name || "New project"));
    const kinds = h("div", { class: "kinds", role: "group", "aria-label": "Kind", "data-at": `${at}.cats` }, Object.entries(FORMAT.KINDS).map(([cat, name]) => {
      const box2 = h("button", { type: "button", "aria-pressed": String(p.cats.includes(cat)), onclick: () => {
        const before = kindsLabel(p.cats), on = !p.cats.includes(cat);
        p.cats = Object.keys(FORMAT.KINDS).filter((c) => (c === cat ? on : p.cats.includes(c)));
        if (!p.platform.trim() || p.platform === before) { p.platform = kindsLabel(p.cats); platform.querySelector("input").value = p.platform; }
        box2.setAttribute("aria-pressed", String(on));
        touch();
      } }, name);
      return box2;
    }));
    const platform = field({ label: "Label on its card", value: p.platform, at: `${at}.platform`, max: 40, set: set("platform") });
    const stack = p.stack ? p.stack.split(" · ") : [];

    box.append(
      h("a", { class: "backlink", href: "#projects" }, svg(ICONS.back), "All projects"), head,
      h("div", { class: "form" },
        h("div", { class: "pair" },
          field({ label: "Name", value: p.name, at: `${at}.name`, max: 30, set: (v) => {
            p.name = v;
            // Its logo is looked up by name, so a renamed project remembers the one it had
            if (p.first && !ART.icon({ name: p.first }).letter && v.trim() !== p.first) p.art = p.first; else delete p.art;
            head.replaceChildren(projectIcon(p, i), h("h2", {}, v || "New project"));
          } }),
          field({ label: "Short line", value: p.tagline, at: `${at}.tagline`, max: 60, placeholder: "Your media. Your device.", set: set("tagline") })),
        h("div", { class: "pair" }, h("div", { class: "field" }, h("span", { class: "name" }, "Kind"), kinds), platform),
        field({ label: "Description", value: p.summary, at: `${at}.summary`, max: 700, lines: 4, set: set("summary") }),
        field({ label: "Features, one on each line", value: p.features.join("\n"), at: `${at}.features`, lines: 7, set: (v) => { p.features = v.split("\n"); } }),
        h("div", { class: "field", "data-at": `${at}.stack` }, h("span", { class: "name" }, "Built with"), chips({ list: stack, add: "Add a tool", changed: () => { p.stack = stack.join(" · "); touch(); } }))),
      h("h3", {}, "Links"),
      h("div", { class: "form" },
        h("div", { class: "pair" },
          field({ label: "Where people can try it", value: p.live, at: `${at}.live`, type: "url", placeholder: "https://… (leave empty if there’s none)", set: set("live") }),
          field({ label: "That button’s name", value: p.liveLabel, at: `${at}.liveLabel`, max: 20, placeholder: "Live, or Download", set: set("liveLabel") })),
        h("div", { class: "pair" },
          field({ label: "Its code on GitHub", value: p.source, at: `${at}.source`, type: "url", placeholder: "https://github.com/…", set: set("source") }),
          field({ label: "What it does, for the Open Source board", value: p.does, at: `${at}.does`, max: 60, placeholder: "Leave empty to keep it off the board", set: set("does") }))),
      h("h3", {}, "Pictures"), drawPictures(p, at),
      h("div", { class: "form-end" }, button("quiet danger", "Remove this project", () => removeProject(p), "bin")));
  }

  function drawPictures(p, at) {
    const input = h("input", { type: "file", accept: "image/*", multiple: true, class: "sr-only", tabindex: -1, onchange: () => { addFiles([...input.files]); input.value = ""; } });
    const list = h("ul", { class: "shots" });
    const box = h("div", { class: "shots-box", "data-at": `${at}.gallery` }, list, input);
    async function addFiles(files) {
      for (const file of files) {
        try {
          const { data, wide, tall } = await shrink(file);
          const src = `new:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
          pictures[src] = { name: `${p.name || "project"} ${file.name.replace(/\.\w+$/, "")}`, data };
          p.gallery.push({ src, kind: tall / wide > 1.5 ? "phone" : Math.abs(wide / tall - 1) < 0.1 ? "icon" : "browser" });
        } catch { toast(`${file.name} can’t be used. Try a JPG or PNG picture`); }
      }
      touch();
      show();
    }
    function show() {
      list.replaceChildren(...p.gallery.map((shot, i) => h("li", { "data-i": i, "data-at": `${at}.gallery.${i}` },
        h("div", { class: `shot shot-${shot.kind}` }, h("img", { src: pictureUrl(shot.src), alt: `Picture ${i + 1}`, draggable: "false" })),
        h("div", { class: "shot-tools" }, grip(`picture ${i + 1}`),
          iconButton("bin", `Remove picture ${i + 1}`, () => {
            p.gallery.splice(i, 1);
            touch();
            show();
            toast("The picture is removed", "Undo", () => { p.gallery.splice(i, 0, shot); touch(); draw(); });
          })),
        picker("How it’s shown", shot.wide ? "wide" : shot.kind, SHOTS, (value) => {
          shot.kind = value === "wide" ? "plain" : value;
          if (value === "wide") shot.wide = true; else delete shot.wide;
          show();
        }))), h("li", { class: "shot-new" }, h("button", { type: "button", onclick: () => input.click() }, svg(ICONS.plus), h("span", {}, "Add pictures"), h("small", {}, "or drop them here"))));
      showProblems();
    }
    sortable(list, (from, to) => { if (to < p.gallery.length) move(p.gallery, from, to); touch(); show(); });
    box.addEventListener("dragover", (e) => { e.preventDefault(); box.classList.add("is-over"); });
    box.addEventListener("dragleave", (e) => { if (!box.contains(e.relatedTarget)) box.classList.remove("is-over"); });
    box.addEventListener("drop", (e) => { e.preventDefault(); box.classList.remove("is-over"); addFiles([...e.dataTransfer.files]); });
    show();
    return box;
  }

  /** A picture made small enough for the site */
  async function shrink(file) {
    const image = await createImageBitmap(file), scale = Math.min(1, 1600 / Math.max(image.width, image.height));
    const canvas = h("canvas");
    [canvas.width, canvas.height] = [Math.round(image.width * scale), Math.round(image.height * scale)];
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    let data = canvas.toDataURL("image/webp", 0.84);
    if (!data.startsWith("data:image/webp")) data = canvas.toDataURL("image/jpeg", 0.84); // Safari
    return { data, wide: image.width, tall: image.height };
  }

  /* ---------- The page around them ---------- */
  let ui = null;

  function build() {
    const nav = h("nav", { "aria-label": "Parts of the site" }, Object.entries(SECTIONS).map(([name, { title }]) => h("a", { href: `#${name}`, "data-nav": name }, title)));
    const publish = button("publish", "", openPublish);
    const preview = button("light", "Preview", openPreview);
    const undo = button("quiet", "Undo public edits", () => {
      const before = { work, pictures };
      load({ text: base.text, version: base.version }, { drafts: browserDrafts(), pictures });
      saveDraft();
      strict = false;
      draw();
      toast("Changes to the public site are undone", "Bring them back", () => { ({ work, pictures } = before); touch(); draw(); });
    });
    const state = h("p", { class: "state", role: "status" });
    const title = h("h1", {}), note = h("p", { class: "note" }), notice = h("div", { class: "notice", hidden: true }), body = h("div", { class: "body" });
    app.replaceChildren(
      h("header", { class: "side" }, h("a", { class: "logo", href: "/", target: "_blank", rel: "noopener", title: "Open your site" }, h("span", { class: "mark", "aria-hidden": "true" }), "VAIBHAV SEN"), nav,
        h("div", { class: "side-end" }, h("a", { href: "/", target: "_blank", rel: "noopener" }, "View site", svg(ICONS.out)),
          where === "live" ? button("", "Sign out", async (event) => {
            const control = event.currentTarget;
            control.disabled = true;
            try { await ask({ do: "signout" }); }
            catch (error) {
              if (error.status !== 401) { control.disabled = false; toast(error.message); return; }
            }
            signIn();
          }) : h("p", {}, "Saving on this computer only"))),
      h("main", { class: "panel" }, h("div", { class: "top" }, title, h("div", { class: "actions" }, state, undo, preview, publish)), notice, note, body));
    ui = { nav, publish, preview, undo, state, title, note, notice, body };
  }

  /** Which part is open: { section, project } */
  function place() {
    const name = location.hash.slice(1), id = /^project-(\d+)$/.exec(name);
    const project = id && work.projects.find((p) => p.id === Number(id[1]));
    return { section: project ? "projects" : SECTIONS[name] ? name : "projects", project };
  }

  function draw() {
    if (!ui) return;
    const { section, project } = place(), { title, note, keys } = SECTIONS[section];
    ui.title.textContent = title;
    ui.note.textContent = note;
    ui.note.hidden = Boolean(project);
    ui.body.replaceChildren(h("div", { "data-at": keys[0] }));
    if (project) drawProject(ui.body, project); else DRAW[section](ui.body);
    showState();
  }

  function showState() {
    if (!ui || !work) return;
    const list = changes(), now = place().section;
    const wrong = strict ? problems() : [];
    ui.publish.textContent = busy ? (where === "live" ? "Publishing…" : "Saving…") : where === "live" ? "Publish" : "Save";
    ui.publish.disabled = busy || !list.length;
    ui.preview.disabled = busy;
    ui.body.inert = busy;
    ui.undo.hidden = !list.length || busy;
    if (!ui.state.dataset.hold || list.length) { delete ui.state.dataset.hold; ui.state.textContent = list.length ? plural(list.length, "change") : "No changes"; }
    ui.nav.querySelectorAll("a").forEach((a) => {
      const { keys } = SECTIONS[a.dataset.nav];
      if (a.dataset.nav !== now) a.removeAttribute("aria-current");
      else if (!a.hasAttribute("aria-current")) {
        a.setAttribute("aria-current", "page");
        ui.nav.scrollLeft = a.offsetLeft - ui.nav.offsetLeft - 60; // on phones the names are a strip that scrolls sideways
      }
      a.classList.toggle("has-wrong", wrong.some(({ at }) => keys.includes(at[0])));
    });
    showProblems(wrong);
    ui.notice.hidden = !clash.length;
    if (clash.length) {
      const parts = [...new Set(clash.map((key) => Object.values(SECTIONS).find(({ keys }) => keys.includes(key)).title))].join(" and ");
      const finish = () => { clash = []; touch(); draw(); };
      ui.notice.replaceChildren(h("p", {}, `${parts} changed on your site while you were editing here. Which version do you want?`),
        button("dark", "Keep mine", finish),
        button("light", "Use the site’s", () => {
          const mine = toSite();
          clash.forEach((key) => { mine[key] = base.site[key]; });
          load({ text: base.text, version: base.version }, { base: base.site, content: mine, drafts: browserDrafts(), pictures });
          finish();
        }));
    }
  }

  function showProblems(wrong = strict ? problems() : []) {
    app.querySelectorAll(".wrong[data-shown]").forEach((node) => node.remove());
    app.querySelectorAll(".is-wrong").forEach((node) => node.classList.remove("is-wrong"));
    wrong.forEach(({ at, say }) => {
      let node = null;
      for (let n = at.length; n && !node; n--) node = ui.body.querySelector(`[data-at="${at.slice(0, n).join(".")}"]`);
      if (!node || node.querySelector(":scope > .wrong[data-shown]")) return;
      node.classList.add("is-wrong");
      node.append(h("p", { class: "wrong", "data-shown": true }, say));
    });
  }

  function goTo({ at }) {
    const [part, i] = at, section = Object.keys(SECTIONS).find((name) => SECTIONS[name].keys.includes(part)) || "projects";
    const hash = part === "projects" && typeof i === "number" ? `project-${work.projects[i].id}` : section;
    if (location.hash === `#${hash}`) draw(); else location.hash = hash;
    setTimeout(() => {
      const node = app.querySelector(".is-wrong");
      if (!node) return;
      node.scrollIntoView({ block: "center" });
      node.querySelector("input, textarea, select, button")?.focus({ preventScroll: true });
    }, 60);
  }

  /** True when everything is filled in properly; otherwise it opens the first thing that isn't */
  function isReady() {
    const wrong = problems();
    strict = wrong.length > 0;
    if (!strict) return true;
    toast(wrong.length === 1 ? "One thing needs fixing first" : `${wrong.length} things need fixing first`);
    goTo(wrong[0]);
    showState();
    return false;
  }

  function openPreview() {
    if (!isReady()) return;
    const content = toSite(pictureUrl); // a new picture goes along as it is
    content.projects.forEach((p) => (p.gallery || []).forEach((s) => { s.src = s.src.replace(/^\//, ""); }));
    if (!keep(PREVIEW_KEY, JSON.stringify(content))) { toast("There are too many new pictures for a preview. Publish some of them first"); return; }
    window.open(`/?draft${SECTIONS[place().section].look}`, "vs-preview");
  }

  /* ---------- Publishing ---------- */
  function openPublish() {
    if (busy || !isReady()) return;
    if (clash.length) { toast("First pick which version you want to keep"); scrollTo(0, 0); return; }
    const live = where === "live";
    const dialog = h("dialog", { class: "ask", "aria-labelledby": "ask-title" },
      h("h2", { id: "ask-title" }, live ? "Publish these changes?" : "Save these changes?"),
      h("ul", {}, changes().map((change) => h("li", {}, change))),
      h("p", {}, live ? "Everyone will see them on your site in about a minute." : "They’ll be saved on this computer. Your live site stays the same."),
      h("div", { class: "ask-buttons" }, button("light", "Not yet", () => dialog.close()), button("dark", live ? "Publish" : "Save", () => { dialog.close(); publish(); })));
    dialog.addEventListener("close", () => dialog.remove());
    dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
    document.body.append(dialog);
    dialog.showModal();
    dialog.querySelector(".dark").focus();
  }

  async function publish() {
    busy = true;
    showState();
    try {
      const paths = {}, sent = [];
      const content = toSite(), draft = { drafts: browserDrafts(), pictures };
      const shots = content.projects.flatMap((p) => p.gallery || []);
      if (draft.drafts.length) saveDraft();
      const wanted = [...new Set(shots.map((s) => s.src).filter(isNew))];
      for (const src of wanted) {
        const { name, data } = draft.pictures[src];
        const picture = await ask({ do: "picture", name, data: data.slice(data.indexOf(",") + 1) });
        paths[src] = picture.path;
        sent.push(picture);
      }
      shots.forEach((shot) => { shot.src = paths[shot.src] || shot.src; });
      const saved = await ask({ do: "publish", content, version: base.version, pictures: sent });
      const open = work.projects.indexOf(place().project);
      load(saved, draft);
      saveDraft();
      forget(PREVIEW_KEY);
      strict = false;
      busy = false;
      if (open >= 0) history.replaceState(null, "", `#project-${work.projects[open].id}`);
      draw();
      if (where === "live") waitUntilLive(base.site);
      else hold("Saved on this computer");
    } catch (error) {
      busy = false;
      if (error.status === 401) { saveDraft(); signIn(error.message); return; }
      if (error.status === 409 && error.answer.text) {
        load(error.answer, { base: base.site, content: toSite(), drafts: browserDrafts(), pictures });
        saveDraft();
        draw();
        toast(clash.length ? "Your site changed while you were editing. Have a look at the top" : "Your site changed while you were editing. Your changes are added to the new version: press Publish again");
        return;
      }
      if (error.status === 422 && error.answer.problems?.length) { strict = true; goTo(editorProblems(error.answer.problems)[0]); }
      showState();
      toast(error.message);
    }
  }
  /** Shows something in place of "No changes", until the next change */
  function hold(...words) {
    ui.state.dataset.hold = "true";
    ui.state.replaceChildren(...words);
  }

  /** After publishing, watches the site until visitors get the new version */
  async function waitUntilLive(site) {
    hold("Going live…");
    for (let tries = 0; tries < 60; tries++) {
      await new Promise((done) => { setTimeout(done, 4000); });
      if (!ui || base.site !== site) return; // signed out or published again since
      try {
        const text = await (await fetch(`/content.js?${Date.now()}`, { cache: "no-store" })).text();
        if (!FORMAT.same(FORMAT.editable(FORMAT.parse(text)), site)) continue;
        if (ui?.state.dataset.hold) hold(svg(ICONS.tick), "Live now");
        toast("Your changes are live", "See them", () => window.open("/", "_blank", "noopener"));
        return;
      } catch { /* offline for a moment: try again */ }
    }
    if (ui?.state.dataset.hold) hold("Saved. It’s taking longer than usual to go live");
  }

  /* ---------- Opening ---------- */
  function load(content, draft) {
    openContent(content, draft);
    base.text = content.text;
  }

  function signIn(words) {
    ui = null;
    document.querySelectorAll("dialog").forEach((dialog) => dialog.remove());
    app.replaceChildren(h("main", { class: "panel door" }, h("span", { class: "mark", "aria-hidden": "true" }), h("h1", {}, "Portfolio Admin"),
      h("p", {}, words || "Access is limited to the site owner."),
      h("a", { class: "dark", href: `${ASK}?do=signin` }, "Sign in with GitHub"), h("a", { class: "quiet", href: "/" }, "Back to the site")));
  }

  function closed(title, words) {
    app.replaceChildren(h("main", { class: "panel door" }, h("span", { class: "mark", "aria-hidden": "true" }), h("h1", {}, title), h("p", {}, words), h("a", { class: "quiet", href: "/" }, "Back to the site")));
  }

  async function open() {
    const why = new URLSearchParams(location.search).get("problem");
    if (why) history.replaceState(null, "", location.pathname + location.hash);
    try {
      const content = await ask();
      where = content.where;
      load(content, kept(DRAFT_KEY));
    } catch (error) {
      if (error.status === 401) signIn({ owner: "That GitHub account isn’t the owner of this site.", signin: "Signing in didn’t work. Please try again." }[why]);
      else if (error.answer?.setup) closed("Not switched on yet", "Signing in with GitHub still has to be set up in Vercel. The steps are in the README, under “Edit page”.");
      else if (error.status === 404) closed("This needs Node.js", "Start your site with preview.bat, with Node.js installed, and open this page again.");
      else closed("That didn’t work", `${error.message}.`);
      return;
    }
    build();
    draw();
    if (changes().length) toast("Your changes from last time are still here");
    addEventListener("hashchange", () => { if (ui) { draw(); scrollTo(0, 0); } });
  }
  open();
})();
