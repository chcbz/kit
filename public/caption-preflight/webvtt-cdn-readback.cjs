'use strict';

// Run with Node.js 18+. Serves fictional captions only, on loopback.
const http = require('node:http');
const host = '127.0.0.1';
const captions = 'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nWelcome!\n';
let pageOrigin;

function reply(response, type, text, status = 200) {
  response.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  response.end(text);
}
function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, host, () => resolve('http://' + host + ':' + server.address().port));
  });
}

const cdn = http.createServer((request, response) => {
  if (request.method === 'GET' && ['/allowed.vtt', '/denied.vtt'].includes(request.url)) {
    if (request.url === '/allowed.vtt' && pageOrigin) response.setHeader('Access-Control-Allow-Origin', pageOrigin);
    reply(response, 'text/vtt; charset=utf-8', captions);
  } else reply(response, 'text/plain; charset=utf-8', 'Not found', 404);
});

async function main() {
  const cdnOrigin = await listen(cdn);
  const app = http.createServer((request, response) => {
    if (request.method === 'GET' && request.url === '/baseline.vtt') {
      return reply(response, 'text/vtt; charset=utf-8', captions);
    }
    if (request.method !== 'GET' || request.url !== '/') {
      return reply(response, 'text/plain; charset=utf-8', 'Not found', 404);
    }
    reply(response, 'text/html; charset=utf-8', `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>WebVTT native track load check</title>
<h1>Same caption bytes, three track requests</h1>
<p>No video plays. This checks track loading and parsed cue count only.</p>
<ul>
<li>Same origin: <output id="baseline" aria-live="polite">Pending</output></li>
<li>Other origin, allowed: <output id="allowed" aria-live="polite">Pending</output></li>
<li>Other origin, missing CORS header: <output id="denied" aria-live="polite">Pending</output></li>
</ul>
<script>
const cases = [
  ['baseline', '/baseline.vtt', false],
  ['allowed', '${cdnOrigin}/allowed.vtt', true],
  ['denied', '${cdnOrigin}/denied.vtt', true],
];
for (const [id, src, crossOrigin] of cases) {
  const video = document.createElement('video');
  video.hidden = true;
  if (crossOrigin) video.crossOrigin = 'anonymous';
  const track = document.createElement('track');
  track.kind = 'captions';
  track.srclang = 'en';
  const output = document.getElementById(id);
  track.addEventListener('load', () => {
    output.textContent = 'Loaded: ' + track.track.cues.length + ' cue(s)';
  });
  track.addEventListener('error', () => { output.textContent = 'Track load error'; });
  track.src = src;
  video.append(track);
  document.body.append(video);
  track.track.mode = 'hidden';
}
</script>`);
  });
  try {
    pageOrigin = await listen(app);
  } catch (error) {
    cdn.close();
    throw error;
  }
  console.log('Open ' + pageOrigin + '/ in your browser. Press Ctrl+C to stop.');
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
