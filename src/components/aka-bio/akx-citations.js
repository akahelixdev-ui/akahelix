/* AKAHELIX founder page: citation counts that update by themselves.
   1. The numbers printed in the HTML are the saved figures. They stay if every service is down.
   2. Once a day per visitor, the script asks OpenAlex for today's counts, matched by DOI.
      If OpenAlex does not answer, it asks Crossref. The page always names the source it used.
   3. It reads Dr. Azad's public ORCID record. A journal article added there with a DOI that
      is not on the page yet is shown under "New papers". It never searches by name, because other
      researchers have the same name.
   Google Scholar has no public data service, so its figures are fixed and carry their date.
   No key, no cookies, no libraries. */
(function () {
  'use strict';
  var ORCID = '0000-0002-9236-9598';
  var IGNORE = ['10.21203/rs.3.rs-39199/v2'];           // preprint of a paper already on the page
  var CACHE = 'akx-citations-v1', DAY = 864e5, NEW_SINCE = 2025;

  function norm(d) { return String(d || '').trim().toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, ''); }
  function getJSON(url) {
    var c = new AbortController(), t = setTimeout(function () { c.abort(); }, 8000);
    return fetch(url, { signal: c.signal, headers: { Accept: 'application/json' }, credentials: 'omit' })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .finally(function () { clearTimeout(t); });
  }
  function fromOpenAlex(dois) {
    return getJSON('https://api.openalex.org/works?per-page=100&select=doi,cited_by_count,citation_normalized_percentile&filter=doi:' +
      dois.map(encodeURIComponent).join('|')).then(function (j) {
      var n = {}, top = {};
      j.results.forEach(function (w) {
        var d = norm(w.doi); n[d] = Math.max(n[d] || 0, w.cited_by_count);
        if (w.citation_normalized_percentile && w.citation_normalized_percentile.is_in_top_10_percent) top[d] = 1;
      });
      return { source: 'OpenAlex', n: n, top: top };
    });
  }
  function fromCrossref(dois) {
    return getJSON('https://api.crossref.org/works?rows=100&select=DOI,is-referenced-by-count&filter=' +
      dois.map(function (d) { return 'doi:' + encodeURIComponent(d); }).join(',')).then(function (j) {
      var n = {};
      j.message.items.forEach(function (w) { n[norm(w.DOI)] = w['is-referenced-by-count']; });
      return { source: 'Crossref', n: n, top: null };
    });
  }
  function newPapers(known) {
    return getJSON('https://pub.orcid.org/v3.0/' + ORCID + '/works').then(function (j) {
      var out = [];
      j.group.forEach(function (g) {
        var w = g['work-summary'][0], y = +((w['publication-date'] || {}).year || {}).value;
        var id = ((w['external-ids'] || {})['external-id'] || []).filter(function (e) {
          return e['external-id-type'] === 'doi' && e['external-id-relationship'] === 'self'; })[0];
        var d = id && norm(id['external-id-value']);
        if (!d || w.type !== 'journal-article' || !(y >= NEW_SINCE) || known.indexOf(d) > -1 || IGNORE.indexOf(d) > -1) return;
        out.push({ doi: d, year: y, title: w.title.title.value, journal: (w['journal-title'] || {}).value || '' });
      });
      return out;
    }).catch(function () { return []; });
  }
  function hIndex(list) {
    var h = 0; list.slice().sort(function (a, b) { return b - a; }).forEach(function (c, i) { if (c > i) h = i + 1; }); return h;
  }
  function load(known) {
    try { var c = JSON.parse(localStorage.getItem(CACHE)); if (c && Date.now() - c.time < DAY && c.key === known.join()) return Promise.resolve(c); } catch (e) {}
    return newPapers(known).then(function (extra) {
      var all = known.concat(extra.map(function (p) { return p.doi; }));
      return fromOpenAlex(all).catch(function () { return fromCrossref(all); }).then(function (r) {
        // a reply that holds too few of the papers is treated as a failure
        if (Object.keys(r.n).length < known.length * 0.8) throw new Error('incomplete');
        r.extra = extra; r.time = Date.now(); r.key = known.join();
        try { localStorage.setItem(CACHE, JSON.stringify(r)); } catch (e) {}
        return r;
      });
    });
  }
  function run(root) {
    root = root || document;
    // a paper can stand in two tables (career page and research page): count it once
    function once(list) { var seen = {}; return list.filter(function (r) { var d = norm(r.getAttribute('data-doi')); return seen[d] ? false : (seen[d] = true); }); }
    var rows = once([].slice.call(root.querySelectorAll('tr[data-doi]')));
    if (!rows.length || !window.fetch || !window.AbortController) return Promise.resolve(false);
    var known = rows.map(function (r) { return norm(r.getAttribute('data-doi')); });
    return load(known).then(function (r) {
      var fmt = function (n) { return n.toLocaleString('en-US'); };
      var date = new Date(r.time).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
      var count = function (row) { var d = norm(row.getAttribute('data-doi')), v = r.n[d]; return v == null ? null : v; };
      // If one paper is missing in the reply, keep every saved figure in that group: never mix sources in one total.
      function total(scope) {
        var list = once([].slice.call(scope.querySelectorAll('tr[data-doi]'))).map(count);
        return list.indexOf(null) > -1 ? null : list;
      }
      function put(el, sel, text) { [].forEach.call(el.querySelectorAll(sel), function (x) { x.textContent = text; }); }
      [].forEach.call(root.querySelectorAll('[data-akx-group]'), function (box) {
        var list = total(box); if (!list) return;
        [].forEach.call(box.querySelectorAll('tr[data-doi]'), function (row) { put(row, '[data-akx-n]', fmt(count(row))); });
        put(box, '[data-akx-total]', fmt(list.reduce(function (a, b) { return a + b; }, 0)));
        put(box, '[data-akx-source]', r.source); put(box, '[data-akx-date]', date);
        // short totals in the career table
        [].forEach.call(root.querySelectorAll('[data-akx-short="' + box.getAttribute('data-akx-group') + '"]'), function (x) {
          x.textContent = fmt(list.reduce(function (a, b) { return a + b; }, 0)); });
      });
      var sum = root.querySelector('[data-akx-summary]'), all = total(root);
      if (sum && all) {
        var ex = r.extra.map(function (p) { return r.n[p.doi] || 0; }), every = all.concat(ex);
        put(sum, '[data-akx-all]', fmt(every.reduce(function (a, b) { return a + b; }, 0)));
        put(sum, '[data-akx-papers]', every.length); put(sum, '[data-akx-h]', hIndex(every));
        put(sum, '[data-akx-source]', r.source); put(sum, '[data-akx-date]', date);
        var t = sum.querySelector('[data-akx-top]');
        if (t && r.top) t.textContent = Object.keys(r.top).length;
        else if (t) t.closest('[data-akx-top-box]').hidden = true;   // Crossref has no such measure
        var box = root.querySelector('[data-akx-new]');
        if (box && r.extra.length) {
          var ul = box.querySelector('ul'); ul.textContent = '';
          r.extra.forEach(function (p) {
            var li = document.createElement('li'), a = document.createElement('a');
            a.href = 'https://doi.org/' + encodeURI(p.doi); a.textContent = p.title; a.target = '_blank'; a.rel = 'noopener';
            li.appendChild(a); li.appendChild(document.createTextNode(' ' + [p.journal, p.year].filter(Boolean).join(', ') + '. Cited ' + fmt(r.n[p.doi] || 0) + ' times.'));
            ul.appendChild(li);
          });
          box.hidden = false;
        }
      }
      return r.source;
    }).catch(function () { return false; });   // saved figures stay on the page
  }
  window.AKXCitations = { run: run };
  if (!window.AKX_MANUAL) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { run(); }); else run();
  }
})();
