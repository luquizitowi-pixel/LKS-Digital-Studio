/* Projetos na conta: fala com a API da LKS, envia fotos e salva sozinho os projetos que já estão na conta.
   Sem o login e a hospedagem configurados, nada disto aparece e o estúdio funciona só neste aparelho. */
(function () {
  'use strict';
  var LKS = window.LKS, P = LKS.projeto, S = LKS.estudio, auth = window.LKSAuth;
  if (!S || !auth) return;
  var STATUS = {
    nao_publicado: 'Não publicado', aguardando_pagamento: 'Aguardando pagamento', pago: 'Pago', aguardando_processamento: 'Aguardando processamento', preparando: 'Preparando arquivos',
    publicando: 'Publicando', verificando: 'Verificando disponibilidade', publicado: 'Publicado', falha: 'Falha', suspenso: 'Suspenso', despublicado: 'Despublicado'
  };

  function fail(code, message) { var e = new Error(message); e.code = code; return e; }
  var config = null;
  function setup() {
    if (!config) config = !auth.isConfigured() ? Promise.resolve({ enabled: false }) :
      fetch('api/publicacao?acao=config').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (c) { if (c.prices) LKS.mudarPrecos(c.prices); return c; }).catch(function () { config = null; return { enabled: false, failed: true }; }); /* failed: não deu para saber; a próxima ação pergunta de novo */
    return config;
  }
  /* Só carrega a biblioteca de login se já houve uma entrada neste navegador. */
  function known() { try { return Boolean(localStorage.getItem('lks-auth-session')); } catch (e) { return false; } }
  async function me() {
    if (!known()) return null;
    var session = await auth.getSession();
    return session && { id: session.user.id, email: session.user.email, token: session.access_token };
  }
  async function api(method, route, data) {
    var user = await me(), get = method === 'GET', response;
    if (!user) throw fail('login_required', 'Entre na sua conta para continuar.');
    try {
      response = await fetch('api/' + route + (get ? '?' + new URLSearchParams(data) : ''), {
        method: method, headers: Object.assign({ Authorization: 'Bearer ' + user.token }, get ? {} : { 'Content-Type': 'application/json' }), body: get ? undefined : JSON.stringify(data)
      });
    } catch (e) { throw fail('offline', 'Sem conexão. Verifique sua internet.'); }
    if (response.ok) return /json/.test(response.headers.get('content-type')) ? response.json() : response.blob();
    var body = await response.json().catch(function () { return {}; });
    if (body.error && body.error.code === 'code_required') document.dispatchEvent(new CustomEvent('lks:codigo'));
    throw fail((body.error && body.error.code) || 'internal', (body.error && body.error.message) || 'Não foi possível concluir agora. Tente de novo.');
  }

  /* Baixa o site pronto em um .zip: os arquivos vêm montados do servidor e as fotos, uma a uma. */
  async function files(id, title) {
    var made = await api('GET', 'publicacao', { acao: 'arquivos', id: id }), list = made.files.map(function (f) { return { name: f.name, data: Uint8Array.from(atob(f.data), function (c) { return c.charCodeAt(0); }) }; });
    for (var i = 0; i < made.photos.length; i++) list.push({ name: 'a/' + made.photos[i], data: new Uint8Array(await (await api('GET', 'projetos', { acao: 'foto', id: id, nome: made.photos[i] })).arrayBuffer()) });
    LKS.tela.download(LKS.tela.fileName(title) + '.zip', LKS.arquivo.zip(list), 'application/zip');
  }

  /* Lista com o que mudou entre duas versões guardadas na conta */
  async function changes(id, from, to) {
    var both = await Promise.all([from, to].map(function (n) { return api('GET', 'projetos', { acao: 'versao', id: id, numero: n }); }));
    var found = P.compare(both[0].project, both[1].project), box = LKS.tela.el('div', 'pl-changes'), ul = LKS.tela.el('ul');
    found.slice(0, 30).forEach(function (text) { ul.append(LKS.tela.el('li', '', text)); });
    box.append(LKS.tela.el('strong', '', found.length ? 'Mudanças da versão ' + from + ' para a ' + to : 'Nenhuma diferença da versão ' + from + ' para a ' + to), ul);
    if (found.length > 30) box.append(LKS.tela.el('span', '', 'E mais ' + (found.length - 30) + ' mudanças.'));
    return box;
  }

  /* ---------- Salvar ---------- */
  function mark(project) { var text = JSON.stringify(project); return P.hash(text) + ':' + text.length; }
  function photoKey(v) { return P.hash(v) + ':' + v.length; }
  var queue = new WeakMap(), state = new WeakMap(); /* por conversa: fila de salvamento e aviso na tela */
  function tell(chat, kind, message) { state.set(chat, { kind: kind, message: message || '' }); document.dispatchEvent(new CustomEvent('lks:nuvem', { detail: { chat: chat } })); }

  async function send(chat, label) {
    var user = await me();
    if (!user) throw fail('login_required', 'Entre na sua conta para salvar.');
    var project = P.copy(chat.project), sum = mark(chat.project);
    var cloud = chat.cloud && chat.cloud.owner === user.id ? chat.cloud : null;
    if (cloud && cloud.sum === sum) return cloud;
    var refs = cloud ? cloud.refs : {}, photos = P.photos(project).filter(function (v, i, all) { return all.indexOf(v) === i; });
    if (!cloud) {
      /* a primeira gravação cria o projeto; as fotos precisam dele para serem enviadas */
      var made = await api('POST', 'projetos', { acao: 'salvar', project: P.mapPhotos(project, function () { return null; }), label: label || 'Primeira versão' });
      cloud = { id: made.id, owner: user.id, version: made.version, sum: photos.length ? '' : sum, refs: refs };
      chat.cloud = cloud;
      S.store(chat);
      if (!photos.length) return cloud;
    }
    for (var i = 0; i < photos.length; i++) {
      if (refs[photoKey(photos[i])]) continue;
      tell(chat, 'salvando', 'Enviando fotos: ' + (i + 1) + ' de ' + photos.length);
      refs[photoKey(photos[i])] = (await api('POST', 'projetos', { acao: 'foto', id: cloud.id, data: photos[i] })).ref;
    }
    var done;
    try {
      done = await api('POST', 'projetos', { acao: 'salvar', id: cloud.id, base: cloud.version, label: label || '', project: P.mapPhotos(project, function (v) { return refs[photoKey(v)]; }) });
    } catch (e) {
      if (e.code === 'photos_not_sent') cloud.refs = {}; /* a próxima tentativa envia todas de novo */
      throw e;
    }
    cloud.version = done.version;
    cloud.sum = sum;
    S.store(chat);
    return cloud;
  }
  /* Um salvamento por vez em cada projeto. Devolve os dados do projeto na conta. */
  function save(chat, label) {
    var before = queue.get(chat) || Promise.resolve();
    var run = before.catch(function () { /* o erro anterior já apareceu */ }).then(async function () {
      tell(chat, 'salvando', 'Salvando na conta...');
      try {
        var cloud = await send(chat, label);
        tell(chat, 'salvo', 'Salvo na sua conta');
        return cloud;
      } catch (e) {
        tell(chat, e.code === 'conflict' ? 'conflito' : 'erro', e.message);
        throw e;
      }
    });
    queue.set(chat, run);
    return run;
  }
  var timer = null;
  document.addEventListener('lks:projeto', function () {
    var chat = S.current();
    if (!chat || !chat.project || !chat.cloud || !known() || (state.get(chat) || {}).kind === 'conflito') return;
    clearTimeout(timer);
    timer = setTimeout(async function () {
      var user = await me().catch(function () { return null; });
      if (user && chat.cloud && chat.cloud.owner === user.id && chat.cloud.sum !== mark(chat.project)) save(chat).catch(function () { /* o aviso já está na tela */ });
    }, 2500);
  });

  /* ---------- Abrir ---------- */
  function toDataUrl(blob) {
    return new Promise(function (resolve, reject) { var r = new FileReader(); r.onload = function () { resolve(r.result); }; r.onerror = reject; r.readAsDataURL(blob); });
  }
  async function open(id) {
    var user = await me(), data = await api('GET', 'projetos', { acao: 'abrir', id: id }), found = {}, refs = {};
    var names = P.photos(data.project).filter(function (v, i, all) { return all.indexOf(v) === i; });
    await Promise.all(names.map(async function (ref) {
      found[ref] = await toDataUrl(await api('GET', 'projetos', { acao: 'foto', id: id, nome: ref.slice(4) }));
      refs[photoKey(found[ref])] = ref;
    }));
    var project = P.clean(P.mapPhotos(data.project, function (v) { return found[v]; }));
    var cloud = { id: id, owner: user.id, version: data.version, sum: mark(project), refs: refs, paid: data.paid_until || null };
    S.fromCloud(cloud, project, 'A que estava neste aparelho');
    tell(S.current(), 'salvo', 'Salvo na sua conta');
    location.hash = 'builder';
  }

  LKS.nuvem = {
    files: files,
    STATUS: STATUS, setup: setup, me: me, known: known, api: api, changes: changes, save: save, open: open,
    state: function (chat) { return state.get(chat) || null; },
    clean: function (chat) { return Boolean(chat.cloud && chat.cloud.sum === mark(chat.project)); }
  };

  /* ---------- Aviso abaixo do site ---------- */
  var T = LKS.tela, line = T.el('p', 'pl-cloud'), text = T.el('span'), act = T.button('', function () { act.work(); }, 'lks-link');
  line.hidden = true;
  line.setAttribute('role', 'status');
  line.append(text, act);
  document.querySelector('.lks-preview-actions').after(line);
  function login() { location.hash = 'conta'; }
  async function draw() {
    var chat = S.current(), ok = (await setup()).enabled;
    if (chat !== S.current()) return;
    line.hidden = !ok || !chat || !chat.project;
    if (line.hidden) return;
    var now = state.get(chat) || { kind: chat.cloud && known() ? (LKS.nuvem.clean(chat) ? 'salvo' : 'pendente') : 'local' };
    var logged = known();
    text.textContent = { local: 'Guardado só neste aparelho.', pendente: 'Há mudanças ainda não salvas na conta.', salvo: 'Salvo na sua conta.' }[now.kind] || now.message;
    var label = { local: logged ? 'Salvar na conta' : 'Entrar para salvar na conta', pendente: 'Salvar agora', erro: logged ? 'Tentar de novo' : 'Entrar', conflito: 'Resolver' }[now.kind];
    act.hidden = !label;
    act.textContent = label || '';
    act.work = !logged ? login : now.kind === 'conflito' ? function () { solve(chat); } : function () { save(chat).catch(function () { /* aviso na tela */ }); };
  }
  async function solve(chat) {
    if (!(await T.ask('Este projeto foi mudado em outro aparelho. Abrir a versão mais nova da conta? A que está aqui fica guardada em "Versões do site".', 'Abrir a mais nova'))) return;
    try { await open(chat.cloud.id); } catch (e) { tell(chat, 'conflito', e.message); }
  }
  document.addEventListener('lks:nuvem', draw);
  document.addEventListener('lks:projeto', function () {
    var chat = S.current(), now = chat && state.get(chat);
    if (now && now.kind === 'salvo' && !LKS.nuvem.clean(chat)) state.delete(chat);
    draw();
  });
  document.addEventListener('lks:conta', draw);
  draw();
})();
