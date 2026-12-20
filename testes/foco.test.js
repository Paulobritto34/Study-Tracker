// Testes das melhorias de foco (meta da sessão, som e aviso, modo foco, preferências, meta semanal).
// Usam o Firebase falso em memória: nada vai para a nuvem.
const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load');
const HTML = process.env.APP_HTML || require('path').join(__dirname, '..', 'index.html');

const abertos = [];
// fecha cada janela no fim do teste, para nenhum relógio do Pomodoro segurar o processo
test.afterEach(() => { while (abertos.length) { const w = abertos.pop(); try { w.eval('stopTicker()'); } catch {} w.close(); } });
async function logged(opts) {
  const a = await load(HTML, opts);
  abertos.push(a.w);
  const d = a.w.document;
  d.getElementById('atab-reg').classList.add('active');
  d.getElementById('atab-login').classList.remove('active');
  d.getElementById('auth-email').value = 'teste@exemplo.com';
  d.getElementById('auth-pass').value = 'senha123';
  await a.w.submitAuth(); await a.flush();
  a.fake.ops.length = 0; a.toasts.length = 0;
  return a;
}
const logsIn = s => [...s.keys()].filter(k => k.startsWith('users/uid-teste/logs/')).map(k => s.get(k));
const T0 = Date.parse('2026-12-20T20:00:00-03:00');
const MIN = 60 * 1000;
// avança o relógio falso e deixa o app perceber
function passa(a, ms) { a.w.__now += ms; a.w.tick(); }
function fakeAudio(w) {
  const tons = [];
  w.AudioContext = class {
    constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
    resume() {}
    createOscillator() { return { type: '', frequency: {}, connect() {}, start() { tons.push(this.frequency.value); }, stop() {} }; }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
  };
  return tons;
}
function pageOn(a, id) {
  const d = a.w.document;
  d.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  d.getElementById('page-' + id).classList.add('active');
}
function tecla(a, key, code, target) {
  const ev = new a.w.KeyboardEvent('keydown', { key, code: code || key, bubbles: true, cancelable: true });
  (target || a.w.document.body).dispatchEvent(ev);
  return ev;
}

test('meta da sessão: depois de 2 ciclos para no foco, sem emendar outra pausa', async () => {
  const a = await logged({ now: T0 });
  const d = a.w.document;
  d.getElementById('ptema').value = 'Meta teste';
  a.w.setSessionGoal(2);
  assert.match(d.getElementById('sess-row').textContent, /Meta da sessão: 0 de 2 ciclos/);
  a.w.toggleTimer(); passa(a, 25 * MIN); await a.flush();           // ciclo 1
  assert.equal(a.ev('P.mode'), 'break', 'depois do 1º ciclo vem a pausa');
  assert.match(d.getElementById('sess-row').textContent, /1 de 2 ciclos · falta 1/);
  a.w.closeQuickNote();
  a.w.toggleTimer(); passa(a, 5 * MIN); await a.flush();             // pausa
  assert.equal(a.ev('P.mode'), 'focus');
  a.w.toggleTimer(); passa(a, 25 * MIN); await a.flush();            // ciclo 2: meta cumprida
  assert.equal(a.ev('P.mode'), 'focus', 'meta cumprida: volta ao foco parado, não começa pausa');
  assert.equal(a.ev('P.running'), false);
  assert.equal(d.getElementById('qn-title').textContent, '🎯 Sessão concluída!');
  assert.match(d.getElementById('qn-sum').textContent, /2 ciclos · 50 min de foco · Meta teste/);
  assert.ok(d.getElementById('quick-note-modal').classList.contains('open'));
  assert.equal(a.ev('P.sessDone'), 0, 'a próxima sessão começa do zero');
  const logs = logsIn(a.fake.store);
  assert.equal(logs.length, 1); assert.equal(logs[0].hours, 0.84, 'os dois ciclos foram gravados');
  assert.equal(a.ev('P.todayRounds'), 2);
  // o ciclo comum continua mostrando o título normal
  a.w.closeQuickNote(); a.w.setSessionGoal(0);
  a.w.toggleTimer(); passa(a, 25 * MIN); await a.flush();
  assert.equal(d.getElementById('qn-title').textContent, '🍅 Ciclo completo!');
  assert.equal(d.getElementById('qn-sum').style.display, 'none');
  assert.deepEqual(a.errors, []);
});

test('meta da sessão: pular soma os minutos na sessão mas não conta o ciclo', async () => {
  const a = await logged({ now: T0 });
  a.w.document.getElementById('ptema').value = 'x';
  a.w.setSessionGoal(3);
  a.w.toggleTimer(); a.w.__now += 10 * MIN; a.w.skipSession(); await a.flush();
  assert.equal(a.ev('P.sessDone'), 0);
  assert.equal(a.ev('Math.floor(P.sessSecs/60)'), 10);
  a.w.resetSession();
  assert.equal(a.ev('P.sessSecs'), 0);
});

test('som: toca ao fim do foco e da pausa, e fica mudo se desligado', async () => {
  const a = await logged({ now: T0 });
  const tons = fakeAudio(a.w);
  a.w.document.getElementById('ptema').value = 'x';
  a.w.toggleTimer(); passa(a, 25 * MIN); await a.flush();
  assert.deepEqual(tons, [660, 880, 1320], 'som do fim do foco');
  a.w.closeQuickNote();
  a.w.toggleTimer(); passa(a, 5 * MIN); await a.flush();
  assert.deepEqual(tons.slice(3), [880, 660], 'som do fim da pausa');
  a.w.setSound(false); tons.length = 0;
  a.w.toggleTimer(); passa(a, 25 * MIN); await a.flush();
  assert.deepEqual(tons, [], 'sem som quando desligado');
  assert.equal(JSON.parse(a.w.localStorage.getItem('st-pomo-prefs')).sound, false);
});

test('aviso do navegador: só com permissão e com a aba em segundo plano', async () => {
  const a = await logged({ now: T0 });
  const avisos = [];
  a.w.Notification = class { constructor(t, o) { avisos.push(t + ' | ' + o.body); } };
  a.w.Notification.permission = 'granted';
  Object.defineProperty(a.w.document, 'hidden', { configurable: true, get: () => true });
  a.w.document.getElementById('ptema').value = 'x';
  a.w.toggleTimer(); passa(a, 25 * MIN); await a.flush();
  a.w.closeQuickNote();
  a.w.toggleTimer(); passa(a, 5 * MIN); await a.flush();
  assert.deepEqual(avisos, ['🍅 Ciclo concluído! | Hora de descansar.', '⏰ Pausa terminada | Hora de voltar ao foco.']);
  Object.defineProperty(a.w.document, 'hidden', { configurable: true, get: () => false });
  a.w.toggleTimer(); passa(a, 25 * MIN); await a.flush();
  assert.equal(avisos.length, 2, 'com a aba à vista, sem aviso do navegador');
});

test('modo foco: tela limpa espelha o tempo; Espaço inicia e pausa; Esc sai', async () => {
  const a = await logged({ now: T0 });
  const d = a.w.document;
  d.getElementById('ptema').value = 'JS — Arrays';
  a.w.openFocusMode();
  assert.ok(d.getElementById('focus-mode').classList.contains('open'));
  assert.equal(d.getElementById('fm-tema').textContent, 'JS — Arrays');
  const ev = tecla(a, ' ', 'Space');
  assert.equal(a.ev('P.running'), true, 'Espaço inicia');
  assert.ok(ev.defaultPrevented, 'Espaço não rola a página');
  passa(a, 5 * MIN);
  assert.equal(d.getElementById('fm-time').textContent, '20:00');
  assert.equal(d.getElementById('fm-play').textContent, '⏸');
  tecla(a, ' ', 'Space');
  assert.equal(a.ev('P.running'), false, 'Espaço pausa');
  tecla(a, 'Escape');
  assert.ok(!d.getElementById('focus-mode').classList.contains('open'));
});

test('atalhos: não atrapalham quem digita nem valem fora do Pomodoro', async () => {
  const a = await logged({ now: T0 });
  const d = a.w.document;
  d.getElementById('ptema').value = 'x';
  pageOn(a, 'pomodoro');
  tecla(a, ' ', 'Space', d.getElementById('ptema'));
  assert.equal(a.ev('P.running'), false, 'Espaço dentro do campo de tema é só um espaço');
  tecla(a, 'f');
  assert.ok(d.getElementById('focus-mode').classList.contains('open'), 'F abre o modo foco na aba Pomodoro');
  tecla(a, 'f');
  assert.ok(!d.getElementById('focus-mode').classList.contains('open'));
  pageOn(a, 'registrar');
  tecla(a, ' ', 'Space');
  assert.equal(a.ev('P.running'), false, 'fora do Pomodoro o Espaço não mexe no timer');
});

test('fechar a aba no meio do foco pede confirmação', async () => {
  const a = await logged({ now: T0 });
  const sair = () => { const e = new a.w.Event('beforeunload', { cancelable: true }); a.w.dispatchEvent(e); return e.defaultPrevented; };
  assert.equal(sair(), false, 'parado: fecha sem perguntar');
  a.w.document.getElementById('ptema').value = 'x';
  a.w.toggleTimer();
  assert.equal(sair(), true, 'foco rodando: pergunta antes');
});

test('preferências: tempos, trilha, tema e meta ficam guardados neste aparelho', async () => {
  const a = await logged({ now: T0 });
  const d = a.w.document;
  d.getElementById('sf').value = '50'; d.getElementById('sb').value = '10';
  d.getElementById('slb').value = '20'; d.getElementById('sr').value = '3';
  a.w.applySettings();
  d.getElementById('ptrilha').value = 'Revisão'; d.getElementById('ptrilha').dispatchEvent(new a.w.Event('change'));
  d.getElementById('ptema').value = 'Green Belt'; d.getElementById('ptema').dispatchEvent(new a.w.Event('input'));
  a.w.setSessionGoal(2);
  const salvo = JSON.parse(a.w.localStorage.getItem('st-pomo-prefs'));
  assert.deepEqual(salvo, { fm: 50, bm: 10, lbm: 20, rpl: 3, sessGoal: 2, sound: true, trilha: 'Revisão', tema: 'Green Belt' });
  // simula abrir de novo: campos voltam ao padrão e as preferências são relidas
  d.getElementById('sf').value = '25'; d.getElementById('ptema').value = ''; d.getElementById('ptrilha').value = 'Full Stack';
  a.ev('P.fm = 25; P.sessGoal = 0');
  a.w.loadPrefs();
  assert.equal(d.getElementById('sf').value, '50');
  assert.equal(a.ev('P.fm'), 50); assert.equal(a.ev('P.rem'), 50 * 60);
  assert.equal(d.getElementById('ptrilha').value, 'Revisão');
  assert.equal(d.getElementById('ptema').value, 'Green Belt');
  assert.equal(d.getElementById('ssess').value, '2');
  assert.match(d.getElementById('ssess').selectedOptions[0].textContent, /2 ciclos · 1h40 de foco/);
  // preferências estragadas não quebram o app
  a.w.localStorage.setItem('st-pomo-prefs', '{quebrado');
  a.w.loadPrefs();
  assert.equal(a.ev('P.fm'), 25);
});

test('foco de hoje e semana: vêm dos registros salvos, mesmo depois de recarregar', async () => {
  const seed = {
    'users/uid-teste/logs/1': { id: 1, date: '2026-12-20', hours: 0.5, trilha: 'Revisão', tema: 'a', notes: '', pomo: true },
    'users/uid-teste/logs/2': { id: 2, date: '2026-12-15', hours: 2, trilha: 'Revisão', tema: 'b', notes: '', pomo: false },
    'users/uid-teste/logs/3': { id: 3, date: '2026-12-13', hours: 3, trilha: 'Revisão', tema: 'c', notes: '', pomo: true },
    'users/uid-teste/meta/plan': { title: 'P', subtitle: '', phases: [], milestones: [], weekSchedule: [], weeklyGoal: 5 },
  };
  const a = await logged({ seed, now: T0 });
  const d = a.w.document;
  a.w.updateInfo();
  assert.equal(d.getElementById('pi-today').textContent, '30min');
  assert.equal(d.getElementById('pi-week').textContent, '2.5h de 5h');
  a.w.renderDash();
  assert.equal(d.getElementById('sw-goal').textContent, 'meta: 5h / semana · 50%');
  assert.equal(d.getElementById('sw-goal-bar').style.width, '50%');
  // o ciclo em andamento já aparece no foco de hoje
  d.getElementById('ptema').value = 'x';
  a.w.toggleTimer(); passa(a, 10 * MIN);
  assert.equal(d.getElementById('pi-today').textContent, '40min');
});

test('meta semanal: padrão 10h e editável nas configurações do plano', async () => {
  const a = await logged({ now: T0 });
  const d = a.w.document;
  a.w.renderDash();
  assert.match(d.getElementById('sw-goal').textContent, /^meta: 10h \/ semana/);
  a.w.openPlanSettings();
  assert.equal(d.getElementById('ps-goal').value, '10');
  d.getElementById('ps-goal').value = '12.5';
  a.w.savePlanSettings(); await a.flush();
  assert.equal(a.fake.store.get('users/uid-teste/meta/plan').weeklyGoal, 12.5);
  assert.match(d.getElementById('sw-goal').textContent, /^meta: 12.5h \/ semana/);
  // valor inválido mantém a meta anterior
  a.w.openPlanSettings(); d.getElementById('ps-goal').value = '0'; a.w.savePlanSettings(); await a.flush();
  assert.equal(a.fake.store.get('users/uid-teste/meta/plan').weeklyGoal, 12.5);
});

test('registros antigos sem a meta continuam funcionando', async () => {
  const seed = { 'users/uid-teste/meta/plan': { title: 'Antigo', subtitle: '', phases: [], milestones: [], weekSchedule: [] } };
  const a = await logged({ seed, now: T0 });
  a.w.renderDash();
  assert.match(a.w.document.getElementById('sw-goal').textContent, /meta: 10h/);
  assert.equal(a.fake.store.get('users/uid-teste/meta/plan').weeklyGoal, undefined, 'o plano antigo não foi reescrito só por abrir');
  assert.deepEqual(a.errors, []);
});

// ---------- timer flutuante (picture-in-picture) ----------
const { JSDOM } = require('jsdom');
function fakePip(w) {
  const pedidos = [];
  w.documentPictureInPicture = {
    async requestWindow(opts) {
      pedidos.push(opts);
      const pip = new JSDOM('<!DOCTYPE html><html><head></head><body></body></html>', { pretendToBeVisual: true }).window;
      abertos.push(pip);
      return pip;
    },
  };
  return pedidos;
}

test('timer flutuante: sem suporte no navegador, o botão some e o aviso explica', async () => {
  const a = await logged({ now: T0 });
  assert.equal(a.w.document.getElementById('pip-btn').style.display, 'none');
  await a.w.openPip();
  assert.ok(a.toasts.includes('O timer flutuante funciona no Chrome ou no Edge do computador'));
});

test('timer flutuante: mostra o tempo, inicia, pausa e pula pela janelinha', async () => {
  const a = await logged({ now: T0 });
  const pedidos = fakePip(a.w);
  const d = a.w.document;
  await a.w.openPip();
  const pip = a.ev('_pipWin');
  assert.ok(pip, 'janelinha aberta');
  assert.equal(pedidos.length, 1);
  const pd = pip.document;
  assert.equal(pd.getElementById('pip-time').textContent, '25:00');
  // sem tema, avisa na própria janelinha e não inicia
  pd.getElementById('pip-play').click();
  assert.equal(a.ev('P.running'), false);
  assert.equal(pd.getElementById('pip-aviso').textContent, 'Preencha o tema no app');
  d.getElementById('ptema').value = 'Green Belt';
  pd.getElementById('pip-play').click();
  assert.equal(a.ev('P.running'), true);
  assert.equal(pd.getElementById('pip-aviso').textContent, '');
  assert.equal(pd.getElementById('pip-play').textContent, '⏸');
  passa(a, 7 * MIN);
  assert.equal(pd.getElementById('pip-time').textContent, '18:00');
  assert.equal(pd.getElementById('pip-tema').textContent, 'Green Belt');
  assert.equal(pd.getElementById('pip-lbl').textContent, 'Foco');
  pd.getElementById('pip-play').click();
  assert.equal(a.ev('P.running'), false, 'pausa pela janelinha');
  assert.equal(pd.getElementById('pip-play').textContent, '▶', 'botão volta para ▶ ao pausar');
  // Espaço dentro da janelinha também inicia e pausa
  pd.dispatchEvent(new pip.KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true }));
  assert.equal(a.ev('P.running'), true);
  // pular grava os 7 min e vai para a pausa, que aparece em verde
  pd.getElementById('pip-skip').click(); await a.flush();
  assert.equal(a.ev('P.mode'), 'break');
  assert.equal(pd.getElementById('pip-lbl').textContent, 'Pausa');
  assert.ok(pd.body.classList.contains('brk'));
  assert.equal(logsIn(a.fake.store)[0].hours, 0.12);
  // abrir de novo não cria outra janelinha
  await a.w.openPip();
  assert.equal(pedidos.length, 1);
  // fechar a janelinha libera para abrir outra
  pip.dispatchEvent(new pip.Event('pagehide'));
  assert.equal(a.ev('_pipWin'), null);
  await a.w.openPip();
  assert.equal(pedidos.length, 2);
  assert.deepEqual(a.errors, []);
});

test('timer flutuante: tecla P abre e fecha na aba Pomodoro', async () => {
  const a = await logged({ now: T0 });
  fakePip(a.w);
  pageOn(a, 'pomodoro');
  tecla(a, 'p'); await a.flush();
  assert.ok(a.ev('_pipWin'));
  tecla(a, 'p');
  assert.equal(a.ev('_pipWin'), null);
});

test('timer flutuante: se o navegador recusar, avisa sem quebrar', async () => {
  const a = await logged({ now: T0 });
  a.w.documentPictureInPicture = { requestWindow: async () => { throw new Error('recusado'); } };
  await a.w.openPip();
  assert.ok(a.toasts.includes('Não foi possível abrir o timer flutuante'));
  assert.equal(a.ev('_pipWin'), null);
});

test('modo foco: o botão volta para ▶ quando pausa', async () => {
  const a = await logged({ now: T0 });
  const d = a.w.document;
  d.getElementById('ptema').value = 'x';
  a.w.openFocusMode();
  a.w.toggleTimer();
  assert.equal(d.getElementById('fm-play').textContent, '⏸');
  a.w.toggleTimer();
  assert.equal(d.getElementById('fm-play').textContent, '▶');
});
