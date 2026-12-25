/* global SITE, gsap, Lenis */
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
  const CADEN_PAGE = "M38 29H58V41A4 4 0 0 0 62 45H74V75A4 4 0 0 1 70 79H38A4 4 0 0 1 34 75V33A4 4 0 0 1 38 29Z";
  // The projects' real logos, each in the units of its own artwork. They come from the projects' repositories; those that
  // only exist as pictures there (Scoop, Dailynx, PricePilot, PinDrop, NexRig, Slip, Legion Hub) are traced from them.
  // The hero's posters and the Work icons both draw from here
  const LOGOS = {
    scoop: `<path fill="#1f1e20" fill-rule="evenodd" d="M561.0 348.2L554.8 349.6L551.5 351.6L549.0 354.0L546.1 358.8L545.0 365.0L546.1 371.0L550.0 376.8L553.0 379.2L557.2 381.2L563.0 381.8L566.2 381.2L571.0 378.9L575.7 374.5L578.2 369.0L578.5 363.0L577.9 360.0L575.9 355.8L572.2 351.8L567.5 349.1ZM518.5 258.2L497.2 259.5L484.0 261.5L472.2 264.1L448.8 271.3L427.0 280.8L406.5 292.5L389.5 304.5L373.0 318.5L354.3 337.5L337.6 358.5L325.8 376.5L314.1 398.2L304.6 421.0L297.6 443.2L292.3 467.0L290.3 480.5L288.0 509.8L288.0 526.8L290.3 553.5L294.8 578.0L301.8 602.5L309.1 621.5L318.6 641.2L325.8 654.0L333.1 665.2L342.5 678.2L352.0 689.7L361.1 699.4L378.0 715.2L396.2 729.4L407.5 736.9L420.2 744.2L439.5 753.4L459.2 760.7L478.0 765.5L497.8 768.5L510.0 769.5L524.0 769.8L546.5 768.0L562.0 765.2L571.2 762.9L586.5 758.2L603.8 751.2L622.2 741.7L640.2 730.2L656.2 717.7L673.2 701.7L689.5 683.0L701.7 666.0L713.3 646.5L722.9 626.2L727.4 614.5L732.4 598.8L736.7 579.8L739.2 561.5L739.8 542.2L739.2 532.2L737.5 521.0L734.7 511.5L732.0 508.3L729.5 507.1L726.5 506.5L723.2 507.6L721.6 508.6L718.6 512.8L716.8 517.2L713.7 530.2L711.2 537.8L706.4 549.2L701.7 558.5L692.2 573.8L680.5 588.0L665.5 602.0L659.0 606.9L648.0 613.9L638.5 618.7L627.5 623.2L619.5 625.7L609.0 628.0L596.0 629.2L579.0 629.0L569.0 627.7L560.8 625.9L553.0 623.4L537.5 616.4L526.0 609.2L514.8 600.0L503.3 587.5L496.1 577.8L488.9 565.5L482.1 550.2L477.1 535.8L472.5 517.2L470.0 502.8L468.2 482.5L467.8 465.0L468.2 453.5L470.3 432.2L474.8 408.0L479.3 391.8L484.3 378.0L489.1 367.8L496.1 355.5L503.8 345.2L514.0 335.3L524.5 328.1L536.5 322.8L548.8 320.2L562.8 320.8L570.5 322.8L576.5 325.3L584.5 330.3L589.8 334.8L597.2 343.8L601.9 352.8L604.4 360.0L605.8 369.0L606.0 376.2L604.2 386.0L593.6 409.5L591.3 416.0L589.0 427.0L588.5 431.5L588.5 443.2L589.0 448.5L591.3 459.5L593.6 466.8L598.3 477.8L605.6 490.2L615.1 503.8L628.2 520.8L639.9 538.5L647.2 552.0L651.7 562.8L652.8 567.0L655.9 572.9L656.2 569.0L654.2 559.2L649.2 544.5L644.4 533.5L634.9 516.5L612.3 482.2L607.6 473.2L603.1 462.5L600.3 452.0L599.2 441.8L599.2 434.5L600.5 424.0L605.2 410.0L612.3 396.8L621.5 384.8L633.8 372.8L646.5 363.6L659.5 356.4L677.8 349.3L703.0 343.5L706.2 341.2L707.5 338.0L707.4 336.5L705.9 333.1L702.8 330.5L697.2 327.8L676.5 321.1L647.8 314.7L645.2 312.8L639.7 306.0L633.0 299.2L622.5 290.3L608.2 280.8L589.2 271.3L575.5 266.3L557.8 261.8L539.0 259.0Z"/>`,
    windfox: `<defs><linearGradient id="fox-earL" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F76707"/><stop offset="1" stop-color="#C2410C"/></linearGradient><linearGradient id="fox-earR" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF922B"/><stop offset="1" stop-color="#E8590C"/></linearGradient><linearGradient id="fox-innerEar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE8CC"/><stop offset="1" stop-color="#FFC078"/></linearGradient><linearGradient id="fox-faceL" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F76707"/><stop offset="1" stop-color="#D9480F"/></linearGradient><linearGradient id="fox-faceR" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFA94D"/><stop offset="1" stop-color="#F76707"/></linearGradient><linearGradient id="fox-brow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFC078"/><stop offset="1" stop-color="#FF922B"/></linearGradient><linearGradient id="fox-cheekL" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF4E6"/><stop offset="1" stop-color="#FFE3C2"/></linearGradient><linearGradient id="fox-cheekR" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#FFF0DC"/></linearGradient></defs><path d="M140 110 L421 335 L512 300 L603 335 L884 110 L904 470 L512 935 L120 470 Z" fill="#E8590C"/><polygon points="140,110 440,350 120,470" fill="url(#fox-earL)"/><polygon points="884,110 584,350 904,470" fill="url(#fox-earR)"/><polygon points="175,175 372,338 160,415" fill="url(#fox-innerEar)"/><polygon points="849,175 652,338 864,415" fill="url(#fox-innerEar)"/><polygon points="120,450 512,300 512,935" fill="url(#fox-faceL)"/><polygon points="904,450 512,300 512,935" fill="url(#fox-faceR)"/><polygon points="512,300 446,420 512,560 578,420" fill="url(#fox-brow)"/><polygon points="120,450 370,640 512,935" fill="url(#fox-cheekL)"/><polygon points="904,450 654,640 512,935" fill="url(#fox-cheekR)"/><polygon points="300,500 420,540 330,572" fill="#1F1A17"/><polygon points="724,500 604,540 694,572" fill="#1F1A17"/><polygon points="448,845 576,845 512,935" fill="#1F1A17"/><polygon points="474,853 516,853 498,872" fill="#FFFFFF" opacity="0.35"/>`,
    gecko: `<path fill="#000" fill-rule="evenodd" d="M819,248 C825,247 829,254 835,262 L894,333 Q899,339 891,347 L854,383 C832,405 824,433 824,474 C824,548 785,590 724,621 C681,644 616,675 588,716 C561,754 561,796 590,827 C627,868 694,879 746,857 C785,841 816,806 816,768 C816,721 780,678 740,650 C822,663 876,711 893,769 C918,854 876,927 810,970 C741,1017 639,1015 555,990 C471,965 407,909 390,835 C373,766 388,704 432,661 Q441,653 432,643 C381,604 353,547 353,482 C351,388 399,312 478,276 C545,245 605,249 657,257 C696,263 721,275 751,268 C776,263 803,253 819,248 Z M703,475 C703,545 648,598 581,598 C512,598 461,547 461,477 C461,406 513,352 582,352 C650,352 703,405 703,475 Z"/>`,
    zenode: `<path d="M38 24H48L26 40H16Z" fill="#c2410c"/><path d="M18 16H46A2 2 0 0 1 48 18V22A2 2 0 0 1 46 24H18A2 2 0 0 1 16 22V18A2 2 0 0 1 18 16ZM18 40H46A2 2 0 0 1 48 42V46A2 2 0 0 1 46 48H18A2 2 0 0 1 16 46V42A2 2 0 0 1 18 40Z" fill="#fb923c"/>`,
    caden: `<path d="${CADEN_PAGE}M62.485 51.515A12 12 0 1 0 62.485 68.485L58.243 64.243A6 6 0 1 1 58.243 55.757Z" fill="#fff" fill-rule="evenodd"/><path d="M60 29L74 43H62A2 2 0 0 1 60 41Z" fill="#ff7a59"/>`,
    kimi: `<defs><radialGradient id="kimi-dot" gradientUnits="userSpaceOnUse" cx="63.39" cy="34.91" r="7.56"><stop stop-color="#ffc59a"/><stop offset="1" stop-color="#f2743a"/></radialGradient></defs><path d="M41.76 36.72V71.28M42.48 59.04L56.16 45.36M48.96 52.56L59.76 71.28" fill="none" stroke="#2a1f33" stroke-width="6.84" stroke-linecap="round" stroke-linejoin="round"/><circle cx="64.8" cy="36.72" r="5.04" fill="url(#kimi-dot)"/>`,
    budgie: `<path d="M236.44 73.34L213.21 57.86A60 60 0 0 0 156 16H155.71C122.79 16.16 96 43.47 96 76.89V96.63L11.63 197.88L11.53 198A16 16 0 0 0 24 224H112A104.11 104.11 0 0 0 216 120V100.28L236.44 86.66A8 8 0 0 0 236.44 73.34ZM126.15 133.12L66.15 205.12A8 8 0 1 1 53.86 194.88L113.86 122.88A8 8 0 1 1 126.15 133.12ZM164 80A12 12 0 1 1 176 68A12 12 0 0 1 164 80Z" fill="#242722"/>`,
    dailynx: `<path d="M49.79 60.25L48.94 60.55L48.35 61.01L47.79 61.81L47.18 63.38L46.45 66.98L45.35 73.67L44.96 76.67L44.88 79.25L45.01 80.57L45.31 81.75L45.82 82.85L46.57 83.83L47.42 84.49L48.39 84.96L49.66 85.22L50.55 85.22L51.61 85.04L52.92 84.45L53.71 83.82L54.47 82.85L54.98 81.80L55.29 80.57L55.38 79.85L55.38 77.77L55.16 75.57L53.72 66.17L53.03 63.17L52.44 61.77L52.07 61.22L51.61 60.75L50.89 60.34L50.47 60.25ZM56.14 59.02L55.73 59.82L55.64 60.84L55.90 61.90L56.70 63.38L63.64 72.40L65.33 74.43L66.85 75.99L68.37 77.13L69.77 77.72L70.58 77.86L71.63 77.85L72.86 77.55L73.50 77.24L74.56 76.42L75.13 75.66L75.56 74.77L75.78 73.75L75.74 72.57L75.47 71.55L74.88 70.36L74.09 69.31L73.41 68.59L71.21 66.69L68.54 64.62L62.91 60.47L60.58 58.94L59.06 58.27L57.96 58.13L57.03 58.35L56.52 58.65ZM43.86 57.87L43.01 57.38L41.87 57.28L40.86 57.55L39.80 58.10L38.23 59.20L32.85 63.38L29.89 65.80L28.11 67.40L27.10 68.54L26.35 69.64L25.92 70.45L25.53 71.63L25.44 72.99L25.59 73.75L26.01 74.81L26.80 75.83L27.77 76.53L28.58 76.87L29.89 77.10L30.61 77.05L31.96 76.70L32.73 76.32L33.83 75.52L34.76 74.60L36.01 73.07L42.79 63.51L43.98 61.64L44.48 60.29L44.54 59.27L44.32 58.51ZM14.23 51.52L14.23 52.67L14.49 53.85L14.83 54.61L15.33 55.38L16.13 56.17L17.19 56.81L18.33 57.18L19.26 57.32L21.17 57.32L29.04 56.56L33.07 56.05L37.26 55.28L39.37 54.69L40.60 54.09L41.19 53.64L41.60 53.18L41.87 52.71L42.04 52.12L41.94 51.10L41.41 50.21L40.52 49.54L38.87 48.91L35.39 48.35L28.24 47.62L21.25 46.78L19.26 46.78L18.42 46.91L17.15 47.34L16.30 47.85L15.75 48.31L14.87 49.45L14.41 50.59ZM24.17 28.32L23.51 29.30L23.13 30.27L22.99 31.12L23.08 32.26L23.43 33.36L23.85 34.17L24.60 35.18L25.49 36.07L27.27 37.50L30.91 40.12L38.27 45.04L39.37 45.54L40.35 45.77L41.07 45.76L41.70 45.58L42.50 45.05L42.87 44.50L43.04 44.03L43.14 42.97L42.70 41.53L42.15 40.52L40.76 38.48L37.42 34.34L34.59 31.08L32.39 28.83L31.08 27.79L30.10 27.27L28.92 26.89L27.73 26.76L26.84 26.85L25.91 27.11L24.94 27.66Z" fill="#fff"/><path d="M45.95 18.22L45.23 19.14L44.59 20.45L44.29 21.51L44.12 22.86L44.20 31.16L44.50 35.01L44.88 38.15L45.22 40.18L45.82 42.93L46.37 44.71L46.97 46.19L48.45 48.81L49.24 49.87L50.55 51.27L51.48 52.06L52.92 53.08L54.83 54.10L57.07 54.94L58.93 55.41L64.01 56.26L75.87 57.58L78.49 57.75L81.08 57.75L82.26 57.56L83.49 57.15L84.46 56.59L85.31 55.84L86.06 54.78L86.57 53.56L86.71 52.75L86.71 51.61L86.57 50.76L86.06 49.45L85.22 48.35L84.17 47.52L82.98 46.97L81.75 46.66L80.95 46.57L78.58 46.61L75.95 46.91L68.54 48.09L65.50 48.43L63.46 48.56L61.30 48.56L59.95 48.43L59.23 48.22L58.81 47.76L58.77 47.33L58.99 46.82L60.71 45.18L63.59 42.82L72.27 36.28L73.96 34.84L75.26 33.40L75.94 32.30L76.45 31.03L76.63 30.31L76.67 29L76.45 27.90L76.15 27.18L75.78 26.59L75.11 25.87L74.34 25.33L73.62 24.99L72.82 24.77L71.55 24.68L70.41 24.87L69.35 25.20L68.59 25.59L67.57 26.26L65.83 27.82L63.34 30.65L55.08 41.57L54.28 42.41L53.81 42.62L53.56 42.62L53.06 42.25L52.80 41.57L52.67 38.36L52.71 35.94L52.96 32.56L53.22 30.61L54.65 23.67L54.70 21.89L54.47 20.53L53.93 19.22L53.13 18.12L52.33 17.46L51.06 16.86L50.08 16.68L49.28 16.68L48.09 16.91L46.95 17.41Z" fill="#d0f135"/>`,
    pricepilot: `<path d="M59.93 27.91L59.33 27.52L58.69 27.35L57.93 27.41L57.06 27.84L34.45 50.52L34.05 50.79L33.45 51.02L32.62 51.12L31.94 50.94L31.54 50.74L30.98 50.24L30.71 49.84L30.52 49.36L30.42 48.60L30.52 48.09L30.83 47.37L31.06 47.05L47.37 30.62L47.63 30.18L47.80 29.63L47.80 29.07L47.63 28.51L47.41 28.15L46.77 27.64L46.25 27.48L45.65 27.47L44.42 27.80L42.03 28.68L40.03 29.68L37.68 31.15L35.65 32.78L33.97 34.41L32.82 35.77L31.67 37.36L30.56 39.23L29.83 40.67L29.28 41.99L28.68 43.74L27.99 46.81L27.79 48.60L27.75 50.76L28.03 53.63L28.36 55.22L28.80 56.74L29.44 58.45L30.14 59.89L30.66 60.09L31.22 59.85L60.01 30.94L60.47 30.14L60.57 29.23L60.40 28.59Z" fill="#fff"/><path d="M70.85 55.30L70.41 55.10L69.86 55.34L54.47 70.85L54.35 71.13L54.35 71.41L54.52 71.76L54.98 71.93L56.90 71.40L58.53 70.76L59.93 70.09L61.36 69.25L63 68.13L64.23 67.11L65.71 65.67L66.86 64.35L67.73 63.20L68.73 61.64L69.45 60.33L70.12 58.81L70.76 57.02L71.05 55.78ZM71.65 43.38L71.25 43.11L70.81 42.96L70.06 42.90L69.42 43.08L68.86 43.42L43.27 69.22L42.92 69.90L42.78 70.45L42.88 71.17L43.08 71.65L43.42 72.09L44.02 72.48L44.62 72.65L45.45 72.59L46.33 72.13L71.81 46.45L72.16 45.85L72.37 44.86L72.20 44.18L71.92 43.66ZM68.70 32.81L68.22 32.50L67.50 32.30L66.59 32.39L65.91 32.78L34.45 64.55L34.14 65.11L33.98 65.91L34.02 66.27L34.25 66.91L34.69 67.46L35.25 67.81L36 67.98L36.68 67.89L37.40 67.54L68.82 35.89L69.23 35.17L69.37 34.61L69.38 34.21L69.21 33.57Z" fill="#0ff"/>`,
    pindrop: `<defs><linearGradient id="pin-wing" gradientUnits="userSpaceOnUse" x1="380" y1="330" x2="830" y2="40"><stop stop-color="#0a0a0a"/><stop offset=".45" stop-color="#2b2b2b"/><stop offset=".75" stop-color="#8a8a8a"/><stop offset="1" stop-color="#d6d6d6"/></linearGradient><linearGradient id="pin-left" gradientUnits="userSpaceOnUse" x1="60" y1="420" x2="450" y2="450"><stop stop-color="#dedede"/><stop offset="1" stop-color="#b4b4b4"/></linearGradient><linearGradient id="pin-right" gradientUnits="userSpaceOnUse" x1="440" y1="470" x2="560" y2="850"><stop stop-color="#d9d9d9"/><stop offset="1" stop-color="#fff"/></linearGradient></defs><g stroke="#fff" stroke-width="7" stroke-linejoin="round"><path d="M8 381L852 26L445 411Z" fill="url(#pin-wing)"/><path d="M893 12L577 884L467 438Z" fill="#050505"/></g><path d="M14 389L458 420L306 648Z" fill="url(#pin-left)"/><path d="M458 420L577 888L306 648Z" fill="url(#pin-right)"/>`,
    nexrig: `<path d="M30.39 20.39L30.20 20.86L30.20 32.93L30.40 33.55L30.78 34.10L68.48 59.05L68.87 59.21L69.26 59.22L69.69 59.02L69.88 58.55L69.88 46.68L69.84 46.05L69.71 45.62L69.26 44.96L61.33 39.58L50.20 32.20L31.99 20.52L31.25 20.16L30.78 20.17Z" fill="#8a26ff"/><path d="M30.39 41.21L30.20 41.68L30.20 53.32L30.44 54.10L31.02 54.77L62.34 75.64L68.59 79.91L68.91 80.03L69.26 80.04L69.71 79.80L69.88 79.34L69.88 67.97L69.64 66.84L69.32 66.29L68.98 65.90L58.44 58.76L31.60 41.07L31.25 40.94L30.90 40.94Z" fill="#fff"/>`,
    slip: `<path d="M74.65 16.38L73.32 15.64L72.07 15.24L70.27 15.12L69.10 15.25L31.29 26.18L30.12 26.65L28.16 27.75L26.41 29.18L24.93 30.86L23.91 32.46L23.10 34.26L22.66 35.70L22.30 38.12L22.30 39.53L22.47 41.05L22.90 42.89L23.29 43.95L23.80 44.96L24.78 46.48L26.02 47.89L26.95 48.71L28.20 49.60L46.99 60.42L47.10 60.59L46.95 60.74L30.31 66.11L29.02 66.73L27.70 67.59L26.76 68.36L25.62 69.49L25.01 70.20L23.92 71.76L23.09 73.32L22.47 75L22.07 76.91L22.11 78.71L22.32 79.69L22.71 80.78L23.10 81.56L23.72 82.42L24.92 83.58L25.74 84.09L26.52 84.44L27.46 84.71L28.44 84.88L29.65 84.88L31.52 84.52L69.10 72.80L70.82 71.94L72.23 70.97L73.59 69.73L74.91 68.16L76.10 66.21L76.82 64.53L77.46 62.19L77.70 60.27L77.70 58.98L77.50 57.42L77.10 55.82L76.28 53.79L75.65 52.66L74.95 51.64L74.22 50.74L73.32 49.84L71.68 48.57L60.39 42.33L53.12 38.20L52.98 38.01L53.09 37.87L69.34 32.76L70.27 32.34L71.29 31.74L72.89 30.51L74.33 29.02L75.69 27.11L76.71 25.04L77.10 23.71L77.30 21.99L77.27 21.25L77.11 20.23L76.86 19.41L76.48 18.55L75.89 17.62Z" fill="#fff"/><path d="M65.89 46.29L65.32 45.70L64.88 45.08L63.95 44.48L63.71 44.17L60.16 42.29L59.92 42.08L58.79 41.51L57.11 40.48L55.55 39.70L54.77 39.40L54.57 39.11L54.06 38.76L53.20 38.33L51.60 38.28L48.83 39.24L48.40 39.27L46.29 40.03L45.86 40.05L42.58 41.20L42.15 41.22L40.04 41.98L39.61 42.01L37.50 42.76L37.07 42.79L35.90 43.18L35.35 43.45L34.73 43.87L33.52 45.08L32.86 46.37L32.62 47.11L32.62 48.95L32.80 49.38L32.83 49.80L33.06 50.47L34.08 52.11L34.48 52.54L34.73 52.96L35.12 53.18L35.55 53.58L36.21 53.92L36.41 54.21L37.97 54.90L38.17 55.18L38.55 55.29L38.83 55.62L40.31 56.26L40.51 56.55L41.09 56.94L41.68 57.05L41.88 57.33L42.27 57.44L42.47 57.72L43.12 58.06L43.36 58.27L45 59L45.20 59.28L45.78 59.68L47.03 60.30L48.36 60.31L51.72 59.15L52.15 59.13L55.43 57.98L55.86 57.96L60.31 56.42L60.74 56.39L63.67 55.42L64.61 54.95L65.23 54.53L65.86 53.91L66.28 53.28L66.94 51.95L67.15 51.29L67.14 48.98L66.71 47.73Z" fill="#bebebe"/>`,
    arsenal: `<defs><linearGradient id="atlas-steel" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#d6dae0"/><stop offset=".45" stop-color="#8a8f98"/><stop offset="1" stop-color="#b8bcc4"/></linearGradient></defs><path d="M16 5L18.6 13.4L27 16L18.6 18.6L16 27L13.4 18.6L5 16L13.4 13.4Z" fill="url(#atlas-steel)"/><circle cx="16" cy="16" r="1.9" fill="#131417"/>`,
    mindkit: `<path d="M36 28H72A8 8 0 0 1 80 36V72A8 8 0 0 1 72 80H36A8 8 0 0 1 28 72V36A8 8 0 0 1 36 28ZM38 34H70A4 4 0 0 1 74 38V70A4 4 0 0 1 70 74H38A4 4 0 0 1 34 70V38A4 4 0 0 1 38 34Z" fill="#fff" fill-rule="evenodd"/><circle cx="54" cy="54" r="8" fill="#fff"/><path d="M46 20H50V28H46ZM58 20H62V28H58ZM46 80H50V88H46ZM58 80H62V88H58ZM20 46H28V50H20ZM20 58H28V62H20ZM80 46H88V50H80ZM80 58H88V62H80Z" fill="#fff"/>`,
    zipp: `<path d="M28 28H50V50H28ZM34 34H44V44H34ZM58 28H80V50H58ZM64 34H74V44H64ZM28 58H50V80H28ZM34 64H44V74H34Z" fill="#fff" fill-rule="evenodd"/><path d="M58 58H66V66H58ZM72 58H80V66H72ZM65 65H73V73H65ZM72 72H80V80H72Z" fill="#ffe286"/>`,
    legion: `<path d="M15.57 18.65L16.09 19.21L35.47 35.71L44.96 43.95L45.81 44.80L48.75 69.69L49.89 80.43L50.10 81.07L50.86 75.20L54.26 45.62L54.44 44.73L56.37 42.97L84.30 18.98L84.54 18.69L84.10 18.82L77.62 22.12L52.03 35.69L50.12 36.64L49.77 36.51L39.41 30.83L31.48 26.61L23.12 22.31L15.94 18.76Z" fill="#e11d48"/>`,
    ps2pc: `<path d="M0 0H4V20H0ZM7 0H11V20H7ZM14 0H18V20H14Z" fill="#fff"/><path d="M21 0H25V20H21Z" fill="#fff" opacity=".3"/>`,
    folio: `<path d="M22 12H2M5.45 5.11L2 12V18A2 2 0 0 0 4 20H20A2 2 0 0 0 22 18V12L18.55 5.11A2 2 0 0 0 16.76 4H7.24A2 2 0 0 0 5.45 5.11ZM6 16H6.01M10 16H10.01" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  };

  // Each poster is a 500 x 700 drawing: colours, where the words go (y; size: a smaller name, for a long one), and the project's real logo on a simple pattern.
  const range = (n) => [...Array(n).keys()];
  const POSTER_ART = {
    // The bird in front of a sun
    "Scoop": { bg: "#f7a98b", ink: "#1f1e20", y: 82, draw: () => `${[["#ffc4ad", 306], ["#ef3b1d", 258], ["#ffe6da", 210]].map(([fill, r]) => `<circle cx="250" cy="446" r="${r}" fill="${fill}"/>`).join("")}
      <g transform="translate(250 446) scale(.63) translate(-514 -514)">${LOGOS.scoop}</g>` },
    // The fox in front of rays
    "WindFox Studio": { bg: "#0d4a36", ink: "#fff", y: 622, size: 58, draw: () => `${range(12).map((i) => {
      const [from, to] = [i * 30, i * 30 + 15].map((deg) => `${(250 + 640 * Math.cos(deg * Math.PI / 180)).toFixed(1)} ${(286 + 640 * Math.sin(deg * Math.PI / 180)).toFixed(1)}`);
      return `<path d="M250 286L${from}L${to}Z" fill="#125a43"/>`;
    }).join("")}
      <g transform="translate(250 286) scale(.5) translate(-512 -522)">${LOGOS.windfox}</g>` },
    // The curled g, as big as the paper allows, in black and white
    "Gecko AI": { bg: "#fff", ink: "#000", y: 82, draw: () => `<g transform="translate(250 422) scale(.65) translate(-624 -631)">${LOGOS.gecko}</g>` },
    // The ribbon Z over a dotted page
    "Zenode": { bg: "#0b0b0f", ink: "#fb923c", ink2: "#fff", y: 622, draw: () => `${range(20).flatMap((row) => range(18).map((col) => `<circle cx="${14 + col * 28 + (row % 2 ? 14 : 0)}" cy="${14 + row * 28}" r="1.6" fill="#44444f"/>`)).join("")}
      <g transform="translate(250 286) scale(10) translate(-32 -32)">${LOGOS.zenode}</g>` },
    // The folded page on top of a fan of other pages
    "Caden": { bg: "#1f49ff", ink: "#fff", y: 82, draw: () => `<g transform="translate(250 428) scale(8) translate(-54 -54)">${[["#3a60ff", 24], ["#5a7bff", 12]].map(([fill, turn]) => `<path transform="rotate(${turn} 54 54)" d="${CADEN_PAGE}" fill="${fill}"/>`).join("")}
      <path d="M38 29H60L74 43V75A4 4 0 0 1 70 79H38A4 4 0 0 1 34 75V33A4 4 0 0 1 38 29Z" fill="#1f49ff" stroke="#1f49ff" stroke-width="1.6"/>
      ${LOGOS.caden}</g>` },
  };

  function posterText(className, y, fill, text) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", "text");
    Object.entries({ class: className, x: 30, y, fill }).forEach(([name, value]) => node.setAttribute(name, value));
    node.textContent = text;
    return node;
  }

  function renderPosters() {
    const list = document.querySelector("[data-posters]");
    SITE.posters.forEach((project) => {
      const index = SITE.projects.findIndex((p) => p.name === project);
      const look = POSTER_ART[project];
      if (index < 0 || !look) return; // a misspelt name, or no artwork: leave that poster out
      const p = SITE.projects[index];
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 500 700");
      svg.setAttribute("aria-hidden", "true");
      svg.innerHTML = `<rect width="500" height="700" fill="${look.bg}"/>${look.draw(p)}`;
      const name = posterText("poster-name", look.y, look.ink, p.name);
      if (look.size) name.style.fontSize = `${look.size}px`;
      svg.append(name, posterText("poster-tagline", look.y + 42, look.ink2 || look.ink, p.tagline));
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

  /* ---------- Work: a shelf of 3D app icons (filterable by the What I Build keys) ---------- */
  // Every project is a chunky icon lying in one endless row. The picked one stands in the middle; the arrows, a drag or
  // a swipe slide the next one in, and it jumps up to face you while the last lies down. The cursor nudges the others.
  // Drawn live with WebGL. Without WebGL the same buttons show the icons flat, all at once.

  // The icons: 100 x 100 drawings. A project that isn't listed gets its first letter on one of ICON_SPARE's colours.
  const line = (color, width, d) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  /** A logo in the middle of an icon: how much to scale it, and where its own middle is. */
  const iconLogo = (logo, scale, x, y) => `<g transform="translate(50 50) scale(${scale}) translate(${-x} ${-y})">${logo}</g>`;
  const ICON_ART = {
    "Scoop": { bg: "#f7a98b", art: iconLogo(LOGOS.scoop, .146, 514, 514) },
    "Kimi": { bg: "#f6eee3", art: iconLogo(LOGOS.kimi, 1.62, 54, 53.2) },
    "Budgie": { bg: "#f5e889", art: iconLogo(LOGOS.budgie, .29, 124, 120) },
    "Zenode": { bg: "#0b0b0f", art: iconLogo(LOGOS.zenode, 1.9, 32, 32) },
    "Dailynx": { bg: "#0d4a36", art: iconLogo(LOGOS.dailynx, 1.02, 49.7, 51.3) },
    "PricePilot": { bg: "#1f49ff", art: iconLogo(LOGOS.pricepilot, 1.5, 49.7, 49.6) },
    "PinDrop": { bg: "#5b35f5", art: iconLogo(LOGOS.pindrop, .082, 450, 470) },
    "NexRig": { bg: "#101014", art: iconLogo(LOGOS.nexrig, 1.22, 50, 52.5) },
    "Gecko AI": { bg: "#0c0c0c", art: iconLogo(LOGOS.gecko.replace("#000", "#fff"), .096, 625, 630) },
    "Slip": { bg: "#ff5a2b", art: iconLogo(LOGOS.slip, 1.05, 50, 50) },
    "Arsenal Atlas": { bg: "#131417", art: iconLogo(LOGOS.arsenal, 3.3, 16, 16) },
    "WindFox Studio": { bg: "#7fcfff", art: iconLogo(LOGOS.windfox, .0781, 512, 522) },
    "MindKit": { bg: "#0a8fb0", art: iconLogo(LOGOS.mindkit, 1.04, 54, 54) },
    "Caden": { bg: "#121316", art: iconLogo(LOGOS.caden, 1.35, 54, 54) },
    "Zipp": { bg: "#6246d9", art: iconLogo(LOGOS.zipp, 1.2, 54, 54) },
    "Legion Hub": { bg: "#f4f1ea", art: iconLogo(LOGOS.legion, 1.02, 50, 50) },
    "PS2PC": { bg: "#14286b", art: iconLogo(LOGOS.ps2pc, 2.6, 12.5, 10) },
    "Folio": { bg: "#4169f0", art: iconLogo(LOGOS.folio, 2.9, 12, 12) },
    // No logo of their own yet
    "CoreMonitor": { bg: "#0fa896", art: `${line("#fff", 8, "M14 54H32L42 28L56 76L66 54H74")}<circle cx="82" cy="54" r="7" fill="#d6ff5c"/>` },
    "QR Generator": { bg: "#8fe6b8", art: '<path d="M22 22H62V62H22ZM32 32H52V52H32Z" fill="#0c2b1c" fill-rule="evenodd"/><path d="M38 38H46V46H38ZM68 22H78V32H68ZM68 42H78V62H68ZM22 68H32V78H22ZM42 68H62V78H42ZM68 68H78V78H68Z" fill="#0c2b1c"/>' },
  };
  const ICON_SPARE = [["#0088cc", "#fff"], ["#ffade4", "#5c0f3d"], ["#25a750", "#fff"], ["#fff570", "#000"]];

  const SHELF = {
    start: "PinDrop", // the project standing up when the page opens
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
    const vec3 SUN = vec3(-0.4417, 0.8032, 0.4016);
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
    uniform float self;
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
        if (abs(float(i) - self) < 0.5 || spot[i].w < 0.02) continue;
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
    const [spareBg, spareInk] = ICON_SPARE[i % ICON_SPARE.length];
    const look = ICON_ART[p.name] || { bg: spareBg, letter: p.name[0], ink: spareInk };
    const c = el("canvas");
    c.width = c.height = size;
    const ctx = c.getContext("2d");
    ctx.fillStyle = look.bg;
    ctx.fillRect(0, 0, size, size);
    if (look.letter) {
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

  /** Everything that touches the graphics card. Returns null when WebGL isn't available. */
  function shelfPainter(canvas, count) {
    const gl = canvas.getContext("webgl", { alpha: false, antialias: true, powerPreference: "high-performance" });
    if (!gl) return null;
    const names = ["view", "spot", "across", "up", "face", "tint", "one", "oneX", "oneY", "oneZ", "oneTint", "eye", "self", "picture", "patch_"];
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
        gl.uniform4fv(icon.at.spot, flatten(icons.map((it) => [it.x, it.y, it.z, it.half])));
        gl.uniform3fv(icon.at.across, flatten(icons.map((it) => it.axes[0])));
        gl.uniform3fv(icon.at.up, flatten(icons.map((it) => it.axes[1])));
        gl.uniform3fv(icon.at.face, flatten(icons.map((it) => it.axes[2])));
        gl.uniform1i(icon.at.picture, 0);
        gl.activeTexture(gl.TEXTURE0);
        icons.forEach((it, i) => {
          if (it.half <= 0.02 || !textures[i]) return;
          one(icon.at, it);
          gl.uniform1f(icon.at.self, i);
          gl.bindTexture(gl.TEXTURE_2D, textures[i]);
          gl.drawElements(gl.TRIANGLES, shape.faces.length, gl.UNSIGNED_SHORT, 0);
        });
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
    let current = Math.max(0, SITE.projects.findIndex((p) => p.name === SHELF.start));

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

    let swap = 0;
    function describe(now) {
      const p = SITE.projects[current];
      buttons.forEach((b, i) => {
        b.setAttribute("aria-pressed", String(i === current));
        if (i === current) b.dataset.openProject = String(i); else delete b.dataset.openProject;
        b.tabIndex = i === current || stage.classList.contains("is-flat") ? 0 : -1; // one stop for the Tab key; the arrow keys do the rest
      });
      const fill = () => {
        const actions = el("div", "shelf-actions");
        actions.appendChild(openProjectButton("Open project", current, "shelf-open"));
        if (p.live) actions.appendChild(externalLink(p.liveLabel || "Live", p.live));
        if (p.source) actions.appendChild(externalLink("Source", p.source));
        const name = el("h3", "", p.name);
        name.style.setProperty("--letters", p.name.length); // long names get smaller on phones, to stay on one line
        info.replaceChildren(name, el("p", "", p.tagline), actions);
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
    const arrows = [["Previous project", -1, "M19 12H5M11 6l-6 6 6 6"], ["Next project", 1, "M5 12h14M13 6l6 6-6 6"]].map(([label, by, d]) => {
      const b = el("button", `shelf-arrow ${by < 0 ? "is-back" : "is-next"}`);
      b.type = "button";
      b.setAttribute("aria-label", label);
      b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
      b.addEventListener("click", () => step(by));
      stage.appendChild(b);
      return b;
    });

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
      arrows.forEach((b) => { b.hidden = n < 2; });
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
      if (slow.length > 50) {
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
      try { await document.fonts.load('900 40px "Archivo Expanded"', "g"); } catch { /* the fallback font draws the letter */ }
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
    aim();
    seat();
    const refit = () => {
      aim();
      seat();
      if (painter && ready && arrived) paint(); // a resized canvas is blank
      start();
    };
    if ("ResizeObserver" in window) { const ro = new ResizeObserver(refit); ro.observe(stage); ro.observe(section); }
    else window.addEventListener("resize", refit);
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

  // One sound engine for every section. Starting it can hold the page up for a tenth of a second, so that happens while
  // the page loads, behind the black start, and not on the visitor's first click. It sleeps until they click something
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
    if (soundOn) startEngine();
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
            ctx.font = `700 0.33px "Fredoka", sans-serif`;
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
    async function build({ layout, base, cutouts, lights }, width, sharp, beside) {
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
        // What flies out stays clear of the heading, or of the names in the row above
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
        const turn = a.turn * s + bob * 0.5;
        const c = Math.cos(turn) * size;
        const d = Math.sin(turn) * size;
        g.setTransform(c, d, -d, c, edge + x, b.top + y);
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

  /* ---------- Dot-matrix portrait (About): "Through the eye" ---------- */
  const DOT_PUSH_RADIUS = 90; // px around the cursor that dots react to
  const DOT_PUSH = 16; // max px a dot is pushed outward
  // Lengths are counted in dots of the portrait. The [from, to] pairs are parts of the scroll through the scene, from
  // 0 (the stage just pinned) to 1 (about to let go)
  const EYE = {
    appear: [-0.4, 0.3], // the face slowly comes out of the black. In screens of scroll: 0 is when the stage pins
    grow: [-0.3, 0.66], // it grows from `small` to its full size. In screens too
    small: 0.3,
    burst: [0.24, 0.45], // it comes apart, into the distance
    fly: [0.28, 0.63], // you fly through its dots, into the eye, until the last dot fills the screen
    last: [0.4, 0.65], // the last dot, a pink one, shows up in this part of the flight
    land: [0.66, 0.88], // the pink shrinks into the line's full stop
    lens: 124, // how far away the face is
    deep: 198, // how far the dots scatter. The last one waits at the end
    trail: 10, // how long a tail they fly with
    dot: 1.1, // the last one's radius
    view: [106, 134], // how much of the portrait fits in the stage, across and down
    middle: [65.6, 66], // the spot of the portrait that's in the middle
    maxPixels: 6e6,
  };
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const smoothstep = (v) => v * v * (3 - 2 * v);

  // One dot, drawn as a round head with a tail to where it was a moment ago
  const EYE_DOT_VERTEX = `
    precision highp float;
    attribute vec2 aCorner;
    attribute vec3 aDot; // place and radius
    attribute vec2 aOwn; // how far back it scatters, how late it appears
    uniform vec2 uSize, uMiddle;
    uniform vec4 uCamera; // place, how deep in, and how deep in a moment ago
    uniform vec4 uCursor; // place, reach, strength
    uniform vec3 uScene; // lens, how scattered, how much has appeared
    uniform vec2 uPixel; // size of a screen pixel, and how far the cursor pushes
    varying vec2 vAt;
    varying vec4 vShape;
    vec3 seen(float camera) {
      float away = aOwn.x * uScene.y - camera;
      if (away < 0.7) return vec3(0.0, 0.0, -1.0);
      float k = uScene.x / away;
      return vec3(uMiddle + (aDot.xy - uCamera.xy) * k, aDot.z * (1.0 - uScene.y * 0.4) * k);
    }
    void main() {
      vec3 head = seen(uCamera.z);
      vec3 tail = seen(uCamera.w);
      float light = smoothstep(0.0, 1.0, uScene.z * 1.3 - aOwn.y);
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
    void main() {
      float t = vShape.x > 0.0 ? clamp(-vAt.x / vShape.x, 0.0, 1.0) : 0.0;
      float off = length(vAt + vec2(t * vShape.x, 0.0)) - vShape.y * (1.0 - t);
      gl_FragColor = vec4(clamp(0.5 - off / vShape.z, 0.0, 1.0) * vShape.w);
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

  function setupDotPortrait() {
    const scene = document.querySelector("[data-eye-scene]");
    const stage = scene.querySelector(".eye-stage");
    const wrap = scene.querySelector("[data-dots-wrap]");
    const canvas = wrap.querySelector("[data-dots]");
    const line = scene.querySelector("[data-eye-line]");
    const stop = line.querySelector(".eye-stop");
    const map = SITE.about && SITE.about.map;
    if (!map) { wrap.remove(); scene.classList.add("is-still"); return; }

    const [midX, midY] = EYE.middle;
    const dots = [];
    Uint8Array.from(atob(map.dots), (ch) => ch.charCodeAt(0)).forEach((size, i) => {
      if (size) dots.push({ x: (i % map.width) + 0.5 - midX, y: Math.floor(i / map.width) + 0.5 - midY, r: size / 510 });
    });
    const eye = { x: map.eye[0] - midX, y: map.eye[1] - midY };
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
        const cell = Math.min(canvas.width / EYE.view[0], canvas.height / EYE.view[1]);
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        dots.forEach((d) => {
          const x = canvas.width / 2 + d.x * cell, y = canvas.height / 2 + d.y * cell;
          ctx.moveTo(x + d.r * cell, y);
          ctx.arc(x, y, d.r * cell, 0, Math.PI * 2);
        });
        ctx.fill();
      };
      draw();
      window.addEventListener("resize", draw);
      return;
    }

    const pink = getComputedStyle(stop).color.match(/[\d.]+/g).slice(0, 3).map((v) => v / 255);
    const corners = [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]];
    const data = new Float32Array(dots.flatMap((d) => {
      const back = Math.random() ** 1.4 * EYE.deep;
      const late = Math.random() * 0.3;
      return corners.flatMap((corner) => [...corner, d.x, d.y, d.r, back, late]);
    }));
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
      [["aCorner", 2, 0], ["aDot", 3, 2], ["aOwn", 2, 5]].forEach(([name, size, offset]) => {
        const at = gl.getAttribLocation(face.p, name);
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, size, gl.FLOAT, false, 28, offset * 4);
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

      const cell = Math.min(W / EYE.view[0], (H - navGap) / EYE.view[1]);
      const lens = EYE.lens * cell;
      const burst = smoothstep(part(EYE.burst));
      const fly = part(EYE.fly);
      const toEye = smoothstep(clamp01(burst * 1.25));
      const faceSize = EYE.small ** (1 - smoothstep(closer)); // it comes closer by the same share with each bit of scroll
      const deep = -EYE.lens / faceSize + (EYE.deep + EYE.lens) * (0.7 * fly + 0.3 * (1 - (1 - fly) ** 1.6));
      const camera = [eye.x * toEye, eye.y * toEye, deep, deep - (fly ? EYE.trail * Math.sin(Math.PI * Math.min(1, fly * 1.15)) : 0)];
      const strength = 1 - clamp01(burst * 6); // the cursor lets go as the face comes apart
      cursor.k += ((cursor.on ? strength : 0) - cursor.k) * 0.18;
      const settled = Math.abs((cursor.on ? strength : 0) - cursor.k) < 0.01;
      gl.useProgram(face.p);
      gl.uniform2f(face.at.uSize, W, H);
      gl.uniform2f(face.at.uMiddle, cx, cy);
      gl.uniform4f(face.at.uCamera, ...camera);
      gl.uniform4f(face.at.uCursor, cursor.x, cursor.y, DOT_PUSH_RADIUS * grow, cursor.k);
      gl.uniform3f(face.at.uScene, lens, burst, shown);
      gl.uniform2f(face.at.uPixel, 1 / scale, DOT_PUSH * grow);
      gl.drawArrays(gl.TRIANGLES, 0, dots.length * 6);

      // The last dot waits at the far end, where the eye was, and fills the screen
      const k = lens / Math.max(EYE.deep - deep, 0.01);
      const r = Math.min(reach * 2, EYE.dot * k * smoothstep(clamp01((fly - EYE.last[0]) / (EYE.last[1] - EYE.last[0]))));
      if (r > 0.1) pinkDot(cx + (eye.x - camera[0]) * k, cy + (eye.y - camera[1]) * k, r);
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
        if (lenis) lenis.scrollTo(target, { offset: NAV_OFFSET * grown() });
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
    const plural = (n, word) => `${n.toLocaleString("en")} ${word}${n === 1 ? "" : "s"}`;
    const icon = (name) => {
      const { bg, art } = ICON_ART[name] || { bg: "#000", art: "" };
      return { bg, svg: `<svg viewBox="0 0 100 100" aria-hidden="true">${art}</svg>` };
    };
    const items = SITE.github.projects.map((item) => {
      const project = SITE.projects.find((p) => p.name === item.project);
      return { ...item, url: project.source, repo: project.source.split("/").pop() };
    });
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
      const put = (n) => { shown = n; node.textContent = Math.round(n).toLocaleString("en"); };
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
    if ("ResizeObserver" in window) new ResizeObserver(fit).observe(months); else window.addEventListener("resize", fit);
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
        const on = date.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
        return { level: BOARD.steps.filter((step) => count >= step).length, tip: `${count ? plural(count, "update") : "No updates"} on ${on}` };
      });
      // A month's name goes under its first full week, unless the next month or the edge is too close to leave room
      starts.forEach(([week, name], i) => {
        if ((starts[i + 1]?.[0] ?? weeks) - week < 2) return;
        const label = el("span", "", name);
        label.style.gridColumnStart = String(week + 1);
        months.append(label);
      });
      fit();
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
      tip.textContent = squares[i].tip;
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
      const { bg, svg } = icon(next.project);
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(bg.slice(i, i + 2), 16));
      top.node.classList.toggle("is-dark", r * 0.3 + g * 0.59 + b * 0.11 < 140);
      top.node.style.background = bg;
      topName.textContent = next.project;
      topArt.innerHTML = svg;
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
      const { bg, svg } = icon(item.project);
      const row = el("li"), link = el("a", "pick"), face = el("span", "pick-icon");
      row.style.setProperty("--i", String(i));
      face.style.background = bg;
      face.innerHTML = svg;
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
      waveName(); // shows that the name can move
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
    const layers = range(PIECES.shadowLayers).map((i) => [i * 2.4, Math.sqrt((i + 0.5) / PIECES.shadowLayers)]);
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

  renderPosters();
  setupHero();
  setupNameStretch();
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
  setupScroll();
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
  setupDotPortrait();
  runIntro();
  setupCtaSwarm();
  setupShake();
  if (hasGsap && !reduceMotion && !motionPaused) revealJourney();
})();
