'use strict';
/** Gera os e-mails de login do Supabase com o desenho da LKS, em supabase/emails/. Colar em Authentication > Emails. Uso: node scripts/modelos-email.js */
const fs = require('fs');
const path = require('path');
const { design } = require('../api/_lib/avisos');
const LINK = '{{ .ConfirmationURL }}', DIR = path.join(__dirname, '../supabase/emails');
const MODELS = {
  'confirmar-cadastro': ['Confirme o seu e-mail', ['Falta um passo para usar a sua conta na LKS Digital Studio: confirmar que este e-mail é seu.', 'Se você não criou uma conta, ignore esta mensagem.'], 'Confirmar o meu e-mail'],
  'recuperar-senha': ['Crie uma senha nova', ['Recebemos um pedido para trocar a senha da sua conta na LKS Digital Studio.', 'Se não foi você, ignore esta mensagem: a sua senha continua a mesma.'], 'Criar senha nova'],
  'trocar-email': ['Confirme o novo e-mail', ['Você pediu para usar {{ .NewEmail }} na sua conta da LKS Digital Studio.', 'Se não foi você, não confirme e troque a sua senha.'], 'Confirmar o novo e-mail'],
};
const make = (name) => { const [subject, lines, label] = MODELS[name]; return `${design(subject, lines, [[label, LINK]])}\n`; };
if (require.main === module) { fs.mkdirSync(DIR, { recursive: true }); for (const n of Object.keys(MODELS)) fs.writeFileSync(path.join(DIR, `${n}.html`), make(n)); }
module.exports = { MODELS, make, DIR };
