/* Conversas (IndexedDB) e memória da IA (localStorage). Tudo fica só neste aparelho. */
(function () {
  'use strict';
  var KEY = 'lks-memoria', MAX = 20;
  var opening = null;

  function open() {
    if (!opening) opening = new Promise(function (resolve, reject) {
      var req = indexedDB.open('lks-estudio', 1);
      req.onupgradeneeded = function () { req.result.createObjectStore('conversas', { keyPath: 'id' }); };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = req.onblocked = function () { reject(req.error); };
    });
    return opening;
  }
  /* mode: leitura ou escrita; work recebe a tabela e devolve o pedido */
  async function run(mode, work) {
    var db = await open();
    return new Promise(function (resolve, reject) {
      var tx = db.transaction('conversas', mode);
      var req = work(tx.objectStore('conversas'));
      tx.oncomplete = function () { resolve(req.result); };
      tx.onerror = tx.onabort = function () { reject(tx.error); };
    });
  }

  function facts() {
    try {
      var list = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(list) ? list.filter(function (f) { return typeof f === 'string'; }) : [];
    } catch (e) { return []; }
  }
  function keep(list) {
    try {
      if (list.length) localStorage.setItem(KEY, JSON.stringify(list));
      else localStorage.removeItem(KEY);
    } catch (e) { /* sem armazenamento */ }
  }

  window.LKS.memoria = {
    all: function () { return run('readonly', function (t) { return t.getAll(); }); },
    put: function (chat) { return run('readwrite', function (t) { return t.put(chat); }); },
    clear: function () { return run('readwrite', function (t) { return t.clear(); }); },
    remove: function (id) { return run('readwrite', function (t) { return t.delete(id); }); },
    facts: facts,
    learn: function (news) {
      var list = facts();
      news.forEach(function (fact) {
        if (!list.some(function (f) { return f.toLowerCase() === fact.toLowerCase(); })) list.push(fact);
      });
      keep(list.slice(-MAX));
    },
    forget: function (fact) { keep(fact === undefined ? [] : facts().filter(function (f) { return f !== fact; })); }
  };
})();
