// All site content lives here. To use your own photos, drop them in ./assets
// and point the paths below at them (e.g. image: "assets/scoop.png").
const SITE = {
  // The About section's dot-matrix portrait, drawn from the brightness map in about-map.js
  // (the photo itself is never published). Delete about-map.js's script tag to hide it.
  // columns: dots across (more = finer detail). zoom/focus: crop in around a point (0..1 of the photo).
  // gamma: below 1 brightens mid-tones, above 1 darkens them. sharpen: edge crispness (0 = off, ~1 = strong).
  // dot: biggest dot radius as a share of a cell (0.5 touches its neighbours).
  // eye: where the scroll zoom heads, as a share of the portrait's width and height ([0, 0] is its top-left).
  // It dives into the brightest dot near that point (this one is just outside the left eye).
  // The map is 96 px wide, so columns above about 96 / zoom add dots but no extra detail.
  about: {
    columns: 76,
    zoom: 1.25,
    focus: [0.48, 0.42],
    gamma: 0.82,
    sharpen: 1.3,
    dot: 0.42,
    eye: [0.31, 0.465],
  },

  // Big stat circles in the "Always building" marquee. Each number is counted from the lists below,
  // so it stays right as projects are added: count "projects", "tools", or a project cat ("web", "mobile", "ai"…).
  // A fixed number still works too: { value: "5", label: "Years" }.
  stats: [
    { count: "projects", label: "Projects" },
    { count: "tools", label: "Tools" },
    { count: "web", label: "Web apps" },
    { count: "mobile", label: "Mobile apps" },
    { count: "ai", label: "AI projects" },
  ],

  // The hero's five posters, left to right: names from `projects` below. The name and tagline are printed on the poster,
  // and clicking opens the project's card. Each needs its artwork in POSTER_ART (script.js).
  posters: ["Scoop", "WindFox Studio", "Gecko AI", "Zenode", "Caden"],

  // Used by the hero posters, the Work list and the project detail pop-up.
  // cover: card visual — kind "phone" | "browser" | "icon"; omit for a styled text card.
  // gallery: images shown in the pop-up. summary/features come from each repo's README.
  // `cats` must match a service `cat` below so the What I Build keys can filter the Work list.
  projects: [
    {
      name: "Scoop", tagline: "Your media. Your device.", platform: "Android", cats: ["mobile"],
      stack: "Kotlin · Jetpack Compose · Material 3 · Room",
      live: "https://vabxsen.github.io/Scoop/", source: "https://github.com/vabxsen/Scoop",
      cover: { src: "assets/projects/scoop-home.jpg", kind: "phone" },
      gallery: [
        { src: "assets/projects/scoop-home.jpg", kind: "phone" },
        { src: "assets/projects/scoop-configure.jpg", kind: "phone" },
        { src: "assets/projects/scoop-downloads.jpg", kind: "phone" },
        { src: "assets/projects/scoop-settings.jpg", kind: "phone" },
      ],
      summary: "A free, local-first image, video and audio downloader for Android. Scoop resolves a pasted or shared link, lets you configure exactly how it's saved, and downloads it straight to your device through a bundled yt-dlp runtime — no server in the middle, no account, no ads, no analytics.",
      features: [
        "Paste or share a link from any app — Scoop registers as a share target",
        "Analyze before downloading: title, uploader, duration and thumbnail",
        "Video or audio-only, chosen per download",
        "Playlists: pick exactly which videos to grab from a checklist",
        "Live download queue that keeps running in the background",
        "Embedded subtitles and cover art, plus direct image and gallery downloads",
      ],
    },
    {
      name: "Kimi", tagline: "Small rituals. Brighter days.", platform: "Android", cats: ["mobile"],
      stack: "Kotlin · Jetpack Compose · Firebase",
      source: "https://github.com/vabxsen/Kimi",
      cover: { src: "assets/projects/kimi-today.jpg", kind: "phone" },
      gallery: [
        { src: "assets/projects/kimi-overview.jpg", kind: "plain", wide: true },
        { src: "assets/projects/kimi-today.jpg", kind: "phone" },
        { src: "assets/projects/kimi-insights.jpg", kind: "phone" },
        { src: "assets/projects/kimi-new-habit.jpg", kind: "phone" },
      ],
      summary: "A joyful, privacy-conscious habit tracker that makes building habits feel encouraging instead of demanding. Create small rituals, check in each day, reflect in a private journal, and see your progress without being punished for rest days. Fully native — no WebView — with light and dark themes and Kimi's flower mascot.",
      features: [
        "Today: check off habits by tap or swipe, or run a timed focus session with ambient sound",
        "Habits with custom icons, colours, schedules, dayparts and goals",
        "Insights: weekly wins, streaks and 30-day consistency",
        "A garden that grows with petals, badges, weekly quests and streak freezes",
        "A private journal with moods and voice notes that stay on your phone",
        "Rest days are not failures — they're left out of streaks entirely",
      ],
    },
    {
      name: "Budgie", tagline: "A clearer picture of your subscriptions.", platform: "Android · Web", cats: ["mobile"],
      stack: "Kotlin · Jetpack Compose · WorkManager · Firebase · React",
      source: "https://github.com/vabxsen/budgie",
      summary: "Budgie brings recurring payments, renewal dates and spending into one place. It's a native Android app plus a companion website prototype, sharing a butter-yellow and botanical-ink visual direction.",
      features: [
        "Weekly, monthly and yearly billing with a renewal calendar",
        "Renewal notifications, budgets and free-trial tracking",
        "Category insights, search and archiving",
        "Offline-first, with optional Google sign-in and sync",
        "Light and dark themes, plus CSV/JSON backups",
        "An interactive React + Vite website prototype",
      ],
    },
    {
      name: "Zenode", tagline: "Your notes. Plain files. Fast.", platform: "Desktop · Windows", cats: ["desktop"],
      stack: "Electron · TypeScript · CodeMirror 6 · d3-force · WebGL · Firebase",
      // liveLabel renames the "Live" button (a desktop app is downloaded, not visited)
      live: "https://github.com/vabxsen/Zenode/releases/latest", liveLabel: "Download",
      source: "https://github.com/vabxsen/Zenode",
      cover: { src: "assets/projects/zenode.png", kind: "icon" },
      gallery: [{ src: "assets/projects/zenode.png", kind: "icon" }],
      summary: "A fast, local-first Markdown knowledge base for Windows. Your notes stay plain .md files in a folder you choose, readable by any editor (Obsidian included), with links, search, a graph and canvases on top, and optional Google sign-in to sync them between computers.",
      features: [
        "Live Preview editor on CodeMirror 6: Markdown hides until your cursor touches it",
        "[[Wikilinks]], backlinks, and renames that update every link",
        "Graph view drawn with WebGL, laid out by d3-force in a background worker",
        "Canvases in the open JSON Canvas format, compatible with Obsidian",
        "Built for big vaults: 10,000 notes indexed in about 2.5 s, search under 50 ms",
        "Crash recovery, file history and conflict handling, so no edit is lost",
      ],
    },
    {
      name: "Dailynx", tagline: "Small habits. Lasting progress.", platform: "Web", cats: ["web"],
      stack: "React 19 · TypeScript · Vite · Tailwind CSS · Firebase · Recharts",
      live: "https://dailynx.web.app/", source: "https://github.com/vabxsen/Dailynx",
      cover: { src: "assets/projects/dailynx.jpg", kind: "browser" },
      gallery: [{ src: "assets/projects/dailynx.jpg", kind: "browser" }],
      summary: "A modern, installable habit tracker with streaks, XP levels, achievements, sleep tracking and an AI coach.",
      features: [
        "A daily time table that resets itself at your local midnight",
        "Streaks, best streak, monthly counts and a today-progress ring",
        "XP and levels from 0 to 100, plus 13 unlockable achievements",
        "Sleep tracker with weekly and monthly charts",
        "Optional Gemini-powered AI coach",
        "Cloud sync with offline support",
      ],
    },
    {
      name: "PricePilot", tagline: "Know the right moment to buy.", platform: "Web", cats: ["web"],
      stack: "React · TypeScript · Firebase · Cloudflare Workers · GitHub Actions",
      live: "https://pricepilot.web.app/", source: "https://github.com/vabxsen/PricePilot",
      summary: "A mobile-first, installable price tracker. Paste a product link from almost any store — Amazon, Flipkart, Myntra, Best Buy and more — and PricePilot resolves the price, watches it around the clock and charts its history. Built to run entirely on free tiers, a constraint that shaped the whole architecture.",
      features: [
        "Track any product URL and set a target price",
        "Insights: price drops, potential savings, all-time low and high",
        "Hourly price-history charts from one week to all time",
        "Real retailer logos for 20+ stores",
        "A wishlist for things you're not ready to track yet",
        "Installable and works offline",
      ],
    },
    {
      name: "PinDrop", tagline: "Location sharing. Permission first.", platform: "Web", cats: ["web"],
      stack: "React 19 · TypeScript · Express 5 · Socket.IO · Prisma · PostgreSQL",
      live: "https://pindrop-locationtracker.firebaseapp.com/", source: "https://github.com/vabxsen/PinDrop",
      cover: { src: "assets/projects/pindrop.jpg", kind: "browser" },
      gallery: [
        { src: "assets/projects/pindrop.jpg", kind: "browser" },
        { src: "assets/projects/pindrop-share.jpg", kind: "plain", wide: true },
      ],
      summary: "Consent-based location sharing links: create a link, share it anywhere, and see exactly where it was opened the moment someone says yes — never before.",
      features: [
        "Shareable links with expiry dates and usage caps",
        "Explicit opt-in only — nothing is captured until the visitor agrees",
        "Real-time delivery over Socket.IO, plotted on a map with addresses",
        "Analytics: acceptance rate, daily volume and top countries",
        "CSV export of every response",
        "Google or email sign-in, light and dark mode",
      ],
    },
    {
      name: "NexRig", tagline: "Plan the build. Check every part.", platform: "Web", cats: ["web"],
      stack: "React · TypeScript · Zustand · Firebase",
      live: "https://nexrig.web.app/", source: "https://github.com/vabxsen/Nexrig",
      summary: "A PC build planner that catches incompatible parts before you buy them. Pick a CPU, then a motherboard, and NexRig tells you right away whether they fit — not after checkout.",
      features: [
        "Live compatibility checks across 8 part categories",
        "Wattage meter with a recommended PSU size",
        "Monthly and yearly running-cost estimates in your currency",
        "FPS estimates across 30+ games",
        "A 1–10 build rating with a transparent breakdown",
        "Side-by-side build comparison, synced across devices",
      ],
    },
    {
      name: "Gecko AI", tagline: "Any AI model. Your own key.", platform: "Android · AI", cats: ["mobile", "ai"],
      stack: "Kotlin · Jetpack Compose · Hilt · Room · OkHttp",
      source: "https://github.com/vabxsen/gecko",
      cover: { src: "assets/projects/gecko.jpg", kind: "icon" },
      gallery: [{ src: "assets/projects/gecko.jpg", kind: "icon" }],
      summary: "A native Android chat app for AI models that runs on your own API key. Paste a key and Gecko recognises the provider, checks that a model really answers, and connects, with your chats, keys and settings kept on your phone.",
      features: [
        "Paste an API key and connect: the provider is picked from the key's format",
        "Chat with documents: PDFs, text and Markdown, with a source preview to check page references",
        "Read any answer aloud with Android's speech engine",
        "Saved drafts bring back unfinished messages and attachments",
        "A connection check that explains key, quota, rate-limit and outage problems",
        "Light and dark themes",
      ],
    },
    {
      name: "Slip", tagline: "Send a file. Any device to any device.", platform: "Web", cats: ["web"],
      stack: "React 19 · TypeScript · WebRTC · Firebase",
      live: "https://slip6.web.app/", source: "https://github.com/vabxsen/Slip",
      cover: { src: "assets/projects/slip.jpg", kind: "browser" },
      gallery: [{ src: "assets/projects/slip.jpg", kind: "browser" }],
      summary: "The easy way to move files between any two devices. Pair them with a QR code or a six-digit code, drop your files in, and they travel straight from one device to the other over an encrypted connection.",
      features: [
        "Pair by scanning a QR code or typing a six-digit code",
        "Drag and drop files or whole folders",
        "Live progress while files travel",
        "Trusted devices, and sending straight to a username",
        "A history of your transfers",
        "Optional Google sign-in and sync",
      ],
    },
    {
      name: "Arsenal Atlas", tagline: "Military history, one machine at a time.", platform: "Web", cats: ["web"],
      stack: "React 19 · TypeScript · Vite · Firebase · Three.js · D3",
      live: "https://arsenalatlas.firebaseapp.com/", source: "https://github.com/vabxsen/Arsenal-Atlas",
      cover: { src: "assets/projects/arsenal-atlas.jpg", kind: "browser" },
      gallery: [{ src: "assets/projects/arsenal-atlas.jpg", kind: "browser" }],
      summary: "An encyclopedia of military equipment, led by its pictures. It holds the specifications and history of 482 entries, from firearms and armour to aircraft and ships.",
      features: [
        "482 entries across 44 categories",
        "Compare specifications side by side",
        "Explore by country, conflict or timeline",
        "Images from Wikimedia",
        "Favourites and themes",
        "Keeps working on a poor connection",
      ],
    },
    {
      name: "WindFox Studio", tagline: "Set up a new PC in one go.", platform: "Desktop · Windows", cats: ["desktop"],
      stack: "Tauri 2 · Rust · React · TypeScript · Fluent UI",
      live: "https://github.com/vabxsen/WindFox-Studio/releases/latest", liveLabel: "Download",
      source: "https://github.com/vabxsen/WindFox-Studio",
      cover: { src: "assets/projects/windfox-studio.jpg", kind: "icon" },
      gallery: [{ src: "assets/projects/windfox-studio.jpg", kind: "icon" }],
      summary: "A small Windows 11 app that gets a PC ready. Say what you use it for, tick the apps you want, and it installs them all with a single permission prompt, then looks for the drivers you're missing.",
      features: [
        "App suggestions for gaming, work, AI, entertainment and more",
        "Official packages only, through winget or the Microsoft Store",
        "Finds missing drivers and the updates Windows Update offers",
        "Makes a restore point before installing any driver",
        "Looks at home on Windows 11, in light and dark mode",
        "A simulate mode that runs everything without installing",
      ],
    },
    {
      name: "MindKit", tagline: "Nine AI tools. All on your phone.", platform: "Android · AI", cats: ["mobile", "ai"],
      stack: "Kotlin · Jetpack Compose · Material 3 · ML Kit · Gemini Nano · Room",
      live: "https://github.com/vabxsen/MindKit/releases/latest", liveLabel: "Download",
      source: "https://github.com/vabxsen/MindKit",
      cover: { src: "assets/projects/mindkit.jpg", kind: "icon" },
      gallery: [{ src: "assets/projects/mindkit.jpg", kind: "icon" }],
      summary: "An offline-first AI toolkit for Android. Nine tools run on the phone itself, with no account, no server and no API key. Some need a phone with Gemini Nano; the rest work without it.",
      features: [
        "Ask, summarize, rewrite and proofread",
        "Pull text out of photos, and translate offline",
        "Describe images and transcribe speech",
        "Send one tool's result straight to the next",
        "Share text, a picture or audio into it from any app",
        "Searchable history that stays on the phone, or none at all",
      ],
    },
    {
      name: "Caden", tagline: "Opens your files. Never goes online.", platform: "Android", cats: ["mobile"],
      stack: "Kotlin · Jetpack Compose · Hilt · Room · DataStore",
      live: "https://github.com/vabxsen/caden/releases/latest", liveLabel: "Download",
      source: "https://github.com/vabxsen/caden",
      cover: { src: "assets/projects/caden.jpg", kind: "icon" },
      gallery: [{ src: "assets/projects/caden.jpg", kind: "icon" }],
      summary: "A fast, fully offline file viewer for Android. It opens PDFs, Office files and e-books, and has no internet permission at all, so nothing you open can leave your phone.",
      features: [
        "Opens PDF, Word, Excel, PowerPoint, EPUB, CSV and text files",
        "Highlight, add notes, sign and fill forms in PDFs",
        "Files show as previews: a PDF's first page, a book's cover",
        "Recent and starred files, plus your own folders",
        "Search inside documents",
        "Light and dark themes",
      ],
    },
    {
      name: "Zipp", tagline: "Your links. In a QR.", platform: "Android", cats: ["mobile"],
      stack: "Kotlin · Jetpack Compose · CameraX · ML Kit · ZXing",
      live: "https://github.com/vabxsen/Zipp/releases/latest", liveLabel: "Download",
      source: "https://github.com/vabxsen/Zipp",
      cover: { src: "assets/projects/zipp-create.jpg", kind: "phone" },
      gallery: [
        { src: "assets/projects/zipp-create.jpg", kind: "phone" },
        { src: "assets/projects/zipp-scan.jpg", kind: "phone" },
        { src: "assets/projects/zipp-result.jpg", kind: "phone" },
      ],
      summary: "Turns any web link into a QR code you can share, and scans codes without a connection. Everything is decoded on the phone.",
      features: [
        "Paste a link and share its code as a picture",
        "Scan with the camera, or from a photo or screenshot",
        "Copy, share or open what a code says",
        "Springy buttons and an animated QR reveal",
      ],
    },
    {
      name: "Legion Hub", tagline: "One dashboard for a Legion laptop.", platform: "Desktop · Windows", cats: ["desktop"],
      stack: "C# · .NET 9 · WPF · WMI",
      live: "https://github.com/vabxsen/Legion-Hub/releases/latest", liveLabel: "Download",
      source: "https://github.com/vabxsen/Legion-Hub",
      cover: { src: "assets/projects/legion-hub.jpg", kind: "icon" },
      gallery: [{ src: "assets/projects/legion-hub.jpg", kind: "icon" }],
      summary: "A monitoring and control hub for Lenovo Legion laptops, as a desktop app and a command line. It checks what each laptop supports and only offers what really works on it.",
      features: [
        "Live processor, graphics and memory readings with graphs",
        "Power modes that follow the Windows power plan",
        "Keyboard backlight and screen brightness",
        "An overlay that keeps the numbers on top of your game",
        "Automation rules for battery, temperature, time or a running game",
        "A simulation mode to try it on any Windows PC",
      ],
    },
    {
      name: "PS2PC", tagline: "PS5 programs, turned into PC ones.", platform: "Desktop · Windows & Linux", cats: ["desktop"],
      stack: "C++ · CMake · SPIR-V · Python",
      live: "https://vabxsen.github.io/PS2PC/", source: "https://github.com/vabxsen/PS2PC",
      cover: { src: "assets/projects/ps2pc.jpg", kind: "browser" },
      gallery: [{ src: "assets/projects/ps2pc.jpg", kind: "browser" }],
      summary: "Converts PS5 executables into native Windows and Linux programs, with no emulator running alongside. It's my customized fork of AnyPS5 by boykopovar and its contributors, made for research and preservation, and it's still a work in progress.",
      features: [
        "A converter that runs in the browser, so files stay on your device",
        "Rewrites the executable in the PC's own format",
        "Its own versions of the system libraries programs expect",
        "Translates shaders to SPIR-V",
        "Controllers, keyboard and mouse, with your own mapping",
      ],
    },
    {
      name: "Folio", tagline: "Your files, neatly kept.", platform: "Web", cats: ["web"],
      stack: "React · Vite · Tailwind CSS · Framer Motion · Base44",
      source: "https://github.com/vabxsen/Folio",
      summary: "A file manager that lives in the browser, with the folders, shortcuts and right-click menus you'd expect from a desktop one.",
      features: [
        "Upload by dragging files in, and sort them into folders",
        "Cut, copy, paste and rename, one item or many",
        "Previews, favourites and recent files",
        "A recycle bin that can put things back",
        "A chart of what's taking up space",
        "Grid and list views",
      ],
    },
    {
      name: "CoreMonitor", tagline: "Every sensor in your PC, live.", platform: "Desktop · Windows", cats: ["desktop"],
      stack: "C# · .NET 10 · WPF · LibreHardwareMonitor · OxyPlot",
      source: "https://github.com/vabxsen/CoreMonitor",
      summary: "A Windows app that reads the sensors inside your PC and shows each one's current, lowest and highest value.",
      features: [
        "Processor, graphics, memory, storage, network and battery sensors",
        "Current, minimum and maximum for every reading",
        "A live graph for any sensor",
        "Search to find one quickly",
        "Logs readings to a CSV file every five seconds",
        "Tucks away in the system tray",
      ],
    },
    {
      name: "QR Generator", tagline: "Any link to a QR code.", platform: "Desktop · Python", cats: ["desktop"],
      stack: "Python · qrcode",
      // The script is on this branch; the repo's main one only has the readme
      source: "https://github.com/vabxsen/Qr-Generator",
      summary: "A tiny Python script that turns any link into a QR code and saves it as a picture. Three lines, one job.",
      features: [
        "Paste a link into the script and run it",
        "Saves the code as a PNG",
      ],
    },
  ],
  tools: ["React", "TypeScript", "JavaScript", "Tailwind CSS", "Electron", "Python", "Firebase", "Kotlin", "Android", "Jetpack Compose", "Figma", "UI/UX Design", "Git & GitHub"],

  // The Open Source board. The live numbers come from GitHub through api/github.js; the stars, languages, repos and days
  // here are a copy saved on 2026-12-25, shown only when GitHub can't be reached. does: what a project's icon says when
  // pointed at. days.counts: updates per day up to `until`, oldest first, starting on a Sunday.
  github: {
    projects: [
      { project: "Scoop", does: "Downloads video, audio and images to your phone", language: "Kotlin", stars: 24 },
      { project: "Kimi", does: "A joyful, private habit tracker", language: "Kotlin", stars: 0 },
      { project: "Budgie", does: "Keeps track of subscriptions and renewals", language: "Kotlin", stars: 0 },
      { project: "Zenode", does: "Fast Markdown notes, kept as plain files", language: "TypeScript", stars: 0 },
      { project: "Dailynx", does: "A habit tracker with streaks, sleep and an AI coach", language: "TypeScript", stars: 2 },
      { project: "PricePilot", does: "Watches a product’s price and charts it", language: "TypeScript", stars: 4 },
      { project: "PinDrop", does: "Shares a location only after someone says yes", language: "TypeScript", stars: 1 },
      { project: "NexRig", does: "Plans a PC build and checks that the parts fit", language: "TypeScript", stars: 2 },
      { project: "Gecko AI", does: "Chats with AI models using your own key", language: "Kotlin", stars: 0 },
      { project: "Slip", does: "Sends files straight from one device to another", language: "TypeScript", stars: 2 },
      { project: "Arsenal Atlas", does: "A picture encyclopedia of military equipment", language: "TypeScript", stars: 1 },
      { project: "WindFox Studio", does: "Sets up a new Windows PC in one go", language: "TypeScript", stars: 0 },
      { project: "MindKit", does: "Nine AI tools that run on the phone itself", language: "Kotlin", stars: 0 },
      { project: "Caden", does: "Opens PDFs, Office files and e-books offline", language: "Kotlin", stars: 0 },
      { project: "Zipp", does: "Makes and scans QR codes", language: "Kotlin", stars: 0 },
      { project: "Legion Hub", does: "Monitors and controls Lenovo Legion laptops", language: "C#", stars: 0 },
      { project: "PS2PC", does: "Turns PS5 programs into PC ones. A fork of AnyPS5", language: "C++", stars: 4 },
      { project: "Folio", does: "A file manager that lives in the browser", language: "JavaScript", stars: 0 },
      { project: "CoreMonitor", does: "Shows every sensor in your PC, live", language: "C#", stars: 0 },
      { project: "QR Generator", does: "A tiny Python script that makes QR codes", language: "Python", stars: 2 },
    ],
    repos: 36, // all public repositories, also the ones not listed here
    days: {
      until: "2026-12-25",
      counts: [0, 0, 4, 3, 0, 8, 9, 28, 33, 59, 9, 21, 9, 12, 8, 7, 6, 6, 7, 14, 12, 5, 0, 10, 0, 11, 63, 109, 15, 14, 4, 30, 40, 13, 6, 2, 2, 39, 0, 0, 0, 0, 2, 8, 0, 0, 0, 5, 0, 8, 3, 4, 0, 0, 1, 28, 4, 23, 31, 1, 9, 11, 5, 17, 8, 5, 3, 10, 10, 22, 11, 10, 13, 2, 31, 16, 14, 12, 1, 11, 5, 18, 1, 1, 1, 0, 2, 2, 0, 1, 3, 12, 23, 1, 1, 0, 0, 0, 6, 0, 8, 0, 0, 0, 0, 0, 12, 21, 8, 9, 14, 3, 44, 24, 3, 7, 4, 2, 0, 0, 4, 0, 0, 3, 1, 14, 2, 11, 1, 0, 9, 2, 8, 0, 15, 15, 8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 9, 1, 6, 0, 6, 6, 3, 2, 0, 1, 7, 0, 3, 0, 0, 0, 11, 24],
    },
  },

  // The big keys under "What I Build". cat: which projects a key counts and shows, and whose pictures fly out of it.
  // typed: how pressing it ends the heading, "I build …". The symbols on the keys are set in tools/keys.html
  // in assets/keys, in this order, so to add, remove or reorder keys, remake those with tools/keys.html.
  services: [
    { title: "Web", cat: "web", typed: "web apps" },
    { title: "Android", cat: "mobile", typed: "Android apps" },
    { title: "Desktop", cat: "desktop", typed: "desktop apps" },
    { title: "AI", cat: "ai", typed: "AI apps" },
  ],

  // Rotating sticker cards (the waxyweb "testimonial" slot).
  // The Journey timeline, oldest first. To show a year on a stage, add when: "2022" (any short text works).
  journey: [
    { text: "Started with Python automation and computer vision: drowsiness detection, QR tools, and text-to-speech.", title: "Foundation", sub: "Python & automation" },
    { text: "Building with TypeScript, React, and Firebase — from daily habits and PDF tools to price tracking and PC planning.", title: "Products", sub: "Web & interface design" },
    { text: "Extending the work into native Android with Scoop and Gecko, and onto the desktop with Zenode and Native AI.", title: "Exploring", sub: "Android, desktop & AI" },
  ],
  // The black card that ends the timeline: where the journey has led
  journeyEnd: { text: "From the first wireframe to the final interaction, I care about the details that make software feel effortless.", title: "The craft", sub: "How I work" },

  // Big scrolling text links (socials only) between the link lists and the contact block.
  bigLinks: [
    { label: "Gmail", url: "mailto:cheeseburst06@gmail.com" },
    { label: "GitHub", url: "https://github.com/vabxsen" },
    { label: "Instagram", url: "https://www.instagram.com/vabxsen" },
    { label: "Discord", url: "https://discord.com/users/1254441363630460994" },
    { label: "Steam", url: "https://steamcommunity.com/profiles/76561199735052667/" },
  ],

  email: "cheeseburst06@gmail.com",

  // What the contact chat says at each step. {name} becomes the visitor's name, {email} the address above.
  chat: {
    hello: "Hey! 👋 Let’s build something good. First, what’s your name?",
    message: "Nice to meet you, {name}! What’s on your mind? A project, an opportunity, or just a good question?",
    email: "Got it! What’s your email, so I can reply?",
    badEmail: "Hmm, that doesn’t look like an email address. Mind checking it?",
    ready: "Thanks, {name}! All set. Press Send when you’re ready.",
    opened: "Opening your email app with everything filled in. If nothing opens, email me at {email}.",
    sent: "Thank you! Your message is on its way. I’ll get back to you soon.",
    failed: "Couldn’t send right now. Please email me at {email}.",
  },

  // Looping background music, opt-in: it plays only when the visitor presses the ♪ "Play music"
  // button (and resumes on later visits if they left it on). Put the file at assets/music.mp3.
  // If the file is missing, the ♪ button simply stays hidden.
  music: {
    src: "assets/music.mp3",
    volume: 0.35,
    credit: "Music: “Go!” by NEFFEX",
  },

  // Where the contact chat sends messages. Leave empty to open the visitor's email app instead.
  // To receive messages directly: make a free form at https://formspree.io,
  // then paste its endpoint here, e.g. "https://formspree.io/f/abcdwxyz".
  formEndpoint: "",  copyright: "2026 Vaibhav Sen. All rights reserved.",
};
