// Testa a regra do Firestore escrita no README contra o emulador local (projeto demo, nada vai para a nuvem).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');

const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
const RULES = readme.match(/```\r?\n(rules_version[\s\S]*?)```/)[1];
const emu = { host: '127.0.0.1', port: 8085 };
let env;
test.before(async () => { env = await initializeTestEnvironment({ projectId: 'demo-study-tracker', firestore: { rules: RULES, ...emu } }); });
test.after(async () => { await env.cleanup(); });

test('dono lê e grava registros e o plano', async () => {
  const db = env.authenticatedContext('paulo').firestore();
  await assertSucceeds(db.doc('users/paulo/logs/1').set({ hours: 1 }));
  await assertSucceeds(db.doc('users/paulo/logs/1').delete());
  await assertSucceeds(db.doc('users/paulo/meta/plan').set({ title: 'x' }));
  await assertSucceeds(db.doc('users/paulo/meta/plan').get());
  await assertSucceeds(db.collection('users/paulo/logs').get());
});

test('outra conta e visitante sem login são barrados', async () => {
  const outro = env.authenticatedContext('outro').firestore();
  const anon = env.unauthenticatedContext().firestore();
  await assertFails(outro.doc('users/paulo/meta/plan').get());
  await assertFails(outro.doc('users/paulo/meta/plan').set({ title: 'y' }));
  await assertFails(outro.doc('users/paulo/logs/1').set({ hours: 1 }));
  await assertFails(anon.doc('users/paulo/meta/plan').get());
  await assertFails(anon.collection('users/paulo/logs').get());
});

test('sem o bloco meta, o plano seria recusado', async () => {
  const semMeta = RULES.replace(/match \/users\/\{uid\}\/meta[\s\S]*?\}\r?\n/, '');
  assert.notEqual(semMeta, RULES);
  const env2 = await initializeTestEnvironment({ projectId: 'demo-st-sem-meta', firestore: { rules: semMeta, ...emu } });
  await assertFails(env2.authenticatedContext('paulo').firestore().doc('users/paulo/meta/plan').get());
  await assertSucceeds(env2.authenticatedContext('paulo').firestore().doc('users/paulo/logs/1').get());
  await env2.cleanup();
});
