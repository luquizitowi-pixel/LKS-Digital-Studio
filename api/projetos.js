'use strict';
/** Projetos na conta do cliente: listar, abrir, salvar, versões, fotos, duplicar, excluir e recuperar. */
const P = require('../js/site-projeto');
const D = require('./_lib/plataforma');
const H = require('./_lib/hospedagem');
const image = require('./_lib/imagem');

const text = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const LIST = 'lks_projects?select=id,title,business_name,current_version,created_at,updated_at,deleted_at,lks_sites(status,slug,plan,paid_until,live_version)&order=updated_at.desc&limit=100';

/** Só campos conhecidos, e fotos só como referência a arquivos já enviados. */
function readProject(raw) {
  const project = P.clean(raw);
  if (!project) throw new D.AppError('invalid_project');
  if (P.photos(project).some((v) => !P.isAsset(v))) throw new D.AppError('photos_not_sent');
  return project;
}
async function own(id, user) {
  const rows = await D.select(`lks_projects?id=eq.${D.needId(id)}&deleted_at=is.null&select=id,title,business_name,current_version,updated_at,project_data`, user);
  if (!rows.length) throw new D.AppError('not_found');
  return rows[0];
}
const storageKey = async (id) => (await D.select(`lks_sites?project_id=eq.${id}&select=storage_key`))[0].storage_key;

module.exports = D.route({
  GET: {
    listar: async (_, user) => ({ projects: (await D.select(LIST, user)).map(({ lks_sites: site, ...p }) => ({ ...p, site })) }),
    abrir: async ({ id }, user) => { const p = await own(id, user); return { id: p.id, version: p.current_version, project: P.clean(p.project_data), paid_until: (await D.select(`lks_sites?project_id=eq.${id}&select=paid_until`, user))[0].paid_until }; },
    versoes: async ({ id }, user) => {
      await own(id, user);
      return { versions: await D.select(`lks_project_versions?project_id=eq.${id}&select=version_number,label,created_at&order=version_number.desc`, user) };
    },
    versao: async ({ id, numero }, user) => {
      await own(id, user);
      const rows = /^\d{1,6}$/.test(numero) ? await D.select(`lks_project_versions?project_id=eq.${id}&version_number=eq.${numero}&select=project_data`, user) : [];
      if (!rows.length) throw new D.AppError('version_not_found');
      return { version: Number(numero), project: P.clean(rows[0].project_data) };
    },
    foto: async ({ id, nome }, user, req, res) => {
      D.needId(id);
      const rows = P.isAsset(`lks:${nome}`) ? await D.select(`lks_assets?project_id=eq.${id}&name=eq.${nome}&select=mime`, user) : [];
      if (!rows.length) throw new D.AppError('not_found');
      const data = await H.getAsset(await storageKey(id), nome);
      res.setHeader('Content-Type', rows[0].mime);
      res.setHeader('Cache-Control', 'private, max-age=86400');
      res.status(200);
      res.end(data);
    },
  },
  POST: {
    salvar: async ({ id, project, label, base }, user) => {
      const clean = readProject(project);
      if (id !== undefined && id !== null) {
        D.needId(id);
        const used = P.photos(clean).map((v) => v.slice(4)), sent = used.length ? await D.select(`lks_assets?project_id=eq.${id}&select=name`, user) : [];
        if (used.some((name) => !sent.some((a) => a.name === name))) throw new D.AppError('photos_not_sent');
      } else if (P.photos(clean).length) throw new D.AppError('photos_not_sent');
      return D.rpc('lks_save_project', {
        p_project: id || null, p_title: id ? null : clean.title, p_business: clean.title, p_data: clean, p_label: text(label, 80),
        p_base: Number.isInteger(base) ? base : null,
      }, user);
    },
    /* A foto é gravada antes de o projeto apontar para ela: projeto salvo nunca aponta para o vazio. */
    foto: async ({ id, data }, user) => {
      D.needId(id);
      await D.limit(`foto:${user.id}`, 200, 3600);
      const photo = image.read(data);
      if (!photo) throw new D.AppError('invalid_image');
      const site = await D.rpc('lks_add_asset', { p_owner: user.id, p_project: id, p_name: photo.name, p_mime: photo.mime, p_bytes: photo.data.length });
      await H.putAsset(site, photo.name, photo.data);
      return { ref: `lks:${photo.name}` };
    },
    renomear: async ({ id, name }, user) => {
      if (!text(name, 100)) throw new D.AppError('invalid_request');
      await D.rpc('lks_rename_project', { p_project: D.needId(id), p_name: text(name, 100) }, user);
      return { ok: true };
    },
    voltar: async ({ id, numero }, user) => D.rpc('lks_restore_version', { p_project: D.needId(id), p_version: Number.isInteger(numero) ? numero : 0 }, user),
    duplicar: async ({ id }, user) => {
      const from = await own(id, user), project = P.clean(from.project_data);
      const twin = P.mapPhotos(project, () => null);
      twin.title = project.title;
      const made = await D.rpc('lks_save_project', { p_project: null, p_title: `${from.title} (cópia)`.slice(0, 100), p_business: from.business_name, p_data: twin, p_label: 'Cópia' }, user);
      const names = [...new Set(P.photos(project).map((v) => v.slice(4)))];
      if (names.length) try {
        const rows = await D.select(`lks_assets?project_id=eq.${id}&select=name,mime,bytes`, user), key = await storageKey(id);
        for (let i = 0; i < names.length; i += 6) {
          await Promise.all(names.slice(i, i + 6).map(async (name) => {
            const row = rows.find((r) => r.name === name);
            if (!row) return;
            const to = await D.rpc('lks_add_asset', { p_owner: user.id, p_project: made.id, p_name: name, p_mime: row.mime, p_bytes: row.bytes });
            await H.putAsset(to, name, await H.getAsset(key, name));
          }));
        }
        await D.rpc('lks_save_project', { p_project: made.id, p_title: `${from.title} (cópia)`.slice(0, 100), p_business: from.business_name, p_data: project, p_label: 'Cópia' }, user);
      } catch (e) {
        await D.rpc('lks_delete_project', { p_project: made.id }, user); /* cópia sem as fotos não fica na lista */
        throw e;
      }
      return { id: made.id };
    },
    excluir: async ({ id }, user) => {
      await D.rpc('lks_delete_project', { p_project: D.needId(id) }, user);
      await require('./_lib/publicacao').syncSite(id);
      if (require('./_lib/mercadopago').configured()) await require('./pagamentos').settle(id); /* site excluído não continua sendo cobrado */
      return { ok: true };
    },
    conta_nome: async ({ nome }, user) => {
      const name = text(nome, 80);
      if (!name) throw new D.AppError('name_required');
      await D.call(`/rest/v1/profiles?id=eq.${user.id}`, { method: 'PATCH', body: { display_name: name }, key: D.config().anon, token: user.token });
      return { nome: name };
    },
    /* Apaga a conta e tudo o que é dela. Antes: prova a senha, desliga as cobranças no provedor e tira os sites do ar. Ficam só os registros de pagamento, sem nome nem e-mail. */
    conta_encerrar: async ({ senha }, user) => {
      await D.limit(`encerrar:${user.id}`, 5, 3600);
      await D.call('/auth/v1/token?grant_type=password', { method: 'POST', key: D.config().anon, body: { email: user.email, password: String(senha || '').slice(0, 200) } })
        .catch((e) => { throw e.code === 'auth_refused' && e.detail.status < 429 ? new D.AppError('wrong_password') : e.code === 'auth_refused' ? new D.AppError('rate_limited') : e; });
      const Pay = require('./pagamentos');
      for (const id of await D.rpc('lks_account_close', { p_user: user.id })) await Pay.checkRenewals(id);
      if ((await D.rpc('lks_account_close', { p_user: user.id })).length) throw new D.AppError('payment_down');
      for (const { id } of await D.select(`lks_projects?user_id=eq.${user.id}&deleted_at=is.null&select=id`)) {
        await D.rpc('lks_delete_project', { p_project: id }, user);
        await require('./_lib/publicacao').syncSite(id);
      }
      await D.rpc('lks_log', { p_actor: user.id, p_kind: 'cliente', p_project: null, p_action: 'conta_encerrada', p_result: 'ok', p_detail: {} });
      await D.call(`/auth/v1/admin/users/${user.id}`, { method: 'DELETE', key: D.config().service }).catch(() => { throw new D.AppError('unavailable'); });
      return { ok: true };
    },
    recuperar: async ({ id }, user) => { await D.rpc('lks_recover_project', { p_project: D.needId(id) }, user); return { ok: true }; },
  },
}, { maxBody: 4300 * 1024, messages: {
  photos_not_sent: [400, 'As fotos do projeto ainda não foram enviadas.'],
  name_required: [400, 'Escreva o seu nome.'],
  wrong_password: [403, 'Senha incorreta. A conta não foi apagada.'],
  team_member: [409, 'Esta conta está na equipe da LKS. Peça ao proprietário para retirar antes de apagar.'],
  payment_down: [503, 'Não conseguimos desligar a renovação automática no Mercado Pago agora. A conta não foi apagada. Tente de novo em alguns minutos.'],
  hosting_down: [503, 'O armazenamento está indisponível agora. Tente de novo em instantes.'],
  hosting_refused: [502, 'O armazenamento recusou o arquivo.'],
} });
