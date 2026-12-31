// Offline play, installing and updates, shared by the homepage and the game.
{
  const base = new URL('./', document.currentScript.src),
    game = !!document.getElementById('cv'),
    local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname),
    all = name => document.querySelectorAll(`[data-${name}]`),
    show = (name, yes) => all(name).forEach(b => (b.hidden = !yes));

  // ---------- installing ----------
  const installed =
      navigator.standalone === true || ['standalone', 'fullscreen'].some(m => matchMedia(`(display-mode:${m})`).matches),
    mac = /Macintosh/.test(navigator.userAgent),
    ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (mac && navigator.maxTouchPoints > 1),
    macSafari = mac && !ios && /Version\/(1[7-9]|[2-9]\d).*Safari/.test(navigator.userAgent);
  let ask = null;
  addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    ask = e;
    show('install', true);
  });
  addEventListener('appinstalled', () => {
    ask = null;
    show('install', false);
  });
  // Safari has no install prompt, so say where the command is.
  const explain = () => {
    const d = document.createElement('dialog');
    d.style.cssText =
      'border:0;border-radius:20px;padding:24px;max-width:min(24rem,calc(100vw - 32px));background:#fff;color:#2a100c;font:500 18px/1.45 Figtree,system-ui,sans-serif';
    d.setAttribute('aria-labelledby', 'installT');
    d.innerHTML = `<form method="dialog" style="display:grid;gap:14px"><h2 id="installT" style="font-size:28px;text-shadow:none">Install Crumb Circuit</h2><div>${
      ios
        ? 'Tap the Share button in your browser, then <b>Add to Home Screen</b>. In some versions, Share is inside the ⋯ menu.'
        : 'In Safari’s menu bar, choose <b>File</b>, then <b>Add to Dock</b>.'
    }</div><div>The installed game keeps its own best times and medals, separate from the ones in this browser.</div><button>Got it</button></form>`;
    d.addEventListener('close', () => d.remove());
    document.body.append(d);
    d.showModal();
  };
  all('install').forEach(b =>
    b.addEventListener('click', async () => {
      if (!ask) return explain();
      const e = ask;
      ask = null; // each prompt works once
      show('install', false);
      await e.prompt();
    }),
  );
  if (!installed && (ios || macSafari)) show('install', true);
  // Ask the browser not to clear an installed player's best times and medals when space runs low.
  if (installed) navigator.storage?.persist?.().catch(() => {});

  // ---------- offline copy and updates ----------
  // Skipped on your own computer, where it would hide your edits. Add ?offline to the address to try it there.
  if ('serviceWorker' in navigator && (!local || new URLSearchParams(location.search).has('offline'))) {
    const update = worker => {
      worker.addEventListener('statechange', () => {
        if (worker.state === 'activated' && game) location.reload();
      });
      worker.postMessage('update');
    };
    const start = async () => {
      const reg = await navigator.serviceWorker.register(new URL('sw.js', base), { scope: base.pathname });
      const ready = () => show('update', !!(reg.waiting && reg.active));
      all('update').forEach(b => b.addEventListener('click', () => reg.waiting && update(reg.waiting)));
      const watch = w => w?.addEventListener('statechange', ready);
      watch(reg.installing);
      reg.addEventListener('updatefound', () => watch(reg.installing));
      ready();
      // An installed game can stay open for days, so look for updates when someone comes back to it.
      let looked = Date.now();
      document.addEventListener('visibilitychange', () => {
        if (document.hidden || Date.now() - looked < 36e5) return;
        looked = Date.now();
        reg.update().catch(() => {});
      });
    };
    // An update that arrived last time goes in now, before anyone starts a race.
    navigator.serviceWorker
      .getRegistration(base)
      .then(reg => reg?.waiting && reg.active && update(reg.waiting))
      .catch(() => {});
    const go = () => start().catch(e => console.warn('No offline copy', e));
    document.readyState === 'complete' ? go() : addEventListener('load', go);
  }
}
