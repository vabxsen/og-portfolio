// The numbers on the Open Source board, read from the public GitHub pages of SITE.github's user, so they need no key.
// Vercel runs this at /api/github and keeps each answer for six hours. If GitHub doesn't answer, the board shows the
// numbers saved in content.js instead.
// GitHub only answers so many questions an hour, so nobody can make this ask more often: a request that would get around
// Vercel's kept answer is turned away, and the last answer is also kept here for a few minutes.
const USER = "vabxsen";
const WEEKS = 26;

const ask = async (url) => {
  const answer = await fetch(url, { headers: { "User-Agent": "portfolio-board" }, signal: AbortSignal.timeout(7000) });
  if (!answer.ok) throw new Error(`${url} answered ${answer.status}`);
  return answer;
};

/** Every public repository: its stars and main language */
async function readRepos() {
  const list = await (await ask(`https://api.github.com/users/${USER}/repos?per_page=100`)).json();
  return Object.fromEntries(list.map((repo) => [repo.name, { stars: repo.stargazers_count, language: repo.language }]));
}

/** Updates per day, oldest first, starting on a Sunday. The count is only in the words of each day's tooltip */
async function readDays() {
  const page = await (await ask(`https://github.com/users/${USER}/contributions`)).text();
  const dates = {}, days = [];
  for (const [cell] of page.matchAll(/<td[^>]*data-date=[^>]*>/g)) {
    const id = cell.match(/ id="([^"]+)"/), date = cell.match(/data-date="(\d{4}-\d\d-\d\d)"/);
    if (id && date) dates[id[1]] = date[1];
  }
  for (const [, id, words] of page.matchAll(/<tool-tip[^>]* for="([^"]+)"[^>]*>([^<]*)</g)) {
    if (dates[id]) days.push([dates[id], parseInt(words.replace(/,/g, ""), 10) || 0]);
  }
  days.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  if (days.length < WEEKS * 7) throw new Error("The activity page has changed");
  const until = days[days.length - 1][0];
  const shown = (WEEKS - 1) * 7 + new Date(`${until}T00:00:00Z`).getUTCDay() + 1;
  return { until, counts: days.slice(-shown).map((day) => day[1]) };
}

let last = null; // { at, answer }
function read() {
  if (!last || Date.now() - last.at > 300000) {
    last = { at: Date.now(), answer: Promise.all([readRepos(), readDays()].map((part) => part.catch((error) => { console.error(error.message); return null; }))) };
  }
  return last.answer;
}

module.exports = async (request, response) => {
  if (request.method !== "GET" || request.url.includes("?")) { response.status(400).json({ say: "Ask for /api/github, with nothing after it" }); return; }
  const [repos, days] = await read();
  const whole = repos && days;
  response.setHeader("Cache-Control", `public, max-age=0, s-maxage=${whole ? 21600 : 300}, stale-while-revalidate=${whole ? 86400 : 300}`);
  response.status(repos || days ? 200 : 502).json({ repos, days });
};
