// Reads a public GitHub project and suggests what to write about it on the site. Used by api/_admin.js.
const TOOLS = [
  "React", "Next.js", "Vue", "Svelte", "Vite", "Tailwind CSS", "Framer Motion", "Three.js", "D3", "Node.js", "Express", "Socket.IO", "Prisma",
  "PostgreSQL", "MongoDB", "SQLite", "Supabase", "Firebase", "Cloudflare Workers", "Electron", "Tauri", "WPF", "Jetpack Compose", "Material 3",
  "Hilt", "Room", "WorkManager", "CameraX", "ML Kit", "Gemini", "OpenCV", "Flask", "Django", "FastAPI", "Tkinter", "PyTorch", "TensorFlow", "Flutter",
];
const SMALL_LANGUAGES = ["HTML", "CSS", "SCSS", "Shell", "Batchfile", "PowerShell", "Dockerfile", "Makefile", "Inno Setup", "NSIS", "ProGuard"];
const escape = (word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const mentions = (text, word) => new RegExp(`(^|[^\\w.])${escape(word)}(?!\\w)`, "i").test(text);

/** Markdown as plain words */
const plain = (text) => text
  .replace(/!\[[^\]]*\](\([^)]*\)|\[[^\]]*\])/g, "").replace(/\[([^\]]+)\](\([^)]*\)|\[[^\]]*\])/g, "$1").replace(/<[^>]+>/g, "")
  .replace(/(\*\*|__|`)(.+?)\1/g, "$2").replace(/(^|\s)[*_]([^*_]+)[*_](?=\W|$)/g, "$1$2")
  .replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, "").replace(/\s+/g, " ").trim();

/** As many whole sentences as fit */
function shorten(text, most) {
  if (text.length <= most) return text;
  const cut = text.slice(0, most), end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  return end > most * 0.3 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(" ", most - 1)).replace(/[\s,;:.–—-]+$/, "")}…`;
}

function readReadme(readme) {
  const text = readme.replace(/\r/g, "").replace(/```[^]*?```/g, "").replace(/<!--[^]*?-->/g, "");
  const heading = /^#\s+(.+)$/m.exec(text);
  const intro = text.split(/\n\s*\n/).map((part) => part.trim())
    .filter((part) => !/^(#|[-*+]\s|\d+\.\s|\||>|---|===|<(?:img|br|hr|table|details))/.test(part)).map(plain).find((part) => part.length > 40 && /[a-z] [a-z]/i.test(part));
  // The points under a heading that sounds like features, up to the next heading as big
  const start = /^(#{2,4})\s.*\b(?:features|highlights|what it does|what you can do|what it can do)\b.*$/im.exec(text);
  const rest = start ? text.slice(start.index + start[0].length) : "";
  const end = start ? rest.search(new RegExp(`^#{1,${start[1].length}}\\s`, "m")) : 0;
  const features = [...(end < 0 ? rest : rest.slice(0, end)).matchAll(/^(?:[-*+]|\d+\.)[ \t]+(.+(?:\n[ \t]{2,}(?![-*+]\s)\S.*)*)/gm)]
    .map(([, line]) => plain(line).replace(/^\[[ x]\]\s*/i, "").replace(/\s[–—-]\s/, ": ").replace(/\.$/, "")).filter(Boolean)
    .map((line) => (line.length > 110 && line.indexOf(": ") > 8 ? line.slice(0, line.indexOf(": ")) : shorten(line, 110))).slice(0, 6);
  return { title: heading && plain(heading[1]), intro, features };
}

module.exports = async function readProject(link, github, Refusal) {
  const found = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/i.exec(String(link).trim());
  if (!found) throw new Refusal(422, "That isn't a link to a GitHub project. It should look like https://github.com/vabxsen/Scoop");
  const at = `/repos/${found[1]}/${found[2]}`;
  const ask = async (path, headers) => {
    const reply = await github(path, { headers });
    if (reply.status === 403 || reply.status === 429) throw new Refusal(503, "GitHub wants a short break. Try again in a few minutes, or fill it in yourself");
    return reply.ok ? reply : null;
  };
  const page = await ask(at);
  if (!page) throw new Refusal(404, "There's no public project at that link");
  const repo = await page.json();
  if (repo.private !== false) throw new Refusal(403, "That project is private, so it stays off your public site");
  const [languages, readme, release] = await Promise.all([
    ask(`${at}/languages`).then((reply) => (reply ? reply.json() : {})),
    ask(`${at}/readme`, { Accept: "application/vnd.github.raw+json" }).then((reply) => (reply ? reply.text() : "")),
    ask(`${at}/releases/latest`),
  ]);

  const { title, intro, features } = readReadme(readme);
  const description = plain(repo.description || "");
  const about = [description, (repo.topics || []).join(" "), readme].join("\n");
  const all = Object.values(languages).reduce((sum, size) => sum + size, 0);
  const names = Object.keys(languages).filter((name) => languages[name] > all * 0.06);
  const main = names.filter((name) => !SMALL_LANGUAGES.includes(name));
  const stack = [...new Set([...(main.length ? main : names).slice(0, 3), ...TOOLS.filter((tool) => mentions(about, tool))])].slice(0, 6);

  const has = (...words) => words.some((word) => stack.includes(word));
  const short = `${description} ${(repo.topics || []).join(" ")}`;
  const cats = [];
  if (has("Kotlin", "Jetpack Compose", "Flutter") || /\bandroid\b/i.test(short)) cats.push("mobile");
  else if (has("Electron", "Tauri", "WPF", "C#", "C++", "Tkinter") || /\b(windows|desktop)\b/i.test(short)) cats.push("desktop");
  else cats.push("web");
  if (/\b(ai|llm|gpt|gemini|openai|claude|machine learning)\b/i.test(short)) cats.push("ai");

  const name = title && title.length <= 30 && title.replace(/\W/g, "").toLowerCase() === repo.name.replace(/\W/g, "").toLowerCase() ? title : repo.name.replace(/[-_]+/g, " ");
  const homepage = /^https?:\/\//.test(repo.homepage || "") ? repo.homepage : "";
  return {
    name: name.slice(0, 30),
    tagline: description.length <= 60 ? description : "",
    platform: cats.map((cat) => ({ mobile: "Android", desktop: "Desktop", web: "Web", ai: "AI" })[cat]).join(" · "),
    cats,
    stack: stack.join(" · "),
    live: homepage || (release ? `${repo.html_url}/releases/latest` : ""),
    liveLabel: !homepage && release ? "Download" : "",
    source: repo.html_url,
    summary: shorten(intro || description, 420),
    features,
    does: description.length <= 60 ? description.replace(/\.$/, "") : "",
    language: repo.language || "",
    stars: repo.stargazers_count,
  };
};
