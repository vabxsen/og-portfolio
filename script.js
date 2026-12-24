/* global SITE, gsap, Lenis */
(() => {
  const CARD_COLORS = 6;
  const SHAKE_INTERVAL_MS = 4000;
  const NAV_OFFSET = -90;
  const MOTION_KEY = "vs-motion-paused";
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hasGsap = typeof window.gsap !== "undefined";
  let motionPaused = false;

  // localStorage can throw (private mode, blocked storage); treat that as "nothing stored"
  function readStore(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function writeStore(key, value) {
    try { localStorage.setItem(key, value); } catch { /* storage unavailable: setting just won't persist */ }
  }

  /** @param {string} tag @param {string} [className] @param {string} [text] */
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  /** @param {{ live?: string, source?: string }} project */
  const primaryUrl = (project) => project.live || project.source;

  /**
   * A screenshot inside a device frame.
   * @param {{ src: string, kind: "phone" | "browser" | "icon" | "plain" }} shot
   */
  function framedShot(shot, alt) {
    const frame = el("div", `frame frame-${shot.kind}`);
    if (shot.kind === "browser") frame.appendChild(el("span", "frame-bar"));
    const img = el("img");
    img.src = shot.src;
    img.alt = alt;
    img.loading = "lazy";
    img.draggable = false;
    frame.appendChild(img);
    return frame;
  }

  function openProjectButton(label, index, className) {
    const btn = el("button", className, label);
    btn.type = "button";
    btn.dataset.openProject = String(index);
    return btn;
  }

  /* ---------- Hero: five projects as posters ---------- */
  // Each poster is a 500 x 700 drawing: colours, where the words go, and the art itself
  const range = (n) => [...Array(n).keys()];
  const POSTER_ART = {
    // Quarter circles, like ripples from the corner
    arcs: { bg: "#f7a98b", ink: "#1d1a4b", y: 82, draw: () => range(9)
      .map((i) => `<circle cx="0" cy="700" r="${520 - i * 56}" fill="${["#ffd9c9", "#ef3b1d", "#1d1a4b", "#ef3b1d"][i % 4]}"/>`).join("") },
    // A halftone ball: dots on a grid that swell towards the light
    dots: { bg: "#11122b", ink: "#ffd400", ink2: "#fff", y: 622, draw: () => range(20).flatMap((row) => range(18).map((col) => {
      const x = 14 + col * 28 + (row % 2 ? 14 : 0);
      const y = 14 + row * 28;
      const lit = Math.hypot(x - 250, y - 280) < 205;
      const light = Math.min(1, Math.max(0, ((x - 250) * 0.55 - (y - 280) * 0.8 + 230) / 400));
      return `<circle cx="${x}" cy="${y}" r="${lit ? (13.6 * light ** 0.7).toFixed(1) : 1.6}" fill="${lit ? "#ffd400" : "#3b3d63"}"/>`;
    })).join("") },
    // The project's first letter, too big for the paper
    letter: { bg: "#f6b3cf", ink: "#0a6b3d", y: 82, draw: (p) => `<text class="poster-letter" x="-34" y="575" fill="#0a6b3d">${p.name[0].toLowerCase()}</text>` },
    // Leaves on a 5 x 5 grid, turning every other square
    petals: { bg: "#0d4a36", ink: "#f4f0e2", y: 602, draw: () => range(25).map((i) => {
      const col = i % 5;
      const row = Math.floor(i / 5);
      const [x, y] = [col * 100, row * 100];
      const fill = ["#f3b7d0", "#f4f0e2", "#ff6a2b", "#9ad0a0"][(row * 3 + col * 2 + ((row * col) % 3)) % 4];
      return (row + col) % 2
        ? `<path d="M${x} ${y}A100 100 0 0 1 ${x + 100} ${y + 100}A100 100 0 0 1 ${x} ${y}" fill="${fill}"/>`
        : `<path d="M${x + 100} ${y}A100 100 0 0 1 ${x} ${y + 100}A100 100 0 0 1 ${x + 100} ${y}" fill="${fill}"/>`;
    }).join("") },
    // Lines that climb and spread
    stripes: { bg: "#1f49ff", ink: "#fff", y: 82, draw: () => range(7).map((i) => {
      const left = 700 - i * 52;
      const right = 470 - i * 52 - i * i * 2.2;
      const thick = 30 - i * 1.9;
      return `<path d="M-60 ${left}L560 ${right}V${right + thick}L-60 ${left + thick}Z" fill="${i % 4 === 1 ? "#ff4fa0" : "#fff"}"/>`;
    }).join("") },
  };

  function posterText(className, y, fill, text) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", "text");
    Object.entries({ class: className, x: 30, y, fill }).forEach(([name, value]) => node.setAttribute(name, value));
    node.textContent = text;
    return node;
  }

  function renderPosters() {
    const list = document.querySelector("[data-posters]");
    SITE.posters.forEach(({ project, art }) => {
      const index = SITE.projects.findIndex((p) => p.name === project);
      const look = POSTER_ART[art];
      if (index < 0 || !look) return; // a misspelt name or art: leave that poster out
      const p = SITE.projects[index];
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 500 700");
      svg.setAttribute("aria-hidden", "true");
      svg.innerHTML = `<rect width="500" height="700" fill="${look.bg}"/>${look.draw(p)}`;
      svg.append(posterText("poster-name", look.y, look.ink, p.name), posterText("poster-tagline", look.y + 42, look.ink2 || look.ink, p.tagline));
      const btn = openProjectButton("", index, "poster");
      btn.setAttribute("aria-label", `${p.name}: ${p.tagline} Open project`);
      btn.appendChild(svg);
      const item = el("li");
      item.appendChild(btn);
      list.appendChild(item);
    });
  }

  /** `at-hero` stays on <body> while the big name is on screen; the navbar comes in once it has scrolled away. */
  function setupHero() {
    new IntersectionObserver(([entry]) => document.body.classList.toggle("at-hero", entry.isIntersecting))
      .observe(document.querySelector(".hero-name"));
  }

  /* ---------- Hero: the name stretches round the cursor ---------- */
  // Lengths are in ems, so it feels the same at any size
  const NAME_STRETCH = {
    wider: 1.25, // how much a letter under the cursor widens; the others narrow to make room, so the name keeps its width
    taller: 0.17,
    reach: 0.8,
    spring: 210,
    damping: 14,
    wave: { speed: 7.5, width: 0.5, power: 0.75 },
    oversize: 1.8, // letters are drawn this much bigger and scaled down, so they stay sharp when stretched
  };
  let heroIsBuilt = () => {};
  const heroBuilt = new Promise((resolve) => { heroIsBuilt = resolve; }); // heavy work further down the page waits for this
  let waveName = () => {}; // sends one wave through the name, left to right

  function setupNameStretch() {
    const hero = document.querySelector(".hero");
    const name = hero.querySelector(".hero-name");
    if (reduceMotion) return;
    // The heading itself stays as it is. While it moves, a copy made of separate letters stands in for it
    const copy = el("span", "name-live");
    copy.setAttribute("aria-hidden", "true");
    const ctx = el("canvas").getContext("2d");
    const cursor = { x: 0, y: 0, atX: 0, atY: 0, on: false, pull: 0 };
    let letters = [];
    let lines = [];
    let waves = [];
    let size = 0;
    let raf = 0;
    let last = 0;

    function goLive() {
      const text = name.firstChild;
      const style = getComputedStyle(name);
      const box = name.getBoundingClientRect();
      size = parseFloat(style.fontSize);
      ctx.font = `${style.fontWeight} 100px ${style.fontFamily}`;
      const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: under } = ctx.measureText("V");
      const big = size * NAME_STRETCH.oversize;
      const baseline = big * (0.5 + (up - under) / 200); // from the top of a letter's box
      const range = document.createRange();
      letters = [...text.data].map((char, i) => {
        range.setStart(text, i);
        range.setEnd(text, i + 1);
        const r = range.getBoundingClientRect();
        const node = el("i", "", char.trim());
        const base = r.top - box.top + (up / 100) * size;
        node.style.cssText = `font-size:${big}px;top:${base - baseline}px;transform-origin:0 ${baseline}px`;
        return { node, left: r.left - box.left, width: r.width, x: r.left - box.left + r.width / 2, y: base - size * 0.35, base: Math.round(base), s: 0, v: 0 };
      }).filter((l) => l.width);
      lines = [...new Set(letters.map((l) => l.base))].map((base) => letters.filter((l) => l.base === base));
      copy.replaceChildren(...letters.map((l) => l.node));
      draw();
      name.append(copy);
      name.classList.add("is-live");
    }

    function rest() {
      raf = 0;
      waves = [];
      copy.remove();
      name.classList.remove("is-live");
    }

    function draw() {
      lines.forEach((line) => {
        const full = line.reduce((sum, l) => sum + l.width, 0);
        const room = full / line.reduce((sum, l) => sum + l.width * (1 + NAME_STRETCH.wider * l.s), 0);
        let x = line[0].left;
        line.forEach((l) => {
          const wide = Math.max(0.3, (1 + NAME_STRETCH.wider * l.s) * room);
          l.node.style.transform = `translate3d(${x}px,0,0) scale(${wide / NAME_STRETCH.oversize},${(1 + NAME_STRETCH.taller * l.s) / NAME_STRETCH.oversize})`;
          x += l.width * wide;
        });
      });
    }

    function move(dt) {
      const near = NAME_STRETCH.reach * size;
      const { speed, width, power } = NAME_STRETCH.wave;
      cursor.pull += ((cursor.on ? 1 : 0) - cursor.pull) * (1 - Math.exp(-dt * 12));
      cursor.atX += (cursor.x - cursor.atX) * (1 - Math.exp(-dt * 22));
      cursor.atY += (cursor.y - cursor.atY) * (1 - Math.exp(-dt * 22));
      waves.forEach((w) => { w.age += dt; });
      letters.forEach((l) => {
        let goal = cursor.pull * Math.exp(-(((l.x - cursor.atX) / near) ** 2) - ((l.y - cursor.atY) / (near * 0.75)) ** 2);
        waves.forEach((w) => {
          const away = Math.hypot(l.x - w.x, l.y - w.y) / size;
          goal += w.power * power * Math.exp(-(((away - w.age * speed) / width) ** 2)) * Math.max(0, 1 - away / 9);
        });
        l.v += ((goal - l.s) * NAME_STRETCH.spring - l.v * NAME_STRETCH.damping) * dt;
        l.s += l.v * dt;
      });
      waves = waves.filter((w) => w.age * speed < 9);
    }

    function frame(now) {
      if (motionPaused) { rest(); return; }
      const passed = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const steps = Math.max(1, Math.ceil(passed / 0.004));
      for (let n = 0; n < steps; n++) move(passed / steps);
      draw();
      const still = !waves.length && letters.every((l) => Math.abs(l.s) < 0.002 && Math.abs(l.v) < 0.02);
      if (still && (!cursor.on || !nearby())) rest();
      else raf = requestAnimationFrame(frame);
    }

    const nearby = () => {
      const w = name.offsetWidth;
      const h = name.offsetHeight;
      const edge = (size || h) * 1.2;
      return cursor.x > -edge && cursor.x < w + edge && cursor.y > -edge && cursor.y < h + edge;
    };
    function start() {
      if (raf || motionPaused || document.body.classList.contains("is-loading")) return;
      goLive();
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
    function point(e) {
      const box = name.getBoundingClientRect();
      cursor.x = e.clientX - box.left;
      cursor.y = e.clientY - box.top;
      if (cursor.pull < 0.05) { cursor.atX = cursor.x; cursor.atY = cursor.y; }
    }
    function sendWave(x, y, power) {
      start();
      if (raf) waves.push({ x, y, power, age: 0 });
    }

    hero.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      point(e);
      cursor.on = true;
      if (nearby()) start();
    });
    hero.addEventListener("pointerleave", () => {
      if (cursor.on && raf && cursor.pull > 0.5 && nearby()) sendWave(cursor.atX, cursor.atY, 0.6);
      cursor.on = false;
    });
    name.addEventListener("pointerdown", (e) => { point(e); sendWave(cursor.x, cursor.y, 1); }); // a tap or click sends one too
    window.addEventListener("resize", () => { if (raf) { cancelAnimationFrame(raf); rest(); } });
    waveName = () => sendWave(0, 0, 1);
  }

  /* ---------- Hero: scrolling away gathers the posters into a pile, which drops behind the next section ---------- */
  function setupPosterExit() {
    const hero = document.querySelector(".hero");
    const list = hero.querySelector("[data-posters]");
    const posters = [...list.children];
    if (reduceMotion || !posters.length) return;
    const middle = (posters.length - 1) / 2;
    posters.forEach((item, i) => { item.style.zIndex = String(10 - Math.round(Math.abs(i - middle) * 2 + (i > middle ? 0 : 0.5))); });
    // On small screens the posters are a row to swipe. This keeps the row's length while they gather
    const end = el("li", "row-end");
    end.setAttribute("aria-hidden", "true");
    list.append(end);

    const limit = (v) => Math.min(1, Math.max(0, v));
    const ease = (t) => t * t * (3 - 2 * t);
    let at = null;
    let raf = 0;
    let moved = false;

    function measure() {
      const swipe = getComputedStyle(list).overflowX === "auto";
      end.style.left = "0px";
      if (swipe) end.style.left = `${list.scrollWidth - 1}px`;
      const heroTop = hero.offsetTop;
      const listBox = list.getBoundingClientRect();
      const heroBox = hero.getBoundingClientRect();
      const top = listBox.top - heroBox.top;
      const spots = posters.map((item) => ({ x: item.offsetLeft, y: item.offsetTop, w: item.offsetWidth, h: item.offsetHeight }));
      const high = Math.min(...spots.map((s) => s.y));
      spots.forEach((spot) => { spot.y -= high; });
      const tallest = Math.max(...spots.map((s) => s.y + s.h));
      const from = heroTop + Math.max(24, top + tallest - innerHeight + 24); // not before the posters have been seen whole
      const until = Math.max(from + 200, heroTop + hero.offsetHeight - innerHeight * 0.22);
      at = { swipe, spots, tallest, from, until, width: list.clientWidth, fall: hero.offsetHeight - top + 60 };
    }

    function place() {
      raf = 0;
      if (!at) measure();
      const p = motionPaused ? 0 : limit((scrollY - at.from) / (at.until - at.from));
      if (p === 0) {
        if (moved) { posters.forEach((item) => { item.style.transform = ""; }); list.style.transform = ""; list.style.scrollSnapType = ""; moved = false; }
        return;
      }
      if (!moved) list.style.scrollSnapType = "none"; // snapping would chase the posters as they move
      moved = true;
      const drop = limit((p - 0.46) / 0.5);
      const lag = (scrollY - at.from) * 0.28; // the pile hangs back a little as the page moves on
      const centre = at.width / 2 + (at.swipe ? list.scrollLeft : 0);
      const spread = at.swipe ? 5 : 8; // degrees between posters in the pile
      posters.forEach((item, i) => {
        const spot = at.spots[i];
        const side = i - middle;
        const order = Math.abs(side) / middle || 0; // the outer posters set off first
        const gather = ease(limit((p - 0.06 * (1 - order)) / 0.44));
        const x = (centre + side * spot.w * 0.045 - spot.x - spot.w / 2) * gather;
        let y = 0;
        let turn = side * spread * Math.sin(gather * Math.PI * 0.62) / Math.sin(Math.PI * 0.62);
        if (at.swipe) turn *= 1 - drop * 0.4;
        else {
          const fall = limit((drop - 0.07 * (middle - Math.abs(side)) / (middle || 1)) / 0.93) ** 2; // those at the back go first
          y = ((at.tallest - spot.h) * 0.42 - spot.y) * gather + lag * gather + (at.fall + spot.h * 0.2) * fall;
          turn += side * 9 * fall;
        }
        item.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) rotate(${turn.toFixed(3)}deg)`;
      });
      // A row to swipe clips its posters, so there the whole row drops
      list.style.transform = at.swipe ? `translate3d(0,${(lag + (at.fall + 40) * drop ** 2).toFixed(2)}px,0)` : "";
    }
    const update = () => { if (!raf) raf = requestAnimationFrame(place); };
    const again = () => {
      posters.forEach((item) => { item.style.transform = ""; });
      list.style.transform = "";
      at = null;
      update();
    };
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", again);
    document.fonts.ready.then(again);
  }

  /* ---------- Work: a crate of records (filterable by the What I Build keys) ---------- */
  // Pick a cover from the crate and the big sleeve swaps to it: the vinyl slides back in, the art changes,
  // and the new record slides out and spins. The sleeve and "Open project" open the project's details.
  const SWAP_MS = 280; // how long the vinyl takes to slide back into its sleeve before the art swaps
  let onWorkFilter = null; // set by renderWork, so a filter can move the crate off a hidden record

  function externalLink(label, url) {
    const a = el("a", "", `${label} ↗`);
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener";
    return a;
  }

  /** The big album cover: the project's name, a "side" line, and its screenshot or dotted initial. */
  function fillSleeve(sleeve, p, i) {
    sleeve.className = `sleeve c${i % CARD_COLORS}`;
    sleeve.replaceChildren(el("span", "cover-name", p.name), el("span", "cover-meta", `Side ${String.fromCharCode(65 + (i % 2))} · ${p.platform}`));
    const initial = () => { const letter = el("span", "card-initial", p.name[0]); letter.setAttribute("aria-hidden", "true"); return letter; };
    if (!p.cover) { sleeve.appendChild(initial()); return; }
    const shot = framedShot(p.cover, "");
    shot.classList.add("cover-shot");
    shot.querySelector("img").loading = "eager";
    shot.querySelector("img").addEventListener("error", () => shot.replaceWith(initial()), { once: true });
    sleeve.appendChild(shot);
  }

  /** The small cover standing in the crate (phrasing content only, as it sits inside a button). */
  function miniCover(p, i) {
    const cover = el("span", `mini-cover c${i % CARD_COLORS}`);
    cover.appendChild(el("span", "mini-name", p.name));
    if (p.cover) {
      const img = el("img", `mini-shot mini-${p.cover.kind}`);
      img.src = p.cover.src;
      img.alt = "";
      img.loading = "lazy";
      img.addEventListener("error", () => img.remove(), { once: true });
      cover.appendChild(img);
    } else {
      cover.appendChild(el("span", "card-initial", p.name[0]));
    }
    return cover;
  }

  function fillTrack(track, p, i, total) {
    const title = el("h3", "", p.name);
    const stack = el("ul", "track-stack");
    stack.setAttribute("aria-label", "Built with");
    p.stack.split(" · ").forEach((tool) => stack.appendChild(el("li", "", tool)));
    const actions = el("div", "track-actions");
    actions.appendChild(openProjectButton("Open project", i, "track-open"));
    if (p.live) actions.appendChild(externalLink(p.liveLabel || "Live", p.live));
    if (p.source) actions.appendChild(externalLink("Source", p.source));
    const nav = el("div", "track-nav");
    const prev = el("button", "", "←");
    const next = el("button", "", "→");
    prev.type = next.type = "button";
    prev.dataset.step = "-1";
    next.dataset.step = "1";
    prev.setAttribute("aria-label", "Previous project");
    next.setAttribute("aria-label", "Next project");
    nav.append(prev, next);
    const top = el("div", "track-top");
    top.append(el("span", "track-no", `Track ${String(i + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`), nav);
    track.replaceChildren(top, title, el("p", "track-tagline", p.tagline), stack, actions);
  }

  function renderWork() {
    const list = document.querySelector("[data-work]");
    const deck = document.querySelector("[data-deck]");
    const sleeve = document.querySelector("[data-sleeve]");
    const label = document.querySelector("[data-vinyl-label]");
    const track = document.querySelector("[data-track]");
    const scroller = document.querySelector("[data-crate-scroll]");
    const count = document.querySelector("[data-crate-count]");
    if (!list || !deck || !track) return;
    const total = SITE.projects.length;
    let current = -1;
    let swapTimer = 0;
    let refocusStep = null; // the ← / → button to put focus back on once the details are redrawn

    const rows = SITE.projects.map((p, i) => {
      const row = el("li", "work-row");
      row.dataset.cats = p.cats.join(" ");
      const btn = el("button", "crate-record");
      btn.type = "button";
      btn.setAttribute("aria-label", `${p.name}, ${p.platform}`);
      btn.appendChild(miniCover(p, i));
      btn.addEventListener("click", () => pick(i));
      row.appendChild(btn);
      list.appendChild(row);
      return row;
    });
    const visible = () => rows.filter((row) => !row.hidden);
    const updateCount = () => { const n = visible().length; count.textContent = `${n} record${n === 1 ? "" : "s"}`; };

    // Brings the picked cover to the middle of the crate (only the crate scrolls, never the page)
    const centre = (row) => {
      const s = scroller.getBoundingClientRect();
      const r = row.getBoundingClientRect();
      scroller.scrollBy({ left: r.left - s.left - (s.width - r.width) / 2, behavior: reduceMotion ? "auto" : "smooth" });
    };

    const show = (i) => {
      const p = SITE.projects[i];
      fillSleeve(sleeve, p, i);
      label.className = `vinyl-label c${i % CARD_COLORS}`;
      label.textContent = p.name;
      fillTrack(track, p, i, total);
      if (refocusStep) { track.querySelector(`[data-step="${refocusStep}"]`).focus({ preventScroll: true }); refocusStep = null; }
      // Clicking the big cover opens the project, like the Open project button
      sleeve.onclick = () => track.querySelector("[data-open-project]").click();
    };

    function pick(i, instant) {
      if (i === current) { refocusStep = null; return; }
      const first = current === -1;
      current = i;
      rows.forEach((row, j) => {
        row.classList.toggle("is-current", j === i);
        row.querySelector("button").setAttribute("aria-pressed", String(j === i));
      });
      if (!first) centre(rows[i]);
      clearTimeout(swapTimer);
      if (first || instant || reduceMotion) { show(i); if (!first) deck.classList.add("is-out"); return; }
      deck.classList.remove("is-out");
      track.classList.add("is-swapping");
      swapTimer = setTimeout(() => { show(i); deck.classList.add("is-out"); track.classList.remove("is-swapping"); }, SWAP_MS);
    }

    // Step through the visible records (the ← → buttons, or arrow keys in the crate)
    const step = (dir) => {
      const vis = visible();
      const at = vis.indexOf(rows[current]);
      const row = vis[(at + dir + vis.length) % vis.length];
      pick(rows.indexOf(row));
      return row;
    };
    track.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-step]");
      if (!btn) return;
      refocusStep = btn.dataset.step;
      step(Number(btn.dataset.step));
    });
    list.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      step(e.key === "ArrowLeft" ? -1 : 1).querySelector("button").focus();
    });

    onWorkFilter = () => {
      updateCount();
      const vis = visible();
      if (vis.length && !vis.includes(rows[current])) pick(rows.indexOf(vis[0]), true);
    };

    pick(0);
    updateCount();
    // The first record slides out of its sleeve when the section comes into view
    if (reduceMotion || !("IntersectionObserver" in window)) { deck.classList.add("is-out"); return; }
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      seen.disconnect();
      deck.classList.add("is-out");
    }, { threshold: 0.4 });
    seen.observe(deck);
  }

  function filterWork(cat, label) {
    const bar = document.querySelector("[data-work-filter]");
    document.querySelectorAll(".work-row").forEach((row) => {
      row.hidden = Boolean(cat) && !row.dataset.cats.split(" ").includes(cat);
    });
    bar.hidden = !cat;
    bar.querySelector("[data-filter-label]").textContent = label || "";
    if (onWorkFilter) onWorkFilter();
  }

  /* ---------- Simple marquee content ---------- */
  // Toolkit ribbon: words alternate the headline's bold and serif faces, every third gets a pastel highlight,
  // and a small number says how many projects list the tool in their stack (or platform)
  const RIBBON_MARKS = ["pink", "yellow", "sky", "mint", "orange"];
  function toolCount(tool) {
    const name = tool.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`(^|[^\\w])${name}(?!\\w)`, "i"); // whole names only: "Git" isn't counted in "GitHub"
    return SITE.projects.filter((p) => re.test(p.stack) || re.test(p.platform)).length;
  }

  function renderMarquees() {
    document.querySelectorAll("[data-pills]").forEach((set) => {
      SITE.tools.forEach((t, i) => {
        const word = el("span", i % 2 ? "tool-word serif" : "tool-word");
        if (i % 3 === 2) word.classList.add(`mark-${RIBBON_MARKS[Math.floor(i / 3) % RIBBON_MARKS.length]}`);
        word.appendChild(document.createTextNode(t));
        const n = toolCount(t);
        if (n) {
          const label = `${n} project${n === 1 ? "" : "s"}`;
          const count = el("sup", "tool-count", String(n));
          count.setAttribute("aria-hidden", "true");
          word.append(count, el("span", "sr-only", ` (${label})`));
          word.title = `Used in ${label}`;
        }
        const star = el("span", "tool-sep", "✦");
        star.setAttribute("aria-hidden", "true");
        set.append(word, star);
      });
    });
    // A stat is a fixed value, or counted from the content so it never goes stale
    const statValue = (s) => {
      if (s.value) return s.value;
      if (s.count === "projects") return String(SITE.projects.length);
      if (s.count === "tools") return String(SITE.tools.length);
      return String(SITE.projects.filter((p) => p.cats.includes(s.count)).length);
    };
    document.querySelectorAll("[data-stats]").forEach((set) => {
      const hidden = set.hasAttribute("aria-hidden");
      SITE.stats.forEach((s) => {
        const circle = el("div", "stat");
        if (!hidden) circle.setAttribute("role", "listitem");
        circle.append(el("b", "", statValue(s)), el("span", "", s.label));
        set.appendChild(circle);
      });
    });
    // Social links: the first set is the real one; the aria-hidden copy only keeps the loop seamless
    document.querySelectorAll("[data-big-links]").forEach((set) => {
      const copy = set.hasAttribute("aria-hidden");
      SITE.bigLinks.forEach((link) => {
        const a = el("a", "big-link", link.label);
        a.href = link.url;
        if (!link.url.startsWith("mailto:")) { a.target = "_blank"; a.rel = "noopener"; }
        if (copy) a.tabIndex = -1;
        const arrow = el("span", "big-link-arrow", "↗");
        const star = el("span", "big-link-sep", "✦");
        arrow.setAttribute("aria-hidden", "true");
        star.setAttribute("aria-hidden", "true");
        a.appendChild(arrow);
        set.append(a, star);
      });
    });
    document.querySelectorAll("[data-ticker]").forEach((set) => {
      for (let i = 0; i < 4; i++) {
        set.appendChild(el("p", "", SITE.copyright));
        set.appendChild(el("p", "", "( © )"));
        if (SITE.music && SITE.music.credit) {
          set.appendChild(el("p", "", SITE.music.credit));
          set.appendChild(el("p", "", "( ♪ )"));
        }
      }
    });
  }

  /* ---------- What I Build: big 3D keys, one per kind of project ---------- */
  // The pieces come from tools/keys.html: the empty board, and for each key its cut-outs and light maps. Everything here
  // is placed with the camera they were drawn with, so a key can move through the scene and still look right.
  // Lengths are in the scene's units: keys sit 2.6 apart, and x runs right, y up and z away from you.
  const KEY_ROW = [{ name: "row", first: 0, count: 4, w: 2400, h: 630, zoom: 1500, cell: 840 }];
  const KEY_PAIRS = [ // phones: two rows of two
    { name: "pair-1", first: 0, count: 2, w: 1080, h: 600, zoom: 1333, cell: 748 },
    { name: "pair-2", first: 2, count: 2, w: 1080, h: 600, zoom: 1333, cell: 748 },
  ];
  const KEY_VERSION = 2; // raise it whenever the pictures change, as browsers keep them for a week
  const KEY_LENS = 2.45;
  const KEY_DISTANCE = Math.hypot(13.9, 10);
  const KEY_CAMERA = { down: 13.9 / KEY_DISTANCE, ahead: 10 / KEY_DISTANCE, shift: 0.006 };
  const KEY_PITCH = 2.6;
  const KEY_SLOT = 1.22; // half a slot's width
  const KEY_TRAVEL = 0.42; // how far a key sinks
  const KEY_DROP = { height: 8.5, gravity: 62, bounce: 0.3, apart: 0.13 }; // apart: seconds between keys
  const KEY_WAVE = { speed: 7.5, reach: 5.2, width: 0.5, grid: 0.27 };
  const KEY_DEMO = { every: 2900, hold: 1900 }; // left alone, the keys press themselves one after another (ms)
  const TYPE_MS = 34;
  const ERASE_MS = 17;

  function renderServices() {
    const list = document.querySelector("[data-services]");
    SITE.services.forEach((s, i) => {
      const projects = SITE.projects.filter((p) => p.cats.includes(s.cat));
      // Each key jumps to the Work list, filtered to this kind of project
      const key = el("a", "key");
      key.href = "#work";
      key.style.setProperty("--i", i);
      key.setAttribute("aria-label", `${s.title}: see ${projects.length} project${projects.length === 1 ? "" : "s"}`);
      key.addEventListener("click", () => filterWork(s.cat, s.title));
      key.append(el("h3", "", s.title), el("p", "", projects.map((p) => p.name).join(", ")));
      list.appendChild(key);
    });
  }

  // Where a point of the scene lands in a layout's picture, and how much bigger things look there than on the key's level
  function keyPoint(layout, x, y, z) {
    const up = y - 0.3;
    const depth = KEY_DISTANCE - KEY_CAMERA.down * up + KEY_CAMERA.ahead * z;
    const f = (KEY_LENS * layout.zoom) / depth;
    return {
      x: layout.w / 2 + x * f,
      y: layout.h / 2 + KEY_CAMERA.shift * layout.zoom - (KEY_CAMERA.ahead * up + KEY_CAMERA.down * z) * f,
      scale: KEY_DISTANCE / depth,
    };
  }

  // The heading, retyped a letter at a time. Screen readers always get the original
  function setupTyping(label) {
    const original = label.textContent;
    const shown = el("span", "typed", original);
    shown.setAttribute("aria-hidden", "true");
    label.replaceChildren(el("span", "sr-only", original), shown);
    let text = original;
    let goal = original;
    let timer = 0;
    function step() {
      timer = 0;
      if (text === goal) return;
      const typing = goal.startsWith(text);
      text = typing ? goal.slice(0, text.length + 1) : text.slice(0, -1);
      shown.textContent = text;
      timer = setTimeout(step, typing ? TYPE_MS : ERASE_MS);
    }
    return {
      type(next) {
        goal = next;
        label.classList.add("is-typing");
        if (!timer) step();
      },
      reset() {
        clearTimeout(timer);
        timer = 0;
        text = goal = original;
        shown.textContent = original;
        label.classList.remove("is-typing");
      },
    };
  }

  // Recordings of a real keyboard with Holy Panda switches; see credits.txt in their folder. AI shares Desktop's
  const KEY_SOUND = {
    folder: "assets/sounds/holy-panda/",
    down: ["press-1", "press-2", "press-3", "press-3"],
    up: ["release"],
    volume: { down: 7, up: 4.9 }, // they were recorded very quietly
  };
  const KEY_SOUND_KEY = "vs-key-sound"; // "off" once the visitor mutes the keys

  // Loads the recordings, without the bit of silence MP3 puts in front, so they play the instant a key goes down
  async function loadKeySounds() {
    const decoder = new OfflineAudioContext(1, 1, 44100);
    const names = [...new Set([...KEY_SOUND.down, ...KEY_SOUND.up])];
    const sounds = {};
    await Promise.all(names.map(async (name) => {
      const file = await fetch(`${KEY_SOUND.folder}${name}.mp3`);
      if (!file.ok) return;
      const whole = await decoder.decodeAudioData(await file.arrayBuffer());
      const from = whole.getChannelData(0);
      const top = from.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
      const start = Math.max(0, from.findIndex((v) => Math.abs(v) > top * 0.04) - 40);
      const cut = decoder.createBuffer(1, from.length - start, whole.sampleRate);
      const to = cut.getChannelData(0);
      to.set(from.subarray(start));
      for (let n = 0; n < 40; n++) to[n] *= n / 40; // no click where it was cut
      sounds[name] = cut;
    }));
    return sounds;
  }

  function setupKeySound(section) {
    const Audio_ = window.AudioContext || window.webkitAudioContext;
    const silent = { load() {}, play() {}, rest() {} };
    if (!Audio_ || !window.OfflineAudioContext) return silent;
    let on = readStore(KEY_SOUND_KEY) !== "off";
    let audio = null;
    let out = null;
    let sounds = {};
    let away = true; // the section is off screen
    let allowed = false;
    let missed = null; // a press made before the browser allowed sound

    const button = el("button", "key-sound");
    button.type = "button";
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 19V5L7.5 9.5z"/><path class="on" d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.2a8.2 8.2 0 0 1 0 11.6"/><path class="off" d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';
    function show() {
      button.setAttribute("aria-pressed", String(on));
      button.setAttribute("aria-label", "Key sounds");
      button.title = on ? "Mute the keys" : "Unmute the keys";
    }
    show();
    section.append(button);

    function play(name, i) {
      if (!on) return;
      if (!audio) { missed = { name, i, at: performance.now() }; return; }
      const buffer = sounds[KEY_SOUND[name][i % KEY_SOUND[name].length]];
      if (!buffer) return;
      const source = audio.createBufferSource();
      const gain = audio.createGain();
      source.buffer = buffer;
      source.playbackRate.value = 0.985 + Math.random() * 0.03; // no two presses alike
      gain.gain.value = KEY_SOUND.volume[name];
      source.connect(gain).connect(out);
      source.start();
    }

    // Browsers keep a page silent until the visitor clicks, taps or presses a key
    function unlock(e) {
      if (!on || (e.type === "pointerdown" && e.pointerType !== "mouse")) return; // a finger only counts once it lifts
      if (!audio) {
        try { audio = new Audio_({ latencyHint: "interactive" }); } catch { return; }
        out = audio.createDynamicsCompressor(); // keeps the loudest peaks in check
        out.threshold.value = -3;
        out.ratio.value = 12;
        out.attack.value = 0.001;
        out.connect(audio.destination);
        if (e.type === "pointerup" && missed && missed.name === "down" && performance.now() - missed.at < 600) play("down", missed.i);
        missed = null;
      }
      if (audio.state === "running" || (allowed && away)) return;
      audio.resume().then(() => {
        allowed = true;
        if (away) audio.suspend();
      }).catch(() => { /* still not allowed: stay silent */ });
    }
    ["pointerdown", "pointerup", "keydown"].forEach((type) => document.addEventListener(type, unlock, { capture: true, passive: true }));

    button.addEventListener("click", (e) => {
      on = !on;
      writeStore(KEY_SOUND_KEY, on ? "on" : "off");
      show();
      if (on) { unlock(e); play("down", 0); } // so they hear what they turned on
    });

    return {
      load() { loadKeySounds().then((loaded) => { sounds = loaded; }, () => { /* no recordings: the keys stay silent */ }); },
      play,
      rest(gone) { // the audio engine sleeps while the section is off screen
        away = gone;
        if (allowed) (away ? audio.suspend() : audio.resume()).catch(() => {});
      },
    };
  }

  function setupKeys() {
    const list = document.querySelector("[data-services]");
    const section = list.closest(".services");
    const links = [...list.querySelectorAll(".key")];
    const title = setupTyping(section.querySelector(".label"));
    const sound = setupKeySound(section);
    const canvas = el("canvas", "key-art");
    canvas.setAttribute("aria-hidden", "true");
    section.prepend(canvas);
    const g = canvas.getContext("2d", { alpha: false });
    const phone = window.matchMedia("(max-width: 720px)");
    const calm = () => reduceMotion || motionPaused;

    // h: height above its resting place. v: speed. pink: 0 to 1. phase: waiting above the screen, falling, or in its slot
    const keys = links.map((_, i) => ({
      i, h: 0, v: 0, tilt: 0, spin: 0, pink: 0, phase: calm() ? "slot" : "waiting", wait: 0, landed: false, thumped: false, apps: [],
    }));
    const pictures = new Map();
    let boards = [];
    let waves = [];
    let down = -1; // the key being pressed
    let held = false; // by the visitor, so the demo keeps its hands off
    let visible = false;
    let ratio = 1; // canvas pixels per CSS pixel
    let raf = 0;
    let last = 0;
    let clock = 0;

    function picture(src) {
      if (!pictures.has(src)) {
        const img = new Image();
        img.src = src;
        pictures.set(src, img.decode().then(() => img));
      }
      return pictures.get(src);
    }

    /* ----- Preparing the pieces ahead of time, at the exact size they're shown, so moving them is cheap ----- */
    // A part of a picture, resized
    async function crop(img, x, y, w, h, k) {
      const width = Math.max(1, Math.round(w * k));
      const height = Math.max(1, Math.round(h * k));
      try {
        return await createImageBitmap(img, x, y, w, h, { resizeWidth: width, resizeHeight: height, resizeQuality: "high" });
      } catch { // older browsers can't resize here
        return piece(width, height, (ctx) => ctx.drawImage(img, x, y, w, h, 0, 0, width, height));
      }
    }
    const breathe = () => new Promise((done) => setTimeout(done)); // let the page scroll between pieces

    function piece(w, h, paint) {
      const c = el("canvas");
      c.width = Math.max(1, Math.ceil(w));
      c.height = Math.max(1, Math.ceil(h));
      const ctx = c.getContext("2d", { willReadFrequently: true }); // drawn once, by the processor: no wait on the graphics card
      ctx.imageSmoothingQuality = "high";
      paint(ctx, c);
      return c;
    }

    // The projects that fly out of a key, as little phones, browser windows and app icons. A project without a picture gets
    // its name on a tile when the key would look empty without it
    function appList(service) {
      const mine = SITE.projects.filter((p) => p.cats.includes(service.cat));
      const apps = mine.filter((p) => p.cover).slice(0, 3).map((p) => ({ kind: p.cover.kind, src: p.cover.src }));
      mine.filter((p) => !p.cover).slice(0, Math.max(0, 2 - apps.length)).forEach((p) => apps.push({ kind: "tile", name: p.name }));
      return apps;
    }
    const APP_SIZE = { phone: [0.86, 1.84], browser: [1.62, 1.12], icon: [0.98, 0.98], tile: [1.12, 0.98] };
    const APP_SPOTS = { 1: [[0, 0.1, -5]], 2: [[-0.56, 0, -9], [0.56, 0.08, 8]], 3: [[-0.86, -0.12, -12], [0.86, -0.12, 12], [0, 0.14, 1]] };
    const APP_RISE = 0.92; // how far their tops rise past the top of the key

    async function makeApps(service, unit) {
      const found = await Promise.all(appList(service).map((a) => (a.src ? picture(a.src).then((img) => ({ ...a, img }), () => null) : a)));
      const apps = found.filter(Boolean);
      return apps.map((a, n) => {
        const [w, h] = APP_SIZE[a.kind] || APP_SIZE.icon;
        const [x, lift, turn] = APP_SPOTS[apps.length][n];
        const pad = 0.16;
        const art = piece((w + pad * 2) * unit, (h + pad * 2) * unit, (ctx) => {
          ctx.scale(unit, unit);
          ctx.translate(pad, pad);
          const shape = (inset, r) => { ctx.beginPath(); ctx.roundRect(inset, inset, w - inset * 2, h - inset * 2, r); };
          ctx.shadowColor = "rgba(0, 0, 0, .3)";
          ctx.shadowBlur = 0.12 * unit;
          ctx.shadowOffsetY = 0.05 * unit;
          ctx.fillStyle = a.kind === "tile" ? "#fff570" : "#111";
          shape(0, a.kind === "browser" ? 0.08 : a.kind === "phone" ? 0.17 : 0.24);
          ctx.fill();
          ctx.shadowColor = "transparent";
          if (a.kind === "tile") {
            ctx.fillStyle = "#000";
            ctx.font = `800 0.33px "Inter Tight", sans-serif`;
            a.name.split(" ").slice(0, 2).forEach((word, line) => ctx.fillText(word, 0.13, 0.42 + line * 0.32, w - 0.26));
            return;
          }
          const bar = a.kind === "browser" ? 0.12 : 0;
          const inset = a.kind === "phone" ? 0.045 : 0;
          ctx.save();
          shape(inset, a.kind === "browser" ? 0.08 : a.kind === "phone" ? 0.13 : 0.24);
          ctx.clip();
          // Fill the screen from the top, cropping whatever doesn't fit
          const sw = w - inset * 2;
          const sh = h - inset * 2 - bar;
          const fit = Math.max(sw / a.img.width, sh / a.img.height);
          ctx.drawImage(a.img, inset + (sw - a.img.width * fit) / 2, inset + bar, a.img.width * fit, a.img.height * fit);
          ctx.restore();
          if (bar) {
            ["#ff5f57", "#febc2e", "#28c840"].forEach((c, d) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0.08 + d * 0.075, 0.06, 0.024, 0, 7); ctx.fill(); });
          }
        });
        return { art, w: w + pad * 2, h: h + pad * 2, half: w / 2, tall: h, x, y: -(1.09 + APP_RISE + lift - h / 2), turn: (turn * Math.PI) / 180, delay: n * 0.05, s: 0, v: 0, phase: n * 1.9 };
      });
    }

    // AI also throws sparkles
    function makeSparkles(unit) {
      const star = (color) => piece(unit * 0.6, unit * 0.6, (ctx, c) => {
        const r = c.width / 2;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(r, 0);
        [[c.width, r], [r, c.width], [0, r], [r, 0]].forEach(([x, y]) => ctx.quadraticCurveTo(r, r, x, y));
        ctx.fill();
      });
      const art = ["#ff5fc0", "#ffc400", "#000"].map(star);
      return [[-1.22, -1.75, 0.42], [-0.62, -2.2, 0.26], [0.02, -1.24, 0.3], [1.2, -1.72, 0.36], [1.02, -1.18, 0.2], [-1.08, -1.2, 0.22]]
        .map(([x, y, size], n) => ({ art: art[n % 3], w: size, h: size, half: size / 2, tall: size, x, y, turn: n % 2 ? 1.6 : -1.6, delay: 0.03 * n, s: 0, v: 0, phase: n * 2.3 }));
    }

    async function load() {
      const layouts = phone.matches ? KEY_PAIRS : KEY_ROW;
      try {
        const next = await Promise.all(layouts.map(async (layout) => {
          const all = (kind) => Promise.all(Array.from({ length: layout.count }, (_, n) => picture(`assets/keys/${layout.name}-${kind}-${n + 1}.webp?v=${KEY_VERSION}`)));
          const [base, cutouts, lights] = await Promise.all([picture(`assets/keys/${layout.name}-board.webp?v=${KEY_VERSION}`), all("key"), all("light")]);
          return { layout, base, cutouts, lights };
        }));
        await document.fonts.ready;
        if (layouts !== (phone.matches ? KEY_PAIRS : KEY_ROW)) return; // the screen changed size meanwhile
        boards = next;
        await fit();
      } catch {
        section.classList.add("no-art"); // pictures missing: the names and links still work
      }
    }

    const boardOf = (i) => boards.find(({ layout }) => i >= layout.first && i < layout.first + layout.count);

    // Everything on one board, for a page this wide
    async function build({ layout, base, cutouts, lights }, width, sharp) {
      const k = (width / layout.w) * sharp;
      const unit = ((KEY_LENS * layout.zoom) / KEY_DISTANCE) * k;
      const made = { k, unit, lip: keyPoint(layout, 0, 0, -KEY_SLOT).y * k, keys: [] };
      made.ground = await crop(base, 0, 0, layout.w, layout.h, k);
      for (let n = 0; n < layout.count; n++) {
        const x = (n - (layout.count - 1) / 2) * KEY_PITCH;
        const home = keyPoint(layout, x, 0.3, 0);
        const cells = [];
        for (const [img, count] of [[cutouts[n], 2], [lights[n], 4]]) {
          for (let row = 0; row < count; row++) cells.push(await crop(img, 0, row * layout.h, layout.cell, layout.h, k));
          await breathe();
        }
        const [white, pink, shadow, pressed, fromLeft, fromRight] = cells;
        made.keys.push({ x, left: (Math.round(home.x) - layout.cell / 2) * k, homeX: home.x * k, homeY: home.y * k, white, pink, shadow, pressed, fromLeft, fromRight, apps: [] });
        const service = SITE.services[layout.first + n];
        if (!service) continue;
        const apps = await makeApps(service, unit);
        if (service.cat === "ai") apps.push(...makeSparkles(unit));
        // Keep the outer keys' apps on the page
        apps.forEach((a) => {
          const room = a.half + 0.1;
          a.x = Math.min(Math.max(a.x, room - (home.x * k) / unit), (width * sharp - home.x * k) / unit - room);
        });
        made.keys[n].apps = apps;
        await breathe();
      }
      made.dots = floorDots(layout, k);
      return made;
    }

    let fitting = 0;
    let fitted = "";
    async function fit() {
      if (!boards.length) return;
      const run = ++fitting;
      const width = section.clientWidth;
      const sharp = Math.min(window.devicePixelRatio || 1, 2, boards[0].layout.w / width);
      const size = `${boards[0].layout.name} ${width} ${sharp}`;
      if (size !== fitted) {
        const made = [];
        for (const b of boards) made.push(await build(b, width, sharp));
        if (run !== fitting) return; // resized again meanwhile
        fitted = size;
        ratio = sharp;
        boards.forEach((b, i) => Object.assign(b, made[i]));
        keys.forEach((key) => {
          const b = boardOf(key.i);
          const apps = b ? b.keys[key.i - b.layout.first].apps : [];
          apps.forEach((a, n) => { if (key.apps[n]) { a.s = key.apps[n].s; a.v = key.apps[n].v; } });
          key.apps = apps;
        });
      }
      const box = section.getBoundingClientRect();
      const bottom = (node) => (node.getBoundingClientRect().bottom - box.top) * ratio;
      boards.forEach((b) => {
        const { layout } = b;
        b.top = (list.offsetTop + links[layout.first].offsetTop) * ratio;
        // What flies out stays clear of the heading, or of the names in the row above
        const above = layout.first ? Math.max(...links.slice(0, layout.first).map((l) => bottom(l.lastElementChild))) : bottom(section.querySelector(".typed"));
        b.keys.forEach((art) => {
          const room = (b.top + art.homeY - above) / b.unit - 0.08;
          art.apps.forEach((a) => { a.top = Math.max(a.y, a.tall / 2 - room / 1.07); });
        });
      });
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(section.clientHeight * ratio);
      draw();
      await rehearse();
      start();
    }

    // The first time a browser draws an effect it stops to prepare it, which shows as a stutter. So before anyone sees the
    // keys, draw them once with everything going on: pressed, tilted, apps out, a shockwave passing
    let rehearsed = false;
    async function rehearse() {
      if (rehearsed || calm()) return;
      rehearsed = true;
      await heroBuilt;
      canvas.style.opacity = 0.01;
      for (let n = 0; n < 3; n++) {
        await new Promise(requestAnimationFrame);
        const before = keys.map(({ h, tilt, phase, apps }) => ({ h, tilt, phase, out: apps.map((a) => a.s) }));
        const passing = waves;
        keys.forEach((key) => {
          Object.assign(key, { h: -KEY_TRAVEL * 0.57, tilt: 0.02, phase: "slot" });
          key.apps.forEach((a) => { a.s = 0.9; });
        });
        waves = boards.map((board) => ({ board, x: 0, age: 0.3, power: 1 }));
        draw();
        waves = passing;
        keys.forEach((key, i) => {
          const { out, ...rest } = before[i];
          Object.assign(key, rest);
          key.apps.forEach((a, m) => { a.s = out[m] || 0; });
        });
      }
      await new Promise(requestAnimationFrame);
      draw();
      canvas.style.opacity = "";
    }

    // Resolves once the page has run smoothly for a moment, so the drop isn't cut up by whatever else is loading or
    // scrolling into view
    async function steady() {
      let then = performance.now();
      const latest = then + 1500;
      let smooth = 0;
      while (smooth < 140 && then < latest) {
        await new Promise(requestAnimationFrame);
        const now = performance.now();
        smooth = now - then < 45 ? smooth + now - then : 0;
        then = now;
      }
    }

    // The dots a shockwave lights up: a grid on the floor, leaving out the slots
    function floorDots(layout, k) {
      const dots = [];
      const slots = Array.from({ length: layout.count }, (_, n) => (n - (layout.count - 1) / 2) * KEY_PITCH);
      for (let z = -4.2; z < 4; z += KEY_WAVE.grid) {
        for (let x = -7; x < 7; x += KEY_WAVE.grid) {
          if (Math.abs(z) < KEY_SLOT + 0.06 && slots.some((s) => Math.abs(x - s) < KEY_SLOT + 0.06)) continue;
          const p = keyPoint(layout, x, 0, z);
          if (p.x > 0 && p.x < layout.w) dots.push({ x, z, px: p.x * k, py: p.y * k, scale: p.scale });
        }
      }
      return dots;
    }

    /* ----- Physics ----- */
    function wave(key, power) {
      const board = boardOf(key.i);
      if (board) waves.push({ board, from: key.i, x: board.keys[key.i - board.layout.first].x, age: 0, power, passed: new Set([key.i]) });
    }

    function moveKey(key, dt) {
      if (key.phase === "waiting") return;
      if (key.phase === "falling") {
        key.wait -= dt;
        if (key.wait > 0) return;
        key.v -= KEY_DROP.gravity * dt;
        key.h += key.v * dt;
        if (key.h > 0) return;
        const speed = -key.v;
        key.h = 0;
        if (!key.landed) { key.landed = true; wave(key, 0.75); }
        if (speed > 3) key.v = speed * KEY_DROP.bounce;
        else { key.phase = "slot"; key.v = -speed; }
        return;
      }
      // In its slot a key is a spring: firm on the way down, a little springy on the way up
      const goal = key.i === down ? -KEY_TRAVEL : 0;
      key.v += ((goal - key.h) * 1000 - key.v * (goal ? 50 : 27)) * dt;
      key.h += key.v * dt;
      if (goal && !key.thumped && key.h < -KEY_TRAVEL * 0.9) { key.thumped = true; wave(key, 1); }
      if (!goal) key.thumped = false;
      key.spin += (-key.tilt * 300 - key.spin * 8) * dt;
      key.tilt += key.spin * dt;
    }

    function moveApps(key, dt) {
      const open = key.i === down && key.phase === "slot";
      key.open = open ? (key.open || 0) + dt : 0;
      key.apps.forEach((a) => {
        const goal = open && key.open > a.delay + 0.05 ? 1 : 0;
        a.v += ((goal - a.s) * (goal ? 170 : 300) - a.v * (goal ? 15.5 : 33)) * dt;
        a.s += a.v * dt;
      });
    }

    function moveWaves(dt) {
      waves.forEach((w) => {
        w.age += dt;
        const r = w.age * KEY_WAVE.speed;
        // The other keys hop and rock as it goes by
        w.board.keys.forEach((k, n) => {
          const key = keys[w.board.layout.first + n];
          const away = Math.abs(k.x - w.x);
          if (w.passed.has(key.i) || r < away - KEY_SLOT) return;
          w.passed.add(key.i);
          if (key.phase !== "slot" || key.i === down) return;
          const push = w.power / (0.6 + away / KEY_PITCH);
          key.v += 4.6 * push;
          key.spin += Math.sign(k.x - w.x) * 0.72 * push;
        });
      });
      waves = waves.filter((w) => w.age * KEY_WAVE.speed < KEY_WAVE.reach);
    }

    const still = () => !waves.length && keys.every((key) => key.phase === "waiting" || (key.phase === "slot"
      && Math.abs(key.h - (key.i === down ? -KEY_TRAVEL : 0)) < 0.0008 && Math.abs(key.v) < 0.01 && Math.abs(key.tilt) < 0.0003 && Math.abs(key.spin) < 0.006
      && (key.i === down ? !key.apps.length : key.apps.every((a) => Math.abs(a.s) < 0.002 && Math.abs(a.v) < 0.02))));

    // No motion wanted: everything goes straight to where it would end up, and nothing flies
    function settle() {
      waves = [];
      keys.forEach((key) => {
        Object.assign(key, { phase: "slot", landed: true, h: key.i === down ? -KEY_TRAVEL : 0, v: 0, tilt: 0, spin: 0, open: 0 });
        key.apps.forEach((a) => { a.s = 0; a.v = 0; });
      });
    }

    function frame(now) {
      const passed = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      if (calm()) settle();
      else {
        clock += passed;
        // Small fixed-size steps, so it moves the same on every screen, whatever its refresh rate
        const steps = Math.max(1, Math.ceil(passed / 0.004));
        for (let n = 0; n < steps; n++) {
          const dt = passed / steps;
          keys.forEach((key) => { moveKey(key, dt); moveApps(key, dt); });
          moveWaves(dt);
        }
      }
      draw();
      raf = visible && !calm() && !still() ? requestAnimationFrame(frame) : 0;
    }
    function start() {
      if (raf || !boards.length) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }

    /* ----- Drawing ----- */
    function draw() {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
      g.globalCompositeOperation = "source-over";
      g.fillStyle = "#fff";
      g.fillRect(0, 0, canvas.width, canvas.height);
      boards.forEach((b) => { if (b.keys) { g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(b.ground, 0, b.top); } });
      boards.forEach((b) => { if (b.keys) drawBoard(b); });
    }

    function lay(img, x, y, alpha) {
      if (alpha < 0.004) return;
      g.globalAlpha = Math.min(1, alpha);
      g.drawImage(img, x, y);
    }

    function drawBoard(b) {
      const { layout, unit } = b;
      const mine = b.keys.map((art, n) => ({ art, key: keys[layout.first + n] }));
      const at = (x, y) => g.setTransform(1, 0, 0, 1, x, b.top + y);
      mine.forEach(({ key }) => { 
        const t = Math.min(1, Math.max(0, (-key.h / KEY_TRAVEL - 0.22) / 0.7)); // the little dips of a landing or a hop stay white
        key.pink = t * t * (3 - 2 * t);
      });

      // Shadows on the floor, fading as a key lifts off
      g.globalCompositeOperation = "multiply";
      at(0, 0);
      mine.forEach(({ art, key }) => {
        const near = key.phase === "waiting" ? 0 : Math.max(0, 1 - Math.max(0, key.h) / 2.4) ** 2;
        lay(art.shadow, art.left, 0, near * (1 - key.pink));
        lay(art.pressed, art.left, 0, key.pink);
      });
      g.globalCompositeOperation = "source-over";

      waves.forEach((w) => { if (w.board === b) drawWave(w); });

      mine.forEach(({ art, key }) => key.apps.forEach((a) => {
        if (a.s < 0.01) return;
        const s = a.s;
        const size = Math.max(0.05, 0.25 + 0.75 * s);
        const bob = Math.sin(clock * 2.1 + a.phase) * 0.028 * Math.min(1, s);
        const x = art.homeX + a.x * s * unit;
        const y = art.homeY + (0.15 + (a.top - 0.15) * s + bob) * unit;
        const turn = a.turn * s + bob * 0.5;
        const c = Math.cos(turn) * size;
        const d = Math.sin(turn) * size;
        g.setTransform(c, d, -d, c, x, b.top + y);
        g.globalAlpha = Math.min(1, s * 6);
        g.drawImage(a.art, (-a.w / 2) * unit, (-a.h / 2) * unit, a.w * unit, a.h * unit);
      }));

      // Keys, cut off where they go down behind the front edge of their slots
      g.save();
      at(0, 0);
      g.beginPath();
      g.rect(0, -b.top, canvas.width, b.top + b.lip);
      g.clip();
      mine.forEach(({ art, key }, n) => {
        if (key.phase === "waiting" || (key.phase === "falling" && key.wait > 0)) return;
        const p = keyPoint(layout, art.x, 0.3 + key.h, 0);
        const c = Math.cos(key.tilt) * p.scale;
        const s = Math.sin(key.tilt) * p.scale;
        g.setTransform(c, s, -s, c, p.x * b.k, b.top + p.y * b.k);
        const x = art.left - art.homeX;
        const y = -art.homeY;
        lay(art.white, x, y, 1);
        lay(art.pink, x, y, key.pink);
        g.globalCompositeOperation = "multiply";
        if (n > 0) lay(art.fromLeft, x, y, mine[n - 1].key.pink * (1 - key.pink));
        if (n < mine.length - 1) lay(art.fromRight, x, y, mine[n + 1].key.pink * (1 - key.pink));
        g.globalCompositeOperation = "source-over";
      });
      g.restore();
      g.globalAlpha = 1;
    }

    function drawWave(w) {
      const r = w.age * KEY_WAVE.speed;
      const fade = (1 - r / KEY_WAVE.reach) ** 1.3 * w.power;
      const { unit } = w.board;
      g.setTransform(1, 0, 0, 1, 0, w.board.top);
      g.fillStyle = "#ff4fb8";
      w.board.dots.forEach((dot) => {
        const off = Math.abs(Math.hypot(dot.x - w.x, dot.z) - r) / KEY_WAVE.width;
        if (off >= 1) return;
        const lift = (1 - off * off) ** 2;
        g.globalAlpha = Math.min(1, lift * fade);
        g.beginPath();
        g.arc(dot.px, dot.py - lift * fade * 0.12 * unit, (0.014 + 0.036 * lift) * dot.scale * unit, 0, 6.2832);
        g.fill();
      });
      g.globalAlpha = 1;
    }

    /* ----- Pressing ----- */
    function press(i) {
      if (i === down) return;
      down = i;
      links.forEach((link, n) => link.classList.toggle("is-down", n === i));
      if (calm()) title.reset();
      else if (i >= 0 && SITE.services[i].typed) title.type(`I build ${SITE.services[i].typed}`);
      start();
    }

    links.forEach((link, i) => {
      let since = 0;
      const hold = () => {
        held = true;
        if (down === i && since) return;
        since = performance.now();
        press(i);
        sound.play("down", i);
      };
      const release = () => {
        held = false;
        if (since && down === i) sound.play("up", i);
        since = 0;
        press(-1);
      };
      link.addEventListener("pointerenter", hold);
      link.addEventListener("pointerdown", (e) => {
        if (e.pointerType !== "mouse" || !since || performance.now() - since < 120) { hold(); return; }
        // Clicking a key the mouse already holds down: it hops and lands again
        if (!calm()) { keys[i].v += 12; start(); }
        sound.play("down", i);
      });
      link.addEventListener("pointerleave", release); // a lifted finger leaves too
      link.addEventListener("pointercancel", release);
      link.addEventListener("focus", () => { if (link.matches(":focus-visible")) hold(); });
      link.addEventListener("blur", release);
    });

    // Each board's keys drop in once, when it's properly on screen
    function drop(b) {
      // On phones the second row waits for the first
      let wait = Math.max(0, ...keys.map((key) => (key.phase === "falling" && !key.landed ? key.wait + KEY_DROP.apart * 1.5 : 0)));
      for (let i = b.first; i < b.first + b.count; i++) {
        const key = keys[i];
        if (key && key.phase === "waiting") {
          Object.assign(key, { phase: "falling", h: KEY_DROP.height, v: 0, wait });
          wait += KEY_DROP.apart;
        }
      }
      start();
    }

    phone.addEventListener("change", load);
    if ("ResizeObserver" in window) new ResizeObserver(() => fit()).observe(section);
    else window.addEventListener("resize", () => fit());
    if (!("IntersectionObserver" in window)) { visible = true; settle(); load(); sound.load(); return; }

    // The pictures wait until the section is about a screen away
    let loaded = null;
    new IntersectionObserver(([entry], observer) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      loaded = load();
      sound.load();
    }, { rootMargin: "100% 0px" }).observe(section);

    let demo = 0;
    let turn = 0;
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      clearInterval(demo);
      sound.rest(!visible);
      if (!visible) { title.reset(); return; }
      start();
      if (reduceMotion) return;
      demo = setInterval(() => {
        if (held || calm() || document.hidden || !boards.length || keys.some((key) => key.phase !== "slot")) return;
        const i = turn++ % keys.length;
        press(i);
        setTimeout(() => { if (!held && down === i) press(-1); }, KEY_DEMO.hold);
      }, KEY_DEMO.every);
    }).observe(section);

    const dropIn = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      dropIn.unobserve(entry.target);
      const i = links.indexOf(entry.target);
      Promise.resolve(loaded).then(steady).then(() => drop((phone.matches ? KEY_PAIRS : KEY_ROW).find((b) => i >= b.first && i < b.first + b.count)));
    }), { threshold: 0.55 });
    links.forEach((link) => dropIn.observe(link));
  }

  /* ---------- Scalloped sticker shape (journey cards) ---------- */
  function scallopBackground(color) {
    const size = 440;
    const r = 22;
    const step = 40;
    let circles = "";
    for (let p = r; p <= size - r; p += step) {
      circles += `<circle cx="${p}" cy="${r}" r="${r}"/><circle cx="${p}" cy="${size - r}" r="${r}"/>`;
      circles += `<circle cx="${r}" cy="${p}" r="${r}"/><circle cx="${size - r}" cy="${p}" r="${r}"/>`;
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"><g fill="${color}"><rect x="${r}" y="${r}" width="${size - 2 * r}" height="${size - 2 * r}"/>${circles}</g></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }

  function renderSayHi() {
    document.querySelector("[data-say-hi]").style.backgroundImage = scallopBackground("#fff570");
  }

  /* ---------- Journey timeline ---------- */
  // Oldest first: each stage is a scalloped sticker with a dashed arrow to the next,
  // and a black closing card says where it has led.
  const JOURNEY_COLORS = ["#fff570", "#ffade4", "#a3daf5"];
  const JOURNEY_TILTS = [-4, 3, -3, 4];

  function journeyStep(item, i, closing) {
    const step = el("li", closing ? "step step-end" : "step");
    const sticker = el("article", "sticker");
    sticker.style.backgroundImage = scallopBackground(closing ? "#000" : JOURNEY_COLORS[i % JOURNEY_COLORS.length]);
    sticker.style.setProperty("--tilt", `${JOURNEY_TILTS[i % JOURNEY_TILTS.length]}deg`);
    const badge = el("span", "badge", closing ? "✦" : String(i + 1).padStart(2, "0"));
    badge.setAttribute("aria-hidden", "true"); // the list itself already reads out in order
    const details = el("div", "details");
    details.append(el("h3", "", item.title), el("span", "", item.when ? `${item.when} · ${item.sub}` : item.sub));
    sticker.append(badge, el("p", "", `“${item.text}”`), details);
    step.appendChild(sticker);
    return step;
  }

  function renderJourney() {
    const list = document.querySelector("[data-timeline]");
    SITE.journey.forEach((item, i) => list.appendChild(journeyStep(item, i, false)));
    if (SITE.journeyEnd) list.appendChild(journeyStep(SITE.journeyEnd, SITE.journey.length, true));
  }

  // The first time the timeline scrolls into view, the stickers land one after another, oldest first
  function revealJourney() {
    const list = document.querySelector("[data-timeline]");
    const stickers = [...list.querySelectorAll(".sticker")];
    gsap.set(stickers, { opacity: 0, y: 60 });
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      gsap.to(stickers, { opacity: 1, y: 0, duration: 0.6, stagger: 0.12, ease: "back.out(1.6)", clearProps: "opacity,transform" });
    }, { threshold: 0.3 });
    observer.observe(list);
  }

  /* ---------- Starburst + elastic arrow (craft section) ---------- */
  function starPath(points, outer, inner, c) {
    let d = "";
    for (let i = 0; i < points * 2; i++) {
      const rad = i % 2 ? inner : outer;
      const a = (Math.PI * i) / points - Math.PI / 2;
      d += `${i ? "L" : "M"}${(c + rad * Math.cos(a)).toFixed(1)} ${(c + rad * Math.sin(a)).toFixed(1)}`;
    }
    return d + "Z";
  }

  function setupCraft() {
    document.querySelectorAll(".craft .star").forEach((p) => p.setAttribute("d", starPath(14, 200, 172, 214)));
    if (!hasGsap || reduceMotion) return;
    const craft = document.querySelector(".craft");
    const shapes = {
      rest: { line: "M356.53 214L71.47 214", top: "M214 71.47C214 144.74 278.53 214 356.53 214", bottom: "M214 356.53C214 283.26 278.53 214 356.53 214" },
      hover: { line: "M375 214L45 214", top: "M237 71.47C237 144.74 302 214 370 214", bottom: "M237 356.53C237 283.26 302 214 370 214" },
    };
    const morph = (s) => {
      const opts = { duration: 1.5, ease: "elastic.out(1, 0.3)" };
      gsap.to("#line", { ...opts, attr: { d: s.line } });
      gsap.to("#curveTop", { ...opts, attr: { d: s.top } });
      gsap.to("#curveBottom", { ...opts, attr: { d: s.bottom } });
    };
    craft.addEventListener("mouseenter", () => morph(shapes.hover));
    craft.addEventListener("mouseleave", () => morph(shapes.rest));
  }

  /* ---------- Eyes that follow the cursor (craft starburst) ---------- */
  const PUPIL_TRAVEL = 20; // max pupil offset, in SVG units
  const IDLE_GLANCE_MS = 2600;
  const BLINK_MS = 4200;

  function setupEyes() {
    const svg = document.querySelector(".craft-face svg");
    const eyes = [...document.querySelectorAll("[data-eye]")];
    const pupils = eyes.map((eye) => eye.querySelector("[data-pupil]"));
    let lastPointer = 0;
    let frame = 0;

    // Move each pupil toward a screen point, capped so it stays inside the white
    const lookAt = (x, y) => {
      const unit = svg.getBoundingClientRect().width / 428;
      eyes.forEach((eye, i) => {
        const r = eye.querySelector(".sclera").getBoundingClientRect();
        const dx = x - (r.left + r.width / 2);
        const dy = y - (r.top + r.height / 2);
        const dist = Math.hypot(dx, dy) || 1;
        const travel = Math.min(PUPIL_TRAVEL, dist / unit / 6);
        pupils[i].style.transform = `translate(${(dx / dist) * travel}px, ${(dy / dist) * travel}px)`;
      });
    };

    window.addEventListener("pointermove", (e) => {
      lastPointer = Date.now();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => lookAt(e.clientX, e.clientY));
    }, { passive: true });
    window.addEventListener("pointerdown", (e) => { lastPointer = Date.now(); lookAt(e.clientX, e.clientY); }, { passive: true });

    if (reduceMotion) return;
    // With no pointer for a while (phones, keyboard users), glance around on their own
    setInterval(() => {
      if (motionPaused || Date.now() - lastPointer < IDLE_GLANCE_MS) return;
      const r = svg.getBoundingClientRect();
      const angle = Math.random() * Math.PI * 2;
      lookAt(r.left + r.width / 2 + Math.cos(angle) * 400, r.top + r.height / 2 + Math.sin(angle) * 400);
    }, IDLE_GLANCE_MS);
    setInterval(() => {
      if (motionPaused) return;
      eyes.forEach((eye) => eye.classList.add("blink"));
      setTimeout(() => eyes.forEach((eye) => eye.classList.remove("blink")), 160);
    }, BLINK_MS);
  }

  /* ---------- Dot-matrix portrait (About): "Into the eye" ---------- */
  const DOT_PUSH_RADIUS = 90; // px around the cursor that dots react to
  const DOT_PUSH = 16; // max px a dot is pushed outward
  const DOT_INTRO_MS = 1400;
  const DOT_MAX = 0.44; // biggest dot radius, as a share of a cell (0.5 would touch its neighbours)
  // The scroll through the About scene, from 0 (stage just pinned) to 1 (about to let go), is shared out like this:
  // Before that, as the scene scrolls up into view, the stage fades in from nothing, its black background and the
  // portrait together, so the white turns black as the face appears: fully see-through while the scene's top is this
  // share of the screen's height below the top, solid once the stage pins
  const EYE_FADE_IN = 0.7;
  const EYE_GROW = 0.22; // 0 → this: the tilted portrait card grows into a full black screen and straightens
  const EYE_ZOOM = [0.16, 0.8]; // the dive into one dot, until it covers the screen white
  const EYE_LINE = [0.78, 0.9]; // the line fades in over the white; the rest of the scroll holds it
  const EYE_TILT = -3; // degrees the card leans at rest
  const EYE_RADIUS = 32; // the card's corner radius
  const EYE_PULL = 0.03; // picking the dot to dive into: how much each cell away from SITE.about.eye counts against its size
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const smoothstep = (v) => v * v * (3 - 2 * v);

  // Unsharp mask on the brightness grid: pushes each cell away from the average of its 3×3 neighbourhood, so
  // edges (eyes, nose, jaw, hairline) read more clearly in dots. `amount` 0 leaves it as is
  function sharpen(lum, cols, rows, amount) {
    if (!amount) return lum;
    return lum.map((v, i) => {
      const x = i % cols, y = Math.floor(i / cols);
      let sum = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
          sum += lum[ny * cols + nx];
          n += 1;
        }
      }
      return Math.min(1, Math.max(0, v + amount * (v - sum / n)));
    });
  }

  /**
   * Brightness grid (0..1) for the portrait map, cropped to cover a cols×rows grid.
   * `zoom` > 1 crops in around `focus` (0..1 of the map).
   */
  function sampleBrightness(source, cols, rows, zoom = 1, focus = [0.5, 0.5]) {
    const c = document.createElement("canvas");
    c.width = cols;
    c.height = rows;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    const scale = Math.max(cols / source.width, rows / source.height) * zoom;
    const w = source.width * scale;
    const h = source.height * scale;
    // Place the focus point at the grid centre, without exposing empty edges
    const x = Math.min(0, Math.max(cols - w, cols / 2 - focus[0] * w));
    const y = Math.min(0, Math.max(rows - h, rows / 2 - focus[1] * h));
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, x, y, w, h);
    const data = ctx.getImageData(0, 0, cols, rows).data;
    const lum = [];
    for (let i = 0; i < data.length; i += 4) lum.push((0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255);
    // Auto-levels: stretch the 3rd–98th percentile to 0..1 so the face pops
    const sorted = [...lum].sort((a, b) => a - b);
    const lo = sorted[Math.floor(sorted.length * 0.03)];
    const hi = sorted[Math.floor(sorted.length * 0.98)] || 1;
    return lum.map((v) => Math.min(1, Math.max(0, (v - lo) / (hi - lo || 1))));
  }

  function setupDotPortrait() {
    const scene = document.querySelector("[data-eye-scene]");
    const wrap = document.querySelector("[data-dots-wrap]");
    const canvas = wrap.querySelector("[data-dots]");
    const line = document.querySelector("[data-eye-line]");
    const map = SITE.about && SITE.about.map;
    // No portrait map: just the line. The zoom is motion you scroll through, so visitors who asked for less motion
    // get the portrait holding still with the line under it
    if (!map) { wrap.remove(); scene.classList.add("is-still"); return; }
    if (reduceMotion) scene.classList.add("is-still");
    start(mapToCanvas(map));

    // Turns the published brightness map (not the photo itself) into a canvas the sampler can read
    function mapToCanvas({ width, height, gray }) {
      const bytes = Uint8Array.from(atob(gray), (ch) => ch.charCodeAt(0));
      const pixels = new ImageData(width, height);
      bytes.forEach((v, i) => pixels.data.set([v, v, v, 255], i * 4));
      const c = document.createElement("canvas");
      c.width = width;
      c.height = height;
      c.getContext("2d").putImageData(pixels, 0, 0);
      return c;
    }

    function start(source) {
      const ctx = canvas.getContext("2d");
      const still = scene.classList.contains("is-still");
      const stage = scene.querySelector(".eye-stage");
      if (!still) line.style.opacity = 0; // the first draw places it
      // The portrait is sampled once, at the card's 4:5 shape. Dots are kept in cell units from the portrait's
      // centre, so draw() can scale them to whatever size the card is, or dive into one of them
      const cols = SITE.about.columns || 52;
      const rows = Math.round(cols * 5 / 4);
      const lum = sharpen(sampleBrightness(source, cols, rows, SITE.about.zoom || 1, SITE.about.focus || [0.5, 0.5]), cols, rows, SITE.about.sharpen ?? 0.6);
      const dots = [];
      lum.forEach((v, i) => {
        // gamma < 1 lifts mid-tones so eyes, beard and hair edges keep some dots. The biggest dot is a bit under
        // half a cell, so even the brightest neighbours keep a gap instead of merging into a white blob
        const r = Math.pow(v, SITE.about.gamma || 0.8) * (SITE.about.dot || DOT_MAX);
        if (r < 0.06) return; // skip near-black cells: keeps the background clean
        const col = i % cols, row = Math.floor(i / cols);
        dots.push({ x: col + 0.5 - cols / 2, y: row + 0.5 - rows / 2, r, ox: 0, oy: 0, s: 1, row: row / rows });
      });
      // The dot the zoom dives into: a big (bright) one close to SITE.about.eye. Of equally bright ones, the closest
      const eye = SITE.about.eye || [0.31, 0.465];
      const ex = (eye[0] - 0.5) * cols, ey = (eye[1] - 0.5) * rows;
      const score = (d) => d.r - Math.hypot(d.x - ex, d.y - ey) * EYE_PULL;
      const target = dots.reduce((best, d) => (score(d) > score(best) ? d : best));

      let size = { w: 0, h: 0 };
      let stickTop = 0;
      let navGap = 0; // the navbar floats over the top of the stage: the portrait centres in the space below it
      let progress = 0; // how far through the scene the scroll is, 0..1
      let pointer = null;
      let introStart = 0;
      let frame = 0;

      const resize = () => {
        const box = wrap.getBoundingClientRect();
        // Laid out at zero size (e.g. loaded in a hidden frame): there's nothing to draw on yet, and throwing here
        // would stop the rest of the page's setup, intro included. A later resize sizes it.
        if (!box.width || !box.height) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(box.width * dpr);
        canvas.height = Math.round(box.height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        size = { w: box.width, h: box.height };
        stickTop = parseFloat(getComputedStyle(stage).top) || 0;
        navGap = still ? 0 : parseFloat(getComputedStyle(stage).getPropertyValue("--nav")) || 0;
      };

      // 0 while the stage is just pinned, 1 as it's about to scroll away. On the way in it also fades the stage in
      // (scrolling back up fades it out again); after the scene it stays solid
      const measure = () => {
        if (still) return 0;
        const box = scene.getBoundingClientRect();
        wrap.style.opacity = clamp01(1 - (box.top - stickTop) / (innerHeight * EYE_FADE_IN)).toFixed(3);
        return clamp01((stickTop - box.top) / (box.height - stage.offsetHeight || 1));
      };

      const draw = (now) => {
        frame = 0;
        const { w: W, h: H } = size;
        if (!W || !dots.length) return;
        ctx.clearRect(0, 0, W, H);
        const intro = reduceMotion ? 1 : clamp01((now - introStart) / DOT_INTRO_MS);
        let moving = intro < 1;

        // The line fades in (and rises a little) over the white at the end
        if (!still) {
          const shown = smoothstep(clamp01((progress - EYE_LINE[0]) / (EYE_LINE[1] - EYE_LINE[0])));
          line.style.opacity = shown;
          line.style.transform = `translateY(calc(-50% + ${((1 - shown) * 32).toFixed(1)}px))`;
        }
        const zoomed = still ? 0 : clamp01((progress - EYE_ZOOM[0]) / (EYE_ZOOM[1] - EYE_ZOOM[0]));
        // The dot has swallowed the screen: plain white, which runs on into the white panel below
        if (zoomed >= 1) {
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, W, H);
          return;
        }

        // The stage's black background (it fades in with the whole canvas, as the scene scrolls into view)
        if (!still) {
          ctx.fillStyle = "#000";
          ctx.fillRect(0, 0, W, H);
        }

        // The card grows from a tilted 4:5 card, centred below the navbar, into the whole stage (edge by edge, as
        // its middle sits lower than the stage's). Reduced motion: the canvas is the card (CSS)
        const grown = still ? 1 : smoothstep(clamp01(progress / EYE_GROW));
        const cx = W / 2, cy = (H + navGap) / 2;
        const restW = Math.min(420, W * 0.8, (H - navGap) * 0.78 * cols / rows);
        const restH = restW * rows / cols;
        const left = lerp(-restW / 2, -cx, grown), right = lerp(restW / 2, W - cx, grown);
        const top = lerp(-restH / 2, -cy, grown), bottom = lerp(restH / 2, H - cy, grown);
        const tilt = (still ? 0 : lerp(EYE_TILT, 0, grown)) * Math.PI / 180;
        // Cell size: the portrait fills the card at rest, and fits in the stage below the navbar
        const fullCell = Math.min(W / cols, (H - navGap) / rows);
        const cell = lerp(restW / cols, fullCell, grown);
        // The dive is exponential, so each bit of scroll magnifies by the same amount, and stops once the target
        // dot is wide enough to cover the stage's farthest corner. The target slides to the middle on the way in
        const reach = Math.hypot(cx, cy);
        const zoom = Math.pow(Math.max(1, (reach * 1.08) / (target.r * fullCell)), smoothstep(zoomed));
        const centre = 1 - smoothstep(clamp01(zoomed * 1.5));
        const ox = target.x * cell * centre, oy = target.y * cell * centre;
        const scale = cell * zoom;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(tilt);
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(left, top, right - left, bottom - top, still ? 0 : lerp(EYE_RADIUS, 0, grown));
        else ctx.rect(left, top, right - left, bottom - top);
        ctx.fillStyle = "#000";
        ctx.fill();
        ctx.clip();

        // The cursor's swell, in the card's own (tilted) frame. It lets go as the dive starts
        const push = 1 - clamp01(zoomed * 4);
        let px = 0, py = 0;
        if (pointer && push > 0) {
          const dx = pointer.x - cx, dy = pointer.y - cy, cos = Math.cos(-tilt), sin = Math.sin(-tilt);
          px = dx * cos - dy * sin;
          py = dx * sin + dy * cos;
        }

        ctx.fillStyle = "#fff";
        ctx.beginPath();
        for (const d of dots) {
          const x = ox + (d.x - target.x) * scale;
          const y = oy + (d.y - target.y) * scale;
          let tx = 0, ty = 0, ts = 1;
          if (pointer && push > 0) {
            const dx = x - px, dy = y - py;
            const dist = Math.hypot(dx, dy);
            if (dist < DOT_PUSH_RADIUS) {
              const f = Math.pow(1 - dist / DOT_PUSH_RADIUS, 2) * push;
              tx = (dx / (dist || 1)) * f * DOT_PUSH;
              ty = (dy / (dist || 1)) * f * DOT_PUSH;
              ts = 1 + f * 0.6;
            }
          }
          d.ox += (tx - d.ox) * 0.18;
          d.oy += (ty - d.oy) * 0.18;
          d.s += (ts - d.s) * 0.18;
          if (Math.abs(tx - d.ox) > 0.1 || Math.abs(ty - d.oy) > 0.1 || Math.abs(ts - d.s) > 0.01) moving = true;
          else { d.ox = tx; d.oy = ty; d.s = ts; } // snap the last sub-pixel so the loop can stop
          // Intro: dots ripple in from the top
          const grow = clamp01(intro * 1.6 - d.row * 0.6);
          const r = d.r * scale * d.s * (1 - Math.pow(1 - grow, 3));
          if (r <= 0.2) continue;
          const cx = x + d.ox, cy = y + d.oy;
          if (Math.hypot(cx, cy) - r > reach) continue; // off the stage: most of them, deep in the dive
          ctx.moveTo(cx + r, cy);
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.restore();
        if (moving || pointer) kick();
      };
      const kick = () => { if (!frame) frame = requestAnimationFrame(draw); };

      resize();
      progress = measure();
      // Start the ripple-in the first time the portrait scrolls into view
      new IntersectionObserver(([entry], obs) => {
        if (!entry.isIntersecting) return;
        introStart = performance.now();
        kick();
        obs.disconnect();
      }, { threshold: 0.25 }).observe(wrap);

      // Scrolling drives the grow and the dive. Off screen the progress sits at 0 or 1, so nothing redraws
      if (!still) {
        window.addEventListener("scroll", () => {
          const next = measure(); // also sets the stage's fade-in
          if (next !== progress) { progress = next; kick(); }
        }, { passive: true });
      }

      canvas.addEventListener("pointermove", (e) => {
        const r = canvas.getBoundingClientRect();
        pointer = { x: e.clientX - r.left, y: e.clientY - r.top };
        kick();
      });
      canvas.addEventListener("pointerleave", () => { pointer = null; kick(); });

      let resizeTimer = 0;
      window.addEventListener("resize", () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => { resize(); progress = measure(); introStart = performance.now() - DOT_INTRO_MS; kick(); }, 150);
      });
    }
  }

  /* ---------- "Always building" ring shake ---------- */
  function setupShake() {
    if (!hasGsap || reduceMotion) return;
    const target = document.querySelector(".since");
    setInterval(() => {
      if (motionPaused) return;
      gsap.timeline().to(target, { x: 20, duration: 0.1 }).to(target, { x: -20, duration: 0.1 })
        .to(target, { x: 20, duration: 0.1 }).to(target, { x: -20, duration: 0.1 })
        .to(target, { x: 20, duration: 0.1 }).to(target, { x: 0, duration: 0.1 });
    }, SHAKE_INTERVAL_MS);
  }

  /* ---------- Smooth scroll + anchor links ---------- */
  let lenis = null;
  function setupScroll() {
    if (typeof Lenis !== "undefined" && !reduceMotion) {
      lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
      const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
      requestAnimationFrame(raf);
    }
    document.querySelectorAll('a[href^="#"]').forEach((a) => {
      a.addEventListener("click", (e) => {
        const target = document.querySelector(a.getAttribute("href"));
        if (!target) return;
        e.preventDefault();
        closeMenu();
        if (lenis) lenis.scrollTo(target, { offset: NAV_OFFSET });
        else window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY + NAV_OFFSET });
      });
    });
  }

  /* ---------- Menu dropdown ---------- */
  const menuBtn = document.querySelector(".menu-btn");
  const menuList = document.getElementById("menu-list");
  function closeMenu() {
    menuList.classList.remove("active");
    menuBtn.setAttribute("aria-expanded", "false");
  }
  function setupMenu() {
    menuBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const open = !menuList.classList.contains("active");
      menuList.classList.toggle("active", open);
      menuBtn.setAttribute("aria-expanded", String(open));
    });
    document.addEventListener("click", (e) => { if (!menuList.contains(e.target)) closeMenu(); });
  }

  /* ---------- Copy to clipboard ---------- */
  function toast(message) {
    const label = document.querySelector(".copy-label");
    label.textContent = message;
    label.classList.add("show");
    setTimeout(() => label.classList.remove("show"), 2000);
  }
  function setupCopy() {
    document.querySelectorAll("[data-copy]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(btn.dataset.copy);
          toast("Copied to clipboard");
        } catch {
          toast(`Couldn’t copy — it’s ${btn.dataset.copy}`);
        }
      });
    });
  }

  /* ---------- Contact sheet ---------- */
  /** @param {Record<string, string>} fields */
  async function sendToEndpoint(fields) {
    const body = new FormData();
    Object.entries(fields).forEach(([name, value]) => body.append(name, value));
    const res = await fetch(SITE.formEndpoint, { method: "POST", body, headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error(`Form service responded ${res.status}`);
  }

  /* ---------- Circular reveal on "Let's Talk" buttons ---------- */
  // A fill circle grows from where the pointer enters and shrinks toward where it leaves.
  function setupButtonReveal() {
    const add = (trigger, target) => {
      const fill = el("span", "reveal");
      fill.setAttribute("aria-hidden", "true");
      target.appendChild(fill);
      const setOrigin = (e) => {
        const box = target.getBoundingClientRect();
        target.style.setProperty("--x", `${e.clientX - box.left}px`);
        target.style.setProperty("--y", `${e.clientY - box.top}px`);
      };
      trigger.addEventListener("pointerenter", setOrigin);
      trigger.addEventListener("pointerleave", setOrigin);
      // Keyboard focus reveals from the centre
      trigger.addEventListener("focus", () => { target.style.setProperty("--x", "50%"); target.style.setProperty("--y", "50%"); });
    };
    document.querySelectorAll(".contact-pill, .contact-arrow").forEach((t) => add(t, t));
    document.querySelectorAll(".talk-sticker").forEach((b) => add(b, b.querySelector(".talk-core")));
  }

  /* ---------- Ink-drop open / close for the contact sheet ---------- */
  const INK_OPEN_S = 0.75;
  const INK_CLOSE_S = 0.5;

  /** Wrap each word of a heading or line of text in a span once, keeping inner elements (like the serif "Let's") whole. */
  function splitHeadlineWords(h2) {
    if (h2.dataset.split) return [...h2.querySelectorAll(".word")];
    const words = [];
    [...h2.childNodes].forEach((node) => {
      if (node.nodeType === Node.ELEMENT_NODE) {
        if (node.tagName === "BR") return; // line breaks stay as they are
        node.classList.add("word");
        words.push(node);
        return;
      }
      const frag = document.createDocumentFragment();
      node.textContent.split(/(\s+)/).forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
        const span = el("span", "word", part);
        words.push(span);
        frag.appendChild(span);
      });
      node.replaceWith(frag);
    });
    h2.dataset.split = "1";
    return words;
  }

  /** Circle clip (in sheet coordinates) centred on `origin`, big enough to cover the whole sheet. */
  function inkCircle(sheet, origin) {
    const s = sheet.getBoundingClientRect();
    const o = origin.getBoundingClientRect();
    const x = o.left + o.width / 2 - s.left;
    const y = o.top + o.height / 2 - s.top;
    const r = Math.max(...[[0, 0], [s.width, 0], [0, s.height], [s.width, s.height]].map(([cx, cy]) => Math.hypot(cx - x, cy - y)));
    return { from: `circle(0px at ${x}px ${y}px)`, to: `circle(${Math.ceil(r)}px at ${x}px ${y}px)` };
  }

  /** @param {Element[]} parts elements that slide up one after another once the ink lands */
  function inkOpen(layer, sheet, origin, parts) {
    const words = splitHeadlineWords(sheet.querySelector("h2"));
    const closeBtn = sheet.querySelector(".close-btn");
    const circle = inkCircle(sheet, origin);
    gsap.killTweensOf([layer, sheet, closeBtn, ...words, ...parts]);
    // Fade the blur veil via --veil, not the layer's opacity: opacity on the parent would switch the blur off mid-fade
    return gsap.timeline()
      .fromTo(layer, { "--veil": 0 }, { "--veil": 1, duration: 0.35, ease: "power1.out" }, 0)
      .fromTo(sheet, { clipPath: circle.from }, { clipPath: circle.to, duration: INK_OPEN_S, ease: "power3.inOut", clearProps: "clipPath" }, 0)
      .fromTo(words, { yPercent: 120, rotate: 10, opacity: 0 }, { yPercent: 0, rotate: 0, opacity: 1, duration: 0.6, stagger: 0.08, ease: "back.out(1.8)" }, INK_OPEN_S * 0.45)
      .fromTo(parts, { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, stagger: 0.07, ease: "power3.out" }, INK_OPEN_S * 0.6)
      .fromTo(closeBtn, { scale: 0, rotate: -180 }, { scale: 1, rotate: 0, duration: 0.6, ease: "back.out(2.2)" }, INK_OPEN_S * 0.7);
  }

  function inkClose(layer, sheet, origin, done) {
    const circle = inkCircle(sheet, origin);
    gsap.killTweensOf([layer, sheet]);
    gsap.timeline({ onComplete: done })
      .fromTo(sheet, { clipPath: circle.to }, { clipPath: circle.from, duration: INK_CLOSE_S, ease: "power3.in" }, 0)
      .to(layer, { "--veil": 0, duration: 0.3, ease: "power1.in" }, INK_CLOSE_S - 0.25)
      .set(sheet, { clearProps: "clipPath" })
      .set(layer, { "--veil": 1 });
  }

  /* ---------- Envelope open / close for the contact form ---------- */
  // The form itself plays the letter: shrunk to tuck inside the envelope, then lifted out and grown into place.
  function envelopeFit(layer, sheet) {
    const back = layer.querySelector(".env-back");
    const scale = Math.min((back.offsetWidth * 0.84) / sheet.offsetWidth, (back.offsetHeight * 0.8) / sheet.offsetHeight);
    const letterH = sheet.offsetHeight * scale;
    const half = back.offsetHeight / 2;
    // On short screens the lifted letter would reach under the navbar: rest the envelope lower so it fits
    const room = layer.clientHeight / 2 - parseFloat(getComputedStyle(layer).paddingTop);
    const drop = Math.max(0, half + 6 + letterH - room);
    return {
      scale,
      drop,
      inY: drop - half + 14 + letterH / 2, // tucked in, its top just below the envelope's top edge
      outY: drop - half - letterH / 2 - 6, // lifted clear, resting just above the envelope
      env: [...layer.querySelectorAll(".env")],
      front: layer.querySelector(".env-front"),
      flap: layer.querySelector(".env-flap"),
    };
  }

  /** @param {Element[]} parts elements that slide up one after another once the letter is out */
  function envelopeOpen(layer, sheet, parts) {
    const { scale, drop, inY, outY, env, front, flap } = envelopeFit(layer, sheet);
    const words = splitHeadlineWords(sheet.querySelector("h2"));
    const closeBtn = sheet.querySelector(".close-btn");
    gsap.killTweensOf([layer, sheet, ...env, ...words, ...parts, closeBtn]);
    gsap.set(env, { opacity: 1, y: -innerHeight, rotation: -8 });
    gsap.set(front, { zIndex: 3 });
    gsap.set(flap, { rotationX: 0, zIndex: 4, transformPerspective: 900 });
    gsap.set(sheet, { scale, y: inY, opacity: 0 });
    return gsap.timeline()
      .fromTo(layer, { "--veil": 0 }, { "--veil": 1, duration: 0.3, ease: "power1.out" }, 0)
      .to(env, { y: drop, rotation: 0, duration: 0.55, ease: "back.out(1.4)" }, 0) // drops in
      .set(sheet, { opacity: 1 }, 0.5) // inside, hidden by the front pocket and the closed flap
      .to(flap, { rotationX: 180, duration: 0.4, ease: "power2.inOut" }, 0.6) // flap swings open…
      .set(flap, { zIndex: 1 }, 0.8) // …and past halfway falls behind the letter
      .to(sheet, { y: outY, duration: 0.4, ease: "power2.out" }, 0.95) // the letter slides up out
      .set(front, { zIndex: 1 }, 1.3) // now clear of the pocket: the envelope falls behind the growing letter
      .to(env, { y: innerHeight * 0.75, rotation: 10, duration: 0.55, ease: "power2.in" }, 1.3) // envelope drops away
      .to(sheet, { y: 0, scale: 1, duration: 0.6, ease: "power3.out" }, 1.3) // letter grows into place
      .fromTo(words, { yPercent: 120, rotate: 10, opacity: 0 }, { yPercent: 0, rotate: 0, opacity: 1, duration: 0.5, stagger: 0.06, ease: "back.out(1.8)" }, 1.55)
      .fromTo(parts, { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, stagger: 0.06, ease: "power3.out" }, 1.6)
      .fromTo(closeBtn, { scale: 0, rotate: -180 }, { scale: 1, rotate: 0, duration: 0.5, ease: "back.out(2.2)" }, 1.7)
      .set(sheet, { clearProps: "transform,opacity" })
      .set(env, { opacity: 0 });
  }

  function envelopeClose(layer, sheet, done) {
    const { scale, drop, inY, outY, env, front, flap } = envelopeFit(layer, sheet);
    gsap.killTweensOf([layer, sheet, ...env]);
    gsap.set(env, { opacity: 1, y: innerHeight * 0.75, rotation: 10 });
    gsap.set(front, { zIndex: 1 });
    gsap.set(flap, { rotationX: 180, zIndex: 1, transformPerspective: 900 });
    return gsap.timeline({ onComplete: done })
      .to(sheet, { y: outY, scale, duration: 0.45, ease: "power3.inOut" }, 0) // the letter shrinks…
      .to(env, { y: drop, rotation: 0, duration: 0.45, ease: "power3.out" }, 0) // …as the envelope rises behind it
      .set(front, { zIndex: 3 }, 0.45) // the pocket comes in front again…
      .to(sheet, { y: inY, duration: 0.25, ease: "power2.in" }, 0.45) // …as the letter tucks in
      .to(flap, { rotationX: 0, duration: 0.3, ease: "power2.inOut" }, 0.65) // flap closes…
      .set(flap, { zIndex: 4 }, 0.8) // …over the letter
      .set(sheet, { opacity: 0 }, 0.95)
      .to(env, { y: -innerHeight, rotation: -12, duration: 0.45, ease: "power3.in" }, 0.95) // and off it flies
      .to(layer, { "--veil": 0, duration: 0.3, ease: "power1.in" }, 1.1)
      .set(sheet, { clearProps: "transform,opacity" })
      .set(env, { opacity: 0 })
      .set(layer, { "--veil": 1 });
  }

  /* ---------- Contact chat ---------- */
  // The contact form as a chat: it asks for a name, a message and an email, one at a time.
  // Its lines come from SITE.chat; answers only ever go in as text, never as HTML.
  const CHAT_STEPS = [
    { key: "name", line: "hello", label: "Your name", hint: "Type your name", type: "text", autocomplete: "name" },
    { key: "message", line: "message", label: "Your message", hint: "Type your message", multiline: true },
    { key: "email", line: "email", label: "Your email", hint: "you@example.com", type: "email", autocomplete: "email" },
  ];
  const CHAT_START_MS = 1700; // the first question waits for the envelope to deliver the chat
  const CHAT_BOX_MAX_PX = 160;

  /** How long "typing" shows before a line lands: a little longer for longer lines. */
  const typingMs = (text) => Math.min(350 + text.length * 8, 1000);

  function setupChat(sheet) {
    const log = sheet.querySelector("[data-chat-log]");
    const bar = sheet.querySelector("[data-chat-form]");
    const line = bar.querySelector("[data-chat-line]");
    const box = bar.querySelector("[data-chat-box]");
    const done = sheet.querySelector("[data-chat-done]");
    const sendBtn = done.querySelector("[data-chat-send]");
    const restartBtn = done.querySelector("[data-chat-restart]");
    let answers = {};
    let step = -1; // -1: not started; CHAT_STEPS.length: everything answered
    let pending = null; // a line on its way (waiting or "typing")
    let opened = false; // the email app was opened at least once

    const fill = (text) => text.replace(/\{(\w+)\}/g, (match, key) => (key === "email" ? SITE.email : answers[key] || match));
    const field = () => (CHAT_STEPS[step] && CHAT_STEPS[step].multiline ? box : line);
    const scrollDown = () => log.scrollTo({ top: log.scrollHeight, behavior: reduceMotion ? "auto" : "smooth" });
    const grow = () => {
      box.style.height = "";
      if (box.scrollHeight > box.clientHeight) box.style.height = `${Math.min(box.scrollHeight, CHAT_BOX_MAX_PX)}px`;
    };

    function bubble(text, who) {
      const b = el("p", `bubble ${who}`);
      b.append(el("span", "sr-only", who === "me" ? "You: " : "Vaibhav: "), text);
      log.append(b);
      scrollDown();
    }

    /** Vaibhav "types" for a moment, then the line lands; `then` runs once it's shown. */
    function say(key, { delay = 0, then } = {}) {
      if (pending) pending.land();
      const text = fill(SITE.chat[key]);
      const reply = { timer: 0, dots: null };
      reply.cancel = () => {
        clearTimeout(reply.timer);
        if (reply.dots) reply.dots.remove();
        if (pending === reply) pending = null;
      };
      reply.land = () => {
        reply.cancel();
        bubble(text, "bot");
        if (then) then();
      };
      const type = () => {
        if (reduceMotion) { reply.land(); return; }
        reply.dots = el("p", "bubble bot typing");
        reply.dots.setAttribute("aria-hidden", "true");
        reply.dots.append(el("span"), el("span"), el("span"));
        log.append(reply.dots);
        scrollDown();
        reply.timer = setTimeout(reply.land, typingMs(text));
      };
      pending = reply;
      if (delay) reply.timer = setTimeout(type, delay);
      else type();
    }

    /** Switch the answer field to suit question `i` (one line, or a box for the message), then ask it. */
    function ask(i, delay = 0) {
      const s = CHAT_STEPS[i];
      const hadFocus = document.activeElement === line || document.activeElement === box;
      step = i;
      line.hidden = Boolean(s.multiline);
      box.hidden = !s.multiline;
      if (!s.multiline) {
        line.type = s.type;
        line.setAttribute("autocomplete", s.autocomplete);
        line.setAttribute("inputmode", s.type === "email" ? "email" : "text");
      }
      const f = field();
      f.setAttribute("aria-label", s.label);
      f.placeholder = s.hint;
      f.value = "";
      if (hadFocus) f.focus({ preventScroll: true });
      say(s.line, { delay });
    }

    function answer(e) {
      e.preventDefault();
      if (step < 0 || step >= CHAT_STEPS.length) return;
      const s = CHAT_STEPS[step];
      const f = field();
      const value = s.multiline ? f.value.trim() : f.value.trim().replace(/\s+/g, " ");
      if (!value) { f.focus({ preventScroll: true }); return; }
      const valid = s.type !== "email" || line.checkValidity();
      if (pending) pending.land(); // answered before the question finished "typing": show the question first
      bubble(value, "me");
      f.value = "";
      grow();
      if (!valid) { say("badEmail"); return; }
      answers = { ...answers, [s.key]: value };
      if (step + 1 < CHAT_STEPS.length) ask(step + 1);
      else finish();
    }

    // All answered: once the last line lands, the answer bar turns into Send and Start over
    function finish() {
      step = CHAT_STEPS.length;
      say("ready", {
        then: () => {
          const hadFocus = bar.contains(document.activeElement);
          bar.hidden = true;
          done.hidden = false;
          scrollDown();
          if (hadFocus) sendBtn.focus({ preventScroll: true });
        },
      });
    }

    async function send() {
      const { name, message, email } = answers;
      if (!SITE.formEndpoint) {
        const subject = encodeURIComponent(`Hello from ${name}`);
        const body = encodeURIComponent(`${message}\n\n— ${name} (${email})`);
        window.location.href = `mailto:${SITE.email}?subject=${subject}&body=${body}`;
        if (!opened) say("opened");
        opened = true;
        return;
      }
      sendBtn.disabled = true;
      sendBtn.firstChild.textContent = "Sending… ";
      try {
        await sendToEndpoint({ name, email, message });
        sendBtn.hidden = true;
        restartBtn.focus({ preventScroll: true });
        say("sent");
      } catch {
        say("failed");
      } finally {
        sendBtn.disabled = false;
        sendBtn.firstChild.textContent = "Send ";
      }
    }

    function restart() {
      if (pending) pending.cancel();
      log.replaceChildren();
      answers = {};
      opened = false;
      sendBtn.hidden = false;
      done.hidden = true;
      bar.hidden = false;
      ask(0);
      line.focus({ preventScroll: true });
    }

    bar.addEventListener("submit", answer);
    box.addEventListener("input", grow);
    // In the message box, Enter sends and Shift+Enter starts a new line
    box.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) answer(e);
    });
    // Pressing the arrow mustn't pull focus out of the field (on phones that would drop the keyboard)
    bar.querySelector(".chat-send").addEventListener("mousedown", (e) => e.preventDefault());
    sendBtn.addEventListener("click", send);
    restartBtn.addEventListener("click", restart);

    return {
      /** Starts the conversation on the first open; later opens carry on where it left off. */
      start: (delay) => { if (step < 0) ask(0, delay); },
      /** Where focus goes when the chat opens. */
      focusTarget: () => {
        if (done.hidden) return field();
        return sendBtn.hidden ? restartBtn : sendBtn;
      },
    };
  }

  function setupContact() {
    const layer = document.querySelector("[data-contact]");
    const sheet = layer.querySelector(".contact-sheet");
    const chat = setupChat(sheet);
    const animate = hasGsap && !reduceMotion;
    let opener = null;
    let closing = false;
    let anim = null; // the envelope animation in flight
    const open = (e) => {
      if (!layer.hidden && !closing) return; // already open: don't replay the envelope
      opener = e.currentTarget;
      closing = false;
      if (anim) anim.kill(); // reopened mid-close: that close must not finish and hide the chat
      layer.hidden = false;
      if (lenis) lenis.stop();
      document.body.style.overflow = "hidden";
      if (animate) anim = envelopeOpen(layer, sheet, [...sheet.querySelectorAll(".chat-avatar, .chat-who p, .chat-log, .chat-bar:not([hidden]), .chat-done:not([hidden])")]);
      else if (hasGsap) gsap.fromTo(sheet, { opacity: 0 }, { opacity: 1, duration: 0.2, clearProps: "opacity" }); // reduced motion: a quick fade
      chat.start(animate ? CHAT_START_MS : 0);
      // On touch screens, focusing a field would pop the keyboard over the opening chat
      const touch = window.matchMedia("(pointer: coarse)").matches;
      (touch ? sheet.querySelector(".close-btn") : chat.focusTarget()).focus({ preventScroll: true });
    };
    const finishClose = () => {
      anim = null;
      layer.hidden = true;
      closing = false;
      if (lenis) lenis.start();
      document.body.style.overflow = "";
      if (opener) opener.focus({ preventScroll: true });
    };
    const close = () => {
      if (layer.hidden || closing) return;
      if (!animate) { finishClose(); return; }
      closing = true;
      // Closed before it finished opening: rewind the opening, so the letter goes back the way it came
      if (anim && anim.isActive()) anim.eventCallback("onReverseComplete", finishClose).timeScale(1.6).reverse();
      else anim = envelopeClose(layer, sheet, finishClose);
    };
    document.querySelectorAll("[data-open-contact]").forEach((b) => b.addEventListener("click", open));
    document.querySelectorAll("[data-close-contact]").forEach((b) => b.addEventListener("click", close));
    layer.addEventListener("click", (e) => { if (e.target === layer) close(); });
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (!layer.hidden) close();
      closeMenu();
    });
  }

  /* ---------- Project detail sheet ---------- */
  const SHEET_COLORS = ["#0088cc", "#ffade4", "#25a750", "#fff570", "#ab6349", "#ffa970"];

  /** Screenshots that scroll sideways, or the dotted initial when a project has none. */
  function projectMedia(p) {
    const media = el("div", "ps-media");
    if (!p.gallery || !p.gallery.length) {
      const letter = el("span", "ps-initial", p.name[0]);
      letter.setAttribute("aria-hidden", "true");
      media.appendChild(letter);
      return media;
    }
    const gallery = el("div", "ps-gallery");
    gallery.tabIndex = 0;
    gallery.setAttribute("aria-label", `${p.name} screenshots, scroll sideways`);
    p.gallery.forEach((shot, i) => {
      const f = framedShot(shot, `${p.name} screenshot ${i + 1}`);
      if (shot.wide) f.classList.add("frame-wide");
      gallery.appendChild(f);
    });
    media.appendChild(gallery);
    return media;
  }

  /** Fill the sheet with one project's details; returns the parts to stagger in. */
  function renderProjectBody(body, index) {
    const p = SITE.projects[index];
    const total = String(SITE.projects.length).padStart(2, "0");
    body.replaceChildren();

    const top = el("div", "ps-top");
    top.append(el("span", "ps-chip", p.platform), el("span", "ps-count", `${String(index + 1).padStart(2, "0")} / ${total}`));

    // The words get their own column, which scrolls if a project has a lot to say
    const info = el("div", "ps-info");
    const title = el("h2", "", p.name);
    title.id = "project-title";
    const tagline = el("p", "ps-tagline", p.tagline);
    const links = el("div", "ps-links");
    if (p.live) links.appendChild(Object.assign(externalLink(p.liveLabel || "Visit live", p.live), { className: "ps-btn ps-btn-dark" }));
    if (p.source) links.appendChild(Object.assign(externalLink("Source code", p.source), { className: "ps-btn" }));
    info.append(title, tagline, links);
    const parts = [tagline, links];

    const details = el("div", "ps-details");
    if (p.summary) details.appendChild(el("p", "ps-summary", p.summary));
    if (p.features && p.features.length) {
      const list = el("ul", "ps-features");
      p.features.forEach((f) => list.appendChild(el("li", "", f)));
      details.appendChild(list);
    }
    if (details.childElementCount) { info.appendChild(details); parts.push(details); }

    const stack = el("div", "ps-stack");
    stack.appendChild(el("span", "ps-stack-label", "Built with"));
    p.stack.split(" · ").forEach((t) => stack.appendChild(el("span", "ps-chip", t)));
    info.appendChild(stack);

    const foot = el("div", "ps-foot");
    const next = (index + 1) % SITE.projects.length;
    const nextBtn = el("button", "ps-next", `Next project: ${SITE.projects[next].name} →`);
    nextBtn.type = "button";
    nextBtn.dataset.nextProject = String(next);
    foot.appendChild(nextBtn);

    const media = projectMedia(p);
    body.append(top, info, media, foot);
    return [...parts, stack, media, foot];
  }

  function setupProjectSheet() {
    const layer = document.querySelector("[data-project-layer]");
    // A stale cached index.html (right after a deploy) won't have the sheet; don't take the rest of the page down
    if (!layer) return;
    const sheet = layer.querySelector(".project-sheet");
    const body = sheet.querySelector("[data-project-body]");
    const closeBtn = sheet.querySelector("[data-close-project]");
    const animate = hasGsap && !reduceMotion;
    let opener = null;
    let closing = false;

    const show = (index) => {
      sheet.style.setProperty("--sheet", SHEET_COLORS[index % SHEET_COLORS.length]);
      return renderProjectBody(body, index);
    };
    const open = (btn) => {
      opener = btn;
      closing = false;
      const parts = show(Number(btn.dataset.openProject));
      layer.hidden = false;
      if (lenis) lenis.stop();
      document.body.style.overflow = "hidden";
      if (animate) inkOpen(layer, sheet, opener, parts);
      closeBtn.focus({ preventScroll: true });
    };
    const finishClose = () => {
      layer.hidden = true;
      closing = false;
      if (lenis) lenis.start();
      document.body.style.overflow = "";
      if (opener) opener.focus({ preventScroll: true });
    };
    const close = () => {
      if (layer.hidden || closing) return;
      const target = opener && opener.getBoundingClientRect().width ? opener : closeBtn;
      if (!animate) { finishClose(); return; }
      closing = true;
      inkClose(layer, sheet, target, finishClose);
    };

    document.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-open-project]");
      if (btn) { open(btn); return; }
      const nextBtn = e.target.closest("[data-next-project]");
      if (!nextBtn) return;
      const parts = show(Number(nextBtn.dataset.nextProject));
      if (animate) gsap.fromTo([body.querySelector("h2"), ...parts], { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, stagger: 0.05, ease: "power3.out" });
      sheet.querySelector("[data-next-project]").focus({ preventScroll: true });
    });
    closeBtn.addEventListener("click", close);
    layer.addEventListener("click", (e) => { if (e.target === layer) close(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !layer.hidden) close(); });
  }

  /* ---------- Social links strip: keep a keyboard-focused link on screen ---------- */
  function setupBigLinks() {
    const strip = document.querySelector(".big-links");
    if (!strip) return;
    // The strip pauses while it holds focus (CSS); jump both copies of the loop so the word sits at the left
    strip.addEventListener("focusin", (e) => {
      const link = e.target.closest(".big-link");
      if (!link) return;
      const sets = [...strip.querySelectorAll(".marquee-set")];
      const progress = Math.max(0, (link.offsetLeft - sets[0].offsetLeft - 32) / sets[0].offsetWidth);
      sets.forEach((set) => set.getAnimations().forEach((anim) => { anim.currentTime = progress * anim.effect.getTiming().duration; }));
    });
  }

  /* ---------- Open source index: a preview card trails the pointer ---------- */
  // With a mouse, hovering a repo row shows its screenshot (data-preview) or its name in big type (data-preview-text)
  // on a tilted card in the row's colour that follows the pointer, flipping to the pointer's left near the right edge.
  // Tabbing to a row parks the card just past its name. Touch screens skip it: there's no pointer to follow.
  // With motion paused or reduced, the card moves without easing
  function setupOssPreview() {
    const box = document.querySelector(".oss");
    const preview = document.querySelector("[data-oss-preview]");
    if (!box || !preview || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const card = preview.firstElementChild;
    const list = box.querySelector(".oss-list");
    const rows = [...list.querySelectorAll(".oss-row")];
    // Each row's picture is made once, so moving between rows never waits on an image
    const faces = new Map(rows.map((row) => {
      if (!row.dataset.preview) return [row, el("span", "oss-preview-text", row.dataset.previewText || "")];
      const img = new Image();
      img.src = row.dataset.preview;
      img.alt = "";
      img.decoding = "async";
      return [row, img];
    }));
    const smooth = hasGsap && !reduceMotion;
    const toX = smooth ? gsap.quickTo(preview, "x", { duration: 0.45, ease: "power3" }) : null;
    const toY = smooth ? gsap.quickTo(preview, "y", { duration: 0.45, ease: "power3" }) : null;
    let current = null;
    // jump: place the card straight there (when it first appears), instead of easing over from its last spot
    const moveTo = (clientX, clientY, jump) => {
      const r = box.getBoundingClientRect();
      const x = clientX - r.left, y = clientY - r.top;
      preview.classList.toggle("is-flip", x > box.clientWidth - 380);
      if (!smooth) { preview.style.transform = `translate(${x}px, ${y}px)`; return; }
      if (jump || motionPaused) { toX(x, x); toY(y, y); } else { toX(x); toY(y); }
    };
    const show = (row) => {
      if (row === current) return;
      current = row;
      preview.dataset.kind = row.dataset.previewKind || "text";
      preview.style.setProperty("--c", row.style.getPropertyValue("--c"));
      card.style.setProperty("--tilt", `${rows.indexOf(row) % 2 ? 5 : -5}deg`);
      card.replaceChildren(faces.get(row));
      preview.classList.add("is-on");
    };
    const hide = () => { current = null; preview.classList.remove("is-on"); };
    list.addEventListener("pointermove", (e) => {
      const row = e.target.closest(".oss-row");
      if (!row) return;
      const appearing = !current;
      show(row);
      moveTo(e.clientX, e.clientY, appearing);
    });
    list.addEventListener("pointerleave", hide);
    list.addEventListener("focusin", (e) => {
      const row = e.target.closest(".oss-row");
      if (!row || !row.matches(":focus-visible")) return; // a mouse click focuses too; the pointer already leads then
      const appearing = !current;
      show(row);
      const name = row.querySelector(".oss-name").getBoundingClientRect();
      moveTo(name.right + 24, name.top + name.height / 2, appearing);
    });
    list.addEventListener("focusout", (e) => { if (!list.contains(e.relatedTarget)) hide(); });
    // Scrolling slides the rows out from under a still pointer, so the card waits for the pointer to move again
    window.addEventListener("scroll", () => { if (current && !list.contains(document.activeElement)) hide(); }, { passive: true });
  }

  /* ---------- Pause / play all motion ---------- */
  function setupMotionToggle() {
    const btn = document.querySelector("[data-motion-toggle]");
    if (reduceMotion) { btn.remove(); return; }
    const apply = (paused) => {
      motionPaused = paused;
      document.body.classList.toggle("motion-paused", paused);
      btn.setAttribute("aria-pressed", String(paused));
      btn.textContent = paused ? "Play motion" : "Pause motion";
    };
    apply(readStore(MOTION_KEY) === "1");
    btn.addEventListener("click", () => {
      apply(!motionPaused);
      writeStore(MOTION_KEY, motionPaused ? "1" : "0");
    });
  }

  /* ---------- Looping background music (opt-in) ---------- */
  const MUSIC_KEY = "vs-music"; // "on" once the visitor chooses music, "off" once they turn it off

  function setupMusic() {
    const audio = document.querySelector("[data-music]");
    const btn = document.querySelector("[data-music-toggle]");
    const label = btn.querySelector("[data-music-label]");
    if (!SITE.music || !SITE.music.src) return;

    audio.volume = SITE.music.volume ?? 0.35;
    const sync = () => {
      const playing = !audio.paused;
      btn.setAttribute("aria-pressed", String(playing));
      btn.classList.toggle("playing", playing);
      document.body.classList.toggle("music-on", playing); // the Work section's record spins faster while music plays
      label.textContent = playing ? "Music on" : "Play music";
    };
    audio.addEventListener("play", sync);
    audio.addEventListener("pause", sync);
    // Only reveal the button once the file is known to exist and be playable
    audio.addEventListener("loadedmetadata", () => { btn.hidden = false; }, { once: true });
    audio.addEventListener("error", () => { btn.hidden = true; }, { once: true });
    audio.src = SITE.music.src;

    const play = () => audio.play().catch(() => { /* blocked or unavailable: stay silent, button still works */ });

    btn.addEventListener("click", () => {
      if (audio.paused) { writeStore(MUSIC_KEY, "on"); play(); }
      else { writeStore(MUSIC_KEY, "off"); audio.pause(); }
    });

    // Music is opt-in: it only plays from the ♪ button. A visitor who turned it on before gets it back
    // on their first click / tap / key (browsers block sound until a user gesture).
    if (readStore(MUSIC_KEY) !== "on") return;
    const resumeOnFirstGesture = (e) => {
      if (btn.contains(e.target)) return; // the button handles itself
      if (audio.paused) play();
    };
    document.addEventListener("pointerdown", resumeOnFirstGesture, { once: true, capture: true });
    document.addEventListener("keydown", resumeOnFirstGesture, { once: true, capture: true });
  }

  /* ---------- Phones: Pause motion and Play music move into the menu ---------- */
  // Floating in the bottom corners they covered the page on small screens, so there they become menu items.
  // The buttons themselves move (not copies), so their labels and state stay in one place.
  function setupPhoneControls() {
    const phone = window.matchMedia("(max-width: 720px)");
    const buttons = [...document.querySelectorAll("[data-motion-toggle], [data-music-toggle]")];
    if (!buttons.length) return;
    const homes = buttons.map((btn) => ({ btn, parent: btn.parentNode, next: btn.nextSibling }));
    const slot = el("li", "menu-controls");
    const place = () => {
      if (phone.matches) {
        slot.append(...buttons);
        menuList.append(slot);
        return;
      }
      homes.forEach(({ btn, parent, next }) => parent.insertBefore(btn, next));
      slot.remove();
    };
    place();
    phone.addEventListener("change", place);
  }

  function setupWorkFilter() {
    document.querySelector("[data-clear-filter]").addEventListener("click", () => filterWork(null));
  }

  /* ---------- Intro (every page load): a dot swarm spells the name, then settles into the hero's ---------- */
  const INTRO_ROWS = 14; // dots across the height of a capital letter
  const INTRO_WIDTH = 0.86; // the spelled-out name spans this share of the screen width…
  const INTRO_MAX_WIDTH = 1100; // …up to this many px
  const INTRO_FONT_WAIT_MS = 800; // longest we wait for the name's font before drawing anyway
  const TAU = Math.PI * 2;
  const lerp = (a, b, t) => a + (b - a) * t;

  /**
   * Dot positions that spell the name, in its element's own px (0,0 = its top-left corner).
   * Each letter is drawn where the browser placed it, so kerning, letter-spacing and line breaks match.
   */
  function sampleNameDots(textEl, scale) {
    const node = textEl.firstChild;
    const box = textEl.getBoundingClientRect();
    const cs = getComputedStyle(textEl);
    const size = parseFloat(cs.fontSize) * scale;
    const pad = Math.ceil(size * 0.2);
    const c = document.createElement("canvas");
    c.width = Math.ceil(box.width * scale) + pad * 2;
    c.height = Math.ceil(box.height * scale) + pad * 2;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${size}px ${cs.fontFamily}`;
    const m = ctx.measureText(node.data);
    const ascent = m.fontBoundingBoxAscent ?? size * 0.8;
    const range = document.createRange();
    for (let i = 0; i < node.length; i++) {
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const r = range.getBoundingClientRect(); // its top is the font's ascent above the baseline, whatever the line height
      ctx.fillText(node.data[i], pad + (r.left - box.left) * scale, pad + (r.top - box.top) * scale + ascent);
    }
    const step = Math.max(3, (size * 0.72) / INTRO_ROWS); // a capital is ~0.72em tall
    const alpha = ctx.getImageData(0, 0, c.width, c.height).data;
    const points = [];
    for (let y = step / 2; y < c.height; y += step) {
      for (let x = step / 2; x < c.width; x += step) {
        if (alpha[(Math.floor(y) * c.width + Math.floor(x)) * 4 + 3] > 128) points.push({ x: (x - pad) / scale, y: (y - pad) / scale });
      }
    }
    return { points, width: box.width, height: box.height, radius: (step * 0.42) / scale };
  }

  /** Gives each dot a far-off start, a curved path in, and a delay so the letters fill in left to right. */
  function scatterDots(points, width, toScreen) {
    const far = Math.hypot(innerWidth, innerHeight) * 0.6;
    return points.map((p) => {
      const end = toScreen(p);
      const angle = Math.random() * TAU;
      const reach = far * (0.8 + Math.random() * 0.5);
      const start = { x: innerWidth / 2 + Math.cos(angle) * reach, y: innerHeight / 2 + Math.sin(angle) * reach };
      const bend = (Math.random() - 0.5) * 0.8;
      const ctrl = { x: (start.x + end.x) / 2 - (end.y - start.y) * bend, y: (start.y + end.y) / 2 + (end.x - start.x) * bend };
      return { u: p, start, ctrl, end, delay: (p.x / width) * 0.35 + Math.random() * 0.15 };
    });
  }

  /** Draws the swarm on `canvas` and returns the timeline (~2.6s), so a tap can speed it up. */
  /** @param {() => void} onReveal runs as the curtain starts lifting off the page */
  function playIntro(canvas, curtain, name, done, onReveal) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(innerWidth * dpr);
    canvas.height = Math.round(innerHeight * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#fff";
    const scale = Math.min(innerWidth * INTRO_WIDTH, INTRO_MAX_WIDTH) / name.getBoundingClientRect().width;
    const { points, width, height, radius } = sampleNameDots(name, scale);
    const center = { x: innerWidth / 2, y: innerHeight / 2 };
    const dots = scatterDots(points, width, (p) => ({ x: center.x + (p.x - width / 2) * scale, y: center.y + (p.y - height / 2) * scale }));
    const state = { form: 0, shine: -0.3, fly: 0 };
    let target = center;

    const draw = () => {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      ctx.beginPath();
      const k = Math.pow(scale, 1 - state.fly); // from the size on the curtain to the hero's
      const cx = lerp(center.x, target.x, state.fly);
      const cy = lerp(center.y, target.y, state.fly);
      for (const d of dots) {
        const glow = 1 + 0.45 * Math.exp(-(((d.u.x / width - state.shine) / 0.08) ** 2)); // the shimmer sweep
        let x = cx + (d.u.x - width / 2) * k;
        let y = cy + (d.u.y - height / 2) * k;
        let r = Math.max(0.6, radius * k) * glow;
        if (state.form < 1) {
          const t = 1 - (1 - Math.min(1, Math.max(0, (state.form - d.delay) / 0.5))) ** 3; // ease-out per dot
          const s = 1 - t;
          x = s * s * d.start.x + 2 * s * t * d.ctrl.x + t * t * d.end.x;
          y = s * s * d.start.y + 2 * s * t * d.ctrl.y + t * t * d.end.y;
          r *= 0.25 + 0.75 * t;
        }
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, TAU);
      }
      ctx.fill();
    };

    // Swarm in → shimmer → settle into the hero while the curtain wipes away → solid name fades in
    return gsap.timeline({ onUpdate: draw, onComplete: done })
      .to(state, { form: 1, duration: 1, ease: "none" })
      .to(state, { shine: 1.3, duration: 0.45, ease: "power1.inOut" }, "-=0.1")
      .add(() => { const b = name.getBoundingClientRect(); target = { x: b.left + b.width / 2, y: b.top + b.height / 2 }; })
      .to(state, { fly: 1, duration: 0.85, ease: "power3.inOut" })
      .fromTo(curtain, { clipPath: "inset(0% 0% 0% 0%)" }, { clipPath: "inset(0% 0% 100% 0%)", duration: 0.8, ease: "power3.inOut" }, "<")
      .add(onReveal, "<")
      .to(canvas, { opacity: 0, duration: 0.3 }, "-=0.05") // counted from the end of the flight, not from the reveal call above
      .to(name, { opacity: 1, duration: 0.3 }, "<");
  }

  function runIntro() {
    const curtain = document.querySelector(".intro");
    const name = document.querySelector(".hero-name");
    // Plays on every page load, except for visitors who asked for less motion
    if (!hasGsap || reduceMotion || readStore(MOTION_KEY) === "1" || !name) { curtain.remove(); heroIsBuilt(); return; }
    document.body.classList.add("is-loading");
    if (lenis) lenis.stop();
    gsap.set(name, { opacity: 0 });

    const canvas = el("canvas", "intro-dots");
    canvas.setAttribute("aria-hidden", "true");
    document.body.appendChild(canvas);
    const heroBuild = prepareHeroBuild(); // the hero waits behind the curtain, empty but for the name
    let tl = null;
    let skipped = false;
    const skip = () => { skipped = true; if (tl) tl.timeScale(4); }; // any click, tap or key fast-forwards it
    const reveal = () => heroBuild.play(skipped);
    const finish = () => {
      canvas.remove();
      curtain.remove();
      gsap.set(name, { clearProps: "opacity" });
      document.body.classList.remove("is-loading");
      if (lenis) lenis.start();
      window.removeEventListener("pointerdown", skip);
      window.removeEventListener("keydown", skip);
      reveal(); // only does anything if the intro ended before the curtain lifted
    };
    window.addEventListener("pointerdown", skip);
    window.addEventListener("keydown", skip);

    // The dots copy the name's letters, so wait (briefly) for its font, and for the pieces the posters are built from
    const cs = getComputedStyle(name);
    const fontReady = document.fonts ? document.fonts.load(`${cs.fontWeight} 32px ${cs.fontFamily}`) : Promise.resolve();
    Promise.race([Promise.all([fontReady, heroBuild.ready]), new Promise((r) => setTimeout(r, INTRO_FONT_WAIT_MS))])
      .then(() => { tl = playIntro(canvas, curtain, name, finish, reveal); })
      .catch(finish);
  }

  /* ---------- Hero build: after the intro, small pieces circle in the air and lock together into the posters ---------- */
  const PIECES = {
    seconds: 2.5,
    columns: 11, // each poster is cut into this many columns and rows of squares, and each square into two triangles
    rows: 15,
    phoneColumns: 9,
    phoneRows: 13,
    maxPixels: 8e6, // of the canvas they're drawn on
    slowFrameMs: 40, // if frames take longer than this, the posters just fade in instead
  };

  // Each piece knows its place on its poster (a corner aP, its middle aC), its bit of the picture (aUV), and four random
  // numbers (aR) for its path; the last says when it flies in. uT runs from 0 (nothing) to 1 (posters whole)
  const PIECES_VERTEX = `
    attribute vec2 aP, aUV, aC; attribute vec4 aR;
    uniform vec2 uSize; uniform vec4 uCloud; uniform float uT;
    varying vec2 vUV; varying float vLight, vFlash;
    vec3 turn(vec3 p, vec3 axis, float a) { float c = cos(a), s = sin(a); return p * c + cross(axis, p) * s + axis * dot(axis, p) * (1. - c); }
    void main() {
      float p = clamp((uT - .2 - aR.w * .4) / .4, 0., 1.);
      float home = 1. - pow(1. - pow(p, 1.8), 2.2);
      float away = 1. - home;
      float a = aR.x * 6.283 + uT * 2.6 + away * 1.2;
      float r = uCloud.z * (.45 + .55 * aR.y);
      vec3 cloud = vec3(uCloud.x + cos(a) * r, uCloud.y + (aR.z - .5) * uCloud.w + sin(a) * uCloud.w * .12, sin(a) * r * .6);
      vec3 axis = normalize(aR.xyz - .5 + .001);
      float spin = away * (5. + aR.z * 8. + uT * 3.);
      float grow = smoothstep(0., .16, uT - aR.y * .08);
      vec3 q = mix(cloud, vec3(aC, 0.), home) + turn(vec3(aP - aC, 0.), axis, spin) * mix(grow, 1., home);
      vec3 facing = turn(vec3(0., 0., 1.), axis, spin);
      q.xy = uCloud.xy + (q.xy - uCloud.xy) / (1. - q.z / 1500.);
      vLight = mix(.55 + .6 * abs(facing.z + .25 * facing.y), 1., smoothstep(.8, 1., home));
      vFlash = .6 * exp(-pow((p - .84) / .05, 2.));
      vUV = aUV;
      gl_Position = vec4(q.x / uSize.x * 2. - 1., 1. - q.y / uSize.y * 2., -q.z / 3000., 1.);
    }`;
  const PIECES_FRAGMENT = `
    precision mediump float;
    uniform sampler2D uArt; varying vec2 vUV; varying float vLight, vFlash;
    void main() { gl_FragColor = vec4(mix(texture2D(uArt, vUV).rgb * vLight, vec3(1.), vFlash), 1.); }`;

  /** The posters drawn side by side on one canvas. An SVG used as a picture can't see the page's fonts, so the words are drawn on after. */
  async function drawPosterSheet(svgs, width, height) {
    const sheet = el("canvas");
    sheet.width = width * svgs.length;
    sheet.height = height;
    const ctx = sheet.getContext("2d");
    const pictures = await Promise.all(svgs.map((svg) => {
      const copy = svg.cloneNode(true);
      copy.querySelectorAll("text").forEach((t) => t.remove());
      copy.setAttribute("width", width);
      copy.setAttribute("height", height);
      const img = new Image();
      img.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
      return img.decode().then(() => img);
    }));
    pictures.forEach((img, i) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(i * width, 0, width, height);
      ctx.clip();
      ctx.drawImage(img, i * width, 0, width, height);
      ctx.translate(i * width, 0);
      ctx.scale(width / 500, height / 700);
      svgs[i].querySelectorAll("text").forEach((t) => {
        const cs = getComputedStyle(t);
        ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        ctx.letterSpacing = cs.letterSpacing;
        ctx.fillStyle = t.getAttribute("fill");
        ctx.fillText(t.textContent, Number(t.getAttribute("x")), Number(t.getAttribute("y")));
      });
      ctx.restore();
    });
    return sheet;
  }

  /** Cuts the posters (boxes in the hero's px) into triangles that share their corners, so they close up without gaps. */
  function cutPosters(boxes, total, cols, rows) {
    const data = [];
    const nudge = (i, n) => (i + (i > 0 && i < n ? (Math.random() - 0.5) * 0.75 : 0)) / n;
    boxes.forEach((box) => {
      const corners = range((rows + 1) * (cols + 1)).map((n) => [nudge(n % (cols + 1), cols), nudge(Math.floor(n / (cols + 1)), rows)]);
      for (let n = 0; n < rows * cols; n++) {
        const first = n + Math.floor(n / cols);
        const [a, b, c, d] = [first, first + 1, first + cols + 1, first + cols + 2].map((k) => corners[k]);
        (Math.random() < 0.5 ? [[a, b, c], [b, d, c]] : [[a, b, d], [a, d, c]]).forEach((piece) => {
          const x = (piece[0][0] + piece[1][0] + piece[2][0]) / 3;
          const y = (piece[0][1] + piece[1][1] + piece[2][1]) / 3;
          // Posters fill in left to right, each from the bottom up
          const turn = (box.order / Math.max(1, boxes.length - 1)) * 0.5 + (1 - y) * 0.28 + Math.random() * 0.22;
          const luck = [Math.random(), Math.random(), Math.random(), turn];
          piece.forEach(([u, v]) => data.push(box.x + u * box.w, box.y + v * box.h, (box.index + u) / total, v, box.x + x * box.w, box.y + y * box.h, ...luck));
        });
      }
    });
    return new Float32Array(data);
  }

  /** Gets the pieces ready behind the curtain. Resolves to null where they can't be drawn. */
  async function preparePieces(hero) {
    const svgs = [...hero.querySelectorAll(".poster svg")];
    if (!svgs.length) return null;
    const canvas = el("canvas", "hero-pieces");
    canvas.setAttribute("aria-hidden", "true");
    const gl = canvas.getContext("webgl", { antialias: true, failIfMajorPerformanceCaveat: true });
    if (!gl) return null;
    await Promise.all(["800 66px Archivo", "900 620px 'Archivo Expanded'"].map((font) => document.fonts.load(font)));

    const phone = innerWidth <= 720;
    const width = hero.offsetWidth;
    const height = hero.offsetHeight;
    const home = hero.getBoundingClientRect();
    const boxes = svgs.map((svg, index) => {
      const r = svg.getBoundingClientRect();
      return { index, x: r.left - home.left, y: r.top - home.top, w: r.width, h: r.height };
    }).filter((box) => box.x < width).map((box, order) => ({ ...box, order })); // the rest wait off screen in the swipe row
    const scale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(PIECES.maxPixels / (width * height)));
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const sheetScale = Math.min(scale, gl.getParameter(gl.MAX_TEXTURE_SIZE) / (boxes[0].w * svgs.length + svgs.length));
    const sheet = await drawPosterSheet(svgs, Math.round(boxes[0].w * sheetScale), Math.round(boxes[0].h * sheetScale));
    const data = cutPosters(boxes, svgs.length, phone ? PIECES.phoneColumns : PIECES.columns, phone ? PIECES.phoneRows : PIECES.rows);

    const program = gl.createProgram();
    [[gl.VERTEX_SHADER, PIECES_VERTEX], [gl.FRAGMENT_SHADER, PIECES_FRAGMENT]].forEach(([type, source]) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    [["aP", 2, 0], ["aUV", 2, 2], ["aC", 2, 4], ["aR", 4, 6]].forEach(([name, size, offset]) => {
      const at = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, 40, offset * 4);
    });
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
    [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]
      .forEach(([key, value]) => gl.texParameteri(gl.TEXTURE_2D, key, value));
    gl.enable(gl.DEPTH_TEST);
    gl.viewport(0, 0, canvas.width, canvas.height);
    // They circle in front of where the posters will hang: middle x and y, reach across, reach up and down
    const top = Math.min(...boxes.map((b) => b.y));
    const bottom = Math.max(...boxes.map((b) => b.y + b.h));
    gl.uniform2f(gl.getUniformLocation(program, "uSize"), width, height);
    gl.uniform4f(gl.getUniformLocation(program, "uCloud"), width / 2, (top + bottom) / 2, width * 0.5, (bottom - top) * 0.85);
    const time = gl.getUniformLocation(program, "uT");
    const draw = (t) => {
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform1f(time, t);
      gl.drawArrays(gl.TRIANGLES, 0, data.length / 10);
    };
    draw(0); // the first draw is the slow one, so it happens behind the curtain
    return {
      canvas,
      draw,
      fits: () => hero.offsetWidth === width && hero.offsetHeight === height && !gl.isContextLost(),
      remove() {
        canvas.remove();
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      },
    };
  }

  /** Hides what sits round the hero's name while the intro plays; play() then builds it. */
  function prepareHeroBuild() {
    const hero = document.querySelector(".hero");
    const list = hero.querySelector(".hero-posters");
    const words = hero.querySelectorAll(".hero-role, .hero-nav");
    gsap.set([list, words], { opacity: 0 });
    let pieces = null;
    let started = false;
    const ready = preparePieces(hero).then((made) => {
      if (made && started) made.remove(); // too late: the hero is already there
      else pieces = made;
    }).catch(() => {});

    function play(fast) {
      if (started) return;
      started = true;
      const box = hero.getBoundingClientRect();
      // Reloaded further down the page: nobody would see the build, so just show the hero
      if (box.bottom < 0 || box.top > innerHeight) {
        gsap.set([list, words], { clearProps: "opacity" });
        if (pieces) pieces.remove();
        heroIsBuilt();
        return;
      }
      if (pieces && !pieces.fits()) { pieces.remove(); pieces = null; } // the window changed size since
      const speedUp = () => tl.timeScale(4); // a click, tap, key or scroll fast-forwards it
      const hurry = ["pointerdown", "keydown", "scroll"];
      const tl = gsap.timeline({
        onComplete: () => {
          if (pieces) pieces.remove();
          hero.classList.remove("is-building");
          gsap.set([list, words], { clearProps: "opacity,transform" });
          hurry.forEach((type) => window.removeEventListener(type, speedUp));
          waveName(); // shows that the name can move
          heroIsBuilt();
        },
      });
      let wordsAt = 0.35;
      if (pieces) {
        hero.classList.add("is-building");
        hero.prepend(pieces.canvas);
        const state = { t: 0 };
        let frames = 0;
        let since = 0;
        const step = () => {
          pieces.draw(state.t);
          if (++frames === 4) since = performance.now();
          if (frames === 16 && performance.now() - since > PIECES.slowFrameMs * 12) tl.seek("whole");
        };
        tl.to(state, { t: 1, duration: PIECES.seconds, ease: "none", onUpdate: step })
          .addLabel("whole")
          .to(list, { opacity: 1, duration: 0.35, ease: "none" }); // same picture, so all that fades in is the shadows
        wordsAt = PIECES.seconds * 0.55; // once the cloud has thinned out
      } else {
        tl.fromTo(list, { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.7, ease: "power3.out" }, 0.25);
        tl.to({}, { duration: 0.4 }); // the name can only do its wave once the curtain is gone
      }
      // Only a fade: sliding them as well makes the browser stop to prepare that, right in the middle of the build
      tl.to(words, { opacity: 1, duration: 0.6, ease: "power2.out", stagger: 0.08 }, wordsAt);
      if (fast) tl.timeScale(3);
      hurry.forEach((type) => window.addEventListener(type, speedUp, { passive: true }));
    }
    return { ready, play };
  }

  /* ---------- Toolkit cursors: they crowd round Let's Talk ---------- */
  // Three carry a tool from SITE.tools, in the site's colours. The rest borrow those, plus Figma's magenta and a brown.
  const TOOL_CURSORS = [
    { tool: "React", color: "#e95935" },
    { tool: "TypeScript", color: "#0088cc" },
    { tool: "Figma", color: "#25a750" },
  ];
  const CURSOR_COLORS = TOOL_CURSORS.map((c) => c.color).concat("#d747a7", "#ab6349");
  const CURSOR_PATH = "M2 2V19L6 15L9 22L11.5 21L8.5 14.2H14Z"; // a classic pointer, tip at (2, 2)
  const SWARM_SIZE = 11;
  const SWARM_SIZE_PHONE = 7;

  /** A pointer with a name tag, like a teammate's cursor in a design tool. Its (0, 0) is the arrow's tip. */
  function toolCursor(color, label) {
    const cursor = el("span", "tool-cursor");
    cursor.style.setProperty("--c", color);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "tool-cursor-arrow");
    svg.setAttribute("viewBox", "0 0 24 24");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", CURSOR_PATH);
    svg.appendChild(path);
    cursor.appendChild(svg);
    if (label) cursor.appendChild(el("span", "tool-cursor-label", label));
    return cursor;
  }

  // The first time Let's Talk in the craft section is fully on screen, the cursors crowd round it, pointing at it
  function setupCtaSwarm() {
    const craft = document.querySelector(".craft");
    const btn = craft && craft.querySelector(".contact-btn");
    if (!btn || !hasGsap || reduceMotion) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || motionPaused) return;
      observer.disconnect();
      swarmTo(craft, btn);
    }, { threshold: 1, rootMargin: "0px 0px -12% 0px" });
    observer.observe(btn);
  }

  function swarmTo(section, target) {
    const box = section.getBoundingClientRect();
    const t = target.getBoundingClientRect();
    const cx = t.left + t.width / 2 - box.left;
    const cy = t.top + t.height / 2 - box.top;
    const count = innerWidth <= 720 ? SWARM_SIZE_PHONE : SWARM_SIZE;
    const layer = el("div", "cursor-layer");
    layer.setAttribute("aria-hidden", "true");
    section.appendChild(layer);
    const cursors = [];
    const tl = gsap.timeline({ onComplete: () => layer.remove() });
    for (let i = 0; i < count; i++) {
      // Round the right side, under the button and up the left, clear of the words above it.
      // The named ones are spread round the ring so their tags don't collide.
      const a = lerp(-0.2, 1.2, i / (count - 1)) * Math.PI;
      const rx = t.width / 2 + 30 + (i % 2) * 18;
      const ry = t.height / 2 + 22 + (i % 3) * 10;
      const named = i % 3 === 0 ? TOOL_CURSORS[i / 3] : null;
      const cursor = named ? toolCursor(named.color, named.tool) : toolCursor(CURSOR_COLORS[i % CURSOR_COLORS.length], "");
      if (Math.cos(a) < -0.3) cursor.classList.add("tag-left"); // left of the button: the tag goes on the outer side
      layer.appendChild(cursor);
      cursors.push(cursor);
      gsap.set(cursor.querySelector(".tool-cursor-arrow"), { rotate: (a * 180) / Math.PI - 45 }); // tip faces the button
      tl.fromTo(cursor,
        { x: cx + Math.cos(a) * box.width * 0.7, y: cy + Math.sin(a) * box.height * 0.9, opacity: 0 },
        { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry, opacity: 1, duration: 0.9, ease: "power3.out" }, i * 0.06);
    }
    tl.to(cursors, { y: "+=5", duration: 0.45, yoyo: true, repeat: 3, ease: "sine.inOut", stagger: { each: 0.05, from: "random" } })
      .to(cursors, { opacity: 0, scale: 0.6, duration: 0.4, stagger: 0.04 }, "+=0.4");
  }

  renderPosters();
  setupHero();
  setupNameStretch();
  setupPosterExit();
  renderWork();
  renderMarquees();
  renderServices();
  setupKeys();
  renderJourney();
  renderSayHi();
  setupCraft();
  setupMenu();
  setupScroll();
  setupCopy();
  setupContact();
  setupProjectSheet();
  setupButtonReveal();
  setupWorkFilter();
  setupBigLinks();
  setupMotionToggle();
  setupOssPreview();
  setupMusic();
  setupPhoneControls();
  setupEyes();
  setupDotPortrait();
  runIntro();
  setupCtaSwarm();
  setupShake();
  if (hasGsap && !reduceMotion && !motionPaused) revealJourney();
})();
