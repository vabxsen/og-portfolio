/* global SITE, ART, gsap, Lenis */
(() => {
  const SHAKE_INTERVAL_MS = 4000;
  const NAV_OFFSET = -90;
  const MOTION_KEY = "vs-motion-paused";
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hasGsap = typeof window.gsap !== "undefined";
  let motionPaused = false;

  /** How much bigger everything is on a big screen: 1 up to 1760 x 1100 (see html in style.css) */
  const grown = () => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
  const PAGE_WIDTH = 1760; // the content's width before it grows: --page in style.css

  // localStorage can throw (private mode, blocked storage); treat that as "nothing stored"
  function readStore(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function writeStore(key, value) {
    try { localStorage.setItem(key, value); } catch { /* storage unavailable: setting just won't persist */ }
  }

  // The edit page's preview (admin/): /?draft shows the unpublished changes kept in this browser, and nobody else's
  const DRAFT_KEY = "vs-admin-preview";
  const draft = new URLSearchParams(location.search).has("draft") && readStore(DRAFT_KEY);
  if (draft) Object.assign(SITE, JSON.parse(draft));
  SITE.projects = SITE.projects.filter((p) => !p.hidden);

  /** @param {string} tag @param {string} [className] @param {string} [text] */
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  /** Runs something heavy but invisible once the page has nothing better to do. */
  const whenIdle = (run) => { if ("requestIdleCallback" in window) requestIdleCallback(run, { timeout: 3000 }); else setTimeout(run, 200); };

  /** Calls `change(true)` shortly before `node` scrolls into view and `change(false)` once it has gone. */
  function whileNear(node, change) {
    if (!("IntersectionObserver" in window)) { change(true); return; }
    new IntersectionObserver((entries) => change(entries[entries.length - 1].isIntersecting), { rootMargin: "200px 0px" }).observe(node);
  }

  /** @param {{ live?: string, source?: string }} project */
  const primaryUrl = (project) => project.live || project.source;

  function openProjectButton(label, index, className) {
    const btn = el("button", className, label);
    btn.type = "button";
    btn.dataset.openProject = String(index);
    return btn;
  }

  /* ---------- Hero: five projects as posters ---------- */
  function posterText(className, y, fill, text) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", "text");
    Object.entries({ class: className, x: 30, y, fill }).forEach(([name, value]) => node.setAttribute(name, value));
    node.textContent = text;
    return node;
  }

  /** @param {"logo" | "paper"} [part] only the project's logo, or only what is around it */
  function posterDrawing(index, part) {
    const p = SITE.projects[index];
    const look = ART.poster(p, index);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 500 700");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = `<rect width="500" height="700" fill="${look.bg}"/>${look.draw()}`;
    const logo = svg.lastElementChild;
    if (part === "logo") { svg.replaceChildren(logo); return svg; }
    if (part === "paper") logo.remove();
    const name = posterText("poster-name", look.y, look.ink, p.name);
    if (look.size) name.style.fontSize = `${look.size}px`;
    svg.append(name, posterText("poster-tagline", look.y + 42, look.ink2 || look.ink, p.tagline));
    return svg;
  }

  function renderPosters() {
    const list = document.querySelector("[data-posters]");
    SITE.posters.forEach((project) => {
      const index = SITE.projects.findIndex((p) => p.name === project);
      if (index < 0) return; // a misspelt name, or a hidden project: leave that poster out
      const p = SITE.projects[index];
      const btn = openProjectButton("", index, "poster");
      btn.setAttribute("aria-label", `${p.name}: ${p.tagline} Open project`);
      btn.appendChild(posterDrawing(index));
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

  /* ---------- Hero: the letters of the name roll over ---------- */
  // A letter under the cursor rolls up to a pink copy of itself, and rolls back once the cursor has moved on
  const NAME_ROLL = { hold: 300, apart: 85 }; // ms: how long a letter stays pink, and the gap between letters when they all go
  let heroIsBuilt = () => {};
  const heroBuilt = new Promise((resolve) => { heroIsBuilt = resolve; }); // heavy work further down the page waits for this
  let rollName = () => {}; // rolls every letter once, left to right

  function setupNameRoll() {
    const hero = document.querySelector(".hero");
    const name = hero.querySelector(".hero-name");
    if (reduceMotion) return;
    // The heading itself stays as it is. While letters roll, a copy made of separate letters stands in for it
    const copy = el("span", "name-live");
    copy.setAttribute("aria-hidden", "true");
    let letters = []; // empty while the real heading shows
    let size = 0;
    let at = null; // where the cursor was last, from the heading's corner
    let over = null; // the letter under it
    let settling = 0;

    function goLive() {
      if (letters.length) return true;
      if (motionPaused || document.body.classList.contains("is-loading")) return false;
      const text = name.firstChild;
      const box = name.getBoundingClientRect();
      size = parseFloat(getComputedStyle(name).fontSize);
      const range = document.createRange();
      [...text.data].forEach((char, i) => {
        if (!char.trim()) return;
        range.setStart(text, i);
        range.setEnd(text, i + 1);
        const r = range.getBoundingClientRect();
        const left = r.left - box.left;
        const top = r.top - box.top;
        const node = el("i");
        node.style.left = `${left}px`;
        node.style.top = `${top}px`;
        const roll = el("span", "", char);
        roll.dataset.char = char; // the pink one (style.css)
        node.append(roll);
        letters.push({ node, left, right: left + r.width, top, bottom: top + size, up: false, timer: 0 });
      });
      copy.replaceChildren(...letters.map((l) => l.node));
      name.append(copy);
      name.classList.add("is-live");
      // Put the copy exactly over the heading. (Measuring also lets the first letter roll, where it would have jumped)
      range.selectNodeContents(letters[0].node);
      const off = letters[0].top - (range.getBoundingClientRect().top - box.top);
      letters.forEach((l) => { l.node.style.top = `${l.top + off}px`; });
      settle();
      return true;
    }

    function rest() {
      clearTimeout(settling);
      letters.forEach((l) => clearTimeout(l.timer));
      letters = [];
      over = null;
      copy.remove();
      name.classList.remove("is-live");
    }
    function settle() { // back to the real heading, once the last letter has rolled back
      clearTimeout(settling);
      settling = setTimeout(() => { if (!letters.some((l) => l.up)) rest(); }, 900);
    }

    function turn(l, up) {
      l.up = up;
      l.node.classList.toggle("is-up", up);
      if (!up) settle();
    }
    function rollUp(l) { clearTimeout(l.timer); turn(l, true); }
    function rollBack(l) { clearTimeout(l.timer); l.timer = setTimeout(() => turn(l, false), NAME_ROLL.hold); }

    const letterAt = (x, y) => letters.find((l) => x >= l.left && x < l.right && y > l.top && y < l.bottom) || null;
    function leave() {
      if (over) rollBack(over);
      over = null;
    }

    hero.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      if (motionPaused) { if (letters.length) rest(); return; }
      const box = name.getBoundingClientRect();
      const to = { x: e.clientX - box.left, y: e.clientY - box.top };
      const from = at || to;
      at = to;
      const passed = Math.max(from.x, to.x) > 0 && Math.min(from.x, to.x) < box.width && Math.max(from.y, to.y) > 0 && Math.min(from.y, to.y) < box.height;
      if (!passed || !goLive()) { leave(); return; }
      // A fast cursor skips letters, so look all the way along its path
      const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / (size * 0.15));
      for (let n = 1; n < steps; n++) {
        const l = letterAt(from.x + ((to.x - from.x) * n) / steps, from.y + ((to.y - from.y) * n) / steps);
        if (l && l !== over) { rollUp(l); rollBack(l); }
      }
      const now = letterAt(to.x, to.y);
      if (now === over) return;
      leave();
      over = now;
      if (now) rollUp(now);
    });
    hero.addEventListener("pointerleave", () => { at = null; leave(); });
    rollName = () => {
      if (!goLive()) return;
      letters.forEach((l, i) => {
        if (l === over) return;
        clearTimeout(l.timer);
        l.timer = setTimeout(() => { rollUp(l); rollBack(l); }, i * NAME_ROLL.apart);
      });
    };
    name.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") rollName(); }); // a tap rolls them all
    window.addEventListener("resize", () => { if (letters.length) rest(); });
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

  /* ---------- Work: a shelf of 3D app icons (filterable by the What I Build keys) ---------- */
  // Every project is a chunky icon lying in one endless row. The picked one stands in the middle; the arrows, a drag or
  // a swipe slide the next one in, and it jumps up to face you while the last lies down. The cursor nudges the others.
  // Drawn live with WebGL. Without WebGL the same buttons show the icons flat, all at once.

  const SHELF = {
    start: "Gecko AI", // the project standing up when the page opens
    size: 0.86, thick: 0.24, // half an icon's width and depth; the picked one grows
    // `span`: how zoomed in it is for the width, `rows`: how much of the floor fits in the height, `middle`: where its middle is
    lens: {
      from: [0, 8.6, 9.4], at: [0, 0.35, -0.35],
      wide: { span: 0.858, rows: 0.359, middle: 0.62 }, phone: { span: 1.8, rows: 0.44, middle: 0.55 },
    },
    picked: { x: 0, y: 1.9, z: 0.85, grow: 1.8 },
    row: { first: 3, gap: 2.25 }, // how far the nearest lie from the middle, and how far apart the rest are
    drag: 1.7, // how far you drag for each project
    twists: [0.12, -0.1, 0.09, -0.14, -0.1, 0.13, -0.08, 0.12, 0.08, -0.12],
    gravity: 42,
    sun: [-0.4417, 0.8032, 0.4016], // where the light comes from
    maxPixels: 4.6e6,
    slowFrameMs: 26, // slower than this on average: draw fewer pixels
  };
  /** Where an icon lies, `d` places right (or left, below 0) of the picked one. The row bends away at the ends. */
  function shelfSpot(d) {
    const far = Math.abs(d) - 1;
    return [Math.sign(d) * (SHELF.row.first + far * SHELF.row.gap + Math.max(0, far - 2) * 0.7), 0.55 - Math.min(1.1, 0.27 * far * far)];
  }

  const SHELF_COMMON = `
    precision highp float;
    #define COUNT NUM
    uniform vec4 spot[COUNT];      // xyz: middle, w: half its width
    uniform vec3 across[COUNT], up[COUNT], face[COUNT];
    uniform vec3 tint[COUNT];
    const float THICK = ${(SHELF.thick / SHELF.size).toFixed(4)};
    const vec3 SUN = vec3(${SHELF.sun.join(", ")});
    float corner(vec2 q, float h) { q = abs(q) - h * 0.54; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - h * 0.46; }
    float slab(vec3 p, vec4 s, vec3 x, vec3 y, vec3 z) {
      p -= s.xyz;
      vec2 w = vec2(corner(vec2(dot(p, x), dot(p, y)), s.w), abs(dot(p, z)) - s.w * THICK);
      return min(max(w.x, w.y), 0.0) + length(max(w, 0.0));
    }
    float shade(vec3 p, float off, vec4 s, vec3 x, vec3 y, vec3 z) { // how much of the sun one icon hides from p
      float lean = dot(SUN, z);
      if (abs(lean) < 0.04 || s.w < 0.02) return 0.0;
      vec3 to = s.xyz + z * off * s.w * THICK - p;
      float t = dot(to, z) / lean;
      if (t < 0.02) return 0.0;
      vec3 q = SUN * t - (s.xyz - p);
      float soft = 0.05 + 0.17 * t;
      return 1.0 - smoothstep(-soft, soft, corner(vec2(dot(q, x), dot(q, y)), s.w));
    }
    vec3 tone(vec3 c) { c *= 0.8; return pow(mix(c, 1.0 - exp(-(c - 0.75) * 4.0) * 0.25, step(0.75, c)), vec3(1.0 / 2.2)); }
    float grain(vec2 p) { return (fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0; }`;
  // The floor is the section's own white; each icon only darkens the patch round it
  const SHELF_FLOOR_VERTEX = `
    attribute vec2 corner2;
    uniform mat4 view;
    uniform vec4 patch_;
    varying vec3 at;
    varying vec2 edge;
    void main() { edge = corner2; at = vec3(patch_.x + corner2.x * patch_.z, 0.0, patch_.y + corner2.y * patch_.w); gl_Position = view * vec4(at, 1.0); }`;
  const SHELF_FLOOR_FRAGMENT = `${SHELF_COMMON}
    uniform vec4 one; uniform vec3 oneX, oneY, oneZ, oneTint;
    varying vec3 at; varying vec2 edge;
    void main() {
      float fade = smoothstep(1.0, 0.72, max(abs(edge.x), abs(edge.y)));
      float sun = max(shade(at, 0.0, one, oneX, oneY, oneZ), max(shade(at, -1.0, one, oneX, oneY, oneZ), shade(at, 1.0, one, oneX, oneY, oneZ))) * fade;
      float hid = 0.0;
      hid += max(0.0, 1.0 - slab(at + vec3(0.0, 0.18, 0.0), one, oneX, oneY, oneZ) / 0.18) * 0.24;
      hid += max(0.0, 1.0 - slab(at + vec3(0.0, 0.55, 0.0), one, oneX, oneY, oneZ) / 0.55) * 0.22;
      hid += max(0.0, 1.0 - slab(at + vec3(0.0, 1.2, 0.0), one, oneX, oneY, oneZ) / 1.2) * 0.2;
      hid += max(0.0, 1.0 - slab(at + vec3(0.0, 2.2, 0.0), one, oneX, oneY, oneZ) / 2.2) * 0.14;
      hid = min(hid, 0.8) * fade;
      vec3 sky = vec3(0.98, 1.0, 1.04) * mix(vec3(1.0), oneTint * 0.5, hid);
      vec3 full = vec3(0.98, 1.0, 1.04) + vec3(0.52, 0.5, 0.47);
      vec3 lit = sky + vec3(0.52, 0.5, 0.47) * (1.0 - sun);
      gl_FragColor = vec4(tone(lit * 0.93) / tone(full * 0.93) + grain(gl_FragCoord.xy), 1.0);
    }`;
  const SHELF_ICON_VERTEX = `
    attribute vec3 place, normal;
    uniform mat4 view;
    uniform vec4 one; uniform vec3 oneX, oneY, oneZ;
    varying vec3 at, facing;
    varying vec2 art;
    varying float front;
    void main() {
      at = one.xyz + (oneX * place.x + oneY * place.y + oneZ * place.z) * one.w;
      facing = oneX * normal.x + oneY * normal.y + oneZ * normal.z;
      art = place.xy * 0.5 + 0.5;
      front = normal.z;
      gl_Position = view * vec4(at, 1.0);
    }`;
  const SHELF_ICON_FRAGMENT = `${SHELF_COMMON}
    uniform sampler2D picture;
    uniform vec3 oneTint, eye;
    uniform float near; // how many icons are close enough to darken this one: only those are in the lists
    varying vec3 at, facing; varying vec2 art; varying float front;
    vec3 sky(vec3 d, float blur) {
      float window_ = smoothstep(0.76 - blur, 0.76 + blur, dot(d, vec3(-0.473, 0.71, 0.521))) * 1.7;
      return mix(vec3(0.7), vec3(0.82, 0.84, 0.87) * mix(0.75, 1.0, smoothstep(-0.1, 0.8, d.y)), smoothstep(-0.2, 0.15, d.y)) + window_;
    }
    void main() {
      vec3 n = normalize(facing);
      vec3 v = normalize(eye - at);
      vec3 base = mix(oneTint, pow(texture2D(picture, vec2(art.x, 1.0 - art.y)).rgb, vec3(2.2)), smoothstep(0.12, 0.4, front));
      float sun = 0.0, hid = 0.0;
      for (int i = 0; i < COUNT; i++) {
        if (float(i) >= near) break;
        vec3 gap = spot[i].xyz - at;
        if (dot(gap, gap) > 30.0) continue;
        sun = max(sun, shade(at + n * 0.02, 0.0, spot[i], across[i], up[i], face[i]));
        hid += max(0.0, 1.0 - slab(at + n * 0.35, spot[i], across[i], up[i], face[i]) / 0.35) * 0.26;
        hid += max(0.0, 1.0 - slab(at + n * 1.0, spot[i], across[i], up[i], face[i]) / 1.0) * 0.26;
      }
      float upness = n.y * 0.5 + 0.5;
      vec3 below = vec3(1.12) * mix(0.42, 1.0, smoothstep(0.0, 1.1, at.y));
      vec3 light = mix(below, vec3(0.98, 1.0, 1.04), smoothstep(0.1, 0.9, upness)) * (1.0 - min(hid, 0.7));
      light += vec3(0.65, 0.62, 0.58) * max(dot(n, SUN), 0.0) * (1.0 - sun);
      float glance = 0.004 + 0.5 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
      vec3 c = base * light + sky(reflect(-v, n), 0.1) * glance * (1.0 - min(hid, 0.7));
      // Richer colours and deeper darks; the light colours keep their shade
      c = tone(c);
      c = clamp(mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, 1.14), 0.0, 1.0);
      c = mix(c, min(c, c * c * (3.0 - 2.0 * c)), 0.45);
      gl_FragColor = vec4(c + grain(gl_FragCoord.xy), 1.0);
    }`;

  let onWorkFilter = null; // set by renderWork, so a filter can rearrange the shelf

  function externalLink(label, url) {
    const a = el("a", "", `${label} ↗`);
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener";
    return a;
  }

  /** One icon as a square canvas. */
  async function paintIcon(p, i, size) {
    const look = ART.icon(p, i);
    const c = el("canvas");
    c.width = c.height = size;
    const ctx = c.getContext("2d");
    ctx.fillStyle = look.bg;
    ctx.fillRect(0, 0, size, size);
    if (look.letter) {
      try { await document.fonts.load('900 40px "Archivo Expanded"', "g"); } catch { /* the fallback font draws the letter */ }
      ctx.fillStyle = look.ink;
      ctx.font = `900 ${size * 0.84}px "Archivo Expanded", sans-serif`;
      ctx.textAlign = "center";
      const m = ctx.measureText(look.letter);
      ctx.fillText(look.letter, size / 2, size / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    } else {
      const img = new Image(size, size);
      img.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">${look.art}</svg>`)}`;
      await img.decode();
      ctx.drawImage(img, 0, 0, size, size);
    }
    return { canvas: c, bg: look.bg };
  }

  /** The icon's shape: a rounded square with soft edges, 2 wide, as points, normals and triangles. */
  function iconShape() {
    const thick = SHELF.thick / SHELF.size;
    const round = 0.46; // corner radius
    const soft = 0.105; // how rounded the edges are
    const steps = 18; // per corner
    const bevel = 7;
    const outline = [];
    [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sy], q) => {
      for (let i = 0; i <= steps; i++) {
        const a = (q + i / steps) * (Math.PI / 2);
        outline.push([sx * (1 - round), sy * (1 - round), Math.cos(a), Math.sin(a)]);
      }
    });
    const points = [];
    const ring = (inset, z, side, front) => outline.forEach(([x, y, nx, ny]) => points.push(x + nx * (round - inset), y + ny * (round - inset), z, nx * side, ny * side, front));
    const angles = [...Array(bevel).keys()].map((i) => (i / (bevel - 1)) * (Math.PI / 2));
    angles.forEach((a) => ring(soft * (1 - Math.sin(a)), thick - soft * (1 - Math.cos(a)), Math.sin(a), Math.cos(a)));
    angles.slice().reverse().forEach((a) => ring(soft * (1 - Math.sin(a)), -thick + soft * (1 - Math.cos(a)), Math.sin(a), -Math.cos(a)));
    const n = outline.length;
    const rings = bevel * 2;
    const front = points.length / 6;
    points.push(0, 0, thick, 0, 0, 1, 0, 0, -thick, 0, 0, -1);
    const faces = [];
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      faces.push(front, i, next, front + 1, (rings - 1) * n + next, (rings - 1) * n + i);
      for (let r = 0; r < rings - 1; r++) faces.push(r * n + i, (r + 1) * n + i, r * n + next, r * n + next, (r + 1) * n + i, (r + 1) * n + next);
    }
    return { points: new Float32Array(points), faces: new Uint16Array(faces) };
  }

  /** Can icon `b` darken any part of icon `a`? The same sums as in the shaders, but for the balls round both icons,
      so it never misses one. Without it every pixel would go through all the icons, which is far too much for a weak graphics chip. */
  function shelfTouches(a, b) {
    const gap = [b.x - a.x, b.y - a.y, b.z - a.z];
    const [mine, its] = [a.half * 1.27, b.half * 1.27];
    const far = Math.hypot(...gap);
    if (far > mine + 5.5) return false;
    if (far < mine + its + 2.05) return true; // near enough to dim the light round it
    const along = gap[0] * SHELF.sun[0] + gap[1] * SHELF.sun[1] + gap[2] * SHELF.sun[2];
    const way = (along + mine + its + 0.15) / 0.83; // the longest way from `a`, towards the sun, to `b`
    return way > 0 && Math.sqrt(Math.max(0, far * far - along * along)) < mine + its + 0.15 + 0.17 * way;
  }

  /** Everything that touches the graphics card. Returns null when WebGL isn't available. */
  function shelfPainter(canvas, count) {
    const gl = canvas.getContext("webgl", { alpha: false, antialias: true, powerPreference: "high-performance" });
    if (!gl) return null;
    const names = ["view", "spot", "across", "up", "face", "tint", "one", "oneX", "oneY", "oneZ", "oneTint", "eye", "near", "picture", "patch_"];
    const program = (vertex, fragment) => {
      const p = gl.createProgram();
      [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment.replace("NUM", String(count))]].forEach(([type, source]) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, source);
        gl.compileShader(s);
        gl.attachShader(p, s);
      });
      gl.linkProgram(p);
      return { p, at: {} };
    };
    const buffer = (type, data) => { const b = gl.createBuffer(); gl.bindBuffer(type, b); gl.bufferData(type, data, gl.STATIC_DRAW); return b; };
    const shape = iconShape();
    let floor, icon, square, points, faces;
    let textures = [];
    let quiet, smooth; // extensions, asked for again whenever the graphics card resets
    function build() {
      quiet = gl.getExtension("KHR_parallel_shader_compile");
      smooth = gl.getExtension("EXT_texture_filter_anisotropic");
      floor = program(SHELF_FLOOR_VERTEX, SHELF_FLOOR_FRAGMENT);
      icon = program(SHELF_ICON_VERTEX, SHELF_ICON_FRAGMENT);
      square = buffer(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
      points = buffer(gl.ARRAY_BUFFER, shape.points);
      faces = buffer(gl.ELEMENT_ARRAY_BUFFER, shape.faces);
      textures = [];
    }
    build();
    // Shaders build in the background; asking about them too early would hold the page up
    async function built() {
      for (const it of [floor, icon]) {
        while (quiet && !gl.isContextLost() && !gl.getProgramParameter(it.p, quiet.COMPLETION_STATUS_KHR)) await new Promise((done) => setTimeout(done, 30));
        if (!gl.getProgramParameter(it.p, gl.LINK_STATUS)) throw new Error("Work shelf: the shaders didn't build");
        names.forEach((name) => { it.at[name] = gl.getUniformLocation(it.p, name); });
      }
    }
    const flatten = (list) => new Float32Array(list.flat());

    return {
      build,
      built,
      picture(i, source) {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        if (smooth) gl.texParameteri(gl.TEXTURE_2D, smooth.TEXTURE_MAX_ANISOTROPY_EXT, 8);
        textures[i] = t;
      },
      draw(view, eye, icons) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(1, 1, 1, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        const one = (at, it) => {
          gl.uniform4f(at.one, it.x, it.y, it.z, it.half);
          gl.uniform3fv(at.oneX, it.axes[0]);
          gl.uniform3fv(at.oneY, it.axes[1]);
          gl.uniform3fv(at.oneZ, it.axes[2]);
          gl.uniform3fv(at.oneTint, it.tint);
        };
        const shown = icons.filter((it) => it.half > 0.02);

        gl.useProgram(floor.p);
        gl.disable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.DST_COLOR, gl.ZERO); // darkens what's there
        gl.bindBuffer(gl.ARRAY_BUFFER, square);
        const c2 = gl.getAttribLocation(floor.p, "corner2");
        gl.enableVertexAttribArray(c2);
        gl.vertexAttribPointer(c2, 2, gl.FLOAT, false, 0, 0);
        gl.uniformMatrix4fv(floor.at.view, false, view);
        shown.forEach((it) => {
          if (it.y > 9) return;
          const reach = it.half * 1.45 + 1.1 + it.y * 0.5;
          one(floor.at, it);
          gl.uniform4f(floor.at.patch_, it.x + it.y * 0.35, it.z - it.y * 0.32, reach, reach);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        });
        gl.disable(gl.BLEND);
        gl.disableVertexAttribArray(c2);

        gl.useProgram(icon.p);
        gl.enable(gl.DEPTH_TEST);
        gl.enable(gl.CULL_FACE); // the sides facing away are never seen
        gl.bindBuffer(gl.ARRAY_BUFFER, points);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, faces);
        const place = gl.getAttribLocation(icon.p, "place");
        const normal = gl.getAttribLocation(icon.p, "normal");
        gl.enableVertexAttribArray(place);
        gl.enableVertexAttribArray(normal);
        gl.vertexAttribPointer(place, 3, gl.FLOAT, false, 24, 0);
        gl.vertexAttribPointer(normal, 3, gl.FLOAT, false, 24, 12);
        gl.uniformMatrix4fv(icon.at.view, false, view);
        gl.uniform3fv(icon.at.eye, eye);
        gl.uniform1i(icon.at.picture, 0);
        gl.activeTexture(gl.TEXTURE0);
        icons.forEach((it, i) => {
          if (it.half <= 0.02 || !textures[i]) return;
          one(icon.at, it);
          const near = shown.filter((other) => other !== it && shelfTouches(it, other));
          gl.uniform1f(icon.at.near, near.length);
          if (near.length) {
            gl.uniform4fv(icon.at.spot, flatten(near.map((o) => [o.x, o.y, o.z, o.half])));
            [icon.at.across, icon.at.up, icon.at.face].forEach((list, axis) => gl.uniform3fv(list, flatten(near.map((o) => o.axes[axis]))));
          }
          gl.bindTexture(gl.TEXTURE_2D, textures[i]);
          gl.drawElements(gl.TRIANGLES, shape.faces.length, gl.UNSIGNED_SHORT, 0);
        });
        gl.disable(gl.CULL_FACE);
        gl.disableVertexAttribArray(place);
        gl.disableVertexAttribArray(normal);
      },
    };
  }

  // The icons' sounds: bubbles, each icon at its own pitch. A sound is a few notes on top of each other, each written as
  // [wave, [[seconds, Hz], …] the pitch glides through, when it starts, how long it rings, how loud]
  const SHELF_SOUND = {
    volume: { land: 0.75, bump: 0.32, hop: 0.62 },
    scale: [1, 1.25, 1.5, 0.75, 1.125, 1.667, 0.8333, 1.333, 1.5, 1, 1.25], // how high each icon sings; any two go together
    notes: {
      hop: [["sine", [[0, 330], [0.09, 990]], 0, 0.045, 1], ["sine", [[0, 760], [0.05, 1650]], 0.085, 0.022, 0.35]],
      land: [["sine", [[0, 560], [0.055, 235]], 0, 0.05, 1], ["sine", [[0, 420], [0.045, 760]], 0.105, 0.024, 0.34], ["sine", [[0, 560], [0.03, 940]], 0.18, 0.014, 0.14]],
      bump: [["sine", [[0, 820], [0.028, 1450]], 0, 0.013, 1]],
    },
  };
  async function shelfSounds() {
    const rate = 44100;
    const made = await Promise.all(Object.entries(SHELF_SOUND.notes).map(async ([name, notes]) => {
      const ctx = new OfflineAudioContext(1, Math.ceil(rate * Math.max(...notes.map(([, , at, ring]) => at + ring * 6.5 + 0.02))), rate);
      notes.forEach(([wave, glide, at, ring, loud]) => {
        const note = ctx.createOscillator();
        const gain = ctx.createGain();
        note.type = wave;
        glide.forEach(([t, hz], i) => { if (i) note.frequency.exponentialRampToValueAtTime(hz, at + t); else note.frequency.setValueAtTime(hz, at); });
        const held = at + (glide.length > 1 ? glide[glide.length - 1][0] * 0.55 : 0.004);
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(loud, at + 0.005);
        gain.gain.setValueAtTime(loud, Math.max(at + 0.005, held));
        gain.gain.setTargetAtTime(0, Math.max(at + 0.005, held), ring);
        note.connect(gain).connect(ctx.destination);
        note.start(at);
      });
      const buffer = await ctx.startRendering();
      const data = buffer.getChannelData(0);
      const top = data.reduce((most, v) => Math.max(most, Math.abs(v)), 0.01);
      for (let i = 0; i < data.length; i++) data[i] *= Math.min(1, (data.length - i) / 200) / top;
      return [name, buffer];
    }));
    return Object.fromEntries(made);
  }

  function renderWork() {
    const list = document.querySelector("[data-work]");
    const info = document.querySelector("[data-shelf-info]");
    if (!list || !info) return; // a stale cached page, right after a deploy
    const section = list.closest(".projects");
    const stage = list.closest(".shelf");
    const phone = window.matchMedia("(max-width: 720px)");
    const calm = () => reduceMotion || motionPaused;
    let current = Math.max(0, SITE.projects.findIndex((p) => (p.art || p.name) === SHELF.start));

    /* ----- The filter, the buttons and the words ----- */
    const filter = document.querySelector("[data-shelf-filter]");
    [...SITE.services.map((s) => ({ cat: s.cat, title: s.title })), { cat: "", title: "All", count: SITE.projects.length }].forEach(({ cat, title, count }) => {
      const b = el("button", "", title);
      b.type = "button";
      b.dataset.cat = cat;
      if (count) b.append(" ", el("span", "", String(count)));
      b.setAttribute("aria-pressed", String(!cat));
      b.addEventListener("click", () => filterWork(cat));
      filter.appendChild(b);
    });

    const rows = SITE.projects.map((p, i) => {
      const row = el("li", "work-row");
      row.dataset.cats = p.cats.join(" ");
      const btn = el("button", "shelf-icon");
      btn.type = "button";
      btn.setAttribute("aria-label", `${p.name}, ${p.platform}`);
      // The first press picks the project; pressing the picked one opens it
      btn.addEventListener("click", (e) => { if (i !== current) { e.stopPropagation(); pick(i); } });
      row.appendChild(btn);
      list.appendChild(row);
      return row;
    });
    const buttons = rows.map((row) => row.firstChild);
    const visible = () => rows.filter((row) => !row.hidden);

    // Nothing jumps with reduced motion, so there's nothing to hear
    const sound = reduceMotion ? null : setupSounds(section.querySelector(".projects-head"), { load: shelfSounds, choose: (name) => name, volume: SHELF_SOUND.volume, sample: "land", vary: 0 });
    const lastSound = {};
    function hear(name, loud, pitch) {
      const now = performance.now();
      if (!sound || loud < 0.06 || now - (lastSound[name] || 0) < 45) return; // several at once would blur into noise
      lastSound[name] = now;
      sound.play(name, 0, Math.min(1, loud), pitch);
    }

    // Under the shelf: the name on the left, the arrows with "09 / 20" in the middle, the links on the right
    const words = el("div", "shelf-words");
    words.setAttribute("aria-live", "polite");
    const nav = el("div", "shelf-nav");
    nav.setAttribute("role", "group");
    const count = el("span", "shelf-count");
    count.setAttribute("aria-hidden", "true");
    const links = el("div", "shelf-actions");
    info.append(words, nav, links);

    let swap = 0;
    function describe(now) {
      const p = SITE.projects[current];
      buttons.forEach((b, i) => {
        b.setAttribute("aria-pressed", String(i === current));
        if (i === current) b.dataset.openProject = String(i); else delete b.dataset.openProject;
        b.tabIndex = i === current || stage.classList.contains("is-flat") ? 0 : -1; // one stop for the Tab key; the arrow keys do the rest
      });
      const fill = () => {
        const actions = [openProjectButton("Open project", current, "shelf-open")];
        if (p.live) actions.push(externalLink(p.liveLabel || "Live", p.live));
        if (p.source) actions.push(externalLink("Source", p.source));
        const name = el("h3", "", p.name);
        name.style.setProperty("--letters", p.name.length); // long names get smaller on phones, to stay on one line
        words.replaceChildren(name, el("p", "", p.tagline));
        links.replaceChildren(...actions);
        info.classList.remove("is-swapping");
      };
      clearTimeout(swap);
      if (now || calm()) { fill(); return; }
      info.classList.add("is-swapping");
      swap = setTimeout(fill, 170);
    }

    // Arrow keys step through the projects on show
    list.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      step(e.key === "ArrowLeft" ? -1 : 1);
      buttons[current].focus({ preventScroll: true });
    });
    function step(by) {
      const vis = visible();
      pick(rows.indexOf(vis[(vis.indexOf(rows[current]) + by + vis.length) % vis.length]));
    }
    const [back, next] = [["Previous project", -1, "M19 12H5M11 6l-6 6 6 6"], ["Next project", 1, "M5 12h14M13 6l6 6-6 6"]].map(([label, by, d]) => {
      const b = el("button", `shelf-arrow ${by < 0 ? "is-back" : "is-next"}`);
      b.type = "button";
      b.setAttribute("aria-label", label);
      b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
      b.addEventListener("click", () => step(by));
      return b;
    });
    nav.append(back, count, next);

    /* ----- The icons and how they move ----- */
    const FLAT = -Math.PI / 2;
    const icons = SITE.projects.map((_, i) => ({
      x: 0, y: SHELF.thick, z: 0, turnX: FLAT, turnY: 0, turnZ: 0, tipX: 0, tipZ: 0, grow: 1,
      vx: 0, vy: 0, vz: 0, wX: 0, wY: 0, wZ: 0, uX: 0, uZ: 0, vg: 0,
      d: 0, spot: [0, 0], leaving: 0, moving: false, flying: false, falling: false, twist: SHELF.twists[i % SHELF.twists.length], mode: "flat", wait: 0, half: 0, axes: [[1, 0, 0], [0, 0, -1], [0, 1, 0]], tint: [1, 1, 1],
    }));
    const canvas = el("canvas", "shelf-art");
    canvas.setAttribute("aria-hidden", "true");
    let painter = null;
    let lens = null; // the camera: { w, h, f, cx, cy, eye, right, up, back, view }
    let reach = 12; // how far from the middle an icon is out of sight
    let pull = 0; // how far the row is being dragged
    const place = SHELF.picked;
    let arrived = false; // they've come in
    let ready = false; // pictures loaded
    let onScreen = false;
    let raf = 0;
    let last = 0;
    let clock = 0;
    let ratio = 0;
    let quality = 1;
    const pointer = { on: false, x: 0, y: 0, px: 0, pz: 0, vx: 0, vz: 0, t: 0, over: -1, lean: [0, 0] };

    const isOut = (i) => rows[i].hidden;
    // Gives every icon on show its place in the row. `by`: how many places the row slides; 0 when the filter changed
    function arrange(by) {
      const vis = icons.map((_, i) => i).filter((i) => !isOut(i));
      const n = vis.length;
      const middle = vis.indexOf(current);
      nav.hidden = n < 2;
      count.textContent = [middle + 1, n].map((x) => String(x).padStart(2, "0")).join(" / ");
      nav.setAttribute("aria-label", `Project ${middle + 1} of ${n}`);
      vis.forEach((i, k) => {
        const it = icons[i];
        const due = it.d - by; // where sliding would take it
        it.d = ((k - middle + Math.floor((n - 1) / 2) + n) % n) - Math.floor((n - 1) / 2);
        if (i !== current) it.spot = shelfSpot(it.d);
        if (!arrived) return;
        if (by) {
          // Round the end: it leaves on one side and comes back in on the other
          if (it.d !== due) it.leaving = Math.sign(due);
          else if (it.x * it.spot[0] > 0) it.leaving = 0;
        } else if (it.grow < 0.1) {
          [it.x, it.z] = i === current ? [place.x, place.z] : it.spot;
          it.moving = false;
        } else if (i !== current && Math.abs(it.x - it.spot[0]) > 3) it.moving = true; // far: shrinks, and pops up there
      });
    }

    function stand(i, flip) {
      const it = icons[i];
      it.mode = "up";
      if (!flip) return;
      it.turnX -= Math.PI * 2; // comes up with a somersault
      hear("hop", 1, SHELF_SOUND.scale[i % SHELF_SOUND.scale.length]);
      it.vy = 15;
      it.vz = -9;
      it.wZ = 0;
      // The ones beside it jump a little
      icons.forEach((o, n) => {
        if (n === i || o.mode !== "flat" || o.y > 0.5) return;
        const d = Math.hypot(o.x - it.x, o.z - it.z);
        const push = Math.max(0, 1 - d / 3.4);
        o.vy += push * 5;
        o.vx += ((o.x - it.x) / (d || 1)) * push * 3;
        o.vz += ((o.z - it.z) / (d || 1)) * push * 3;
      });
    }
    function lie(i, thrown) {
      const it = icons[i];
      it.mode = "flat";
      it.turnX = Math.atan2(Math.sin(it.turnX), Math.cos(it.turnX)); // forget whole turns
      it.flying = it.falling = thrown;
      if (thrown) { it.vz += 15; it.vy = -3; } // passes in front of the one coming up
    }

    function pick(i) {
      if (i === current) return;
      const old = current;
      const by = icons[i].d;
      current = i;
      describe();
      arrange(by);
      stand(i, !calm());
      lie(old, !calm());
      if (calm()) settle();
      seat();
      start();
    }

    // Puts everything straight where it belongs
    function settle() {
      icons.forEach((it, i) => {
        const up = i === current;
        Object.assign(it, { vx: 0, vy: 0, vz: 0, wX: 0, wY: 0, wZ: 0, uX: 0, uZ: 0, vg: 0, tipX: 0, tipZ: 0, wait: 0, leaving: 0, moving: false, flying: false, falling: false, mode: up ? "up" : "flat" });
        it.x = up ? place.x : it.spot[0];
        it.z = up ? place.z : it.spot[1];
        it.y = up ? place.y : SHELF.thick;
        it.turnX = up ? upTilt() : FLAT;
        it.turnY = up ? -0.2 : 0;
        it.turnZ = up ? 0.06 : it.twist;
        it.grow = isOut(i) ? 0 : up ? place.grow : 1;
      });
      arrived = true;
    }
    const upTilt = () => -0.62;

    // They skid in from both sides, then the picked one drops in and turns to face you
    function enter() {
      arrived = true;
      icons.forEach((it, i) => {
        if (i === current) {
          Object.assign(it, { x: place.x, y: 11, z: place.z, vy: -6, turnX: upTilt() - Math.PI * 2, turnY: -0.2, turnZ: 0.06, grow: place.grow, mode: "up", wait: 0.42 });
          return;
        }
        const side = it.spot[0] < -0.05 || (Math.abs(it.spot[0]) <= 0.05 && i % 2) ? -1 : 1;
        Object.assign(it, { x: side * (10 + Math.abs(it.spot[0])), z: it.spot[1] + (i % 3 - 1) * 0.5, y: SHELF.thick, turnZ: it.twist - side * 2.6, grow: isOut(i) ? 0 : 1, wait: (5 - Math.min(5, Math.abs(it.spot[0]))) * 0.045 + (i % 3) * 0.03 });
      });
      start();
    }

    const lean = (v) => Math.max(-0.32, Math.min(0.32, v));
    const spring = (it, at, speed, to, pull, drag, dt) => { it[speed] += ((to - it[at]) * pull - it[speed] * drag) * dt; it[at] += it[speed] * dt; };

    function move(dt) {
      icons.forEach((it, i) => {
        if (it.wait > 0) { it.wait -= dt; return; }
        if (it.moving && it.grow < 0.08) { it.moving = false; [it.x, it.z] = it.spot; it.vx = it.vz = 0; }
        spring(it, "grow", "vg", isOut(i) || it.moving ? 0 : it.mode === "up" ? place.grow : 1, 130, 15, dt);
        if (it.grow < 0) { it.grow = 0; it.vg = 0; }
        if (it.mode === "up") {
          const bob = Math.sin(clock * 1.5);
          spring(it, "x", "vx", place.x + pull * 0.45, 62, 11, dt);
          spring(it, "z", "vz", place.z, 62, 11, dt);
          spring(it, "y", "vy", place.y + bob * 0.05, 62, 10.5, dt);
          spring(it, "turnX", "wX", upTilt() + pointer.lean[1] * 0.16, 52, 10.5, dt);
          spring(it, "turnY", "wY", -0.2 + pointer.lean[0] * 0.34 + bob * 0.025, 52, 10, dt);
          spring(it, "turnZ", "wZ", 0.06, 52, 10, dt);
          spring(it, "tipX", "uX", 0, 60, 10, dt);
          spring(it, "tipZ", "uZ", 0, 60, 10, dt);
          return;
        }
        spring(it, "turnX", "wX", FLAT, 95, 13, dt);
        spring(it, "turnY", "wY", 0, 95, 13, dt);
        if (it.leaving && it.x * it.leaving > reach) { it.x = Math.sign(it.spot[0]) * Math.max(reach, Math.abs(it.spot[0])); it.leaving = 0; }
        // The cursor lifts the one it's on and shoves whatever it sweeps through
        let lift = 0;
        let tipX = 0;
        let tipZ = 0;
        if (pointer.on && pointer.over !== current && !pull && it.y < 0.9) {
          const dx = it.x - pointer.px;
          const dz = it.z - pointer.pz;
          const near = Math.max(0, 1 - Math.hypot(dx, dz) / 1.25);
          if (near > 0) {
            const hit = Math.min(1, near * 2.2);
            it.vx += pointer.vx * hit * dt * 5.5;
            it.vz += pointer.vz * hit * dt * 5.5;
            it.wZ += (pointer.vx * dz - pointer.vz * dx) * hit * dt * 1.6;
          }
          if (pointer.over === i && !it.falling) { lift = 0.2; tipX = lean(-dz * 0.3); tipZ = lean(dx * 0.3); }
        }
        const landed = it.y < 0.5;
        spring(it, "x", "vx", it.leaving ? it.leaving * (reach + 2) : it.spot[0] + pull, landed ? 34 : 46, landed ? 6.6 : 8, dt);
        spring(it, "z", "vz", it.spot[1], landed ? 34 : 46, landed ? 6.6 : 8, dt);
        spring(it, "turnZ", "wZ", it.twist, 26, 5, dt);
        spring(it, "tipX", "uX", tipX, 120, 11, dt);
        spring(it, "tipZ", "uZ", tipZ, 120, 11, dt);
        // How high its middle sits when it touches the floor, leaning or not
        const up = Math.min(1, Math.abs(Math.cos(it.tipX) * Math.cos(it.tipZ) * Math.sin(it.turnX)));
        const rest = (SHELF.thick * up + 0.78 * SHELF.size * Math.sqrt(1 - up * up)) * Math.max(0.2, it.grow);
        if (it.flying && Math.hypot(it.x - it.spot[0] - pull, it.z - it.spot[1]) < 0.75) it.flying = false;
        if (it.flying) it.vy += ((1.3 - it.y) * 120 - it.vy * 16) * dt; // over the heads of the others
        else if (lift && it.y < rest + lift + 0.05) it.vy += ((rest + lift - it.y) * 170 - it.vy * 15) * dt;
        else it.vy -= SHELF.gravity * dt;
        it.y += it.vy * dt;
        if (it.y < rest) {
          it.falling = false; // only now can the cursor lift it
          if (it.vy < -5) {
            knock(it, i, -it.vy);
            hear("land", (-it.vy / 11) ** 1.2, SHELF_SOUND.scale[i % SHELF_SOUND.scale.length]);
          }
          it.y = rest;
          it.vy = it.vy < -1.4 ? -it.vy * 0.3 : 0;
        }
      });
      // Icons on the floor bump into each other
      for (let a = 0; a < icons.length; a++) {
        const p = icons[a];
        if (p.mode !== "flat" || p.y > 0.7 || p.grow < 0.5 || p.wait > 0 || Math.abs(p.x) > reach) continue;
        for (let b = a + 1; b < icons.length; b++) {
          const q = icons[b];
          if (q.mode !== "flat" || q.y > 0.7 || q.grow < 0.5 || q.wait > 0) continue;
          const dx = q.x - p.x;
          const dz = q.z - p.z;
          const d = Math.hypot(dx, dz) || 0.001;
          const over = 1.82 - d;
          if (over <= 0) continue;
          const nx = dx / d;
          const nz = dz / d;
          p.x -= nx * over * 0.5; p.z -= nz * over * 0.5;
          q.x += nx * over * 0.5; q.z += nz * over * 0.5;
          const closing = (p.vx - q.vx) * nx + (p.vz - q.vz) * nz;
          if (closing <= 0) continue;
          if (closing > 1.2) hear("bump", 0.12 + closing / 10, SHELF_SOUND.scale[a % SHELF_SOUND.scale.length]);
          const j = closing * 0.78;
          p.vx -= nx * j; p.vz -= nz * j;
          q.vx += nx * j; q.vz += nz * j;
          p.wZ += closing * 0.12; q.wZ -= closing * 0.12;
        }
      }
    }

    // One lands: those around it feel it
    function knock(it, i, force) {
      icons.forEach((o, n) => {
        if (n === i || o.mode !== "flat" || o.y > 0.4 || o.grow < 0.5) return;
        const push = Math.max(0, 1 - Math.hypot(o.x - it.x, o.z - it.z) / 3.2) * Math.min(1, force / 14);
        o.vy += push * 4.5;
        o.uX += push * (o.z > it.z ? 2 : -2);
        o.uZ += push * (o.x > it.x ? -2 : 2);
      });
    }

    function pose(it) {
      const [cx, sx, cy, sy, cz, sz] = [Math.cos(it.turnX), Math.sin(it.turnX), Math.cos(it.turnY), Math.sin(it.turnY), Math.cos(it.turnZ), Math.sin(it.turnZ)];
      const [ca, sa, cb, sb] = [Math.cos(it.tipX), Math.sin(it.tipX), Math.cos(it.tipZ), Math.sin(it.tipZ)];
      const turn = ([x, y, z]) => {
        const [x1, y1] = [cz * x - sz * y, sz * x + cz * y];
        const [y2, z2] = [cx * y1 - sx * z, sx * y1 + cx * z];
        const [x3, z3] = [cy * x1 + sy * z2, -sy * x1 + cy * z2];
        const [x4, y4] = [cb * x3 - sb * y2, sb * x3 + cb * y2];
        return [x4, ca * y4 - sa * z3, sa * y4 + ca * z3];
      };
      it.axes = [turn([1, 0, 0]), turn([0, 1, 0]), turn([0, 0, 1])];
      it.half = (it.wait > 0 && it.mode === "up") || Math.abs(it.x) > reach + 1 ? 0 : SHELF.size * it.grow;
    }

    /* ----- The camera, and going from the screen to the floor ----- */
    const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    function aim() {
      const box = section.getBoundingClientRect();
      const s = stage.getBoundingClientRect();
      const w = box.width;
      const h = Math.round(s.bottom - box.top + (phone.matches ? 90 : 190 * grown()));
      const look = SHELF.lens;
      const { span, rows: fit, middle } = phone.matches ? look.phone : look.wide;
      const f = Math.min(Math.min(w, PAGE_WIDTH * grown()) * span, s.height / fit);
      const back = look.from.map((v, i) => v - look.at[i]);
      const far = Math.hypot(...back);
      back.forEach((v, i) => { back[i] = v / far; });
      const right = [1, 0, 0];
      const up = [0, back[2], -back[1]];
      const cx = w / 2;
      const cy = s.top - box.top + s.height * middle;
      const e = look.from;
      const near = 1;
      const deep = 60;
      const [mx, my] = [(2 * cx) / w - 1, 1 - (2 * cy) / h];
      const v = [[...right, -dot3(right, e)], [...up, -dot3(up, e)], [...back, -dot3(back, e)]];
      const rowsOut = [
        v[0].map((n, i) => (2 * f * n) / w - mx * v[2][i]),
        v[1].map((n, i) => (2 * f * n) / h - my * v[2][i]),
        v[2].map((n, i) => n * ((deep + near) / (near - deep)) + (i === 3 ? (2 * deep * near) / (near - deep) : 0)),
        v[2].map((n) => -n),
      ];
      lens = { w, h, f, cx, cy, eye: e, right, up, back, view: new Float32Array([0, 1, 2, 3].flatMap((c) => rowsOut.map((r) => r[c]))) };
      reach = (w / 2 / f) * (far + 1.5) + 1.3;
      canvas.style.height = `${h}px`;
      ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(SHELF.maxPixels / (w * h))) * quality;
      const [pw, ph] = [Math.round(w * ratio), Math.round(h * ratio)];
      if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
    }
    function toScreen(x, y, z) {
      const d = [x - lens.eye[0], y - lens.eye[1], z - lens.eye[2]];
      const depth = -dot3(d, lens.back);
      return { x: lens.cx + (lens.f * dot3(d, lens.right)) / depth, y: lens.cy - (lens.f * dot3(d, lens.up)) / depth, k: lens.f / depth };
    }
    function ray(x, y) {
      const a = (x - lens.cx) / lens.f;
      const b = (lens.cy - y) / lens.f;
      return [0, 1, 2].map((i) => lens.right[i] * a + lens.up[i] * b - lens.back[i]);
    }
    /** The icon under a point of the section, or -1. */
    function iconAt(x, y) {
      const d = ray(x, y);
      let found = -1;
      let nearest = Infinity;
      icons.forEach((it, i) => {
        if (it.half < 0.3 || isOut(i)) return;
        const [ax, ay, az] = it.axes;
        const lean = dot3(d, az);
        if (Math.abs(lean) < 0.01) return;
        [1, 0, -1].forEach((off) => { // its front, middle and back
          const thick = off * it.half * (SHELF.thick / SHELF.size);
          const to = [it.x + az[0] * thick - lens.eye[0], it.y + az[1] * thick - lens.eye[1], it.z + az[2] * thick - lens.eye[2]];
          const t = dot3(to, az) / lean;
          if (t <= 0 || t >= nearest) return;
          const q = [0, 1, 2].map((n) => d[n] * t - to[n]);
          if (Math.max(Math.abs(dot3(q, ax)), Math.abs(dot3(q, ay))) < it.half) { nearest = t; found = i; }
        });
      });
      return found;
    }

    // The real buttons sit over the drawing, so the keyboard and screen readers find them where they look
    function seat() {
      if (!lens || stage.classList.contains("is-flat")) return;
      const box = section.getBoundingClientRect();
      const s = stage.getBoundingClientRect();
      buttons.forEach((b, i) => {
        const up = i === current;
        const at = up ? toScreen(place.x, place.y, place.z) : toScreen(icons[i].spot[0], SHELF.thick, icons[i].spot[1]);
        const w = at.k * SHELF.size * 2 * (up ? place.grow : 1);
        const h = w * (up ? 1 : 0.86);
        at.x = Math.max(w / 2, Math.min(box.width - w / 2, at.x)); // those out of sight wait at the edge
        Object.assign(b.style, { left: `${at.x - w / 2 - (s.left - box.left)}px`, top: `${at.y - h / 2 - (s.top - box.top)}px`, width: `${w}px`, height: `${h}px` });
      });
    }

    /* ----- Drawing ----- */
    function paint() {
      icons.forEach(pose);
      painter.draw(lens.view, lens.eye, icons);
      canvas.classList.add("is-drawn"); // it's black until something is drawn
    }
    let slow = [];
    function frame(now) {
      raf = 0;
      if (!onScreen || !ready || document.hidden) { last = 0; return; }
      const gap = last ? now - last : 16;
      last = now;
      if (!arrived) return;
      if (calm()) { settle(); paint(); last = 0; return; }
      const dt = Math.min(0.05, gap / 1000);
      clock += dt;
      // How fast the cursor is going; it dies away once it stops
      const fade = Math.exp(-dt * 14);
      pointer.vx *= fade;
      pointer.vz *= fade;
      if (pointer.on) pointer.over = iconAt(pointer.x, pointer.y); // they move under a still cursor
      const steps = Math.max(1, Math.ceil(dt / 0.008));
      for (let i = 0; i < steps; i++) move(dt / steps);
      paint();
      slow.push(gap);
      const crawling = slow.length === 25 && slow.slice(5).sort((a, b) => a - b)[10] > SHELF.slowFrameMs * 2; // no need to wait for more
      if (slow.length > 50 || crawling) {
        const average = slow.slice(5).reduce((t, v) => t + v, 0) / (slow.length - 5);
        slow = [];
        if (average > SHELF.slowFrameMs && quality > 0.5) { quality *= 0.8; aim(); paint(); }
      }
      raf = requestAnimationFrame(frame);
    }
    function start() { if (!raf && painter && ready && onScreen) raf = requestAnimationFrame(frame); }

    /* ----- The cursor and fingers ----- */
    function follow(e) {
      const box = section.getBoundingClientRect();
      const [x, y] = [e.clientX - box.left, e.clientY - box.top];
      const d = ray(x, y);
      const t = (0.45 - lens.eye[1]) / d[1];
      const [px, pz] = [d[0] * t + lens.eye[0], d[2] * t + lens.eye[2]];
      const dt = Math.max(0.004, (e.timeStamp - pointer.t) / 1000);
      if (pointer.on && dt < 0.12) {
        const cap = (v) => Math.max(-24, Math.min(24, v));
        pointer.vx = pointer.vx * 0.5 + cap((px - pointer.px) / dt) * 0.5;
        pointer.vz = pointer.vz * 0.5 + cap((pz - pointer.pz) / dt) * 0.5;
      }
      Object.assign(pointer, { x, y, px, pz, t: e.timeStamp, lean: [(x / lens.w) * 2 - 1, (y / lens.h) * 2 - 1] });
      return iconAt(x, y);
    }
    let pressed = null;
    let aimed = -1; // the icon a press ended on
    // Dragging slides the row, one project at a time
    function slide(e) {
      if (!pressed.moved) {
        if (Math.abs(e.clientX - pressed.x) < 8) return;
        pressed.moved = true;
        pressed.from = e.clientX;
        canvas.classList.add("is-grabbing");
      }
      const unit = lens.f / Math.hypot(...lens.eye); // pixels
      let far = (e.clientX - pressed.from) / unit;
      while (Math.abs(far) > SHELF.drag) {
        const way = Math.sign(far);
        step(-way);
        pressed.stepped = true;
        pressed.from += way * SHELF.drag * unit;
        far -= way * SHELF.drag;
      }
      pull = calm() ? 0 : far * 0.8;
      pressed.far = far;
    }
    function letGo() {
      pull = 0;
      pressed = null;
      canvas.classList.remove("is-grabbing");
    }
    canvas.addEventListener("pointermove", (e) => {
      if (!ready || !arrived) return;
      const over = follow(e);
      if (pressed && visible().length > 1) slide(e);
      pointer.on = e.pointerType === "mouse";
      pointer.over = over;
      canvas.classList.toggle("is-over", over >= 0);
      start();
    });
    canvas.addEventListener("pointerdown", (e) => {
      if (!ready || !arrived || e.button > 0) return;
      pressed = { i: follow(e), x: e.clientX, y: e.clientY, moved: false, stepped: false, far: 0 };
      try { canvas.setPointerCapture(e.pointerId); } catch { /* it already lifted */ }
    });
    canvas.addEventListener("pointerup", (e) => {
      aimed = pressed && !pressed.moved && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < 10 ? pressed.i : -1;
      if (pressed && !pressed.stepped && Math.abs(pressed.far) > 0.35) step(-Math.sign(pressed.far)); // a short swipe
      letGo();
      start();
      if (e.pointerType !== "mouse") Object.assign(pointer, { on: false, over: -1, lean: [0, 0] });
    });
    // Acts on the click, not the lift: a finger's click comes later, and would land on the project card just opened
    canvas.addEventListener("click", () => {
      if (aimed === current) buttons[aimed].click(); // opens it
      else if (aimed >= 0) pick(aimed);
      aimed = -1;
    });
    canvas.addEventListener("pointercancel", () => { letGo(); Object.assign(pointer, { on: false, over: -1, lean: [0, 0] }); });
    canvas.addEventListener("pointerleave", () => { if (!pressed) Object.assign(pointer, { on: false, over: -1, lean: [0, 0] }); });

    /* ----- Filtering ----- */
    onWorkFilter = () => {
      const vis = visible();
      if (vis.length && !vis.includes(rows[current])) {
        const old = current;
        current = rows.indexOf(vis[0]);
        stand(current, !calm() && arrived);
        lie(old, false);
        describe();
      }
      arrange(0);
      if (calm() || !arrived) { if (arrived) settle(); }
      seat();
      start();
    };

    /* ----- Starting up ----- */
    describe(true);
    arrange(0);
    const size = () => ((window.devicePixelRatio || 1) > 1.4 && !phone.matches ? 1024 : 512);
    async function load() {
      for (let i = 0; i < icons.length; i++) {
        const { canvas: art, bg } = await paintIcon(SITE.projects[i], i, painter ? size() : 256);
        if (!painter) { art.setAttribute("aria-hidden", "true"); buttons[i].appendChild(art); continue; }
        icons[i].tint = [1, 3, 5].map((n) => (parseInt(bg.slice(n, n + 2), 16) / 255) ** 2.2);
        painter.picture(i, art);
        await new Promise((done) => setTimeout(done)); // let the page scroll between pictures
      }
      ready = true;
      if (sound && painter && !sound.asked) { sound.asked = true; sound.load(); }
    }

    // Getting the graphics card ready takes a moment, so it waits for the intro to finish
    const prepared = heroBuilt.then(async () => {
      try {
        painter = shelfPainter(canvas, icons.length);
        if (painter) await painter.built();
      } catch { painter = null; }
      if (painter) return;
      canvas.remove();
      stage.classList.add("is-flat");
      buttons.forEach((b) => { b.removeAttribute("style"); b.tabIndex = 0; }); // no longer placed over the drawing
      load();
    });
    section.prepend(canvas);
    const refit = () => {
      aim();
      seat();
      if (painter && ready && arrived) paint(); // a resized canvas is blank
      start();
    };
    // Also calls refit once at the start, when the page has been laid out anyway. Measuring any earlier would lay it out twice
    if ("ResizeObserver" in window) { const ro = new ResizeObserver(refit); ro.observe(stage); ro.observe(section); }
    else { refit(); window.addEventListener("resize", refit); }
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); ready = false; canvas.classList.remove("is-drawn"); });
    canvas.addEventListener("webglcontextrestored", () => { painter.build(); painter.built().then(load).then(start); });
    document.addEventListener("visibilitychange", () => { last = 0; start(); });
    document.querySelector("[data-motion-toggle]")?.addEventListener("click", () => setTimeout(start));

    const begin = () => prepared.then(() => (painter ? load() : null));
    if (!("IntersectionObserver" in window)) { onScreen = true; begin().then(() => { settle(); start(); }); return; }
    let loaded = null;
    new IntersectionObserver(([entry], observer) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      loaded = loaded || begin();
    }, { rootMargin: "100% 0px" }).observe(section);
    new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (sound) sound.rest(!onScreen);
      last = 0;
      start();
    }).observe(canvas);
    new IntersectionObserver(([entry], observer) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      loaded = loaded || begin();
      loaded.then(() => { if (!painter) return; if (calm()) { settle(); start(); } else enter(); });
    }, { threshold: 0.35 }).observe(stage);
  }

  /** Shows one kind of project ("" shows them all). The What I Build keys use it too. */
  function filterWork(cat) {
    document.querySelectorAll(".work-row").forEach((row) => { row.hidden = Boolean(cat) && !row.dataset.cats.split(" ").includes(cat); });
    document.querySelectorAll("[data-shelf-filter] button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.cat === (cat || ""))));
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

  /** A band is two copies of its words, which is too short for very wide screens: a gap would slide by. This adds the rest */
  function fillMarquees() {
    document.querySelectorAll(".marquee").forEach((band) => {
      const [first] = band.children;
      const wide = first.offsetWidth;
      while (wide && (band.children.length - 1) * wide < innerWidth && band.children.length < 8) {
        const copy = band.lastElementChild.cloneNode(true);
        band.append(copy);
        const [now] = first.getAnimations(), [late] = copy.getAnimations();
        if (now && late) now.ready.then(() => { // in step with the others
          if (now.startTime === null) late.currentTime = now.currentTime; // paused
          else late.startTime = now.startTime;
        }, () => {});
      }
    });
  }

  /** The moving bands and the turning ring stand still while they're off screen: they'd keep a slow phone busy for nothing */
  function restMarquees() {
    document.querySelectorAll(".marquee, .say-hi-ring").forEach((node) => whileNear(node, (near) => node.classList.toggle("is-away", !near)));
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
      key.addEventListener("click", () => filterWork(s.cat));
      key.append(el("h3", "", s.title));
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
    const shown = el("span", "typed is-whole", original);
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
      shown.classList.toggle("is-whole", text === goal);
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
        shown.classList.add("is-whole");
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
  const KEY_SOUND_KEY = "vs-key-sound"; // "off" once the visitor mutes the sound effects
  let soundOn = readStore(KEY_SOUND_KEY) !== "off"; // one switch for the keys and the Work icons, with a button in each section
  const soundButtons = [];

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

  // One sound engine for every section. Starting it can hold the page up for a tenth of a second, and longer on a slow
  // phone, so that happens in a quiet moment after the intro, or else on the visitor's first click. It sleeps until then
  const engine = { audio: null, out: null, allowed: false, awake: new Set() }; // awake: the sections on screen
  function startEngine() {
    if (engine.audio) return true;
    try { engine.audio = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: "interactive" }); } catch { return false; }
    engine.out = engine.audio.createDynamicsCompressor(); // keeps the loudest peaks in check
    engine.out.threshold.value = -3;
    engine.out.ratio.value = 12;
    engine.out.attack.value = 0.001;
    engine.out.connect(engine.audio.destination);
    engine.audio.suspend().catch(() => {});
    return true;
  }
  // Call this from a click, tap or key press. What's played before the engine is up starts with it, a moment later
  function wakeEngine() {
    engine.allowed = true;
    engine.audio.resume().then(settleEngine, () => { engine.allowed = false; });
  }
  function settleEngine() {
    if (engine.allowed) (engine.awake.size ? engine.audio.resume() : engine.audio.suspend()).catch(() => {});
  }

  /**
   * Sound effects for one section, with its mute button.
   * @param {Element} home where the button goes
   * @param {{ load: () => Promise<Object<string, AudioBuffer>>, choose: (name: string, i: number) => string, volume: Object<string, number>, sample: string }} kit
   */
  function setupSounds(home, kit) {
    const silent = { load() {}, play() {}, rest() {} };
    if (!(window.AudioContext || window.webkitAudioContext) || !window.OfflineAudioContext) return silent;
    heroBuilt.then(() => whenIdle(() => { if (soundOn) startEngine(); }));
    let sounds = {};
    let missed = null; // a press made before the browser allowed sound

    const button = el("button", "key-sound");
    button.type = "button";
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 19V5L7.5 9.5z"/><path class="on" d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.2a8.2 8.2 0 0 1 0 11.6"/><path class="off" d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';
    function show() {
      button.setAttribute("aria-pressed", String(soundOn));
      button.setAttribute("aria-label", "Sound effects");
      button.title = soundOn ? "Mute sound effects" : "Unmute sound effects";
    }
    show();
    soundButtons.push(show);
    home.append(button);

    function play(name, i = 0, loud = 1, pitch = 1) {
      if (!soundOn) return;
      if (!engine.allowed) { missed = { name, i, at: performance.now() }; return; }
      const buffer = sounds[kit.choose(name, i)];
      if (!buffer) return;
      const source = engine.audio.createBufferSource();
      const gain = engine.audio.createGain();
      source.buffer = buffer;
      source.playbackRate.value = pitch * (1 + (Math.random() - 0.5) * (kit.vary ?? 0.03)); // no two key presses alike
      gain.gain.value = kit.volume[name] * loud;
      source.connect(gain).connect(engine.out);
      source.start();
    }

    // Browsers keep a page silent until the visitor clicks, taps or presses a key
    function unlock(e) {
      if (!soundOn || (e.type === "pointerdown" && e.pointerType !== "mouse")) return; // a finger only counts once it lifts
      if (!engine.allowed) {
        if (navigator.userActivation && !navigator.userActivation.isActive) return; // Escape, say, doesn't count
        if (!startEngine()) return;
        wakeEngine();
      } else if (engine.awake.size && engine.audio.state !== "running") settleEngine(); // a phone call can stop it
      if (e.type === "pointerup" && missed && missed.name === "down" && performance.now() - missed.at < 600) play("down", missed.i);
      missed = null;
    }
    ["pointerdown", "pointerup", "keydown"].forEach((type) => document.addEventListener(type, unlock, { capture: true, passive: true }));

    button.addEventListener("click", (e) => {
      soundOn = !soundOn;
      writeStore(KEY_SOUND_KEY, soundOn ? "on" : "off");
      soundButtons.forEach((update) => update());
      if (soundOn && startEngine()) { wakeEngine(); play(kit.sample); } // so they hear what they turned on
    });

    return {
      load() { kit.load().then((loaded) => { sounds = loaded; }, () => { /* no sounds: it stays silent */ }); },
      play,
      rest(gone) { // the audio engine sleeps while the section is off screen
        if (gone) engine.awake.delete(home);
        else engine.awake.add(home);
        settleEngine();
      },
    };
  }

  function setupKeys() {
    const list = document.querySelector("[data-services]");
    const section = list.closest(".services");
    const links = [...list.querySelectorAll(".key")];
    const title = setupTyping(section.querySelector(".label"));
    const sound = setupSounds(section, { load: loadKeySounds, choose: (name, i) => KEY_SOUND[name][i % KEY_SOUND[name].length], volume: KEY_SOUND.volume, sample: "down" });
    const canvas = el("canvas", "key-art");
    canvas.setAttribute("aria-hidden", "true");
    section.prepend(canvas);
    const g = canvas.getContext("2d", { alpha: false });
    // An opaque canvas starts out black, so whiten it for anyone who gets here before the keys are drawn
    g.fillStyle = "#fff";
    g.fillRect(0, 0, canvas.width, canvas.height);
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
    let edge = 0; // canvas pixels left of the keys: they stand in the middle of a big screen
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

    // The pieces are cut out in the background, by keys-worker.js. Browsers that can't do that do it here, one at a time
    let cutter = null;
    let asked = 0;
    let cutting = Promise.resolve();
    const answers = new Map();
    function hireCutter() {
      if (cutter !== null) return;
      const quit = () => { cutter = false; answers.forEach((answer) => answer()); answers.clear(); };
      try {
        cutter = new Worker("keys-worker.js");
        cutter.onmessage = ({ data }) => { answers.get(data.id)?.(data.pieces); answers.delete(data.id); };
        cutter.onerror = quit;
      } catch { quit(); }
    }
    /** Parts of a picture, each [x, y, width, height] and resized by `k`. */
    async function cutUp(src, parts, k) {
      hireCutter();
      if (cutter) {
        const cuts = parts.map((part) => [...part, ...part.slice(2).map((v) => Math.max(1, Math.round(v * k)))]);
        const pieces = await new Promise((answer) => { answers.set(++asked, answer); cutter.postMessage({ id: asked, src: new URL(src, document.baseURI).href, cuts }); });
        if (pieces) return pieces;
      }
      cutting = cutting.catch(() => {}).then(async () => {
        const img = await picture(src);
        const pieces = [];
        for (const part of parts) pieces.push(await crop(img, ...part, k));
        await breathe();
        return pieces;
      });
      return cutting;
    }

    function piece(w, h, paint) {
      const c = el("canvas");
      c.width = Math.max(1, Math.ceil(w));
      c.height = Math.max(1, Math.ceil(h));
      const ctx = c.getContext("2d", { willReadFrequently: true }); // drawn once, by the processor: no wait on the graphics card
      ctx.imageSmoothingQuality = "high";
      paint(ctx, c);
      return c;
    }

    // Holding a key down shows the first projects of its kind: their logos pop up above it, all one size, side by side
    const LOGO = { most: 3, size: 0.72, gap: 0.16, y: -1.5 };

    async function makeApps(service, unit) {
      const mine = SITE.projects.filter((p) => p.cats.includes(service.cat)).slice(0, LOGO.most);
      const logos = await Promise.all(mine.map((p) => paintIcon(p, SITE.projects.indexOf(p), Math.ceil(LOGO.size * unit)).catch(() => null)));
      const around = 0.2; // room for the shadow
      const full = LOGO.size + around * 2;
      return logos.filter(Boolean).map(({ canvas: logo, bg }, n, { length }) => {
        const art = piece(full * unit, full * unit, (ctx) => {
          ctx.scale(unit, unit);
          ctx.beginPath();
          ctx.roundRect(around, around, LOGO.size, LOGO.size, LOGO.size * 0.24);
          ctx.shadowColor = "rgba(0, 0, 0, .26)";
          ctx.shadowBlur = 0.13 * unit;
          ctx.shadowOffsetY = 0.055 * unit;
          ctx.fillStyle = bg;
          ctx.fill();
          ctx.shadowColor = "transparent";
          ctx.clip();
          ctx.drawImage(logo, around, around, LOGO.size, LOGO.size);
        });
        return { art, w: full, h: full, half: LOGO.size / 2, tall: LOGO.size, x: (n - (length - 1) / 2) * (LOGO.size + LOGO.gap), y: LOGO.y, delay: n * 0.06, s: 0, v: 0, phase: n * 0.8 };
      });
    }

    async function load() {
      const layouts = phone.matches ? KEY_PAIRS : KEY_ROW;
      try {
        const next = layouts.map((layout) => {
          const file = (name) => `assets/keys/${layout.name}-${name}.webp?v=${KEY_VERSION}`;
          const all = (kind) => Array.from({ length: layout.count }, (_, n) => file(`${kind}-${n + 1}`));
          return { layout, base: file("board"), cutouts: all("key"), lights: all("light") };
        });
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
    async function build({ layout, base, cutouts, lights }, width, sharp, beside) {
      const k = (width / layout.w) * sharp;
      const unit = ((KEY_LENS * layout.zoom) / KEY_DISTANCE) * k;
      const made = { k, unit, lip: keyPoint(layout, 0, 0, -KEY_SLOT).y * k, keys: [] };
      const rows = (count) => Array.from({ length: count }, (_, row) => [0, row * layout.h, layout.cell, layout.h]);
      const [[ground], ...art] = await Promise.all([
        cutUp(base, [[0, 0, layout.w, layout.h]], k),
        ...cutouts.map((src, n) => Promise.all([cutUp(src, rows(2), k), cutUp(lights[n], rows(4), k)]).then((cells) => cells.flat())),
      ]);
      made.ground = ground;
      for (let n = 0; n < layout.count; n++) {
        const x = (n - (layout.count - 1) / 2) * KEY_PITCH;
        const home = keyPoint(layout, x, 0.3, 0);
        const [white, pink, shadow, pressed, fromLeft, fromRight] = art[n];
        made.keys.push({ x, left: (Math.round(home.x) - layout.cell / 2) * k, homeX: home.x * k, homeY: home.y * k, white, pink, shadow, pressed, fromLeft, fromRight, apps: [] });
        const service = SITE.services[layout.first + n];
        if (!service) continue;
        const apps = await makeApps(service, unit);
        // Keep the outer keys' logos on the page: the whole row moves over, so they stay evenly spaced
        const reach = Math.max(0, ...apps.map((a) => a.x + a.half)) + 0.1;
        const over = Math.min(Math.max(0, reach - (home.x * k) / unit), (width * sharp - home.x * k) / unit - reach);
        apps.forEach((a) => { a.x += over; });
        made.keys[n].apps = apps;
        await breathe();
      }
      made.dots = floorDots(layout, k, beside / k);
      return made;
    }

    let fitting = 0;
    let fitted = "";
    async function fit() {
      if (!boards.length) return;
      const run = ++fitting;
      const width = Math.min(section.clientWidth, Math.round(PAGE_WIDTH * grown()));
      const sharp = Math.min(window.devicePixelRatio || 1, 2, boards[0].layout.w / width);
      const beside = Math.round(((section.clientWidth - width) / 2) * sharp);
      const size = `${boards[0].layout.name} ${width} ${sharp} ${beside}`;
      if (size !== fitted) {
        const made = [];
        for (const b of boards) made.push(await build(b, width, sharp, beside));
        if (run !== fitting) return; // resized again meanwhile
        fitted = size;
        ratio = sharp;
        edge = beside;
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
        // The logos stay clear of the heading, or of the names in the row above
        const above = layout.first ? Math.max(...links.slice(0, layout.first).map((l) => bottom(l.lastElementChild))) : bottom(section.querySelector(".typed"));
        b.keys.forEach((art) => {
          const room = (b.top + art.homeY - above) / b.unit - 0.08;
          art.apps.forEach((a) => { a.top = Math.max(a.y, a.tall / 2 - room / 1.07); });
        });
      });
      canvas.width = Math.round(section.clientWidth * ratio);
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
    function floorDots(layout, k, beside) {
      const dots = [];
      const slots = Array.from({ length: layout.count }, (_, n) => (n - (layout.count - 1) / 2) * KEY_PITCH);
      const more = beside ? KEY_WAVE.grid * Math.ceil(KEY_WAVE.reach / KEY_WAVE.grid) : 0; // on past the keys on a big screen
      for (let z = -4.2; z < 4; z += KEY_WAVE.grid) {
        for (let x = -7 - more; x < 7 + more; x += KEY_WAVE.grid) {
          if (Math.abs(z) < KEY_SLOT + 0.06 && slots.some((s) => Math.abs(x - s) < KEY_SLOT + 0.06)) continue;
          const p = keyPoint(layout, x, 0, z);
          if (p.x > -beside && p.x < layout.w + beside) dots.push({ x, z, px: p.x * k, py: p.y * k, scale: p.scale });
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

    // The pieces can still be on their way when the section is reached. Nothing moves until they're here, then fit() starts it
    const built = () => boards.length > 0 && boards.every((b) => b.keys);

    function frame(now) {
      if (!built()) { raf = 0; return; }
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
      if (raf || !built()) return;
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
      boards.forEach((b) => { if (b.keys) { g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(b.ground, edge, b.top); } });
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
      const at = (x, y) => g.setTransform(1, 0, 0, 1, edge + x, b.top + y);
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
        g.setTransform(size, 0, 0, size, edge + x, b.top + y);
        g.globalAlpha = Math.min(1, s * 6);
        g.drawImage(a.art, (-a.w / 2) * unit, (-a.h / 2) * unit, a.w * unit, a.h * unit);
      }));

      // Keys, cut off where they go down behind the front edge of their slots
      g.save();
      at(0, 0);
      g.beginPath();
      g.rect(-edge, -b.top, canvas.width, b.top + b.lip);
      g.clip();
      mine.forEach(({ art, key }, n) => {
        if (key.phase === "waiting" || (key.phase === "falling" && key.wait > 0)) return;
        const p = keyPoint(layout, art.x, 0.3 + key.h, 0);
        const c = Math.cos(key.tilt) * p.scale;
        const s = Math.sin(key.tilt) * p.scale;
        g.setTransform(c, s, -s, c, edge + p.x * b.k, b.top + p.y * b.k);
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
      g.setTransform(1, 0, 0, 1, edge, w.board.top);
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
    let near = false;
    let missed = null; // where on the page the cursor went while they were off screen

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
      if (!near) { missed = { x: e.clientX, y: e.pageY }; return; }
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => lookAt(e.clientX, e.clientY));
    }, { passive: true });
    window.addEventListener("pointerdown", (e) => { lastPointer = Date.now(); lookAt(e.clientX, e.clientY); }, { passive: true });
    whileNear(svg, (now) => {
      near = now;
      if (near && missed) lookAt(missed.x, missed.y - scrollY);
      missed = null;
    });

    if (reduceMotion) return;
    // With no pointer for a while (phones, keyboard users), glance around on their own
    setInterval(() => {
      if (!near || motionPaused || Date.now() - lastPointer < IDLE_GLANCE_MS) return;
      const r = svg.getBoundingClientRect();
      const angle = Math.random() * Math.PI * 2;
      lookAt(r.left + r.width / 2 + Math.cos(angle) * 400, r.top + r.height / 2 + Math.sin(angle) * 400);
    }, IDLE_GLANCE_MS);
    setInterval(() => {
      if (!near || motionPaused) return;
      eyes.forEach((eye) => eye.classList.add("blink"));
      setTimeout(() => eyes.forEach((eye) => eye.classList.remove("blink")), 160);
    }, BLINK_MS);
  }

  /* ---------- Dot-matrix portrait (About): "Through the eye" of the duck ---------- */
  const DOT_PUSH_RADIUS = 90; // px around the cursor that dots react to
  const DOT_PUSH = 16; // max px a dot is pushed outward
  // Lengths are counted in dots of the portrait. The [from, to] pairs are parts of the scroll through the scene, from
  // 0 (the stage just pinned) to 1 (about to let go)
  const EYE = {
    appear: [-0.4, 0.3], // the portrait slowly comes out of the black. In screens of scroll: 0 is when the stage pins
    grow: [-0.3, 0.66], // it grows from `small` to its full size. In screens too
    small: 0.3,
    zoom: [0.2, 0.44], // you close in on the duck's eye, until it's `closeUp` times as big
    closeUp: 13,
    split: [3.6, 8.5], // how big it is while the dots split into finer ones
    fly: [0.49, 0.74], // you fly in through the pupil, past the dots, until the last dot fills the screen
    last: [0.4, 0.65], // the last dot, a pink one, shows up in this part of the flight
    land: [0.76, 0.93], // the pink shrinks into the line's full stop
    lens: 124, // how far away the portrait is
    deep: 198, // how far the dots scatter. The last one waits at the end
    trail: 10, // how long a tail they fly with
    dot: 1.1, // the last one's radius
    maxPixels: 6e6,
  };
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const smoothstep = (v) => v * v * (3 - 2 * v);

  // One dot, drawn as a round head with a tail to where it was a moment ago
  const EYE_DOT_VERTEX = `
    precision highp float;
    attribute vec2 aCorner;
    attribute vec3 aDot; // place (from the eye) and radius
    attribute vec3 aFrom; // the same, of the dot it splits off from
    attribute vec4 aColor; // and what it is: 0 a dot of the portrait, 0.5 one that splits, 1 one that it splits into
    attribute vec2 aOwn; // how far back it scatters, how late it is
    uniform vec2 uSize, uMiddle;
    uniform vec4 uCamera; // place, how deep in, and how deep in a moment ago
    uniform vec4 uCursor; // place, reach, strength
    uniform vec4 uScene; // how much has appeared, how far they've split, how far the flight is, how deep in it starts
    uniform float uLens;
    uniform vec2 uPixel; // size of a screen pixel, and how far the cursor pushes
    varying vec2 vAt;
    varying vec4 vShape;
    varying vec3 vColor;
    vec3 seen(vec3 spot, float back, float camera) {
      float away = back - camera;
      if (away < 0.7) return vec3(0.0, 0.0, -1.0);
      float k = uLens / away;
      return vec3(uMiddle + (spot.xy - uCamera.xy) * k, spot.z * k);
    }
    void main() {
      vColor = aColor.rgb;
      bool fine = aColor.a > 0.7;
      float flight = uScene.z, back = 0.0, light = uScene.x * 1.3 - aOwn.y;
      vec3 spot = aDot;
      if (fine) { // they split from the eye outwards, and shrink sooner than they part, so it never gets lighter
        float t = smoothstep(0.0, 1.0, uScene.y * 1.6 - length(aDot.xy) * 0.019);
        spot = vec3(mix(aFrom.xy, aDot.xy, t), mix(aDot.z, aFrom.z, pow(1.0 - t, 2.6)));
      }
      if (flight > 0.0) {
        back = aOwn.x;
        // The fine dots scatter along your line of sight, so the eye is whole until you move. The others, off the
        // screen by now, come up in the dark behind it
        if (fine) { spot *= 1.0 - back / uScene.w; spot.z *= 1.0 - flight * 0.5; light = 1.0; }
        else { spot.z *= 0.6; light = flight * 4.0 - aOwn.y * 3.0; }
      } else if (fine ? uScene.y <= 0.0 : aColor.a > 0.3 && uScene.y > 0.0) light = -1.0;
      if (light <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      light = smoothstep(0.0, 1.0, light);
      vec3 head = seen(spot, back, uCamera.z);
      vec3 tail = seen(spot, back, uCamera.w);
      head.z *= 0.5 + 0.5 * light;
      vec2 from = head.xy - uCursor.xy;
      float far = length(from);
      float push = uCursor.w * pow(max(0.0, 1.0 - far / uCursor.z), 2.0);
      vec2 moved = from / max(far, 1.0) * push * uPixel.y;
      head.xy += moved;
      head.z *= 1.0 + push * 0.6;
      vec2 way = head.xy - tail.xy - moved;
      float len = tail.z < 0.0 ? 0.0 : length(way);
      if (len < head.z * 0.7) { len = 0.0; way = vec2(1.0, 0.0); } else way /= len;
      float side = head.z + uPixel.x;
      vAt = vec2(mix(-max(len + uPixel.x, side), side, aCorner.x), (aCorner.y * 2.0 - 1.0) * side);
      vShape = vec4(len, head.z, uPixel.x, min(1.0, head.z / uPixel.x * 1.6) * light);
      vec2 at = (head.xy + way * vAt.x + vec2(-way.y, way.x) * vAt.y) / uSize * 2.0 - 1.0;
      gl_Position = head.z < uPixel.x * 0.12 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(at.x, -at.y, 0.0, 1.0);
    }`;
  const EYE_DOT_FRAGMENT = `
    precision highp float;
    varying vec2 vAt;
    varying vec4 vShape;
    varying vec3 vColor;
    void main() {
      float t = vShape.x > 0.0 ? clamp(-vAt.x / vShape.x, 0.0, 1.0) : 0.0;
      float off = length(vAt + vec2(t * vShape.x, 0.0)) - vShape.y * (1.0 - t);
      gl_FragColor = vec4(vColor, 1.0) * clamp(0.5 - off / vShape.z, 0.0, 1.0) * vShape.w;
    }`;
  // The pink dot
  const EYE_PINK_VERTEX = `
    attribute vec2 aCorner;
    void main() { gl_Position = vec4(aCorner * 2.0 - 1.0, 0.0, 1.0); }`;
  const EYE_PINK_FRAGMENT = `
    precision highp float;
    uniform vec3 uDisc; // place (from the bottom left), radius
    uniform vec3 uColor;
    void main() {
      gl_FragColor = vec4(uColor, 1.0) * clamp(0.5 + uDisc.z - length(gl_FragCoord.xy - uDisc.xy), 0.0, 1.0);
    }`;

  /** The portrait's dots (about-map.js). Places are counted from the eye; `from` is the dot a fine one splits off from. */
  function readPortrait(map) {
    const bytes = (text) => {
      const raw = atob(text), out = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
      return out;
    };
    const colors = map.colors.split(" ").map((hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)));
    const white = [255, 255, 255];
    const grids = [];
    map.layers.forEach((layer) => {
      const tints = layer.tints && bytes(layer.tints);
      let n = 0;
      const dots = []; // with gaps where there are none
      bytes(layer.dots).forEach((size, i) => {
        if (!size) return;
        dots[i] = {
          x: layer.from[0] + ((i % layer.columns) + 0.5) / layer.per - map.eye[0],
          y: layer.from[1] + (Math.floor(i / layer.columns) + 0.5) / layer.per - map.eye[1],
          r: size / 510 / layer.per,
          color: tints ? colors[tints[n++]] : white,
          fine: Boolean(layer.near),
          from: null,
          splits: false,
        };
      });
      grids.push({ ...layer, dots });
    });
    const coarse = grids.filter((grid) => !grid.near).reverse(); // the duck stands in front
    const under = (x, y) => {
      for (const { from, per, columns, rows, dots } of coarse) {
        const column = Math.floor((x + map.eye[0] - from[0]) * per), row = Math.floor((y + map.eye[1] - from[1]) * per);
        const dot = column >= 0 && row >= 0 && column < columns && row < rows && dots[row * columns + column];
        if (dot) return dot;
      }
      return null;
    };
    const all = grids.flatMap((grid) => grid.dots.filter(Boolean));
    all.forEach((dot) => {
      if (!dot.fine) return;
      dot.from = under(dot.x, dot.y);
      if (dot.from) dot.from.splits = true;
    });
    return all;
  }

  function setupDotPortrait() {
    const scene = document.querySelector("[data-eye-scene]");
    const stage = scene.querySelector(".eye-stage");
    const wrap = scene.querySelector("[data-dots-wrap]");
    const canvas = wrap.querySelector("[data-dots]");
    const line = scene.querySelector("[data-eye-line]");
    const stop = line.querySelector(".eye-stop");
    const map = SITE.about && SITE.about.map;
    if (!map) { wrap.remove(); scene.classList.add("is-still"); return; }

    const dots = readPortrait(map);
    const coarse = dots.filter((d) => !d.fine);
    const middle = { x: map.middle[0] - map.eye[0], y: map.middle[1] - map.eye[1] }; // of the portrait, from the eye
    const pixels = (w, h) => Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(EYE.maxPixels / (w * h)));

    // The flight is motion you scroll through, so visitors who asked for less motion (and browsers without WebGL) get
    // the portrait holding still, with the line under it
    const gl = reduceMotion ? null : canvas.getContext("webgl", { antialias: false, failIfMajorPerformanceCaveat: true });
    if (!gl) {
      scene.classList.add("is-still");
      const draw = () => {
        const w = wrap.clientWidth, h = wrap.clientHeight;
        if (!w || !h) return;
        const scale = pixels(w, h);
        canvas.width = Math.round(w * scale);
        canvas.height = Math.round(h * scale);
        const ctx = canvas.getContext("2d");
        const cell = Math.min(canvas.width / map.view[0], canvas.height / map.view[1]);
        coarse.forEach((d) => {
          ctx.fillStyle = `rgb(${d.color})`;
          ctx.beginPath();
          ctx.arc(canvas.width / 2 + (d.x - middle.x) * cell, canvas.height / 2 + (d.y - middle.y) * cell, d.r * cell, 0, Math.PI * 2);
          ctx.fill();
        });
      };
      draw();
      window.addEventListener("resize", draw);
      return;
    }

    const pink = getComputedStyle(stop).color.match(/[\d.]+/g).slice(0, 3).map((v) => v / 255);
    const corners = [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]];
    // Six corners for each dot, 40 bytes a corner: the corner, the dot, the one it splits off from, colour, its own numbers
    const data = new ArrayBuffer(dots.length * 240);
    const floats = new Float32Array(data), small = new Uint8Array(data);
    dots.forEach((d, i) => {
      const at = i * 60, byte = at * 4;
      floats[at + 1] = d.x;
      floats[at + 2] = d.y;
      floats[at + 3] = d.r;
      floats[at + 4] = (d.from || d).x;
      floats[at + 5] = (d.from || d).y;
      floats[at + 6] = d.from ? d.from.r : 0;
      for (let c = 0; c < 3; c++) small[byte + 28 + c] = d.color[c];
      small[byte + 31] = d.fine ? 255 : d.splits ? 128 : 0;
      floats[at + 8] = Math.random() ** 1.4 * (d.fine ? 0.7 : 1) * EYE.deep;
      floats[at + 9] = Math.random() * 0.3;
      // The other corners are the same but for the corner itself
      small.copyWithin(byte + 40, byte, byte + 40);
      small.copyWithin(byte + 80, byte, byte + 80);
      small.copyWithin(byte + 160, byte, byte + 80);
      for (let c = 0; c < 6; c++) {
        small[byte + c * 40] = corners[c][0];
        small[byte + c * 40 + 1] = corners[c][1];
      }
    });
    let face, disc;
    const build = () => {
      const program = (vertex, fragment) => {
        const p = gl.createProgram();
        [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].forEach(([type, source]) => {
          const shader = gl.createShader(type);
          gl.shaderSource(shader, source);
          gl.compileShader(shader);
          gl.attachShader(p, shader);
        });
        gl.bindAttribLocation(p, 0, "aCorner");
        gl.linkProgram(p);
        const at = {};
        for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
          const { name } = gl.getActiveUniform(p, i);
          at[name] = gl.getUniformLocation(p, name);
        }
        return { p, at };
      };
      face = program(EYE_DOT_VERTEX, EYE_DOT_FRAGMENT);
      disc = program(EYE_PINK_VERTEX, EYE_PINK_FRAGMENT);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const byte = gl.UNSIGNED_BYTE;
      [["aCorner", 2, byte, 0], ["aDot", 3, gl.FLOAT, 4], ["aFrom", 3, gl.FLOAT, 16], ["aColor", 4, byte, 28], ["aOwn", 2, gl.FLOAT, 32]].forEach(([name, size, type, offset]) => {
        const at = gl.getAttribLocation(face.p, name);
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, size, type, name === "aColor", 40, offset);
      });
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    };

    let size = { w: 0, h: 0, scale: 1 };
    let grow = 1; // on a big screen
    let navGap = 0; // the navbar floats over the top of the stage: the portrait centres in the space below it
    let end = { x: 0, y: 0, r: 1 }; // the line's full stop
    let progress = 0; // how far through the scene the scroll is, 0..1
    let shown = 0; // how much of the face has appeared, 0..1
    let closer = 0; // how far it has grown, 0..1
    let ready = true;
    let frame = 0;
    const cursor = { x: 0, y: 0, k: 0, on: false };

    const resize = () => {
      const w = wrap.clientWidth, h = wrap.clientHeight;
      // Laid out at zero size (e.g. loaded in a hidden frame): there's nothing to draw on yet, and throwing here would
      // stop the rest of the page's setup, intro included. A later resize sizes it.
      if (!w || !h) return;
      const scale = pixels(w, h);
      size = { w, h, scale };
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      grow = grown();
      navGap = parseFloat(getComputedStyle(stage).getPropertyValue("--nav")) * 16 * grow || 0; // it's in rem
      // Where the font draws the line's full stop
      const home = stage.getBoundingClientRect();
      const box = stop.getBoundingClientRect();
      const cs = getComputedStyle(stop);
      const pen = document.createElement("canvas").getContext("2d");
      pen.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const m = pen.measureText(".");
      end = {
        x: box.left - home.left + (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2,
        y: box.top - home.top + Math.round(m.fontBoundingBoxAscent ?? box.height * 0.75) - (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2,
        r: (m.actualBoundingBoxRight + m.actualBoundingBoxLeft + m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) / 4,
      };
    };

    // `progress` is 0 while the stage is just pinned, 1 as it's about to scroll away
    const measure = () => {
      const box = scene.getBoundingClientRect();
      const before = progress + shown + closer;
      progress = clamp01(-box.top / (box.height - stage.offsetHeight || 1));
      const screens = -box.top / innerHeight;
      shown = clamp01((screens - EYE.appear[0]) / (EYE.appear[1] - EYE.appear[0]));
      closer = clamp01((screens - EYE.grow[0]) / (EYE.grow[1] - EYE.grow[0]));
      return before !== progress + shown + closer;
    };

    const part = ([from, to]) => clamp01((progress - from) / (to - from));
    const draw = () => {
      frame = 0;
      const { w: W, h: H, scale } = size;
      if (!W || !ready) return;
      const land = part(EYE.land);
      const landed = land >= 1;
      stage.classList.toggle("is-out", land > 0);
      line.style.opacity = land > 0 ? 1 : 0;
      stop.style.opacity = landed ? 1 : 0;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, land > 0 ? 0 : 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (landed) return;

      const cx = W / 2, cy = (H + navGap) / 2;
      const reach = Math.hypot(cx, cy) * 1.05;
      const pinkDot = (x, y, r) => {
        gl.useProgram(disc.p);
        gl.uniform3f(disc.at.uDisc, x * scale, canvas.height - y * scale, r * scale);
        gl.uniform3fv(disc.at.uColor, pink);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      };
      // The pink has filled the screen: it shrinks into the full stop, each bit of scroll by the same share
      if (land > 0) {
        const t = smoothstep(land), way = smoothstep(clamp01((land - 0.1) / 0.9));
        pinkDot(cx + (end.x - cx) * way, cy + (end.y - cy) * way, reach * (end.r / reach) ** t);
        return;
      }

      const cell = Math.min(W / map.view[0], (H - navGap) / map.view[1]);
      const lens = EYE.lens * cell;
      const zoom = smoothstep(part(EYE.zoom));
      const fly = part(EYE.fly);
      // It comes closer by the same share with each bit of scroll
      const big = EYE.small ** (1 - smoothstep(closer)) * EYE.closeUp ** zoom;
      const split = clamp01(Math.log(big / EYE.split[0]) / Math.log(EYE.split[1] / EYE.split[0]));
      const start = -EYE.lens / big;
      const deep = start + (EYE.deep - start) * (0.7 * fly + 0.3 * (1 - (1 - fly) ** 1.6));
      // The eye glides to the middle of the screen while it grows
      const aside = (1 - zoom) / EYE.closeUp ** zoom;
      const camera = [middle.x * aside, middle.y * aside, deep, deep - (fly ? EYE.trail * Math.sin(Math.PI * Math.min(1, fly * 1.15)) : 0)];
      const strength = 1 - clamp01(fly * 6); // the cursor lets go as you fly in
      cursor.k += ((cursor.on ? strength : 0) - cursor.k) * 0.18;
      const settled = Math.abs((cursor.on ? strength : 0) - cursor.k) < 0.01;
      gl.useProgram(face.p);
      gl.uniform2f(face.at.uSize, W, H);
      gl.uniform2f(face.at.uMiddle, cx, cy);
      gl.uniform4f(face.at.uCamera, ...camera);
      gl.uniform4f(face.at.uCursor, cursor.x, cursor.y, DOT_PUSH_RADIUS * grow, cursor.k);
      gl.uniform4f(face.at.uScene, shown, split, fly, start);
      gl.uniform1f(face.at.uLens, lens);
      gl.uniform2f(face.at.uPixel, 1 / scale, DOT_PUSH * grow);
      gl.drawArrays(gl.TRIANGLES, 0, (split > 0 ? dots.length : coarse.length) * 6); // the fine ones come last

      // The last dot waits at the far end, where the eye was, and fills the screen
      const k = lens / Math.max(EYE.deep - deep, 0.01);
      const r = Math.min(reach * 2, EYE.dot * k * smoothstep(clamp01((fly - EYE.last[0]) / (EYE.last[1] - EYE.last[0]))));
      if (r > 0.1) pinkDot(cx - camera[0] * k, cy - camera[1] * k, r);
      if (!settled) kick();
    };
    const kick = () => { if (!frame) frame = requestAnimationFrame(draw); };

    build();
    resize();
    measure();
    draw();
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); ready = false; });
    canvas.addEventListener("webglcontextrestored", () => { build(); ready = true; kick(); });
    // Off screen the numbers sit at 0 or 1, so nothing redraws
    window.addEventListener("scroll", () => { if (measure()) kick(); }, { passive: true });
    canvas.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      const r = canvas.getBoundingClientRect();
      Object.assign(cursor, { x: e.clientX - r.left, y: e.clientY - r.top, on: true });
      kick();
    });
    canvas.addEventListener("pointerleave", () => { cursor.on = false; kick(); });
    const again = () => { resize(); measure(); draw(); };
    document.fonts.ready.then(again);
    let resizeTimer = 0;
    window.addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(again, 150);
    });
  }

  /* ---------- "Always building" ring shake ---------- */
  function setupShake() {
    if (!hasGsap || reduceMotion) return;
    const target = document.querySelector(".since");
    let near = false;
    whileNear(target, (now) => { near = now; });
    setInterval(() => {
      if (!near || motionPaused) return;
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
      // It only gets frames while it's gliding. Otherwise it would keep the page busy all the time, even at rest
      let raf = 0;
      let gap = 1000 / 60; // between two frames on this screen
      const glide = (t) => {
        if (lenis.time) gap = Math.min(50, Math.max(1, t - lenis.time));
        else lenis.time = t - gap; // as if it had been running all along
        lenis.raf(t);
        raf = lenis.animate.isRunning ? requestAnimationFrame(glide) : 0;
        if (!raf) lenis.time = 0;
      };
      lenis.wake = () => { if (!raf && lenis.animate.isRunning) raf = requestAnimationFrame(glide); };
      window.addEventListener("wheel", lenis.wake, { passive: true });
    }
  }
  function setupAnchors() {
    document.querySelectorAll('a[href^="#"]').forEach((a) => {
      a.addEventListener("click", (e) => {
        const target = document.querySelector(a.getAttribute("href"));
        if (!target) return;
        e.preventDefault();
        closeMenu();
        if (lenis) { lenis.scrollTo(target, { offset: NAV_OFFSET * grown() }); lenis.wake(); }
        else window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY + NAV_OFFSET * grown() });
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
      btn.dataset.copy = SITE.email;
      btn.lastChild.textContent = ` ${SITE.email}`;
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
      if (box.scrollHeight > box.clientHeight) box.style.height = `${Math.min(box.scrollHeight, CHAT_BOX_MAX_PX * grown())}px`;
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

  /** The project's logo: bare on a page in its own colours (`picture`), else as an app icon. Without one, its dotted initial. */
  function projectMedia(index, picture) {
    const media = el("div", "ps-media");
    media.setAttribute("aria-hidden", "true");
    const p = SITE.projects[index];
    const { bg, art } = ART.icon(p, index);
    if (picture) media.appendChild(picture);
    else if (art) {
      const icon = el("div", "ps-icon");
      icon.style.background = bg;
      icon.innerHTML = `<svg viewBox="0 0 100 100">${art}</svg>`;
      media.appendChild(icon);
    } else media.appendChild(el("span", "ps-initial", p.name[0]));
    return media;
  }

  /** Fill the sheet with one project's details; returns the parts to stagger in. */
  function renderProjectBody(body, index, picture) {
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

    const media = projectMedia(index, picture);
    body.append(top, info, media, foot);
    return [...parts, stack, media, foot];
  }

  /* ---------- Hero posters open into their project: the poster flies onto the page while its colour floods the window,
     and on the way its paper and words fade, until only the logo is left ---------- */
  const POSTER_OPEN_S = 0.95;
  const POSTER_CLOSE_S = 0.75;
  /** Sets off at once and settles slowly, like a spring that never overshoots. */
  const settle = (t) => (1 - (1 + 9 * t) * Math.exp(-9 * t)) / (1 - 10 * Math.exp(-9));

  /**
   * The poster on its way between the wall (p = 0) and the page (p = 1). It is a copy, so the real two only have to hide.
   * @param {HTMLElement} btn the poster on the wall
   * @param {HTMLElement} picture the same poster on the page, where only its logo shows
   */
  function posterFlight(layer, sheet, btn, picture) {
    const middle = (box) => [box.left + box.width / 2, box.top + box.height / 2];
    const turned = (node) => { const m = new DOMMatrix(getComputedStyle(node).transform); return { by: Math.atan2(m.b, m.a), size: Math.hypot(m.a, m.b) }; };
    const item = btn.parentElement;
    const drawing = btn.querySelector("svg");
    // On the wall it can be turned: a little under the cursor, and more while the posters gather into their pile
    const [pile, hover] = [turned(item), turned(drawing)];
    const turn = pile.by + hover.by;
    const [w, h] = [btn.offsetWidth * pile.size * hover.size, btn.offsetHeight * pile.size * hover.size];
    const [x, y] = middle(drawing.getBoundingClientRect());
    const page = sheet.getBoundingClientRect();
    const box = picture.getBoundingClientRect();
    const [toX, toY] = middle(box);
    const size = w / picture.offsetWidth;
    const lean = Math.max(-0.11, Math.min(0.11, ((toX - x) / innerWidth) * 0.22));
    // The colour starts out just inside the poster's edges, so it stays behind a turned one
    const [inW, inH] = [w - h * Math.abs(Math.sin(turn)), h - w * Math.abs(Math.sin(turn))];
    const gap = { left: x - inW / 2 - page.left, top: y - inH / 2 - page.top, right: page.right - x - inW / 2 };
    // The other posters step aside
    const posters = [...item.parentElement.children].filter((li) => li.firstElementChild);
    const others = posters.filter((li) => li !== item).map((li) => ({ li, side: Math.sign(posters.indexOf(li) - posters.indexOf(item)) }));

    const flyer = picture.cloneNode(true);
    flyer.classList.add("ps-flyer");
    const home = layer.getBoundingClientRect();
    Object.assign(flyer.style, { width: `${picture.offsetWidth}px`, height: `${picture.offsetHeight}px`, left: `${toX - picture.offsetWidth / 2 - home.left}px`, top: `${toY - picture.offsetHeight / 2 - home.top}px` });
    layer.appendChild(flyer);
    const paper = flyer.querySelector(".ps-paper");
    // The colour is a plain sheet of its own that only moves and scales, which even slow phones can do smoothly
    const flood = el("div", "ps-flood");
    layer.prepend(flood);
    sheet.classList.add("is-bare");
    picture.classList.add("is-out");
    btn.classList.add("is-out");

    const flight = {
      p: 0,
      bare: false, // without its paper all the way
      /** When the colour, on its way out, has come near these sides of the page (seconds). */
      reaches(...sides) {
        let t = 0.2;
        while (t < 0.7 && sides.some((side) => gap[side] * (1 - settle(t)) > (side === "top" ? 16 : 56))) t += 0.02;
        return t * POSTER_OPEN_S;
      },
      place() {
        const q = 1 - flight.p;
        flyer.style.transform = `translate3d(${((x - toX) * q).toFixed(2)}px,${((y - toY) * q).toFixed(2)}px,0) rotate(${(turn * q + lean * Math.sin(Math.PI * flight.p)).toFixed(4)}rad) scale(${(1 + (size - 1) * q).toFixed(4)})`;
        paper.style.opacity = flight.bare ? 0 : Math.min(1, q * 1.6).toFixed(3);
        flood.style.transform = `translate3d(${(gap.left * q).toFixed(2)}px,${(gap.top * q).toFixed(2)}px,0) scale(${(1 + (inW / page.width - 1) * q).toFixed(4)},${(1 + (inH / page.height - 1) * q).toFixed(4)})`;
        others.forEach(({ li, side }) => { li.style.translate = `${(side * innerWidth * 0.14 * flight.p).toFixed(1)}px`; });
      },
      /** Hands over to the real poster: the one on the page, or (`onWall`) the one on the wall. */
      land(onWall) {
        flyer.remove();
        flood.remove();
        sheet.classList.remove("is-bare");
        picture.classList.remove("is-out");
        if (onWall) btn.classList.remove("is-out");
        others.forEach(({ li }) => { li.style.translate = ""; });
      },
    };
    return flight;
  }

  /** @param {Element[]} parts the page's parts, which come in once its colour has reached them */
  function posterOpen(layer, sheet, flight, parts, done) {
    const words = splitHeadlineWords(sheet.querySelector("h2"));
    const closeBtn = sheet.querySelector(".close-btn");
    gsap.killTweensOf([layer, closeBtn]);
    const left = flight.reaches("left");
    flight.place();
    return gsap.timeline()
      .to(flight, { p: 1, duration: POSTER_OPEN_S, ease: settle, onUpdate: flight.place, onComplete: done }, 0)
      .fromTo(sheet.querySelector(".ps-top"), { opacity: 0 }, { opacity: 1, duration: 0.3, ease: "none" }, flight.reaches("left", "top"))
      .fromTo(words, { yPercent: 120, rotate: 10, opacity: 0 }, { yPercent: 0, rotate: 0, opacity: 1, duration: 0.6, stagger: 0.08, ease: "back.out(1.8)" }, left)
      .fromTo(parts.filter((part) => !part.matches(".ps-media")), { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, stagger: 0.06, ease: "power3.out" }, left + 0.1)
      .fromTo(closeBtn, { scale: 0, rotate: -180 }, { scale: 1, rotate: 0, duration: 0.6, ease: "back.out(2.2)" }, flight.reaches("right", "top"))
      .fromTo(layer, { "--veil": 0 }, { "--veil": 1, duration: 0.2, ease: "none" }, POSTER_OPEN_S - 0.25);
  }

  /** @param {boolean} same the wall has this very poster (it may not, after Next project) */
  function posterClose(layer, sheet, flight, same, done) {
    flight.bare = !same;
    flight.place();
    const fold = gsap.timeline({ onComplete: done })
      .to(layer, { "--veil": 0, duration: 0.1, ease: "none" }, 0)
      .to(sheet.querySelector(".ps-body"), { opacity: 0, duration: 0.12, ease: "power1.out" }, 0)
      .to(sheet.querySelector(".close-btn"), { scale: 0, rotate: -90, duration: 0.12, ease: "power1.in" }, 0)
      .to(flight, { p: 0, duration: POSTER_CLOSE_S, ease: settle, onUpdate: flight.place }, 0.06);
    if (!same) fold.to(layer, { opacity: 0, duration: 0.25, ease: "none" });
    return fold;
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
    // Opened from the wall of posters: the page wears the poster's colours and fills the window
    let fromWall = false;
    let current = 0;
    let flight = null; // the poster in the air
    let moving = null; // its timeline

    const wallPoster = (index) => document.querySelector(`.poster[data-open-project="${index}"]`);
    const show = (index) => {
      current = index;
      const look = fromWall && ART.poster(SITE.projects[index], index);
      layer.classList.toggle("is-poster", fromWall);
      sheet.classList.toggle("is-dark", Boolean(look) && ART.isDark(look.bg));
      layer.style.setProperty("--sheet", look ? look.bg : SHEET_COLORS[index % SHEET_COLORS.length]);
      if (!look) return renderProjectBody(body, index);
      sheet.style.setProperty("--title", look.ink);
      sheet.style.setProperty("--line", look.ink2 || look.ink);
      const picture = el("div", "ps-poster");
      picture.style.setProperty("--middle", look.middle);
      const paper = posterDrawing(index, "paper");
      paper.classList.add("ps-paper");
      picture.append(paper, posterDrawing(index, "logo"));
      return renderProjectBody(body, index, picture);
    };
    const takeOff = () => posterFlight(layer, sheet, opener, body.querySelector(".ps-poster"));
    const landOnPage = () => {
      if (flight) flight.land();
      flight = null;
    };
    const open = (btn) => {
      opener = btn;
      closing = false;
      fromWall = btn.matches(".poster");
      const parts = show(Number(btn.dataset.openProject));
      layer.hidden = false;
      if (lenis) lenis.stop();
      document.body.style.overflow = "hidden";
      if (animate && fromWall) {
        flight = takeOff();
        moving = posterOpen(layer, sheet, flight, parts, landOnPage);
      } else if (animate) inkOpen(layer, sheet, opener, parts);
      closeBtn.focus({ preventScroll: true });
    };
    const finishClose = () => {
      layer.hidden = true;
      if (flight) flight.land(true);
      flight = null;
      if (fromWall && animate) gsap.set([layer, body], { clearProps: "opacity,--veil" });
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
      if (fromWall) {
        if (moving) moving.kill();
        const same = Number(opener.dataset.openProject) === current;
        if (!flight) { flight = takeOff(); flight.p = 1; } // else it turns back in mid-air
        if (!same) opener.classList.remove("is-out"); // the page's poster lands on another one, and fades
        moving = posterClose(layer, sheet, flight, same, finishClose);
        return;
      }
      inkClose(layer, sheet, target, finishClose);
    };

    document.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-open-project]");
      if (btn) { open(btn); return; }
      const nextBtn = e.target.closest("[data-next-project]");
      if (!nextBtn || closing) return;
      if (fromWall) {
        if (moving) moving.progress(1);
        // Next may bring up another poster from the wall: that's where the page then folds back to
        const own = wallPoster(Number(nextBtn.dataset.nextProject));
        if (own) {
          opener.classList.remove("is-out");
          opener = own;
          if (animate) opener.classList.add("is-out");
          const row = opener.closest("[data-posters]"); // on phones the posters are a row to swipe
          row.scrollLeft = opener.parentElement.offsetLeft - (row.clientWidth - opener.offsetWidth) / 2;
        }
      }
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
      const progress = Math.max(0, (link.offsetLeft - sets[0].offsetLeft - 32 * grown()) / sets[0].offsetWidth);
      sets.forEach((set) => set.getAnimations().forEach((anim) => { anim.currentTime = progress * anim.effect.getTiming().duration; }));
    });
  }

  /* ---------- Open source: a board of tiles with numbers from GitHub ---------- */
  // It draws the numbers saved in SITE.github at once, then swaps in the live ones from api/github.js, which it asks for
  // a little before the board scrolls into view. Every tile plays its own entrance the first time it is seen
  const BOARD = {
    ask: "/api/github",
    languages: { TypeScript: "#1f49ff", Kotlin: "#d747a7", "C#": "#1f9d4a" }, // every other language is black "Others"
    steps: [1, 4, 10, 20], // updates in a day from which a square gets its next, darker pink
    pinks: ["#eceef1", "#ffc4e6", "#ff8fce", "#e254ab", "#a81f79"],
    wave: { column: 24, row: 14, pop: 420 }, // ms between two squares popping in, and how long each takes
    count: 1100, // ms a number takes to count up
  };

  function renderBoard() {
    const box = document.querySelector("[data-board]");
    if (!box || !SITE.github) return;
    const calm = () => reduceMotion || motionPaused;
    const written = new Intl.NumberFormat("en"); // made once: making one takes far longer than using it
    const plural = (n, word) => `${written.format(n)} ${word}${n === 1 ? "" : "s"}`;
    // Projects that are hidden, or without a link to their code, stay off the board
    const items = SITE.github.projects.flatMap((item) => {
      const index = SITE.projects.findIndex((p) => p.name === item.project && p.source);
      if (index < 0) return [];
      const { source } = SITE.projects[index];
      const { bg, ink, letter, art } = ART.icon(SITE.projects[index], index);
      const drawing = art || `<text class="icon-letter" x="50" y="78" text-anchor="middle" fill="${ink}">${letter.replace(/[&<]/g, "")}</text>`;
      return [{ ...item, url: source, repo: source.split("/").pop(), bg, svg: `<svg viewBox="0 0 100 100" aria-hidden="true">${drawing}</svg>` }];
    });
    if (!items.length) return;
    let { days, repos } = SITE.github;

    const tile = (kind, title, tag = "div") => {
      const node = el(tag, `tile tile-${kind}`);
      const head = el("p", "tile-title", title);
      node.append(head);
      box.append(node);
      return { node, head };
    };
    const outside = (link, url) => { link.href = url; link.target = "_blank"; link.rel = "noopener"; };

    /** A number that counts up when its tile is first seen, and glides on if a newer one comes in */
    function counter(node) {
      let shown = 0, goal = 0, raf = 0, seen = false;
      const put = (n) => {
        shown = n;
        const text = written.format(Math.round(n));
        if (node.textContent !== text) node.textContent = text;
      };
      const run = () => {
        cancelAnimationFrame(raf);
        if (calm()) { put(goal); return; }
        const from = shown, start = performance.now();
        const step = (now) => {
          const t = calm() ? 1 : Math.min(1, Math.max(0, (now - start) / BOARD.count));
          put(from + (goal - from) * (1 - (1 - t) ** 4));
          if (t < 1) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      };
      return {
        set(n) { goal = n; node.setAttribute("data-value", String(n)); if (seen) run(); },
        play() { seen = true; run(); },
      };
    }

    /* Activity: a square for each day, a column for each week. One canvas, as 180 squares moving by themselves stutter */
    const activity = tile("activity", "My last six months");
    const total = el("span", "tile-total"), totalNumber = el("b");
    total.append(totalNumber, " updates");
    activity.head.append(total);
    const grid = el("canvas", "days"), months = el("div", "months"), tip = el("div", "day-tip");
    grid.setAttribute("role", "img");
    months.setAttribute("aria-hidden", "true");
    tip.setAttribute("aria-hidden", "true");
    activity.node.append(grid, months, tip);
    const totalCount = counter(totalNumber);
    const paper = grid.getContext("2d");
    let squares = [], weeks = 1, cell = 0, space = 0, waved = calm() ? Infinity : 0, pointed = -1;
    const waveEnd = () => weeks * BOARD.wave.column + 7 * BOARD.wave.row + BOARD.wave.pop;
    function paint() {
      paper.clearRect(0, 0, grid.width, grid.height);
      squares.forEach(({ level }, i) => {
        const week = Math.floor(i / 7), day = i % 7;
        const t = Math.min(1, (waved - week * BOARD.wave.column - day * BOARD.wave.row) / BOARD.wave.pop);
        if (t <= 0) return;
        const size = cell * (1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2) * (i === pointed ? 1 + space / cell : 1); // eases out past full size and back
        paper.globalAlpha = Math.min(1, t * 2);
        paper.fillStyle = BOARD.pinks[level];
        paper.beginPath();
        const edge = space + (cell - size) / 2, square = [week * (cell + space) + edge, day * (cell + space) + edge, size, size];
        if (paper.roundRect) paper.roundRect(...square, size * 0.28); else paper.rect(...square); // older phones get plain corners
        paper.fill();
      });
    }
    /** Fits the squares to the tile. The canvas is a gap larger on every side, so a square can grow at the edge */
    function fit() {
      const width = months.clientWidth;
      if (!width) return;
      const scale = Math.min(3, window.devicePixelRatio || 1);
      space = Math.min(4 * grown(), Math.max(2, width * 0.0065));
      cell = (width - space * (weeks - 1)) / weeks;
      const full = [width + space * 2, cell * 7 + space * 8];
      grid.width = Math.round(full[0] * scale);
      grid.height = Math.round(full[1] * scale);
      grid.style.width = `${full[0]}px`;
      grid.style.height = `${full[1]}px`;
      grid.style.margin = `auto ${-space}px ${-space}px`;
      months.style.columnGap = `${space}px`;
      paper.setTransform(grid.width / full[0], 0, 0, grid.height / full[1], 0, 0);
      paint();
    }
    function wave() {
      const start = performance.now();
      const step = (now) => {
        waved = calm() ? Infinity : Math.max(0, now - start);
        paint();
        if (waved < waveEnd()) requestAnimationFrame(step); else waved = Infinity;
      };
      requestAnimationFrame(step);
    }
    let fitted = false; // the observer calls fit for the first time, once the page has been laid out
    if ("ResizeObserver" in window) new ResizeObserver(() => { fitted = true; fit(); }).observe(months);
    else { fitted = true; window.addEventListener("resize", fit); }
    function drawDays() {
      const { until, counts } = days;
      const first = new Date(`${until}T00:00:00Z`);
      first.setUTCDate(first.getUTCDate() - counts.length + 1);
      weeks = Math.ceil(counts.length / 7);
      box.style.setProperty("--weeks", String(weeks));
      months.textContent = "";
      const starts = []; // where each month begins: its first week and its name
      let month = -1;
      squares = counts.map((count, i) => {
        const date = new Date(first);
        date.setUTCDate(date.getUTCDate() + i);
        const week = Math.floor(i / 7);
        if (i % 7 === 0 && date.getUTCMonth() !== month) {
          month = date.getUTCMonth();
          starts.push([Math.floor(i / 7), date.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })]);
        }
        return { level: BOARD.steps.filter((step) => count >= step).length, count, date };
      });
      // A month's name goes under its first full week, unless the next month or the edge is too close to leave room
      starts.forEach(([week, name], i) => {
        if ((starts[i + 1]?.[0] ?? weeks) - week < 2) return;
        const label = el("span", "", name);
        label.style.gridColumnStart = String(week + 1);
        months.append(label);
      });
      if (fitted) fit();
      const sum = counts.reduce((a, b) => a + b, 0);
      totalCount.set(sum);
      grid.setAttribute("aria-label", `${plural(sum, "update")} on GitHub in the last ${weeks} weeks, on ${plural(counts.filter(Boolean).length, "day")}`);
    }
    const showTip = (e) => {
      const from = activity.node.getBoundingClientRect(), at = grid.getBoundingClientRect(), pitch = cell + space;
      const week = Math.floor((e.clientX - at.left - space / 2) / pitch), day = Math.floor((e.clientY - at.top - space / 2) / pitch);
      const i = week >= 0 && day >= 0 && day < 7 ? week * 7 + day : -1;
      if (i === pointed) return;
      pointed = squares[i] ? i : -1;
      paint();
      tip.classList.toggle("is-on", pointed >= 0);
      if (pointed < 0) return;
      const { count, date } = squares[i];
      tip.textContent = `${count ? plural(count, "update") : "No updates"} on ${date.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })}`;
      const half = tip.offsetWidth / 2, middle = at.left - from.left + space + week * pitch + cell / 2;
      tip.style.left = `${Math.min(from.width - half - 8, Math.max(half + 8, middle)) - activity.node.clientLeft}px`;
      tip.style.top = `${at.top - from.top + space + day * pitch - activity.node.clientTop}px`;
    };
    const hideTip = () => { if (pointed < 0) return; pointed = -1; paint(); tip.classList.remove("is-on"); };
    grid.addEventListener("pointermove", showTip);
    grid.addEventListener("pointerdown", showTip);
    grid.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") hideTip(); });
    document.addEventListener("pointerdown", (e) => { if (e.target !== grid) hideTip(); });

    /* Two big numbers */
    const big = (kind, title) => {
      const { node } = tile(kind, title);
      const line = el("p", "tile-number"), number = el("span");
      line.append(number);
      node.append(line);
      return { line, count: counter(number) };
    };
    const projectCount = big("projects", "Open projects").count;
    const starTile = big("stars", "Stars so far"), starCount = starTile.count;
    const star = '<svg class="star" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.8 6 6.5.8-4.8 4.5 1.3 6.5-5.8-3.2-5.8 3.2 1.3-6.5-4.8-4.5 6.5-.8z" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
    starTile.line.insertAdjacentHTML("beforeend", star);

    /* The most starred project */
    const top = tile("top", "Most starred", "a");
    const topName = el("p", "tile-name"), topStars = el("p", "tile-rating"), topNumber = el("span"), topArt = el("div", "tile-art");
    topStars.innerHTML = star;
    topStars.append(topNumber);
    top.node.append(topName, topStars, topArt);
    const topCount = counter(topNumber);
    let best = null;
    function drawTop() {
      const next = items.reduce((a, b) => (b.stars > a.stars ? b : a));
      topCount.set(next.stars);
      top.node.setAttribute("aria-label", `Most starred: ${next.project}, ${plural(next.stars, "star")}. Open its code`);
      if (next === best) return;
      best = next;
      top.node.classList.toggle("is-dark", ART.isDark(next.bg));
      top.node.style.background = next.bg;
      topName.textContent = next.project;
      topArt.innerHTML = next.svg;
      outside(top.node, next.url);
    }

    /* Languages */
    const made = tile("made", "Made with");
    const bar = el("div", "made-bar"), key = el("ul", "made-key");
    bar.setAttribute("aria-hidden", "true");
    made.node.append(bar, key);
    function drawLanguages() {
      const names = [...Object.keys(BOARD.languages), "Others"];
      const counts = names.map((name) => items.filter((item) => (name === "Others" ? !BOARD.languages[item.language] : item.language === name)).length);
      bar.textContent = key.textContent = "";
      names.forEach((name, i) => {
        if (!counts[i]) return;
        const part = el("i"), row = el("li"), dot = el("i");
        for (const node of [part, dot]) node.style.background = BOARD.languages[name] || "#111";
        part.style.flexGrow = String(counts[i]);
        row.append(dot, name, el("b", "", String(counts[i])));
        key.append(row);
        bar.append(part);
      });
    }

    /* The icons: each opens its code. Pointing at one puts its name and what it does in the title */
    const pick = tile("pick", "Pick one to see its code");
    const hint = pick.head.textContent;
    const list = el("ul", "picks");
    pick.node.append(list);
    items.forEach((item, i) => {
      const row = el("li"), link = el("a", "pick"), face = el("span", "pick-icon");
      row.style.setProperty("--i", String(i));
      face.style.background = item.bg;
      face.innerHTML = item.svg;
      link.append(face, el("span", "pick-name", item.project));
      link.setAttribute("aria-label", `${item.project}: ${item.does}`);
      outside(link, item.url);
      link.item = item;
      row.append(link);
      list.append(row);
    });
    const more = el("li", "pick-more"), moreLink = el("a", "pick"), moreFace = el("span", "pick-icon");
    more.style.setProperty("--i", String(items.length));
    outside(moreLink, document.querySelector(".oss-all").href);
    moreLink.append(moreFace, el("span", "pick-name", "More"));
    more.append(moreLink);
    list.append(more);
    const say = (link) => {
      pick.head.textContent = "";
      if (!link) pick.head.textContent = hint;
      else if (link === moreLink) pick.head.textContent = moreLink.getAttribute("aria-label");
      else pick.head.append(el("b", "", link.item.project), ` ${link.item.does}`);
    };
    list.addEventListener("pointerover", (e) => { if (e.pointerType === "mouse") say(e.target.closest(".pick")); });
    list.addEventListener("pointerleave", () => say(null));
    list.addEventListener("focusin", (e) => { if (e.target.matches(":focus-visible")) say(e.target); });
    list.addEventListener("focusout", () => say(null));

    function draw() {
      drawDays();
      projectCount.set(items.length);
      starCount.set(items.reduce((sum, item) => sum + item.stars, 0));
      drawTop();
      drawLanguages();
      const others = Math.max(0, repos - items.length);
      more.hidden = !others;
      moreFace.textContent = `+${others}`;
      moreLink.setAttribute("aria-label", `${plural(others, "more project")} on GitHub`);
    }
    draw();

    /* Live numbers. Anything that doesn't look right is left out, and the saved number stays */
    const isCount = (n) => Number.isInteger(n) && n >= 0;
    async function refresh() {
      try {
        const answer = await fetch(BOARD.ask);
        if (!answer.ok) return;
        const live = await answer.json();
        if (live.repos) {
          const found = Object.keys(live.repos).length;
          items.forEach((item) => {
            const repo = live.repos[item.repo];
            if (isCount(repo?.stars)) item.stars = repo.stars;
            if (typeof repo?.language === "string") item.language = repo.language;
          });
          if (found >= items.length) repos = found;
        }
        const next = live.days;
        if (next && /^\d{4}-\d\d-\d\d$/.test(next.until) && next.counts?.length > 100 && next.counts.length <= 182 && next.counts.every(isCount)) days = next;
        draw();
      } catch { /* offline or blocked: the saved numbers stay */ }
    }

    const counters = new Map([[activity.node, totalCount], [box.querySelector(".tile-projects"), projectCount], [box.querySelector(".tile-stars"), starCount], [top.node, topCount]]);
    const enter = (node) => { node.classList.add("is-in"); counters.get(node)?.play(); if (node === activity.node) wave(); };
    const tiles = [...box.children];
    if (!("IntersectionObserver" in window)) { tiles.forEach(enter); refresh(); return; }
    new IntersectionObserver(([entry], observer) => { if (entry.isIntersecting) { observer.disconnect(); refresh(); } }, { rootMargin: "1500px 0px" }).observe(box);
    const seen = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      seen.unobserve(entry.target);
      enter(entry.target);
    }), { threshold: 0.3 });
    tiles.forEach((node) => seen.observe(node));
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
      document.body.classList.toggle("music-on", playing);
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

  /* ---------- Intro (every page load): on black, a dot swarm spells the name mid-screen; it rises to its place as the
     black lifts, and then small pieces build the posters ---------- */
  const INTRO_ROWS = 14; // dots across the height of a capital letter
  const INTRO_WAIT_MS = 1200; // longest we wait for the fonts and the pieces before starting anyway
  const INTRO_LIFT_AT_S = 1.1; // when the black starts to lift off the page, taking the name up with it
  const INTRO_LIFT_S = 0.65;
  const INTRO_GROW_S = 1.15; // how long the dots take to swell into the letters
  const TAU = Math.PI * 2;
  const lerp = (a, b, t) => a + (b - a) * t;

  /**
   * Dot positions that spell the name, in its element's own px (0,0 = its top-left corner), and a picture of its letters.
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
    // The letters sit on the same fraction of a pixel as on the page, so the picture can take their place unnoticed
    const left = pad + ((box.left * scale) % 1);
    const top = pad + ((box.top * scale) % 1);
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${size}px ${cs.fontFamily}`;
    const m = ctx.measureText(node.data);
    const ascent = Math.round((m.fontBoundingBoxAscent ?? size * 0.8) / scale);
    const range = document.createRange();
    for (let i = 0; i < node.length; i++) {
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const r = range.getBoundingClientRect(); // its top is the font's ascent above the baseline, whatever the line height
      const baseline = Math.round(r.top + ascent) - box.top; // browsers put a line of text on a whole px
      ctx.fillText(node.data[i], left + (r.left - box.left) * scale, top + baseline * scale);
    }
    const step = Math.max(3, (size * 0.72) / INTRO_ROWS); // a capital is ~0.72em tall
    const alpha = ctx.getImageData(0, 0, c.width, c.height).data;
    const points = [];
    for (let y = step / 2; y < c.height; y += step) {
      for (let x = step / 2; x < c.width; x += step) {
        if (alpha[(Math.floor(y) * c.width + Math.floor(x)) * 4 + 3] > 128) points.push({ x: (x - left) / scale, y: (y - top) / scale });
      }
    }
    const letters = { picture: c, x: -left / scale, y: -top / scale, width: c.width / scale, height: c.height / scale };
    return { points, letters, width: box.width, step: step / scale, radius: (step * 0.42) / scale };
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

  /**
   * Draws the swarm on `canvas` and returns the timeline, so a tap can speed it up.
   * @param {() => void} lifted runs once the black is gone
   * @param {() => void} done runs once the dots have become the letters. The canvas then still shows them, in front of the pieces
   */
  function playIntro(canvas, curtain, name, lifted, done) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(innerWidth * dpr);
    canvas.height = Math.round(innerHeight * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#fff"; // black once it is over the white page (see .intro-dots in style.css)
    const box = name.getBoundingClientRect();
    const { points, letters, width, step, radius } = sampleNameDots(name, dpr);
    // How far the middle of the letters is from the middle of the screen, where the dots first spell the name
    const middle = (key) => (Math.min(...points.map((p) => p[key])) + Math.max(...points.map((p) => p[key]))) / 2;
    const dx = innerWidth / 2 - box.left - middle("x");
    const dy = innerHeight / 2 - box.top - middle("y");
    const dots = scatterDots(points, width, (p) => ({ x: box.left + p.x + dx, y: box.top + p.y + dy }));
    const state = { form: 0, shine: -0.3, up: 0, grow: 0 };
    dots.forEach((d) => { d.late = (d.u.x / width) * 0.55 + Math.random() * 0.08; }); // they swell left to right

    // Every dot swells, a little too far and back, but only inside the letters, until they have melted together
    const drawGrowing = () => {
      if (canvas.style.mixBlendMode !== "normal") {
        canvas.style.mixBlendMode = "normal"; // from here on there is only white behind them, and then the coloured pieces
        ctx.fillStyle = getComputedStyle(name).color;
      }
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      const circles = (size) => {
        ctx.beginPath();
        for (const d of dots) {
          const r = size(Math.min(1, Math.max(0, (state.grow - d.late) / 0.37)));
          if (r <= 0.05) continue;
          ctx.moveTo(box.left + d.u.x + r, box.top + d.u.y);
          ctx.arc(box.left + d.u.x, box.top + d.u.y, r, 0, TAU);
        }
        ctx.fill();
      };
      if (state.grow < 1) circles((t) => (t ? lerp(radius, step * 1.3, 1 + 3.2 * (t - 1) ** 3 + 2.2 * (t - 1) ** 2) : 0));
      else ctx.fillRect(box.left + letters.x, box.top + letters.y, letters.width, letters.height);
      ctx.globalCompositeOperation = "destination-in";
      ctx.drawImage(letters.picture, box.left + letters.x, box.top + letters.y, letters.width, letters.height);
      ctx.globalCompositeOperation = "source-over";
      if (state.grow < 1) circles((t) => radius * (1 - Math.min(1, t * 1.6))); // the small dots themselves, which reach just outside the letters
    };

    const draw = () => {
      if (state.grow) { drawGrowing(); return; }
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      ctx.beginPath();
      for (const d of dots) {
        const glow = 1 + 0.45 * Math.exp(-(((d.u.x / width - state.shine) / 0.08) ** 2)); // the shimmer sweep
        const t = 1 - (1 - Math.min(1, Math.max(0, (state.form - d.delay) / 0.5))) ** 3; // ease-out per dot
        const s = 1 - t;
        const x = s * s * d.start.x + 2 * s * t * d.ctrl.x + t * t * d.end.x - dx * state.up;
        const y = s * s * d.start.y + 2 * s * t * d.ctrl.y + t * t * d.end.y - dy * state.up;
        const r = Math.max(0.6, radius) * glow * (0.25 + 0.75 * t);
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, TAU);
      }
      ctx.fill();
    };

    const role = document.querySelector(".hero-role"); // the name passes over it on the way up, so it waits
    gsap.set(role, { opacity: 0 });

    // Swarm in → shimmer → the black wipes away upwards while the name rises → the dots swell into the letters
    return gsap.timeline({ onUpdate: draw, onComplete: done })
      .to(state, { form: 1, duration: 0.95, ease: "none" })
      .to(state, { shine: 1.3, duration: 0.4, ease: "power1.inOut" }, "-=0.15")
      .fromTo(curtain, { clipPath: "inset(0% 0% 0% 0%)" }, { clipPath: "inset(0% 0% 100% 0%)", duration: INTRO_LIFT_S, ease: "power2.inOut" }, INTRO_LIFT_AT_S)
      .to(state, { up: 1, duration: INTRO_LIFT_S, ease: "power2.inOut" }, INTRO_LIFT_AT_S)
      .call(lifted, null, INTRO_LIFT_AT_S + INTRO_LIFT_S)
      .to(state, { grow: 1, duration: INTRO_GROW_S, ease: "none" }, INTRO_LIFT_AT_S + INTRO_LIFT_S)
      .to(role, { opacity: 1, duration: 0.2, clearProps: "opacity" }, "<");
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
    const heroBuild = prepareHeroBuild(); // the hero waits behind the curtain, empty
    let tl = null;
    let skipped = false;
    const skip = () => { // any click, tap or key fast-forwards it
      skipped = true;
      if (tl) tl.timeScale(4);
      heroBuild.hurry();
    };
    // The dots are drawn for this window size. If it changes, the real name takes over at once
    const resized = () => {
      canvas.style.display = "none";
      gsap.set(name, { opacity: 1 });
    };
    let left = 2;
    const landed = () => { // called by the name and by the posters, whichever order they finish in
      left -= 1;
      if (left) return;
      heroBuild.clear();
      canvas.remove();
      curtain.remove();
      gsap.set(name, { clearProps: "opacity" });
      document.body.classList.remove("is-loading");
      if (lenis) lenis.start();
      window.removeEventListener("pointerdown", skip);
      window.removeEventListener("keydown", skip);
      window.removeEventListener("resize", resized);
      rollName(); // shows that the letters can move
      heroIsBuilt();
    };
    window.addEventListener("pointerdown", skip);
    window.addEventListener("keydown", skip);
    window.addEventListener("resize", resized);

    // The dots copy the name's letters, so wait (briefly) for its font, and for the pieces the posters are built from
    const cs = getComputedStyle(name);
    const fontReady = document.fonts ? document.fonts.load(`${cs.fontWeight} 32px ${cs.fontFamily}`) : Promise.resolve();
    Promise.race([Promise.all([fontReady, heroBuild.ready]), new Promise((r) => setTimeout(r, INTRO_WAIT_MS))])
      .catch(() => {})
      .then(() => {
        if (name.getBoundingClientRect().bottom < 0) { landed(); landed(); return; } // reloaded further down the page: just show it
        tl = playIntro(canvas, curtain, name, () => heroBuild.play(landed), landed);
        if (skipped) skip();
      });
  }

  /* ---------- Hero build: once the black has lifted, broken pieces of the posters rush in from all around, hang in the air, then snap together ---------- */
  const PIECES = {
    seconds: 2.2,
    perPoster: 27, // how many pieces each poster breaks into
    perPosterPhone: 24,
    thick: 8, // like everything measured in px here, this is for a poster PIECES.posterWidth wide and grows with it
    posterWidth: 288,
    hang: [0.56, 0.24, 0.17], // of the whole time: when the first piece lets go, how long until the last one does, how long each takes to snap home
    shadowLayers: 14, // drawn on top of each other, slightly apart, they make one soft shadow
    maxPixels: 8e6, // of the canvas they're drawn on
    slowFrameMs: 40, // if frames take longer than this, the posters just fade in instead
  };

  // Each corner knows its place (aP), which way its side faces (aN), the middle of its poster and when that poster is whole (aB),
  // its bit of the picture (aUV), the middle of its piece (aC), how far it is from the piece's rim (aRim), and four numbers for
  // its piece's path (aR): the direction it comes from, two random ones, and its turn to snap home.
  // uT runs from 0 (nothing) to 1 (posters whole). uShadow is xy: which way this layer is shifted, z: how dark, w: 1 while drawing shadows
  const PIECES_VERTEX = `
    #define HANG_GO ${PIECES.hang[0].toFixed(3)}
    #define HANG_LAST ${PIECES.hang[1].toFixed(3)}
    #define HANG_SNAP ${PIECES.hang[2].toFixed(3)}
    attribute vec3 aP, aN, aB; attribute vec2 aUV, aC; attribute float aRim; attribute vec4 aR;
    uniform vec2 uSize, uMid; uniform float uT, uK; uniform vec4 uShadow;
    varying vec2 vUV; varying float vLight, vShine, vGlow, vRim, vShade;
    vec3 turn(vec3 p, vec3 axis, float a) { float c = cos(a), s = sin(a); return p * c + cross(axis, p) * s + axis * dot(axis, p) * (1. - c); }
    void main() {
      float a = aR.x * 6.2832;
      vec2 way = vec2(cos(a), sin(a));
      vec3 far = vec3(uMid + way * uSize * vec2(.86, 1.2), mix(-300., 950., aR.y) * uK);
      vec3 hang = vec3(uMid + (aC - uMid) * vec2(1.06, 1.1) + way * uSize * vec2(.13, .24), mix(-160., 560., aR.y) * uK);
      hang.xy += (way * uT * -26. + vec2(0., sin(uT * 5. + a) * 7.)) * uK; // adrift while it hangs
      float come = 1. - pow(1. - clamp((uT - aR.z * .06) / .34, 0., 1.), 3.);
      float go = clamp((uT - HANG_GO - aR.w * HANG_LAST) / HANG_SNAP, 0., 1.);
      float home = go * go * go;
      vec3 axis = normalize(vec3(aR.y - .5, aR.z - .5, fract(aR.x * 7.) - .5) + .002);
      float spin = (1. - come) * 5. + (1. - home) * (.25 + aR.z * .6 + uT * .6);
      vec3 n = turn(aN, axis, spin);
      vec3 q = mix(mix(far, hang, come), vec3(aC, 0.), home) + turn(vec3(aP.xy - aC, aP.z), axis, spin);
      vec3 poster = vec3(aB.xy, 0.);
      q = poster + (q - poster) * (1. + .03 * exp(-pow((uT - aB.z) / .022, 2.)) * step(uT, .999)); // a small kick as the poster closes

      float high = max(q.z, 0.);
      vShade = mix(-1., uShadow.z * (1. - home) * smoothstep(-60., 30., q.z / uK) * (1. - .55 * smoothstep(0., 700., q.z / uK)), uShadow.w); // below 0: not a shadow
      q.xy += uShadow.w * (vec2(.1, .2) * high + uShadow.xy * (4. * uK + high * .055));
      q.z = mix(q.z, min(q.z, 0.), uShadow.w);

      float flat_ = smoothstep(.93, 1., home);
      vLight = mix(clamp(.62 + .4 * dot(n, vec3(-.381, -.521, .762)) / .76, .58, 1.22), 1., flat_);
      vShine = pow(max(dot(n, vec3(-.188, -.282, .941)), 0.), 46.) * .42 * (1. - flat_) * smoothstep(0., .4, spin);
      vGlow = smoothstep(.86, 1., go) * (1. - smoothstep(0., .1, uT - HANG_GO - aR.w * HANG_LAST - HANG_SNAP)); // the crack lights up, then heals
      vUV = aUV; vRim = aRim;
      q.xy = uMid + (q.xy - uMid) / (1. - q.z / (1500. * uK));
      gl_Position = vec4(q.x / uSize.x * 2. - 1., 1. - q.y / uSize.y * 2., -q.z / (3000. * uK), 1.);
    }`;
  // A side of a piece has aRim 2: it is pale, like the edge of thick card
  const PIECES_FRAGMENT = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    uniform sampler2D uArt; varying vec2 vUV; varying float vLight, vShine, vGlow, vRim, vShade;
    void main() {
      if (vShade > -.5) { gl_FragColor = vec4(0., 0., 0., vShade * smoothstep(0., .8, vRim)); return; }
      vec3 c = texture2D(uArt, vUV).rgb;
      if (vRim > 1.5) c = mix(c, vec3(1.), .72);
      float crack = vRim > 1.5 ? 0. : 1. - smoothstep(0., .16, vRim);
      gl_FragColor = vec4(mix(c * vLight + vShine, vec3(1.), vGlow * (.04 + .9 * crack)), 1.);
    }`;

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

  /** Breaks a poster like glass that was hit once: small splinters round the hit, larger plates further out. */
  function crackPoster(w, h, count) {
    const reach = Math.hypot(w, h);
    const hit = [w * lerp(0.32, 0.68, Math.random()), h * lerp(0.3, 0.62, Math.random())];
    const hearts = [];
    for (let tries = 0; hearts.length < count && tries < 4000; tries++) {
      const a = Math.random() * TAU;
      const r = Math.random() ** 0.8 * reach * 0.72;
      const x = hit[0] + Math.cos(a) * r;
      const y = hit[1] + Math.sin(a) * r;
      const inside = x > w * 0.02 && y > h * 0.015 && x < w * 0.98 && y < h * 0.985;
      if (inside && !hearts.some((q) => Math.hypot(q[0] - x, q[1] - y) < w * 0.07 + r * 0.09)) hearts.push([x, y]);
    }
    // A piece is everything nearer to its own heart than to any other: start from the whole poster and cut it down, heart by heart
    return hearts.map((p) => {
      let shape = [[0, 0], [w, 0], [w, h], [0, h]];
      hearts.forEach((q) => {
        if (q === p) return;
        const beyond = (v) => v[0] * (q[0] - p[0]) + v[1] * (q[1] - p[1]) - (q[0] ** 2 + q[1] ** 2 - p[0] ** 2 - p[1] ** 2) / 2;
        const kept = [];
        shape.forEach((v, k) => {
          const next = shape[(k + 1) % shape.length];
          const a = beyond(v);
          const b = beyond(next);
          if (a <= 0) kept.push(v);
          if (a * b < 0) kept.push([lerp(v[0], next[0], a / (a - b)), lerp(v[1], next[1], a / (a - b))]);
        });
        shape = kept;
      });
      return { shape, far: Math.hypot(p[0] - hit[0], p[1] - hit[1]) / reach };
    }).filter((piece) => piece.shape.length > 2);
  }

  /** The posters (boxes in the hero's px) as thick pieces: 18 numbers a corner. The first `fronts` corners are the pieces' faces, all a shadow needs. */
  function cutPosters(boxes, total, count, thick) {
    const pieces = boxes.flatMap((box) => crackPoster(box.w, box.h, count).map((piece) => ({ ...piece, box })));
    const from = pieces.map((_, k) => (k + Math.random()) / pieces.length); // evenly from every direction...
    gsap.utils.shuffle(from); // ...in no order
    // The posters close left to right, each from its hit outwards
    const lastTurn = boxes.map(() => 0);
    pieces.forEach((piece) => {
      piece.turn = Math.min(1, (piece.box.order / Math.max(1, boxes.length - 1)) * 0.55 + piece.far * 0.35 + Math.random() * 0.2);
      lastTurn[piece.box.order] = Math.max(lastTurn[piece.box.order], piece.turn);
    });
    const faces = [];
    const rest = [];
    pieces.forEach(({ shape, box, turn }, n) => {
      let area = 0;
      const mid = [0, 0];
      shape.forEach((v, k) => {
        const next = shape[(k + 1) % shape.length];
        const part = v[0] * next[1] - next[0] * v[1];
        area += part;
        mid[0] += (v[0] + next[0]) * part;
        mid[1] += (v[1] + next[1]) * part;
      });
      mid[0] /= 3 * area;
      mid[1] /= 3 * area;
      const whole = PIECES.hang[0] + turn * PIECES.hang[1] + PIECES.hang[2]; // when it's home
      const close = whole + (lastTurn[box.order] - turn) * PIECES.hang[1]; // when its poster is
      const luck = [from[n], Math.random(), Math.random(), turn];
      const add = (list, v, z, normal, rim, look = v) => list.push(
        box.x + v[0], box.y + v[1], z, ...normal, box.x + box.w / 2, box.y + box.h / 2, close,
        (box.index + gsap.utils.clamp(0.003, 0.997, look[0] / box.w)) / total, gsap.utils.clamp(0.002, 0.998, look[1] / box.h),
        box.x + mid[0], box.y + mid[1], rim, ...luck);
      const plain = [box.w * 0.03, box.h * 0.02]; // the back is the poster's own colour
      shape.forEach((v, k) => {
        const next = shape[(k + 1) % shape.length];
        const length = Math.hypot(next[0] - v[0], next[1] - v[1]) || 1;
        const out = [(next[1] - v[1]) / length, (v[0] - next[0]) / length, 0];
        [[mid, 1], [v, 0], [next, 0]].forEach(([corner, rim]) => add(faces, corner, 0, [0, 0, 1], rim));
        [mid, next, v].forEach((corner) => add(rest, corner, -thick, [0, 0, -1], 1, plain));
        [[v, 0], [v, -thick], [next, -thick], [v, 0], [next, -thick], [next, 0]].forEach(([corner, z]) => add(rest, corner, z, out, 2));
      });
    });
    return { data: new Float32Array(faces.concat(rest)), fronts: faces.length / 18, corners: (faces.length + rest.length) / 18 };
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
    const k = boxes[0].w / PIECES.posterWidth;
    const { data, fronts, corners } = cutPosters(boxes, svgs.length, phone ? PIECES.perPosterPhone : PIECES.perPoster, PIECES.thick * k);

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
    [["aP", 3, 0], ["aN", 3, 3], ["aB", 3, 6], ["aUV", 2, 9], ["aC", 2, 11], ["aRim", 1, 13], ["aR", 4, 14]].forEach(([name, size, offset]) => {
      const at = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, 72, offset * 4);
    });
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
    [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]
      .forEach(([key, value]) => gl.texParameteri(gl.TEXTURE_2D, key, value));
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.viewport(0, 0, canvas.width, canvas.height);
    // They hang round a point a little above the middle of the posters
    const top = Math.min(...boxes.map((b) => b.y));
    const bottom = Math.max(...boxes.map((b) => b.y + b.h));
    const uniform = (name) => gl.getUniformLocation(program, name);
    gl.uniform2f(uniform("uSize"), width, height);
    gl.uniform2f(uniform("uMid"), width / 2, (top + bottom) / 2 - height * 0.09);
    gl.uniform1f(uniform("uK"), k);
    const time = uniform("uT");
    const shadow = uniform("uShadow");
    const layers = Array.from({ length: PIECES.shadowLayers }, (_, i) => [i * 2.4, Math.sqrt((i + 0.5) / PIECES.shadowLayers)]);
    const draw = (t) => {
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform1f(time, t);
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      layers.forEach(([a, r]) => {
        gl.uniform4f(shadow, Math.cos(a) * r, Math.sin(a) * r, 0.31 / PIECES.shadowLayers, 1);
        gl.drawArrays(gl.TRIANGLES, 0, fronts);
      });
      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
      gl.uniform4f(shadow, 0, 0, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, corners);
    };
    // The first draws are the slow ones, so they happen behind the curtain
    draw(0.4);
    draw(0);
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

  /** Hides the posters while the intro plays; play() then builds them. */
  function prepareHeroBuild() {
    const hero = document.querySelector(".hero");
    const list = hero.querySelector(".hero-posters");
    gsap.set(list, { opacity: 0 });
    let pieces = null;
    let started = false;
    const ready = preparePieces(hero).then((made) => {
      if (made && started) made.remove(); // too late: the hero is already there
      else pieces = made;
    }).catch(() => {});

    let tl = null;
    let speed = 1;

    /** @param {() => void} done runs once the posters hang */
    function play(done) {
      started = true;
      const box = hero.getBoundingClientRect();
      // Reloaded further down the page: nobody would see the build, so just show the hero
      if (box.bottom < 0 || box.top > innerHeight) { done(); return; }
      if (pieces && !pieces.fits()) { pieces.remove(); pieces = null; } // the window changed size since
      // Without the pieces, the posters fade in
      const fadeIn = () => {
        tl = gsap.timeline({ onComplete: done })
          .fromTo(list, { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.7, ease: "power3.out" })
          .timeScale(speed);
      };
      if (!pieces) { fadeIn(); return; }
      // Exactly over the hero
      Object.assign(pieces.canvas.style, { top: `${box.top + scrollY}px`, width: `${box.width}px`, height: `${box.height}px` });
      document.body.append(pieces.canvas);
      const state = { t: 0 };
      let frames = 0;
      let since = 0;
      const step = () => {
        pieces.draw(state.t);
        if (++frames === 4) since = performance.now();
        if (frames !== 16 || performance.now() - since < PIECES.slowFrameMs * 12) return;
        tl.kill();
        pieces.canvas.remove();
        list.classList.remove("is-shadow");
        fadeIn();
      };
      tl = gsap.timeline({ onComplete: done })
        .to(state, { t: 1, duration: PIECES.seconds, ease: "none", onUpdate: step })
        // The posters' own shadows come first, under the last pieces, then the posters
        .call(() => list.classList.add("is-shadow"), null, PIECES.seconds - 0.3)
        .to(list, { opacity: 1, duration: 0.3, ease: "none" }, PIECES.seconds - 0.3)
        .call(() => list.classList.remove("is-shadow"), null, PIECES.seconds)
        .to(pieces.canvas, { opacity: 0, duration: 0.2, ease: "none" }, PIECES.seconds + 0.02)
        .timeScale(speed);
    }

    function clear() {
      if (pieces) pieces.remove();
      list.classList.remove("is-shadow");
      gsap.set(list, { clearProps: "opacity,transform" });
    }
    return { ready, play, clear, hurry: () => { speed = 4; if (tl) tl.timeScale(speed); } };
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
    const size = grown();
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
      const rx = t.width / 2 + (30 + (i % 2) * 18) * size;
      const ry = t.height / 2 + (22 + (i % 3) * 10) * size;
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

  if (draft) document.body.append(el("p", "draft-note", "Preview, not published"));
  renderPosters();
  setupHero();
  setupNameRoll();
  setupPosterExit();
  renderWork();
  renderMarquees();
  document.fonts.ready.then(fillMarquees);
  window.addEventListener("resize", fillMarquees);
  renderServices();
  setupKeys();
  renderJourney();
  renderSayHi();
  setupCraft();
  setupMenu();
  setupAnchors();
  setupCopy();
  setupContact();
  setupProjectSheet();
  setupButtonReveal();
  setupBigLinks();
  setupMotionToggle();
  renderBoard();
  setupMusic();
  setupPhoneControls();
  setupEyes();
  restMarquees();
  // Everything is on the page now. What measures it comes last, so the browser lays it out once and not after every change
  setupScroll();
  setupDotPortrait();
  runIntro();
  setupCtaSwarm();
  setupShake();
  if (hasGsap && !reduceMotion && !motionPaused) revealJourney();
})();
