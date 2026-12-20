// Carrega o index.html no jsdom com o Firebase falso e um relógio controlável.
const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');
const makeFake = require('./fakefirebase');
module.exports = async function load(htmlPath, { now, seed } = {}) {
  let html = fs.readFileSync(htmlPath, 'utf8');
  const before = html.length;
  // remove os scripts do Firebase de verdade: o teste nunca carrega nem fala com o Firebase real
  html = html.replace(/<script src="https:\/\/www\.gstatic\.com[^>]*><\/script>/g, '');
  if (/gstatic\.com\/firebasejs/.test(html)) throw new Error('script do Firebase real ainda presente');
  const fake = makeFake();
  if (seed) for (const [p, d] of Object.entries(seed)) fake.store.set(p, d);
  const vc = new VirtualConsole(); const errors = [];
  vc.on('jsdomError', e => errors.push(String(e.message || e)));
  vc.on('error', e => errors.push(String(e)));
  const toasts = [];
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://teste.local/', virtualConsole: vc,
    beforeParse(w) {
      const RealDate = w.Date; w.__now = now ?? RealDate.now();
      class FakeDate extends RealDate {
        constructor(...a) { if (a.length) super(...a); else super(w.__now); }
        static now() { return w.__now; }
      }
      w.Date = FakeDate;
      w.firebase = fake.firebase;
      w.confirm = () => true;
      w.HTMLMediaElement.prototype.pause = () => {};
      w.HTMLMediaElement.prototype.play = () => Promise.resolve();
    },
  });
  const w = dom.window;
  const origToast = w.toast; w.toast = (m, c) => { toasts.push(m); return origToast(m, c); };
  const flush = () => new Promise(r => setTimeout(r, 20));
  await flush();
  return { w, dom, fake, toasts, errors, flush, ev: s => w.eval(s) };
};
