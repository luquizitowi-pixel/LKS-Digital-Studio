'use strict';
/** Confere os anexos da conversa e os converte para o formato da IA. */

const zlib = require('zlib');
const S = require('./security');

const MAX_FILES = 3;
const MAX_IMAGE = 900 * 1024;
const MAX_PDF = 2 * 1024 * 1024;
const MAX_PDF_PAGES = 15; // cada página é cobrada da conta da LKS
const MAX_TEXT = 12000;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

/** Número de páginas do PDF; 0 quando não dá para saber (protegido ou danificado). */
function pdfPages(buffer) {
  let raw = buffer.toString('latin1');
  // PDFs recentes guardam a lista de páginas em blocos comprimidos.
  const packed = /\/ObjStm[\s\S]{0,300}?stream\r?\n/g;
  let budget = 8 * 1024 * 1024;
  let extra = '';
  for (let m; (m = packed.exec(raw)) && budget > 0;) {
    try {
      const out = zlib.inflateSync(buffer.subarray(m.index + m[0].length), { maxOutputLength: budget, finishFlush: zlib.constants.Z_SYNC_FLUSH });
      budget -= out.length;
      extra += out.toString('latin1');
    } catch (_) { /* bloco ilegível: segue para o próximo */ }
  }
  raw += extra;
  const pages = (raw.match(/\/Type\s*\/Page(?![a-zA-Z])/g) || []).length;
  const declared = [...raw.matchAll(/\/Type\s*\/Pages\b[^>]{0,2000}?\/Count\s+(\d+)|\/Count\s+(\d+)[^>]{0,2000}?\/Type\s*\/Pages\b/g)].map((m) => Number(m[1] || m[2]));
  return pages ? Math.max(pages, ...declared) : 0;
}

/** Retorna { blocks } prontos para a IA ou { error } com a mensagem para o cliente. */
function readAttachments(list) {
  if (list === undefined) return { blocks: [], names: [] };
  if (!Array.isArray(list) || list.length > MAX_FILES) return { error: `Envie até ${MAX_FILES} anexos por mensagem.` };
  const blocks = [], names = [];
  for (const file of list) {
    if (!file || typeof file !== 'object' || typeof file.name !== 'string') return { error: 'Anexo em formato inválido.' };
    const name = S.clean(file.name).replace(/\s+/g, ' ').slice(0, 80) || 'anexo';
    if (file.kind === 'text') {
      const text = typeof file.data === 'string' ? S.clean(file.data) : '';
      if (!text || text.length > MAX_TEXT) return { error: `O arquivo de texto precisa ter até ${MAX_TEXT} caracteres.` };
      blocks.push({ type: 'document', source: { type: 'text', media_type: 'text/plain', data: text }, title: name });
    } else if (file.kind === 'image' || file.kind === 'pdf') {
      const image = file.kind === 'image';
      const data = typeof file.data === 'string' ? file.data : '';
      if (data.length > Math.ceil((image ? MAX_IMAGE : MAX_PDF) / 3) * 4) return { error: image ? 'A imagem ficou grande demais.' : 'O PDF pode ter até 2 MB.' };
      if (!BASE64.test(data)) return { error: 'Anexo em formato inválido.' };
      const buffer = Buffer.from(data, 'base64');
      // Confere o conteúdo de verdade, não o tipo que o navegador diz.
      if (image && buffer.subarray(0, 3).toString('hex') !== 'ffd8ff') return { error: 'A imagem não pôde ser lida.' };
      if (!image) {
        if (buffer.subarray(0, 5).toString('latin1') !== '%PDF-') return { error: 'O PDF não pôde ser lido.' };
        const pages = pdfPages(buffer);
        if (!pages) return { error: 'Não consegui ler esse PDF. Ele pode estar protegido. Tente mandar uma foto dele.' };
        if (pages > MAX_PDF_PAGES) return { error: `O PDF pode ter até ${MAX_PDF_PAGES} páginas.` };
      }
      blocks.push({ type: image ? 'image' : 'document', source: { type: 'base64', media_type: image ? 'image/jpeg' : 'application/pdf', data } });
    } else return { error: 'Envie imagens, PDF ou arquivos de texto.' };
    names.push(name);
  }
  return { blocks, names };
}

module.exports = { readAttachments, pdfPages, MAX_FILES };
