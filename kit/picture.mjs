#!/usr/bin/env node
// Draw stand-in pictures for a demo when the person has none: wide (1600x900) PNGs, drawn here, never downloaded.
//   node picture.mjs <folder> coffee plant     writes coffee.png and plant.png in that folder
//   node picture.mjs <folder> all              one of each
//   node picture.mjs <folder> my-drawing.svg   your own SVG, as a 1600x900 PNG beside it
// The bottom fifth of each is plain and dark, so a caption laid over the picture can be read.
// Say in the report that the pictures are stand-ins.
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import { findChrome } from "./chrome.mjs";

const table = (wall, top, front) => `<rect width="1600" height="900" fill="${wall}"/><rect y="610" width="1600" height="290" fill="${front}"/><rect y="610" width="1600" height="14" fill="${top}"/>`;
const shade = (x, y, rx) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="20" fill="#000" opacity=".28"/>`;
const pictures = {
  bread: table("#e9d3b0", "#7a5236", "#4a2f20") + `<circle cx="1290" cy="200" r="100" fill="#f7e9cd"/>` +
    [[520, "#b96f33", "#d7934c"], [1010, "#a95f29", "#c98241"]].map(([x, dark, light]) => shade(x, 690, 270) +
      `<path d="M${x - 260} 680 C${x - 280} 470 ${x - 130} 390 ${x} 390 S${x + 280} 470 ${x + 260} 680 Z" fill="${dark}"/><path d="M${x - 215} 600 C${x - 200} 480 ${x - 90} 430 ${x + 10} 430 S${x + 190} 480 ${x + 215} 570 C${x + 90} 520 ${x - 90} 530 ${x - 215} 600 Z" fill="${light}"/>` +
      [-120, -10, 100].map((d) => `<path d="M${x + d - 25} 600 Q${x + d - 8} 510 ${x + d + 45} 452" stroke="#f3dcb4" stroke-width="16" stroke-linecap="round" fill="none"/>`).join("")).join(""),
  coffee: table("#cfdcd6", "#6f5140", "#3b2a22") + shade(800, 700, 330) +
    `<ellipse cx="800" cy="685" rx="330" ry="34" fill="#f4efe6"/><ellipse cx="800" cy="678" rx="240" ry="20" fill="#dcd4c6"/>` +
    `<path d="M1010 460 q150 -10 140 90 q-10 95 -190 85" stroke="#fffaf0" stroke-width="34" fill="none"/>` +
    `<path d="M560 420 H1040 C1040 590 960 680 800 680 S560 590 560 420 Z" fill="#fffaf0"/><ellipse cx="800" cy="420" rx="240" ry="46" fill="#efe6d6"/><ellipse cx="800" cy="424" rx="214" ry="36" fill="#5b3621"/><path d="M720 424 q80 -34 160 0 q-80 34 -160 0" fill="#d9b58c"/>` +
    [700, 800, 900].map((x) => `<path d="M${x} 340 q-34 -50 0 -100 t0 -100" stroke="#fff" stroke-width="14" stroke-linecap="round" fill="none" opacity=".65"/>`).join(""),
  jam: table("#f3dfd3", "#8a5a44", "#4b2c27") + shade(800, 716, 240) +
    `<rect x="600" y="300" width="400" height="410" rx="54" fill="#f7eee8"/><rect x="622" y="360" width="356" height="330" rx="42" fill="#9c1f35"/><rect x="622" y="360" width="80" height="330" rx="40" fill="#c43a50"/>` +
    `<rect x="585" y="225" width="430" height="92" rx="22" fill="#d9a441"/><rect x="585" y="280" width="430" height="14" fill="#b98427"/><rect x="690" y="455" width="230" height="140" rx="12" fill="#fff8ec"/><path d="M805 485 c-36 0 -44 60 0 82 c44 -22 36 -82 0 -82" fill="#9c1f35"/>` +
    [[380, 640], [450, 660], [1180, 650]].map(([x, y]) => `<path d="M${x} ${y} q20 -110 90 -130" stroke="#5b7a3a" stroke-width="8" fill="none"/><circle cx="${x}" cy="${y}" r="42" fill="#b3263f"/><circle cx="${x - 13}" cy="${y - 14}" r="10" fill="#e88b98"/>`).join(""),
  plant: table("#dfe6d2", "#8b6a4c", "#3f3327") + `<rect x="1130" y="90" width="300" height="380" fill="#f6f4e6"/><path d="M1280 90 V470 M1130 280 H1430" stroke="#b9c2a6" stroke-width="12"/>` + shade(760, 716, 200) +
    [[-75, 250, "#3f7a4a"], [-45, 330, "#5a9a5c"], [-15, 380, "#3f7a4a"], [18, 370, "#6bab68"], [48, 320, "#4c8a52"], [78, 240, "#6bab68"]].map(([a, l, c]) => `<g transform="translate(760 500) rotate(${a})"><path d="M0 0 C-70 -${l * 0.4} -50 -${l * 0.85} 0 -${l} C50 -${l * 0.85} 70 -${l * 0.4} 0 0 Z" fill="${c}"/><path d="M0 0 V-${l * 0.9}" stroke="#2f5d39" stroke-width="5"/></g>`).join("") +
    `<path d="M610 490 H910 L870 710 H650 Z" fill="#c96f4a"/><rect x="592" y="470" width="336" height="56" rx="12" fill="#dd8660"/>`,
  hills: `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6c58f"/><stop offset="1" stop-color="#fbe9cf"/></linearGradient></defs><rect width="1600" height="900" fill="url(#s)"/><circle cx="1130" cy="290" r="92" fill="#fff4dc"/>` +
    `<path d="M0 520 L260 330 L470 480 L740 270 L1010 500 L1250 380 L1600 540 V900 H0 Z" fill="#b98f8f"/><path d="M0 610 Q300 450 640 590 T1240 560 T1600 610 V900 H0 Z" fill="#7d7a86"/><path d="M0 710 Q420 560 860 690 T1600 670 V900 H0 Z" fill="#46606a"/><path d="M0 780 Q500 690 1000 760 T1600 750 V900 H0 Z" fill="#21363f"/>` +
    [[260, 700], [330, 690], [1240, 690]].map(([x, y]) => `<path d="M${x} ${y - 120} L${x + 42} ${y + 30} H${x - 42} Z" fill="#1c2f37"/>`).join(""),
  books: table("#d5dbe6", "#7b5a45", "#332a2b") + shade(700, 706, 330) +
    [[430, 640, 540, 62, "#2f5d7c"], [470, 576, 480, 64, "#d98d3a"], [445, 520, 500, 56, "#a83f3f"], [500, 470, 420, 50, "#4d7a5b"]].map(([x, y, w, h, c]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${c}"/><rect x="${x + w - 70}" y="${y + 9}" width="70" height="${h - 18}" fill="#f7f0e2"/><rect x="${x + 50}" y="${y + h / 2 - 5}" width="${w * 0.4}" height="10" rx="5" fill="#fff" opacity=".55"/>`).join("") +
    shade(1160, 706, 110) + `<rect x="1070" y="520" width="180" height="185" rx="24" fill="#fffaf0"/><path d="M1250 560 q74 0 66 56 q-8 50 -66 46" stroke="#fffaf0" stroke-width="22" fill="none"/>`,
};

const [folder, ...asked] = process.argv.slice(2);
const names = asked.includes("all") ? Object.keys(pictures) : asked;
const wrong = names.filter((n) => !pictures[n] && !/\.svg$/i.test(n));
if (!folder || !names.length || wrong.length) {
  if (wrong.length) console.error("No picture called " + wrong.join(", ") + ".");
  console.error("usage: picture.mjs <folder> <picture...>\n  pictures: " + Object.keys(pictures).join(", ") + ", all, or a file of your own ending in .svg");
  process.exit(1);
}
fs.mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ executablePath: findChrome() });
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  for (const n of names) {
    const file = pictures[n] ? null : [n, path.join(folder, n)].find((f) => fs.existsSync(f));
    if (!pictures[n] && !file) { console.error("Cannot find " + n); process.exitCode = 1; continue; }
    const svg = pictures[n] ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900">${pictures[n]}</svg>` : fs.readFileSync(file, "utf8").replace(/^[\s\S]*?(?=<svg)/, "");
    await page.setContent(`<style>*{margin:0}svg{display:block;width:1600px;height:900px}</style>${svg}`);
    const out = path.join(folder, path.basename(n).replace(/\.svg$/i, "") + ".png");
    await page.screenshot({ path: out });
    console.log("Drew " + out);
  }
} finally { await browser.close(); }
