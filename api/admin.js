// The edit page's own address on the live site: /api/admin. Only the owner gets in, by signing in with GitHub, and
// publishing makes a normal commit in the site's repository, which Vercel then puts live.
//
// It needs a GitHub App that belongs to the owner, may only read and write the contents of this one repository, and has
// https://<the site>/api/admin?do=callback as its callback address. Its two values go in Vercel's settings (Environment
// Variables), never in this public repository: GITHUB_APP_CLIENT_ID and GITHUB_APP_CLIENT_SECRET.
const crypto = require("crypto");
const { answer, Refusal } = require("./_admin.js");

const OWNER = 176597374; // the GitHub account that may sign in: vabxsen. A number, as names can change hands
const REPO = "/repos/vabxsen/og-portfolio";
const BRANCH = "main";
const STAY = 8 * 3600; // seconds signed in: as long as GitHub's own pass lasts

const app = () => ({ id: process.env.GITHUB_APP_CLIENT_ID, secret: process.env.GITHUB_APP_CLIENT_SECRET });
const random = () => crypto.randomBytes(32).toString("base64url");

/* ---------- Cookies: sealed, so the browser can't read or change them ---------- */
// Each one is sealed for its own name. The cookie that starts a sign-in goes to anyone, so it must never pass for a finished one
const key = () => Buffer.from(crypto.hkdfSync("sha256", app().secret, "", "edit page cookies", 32));
function seal(name, value, seconds) {
  const iv = crypto.randomBytes(12), cipher = crypto.createCipheriv("aes-256-gcm", key(), iv).setAAD(Buffer.from(name));
  const body = Buffer.concat([cipher.update(JSON.stringify({ ...value, until: Date.now() + seconds * 1000 }), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}
function unseal(name, sealed) {
  try {
    const bytes = Buffer.from(sealed, "base64url"), open = crypto.createDecipheriv("aes-256-gcm", key(), bytes.subarray(0, 12), { authTagLength: 16 });
    open.setAAD(Buffer.from(name)).setAuthTag(bytes.subarray(12, 28));
    const value = JSON.parse(Buffer.concat([open.update(bytes.subarray(28)), open.final()]).toString("utf8"));
    return value.until > Date.now() ? value : null;
  } catch { return null; }
}
const cookie = (name, value, seconds, sameSite) => `__Host-${name}=${value}; Path=/; Max-Age=${seconds}; Secure; HttpOnly; SameSite=${sameSite}`;
const SIGNED_OUT = cookie("admin", "", 0, "Strict");
const readCookie = (request, name) => unseal(name, new RegExp(`(?:^|;\\s*)__Host-${name}=([\\w-]+)`).exec(request.headers.cookie || "")?.[1] || "");

/* ---------- GitHub ---------- */
const askGitHub = (token) => (path, { method = "GET", body, headers = {}, redirect } = {}) => fetch(`https://api.github.com${path}`, {
  method,
  headers: { Accept: "application/vnd.github+json", "User-Agent": "portfolio-admin", "X-GitHub-Api-Version": "2022-11-28", Authorization: `Bearer ${token}`, ...headers },
  body: body && JSON.stringify(body),
  redirect,
  signal: AbortSignal.timeout(9000),
});

async function revokeSession(token) {
  const { id, secret } = app();
  const credentials = Buffer.from(`${id}:${secret}`).toString("base64");
  const reply = await askGitHub(token)(`/applications/${encodeURIComponent(id)}/token`, {
    method: "DELETE",
    redirect: "error",
    headers: { Authorization: `Basic ${credentials}`, "Content-Type": "application/json" },
    body: { access_token: token },
  });
  if (reply.status === 204) return true;
  // A missing token can also mean GitHub rejected the app credentials. Check that the session token itself is dead.
  return reply.status === 404 && (await askGitHub(token)("/user")).status === 401;
}

function gitHubStore(token) {
  const github = askGitHub(token);
  const git = async (path, options) => {
    const reply = await github(`${REPO}${path}`, options);
    if (reply.status === 401) throw new Refusal(401, "You've been signed out. Sign in again: your changes are still here");
    if (reply.status === 403 || reply.status === 404) throw new Refusal(403, "GitHub didn't allow it. Check that your GitHub App is installed on og-portfolio and may write its contents");
    if (reply.status === 409 || (reply.status === 422 && options?.method === "PATCH")) throw new Refusal(409, "Your site changed at the same moment. Press Publish again");
    if (!reply.ok) throw new Error(`GitHub answered ${reply.status} to ${path}`);
    return reply.json();
  };
  return {
    where: "live",
    github,
    async read() {
      const { object } = await git(`/git/ref/heads/${BRANCH}`);
      const file = await git(`/contents/content.js?ref=${object.sha}`);
      return { text: Buffer.from(file.content, "base64").toString("utf8"), version: file.sha, commit: object.sha };
    },
    async keep(_path, bytes) {
      return (await git("/git/blobs", { method: "POST", body: { content: bytes.toString("base64"), encoding: "base64" } })).sha;
    },
    /** One commit with everything, straight on top of the version that was read */
    async save({ text, pictures, from, changes }) {
      const { tree } = await git(`/git/commits/${from.commit}`);
      const file = { mode: "100644", type: "blob" };
      const next = await git("/git/trees", { method: "POST", body: {
        base_tree: tree.sha, tree: [{ ...file, path: "content.js", content: text }, ...pictures.map(({ path, id }) => ({ ...file, path, sha: id }))],
      } });
      const title = changes.length === 1 ? changes[0] : `Update the site: ${changes.length} changes`;
      const message = `${title}\n\n${changes.length > 1 ? `${changes.map((change) => `- ${change}`).join("\n")}\n\n` : ""}Published from the edit page.`;
      const commit = await git("/git/commits", { method: "POST", body: { message, tree: next.sha, parents: [from.commit] } });
      await git(`/git/refs/heads/${BRANCH}`, { method: "PATCH", body: { sha: commit.sha, force: false } });
    },
  };
}

/* ---------- Signing in ---------- */
function signIn(request, response) {
  const state = random(), verifier = random();
  const query = new URLSearchParams({
    client_id: app().id, redirect_uri: `https://${request.headers.host}/api/admin?do=callback`, state, allow_signup: "false",
    code_challenge: crypto.createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256",
  });
  response.setHeader("Set-Cookie", cookie("signin", seal("signin", { state, verifier }, 600), 600, "Lax"));
  response.redirect(302, `https://github.com/login/oauth/authorize?${query}`);
}

/** GitHub sends the visitor back here. Everyone but the owner is turned away, and their pass is dropped */
async function finishSignIn(request, response) {
  const started = readCookie(request, "signin"), { code, state } = request.query;
  const done = cookie("signin", "", 0, "Lax");
  const back = (why) => response.redirect(302, `/admin/?problem=${why}`);
  if (!started || state !== started.state) return back("signin");
  // Consume the sign-in attempt after matching its state. Any existing admin session stays separate.
  response.setHeader("Set-Cookie", done);
  if (typeof code !== "string" || !code) return back("signin");
  const reply = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ client_id: app().id, client_secret: app().secret, code, redirect_uri: `https://${request.headers.host}/api/admin?do=callback`, code_verifier: started.verifier }),
    signal: AbortSignal.timeout(9000),
  });
  const { access_token: token } = await reply.json();
  if (!token) return back("signin");
  const who = await askGitHub(token)("/user");
  if (!who.ok) return back("signin");
  if ((await who.json()).id !== OWNER) return back("owner");
  response.setHeader("Set-Cookie", [done, cookie("admin", seal("admin", { token }, STAY), STAY, "Strict")]);
  return response.redirect(302, "/admin/");
}

module.exports = async (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("X-Robots-Tag", "noindex");
  if (!app().id || !app().secret) { response.status(503).json({ say: "Signing in isn't set up yet", setup: true }); return; }
  try {
    if (request.method === "GET" && request.query.do === "signin") { signIn(request, response); return; }
    if (request.method === "GET" && request.query.do === "callback") { await finishSignIn(request, response); return; }
  } catch (error) {
    console.error(error);
    response.redirect(302, "/admin/?problem=signin");
    return;
  }
  if (request.method !== "GET" && request.method !== "POST") { response.status(405).json({ say: "That isn't possible here" }); return; }
  // Only the edit page itself may send changes, not some other website the owner happens to have open
  if (request.method === "POST" && request.headers.origin !== `https://${request.headers.host}`) { response.status(403).json({ say: "That has to come from the edit page" }); return; }
  const pass = readCookie(request, "admin");
  if (!pass?.token) { response.status(401).json({ say: "Sign in first" }); return; }

  let ask = null;
  if (request.method === "POST") {
    try { ask = request.body; } catch { /* not JSON */ }
    if (!ask || typeof ask !== "object") { response.status(400).json({ say: "The page sent something unreadable" }); return; }
  }
  if (ask?.do === "signout") {
    const revoked = await revokeSession(pass.token).catch(() => false);
    if (!revoked) { response.status(503).json({ say: "GitHub couldn’t end your session. Try signing out again" }); return; }
    response.setHeader("Set-Cookie", SIGNED_OUT);
    response.status(200).json({});
    return;
  }
  const { status, body } = await answer(ask, gitHubStore(pass.token));
  if (status === 401) response.setHeader("Set-Cookie", SIGNED_OUT);
  response.status(status).json(body);
};
