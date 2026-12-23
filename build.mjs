import { build } from 'esbuild';
import fs from 'fs';
const r = await build({ entryPoints: ['main.js'], bundle: true, minify: true, format: 'esm', write: false, legalComments: 'inline' });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
fs.writeFileSync('index.html', `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Owl Hatchling</title><meta name="claude:search" content="A short 3D game about hatching and raising an owl. Players warm an egg, feed the owlet grasshoppers, let it perch on a hand and hang stars for it to catch. Made for mixed reality headsets using WebXR, with a tap or mouse preview in ordinary browsers. A virtual pet game for VR and AR beginners."><link rel="icon" href="data:,">
<style>
html,body{margin:0;height:100%;overflow:hidden;background:#27304f;font-family:system-ui,sans-serif;color:#fff}
#stage canvas{position:fixed;inset:0;touch-action:none}
#ui{position:fixed;left:0;right:0;bottom:max(20px,env(safe-area-inset-bottom));text-align:center;pointer-events:none;padding:0 20px}
#ui[hidden],#enter[hidden]{display:none}
#enter{pointer-events:auto;font:700 22px system-ui,sans-serif;padding:18px 36px;border:0;border-radius:40px;background:#ffd37a;color:#232843;cursor:pointer}
#enter:focus-visible{outline:4px solid #fff}
#note{margin:12px 0 0;font-size:15px;color:#dfe5fa}
#live{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
</style></head><body>
<div id="stage"></div><div id="live" aria-live="polite"></div>
<div id="ui"><button id="enter" hidden>Start in headset</button><p id="note"></p></div>
<script type="module">${js}</script></body></html>`);
console.log(fs.statSync('index.html').size);
