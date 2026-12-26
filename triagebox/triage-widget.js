/*! TriageBox — a 30-second "What's going on?" triage widget for home-service sites.
 *  One script tag, no dependencies, no cookies. Config via script attributes:
 *    <script src="triage-widget.js"
 *            data-business="Groundwork Plumbing"
 *            data-phone="+15035550164"      (shown as call/text link)
 *            data-sms="+15035550164"        (lead is sent via the visitor's SMS app)
 *            data-webhook="https://…"       (optional: POST JSON lead instead)
 *            data-accent="#0d5c63"
 *            data-mode="floating|inline"     (default floating button bottom-right)
 *            data-mount="#selector"          (inline only)
 *            data-rules='[{"k":["…"],"t":"…","b":"…","f":"…"}]'  (optional custom rules)
 *  Nothing is sent anywhere unless data-webhook or data-sms is set.
 */
(function () {
  var S = document.currentScript || (function () { var a = document.querySelectorAll('script[src*="triage-widget"]'); return a[a.length - 1]; })();
  if (!S) return;
  if (window.__triageboxLoaded) return; window.__triageboxLoaded = true;

  var CFG = {
    business: S.getAttribute('data-business') || 'our team',
    phone: S.getAttribute('data-phone') || '',
    sms: S.getAttribute('data-sms') || '',
    webhook: S.getAttribute('data-webhook') || '',
    accent: S.getAttribute('data-accent') || '#0d5c63',
    accent2: S.getAttribute('data-accent2') || '#b05a2b',
    mode: (S.getAttribute('data-mode') || 'floating').toLowerCase(),
    mount: S.getAttribute('data-mount') || '',
    demo: S.getAttribute('data-demo') === '1'
  };

  var DEFAULT_RULES = [
    { k: ['no hot', 'hot water', 'water heater', 'tankless', 'water tank'],
      t: 'No hot water / water heater',
      b: 'Most often a failed element, thermostat, gas valve, or a 10+ year-old tank at the end of its life. A technician can usually tell you in a 20-minute visit whether it is a repair or a replacement — and give you both prices in writing before anything is touched.',
      f: 'Diagnostic visit — credited to the repair if you proceed' },
    { k: ['leak', 'wet spot', 'drip', 'slab', 'water stain'],
      t: 'Leak / water where it should not be',
      b: 'Shut the main if it is actively running. A leak visit finds the source — under-sink, supply line, or slab — and gives you a flat price before any wall or floor is opened.',
      f: 'Leak visit from $249' },
    { k: ['drain', 'slow', 'clog', 'sewer', 'smell', 'backup'],
      t: 'Drain / sewer',
      b: 'One slow drain is usually a local clog; several slow drains at once points to the main line. We clear it and, if it keeps coming back, run a camera before recommending anything bigger.',
      f: 'Drain clearing from $189' },
    { k: ['toilet', 'running', 'flush', 'flapper'],
      t: 'Toilet',
      b: 'A running toilet is usually a flapper or fill valve — a small repair, not a replacement. If the porcelain is cracked, we quote a new one flat.',
      f: 'Toilet repair from $145' },
    { k: ['faucet', 'sink', 'disposal', 'shower', 'tub', 'fixture'],
      t: 'Fixture / faucet',
      b: 'Supply the fixture yourself and most swaps are a couple of hours — flat price, old parts hauled away.',
      f: 'Fixture installation from $245' },
    { k: ['repipe', 'old pipe', 'galvan', 'polybutylene', 'poly pipe'],
      t: 'Repipe question',
      b: 'Older homes often have galvanized steel (rusting from inside) or polybutylene (known to fail at fittings). A free assessment gives you a written scope and price for a full repipe — and tells you if you actually need one.',
      f: 'Assessment free with a repair' }
  ];
  var RULES = DEFAULT_RULES;
  try { var custom = S.getAttribute('data-rules'); if (custom) { var parsed = JSON.parse(custom); if (Array.isArray(parsed) && parsed.length) RULES = parsed; } } catch (e) {}

  function pick(q) {
    q = (q || '').toLowerCase();
    for (var i = 0; i < RULES.length; i++) {
      var r = RULES[i], ks = r.k || [];
      for (var j = 0; j < ks.length; j++) if (q.indexOf(String(ks[j]).toLowerCase()) >= 0) return r;
    }
    return { t: 'Not sure yet',
      b: 'That is fine — describe it when you call or text and we will ask three questions and tell you who you need. Most jobs get a same-day or next-day slot.',
      f: 'Diagnostic visit', general: true };
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // ---------- styles (injected once) ----------
  var CSS = ''
    + '.tbw-root{font-family:"Inter","Segoe UI",system-ui,-apple-system,Arial,sans-serif;color:#1b262c;line-height:1.5;box-sizing:border-box}'
    + '.tbw-root *{box-sizing:border-box}'
    + '.tbw-fab{position:fixed;right:18px;bottom:18px;z-index:2147483000;border:0;background:var(--tbw-accent);color:#fff;font:inherit;font-weight:700;font-size:14px;padding:12px 16px;border-radius:999px;box-shadow:0 8px 24px rgba(0,0,0,.22);cursor:pointer;display:flex;align-items:center;gap:8px}'
    + '.tbw-fab:hover{filter:brightness(1.08)}'
    + '.tbw-panel{position:fixed;right:18px;bottom:70px;z-index:2147483000;width:360px;max-width:calc(100vw - 24px);max-height:calc(100vh - 100px);overflow:auto;background:#fffdf8;border:1px solid #e3dccf;border-radius:16px;box-shadow:0 18px 44px rgba(0,0,0,.22);padding:16px;font-size:13.5px}'
    + '.tbw-panel.tbw-inline{position:static;width:auto;max-height:none;box-shadow:0 10px 26px rgba(27,38,44,.08);margin:0}'
    + '.tbw-panel h3{font-family:Georgia,serif;font-size:20px;margin:0 0 2px;font-weight:600;color:#1b262c}'
    + '.tbw-s{font-size:12px;color:#5d6c73;margin:0 0 10px}'
    + '.tbw-ta{width:100%;min-height:64px;border:1px solid #d7cfbf;border-radius:10px;padding:8px 10px;font:inherit;font-size:13px;background:#fff;resize:vertical}'
    + '.tbw-chips{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}'
    + '.tbw-chips button{border:1px solid #d7cfbf;background:#fffef9;border-radius:999px;padding:4px 9px;font:inherit;font-size:11.5px;cursor:pointer}'
    + '.tbw-chips button:hover{border-color:var(--tbw-accent);color:var(--tbw-accent)}'
    + '.tbw-go{width:100%;border:0;border-radius:10px;background:var(--tbw-accent);color:#fff;font:inherit;font-weight:700;font-size:13.5px;padding:10px 12px;cursor:pointer;margin-top:4px}'
    + '.tbw-go:hover{filter:brightness(1.08)}'
    + '.tbw-out{display:none;border-top:1px dashed #e3dccf;margin-top:12px;padding-top:10px}'
    + '.tbw-out .tbw-t{font-weight:800;margin-bottom:3px}'
    + '.tbw-fee{display:inline-block;margin-top:7px;background:#e9f0e8;border:1px solid #cfe0d0;border-radius:8px;padding:4px 8px;font-weight:800;font-size:12px}'
    + '.tbw-lead{display:none;margin-top:10px}'
    + '.tbw-lead input{width:100%;border:1px solid #d7cfbf;border-radius:8px;padding:7px 9px;font:inherit;font-size:13px;margin-bottom:6px;background:#fff}'
    + '.tbw-lead button{border:0;border-radius:8px;background:var(--tbw-accent2);color:#fff;font:inherit;font-weight:700;font-size:13px;padding:9px 12px;cursor:pointer;width:100%}'
    + '.tbw-mini{font-size:11px;color:#5d6c73;margin-top:6px}'
    + '.tbw-x{margin-left:auto;background:none;border:0;font-size:18px;line-height:1;color:#5d6c73;cursor:pointer}'
    + '.tbw-head{display:flex;align-items:flex-start;gap:8px}'
    + '@media(max-width:480px){.tbw-panel{right:8px;left:8px;bottom:64px;width:auto}.tbw-fab{right:10px;bottom:10px}}';

  function injectCSS() {
    if (document.getElementById('tbw-css')) return;
    var st = document.createElement('style'); st.id = 'tbw-css'; st.textContent = CSS; document.head.appendChild(st);
  }

  function panelHTML() {
    return ''
      + '<div class="tbw-head"><div><h3>What&rsquo;s going on?</h3>'
      + '<p class="tbw-s">Type it in your own words &mdash; we&rsquo;ll tell you what it likely is, who you need, and the next step.</p></div>'
      + '<button class="tbw-x" type="button" aria-label="Close">&times;</button></div>'
      + '<textarea class="tbw-ta" placeholder="e.g. No hot water this morning and the tank is 11 years old."></textarea>'
      + '<div class="tbw-chips">'
      + '<button type="button" data-t="No hot water">No hot water</button>'
      + '<button type="button" data-t="Water heater leaking">Water heater leaking</button>'
      + '<button type="button" data-t="Slow drain">Slow drain</button>'
      + '<button type="button" data-t="Toilet running">Toilet running</button>'
      + '<button type="button" data-t="Leak under the sink">Leak under sink</button>'
      + '<button type="button" data-t="Old pipes, repipe question">Repipe</button>'
      + '</div>'
      + '<button class="tbw-go" type="button">Get my answer</button>'
      + '<div class="tbw-out"></div>'
      + '<div class="tbw-lead">'
      +   '<input class="tbw-name" type="text" placeholder="Your name" autocomplete="name">'
      +   '<input class="tbw-ph" type="tel" placeholder="Phone (so ' + esc(CFG.business) + ' can call/text back)" autocomplete="tel">'
      +   '<button type="button" class="tbw-send">Send to ' + esc(CFG.business) + '</button>'
      +   '<div class="tbw-mini">We only use this to reply about this request.</div>'
      + '</div>';
  }

  function wire(root) {
    var ta = root.querySelector('.tbw-ta'), out = root.querySelector('.tbw-out'), lead = root.querySelector('.tbw-lead');
    var chips = root.querySelector('.tbw-chips'), go = root.querySelector('.tbw-go');
    function run(q) {
      if (!q || !q.trim()) { ta.focus(); return; }
      var r = pick(q);
      out.style.display = 'block';
      out.innerHTML = '<div class="tbw-t">' + esc(r.t) + '</div><div>' + esc(r.b) + '</div>'
        + '<div class="tbw-fee">' + esc(r.f || '') + '</div>'
        + (CFG.phone ? '<div style="margin-top:8px"><a href="tel:' + esc(CFG.phone) + '" style="font-weight:700;color:var(--tbw-accent)">Call ' + esc(CFG.phone) + '</a></div>' : '');
      lead.style.display = 'block';
      root.querySelector('.tbw-send').dataset.q = q;
    }
    go.addEventListener('click', function () { run(ta.value); });
    chips.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; ta.value = b.getAttribute('data-t'); run(ta.value); });
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) run(ta.value); });
    var x = root.querySelector('.tbw-x'); if (x) x.addEventListener('click', function () { root.style.display = 'none'; });
    root.querySelector('.tbw-send').addEventListener('click', function () {
      var btn = this, nm = root.querySelector('.tbw-name').value.trim(), ph = root.querySelector('.tbw-ph').value.trim();
      var text = 'TriageBox lead for ' + CFG.business + ': "' + (btn.dataset.q || ta.value) + '"'
        + ' — from ' + (nm || 'website visitor') + (ph ? ' (' + ph + ')' : '');
      if (CFG.webhook) {
        try { fetch(CFG.webhook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ business: CFG.business, question: btn.dataset.q || ta.value, name: nm, phone: ph }) }); } catch (e) {}
        lead.innerHTML = '<div class="tbw-mini" style="font-size:13px;color:#1f6b4a"><b>Sent.</b> ' + esc(CFG.business) + ' will be in touch.</div>';
      } else if (CFG.sms) {
        window.location.href = 'sms:' + CFG.sms.replace(/[^+\d]/g, '') + '?&body=' + encodeURIComponent(text);
        lead.innerHTML = '<div class="tbw-mini" style="font-size:13px;color:#1f6b4a"><b>Opening your messages…</b> press send and ' + esc(CFG.business) + ' gets it instantly.</div>';
      } else {
        lead.innerHTML = '<div class="tbw-mini" style="font-size:12.5px;color:#1f6b4a"><b>Demo only</b> — nothing was sent. In the live version this posts the lead to ' + esc(CFG.business) + '. (Open this page from a real install with <code>data-webhook</code> or <code>data-sms</code>.)</div>';
      }
    });
  }

  function build(container) {
    injectCSS();
    var root = document.createElement('div');
    root.className = 'tbw-root';
    root.style.setProperty('--tbw-accent', CFG.accent);
    root.style.setProperty('--tbw-accent2', CFG.accent2);
    if (CFG.mode === 'inline') {
      var p = document.createElement('div'); p.className = 'tbw-panel tbw-inline'; p.innerHTML = panelHTML();
      var x = p.querySelector('.tbw-x'); if (x) x.style.display = 'none';
      root.appendChild(p); (container || document.getElementById('triagebox')).appendChild(root); wire(p); return;
    }
    // floating
    var fab = document.createElement('button'); fab.type = 'button'; fab.className = 'tbw-fab'; fab.setAttribute('aria-label', 'What is going on?');
    fab.innerHTML = 'What&rsquo;s going on?';
    document.body.appendChild(root); root.appendChild(fab);
    var panel = document.createElement('div'); panel.className = 'tbw-panel'; panel.style.display = 'none'; panel.innerHTML = panelHTML();
    root.appendChild(panel); wire(panel);
    fab.addEventListener('click', function () { panel.style.display = panel.style.display === 'none' ? 'block' : 'none'; if (panel.style.display === 'block') panel.querySelector('.tbw-ta').focus(); });
  }

  function start() {
    if (CFG.mode === 'inline') {
      var el = CFG.mount ? document.querySelector(CFG.mount) : document.getElementById('triagebox');
      if (el) build(el); else document.addEventListener('DOMContentLoaded', function () { var e2 = CFG.mount ? document.querySelector(CFG.mount) : document.getElementById('triagebox'); if (e2) build(e2); });
    } else build(null);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
