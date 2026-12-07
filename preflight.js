'use strict';

const RedirectQA = (() => {
  const sample = [
    'Redirect from,Redirect to',
    '/old-lamp,/lighting',
    '/lighting,/collections/lighting',
    '/uk-sale,/sale',
    '/sale,/uk-sale',
    '/old-rug,/products/rug',
    '/old-rug,/collections/rugs',
    '/old-mug,/products/mug',
    '/old-mug,/products/mug',
    '/linen,/collections/linen'
  ].join('\r\n');

  // CSV record numbers include the header and blank records, not embedded line breaks.
  function records(input, separator = ',') {
    if (input.length > 2 * 1024 * 1024) throw Error('Please split this file into smaller batches (2 MiB maximum).');
    const s = input.replace(/^\uFEFF/, '');
    const rows = [];
    let fields = [], v = '', quoted = false, closed = false;
    const bad = () => Error('Malformed CSV quoting in record ' + (rows.length + 1) + '.');
    const field = () => {
      fields.push(v); v = ''; closed = false;
      if (fields.length > 64) throw Error('Too many columns. Please provide the redirects table only.');
    };
    const record = () => {
      field(); rows.push(fields); fields = [];
      if (rows.length > 10001) throw Error('Please use at most 10,000 data records per file.');
    };
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (quoted) {
        if (ch !== '"') v += ch;
        else if (s[i + 1] === '"') { v += '"'; i++; }
        else { quoted = false; closed = true; }
      } else if (ch === separator) field();
      else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && s[i + 1] === '\n') i++;
        record();
      } else if (ch === '"' && !v && !closed) quoted = true;
      else if (ch === '"' || closed) throw bad();
      else v += ch;
    }
    if (quoted) throw bad();
    if (fields.length || v || closed) record();
    return rows;
  }

  // Conservative graph: only literal, unambiguous paths get linked to one another.
  const local = s => s.startsWith('/') && !s.startsWith('//') && !/[\s\\?#\x00-\x1f\x7f]/u.test(s);
  // A format hint, never an importer: plugin matching rules are not equivalent to Shopify paths.
  function resemblesSeoPress(input) {
    const first = input.match(/^[^\r\n]{1,8192}(?=\r|\n|$)/u);
    if (!first) return false;
    for (const separator of [';', ',']) {
      let row;
      try { [row] = records(first[0], separator); } catch { continue; }
      if (!row || row.length !== 9) continue;
      const [source, target, code, active, query, , , regex, audience] = row;
      if (source && /^(?:https?:\/\/|$)/i.test(target) && /^(301|302|307|410|451)$/.test(code)
          && ['', 'yes'].includes(active) && ['exact_match', 'without_param', 'with_ignored_param'].includes(query)
          && ['', 'yes'].includes(regex) && ['both', 'only_logged_in', 'only_not_logged_in'].includes(audience)) return true;
    }
    return false;
  }
  function check(input) {
    if (input.length <= 2 * 1024 * 1024 && resemblesSeoPress(input)) {
      throw Error('This looks like a SEOPress rules file, not a Shopify redirect map. Do not just rename the first two columns: status, login, query and regex rules can change the result. See “Moving from SEOPress?” below.');
    }
    const [header = [], ...body] = records(input);
    const cols = header.map(c => c.trim().toLowerCase());
    const at = name => {
      const i = cols.indexOf(name);
      if (i < 0 || cols.lastIndexOf(name) !== i)
        throw Error('Expected one “Redirect from” and one “Redirect to” column in the first record.');
      return i;
    };
    const a = at('redirect from'), b = at('redirect to');
    const issues = [], groups = new Map(), excluded = new Set();
    let count = 0;
    const add = (r, level, rule, detail) => issues.push({ ...r, level, rule, detail });
    body.forEach((cells, i) => {
      if (cells.length === 1 && !cells[0].trim()) return;
      count++;
      const r = { record: i + 2, from: cells[a] || '', to: cells[b] || '' };
      if (cells.length !== header.length || !r.from || !r.to) {
        add(r, 'Error', 'Incomplete record', 'Match the header column count and fill both URL cells.');
        excluded.add(r.from); return;
      }
      if (!local(r.from)) {
        add(r, 'Review', 'Source outside scope', 'Graph checks need a store-relative source path without spaces, query or fragment.'); return;
      }
      if (!groups.has(r.from)) groups.set(r.from, new Map());
      const targets = groups.get(r.from);
      if (!targets.has(r.to)) targets.set(r.to, []);
      targets.get(r.to).push(r);
      if (!local(r.to))
        add(r, 'Review', 'Destination outside scope', 'Check this value manually. Absolute URLs, queries and fragments are not followed.');
    });
    if (!count) throw Error('The CSV contains a header but no redirect records.');
    const edges = new Map();
    for (const [src, targets] of groups) {
      for (const [dst, rows] of targets) {
        if (targets.size > 1)
          for (const r of rows) add(r, 'Error', 'Conflicting targets', 'Choose one destination for this source.');
        for (const r of rows.slice(1)) add(r, 'Review', 'Duplicate pair', 'Same pair as record ' + rows[0].record + '; keep only one.');
        if (targets.size === 1 && !excluded.has(src) && local(dst)) edges.set(src, rows[0]);
      }
    }
    const done = new Set(), cycles = new Set();
    for (const src of edges.keys()) {
      const seen = new Set();
      let p = src;
      while (edges.has(p) && !done.has(p) && !seen.has(p)) {
        seen.add(p); p = edges.get(p).to;
      }
      if (seen.has(p)) {
        let n = p;
        do { cycles.add(n); n = edges.get(n).to; } while (n !== p);
      }
      for (const n of seen) done.add(n);
    }
    for (const [src, r] of edges) {
      if (cycles.has(src)) add(r, 'Error', src === r.to ? 'Self redirect' : 'Redirect loop', 'This path leads back to itself. Point it at the intended final page.');
      else if (groups.has(r.to)) add(r, 'Review', 'Another hop', 'Destination is also listed as a source. Verify the final page before shortening this chain.');
    }
    issues.sort((x, y) => (x.level === 'Review') - (y.level === 'Review') || x.record - y.record);
    return { count, issues };
  }

  function report(issues) {
    const keys = ['level', 'rule', 'record', 'from', 'to', 'detail'];
    const quote = x => {
      let s = String(x);
      if (/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/u.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    };
    return '\uFEFF' + [keys, ...issues.map(r => keys.map(k => r[k]))].map(r => r.map(quote).join(',')).join('\r\n');
  }
  return { check, sample, report };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = RedirectQA;
