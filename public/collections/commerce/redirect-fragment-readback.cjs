'use strict';
const {createServer} = require('node:http');

// Fictional loopback-only fixture. It does not fetch URLs or change a site.
const routes = new Map([
  ['/inherit', '/help'],
  ['/replace', '/help#delivery'],
  ['/clear', '/help#'],
]);
const server = createServer((req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.writeHead(405, {Allow: 'GET'}).end();
    return;
  }
  if (routes.has(req.url)) {
    res.writeHead(301, {Location: routes.get(req.url)}).end();
    return;
  }
  if (req.url === '/help') {
    res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'});
    res.end('<!doctype html><html lang="en"><meta charset="utf-8"><title>Fictional help</title><h1>Help</h1><h2 id="shipping">Shipping</h2><h2 id="delivery">Delivery</h2></html>');
    return;
  }
  res.writeHead(404).end('Not part of the fixture.');
});
server.listen(0, '127.0.0.1', () => {
  const origin = 'http://127.0.0.1:' + server.address().port;
  console.log(origin);
  for (const suffix of ['/inherit#shipping', '/replace#shipping', '/clear#shipping', '/inherit#packing'])
    console.log(origin + suffix);
});
