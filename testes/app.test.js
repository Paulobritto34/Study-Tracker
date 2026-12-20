// Testes do Study Tracker com dados de teste (Firebase falso, nada vai para a nuvem).
const test = require('node:test');
const assert = require('node:assert/strict');
const load = require('./load');
const HTML = process.env.APP_HTML || require('path').join(__dirname, '..', 'index.html');

async function logged(opts) {
  const a = await load(HTML, opts);
  a.w.document.getElementById('atab-reg').classList.add('active');
  a.w.document.getElementById('atab-login').classList.remove('active');
  a.w.document.getElementById('auth-email').value = 'teste@exemplo.com';
  a.w.document.getElementById('auth-pass').value = 'senha123';
  await a.w.submitAuth(); await a.flush();
  a.fake.ops.length = 0; a.toasts.length = 0;
  return a;
}
const LOG = (id, date, hours) => ({ id, date, hours, trilha: 'Full Stack', tema: 'tema ' + id, notes: '', pomo: false });
const seed = {
  'users/uid-teste/logs/1': LOG(1, '2026-12-10', 1),
  'users/uid-teste/logs/2': LOG(2, '2026-12-11', 2),
  'users/uid-teste/logs/3': LOG(3, '2026-12-12', 1.5),
};
const logsIn = s => [...s.keys()].filter(k => k.startsWith('users/uid-teste/logs/'));

test('gravação: carrega o histórico e grava um registro novo sem mexer nos outros', async () => {
  const a = await logged({ seed, now: Date.parse('2026-12-19T15:00:00-03:00') });
  assert.equal(a.ev('_logs.length'), 3);
  const d = a.w.document;
  d.getElementById('inp-date').value = '2026-12-19';
  d.getElementById('inp-hours').value = '1.5';
  d.getElementById('inp-trilha').value = 'Revisão';
  d.getElementById('inp-tema').value = 'Teste manual';
  a.w.addLog(); await a.flush();
  assert.deepEqual(a.fake.ops.map(o => o.op), ['set'], 'um único set, nenhuma exclusão');
  assert.equal(logsIn(a.fake.store).length, 4);
  for (const id of [1, 2, 3]) assert.ok(a.fake.store.has('users/uid-teste/logs/' + id), 'registro antigo continua');
  assert.ok(a.toasts.includes('✓ Registro salvo!'));
});

test('gravação: excluir apaga só aquele registro', async () => {
  const a = await logged({ seed });
  a.w.delLog(2); await a.flush();
  assert.deepEqual(a.fake.ops, [{ op: 'delete', path: 'users/uid-teste/logs/2' }]);
  assert.equal(logsIn(a.fake.store).length, 2);
});

test('gravação: erro na nuvem mostra aviso', async () => {
  const a = await logged({ seed });
  a.fake.setFail('set');
  a.w.saveLog(LOG(9, '2026-12-19', 1)); await a.flush();
  assert.ok(a.toasts.includes('Erro ao gravar na nuvem'));
  assert.equal(a.w.document.getElementById('sync-dot').className, 'sync-dot');
});

test('plano: conta nova cria o plano padrão e a edição grava em meta/plan', async () => {
  const a = await logged({});
  assert.ok(a.fake.store.has('users/uid-teste/meta/plan'), 'plano padrão criado no login');
  const d = a.w.document;
  const before = a.fake.store.get('users/uid-teste/meta/plan').phases[0];
  a.w.openPhaseModal(0);
  d.getElementById('pm-topics').value = ['CSS seletores', 'Tópico novo', 'HTML semântico'].join('\n');
  a.w.savePhaseModal(); await a.flush();
  const ph = a.fake.store.get('users/uid-teste/meta/plan').phases[0];
  assert.deepEqual(ph.topics, ['CSS seletores', 'Tópico novo', 'HTML semântico']);
  assert.deepEqual(ph.done.sort(), [0, 2], 'concluídos acompanham o nome do tópico');
  assert.deepEqual(before.done, [0, 1]);
  a.fake.ops.length = 0;
  d.getElementById('new-topic-0').value = '<img src=x onerror=alert(1)>';
  a.w.addTopic(0); a.w.toggleTopicDone(0, 1); a.w.movePhase(0, 1); await a.flush();
  assert.equal(a.fake.ops.filter(o => o.path === 'users/uid-teste/meta/plan').length, 3);
  const p = a.fake.store.get('users/uid-teste/meta/plan');
  assert.equal(p.phases[1].topics.at(-1), '<img src=x onerror=alert(1)>');
  assert.equal(d.querySelectorAll('#phases img').length, 0, 'texto digitado não vira HTML');
  // nova fase e configurações
  a.w.openPhaseModal(-1);
  d.getElementById('pm-label').value = 'Fase X'; d.getElementById('pm-title').value = 'Fase de teste';
  d.getElementById('pm-topics').value = 'a\nb';
  a.w.savePhaseModal(); await a.flush();
  assert.equal(a.fake.store.get('users/uid-teste/meta/plan').phases.at(-1).title, 'Fase de teste');
  a.w.openPlanSettings(); d.getElementById('ps-title').value = 'Meu plano'; a.w.savePlanSettings(); await a.flush();
  assert.equal(a.fake.store.get('users/uid-teste/meta/plan').title, 'Meu plano');
});

test('plano: se não carregar, nada sobrescreve o plano da nuvem', async () => {
  const saved = { ...seed, 'users/uid-teste/meta/plan': { title: 'Plano real', subtitle: '', phases: [{ id: 'p', label: 'F1', time: '', track: '', title: 'Real', subtitle: '', topics: ['x'], done: [] }], milestones: [], weekSchedule: [] } };
  const a = await load(HTML, { seed: saved });
  a.fake.setFail('get');
  a.w.document.getElementById('auth-email').value = 'teste@exemplo.com';
  a.w.document.getElementById('auth-pass').value = 'senha123';
  await a.w.submitAuth(); await a.flush();
  a.fake.ops.length = 0;
  a.w.movePhase(0, 1); a.w.toggleTopicDone(0, 0); a.w.savePhaseModal(); a.w.savePlanSettings(); await a.flush();
  assert.equal(a.fake.ops.filter(o => o.path.endsWith('meta/plan')).length, 0);
  assert.equal(a.fake.store.get('users/uid-teste/meta/plan').title, 'Plano real');
  assert.ok(a.toasts.includes('Não foi possível carregar o plano'));
});

test('pomodoro: ciclo completo grava o tempo do foco', async () => {
  const t0 = Date.parse('2026-12-19T15:00:00-03:00');
  const a = await logged({ now: t0 });
  a.w.document.getElementById('ptema').value = 'Pomodoro teste';
  a.w.toggleTimer();
  a.w.__now = t0 + 5 * 60 * 1000; a.w.tick();
  assert.equal(a.w.document.title, '20:00 · Foco — Study Tracker', 'tempo restante no título da aba');
  a.w.__now = t0 + 25 * 60 * 1000; a.w.tick(); await a.flush();
  const logs = logsIn(a.fake.store).map(k => a.fake.store.get(k));
  assert.equal(logs.length, 1); assert.equal(logs[0].hours, 0.42); assert.equal(logs[0].date, '2026-12-19');
  assert.equal(a.ev('P.todayRounds'), 1);
});

test('pomodoro: pular um ciclo de foco não conta como ciclo inteiro', async () => {
  const t0 = Date.parse('2026-12-19T15:00:00-03:00');
  const a = await logged({ now: t0 });
  a.w.document.getElementById('ptema').value = 'Pular teste';
  a.w.toggleTimer();
  a.w.__now = t0 + 10 * 60 * 1000; // estudou 10 de 25 minutos
  a.w.skipSession(); await a.flush();
  const logs = logsIn(a.fake.store).map(k => a.fake.store.get(k));
  const total = logs.reduce((s, l) => s + l.hours, 0);
  assert.ok(total <= 10 / 60 + 0.005, `gravou ${total}h para 10 min de foco`);
  assert.equal(a.ev('P.todayRounds'), 0, 'ciclo pulado não conta como concluído');
});

test('pomodoro: pular logo no início não grava nada', async () => {
  const t0 = Date.parse('2026-12-19T15:00:00-03:00');
  const a = await logged({ now: t0 });
  a.w.document.getElementById('ptema').value = 'Pular teste';
  a.w.skipSession(); await a.flush();
  assert.equal(logsIn(a.fake.store).length, 0);
});

test('datas: registro às 21h30 de Brasília fica no mesmo dia', async () => {
  const t = Date.parse('2026-12-19T21:30:00-03:00');
  const a = await logged({ now: t });
  assert.equal(a.w.today(), '2026-12-19');
  assert.equal(a.w.document.getElementById('inp-date').value, '2026-12-19');
  assert.equal(a.w.getLast7().at(-1), '2026-12-19');
  assert.deepEqual([a.w.getWeekDates()[0], a.w.getWeekDates()[6]], ['2026-12-14', '2026-12-20']);
  a.w.document.getElementById('ptema').value = 'Noite';
  a.w.toggleTimer(); a.w.__now = t + 25 * 60 * 1000; a.w.tick(); await a.flush();
  const logs = logsIn(a.fake.store).map(k => a.fake.store.get(k));
  assert.equal(logs[0].date, '2026-12-19', 'ciclo das 21h30 às 21h55 conta no dia 19');
});

test('datas: domingo à noite ainda é a mesma semana', async () => {
  const a = await logged({ now: Date.parse('2026-12-20T22:00:00-03:00') });
  assert.deepEqual([a.w.getWeekDates()[0], a.w.getWeekDates()[6]], ['2026-12-14', '2026-12-20']);
});

test('pomodoro: pular a pausa volta para o foco sem gravar', async () => {
  const t0 = Date.parse('2026-12-19T15:00:00-03:00');
  const a = await logged({ now: t0 });
  a.w.document.getElementById('ptema').value = 'x';
  a.w.toggleTimer(); a.w.__now = t0 + 25 * 60 * 1000; a.w.tick(); await a.flush();
  const n = logsIn(a.fake.store).length;
  assert.equal(a.ev('P.mode'), 'break');
  a.w.toggleTimer(); a.w.__now += 60 * 1000; a.w.skipSession(); await a.flush();
  assert.equal(a.ev('P.mode'), 'focus');
  assert.equal(logsIn(a.fake.store).length, n);
  assert.equal(a.fake.store.get(logsIn(a.fake.store)[0]).hours, 0.42);
});

test('pomodoro: pular no exato fim do ciclo grava só uma vez e não pula a pausa', async () => {
  const t0 = Date.parse('2026-12-19T15:00:00-03:00');
  const a = await logged({ now: t0 });
  a.w.document.getElementById('ptema').value = 'x';
  a.w.toggleTimer(); a.w.__now = t0 + 25 * 60 * 1000 + 300; a.w.skipSession(); await a.flush();
  assert.equal(a.ev('P.mode'), 'break');
  assert.equal(a.fake.store.get(logsIn(a.fake.store)[0]).hours, 0.42);
  assert.equal(a.ev('P.todayRounds'), 1);
});

test('pomodoro: pular depois de pausar grava os minutos feitos antes da pausa', async () => {
  const t0 = Date.parse('2026-12-19T15:00:00-03:00');
  const a = await logged({ now: t0 });
  a.w.document.getElementById('ptema').value = 'x';
  a.w.toggleTimer(); a.w.__now = t0 + 12 * 60 * 1000 + 30000; a.w.toggleTimer(); // pausa com 12,5 min
  a.w.__now += 30 * 60 * 1000; a.w.skipSession(); await a.flush();
  assert.equal(a.fake.store.get(logsIn(a.fake.store)[0]).hours, 0.2); // 12 min
});

test('datas: sequência de dias conta certo à noite', async () => {
  const s3 = { 'users/uid-teste/logs/1': LOG(1, '2026-12-17', 1), 'users/uid-teste/logs/2': LOG(2, '2026-12-18', 1), 'users/uid-teste/logs/3': LOG(3, '2026-12-19', 1) };
  const a = await logged({ seed: s3, now: Date.parse('2026-12-19T23:30:00-03:00') });
  assert.equal(a.w.streak(a.ev('_logs')), 3);
  a.w.__now = Date.parse('2026-12-20T22:00:00-03:00');
  assert.equal(a.w.streak(a.ev('_logs')), 3, 'ontem conta até o fim do dia');
  a.w.__now = Date.parse('2026-12-21T09:00:00-03:00');
  assert.equal(a.w.streak(a.ev('_logs')), 0);
});
