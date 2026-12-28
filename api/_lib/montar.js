'use strict';
/**
 * Transforma um projeto validado nos arquivos finais do site: página, estilos, comportamento, letras, ícone e fotos.
 * O cliente nunca envia HTML: tudo é desenhado aqui, com o mesmo código da prévia.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const P = require('../../js/site-projeto');
const page = require('../../js/site-pagina');
const document = require('./dom');
const { AppError } = require('./plataforma');

/* Caminhos escritos por extenso: a Vercel inclui estes arquivos na função (vercel.json, includeFiles). */
const ROOT = path.join(__dirname, '..', '..');
const cache = new Map();
const file = (name) => { if (!cache.has(name)) cache.set(name, fs.readFileSync(path.join(ROOT, name))); return cache.get(name); };
/* As fotos ilustrativas são muitas para caber no programa da Cloudflare: lá quem as entrega é a pasta pública (nuvem/entrada.mjs). */
const served = async (where) => (globalThis.LKS_ARQUIVO ? globalThis.LKS_ARQUIVO(where) : file(where));
const picture = (name) => served(`assets/modelos/${name}.webp`);
let site = null;
function renderer() {
  if (!site) { const window = { LKS: { projeto: P, modelos: require('../../js/site-modelos') } }; require('../../js/site-renderer')(window, document); site = window.LKS.site; }
  return site;
}
const named = (data, ext) => ({ data: Buffer.from(data), name: `${crypto.createHash('sha256').update(data).digest('hex')}.${ext}` });

/** store: publicação de verdade. Nos arquivos para baixar a loja não entra, porque ela precisa do servidor da LKS.
 * Devolve { index, files: [{ name, data }], assets: [nome das fotos] }. */
async function build(raw, { store = false } = {}) {
  const project = P.clean(raw);
  if (!project) throw new AppError('invalid_project');
  if (!project.sections.some((s) => !s.off)) throw new AppError('empty_site');
  if (project.sections.some((s) => !s.off && s.type === 'form' && s.fields.some(P.sensitive))) throw new AppError('sensitive_form');
  const photos = [...new Set(P.photos(project))];
  if (photos.some((v) => !P.isAsset(v))) throw new AppError('photos_not_sent');

  const ready = P.mapPhotos(project, (v) => `/a/${v.slice(4)}`), root = document.createElement('main');
  /* As fotos ilustrativas do modelo vão junto com o site: ele não depende da LKS para continuar no ar. */
  const samples = new Map();
  renderer().render(root, ready, { detached: true, store, photo: (name) => { samples.set(name, null); return `@foto:${name}@`; } });
  await Promise.all([...samples.keys()].map(async (name) => samples.set(name, named(await picture(name), 'webp'))));
  root.classList.remove('builder-preview');
  /* A política de segurança do site não aceita estilo dentro da página: as cores vão para o arquivo de estilos. */
  const colors = root.attributes.get('style');
  root.removeAttribute('style');

  const look = page.styles(project.design, file('css/styles.css').toString('utf8'), file('css/site.css').toString('utf8'));
  const fonts = look.fonts.map((f) => ({ font: f, ...named(file(f.path), f.path.split('.').pop()) }));
  const css = named(`${fonts.map((f) => page.fontRule(f.font, f.name)).join('\n')}${look.css}.site{${colors}}\n${P.compileCss(project.css, '.site.site')}`, 'css');
  const js = named(page.SCRIPT, 'js');
  const shop = store && project.sections.some((s) => !s.off && s.type === 'store') ? named(Buffer.concat([await served('js/vendor/qrcode.js'), Buffer.from('\n'), await served('js/site-loja.js')]), 'js') : null;
  const icon = project.icon ? null : named(page.iconSvg(project), 'svg');
  const html = named(page.html(project, root.outerHTML.replace(/@foto:([a-z]+-\dg?)@/g, (mark, name) => (samples.has(name) ? `/a/${samples.get(name).name}` : mark)), {
    icon: icon ? `/a/${icon.name}` : ready.icon,
    head: `<link rel="stylesheet" href="/a/${css.name}">`, end: `<script src="/a/${js.name}"></script>${shop ? `<script src="/a/${shop.name}"></script>` : ''}`,
  }), 'html');
  return { index: html.name, files: [html, css, js, ...(shop ? [shop] : []), ...(icon ? [icon] : []), ...fonts, ...samples.values()].map(({ name, data }) => ({ name, data })), assets: photos.map((v) => v.slice(4)) };
}
module.exports = { build };
