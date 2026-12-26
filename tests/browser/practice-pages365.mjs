// P13. Serve the actual Pages build under its project prefix. Never contact AWS,
// run a second dev server, substitute the Worker or alter the build on disk.
// node tests/browser/practice-pages365.mjs [build-directory] [expected-buildId]
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fingerprint } from '../../packages/protocol/src/index.js';

const directory = resolve(process.argv[2] || 'artifacts/pages365');
const buildId = process.argv[3] || 'pages365-test';
const prefix = '/DSbettleroyale/';
const files = new Map([[prefix, join(directory, 'index.html')]]);
for (const f of readdirSync(join(directory, 'assets'))) files.set(prefix + 'assets/' + f, join(directory, 'assets', f));
function asset(name) {
  const matches = [...files.keys()].filter(k => k.startsWith(prefix + 'assets/' + name + '-') && k.endsWith('.js'));
  assert.equal(matches.length, 1, 'one hashed ' + name + ' entry');
  return matches[0];
}
const arena = asset('arena'), worker = asset('worker');
const bytes = readFileSync(files.get(worker));
let missing = false;
const requests = [];
const server = createServer((req, res) => {
  const key = new URL(req.url, 'http://localhost').pathname;
  requests.push(key);
  if (!files.has(key) || (missing && key === worker)) { res.writeHead(404).end(); return; }
  const type = key.endsWith('.js') ? 'text/javascript' : key.endsWith('.css') ? 'text/css' : key.endsWith('.webp') ? 'image/webp' : 'text/html';
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(readFileSync(files.get(key)));
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1 });
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await context.routeWebSocket(/.*/, socket => socket.close());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin + prefix);
  assert.ok(requests.includes(asset('index')));
  assert.ok(!requests.includes(arena) && !requests.includes(worker), 'no initial practice preload');
  for (const fault of ['none', 'buildId', 'contentHash', '404', 'retry']) {
    missing = fault === '404';
    const previous = requests.filter(x => x === worker).length;
    const check = await page.evaluate(async ({ arena, fault }) => {
      const { start } = await import(arena);
      const panel = document.createElement('section');
      panel.id = 'practice-panel';
      panel.tabIndex = -1;
      document.body.append(panel);
      const WorkerImpl = window.Worker;
      const report = { invalid: false, loaded: false, fail: false, terminated: false };
      // Observe the real hashed resource. Mutate only the selected negative
      // start envelope in flight. Keep the real Worker, draw loop and controls.
      window.Worker = class extends WorkerImpl {
        constructor(url, opts) {
          super(url, opts);
          report.url = new URL(url).pathname;
          this.addEventListener('message', ({ data }) => {
            if (data.type === 'invalid') report.invalid = true;
            if (data.type === 'view') report.loaded = true;
          });
        }
        postMessage(data, ...rest) {
          if (data.type === 'start') {
            report.version = { ...data.version };
            if (fault === 'buildId' || fault === 'contentHash') data = { ...data, version: { ...data.version, [fault]: 'wrong' } };
          }
          return super.postMessage(data, ...rest);
        }
        terminate() { report.terminated = true; super.terminate(); }
      };
      let instance;
      try {
        instance = start(panel, 'emoji-042', 'recommended', 1, {
          ready() {}, fail() { report.fail = true; }
        }, { reducedMotion: false, assist: true });
        const until = performance.now() + 5000;
        while (!report.fail && !(instance.state?.serverTick > 0) && performance.now() < until) {
          await new Promise(resolve => requestAnimationFrame(resolve));
        }
        report.active = instance.state?.self?.abilityId || null;
        report.tick = instance.state?.serverTick || 0;
      } finally {
        instance?.dispose();
        window.Worker = WorkerImpl;
        panel.remove();
      }
      return report;
    }, { arena, fault });
    assert.equal(requests.filter(x => x === worker).length, previous + 1);
    assert.equal(check.url, worker);
    assert.deepEqual(check.version, { ...fingerprint, buildId });
    assert.ok(check.terminated);
    if (fault === 'none' || fault === 'retry') {
      assert.ok(!check.fail && check.loaded && check.active === 'emoji-042' && check.tick > 0, JSON.stringify(check));
    } else {
      assert.ok(check.fail && !check.loaded && !check.active, JSON.stringify(check));
      assert.equal(check.invalid, !missing);
    }
    console.log('P13', fault, check.tick, check.invalid, check.fail);
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ prefix, buildId, worker, raw: bytes.length, gzip: gzipSync(bytes).length, requests: requests.length }));
} finally {
  await browser?.close();
  server.close();
  server.closeAllConnections();
}
