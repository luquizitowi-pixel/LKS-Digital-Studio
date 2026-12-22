'use strict';
/**
 * Abre um endereço público como um visitante, para confirmar que o site está mesmo no ar.
 * O endereço pode ser o domínio de um cliente, então só vale IP público: nunca a rede interna do servidor.
 */
const dns = require('dns');
const http = require('http');
const https = require('https');
const net = require('net');
const { env } = require('./plataforma');

/* Duas listas: em uma só, o Node trata todo IPv4 como se estivesse em ::ffff:0:0/96. */
const blocked4 = new net.BlockList(), blocked6 = new net.BlockList();
[['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 4], ['240.0.0.0', 4]]
  .forEach(([a, n]) => blocked4.addSubnet(a, n, 'ipv4'));
[['::', 96], ['::ffff:0:0', 96], ['64:ff9b::', 96], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['2002::', 16]].forEach(([a, n]) => blocked6.addSubnet(a, n, 'ipv6'));
const isPublic = (ip) => (net.isIPv4(ip) ? !blocked4.check(ip, 'ipv4') : net.isIPv6(ip) && !blocked6.check(ip, 'ipv6'));

/* A conferência é feita na hora de conectar: trocar o DNS no meio do caminho não adianta. */
function lookup(host, options, done) {
  const fixed = env('LKS_SITES_RESOLVE'); /* só para testes e desenvolvimento local */
  if (fixed) return options.all ? done(null, [{ address: fixed, family: 4 }]) : done(null, fixed, 4);
  return dns.lookup(host, { all: true }, (error, list) => {
    if (error) return done(error);
    if (!list.length || !list.every((a) => isPublic(a.address))) return done(Object.assign(new Error('endereço interno'), { code: 'EPRIVATE' }));
    return options.all ? done(null, list) : done(null, list[0].address, list[0].family);
  });
}
/** Não segue redirecionamentos e lê no máximo 3 MB. Devolve { status, headers, body } ou { error }. */
function visit(url, timeout = 8000) {
  return new Promise((resolve) => {
    const target = new URL(url), client = target.protocol === 'https:' ? https : http;
    if (net.isIP(target.hostname.replace(/^\[|\]$/g, '')) && !env('LKS_SITES_RESOLVE')) return resolve({ error: 'EPRIVATE' });
    const req = client.get(url, { lookup, agent: false, timeout, headers: { 'User-Agent': 'LKS-Verificador/1.0', 'Cache-Control': 'no-cache' } }, (res) => {
      const parts = [];
      let size = 0;
      res.on('data', (c) => { size += c.length; if (size > 3e6) { req.destroy(); resolve({ error: 'TOO_BIG' }); } else parts.push(c); });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(parts) }));
    });
    const limit = setTimeout(() => { req.destroy(); resolve({ error: 'TIMEOUT' }); }, timeout + 2000);
    req.on('timeout', () => { req.destroy(); resolve({ error: 'TIMEOUT' }); });
    req.on('error', (e) => resolve({ error: e.code || 'ERROR' }));
    req.on('close', () => clearTimeout(limit));
    return undefined;
  });
}
module.exports = { visit, isPublic };
