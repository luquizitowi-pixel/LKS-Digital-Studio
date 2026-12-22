(function () {
  'use strict';

  const box = document.getElementById('acc-auth-box');
  if (!box) return;

  const email = document.getElementById('lks-auth-email');
  const password = document.getElementById('lks-auth-password');
  const name = document.getElementById('lks-auth-name');
  const status = document.getElementById('lks-auth-status');
  const logout = document.getElementById('lks-auth-logout');
  const who = document.getElementById('lks-account-name');
  const detail = document.getElementById('lks-account-detail');
  const plan = document.getElementById('lks-account-plan');
  const accountStatus = document.getElementById('lks-account-status');

  function message(text, error) {
    status.textContent = text;
    status.classList.toggle('auth-error', Boolean(error));
  }

  function showVisitor() {
    who.textContent = 'Visitante';
    detail.textContent = 'Nenhuma conta conectada';
    plan.textContent = 'Não disponível';
    accountStatus.textContent = 'Acesso em preparação';
    logout.hidden = true;
  }

  function showUser(user) {
    who.textContent = user.user_metadata?.display_name || user.email || 'Minha conta';
    detail.textContent = user.email || 'Conta conectada';
    plan.textContent = 'Conta gratuita';
    accountStatus.textContent = user.email_confirmed_at
      ? 'E-mail confirmado'
      : 'Aguardando confirmação de e-mail';
    logout.hidden = false;
  }

  function ready() {
    if (!window.LKSAuth || !window.LKSAuth.isConfigured()) {
      message('Autenticação aguardando configuração do Supabase.');
      return false;
    }
    return true;
  }

  async function refresh() {
    if (!ready()) return;
    try {
      const session = await window.LKSAuth.getSession();
      if (session?.user) showUser(session.user);
      else showVisitor();
    } catch (error) {
      showVisitor();
      message(error.message || 'Não foi possível consultar a sessão.', true);
    }
  }

  document.getElementById('lks-auth-login').addEventListener('click', async function () {
    if (!ready()) return;
    try {
      message('Entrando...');
      const result = await window.LKSAuth.signIn(email.value, password.value);
      showUser(result.user);
      message('Login realizado com sucesso.');
    } catch (error) {
      message(error.message || 'Não foi possível entrar.', true);
    }
  });

  document.getElementById('lks-auth-register').addEventListener('click', async function () {
    if (!ready()) return;
    try {
      message('Criando conta...');
      const result = await window.LKSAuth.signUp(email.value, password.value, {
        display_name: name.value.trim()
      });
      if (result.session?.user) {
        showUser(result.session.user);
        message('Conta criada com sucesso.');
      } else {
        message('Cadastro recebido. Confira seu e-mail para confirmar a conta.');
      }
    } catch (error) {
      message(error.message || 'Não foi possível criar a conta.', true);
    }
  });

  document.getElementById('lks-auth-reset').addEventListener('click', async function () {
    if (!ready()) return;
    try {
      message('Solicitando recuperação de senha...');
      await window.LKSAuth.requestPasswordReset(
        email.value,
        window.location.origin + '/#conta'
      );
      message('Se o endereço estiver cadastrado, você receberá as instruções por e-mail.');
    } catch (error) {
      message(error.message || 'Não foi possível solicitar a recuperação.', true);
    }
  });

  logout.addEventListener('click', async function () {
    if (!ready()) return;
    try {
      await window.LKSAuth.signOut();
      showVisitor();
      message('Sessão encerrada neste aparelho.');
    } catch (error) {
      message(error.message || 'Não foi possível encerrar a sessão.', true);
    }
  });

  showVisitor();
  refresh();
})();
