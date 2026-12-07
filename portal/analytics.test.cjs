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
