// Regenerates app icons and the TV banner from vinyl-record-fill.svg (Phosphor, MIT).
// Rasterises with headless Edge/Chrome: node scripts/brand/generate.mjs [path-to-browser]
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BG = '#0b0d14';
const browser = process.argv[2] || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const d = readFileSync(join(root, 'scripts/brand/vinyl-record-fill.svg'), 'utf8').match(/ d="([^"]+)"/)[1];
const glyph = (size, fill = '#fff') => `<svg style="flex:none" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="${size}" height="${size}"><path fill="${fill}" d="${d}"/></svg>`;
const tmp = mkdtempSync(join(tmpdir(), 'brand-'));

function shot(html, w, h, out) {
  const f = join(tmp, `${w}x${h}-${Math.random().toString(36).slice(2)}.html`);
  writeFileSync(f, `<!doctype html><style>html,body{margin:0;width:${w}px;height:${h}px;background:${BG};overflow:hidden}</style>${html}`);
  mkdirSync(dirname(out), { recursive: true });
  execFileSync(browser, ['--headless', '--disable-gpu', '--hide-scrollbars', `--window-size=${w},${h}`, `--screenshot=${out}`, pathToFileURL(f).href], { stdio: 'ignore' });
}
const centered = (w, h, g) => `<div style="width:${w}px;height:${h}px;display:flex;align-items:center;justify-content:center">${glyph(g)}</div>`;

const logo = join(root, 'public/img/logo');
shot(centered(192, 192, 192 * 0.62), 192, 192, join(logo, 'icon-192.png'));
shot(centered(512, 512, 512 * 0.62), 512, 512, join(logo, 'icon-512.png'));
shot(centered(512, 512, 512 * 0.5), 512, 512, join(logo, 'icon-maskable-512.png'));
writeFileSync(join(logo, 'favicon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><rect width="256" height="256" rx="56" fill="${BG}"/><path transform="translate(38 38) scale(.703)" fill="#fff" d="${d}"/></svg>\n`);

// Banner: 320x180dp at xhdpi = 640x360
shot(`<div style="width:640px;height:360px;display:flex;align-items:center;padding-left:56px;box-sizing:border-box;gap:28px">${glyph(132)}<span style="font:700 72px 'Segoe UI','Roboto',sans-serif;color:#fff;letter-spacing:-1px;white-space:nowrap">Macrobeat</span></div>`, 640, 360, join(root, 'android-tv/app/src/main/res/drawable-xhdpi/banner.png'));

// Android adaptive foreground: 54dp glyph centred in the 108dp canvas
writeFileSync(join(root, 'android-tv/app/src/main/res/drawable/ic_launcher_foreground.xml'), `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <group
        android:translateX="27"
        android:translateY="27"
        android:scaleX="0.2109"
        android:scaleY="0.2109">
        <path
            android:fillColor="#FFFFFF"
            android:pathData="${d}" />
    </group>
</vector>
`);
