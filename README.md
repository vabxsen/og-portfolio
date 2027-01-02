# Vaibhav Sen — Portfolio

A single-page portfolio in plain HTML, CSS and JavaScript. Before deployment, Vercel checks that the public `content.js` contains no hidden projects.

## Preview

- **Quickest:** double-click `index.html`. It opens in your browser and works as-is.
- **Like a real server:** double-click `preview.bat` to open a preview on port 5500. It uses Node.js if installed (`tools/serve.js`), or the static Python preview (`tools/serve.py`). The edit page needs Node.js. The preview listens on this computer’s loopback address.

## Edit content

The easy way is the [edit page](#edit-page). By hand, everything you'd change lives in **`content.js`**:

| What | Key |
| --- | --- |
| Public projects: name, tagline, stack, links, screenshots (`gallery`, kept but not shown), `summary` and `features` | `projects` |
| The hero's five posters: which projects, left to right. Artwork made for a project is in `art.js`; without it, the poster shows its icon or first letter | `posters` |
| Dot-matrix portrait in the About section. Only its dots are published, never the photo. To change the photo, or the dot count, outlines and contrast, open `tools/portrait.html` in a browser | `about-map.js` |
| Stat circles under "Always building" | `stats` |
| Tools strip, What I Build keys (their pictures come from `tools/keys.html`), big scrolling social links | `tools`, `services`, `bigLinks` |
| Journey timeline, oldest first (add `when: "2022"` to a stage to show a year), and the black card that ends it | `journey`, `journeyEnd` |
| Email the contact chat sends to | `email` |
| What the contact chat says at each step (`{name}` becomes the visitor's name) | `chat` |

Put images in `assets/` and reference them like `"assets/scoop.png"`.

## Edit page

`/admin/` is the editor for projects, hero posters, the toolkit, numbers, journey, links and contact chat. **Preview** shows unpublished changes in your browser. Use the eye beside a project to keep it and any new screenshots as a draft in this browser. Drafts stay here when you publish other changes. If you move an already public project to a draft, publishing removes its listing. Previously published files can still be available in the repository or older deployments.

- **On this computer:** double-click `preview.bat` and open http://localhost:5500/admin/. There's no sign-in, and **Save** writes to `content.js` in this folder. Nothing goes live until you push it.
- **On the live site:** https://vabxsen.vercel.app/admin/. Only the owner's GitHub account gets in, and **Publish** makes one commit on `main`, which Vercel puts live in about a minute. Pull before you edit files by hand afterwards.

It changes `content.js` and adds pictures to `assets/projects/`, nothing else. The page is in `admin/`, and the code that signs in and saves is in `api/admin.js`.

### Switching it on for the live site

It stays closed until these are done once:

1. On GitHub, open **Settings → Developer settings → GitHub Apps → New GitHub App** and fill in:
   - **GitHub App name:** anything that's still free, and **Homepage URL:** `https://vabxsen.vercel.app`
   - **Callback URL:** `https://vabxsen.vercel.app/api/admin?do=callback`
   - **Expire user authorization tokens:** leave it on
   - **Webhook → Active:** off
   - **Repository permissions → Contents:** Read and write. Leave everything else at No access
   - **Where can this GitHub App be installed?** Only on this account
2. Create it, copy its **Client ID**, and press **Generate a new client secret**.
3. Under **Private keys**, press **Generate a private key**: GitHub wants one before it installs an app. The site doesn't use it, so delete the file it downloads.
4. In the app's menu, choose **Install App → Only select repositories → og-portfolio**.
5. On Vercel, open the project's **Settings → Environment Variables** and add both for **Production**: `GITHUB_APP_CLIENT_ID` and `GITHUB_APP_CLIENT_SECRET`. They belong only there, never in this public repository.
6. Redeploy the site, then open `/admin/` and sign in.

To shut the edit page again, delete those two variables and redeploy. A new client secret signs everyone out.

## Background music

The site loops `assets/music.mp3` (“Go!” by NEFFEX). To add it:

1. Download the MP3 from NEFFEX's official links (in the YouTube video's description or on neffex.com). Don't rip it from YouTube itself.
2. Save it as `assets/music.mp3`.

It's opt-in: nothing plays until the visitor presses **♪ Play music** in the bottom-right (on phones it's at the end of the Menu, with Pause motion, so neither covers the page). Then it loops, and the same button turns it off. If a visitor leaves it on, it resumes on their first click next visit. NEFFEX's copyright-free tracks require credit, which runs in the footer ticker (`music.credit` in `content.js`). Until the file exists, the button stays hidden and nothing plays.

## Contact chat

**Let’s Talk** opens a short chat that asks for the visitor's name, message and email, one at a time. With `formEndpoint` empty, **Send** opens the visitor's email app with everything filled in. To receive messages directly:

1. Create a free form at https://formspree.io.
2. Copy its endpoint (looks like `https://formspree.io/f/abcdwxyz`).
3. Paste it into `formEndpoint` in `content.js`.

## Share image

`og-image.png` is the picture shown when the site's link is shared (WhatsApp, LinkedIn, Discord, X). It's a 1200 × 630 copy of the hero, made from `tools/og-image.html`, which loads the real site, so it always shows the current name and posters. After changing the design, remake it with the command at the top of that file, then bump the `?v=` number on the two `og-image.png` links in `index.html` so sharing apps fetch the new one.

## Deploying

The site lives at https://vabxsen.vercel.app. Every push to `main` deploys it automatically.

If you move to a custom domain, replace `vabxsen.vercel.app` with the new domain in:

- `index.html`: the canonical link, the share-preview tags and the structured data
- The GitHub App's callback URL, if the [edit page](#edit-page) is switched on
- `robots.txt`
- `sitemap.xml`
