/* Login da área "Minha conta". Só aparece quando js/auth-config.js está preenchido. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const box = $('acc-auth-box'), auth = window.LKSAuth;
  if (!box || !auth) return;
  const form = $('lks-auth-form'), renew = $('lks-auth-new'), status = $('lks-auth-status'), logout = $('lks-auth-logout');
  const email = $('lks-auth-email'), password = $('lks-auth-password'), name = $('lks-auth-name'), nameRow = $('lks-auth-name-row'), register = $('lks-auth-register');

  function message(text, error) {
    status.textContent = text;
    status.classList.toggle('auth-error', Boolean(error));
  }
  const stepForm = $('lks-auth-step');
  let mine = null, noPassword = false, googleOn = false;
  const google = $('acc-google-row');
  function show(user) {
    $('lks-account-name').textContent = user ? user.user_metadata?.display_name || user.email || 'Minha conta' : window.LKS.conta.name() || 'Visitante';
    $('lks-account-detail').textContent = user ? user.email || 'Conta conectada' : 'Usando sem conta, neste aparelho';
    $('lks-account-data').hidden = !user;
    $('lks-account-status').textContent = user && user.email_confirmed_at ? 'Confirmado' : 'Aguardando confirmação';
    $('view-conta').classList.toggle('logada', Boolean(user));
    logout.hidden = !user;
    stepForm.hidden = true;
    if (user) box.classList.add('is-in'); else box.classList.remove('is-in');
    form.hidden = Boolean(user);
    google.hidden = Boolean(user) || !googleOn;
    mine = user || null;
    const ways = (user && user.app_metadata?.providers) || [];
    noPassword = Boolean(user) && !ways.includes('email');
    $('lks-me-google').hidden = !noPassword;
    const old = $('lks-me-old');
    old.required = !noPassword;
    old.hidden = old.previousElementSibling.hidden = noPassword;
    document.dispatchEvent(new CustomEvent('lks:conta', { detail: { user: user || null } }));
    $('lks-auth-title').textContent = user ? 'Você está na sua conta' : 'Acesse sua conta LKS';
  }

  show(null);
  /* sem login ligado, o aviso fica na visão geral e não empurra as opções da conta */
  if (!auth.isConfigured()) {
    form.hidden = true;
    $('acc-geral').append(box);
    document.querySelectorAll('.acc-need').forEach((n) => { n.querySelector('button').hidden = true; n.querySelector('p').append(' O login ainda não está aberto.'); });
    return;
  }
  $('lks-auth-off').hidden = $('acc-ways').hidden = true;
  auth.hasGoogle().then((on) => { googleOn = on; google.hidden = !on || Boolean(mine); });
  $('acc-google').addEventListener('click', (e) => run(e.currentTarget, 'Abrindo o Google...', async () => { await auth.signInWithGoogle(back('google')); return 'Continue na página do Google.'; }));

  /* uma ação por vez, com o botão travado enquanto espera */
  async function run(button, waiting, work) {
    if (button.disabled) return;
    button.disabled = true;
    message(waiting);
    try { message(await work()); } catch (error) { message(error.message || 'Não foi possível concluir agora.', true); }
    button.disabled = false;
  }
  const back = (kind) => `${location.origin}/?conta=${kind}`;

  /* Com duas etapas ligadas, a senha sozinha não abre a conta: falta o código do celular. */
  async function enter(user) {
    if (!user || !(await auth.needsStep())) { show(user); return ''; }
    askCode();
    return 'Falta o código do seu celular.';
  }
  function askCode() {
    show(null);
    form.hidden = google.hidden = true;
    stepForm.hidden = false;
    $('lks-auth-title').textContent = 'Digite o código do celular';
    if ($('view-conta').classList.contains('is-active')) {
      stepForm.scrollIntoView({ block: 'center', behavior: 'instant' });
      $('lks-auth-step-code').focus({ preventScroll: true });
    }
  }
  stepForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = $('lks-auth-step-code');
    run(stepForm.querySelector('button'), 'Conferindo...', async () => {
      try { await auth.verifyStep(code.value); } finally { code.value = ''; }
      show((await auth.getSession()).user);
      return 'Você entrou na sua conta.';
    });
  });
  const leave = async () => { await auth.signOut(); show(null); return 'Você saiu da conta neste aparelho.'; };
  $('lks-auth-step-out').addEventListener('click', (e) => run(e.currentTarget, 'Saindo...', leave));
  document.addEventListener('lks:aba', () => { if (mine) message(''); }); /* o aviso da entrada já cumpriu o papel */
  /* a API pediu o código: a conta ligou as duas etapas em outro aparelho */
  document.addEventListener('lks:codigo', () => { if (stepForm.hidden && renew.hidden) { askCode(); message('Esta conta pede o código do celular.'); } });
  /* "Entrar ou criar conta" dentro das seções */
  document.querySelectorAll('[data-entrar]').forEach((b) => b.addEventListener('click', () => { box.scrollIntoView({ block: 'center' }); (stepForm.hidden ? email : $('lks-auth-step-code')).focus({ preventScroll: true }); }));

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!nameRow.hidden) return register.click(); /* Enter durante o cadastro cria a conta */
    run($('lks-auth-login'), 'Entrando...', async () => {
      const { user } = await auth.signIn(email.value, password.value);
      password.value = '';
      return (await enter(user)) || 'Você entrou na sua conta.';
    });
  });
  register.addEventListener('click', () => {
    if (nameRow.hidden) {
      nameRow.hidden = false;
      register.setAttribute('aria-expanded', 'true');
      password.autocomplete = 'new-password';
      name.focus();
      return message('Preencha seus dados e toque em "Criar conta" de novo.');
    }
    run(register, 'Criando a conta...', async () => {
      const result = await auth.signUp(email.value, password.value, { display_name: name.value.trim() }, back('confirmada'));
      password.value = '';
      if (!result.session) return 'Enviamos um link para o seu e-mail. Abra-o para confirmar a conta.';
      show(result.session.user);
      return 'Conta criada.';
    });
  });
  $('lks-auth-reset').addEventListener('click', (e) => run(e.currentTarget, 'Enviando...', async () => {
    await auth.requestPasswordReset(email.value, back('senha'));
    return 'Se o e-mail estiver cadastrado, você recebe um link para criar uma senha nova.';
  }));
  renew.addEventListener('submit', (e) => {
    e.preventDefault();
    run(renew.querySelector('button'), 'Salvando...', async () => {
      const code = $('lks-auth-code');
      try { await auth.updatePassword($('lks-auth-new-password').value, code.value); } catch (error) {
        if (error.needsCode) { $('lks-auth-code-row').hidden = false; code.value = ''; code.focus(); }
        throw error;
      }
      renew.hidden = $('lks-auth-code-row').hidden = true;
      code.value = '';
      $('lks-auth-new-password').value = '';
      show((await auth.getSession()).user);
      return 'Senha nova salva.';
    });
  });
  logout.addEventListener('click', async () => { if (!window.LKS.conta.guard || await window.LKS.conta.guard()) run(logout, 'Saindo...', leave); });
  $('lks-auth-others').addEventListener('click', async (e) => {
    const b = e.currentTarget;
    if (!(await window.LKS.tela.ask('Fechar a sua conta em todos os outros aparelhos? Neste você continua.', 'Sair dos outros'))) return;
    b.disabled = true;
    try { await auth.signOut('others'); window.LKS.tela.toast('Pronto: a conta está aberta só neste aparelho.'); document.dispatchEvent(new CustomEvent('lks:conta-mudou')); } catch (error) { window.LKS.tela.toast(error.message); }
    b.disabled = false;
  });

  const everywhere = $('lks-auth-everywhere');
  everywhere.addEventListener('click', async () => {
    if (!(await window.LKS.tela.ask('Sair da conta em todos os aparelhos, inclusive neste? Use se perdeu um celular ou entrou em um computador de outra pessoa. Seus projetos continuam salvos.', 'Sair de todos'))) return;
    run(everywhere, 'Saindo...', async () => {
      await auth.signOut(true);
      show(null);
      window.LKS.tela.toast('Você saiu da conta em todos os aparelhos.');
      return 'Você saiu da conta em todos os aparelhos.';
    });
  });

  /* Segurança: senha e fim da conta. O aviso aparece ali mesmo. */
  const note = $('lks-me-say'), tellMe = (text, bad) => { note.textContent = text; note.classList.toggle('auth-error', Boolean(bad)); };
  async function own(button, waiting, work) {
    if (button.disabled) return;
    button.disabled = true;
    tellMe(waiting);
    try { tellMe(await work()); } catch (error) { tellMe(error.message, true); }
    button.disabled = false;
  }
  const call = (data) => window.LKS.nuvem.api('POST', 'projetos', data);
  $('lks-me-forgot').addEventListener('click', (e) => own(e.currentTarget, 'Enviando...', async () => { await auth.requestPasswordReset(mine.email, back('senha')); return 'Enviamos um link para o seu e-mail. Abra-o para criar uma senha nova.'; }));
  $('lks-me-password').addEventListener('submit', (e) => {
    e.preventDefault();
    const target = e.currentTarget;
    own(target.querySelector('button'), 'Trocando a senha...', async () => { if (noPassword) await auth.updatePassword($('lks-me-new').value); else await auth.changePassword(mine.email, $('lks-me-old').value, $('lks-me-new').value); target.reset(); return noPassword ? 'Senha criada.' : 'Senha trocada.'; });
  });
  $('lks-me-close').addEventListener('click', () => {
    const T = window.LKS.tela, box = T.el('dialog', 'st-ask'), ask = T.el('form'), label = T.el('label', '', 'Sua senha'), input = T.el('input'), row = T.el('div'), bad = T.el('p', 'sp-error'), ok = T.el('button', 'btn btn-primary', 'Apagar para sempre');
    input.type = 'password'; input.id = label.htmlFor = 'lks-me-proof'; input.required = true; input.autocomplete = 'current-password'; input.maxLength = 128; bad.setAttribute('role', 'alert');
    row.append(T.button('Cancelar', () => box.close(), 'btn btn-ghost'), ok);
    ask.append(T.el('p', '', 'Apagar a conta e todos os sites dela? Eles saem do ar na hora, mesmo com plano pago, e não há como recuperar. Se quer dinheiro de volta, peça antes em Publicação, Pagamentos. Para continuar, digite a sua senha.' + (noPassword ? ' Se ainda não tem uma, crie antes em "Trocar a senha".' : '')), label, input, bad, row);
    ask.addEventListener('submit', async (e) => {
      e.preventDefault();
      ok.disabled = true; bad.textContent = 'Apagando...';
      try {
        await call({ acao: 'conta_encerrar', senha: input.value });
        await auth.signOut().catch(() => { /* o login já não existe */ });
        box.close(); show(null);
        message('Sua conta foi apagada. O que está só neste aparelho continua aqui; para tirar também, use "Apagar tudo".');
        window.LKS.conta.open('geral');
        $('lks-auth-status').scrollIntoView({ block: 'center' });
      } catch (error) { bad.textContent = error.message; ok.disabled = false; }
    });
    box.append(ask);
    box.addEventListener('close', () => box.remove());
    document.body.append(box);
    box.showModal();
  });

  /* Volta dos links enviados por e-mail: /?conta=senha ou /?conta=confirmada, com o resultado depois do # */
  const from = new URLSearchParams(location.search).get('conta');
  const failed = from && new URLSearchParams(/error/.test(location.hash) ? location.hash.slice(1) : location.search);
  const problem = failed && (failed.get('error_code') || failed.get('error'));
  let checked = false;
  function clean() {
    if (!location.search) return;
    history.replaceState(null, '', `${location.pathname}#conta`);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }
  async function refresh() {
    if (checked) return;
    checked = true;
    try {
      /* quem volta de conectar uma conta ou trocar o e-mail continua dentro, mesmo se não deu certo */
      const session = problem && !['conectada', 'email'].includes(from) ? null : await auth.getSession();
      if (from === 'senha' && session) renew.hidden = false;
      const waiting = await enter(session && session.user);
      if (waiting && from === 'senha') stepForm.hidden = true; /* o formulário da senha nova já pede o código */
      else if (waiting) { message(waiting); return clean(); }
      if (!from) return;
      clean();
      if (from === 'conectada') { await window.LKS.conta.open('conexoes'); return window.LKS.tela.toast(problem ? auth.explain({ code: problem }) : auth.getState().error ? 'Não deu certo conectar. Tente de novo.' : 'Conta conectada.'); }
      if (from === 'email') { await window.LKS.conta.open('perfil'); return message(problem ? auth.explain({ code: problem }, from) : 'Link aberto. Se você recebeu outro link no e-mail antigo, abra-o também: a troca só vale depois dos dois.', Boolean(problem)); }
      if (from === 'google') return problem || !session ? message('Não deu certo entrar com o Google. Tente de novo.', true) : message('Você entrou com o Google.');
      if (problem || !session) return message(auth.explain({ code: problem || 'otp_expired' }, from), true);
      if (from === 'senha') { $('lks-auth-new-password').focus(); message('Escolha a senha nova.'); }
      else {
        /* quem criou o site antes da conta precisa achar o caminho de volta */
        const made = window.LKS.estudio && window.LKS.estudio.chats().some((c) => c.project);
        message(made ? 'E-mail confirmado. Seu site está em "Projetos": abra-o e toque em "Publicar no ar".' : 'E-mail confirmado. Bem-vindo à sua conta.');
      }
    } catch (error) { checked = false; message(error.message, true); }
  }
  /* a biblioteca de login só é carregada quando a pessoa abre a conta */
  if (from || document.getElementById('view-conta').classList.contains('is-active')) refresh();
  document.addEventListener('lks:view', (e) => { if (e.detail.view === 'conta') refresh(); });
})();
