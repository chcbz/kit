const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(__dirname + '/analytics.js', 'utf8');
function boot({ url = '/', saved = null, navigator = {}, unavailable = false } = {}) {
  const scripts = [];
  const location = new URL(url, 'https://kit.chcbz.net');
  const window = {};
  const document = {
    createElement: () => ({}),
    head: { appendChild: script => scripts.push(script) }
  };
  vm.runInNewContext(source, { window, document, location, navigator, localStorage: {
    getItem: key => {
      assert.equal(key, 'kit-portal-analytics-v1');
      if (unavailable) throw new Error('Access denied');
      return saved;
    }
  } });
  return { scripts, window };
}
test('loads once by default on both portals with ad consent denied', () => {
  for (const url of ['/', '/zh/']) {
    const a = boot({ url });
    assert.equal(a.scripts.length, 1);
    assert.equal(a.scripts[0].src, 'https://www.googletagmanager.com/gtm.js?id=GTM-MQD5K43L');
    const [command, mode, settings] = a.window.dataLayer[0];
    assert.equal(command, 'consent');
    assert.equal(mode, 'default');
    assert.equal(settings.ad_storage, 'denied');
    assert.equal(settings.ad_user_data, 'denied');
    assert.equal(settings.ad_personalization, 'denied');
    assert.equal(a.window.dataLayer[1].event, 'gtm.js');
  }
});
test('preserves explicit opt-out and does not override unavailable preferences', () => {
  assert.equal(boot({ saved: 'deny' }).scripts.length, 0);
  assert.equal(boot({ unavailable: true }).scripts.length, 0);
  assert.equal(boot({ saved: 'allow' }).scripts.length, 1);
});
test('never loads on other routes, arbitrary query/fragment, or browser opt-out', () => {
  for (const config of [{url:'/inquire/'},{url:'/redirect-desk/'},{url:'/?x=private'},
    {url:'/?gtm_debug=1730000000000&x=private'},{url:'/?gtm_debug=private'},
    {url:'/?gtm_debug=1730000000000#arbitrary'},{url:'/inquire/?gtm_debug=1730000000000'},
    {url:'/#arbitrary'},{navigator:{globalPrivacyControl:true}},{navigator:{doNotTrack:'1'}}]) {
    const a = boot({ ...config, saved: 'allow' });
    assert.equal(a.scripts.length, 0);
  }
});
test('the standard Tag Assistant URL works by default and respects browser opt-out', () => {
  const url = '/?gtm_debug=1730000000000';
  assert.equal(boot({ url }).scripts.length, 1);
  assert.equal(boot({ url, navigator: { globalPrivacyControl: true } }).scripts.length, 0);
});
test('known public directory bookmarks load, but arbitrary and lookalike fragments do not', () => {
  for (const page of ['/', '/zh/']) {
    for (const fragment of ['#commerce-tools', '#print-tools', '#media-tools']) {
      assert.equal(boot({ url: page + fragment }).scripts.length, 1);
      assert.equal(boot({ url: page + fragment, saved: 'deny' }).scripts.length, 0);
      assert.equal(boot({ url: page + fragment + '-private' }).scripts.length, 0);
    }
  }
});

test('ToolIndex is scoped to the loca worksheet and never relays the referring URL', () => {
  const loca = 'opentype-loca-glyph-byte-span-review', other = 'woff2-header-length-readback';
  const site = 'https://kit.chcbz.net', label = 'toolindex_origin';
  const source = fs.readFileSync(__dirname + '/tool-analytics-v1.js', 'utf8');
  const relay = fs.readFileSync(__dirname + '/tool-analytics-frame-v1.js', 'utf8');
  function visit({ id = loca, ref = 'https://toolindex.org', suffix = '', navigator = {}, saved = null } = {}) {
    let load, run;
    const messages = [];
    const page = { dataset: { kitId: id }, append() { load(); run(); },
      addEventListener(name, fn) { if (name === 'kit:real-tool-run') run = fn; } };
    const document = { referrer: ref + '/private?name=secret.ttf', querySelector: () => page,
      createElement: () => ({ setAttribute() {}, addEventListener(name, fn) { load = fn; },
        contentWindow: { postMessage(data) { messages.push(Array.from(data)); } } }) };
    vm.runInNewContext(source, { URL, document, navigator, localStorage: { getItem: () => saved },
      location: new URL(site + '/tools/' + id + '/' + suffix) });
    return messages;
  }
  function receive(messages) {
    let handler;
    const window = { parent: {}, addEventListener(name, fn) { handler = fn; } };
    vm.runInNewContext(relay, { window, document: { createElement: () => ({}), head: { append() {} } } });
    for (const data of messages) handler({ origin: site, source: window.parent, data });
    return Array.from(window.dataLayer || [], row => Array.from(row));
  }
  const messages = visit();
  assert.deepEqual(messages, ['page_view', 'kit_tool_run'].map(kind => ['kit-ga-v1', loca, kind, label]));
  const entries = receive(messages);
  assert.equal(entries.find(row => row[0] === 'config')[2].campaign_source, label);
  assert.deepEqual(entries.filter(row => row[0] === 'event').map(row => row[2].kit_entry), [label, label]);
  assert.doesNotMatch(JSON.stringify(entries), /toolindex\.org|private|secret\.ttf/);
  assert.deepEqual(receive([['kit-ga-v1', other, 'page_view', label]]), []);
  for (const opts of [{ id: other }, { ref: 'https://toolindex.org.invalid' }, { ref: 'http://toolindex.org' }]) {
    assert.equal(visit(opts)[0].length, 3);
  }
  for (const opts of [{ suffix: '?private=1' }, { saved: 'deny' }, { navigator: { doNotTrack: '1' } },
    { navigator: { globalPrivacyControl: true } }]) assert.deepEqual(visit(opts), []);
});

test('CSV, PCB and COPY examples admit exact anchors only and discard the fragment', () => {
  const code = new vm.Script(fs.readFileSync(__dirname + '/tool-analytics-v1.js', 'utf8'));
  function open(id, suffix, navigator = {}, saved = null) {
    const messages = [];
    let load;
    const page = {dataset:{kitId:id},append(){load();},addEventListener(){}};
    const document = {referrer:'',querySelector:()=>page,createElement:()=>({
      setAttribute(){},addEventListener(_,fn){load=fn;},contentWindow:{postMessage(data){messages.push(Array.from(data));}}
    })};
    code.runInNewContext({URL,document,navigator,localStorage:{getItem:()=>saved},
      location:new URL('https://kit.chcbz.net/tools/'+id+'/'+suffix)});
    return messages;
  }
  for (const [id, anchors] of [
    ['csv-record-physical-line-locator',['go-quote-column']],
    ['pcb-bom-placement-designator-check',['jlcpcb-cpl','kibot-scope','literal-designators','grouped-refs','native-bom','case-only']],
    ['postgres-copy-csv-default-marker-review',['copy-default-reproduce','unexpected-default-marker']]
  ]) for (const name of anchors) {
    const hash='#'+name;
    assert.deepEqual(open(id,hash),[['kit-ga-v1',id,'page_view']]);
    for(const suffix of [hash+'-extra','?private=1'+hash,hash+'?secret'])assert.deepEqual(open(id,suffix),[]);
    assert.deepEqual(open('woff2-header-length-readback',hash),[]);
    assert.deepEqual(open(id,hash,{},'deny'),[]);
    assert.deepEqual(open(id,hash,{doNotTrack:'1'}),[]);
    assert.deepEqual(open(id,hash,{globalPrivacyControl:true}),[]);
  }
});
