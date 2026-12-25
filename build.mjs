import { build } from 'esbuild';
import fs from 'fs';
const r = await build({ entryPoints: ['main.js'], bundle: true, minify: true, format: 'esm', write: false, legalComments: 'inline' });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
fs.writeFileSync('index.html', `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Hatchling</title><meta name="claude:search" content="A short 3D game about hatching and raising an owl. Players warm an egg, feed the owlet grasshoppers, let it perch on a hand and hang stars for it to catch. Made for mixed reality headsets using WebXR, with a tap or mouse preview in ordinary browsers. A virtual pet game for VR and AR beginners.">
<meta property="og:title" content="Hatchling"><meta property="og:description" content="Hatch and raise your own little owl in mixed reality."><meta property="og:image" content="https://pierrejgb.github.io/WebXR-testing/icons/tile.png"><meta name="theme-color" content="#27304f">
<link rel="manifest" href="manifest.webmanifest"><link rel="icon" type="image/png" sizes="48x48" href="icons/icon-48.png"><link rel="icon" type="image/png" sizes="192x192" href="icons/icon-192.png"><link rel="apple-touch-icon" href="icons/icon-192.png">
<style>
html,body{margin:0;height:100%;overflow:hidden;background:#27304f;font-family:system-ui,sans-serif;color:#fff}
#stage canvas{position:fixed;inset:0;touch-action:none}
#ui{position:fixed;left:0;right:0;bottom:max(20px,env(safe-area-inset-bottom));text-align:center;pointer-events:none;padding:0 20px}
#ui[hidden],#ui [hidden]{display:none!important}
#test{pointer-events:auto;font:600 16px system-ui,sans-serif;margin:14px 0 0;padding:12px 24px;border:2px solid #dfe5fa;border-radius:30px;background:#27304f;color:#fff;cursor:pointer}
#results{pointer-events:auto;user-select:text;white-space:pre-wrap;text-align:left;display:inline-block;margin:14px auto 0;padding:14px 20px;border-radius:14px;background:#181c32;font:16px/1.5 system-ui,sans-serif}
#enter{pointer-events:auto;font:700 22px system-ui,sans-serif;padding:18px 36px;border:0;border-radius:40px;background:#ffd37a;color:#232843;cursor:pointer}
#swap{pointer-events:auto;font:600 15px system-ui,sans-serif;margin:10px 0 0;padding:9px 18px;border:2px solid #dfe5fa;border-radius:24px;background:#27304f;color:#fff;cursor:pointer}
#enter:focus-visible,#test:focus-visible,#swap:focus-visible,#owls a:focus-visible{outline:4px solid #fff}
#owls{display:table;margin:0 auto 14px;padding:10px 20px;border-radius:16px;background:rgba(24,28,50,.9);font-size:17px;line-height:1.5}#owls a{pointer-events:auto;color:#ffd37a}
#note{width:fit-content;max-width:34em;box-sizing:border-box;margin:12px auto;padding:8px 18px;border-radius:14px;background:rgba(24,28,50,.9);font-size:15px;line-height:1.45;color:#dfe5fa;text-wrap:balance}#note:empty{display:none}
#live{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
</style></head><body>
<div id="stage"></div><div id="live" aria-live="polite"></div>
<div id="ui"><p id="owls" hidden></p><button id="enter" hidden>Start in headset</button><p id="note"></p><button id="swap" hidden>Start with a new egg</button> <button id="test" hidden>Smoothness test (1 minute)</button><br><pre id="results" hidden></pre></div>
<script type="module">${js}</script></body></html>`);
console.log(fs.statSync('index.html').size);
