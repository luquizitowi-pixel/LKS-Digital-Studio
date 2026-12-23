'use strict';
/** Conversa com a hospedagem (hospedagem/worker.mjs). Só o servidor conhece o token. */
const { AppError, env } = require('./plataforma');

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
/** Todas as operações podem ser repetidas sem efeito extra, então falha de rede ou 5xx tenta de novo. */
async function call(method, path, body, { raw = false, tries = 3, type } = {}) {
  const binary = Buffer.isBuffer(body);
  for (let i = 1; ; i++) {
    let response = null;
    try {
      response = await fetch(`${env('LKS_HOSTING_URL').replace(/\/$/, '')}/_lks/${path}`, {
        method, signal: AbortSignal.timeout(20000),
        headers: { Authorization: `Bearer ${env('LKS_HOSTING_TOKEN')}`, ...(body === undefined || (binary && !type) ? {} : { 'Content-Type': type || 'application/json' }) },
        body: body === undefined ? undefined : binary ? body : JSON.stringify(body),
      });
      const text = raw && response.ok ? null : await response.text();
      if (response.ok) return raw ? response : JSON.parse(text);
      let code = '';
      try { code = JSON.parse(text).error; } catch (_) { /* página de erro da rede */ }
      if (response.status < 500 && code !== 'busy') {
        const error = new AppError(code === 'storage_full' ? 'hosting_full' : code === 'asset_missing' ? 'asset_missing' : 'hosting_refused', code || response.status);
        error.status = response.status;
        throw error;
      }
    } catch (e) { if (['hosting_refused', 'hosting_full', 'asset_missing'].includes(e.code)) throw e; }
    if (i >= tries) throw new AppError('hosting_down', response && response.status);
    await wait(250 * 2 ** i);
  }
}
module.exports = {
  putAsset: (site, name, data) => call('PUT', `asset/${site}/${name}`, data),
  getAsset: async (site, name) => Buffer.from(await (await call('GET', `asset/${site}/${name}`, undefined, { raw: true })).arrayBuffer()),
  dropAsset: (site, name) => call('DELETE', `asset/${site}/${name}`),
  copyAssets: (from, to, names) => call('POST', `site/${to}/copy-assets`, { from, names }),
  useAsset: (site, name) => call('POST', `site/${site}/use-asset/${name}`),
  /* A publicação inteira em um pedido: lista e arquivos em sequência (o formato está em hospedagem/worker.mjs). */
  putRelease(site, release, { index, files, assets }) {
    const list = Buffer.from(JSON.stringify({ index, files: files.map((f) => [f.name, f.data.length]), assets })), size = Buffer.alloc(4);
    size.writeUInt32BE(list.length);
    return call('PUT', `site/${site}/release/${release}`, Buffer.concat([size, list, ...files.map((f) => f.data)]), { type: 'application/x-lks-lote' });
  },
  getRelease: (site, release, path = '/') => call('GET', `site/${site}/release/${release}?path=${encodeURIComponent(path)}`, undefined, { raw: true }),
  setHost: (host, body) => call('PUT', `host/${host}`, body),
  clean: (site, keep, files) => call('POST', `site/${site}/clean`, { keep, files }),
  storage: (site) => call('GET', `site/${site}/storage`),
  dropSite: (site) => call('DELETE', `site/${site}`),
  usage: (day) => call('GET', `usage/${day}`),
  health: () => call('GET', 'health', undefined, { tries: 1 }),
};
