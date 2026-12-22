'use strict';
/** Conversa com a hospedagem (hospedagem/worker.mjs). Só o servidor conhece o token. */
const { AppError, env } = require('./plataforma');

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
/** Todas as operações podem ser repetidas sem efeito extra, então falha de rede ou 5xx tenta de novo. */
async function call(method, path, body, { raw = false, tries = 3 } = {}) {
  const binary = Buffer.isBuffer(body);
  for (let i = 1; ; i++) {
    let response = null;
    try {
      response = await fetch(`${env('LKS_HOSTING_URL').replace(/\/$/, '')}/_lks/${path}`, {
        method, signal: AbortSignal.timeout(20000),
        headers: { Authorization: `Bearer ${env('LKS_HOSTING_TOKEN')}`, ...(body === undefined || binary ? {} : { 'Content-Type': 'application/json' }) },
        body: body === undefined ? undefined : binary ? body : JSON.stringify(body),
      });
      const text = raw && response.ok ? null : await response.text();
      if (response.ok) return raw ? response : JSON.parse(text);
      let code = '';
      try { code = JSON.parse(text).error; } catch (_) { /* página de erro da rede */ }
      if (response.status < 500 && code !== 'busy') {
        const error = new AppError('hosting_refused', code || response.status);
        error.status = response.status;
        throw error;
      }
    } catch (e) { if (e.code === 'hosting_refused') throw e; }
    if (i >= tries) throw new AppError('hosting_down', response && response.status);
    await wait(250 * 2 ** i);
  }
}
module.exports = {
  putAsset: (site, name, data) => call('PUT', `asset/${site}/${name}`, data),
  getAsset: async (site, name) => Buffer.from(await (await call('GET', `asset/${site}/${name}`, undefined, { raw: true })).arrayBuffer()),
  dropAsset: (site, name) => call('DELETE', `asset/${site}/${name}`),
  putFile: (site, name, data) => call('PUT', `site/${site}/file/${name}`, data),
  useAsset: (site, name) => call('POST', `site/${site}/use-asset/${name}`),
  putRelease: (site, release, body) => call('PUT', `site/${site}/release/${release}`, body),
  getRelease: (site, release, path = '/') => call('GET', `site/${site}/release/${release}?path=${encodeURIComponent(path)}`, undefined, { raw: true }),
  setHost: (host, body) => call('PUT', `host/${host}`, body),
  clean: (site, keep) => call('POST', `site/${site}/clean`, { keep }),
  storage: (site) => call('GET', `site/${site}/storage`),
  dropSite: (site) => call('DELETE', `site/${site}`),
  usage: (day) => call('GET', `usage/${day}`),
  health: () => call('GET', 'health', undefined, { tries: 1 }),
};
