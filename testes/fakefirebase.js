// Firebase falso em memória: imita só a parte da API compat que o index.html usa.
// Nada aqui fala com a internet; os dados ficam num Map.
module.exports = function makeFakeFirebase() {
  const store = new Map();          // caminho -> dados
  const ops = [];                   // registro de cada escrita {op, path}
  const listeners = [];             // {colPath, cb}
  let failNext = null;              // 'set' | 'delete' | 'get' para simular erro
  let user = null; const authCbs = [];
  const clone = o => JSON.parse(JSON.stringify(o));
  const notify = () => listeners.forEach(l => l.cb(snapOf(l.colPath)));
  function snapOf(colPath) {
    const docs = [...store.entries()]
      .filter(([p]) => p.startsWith(colPath + '/') && !p.slice(colPath.length + 1).includes('/'))
      .map(([p, d]) => ({ id: p.split('/').pop(), data: () => clone(d) }));
    return { docs };
  }
  function docRef(path) {
    return {
      path,
      collection: name => colRef(path + '/' + name),
      async get() {
        if (failNext === 'get') { failNext = null; throw new Error('falha simulada get'); }
        const d = store.get(path); return { exists: d !== undefined, data: () => clone(d) };
      },
      async set(data) {
        if (failNext === 'set') { failNext = null; throw new Error('falha simulada set'); }
        ops.push({ op: 'set', path }); store.set(path, clone(data)); notify();
      },
      async delete() {
        if (failNext === 'delete') { failNext = null; throw new Error('falha simulada delete'); }
        ops.push({ op: 'delete', path }); store.delete(path); notify();
      },
    };
  }
  function colRef(path) {
    return {
      path,
      doc: id => docRef(path + '/' + id),
      onSnapshot(cb) { const l = { colPath: path, cb }; listeners.push(l); cb(snapOf(path)); return () => listeners.splice(listeners.indexOf(l), 1); },
      async get() { ops.push({ op: 'read-collection', path }); return snapOf(path); },
    };
  }
  const authApi = {
    onAuthStateChanged(cb) { authCbs.push(cb); cb(user); },
    async createUserWithEmailAndPassword(email) { user = { uid: 'uid-teste', email }; authCbs.forEach(c => c(user)); },
    async signInWithEmailAndPassword(email) { user = { uid: 'uid-teste', email }; authCbs.forEach(c => c(user)); },
    async signOut() { user = null; authCbs.forEach(c => c(null)); },
  };
  const firebase = {
    initializeApp() {},
    auth: () => authApi,
    firestore: () => ({ collection: name => colRef(name) }),
  };
  return { firebase, store, ops, setFail: k => { failNext = k; } };
};
