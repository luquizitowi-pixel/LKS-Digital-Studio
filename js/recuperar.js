/* Resgata os projetos guardados neste endereço. Só lê: não apaga, não muda e não envia nada. */
(function () {
  'use strict';
  var say = document.getElementById('rc-say'), save = document.getElementById('rc-save');
  document.getElementById('rc-host').textContent = location.host;
  function chats() {
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open('lks-estudio', 1);
      /* sem banco neste navegador: cria igual ao do construtor, para não atrapalhar quem usar depois */
      req.onupgradeneeded = function () { req.result.createObjectStore('conversas', { keyPath: 'id' }); };
      req.onerror = req.onblocked = function () { reject(req.error); };
      req.onsuccess = function () {
        var all = req.result.transaction('conversas', 'readonly').objectStore('conversas').getAll();
        all.onsuccess = function () { resolve(all.result); req.result.close(); };
        all.onerror = function () { reject(all.error); };
      };
    });
  }
  function facts() { try { var f = JSON.parse(localStorage.getItem('lks-memoria') || '[]'); return Array.isArray(f) ? f : []; } catch (e) { return []; } }
  chats().then(function (list) {
    var sites = list.filter(function (c) { return c.project; }).length;
    if (!list.length) { say.textContent = 'Nenhum projeto guardado neste endereço, neste navegador.'; return; }
    say.textContent = 'Encontrado: ' + list.length + (list.length === 1 ? ' conversa' : ' conversas') + ', ' + sites + ' com site.';
    document.getElementById('rc-box').hidden = false;
    save.addEventListener('click', function () {
      var a = document.createElement('a'), url = URL.createObjectURL(new Blob([JSON.stringify({ app: 'lks-estudio', chats: list, facts: facts() })], { type: 'application/json' }));
      a.href = url; a.download = 'recuperado-lks-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.append(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
      say.textContent = 'Arquivo baixado. Guarde em um lugar seguro.';
    });
  }).catch(function () { say.textContent = 'Este navegador não deixou ler os projetos guardados. Tente fora da janela anônima.'; });
})();
