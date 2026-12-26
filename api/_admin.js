// What the edit page (admin/) can ask for. It's the same on the live site (api/admin.js) and on this computer
// (tools/serve.js); they only differ in where things are kept, which is the `store` each one passes in.
// The _ keeps Vercel from making this file a public address of its own.
const crypto = require("crypto");
const FORMAT = require("../admin/format.js");
const readProject = require("./_project.js");

const PICTURE = /^assets\/projects\/[a-z0-9-]+-[0-9a-f]{10}\.(jpg|png|webp)$/;
const BIGGEST = 3e6; // bytes in one picture

class Refusal extends Error {
  constructor(status, message, more) { super(message); this.status = status; this.more = more; }
}

/** Git's own name for a file's contents: it changes whenever the file does */
const versionOf = (bytes) => crypto.createHash("sha1").update(`blob ${Buffer.byteLength(bytes)}\0`).update(bytes).digest("hex");

/** What kind of picture it is, going by its first bytes and not its name */
function pictureType(bytes) {
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "jpg";
  if (bytes.subarray(0, 8).equals(Buffer.from("\x89PNG\r\n\x1a\n", "latin1"))) return "png";
  if (bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP") return "webp";
  return null;
}

const asks = {
  /** Keeps a new picture. It shows up on the site once content that uses it is published */
  async picture({ name, data }, store) {
    const bytes = Buffer.from(String(data), "base64");
    const type = pictureType(bytes);
    if (!type || bytes.length > BIGGEST) throw new Refusal(422, "That picture can't be used. Try a JPG, PNG or WebP");
    const plain = String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "picture";
    // Named after its contents, so a changed picture never hides behind the old one in someone's cache
    const path = `assets/projects/${plain}-${crypto.createHash("sha256").update(bytes).digest("hex").slice(0, 10)}.${type}`;
    return { path, id: await store.keep(path, bytes) };
  },

  async publish({ content, version, pictures = [] }, store) {
    const now = await store.read();
    if (now.version !== version) throw new Refusal(409, "Your site changed since you opened this page", now);
    const problems = FORMAT.check(content);
    if (problems.length) throw new Refusal(422, "Some things need fixing first", { problems });
    const text = FORMAT.update(now.text, content);
    if (text === now.text) return now;
    const used = new Set(content.projects.flatMap((p) => [...(p.gallery || []), ...(p.cover ? [p.cover] : [])].map((shot) => shot.src)));
    const kept = pictures.filter(({ path, id }) => PICTURE.test(path) && /^[0-9a-f]{40}$/.test(id) && used.has(path));
    await store.save({ text, pictures: kept, from: now, changes: FORMAT.changes(FORMAT.editable(FORMAT.parse(now.text)), content) });
    return { text, version: versionOf(text.replace(/\r\n/g, "\n")) };
  },

  /** Reads a GitHub project's page, to fill in a new project's form */
  project: ({ link }, store) => readProject(link, store.github, Refusal),
};

/** Answers one request of a signed-in owner: { status, body } */
async function answer(ask, store) {
  try {
    if (!ask) return { status: 200, body: { where: store.where, ...await store.read() } };
    if (!Object.hasOwn(asks, ask.do)) throw new Refusal(400, "The page asked for something unknown");
    return { status: 200, body: await asks[ask.do](ask, store) };
  } catch (error) {
    if (error instanceof Refusal) return { status: error.status, body: { say: error.message, ...error.more } };
    console.error(error);
    return { status: 500, body: { say: "Something went wrong, and nothing was changed" } };
  }
}

module.exports = { answer, versionOf, Refusal };
