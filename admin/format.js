/* Reads, checks and rewrites content.js. Used by the edit page in the browser, and by whatever saves for it: api/admin.js on
   the live site, tools/serve.js on this computer. content.js is never run here, only read. */
const FORMAT = (() => {
  // What the edit page may change. Everything else in content.js is left exactly as it is
  const EDITABLE = ["stats", "posters", "projects", "tools", "github", "journey", "journeyEnd", "bigLinks", "email", "chat", "copyright"];
  const KINDS = { web: "Web", mobile: "Android", desktop: "Desktop", ai: "AI" }; // a project's `cats`: the What I Build keys
  const POSTERS = 5;

  /* ---------- Reading ---------- */
  // A node is { value, from, to } with where it stands in the text, plus `items` (a list) or `keys` (name -> node)
  function read(text) {
    const open = /const SITE = (?=\{)/.exec(text);
    if (!open) throw new Error("content.js doesn't start with const SITE = {");
    let at = open.index + open[0].length;
    const fail = (what) => { throw new Error(`content.js, line ${text.slice(0, at).split("\n").length}: ${what}`); };
    const take = (pattern) => {
      pattern.lastIndex = at;
      const found = pattern.exec(text);
      if (found) at = pattern.lastIndex;
      return found && found[0];
    };
    const skip = () => take(/(?:\s|\/\/[^\n]*|\/\*[^]*?\*\/)*/y);
    const string = () => {
      const raw = take(/"(?:[^"\\\n]|\\.)*"/y);
      if (raw === null) fail("expected some text in double quotes");
      return JSON.parse(raw);
    };
    /** What stands between two brackets, separated by commas */
    const list = (end, each) => {
      at += 1;
      for (skip(); text[at] !== end; skip()) {
        each();
        skip();
        if (text[at] === ",") at += 1;
        else if (text[at] !== end) fail(`expected , or ${end}`);
      }
      at += 1;
    };
    const value = () => {
      const node = { from: at };
      if (text[at] === "{") {
        node.keys = new Map();
        list("}", () => {
          const name = text[at] === '"' ? string() : take(/[A-Za-z_$][\w$]*/y);
          if (!name || name === "__proto__") fail("expected a name");
          skip();
          if (text[at] !== ":") fail("expected :");
          at += 1;
          skip();
          node.keys.set(name, value());
        });
        node.value = Object.fromEntries([...node.keys].map(([name, child]) => [name, child.value]));
      } else if (text[at] === "[") {
        node.items = [];
        list("]", () => node.items.push(value()));
        node.value = node.items.map((child) => child.value);
      } else if (text[at] === '"') node.value = string();
      else {
        const word = take(/-?\d+(?:\.\d+)?|true|false|null/y);
        if (word === null) fail("expected a value");
        node.value = JSON.parse(word);
      }
      node.to = at;
      return node;
    };
    return value();
  }

  /** The content in content.js's text */
  const parse = (text) => read(text).value;

  /* ---------- Writing ---------- */
  const WIDE = 150;
  const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  const same = (a, b) => {
    if (a === b) return true;
    if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => same(v, b[i]));
    if (!isObject(a) || !isObject(b)) return false;
    const names = Object.keys(a);
    return names.length === Object.keys(b).length && names.every((name) => Object.hasOwn(b, name) && same(a[name], b[name]));
  };
  const naming = (name) => (/^[A-Za-z_$][\w$]*$/.test(name) ? name : JSON.stringify(name));

  function write(value, indent) {
    if (typeof value !== "object" || value === null) return JSON.stringify(value);
    const inner = `${indent}  `;
    const parts = Array.isArray(value) ? value.map((v) => write(v, inner)) : Object.entries(value).map(([name, v]) => `${naming(name)}: ${write(v, inner)}`);
    const [open, close, pad] = Array.isArray(value) ? ["[", "]", ""] : ["{", "}", " "];
    if (!parts.length) return open + close;
    const line = `${open}${pad}${parts.join(", ")}${pad}${close}`;
    const sentences = Array.isArray(value) && value.length > 1 && value.some((v) => typeof v === "string" && v.length > 30);
    if (!line.includes("\n") && line.length + indent.length <= WIDE && !sentences) return line;
    return `${open}\n${parts.map((part) => `${inner}${part},\n`).join("")}${indent}${close}`;
  }

  /** The text of a node with its value changed. Whatever stays the same keeps its own text, with its comments. */
  function patch(text, node, value, indent) {
    if (same(node.value, value)) return text.slice(node.from, node.to);
    const inner = `${indent}  `;
    if (node.keys && isObject(value)) {
      const names = Object.keys(value);
      if (names.length === node.keys.size && names.every((name) => node.keys.has(name))) {
        let out = "", from = node.from;
        for (const [name, child] of node.keys) {
          out += text.slice(from, child.from) + patch(text, child, value[name], inner);
          from = child.to;
        }
        return out + text.slice(from, node.to);
      }
      const parts = names.map((name) => `${naming(name)}: ${node.keys.has(name) ? patch(text, node.keys.get(name), value[name], inner) : write(value[name], inner)}`);
      const line = `{ ${parts.join(", ")} }`;
      return !line.includes("\n") && line.length + indent.length <= WIDE ? line : `{\n${parts.map((part) => `${inner}${part},\n`).join("")}${indent}}`;
    }
    if (node.items && Array.isArray(value) && value.length && value.every(isObject)) {
      const left = new Set(node.items);
      const claim = (test) => { for (const item of left) if (test(item)) { left.delete(item); return item; } return null; };
      const old = value.map((v) => claim((item) => same(item.value, v)));
      value.forEach((v, i) => { old[i] ||= claim((item) => ["name", "project", "label", "title", "src"].some((id) => v[id] && item.value?.[id] === v[id])); });
      const parts = value.map((v, i) => (old[i] ? patch(text, old[i], v, inner) : write(v, inner)));
      const line = `[${parts.join(", ")}]`;
      return !line.includes("\n") && line.length + indent.length <= 100 && value.length === 1 ? line : `[\n${parts.map((part) => `${inner}${part},\n`).join("")}${indent}]`;
    }
    return write(value, indent);
  }

  /** content.js's text with the edited content put in */
  function update(text, content) {
    const clean = text.replace(/\r\n/g, "\n");
    const site = read(clean);
    const next = { ...site.value };
    EDITABLE.forEach((name) => { if (Object.hasOwn(content, name)) next[name] = content[name]; });
    const out = clean.slice(0, site.from) + patch(clean, site, next, "") + clean.slice(site.to);
    if (!same(parse(out), next)) throw new Error("The new content.js doesn't read back the same, so nothing was saved");
    return text.includes("\r\n") ? out.replace(/\n/g, "\r\n") : out;
  }

  /* ---------- Checking ---------- */
  const IMAGE = /^assets\/(?:[\w-]+\/)*[\w-]+(?:\.[\w-]+)*\.(?:jpe?g|png|webp)$/i;
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const isWeb = (url) => { try { return /^https?:\/\/[^\s]+$/i.test(url) && Boolean(new URL(url).hostname.includes(".")); } catch { return false; } };
  const isDraft = (project) => project.hidden !== undefined && project.hidden !== false;

  /** Everything wrong with the content: [{ at: ["projects", 2, "name"], say: "…" }]. An empty list means it's safe to publish. */
  function check(content) {
    const wrong = [];
    const say = (at, words) => { wrong.push({ at, say: words }); };
    const text = (v, at, what, { max = 200, optional = false } = {}) => {
      if (v === undefined && optional) return;
      if (typeof v !== "string") say(at, `${what} has to be text`);
      else if (!v.trim() && !optional) say(at, `${what} is empty`);
      else if (v.length > max) say(at, `${what} is too long: ${v.length} letters, and ${max} is the most`);
      else if (/[\u0000-\u0009\u000b-\u001f\u2028\u2029]/.test(v)) say(at, `${what} has a hidden character in it. Type it again`);
    };
    const link = (v, at, what, optional) => {
      if (v === undefined && optional) return;
      if (typeof v !== "string" || !isWeb(v) || v.length > 500) say(at, `${what} should be a full link, like https://example.com`);
    };
    const whole = (v, at) => { if (!Number.isInteger(v) || v < 0) say(at, "This has to be a number"); };
    const list = (v, at, what, min, max, each) => {
      if (!Array.isArray(v)) { say(at, `${what} is missing`); return; }
      if (v.length < min) say(at, min === 1 ? `Keep at least one here` : `Keep at least ${min} here`);
      if (v.length > max) say(at, `That's more than the page can hold: ${max} is the most`);
      v.forEach((item, i) => each(item, [...at, i], i));
    };
    /** An object with only the names it may have */
    const shape = (v, at, names) => {
      if (!isObject(v)) { say(at, "This part is missing"); return false; }
      Object.keys(v).forEach((name) => { if (!names.includes(name)) say([...at, name], `“${name}” isn't something this page knows`); });
      return true;
    };
    const twice = (names, at, words) => names.forEach((name, i) => { if (names.findIndex((n) => String(n).toLowerCase() === String(name).toLowerCase()) < i) say(at(i), words); });
    const picture = (v, at, names) => {
      if (!shape(v, at, names)) return;
      if (typeof v.src !== "string" || !IMAGE.test(v.src)) say([...at, "src"], "This picture can't be used");
      if (!["phone", "browser", "icon", "plain"].includes(v.kind)) say([...at, "kind"], "Pick how this picture is shown");
      if (v.wide !== undefined && typeof v.wide !== "boolean") say([...at, "wide"], "Wide is either on or off");
    };

    if (!shape(content, [], EDITABLE)) return wrong;
    list(content.projects, ["projects"], "The list of projects", 1, 40, (p, at) => {
      if (!shape(p, at, ["name", "tagline", "platform", "cats", "stack", "live", "liveLabel", "source", "gallery", "summary", "features", "hidden", "art"])) return;
      text(p.name, [...at, "name"], "The name", { max: 30 });
      text(p.tagline, [...at, "tagline"], "The short line", { max: 60 });
      text(p.platform, [...at, "platform"], "The label", { max: 40 });
      text(p.stack, [...at, "stack"], "Built with", { max: 160 });
      text(p.summary, [...at, "summary"], "The description", { max: 700 });
      text(p.liveLabel, [...at, "liveLabel"], "The button's name", { max: 20, optional: true });
      text(p.art, [...at, "art"], "The logo", { max: 30, optional: true });
      link(p.live, [...at, "live"], "The link", true);
      link(p.source, [...at, "source"], "The code link", true);
      list(p.cats, [...at, "cats"], "The kind", 1, 4, (cat, where) => { if (!Object.hasOwn(KINDS, cat)) say(where, "That kind isn't on your site"); });
      if (p.features !== undefined) list(p.features, [...at, "features"], "The list of features", 0, 12, (f, where) => text(f, where, "This feature", { max: 160 }));
      if (p.gallery !== undefined) list(p.gallery, [...at, "gallery"], "The pictures", 0, 12, (shot, where) => picture(shot, where, ["src", "kind", "wide"]));
      if (isDraft(p)) say([...at, "hidden"], "Browser drafts can’t be published. Include the project or leave it in your drafts");
    });
    if (wrong.length && !Array.isArray(content.projects)) return wrong;
    const projects = content.projects.filter(isObject);
    twice(projects.map((p) => p.name), (i) => ["projects", i, "name"], "Two projects have this name");
    const shown = projects.filter((p) => !p.hidden);
    Object.entries(KINDS).forEach(([cat, name]) => {
      if (!shown.some((p) => Array.isArray(p.cats) && p.cats.includes(cat))) say(["projects"], `Keep at least one ${name} project showing, or the ${name} key has nothing to open`);
    });

    list(content.posters, ["posters"], "The hero's posters", POSTERS, POSTERS, (name, at) => {
      const project = projects.find((p) => p.name === name);
      if (!project) say(at, "Pick a project for this poster");
      else if (project.hidden) say(at, `${name} is hidden. Pick another project, or show it again`);
    });
    if (Array.isArray(content.posters)) twice(content.posters, (i) => ["posters", i], "This project is on the hero twice");

    list(content.tools, ["tools"], "The toolkit", 3, 40, (tool, at) => text(tool, at, "This tool", { max: 30 }));
    if (Array.isArray(content.tools)) twice(content.tools, (i) => ["tools", i], "This tool is here twice");

    list(content.stats, ["stats"], "The numbers", 1, 10, (stat, at) => {
      if (!shape(stat, at, ["count", "value", "label"])) return;
      text(stat.label, [...at, "label"], "The word under the number", { max: 24 });
      if (stat.value !== undefined) text(stat.value, [...at, "value"], "The number", { max: 6 });
      else if (!["projects", "tools", ...Object.keys(KINDS)].includes(stat.count)) say([...at, "count"], "Pick what this number counts");
    });

    const step = (item, at) => {
      if (!shape(item, at, ["when", "text", "title", "sub"])) return;
      text(item.title, [...at, "title"], "The title", { max: 30 });
      text(item.sub, [...at, "sub"], "The small line", { max: 40 });
      text(item.text, [...at, "text"], "The text", { max: 200 });
      text(item.when, [...at, "when"], "The year", { max: 20, optional: true });
    };
    list(content.journey, ["journey"], "The journey", 1, 8, step);
    step(content.journeyEnd, ["journeyEnd"]);

    list(content.bigLinks, ["bigLinks"], "The links", 1, 12, (item, at) => {
      if (!shape(item, at, ["label", "url"])) return;
      text(item.label, [...at, "label"], "The name", { max: 24 });
      const mail = /^mailto:(.*)$/i.exec(item.url);
      if (mail ? !EMAIL.test(mail[1]) : !isWeb(item.url)) say([...at, "url"], "This should be a full link, like https://example.com, or an email address");
    });

    if (typeof content.email !== "string" || !EMAIL.test(content.email) || content.email.length > 120) say(["email"], "This doesn't look like an email address");
    text(content.copyright, ["copyright"], "The line at the bottom", { max: 100 });
    if (shape(content.chat, ["chat"], ["hello", "message", "email", "badEmail", "ready", "opened", "sent", "failed"])) {
      ["hello", "message", "email", "badEmail", "ready", "opened", "sent", "failed"].forEach((name) => text(content.chat[name], ["chat", name], "This message", { max: 240 }));
    }

    if (shape(content.github, ["github"], ["projects", "repos", "days"])) {
      list(content.github.projects, ["github", "projects"], "The Open Source board", 1, 40, (item, at) => {
        if (!shape(item, at, ["project", "does", "language", "stars"])) return;
        const i = projects.findIndex((p) => p.name === item.project);
        if (i < 0) say(at, `${item.project} isn't one of the projects`);
        text(item.does, i < 0 ? at : ["projects", i, "does"], "The line for the Open Source board", { max: 60 });
        text(item.language, at, "The language", { max: 30, optional: true });
        whole(item.stars, at);
      });
      whole(content.github.repos, ["github", "repos"]);
      const { days } = content.github;
      if (!shape(days, ["github", "days"], ["until", "counts"]) || !/^\d{4}-\d\d-\d\d$/.test(days.until) || !Array.isArray(days.counts) || !days.counts.every((n) => Number.isInteger(n) && n >= 0)) say(["github", "days"], "The saved activity isn't right");
    }
    return wrong;
  }

  /** Only the parts the edit page works on */
  const editable = (site) => Object.fromEntries(EDITABLE.map((name) => [name, site[name]]));

  /** What changed, in a few words: for the list before publishing, and as the note on the saved version */
  function changes(before, after) {
    const words = [];
    const plain = ({ name, hidden, art, ...rest }) => rest;
    const does = (site, name) => site.github.projects.find((item) => item.project === name)?.does;
    // Which project was which: by its name, or else by its logo or its code, as it may have been renamed
    const left = new Set(before.projects);
    const claim = (test) => { for (const p of left) if (test(p)) { left.delete(p); return p; } return null; };
    const was = new Map(after.projects.map((p) => [p, claim((q) => q.name === p.name)]));
    was.forEach((old, p) => { if (!old) was.set(p, claim((q) => (p.art && (q.art || q.name) === p.art) || (p.source && q.source === p.source))); });
    was.forEach((old, p) => {
      if (!old) { words.push(`Added ${p.name}`); return; }
      if (old.name !== p.name) words.push(`Renamed ${old.name} to ${p.name}`);
      if (Boolean(old.hidden) !== Boolean(p.hidden)) words.push(`${p.hidden ? "Hid" : "Showed"} ${p.name}`);
      if (!same(plain(old), plain(p)) || does(before, old.name) !== does(after, p.name)) words.push(`Edited ${p.name}`);
    });
    left.forEach((p) => words.push(`Removed ${p.name}`));
    const stayed = [...was.values()].filter(Boolean);
    if (!same(stayed.map((p) => p.name), before.projects.filter((p) => !left.has(p)).map((p) => p.name))) words.push("Reordered the projects");
    const now = (name) => [...was].find(([, old]) => old?.name === name)?.[0].name;
    if (!same(before.posters.map(now), after.posters)) words.push("Changed the hero posters");
    if (!same(before.journey, after.journey) || !same(before.journeyEnd, after.journeyEnd)) words.push("Changed the journey");
    [["tools", "toolkit"], ["stats", "numbers"], ["bigLinks", "links"], ["email", "email address"], ["chat", "contact chat"], ["copyright", "line at the bottom"]]
      .forEach(([name, what]) => { if (!same(before[name], after[name])) words.push(`Changed the ${what}`); });
    // Anything this doesn't have words for still counts as a change
    return words.length || EDITABLE.every((name) => same(before[name], after[name])) ? words : ["Small changes"];
  }

  return { EDITABLE, KINDS, POSTERS, parse, update, check, editable, changes, same, isWeb, isDraft, EMAIL };
})();
if (typeof module !== "undefined") {
  module.exports = FORMAT;
  if (require.main === module) {
    const { readFileSync } = require("node:fs");
    const { join } = require("node:path");
    const site = FORMAT.parse(readFileSync(join(__dirname, "..", "content.js"), "utf8"));
    if (site.projects.some(FORMAT.isDraft)) {
      console.error("content.js is public. Move hidden projects and their private screenshots out of the deployment.");
      process.exitCode = 1;
    }
  }
}
