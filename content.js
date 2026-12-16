/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

(() => {
  const api = globalThis.browser || chrome;
  const send = (m) => api.runtime.sendMessage(m).catch(() => {});
  const pending = new Map(),
    seen = new Map();
  let timer;
  function observe(value, fields = {}) {
    if (!value || /^(data|javascript):/i.test(value)) return;
    try {
      const url = new URL(value, location.href).href;
      const signature = JSON.stringify(fields);
      if (seen.get(url) === signature || (!Object.keys(fields).length && seen.has(url))) return;
      seen.set(url, signature);
      if (seen.size > 3000) seen.delete(seen.keys().next().value);
      pending.set(url, { url, ...fields });
      timer ??= setTimeout(() => {
        timer = null;
        send({ type: 'capture', items: [...pending.values()].slice(-500) });
        pending.clear();
      }, 250);
    } catch {}
  }
  function frame(player) {
    if (player.readyState < 2 || !player.videoWidth) return '';
    try {
      const canvas = document.createElement('canvas');
      const scale = Math.min(240 / player.videoWidth, 160 / player.videoHeight);
      canvas.width = Math.round(player.videoWidth * scale);
      canvas.height = Math.round(player.videoHeight * scale);
      canvas.getContext('2d').drawImage(player, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.74);
    } catch {
      return '';
    }
  }
  const messageSelectors = [
    '[data-ad-rendering-role="story_message"] [dir="auto"]',
    '[data-ad-rendering-role="story_message"] [dir="auto"] span',
    '[data-testid="story-subtitle"] + div',
    '[data-testid="reel-description"]',
    '[data-e2e="video-description"]',
    '[data-ad-rendering-role="story_message"]',
    '[data-ad-rendering-role="story_message"] [dir="auto"]',
    '[data-testid="video-description"]',
    '[data-ad-preview="message"]',
    '[data-ad-comet-preview="message"]',
    '[data-testid="post_message"]',
    '[data-e2e="video-desc"]',
    '[data-e2e="browse-video-desc"]',
    '[itemprop="description"]',
    'figcaption',
    '[data-testid="tweetText"]',
    '[dir="auto"][style*="text-align"]',
    'h1',
    'h2',
    'h3',
  ];
  function postTitle(player) {
    const region = player.closest('article,[role=article],[role=dialog],[data-pagelet^=FeedUnit]');
    let parent = player.parentElement,
      fallback = '';
    for (
      let level = 0;
      parent && parent !== document.body && level < 22;
      level++, parent = parent.parentElement
    ) {
      if (parent.querySelectorAll('video').length > 1 && parent !== region) break;
      for (const selector of messageSelectors) {
        const text = parent.querySelector(selector)?.textContent?.trim();
        if (!text || text.length < 2) continue;
        if (['h1', 'h2', 'h3'].includes(selector)) {
          fallback ||= text.slice(0, 240);
          continue;
        }
        return text.slice(0, 240);
      }
      if (parent === region) break;
    }
    const nearby = region || parent;
    if (nearby && nearby !== document.body && nearby.querySelectorAll('video').length === 1) {
      const texts = [...nearby.querySelectorAll('[dir="auto"],p')]
        .filter((el) => !el.closest('button,[role=button],nav,[role=comment]'))
        .map((el) => el.innerText?.trim())
        .filter((text) => text?.length > 15 && text.length <= 450);
      if (texts.length) return texts[0].slice(0, 240);
    }
    return fallback;
  }
  function metadata(player) {
    const meta = (n) => document.querySelector('meta[property="og:' + n + '"]')?.content;
    const track = navigator.mediaSession?.metadata;
    if (player?.matches('video')) {
      const single = document.querySelectorAll('video').length === 1;
      const bounds = player.getBoundingClientRect();
      const visible = bounds.bottom > 0 && bounds.top < innerHeight && bounds.width > 0;
      const focused = visible && !player.paused;
      const cover = player.parentElement?.querySelector('img');
      const caption = postTitle(player);
      const title =
        caption ||
        player.title ||
        player.getAttribute('aria-label') ||
        ((single || focused) && track?.title) ||
        (single && (meta('description') || meta('title') || document.title)) ||
        '';
      return {
        player: true,
        title,
        caption,
        visible,
        thumbnail:
          frame(player) ||
          player.poster ||
          (cover?.naturalWidth >= 250 && cover.src) ||
          (focused && track?.artwork?.at(-1)?.src) ||
          (single && meta('image')) ||
          '',
        aspect: player.videoHeight ? player.videoWidth / player.videoHeight : 0,
      };
    }
    return {
      title: track?.title || meta('title') || document.title,
      artist: track?.artist || document.querySelector('meta[name=author]')?.content || '',
      cover: track?.artwork?.at(-1)?.src || meta('image'),
      caption: meta('description'),
    };
  }
  function candidates(el) {
    const choices = (el.srcset || el.dataset.srcset || '')
      .split(',')
      .map((part) => {
        const [src, descriptor] = part.trim().split(/\s+/);
        return {
          src,
          width:
            parseFloat(descriptor) *
              (descriptor?.endsWith('x') ? Math.max(1, el.clientWidth) : 1) || 0,
        };
      })
      .filter((x) => x.src);
    return choices.sort((a, b) => b.width - a.width);
  }
  function inspect(el) {
    if (!(el instanceof Element) || el === host) return;
    if (
      el.matches('img,picture source,[data-src],[data-original],[data-srcset]') &&
      !el.matches('video,audio')
    ) {
      for (const x of candidates(el)) observe(x.src, { kind: 'images', width: x.width });
      for (const url of [el.dataset.original, el.dataset.src, el.currentSrc || el.src])
        observe(url, {
          kind: 'images',
          width: el.naturalWidth,
          alt: el.alt?.trim().slice(0, 140),
          original: url === el.dataset.original,
        });
    }
    if (el.matches('video,audio,video source,audio source')) {
      const player = el.closest('video,audio');
      if (!player) return;
      observe(el.matches('video') ? sourceOf(el) : el.currentSrc || el.src || el.dataset.src, {
        ...metadata(player),
        playing: !player.paused,
        kind: player.tagName === 'VIDEO' ? 'video' : 'music',
        height: player.videoHeight,
        duration: player.duration || 0,
      });
      observe(player.poster, { kind: 'images' });
    }
    if (el.matches('a[href]'))
      observe(el.href, el.hasAttribute('download') ? { kind: 'files', explicit: true } : {});
    for (const match of getComputedStyle(el).backgroundImage.matchAll(
      /url\(["']?([^"')]+)["']?\)/g,
    ))
      observe(match[1], { kind: 'images' });
  }
  function scan(root) {
    inspect(root);
    root.querySelectorAll?.('*').forEach(inspect);
  }
  function publishMetadata(player) {
    send({ type: 'metadata', data: metadata(player) });
  }
  const host = document.createElement('div');
  const shadow = host.attachShadow({ mode: 'closed' });
  const button = document.createElement('button');
  button.style.cssText =
    'position:fixed;z-index:2147483647;background:#006e57;color:white;border:none;border-radius:7px;padding:9px 13px;font:600 13px system-ui;cursor:pointer;box-shadow:0 3px 14px #0002';
  button.hidden = true;
  shadow.append(button);
  document.documentElement.append(host);
  let current,
    enabled = true;
  api.storage.local.get('floating').then((v) => {
    enabled = v.floating !== false;
    if (!enabled) button.hidden = true;
  });
  function render(el) {
    current = el;
    button.hidden = !enabled || !el || (el.matches('img,canvas') && el.clientWidth < 240);
    const rect = el?.getBoundingClientRect();
    button.style.left = rect
      ? Math.max(4, Math.min(innerWidth - 165, rect.left + 6)) + 'px'
      : 'auto';
    button.style.top = rect ? Math.max(4, rect.top + 6) + 'px' : 'auto';
    button.style.right = rect ? 'auto' : '16px';
    button.style.bottom = rect ? 'auto' : '16px';
    button.textContent = api.i18n.getMessage('download') + ' · LEHA';
  }
  document.addEventListener(
    'pointerover',
    (e) => {
      if (e.target !== host) render(e.target.matches?.('video,audio,img,canvas') ? e.target : null);
    },
    true,
  );
  addEventListener('scroll', () => render(null), { passive: true });
  function save(url, name) {
    const a = document.createElement('a');
    a.download = name;
    a.href = url;
    a.click();
  }
  button.onclick = (event) => {
    if (!event.isTrusted) return;
    if (!current) return send({ type: 'show' });
    if (current.matches('canvas')) {
      try {
        current.toBlob((blob) => {
          if (!blob) return;
          const url = URL.createObjectURL(blob);
          save(url, 'canvas.png');
          setTimeout(() => URL.revokeObjectURL(url), 60000);
        });
      } catch {
        render(null);
      }
      return;
    }
    const url =
      current.dataset.original || candidates(current)[0]?.src || current.currentSrc || current.src;
    if (url?.startsWith('blob:') && current.matches('video,audio')) return send({ type: 'show' });
    if (url)
      send({
        type: 'hover',
        item: {
          url: new URL(url, location.href).href,
          ...metadata(current),
          kind: current.matches('img') ? 'images' : current.matches('audio') ? 'music' : 'video',
        },
      });
    else send({ type: 'show' });
  };
  let lastTarget;
  const contextAction = button.cloneNode(false);
  contextAction.hidden = true;
  contextAction.textContent = api.i18n.getMessage('menu');
  contextAction.style.maxWidth = '260px';
  shadow.append(contextAction);
  const dismiss = () => {
    contextAction.hidden = true;
  };
  document.addEventListener(
    'pointerdown',
    (event) => {
      if (event.target !== host) dismiss();
    },
    true,
  );
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape') dismiss();
    },
    true,
  );
  addEventListener('scroll', dismiss, { passive: true });
  contextAction.onclick = (event) => {
    if (!event.isTrusted) return;
    dismiss();
    if (lastTarget && !lastTarget.url.startsWith('blob:'))
      send({ type: 'hover', item: lastTarget });
    else send({ type: 'show' });
  };
  const handles = new WeakMap();
  function sourceOf(video) {
    const url =
      video.currentSrc || video.src || video.querySelector('source')?.src || video.dataset.src;
    if (url || (!video.srcObject && !video.videoWidth)) return url;
    if (!handles.has(video))
      handles.set(video, 'blob:' + location.origin + '/' + crypto.randomUUID());
    return handles.get(video);
  }
  document.addEventListener(
    'contextmenu',
    (event) => {
      lastTarget = null;
      if (!event.isTrusted) return;
      dismiss();
      setTimeout(() => {
        if (!event.defaultPrevented) return;
        button.hidden = true;
        contextAction.style.left = Math.max(4, Math.min(innerWidth - 264, event.clientX)) + 'px';
        contextAction.style.top = Math.max(4, Math.min(innerHeight - 54, event.clientY + 4)) + 'px';
        contextAction.hidden = false;
      }, 0);
      const el = document
        .elementsFromPoint(event.clientX, event.clientY)
        .find((x) => x.matches('video,audio,img'));
      if (!el) return;
      const url = el.currentSrc || el.src;
      if (!url) return;
      lastTarget = {
        url,
        kind: el.matches('video') ? 'video' : el.matches('audio') ? 'music' : 'images',
        ...(el.matches('video,audio') ? metadata(el) : {}),
        timestamp: Date.now(),
      };
    },
    true,
  );
  api.runtime.onMessage.addListener((msg, sender, reply) => {
    if (msg.type === 'playerAction') {
      const tools = globalThis.lehaPlayerTools;
      const player = [...document.querySelectorAll('video')].find((el) => sourceOf(el) === msg.url);
      async function handle() {
        if (msg.action === 'stop') {
          tools.sessions.get(msg.url)?.();
          return 'stopping';
        }
        if (!player || player.mediaKeys || !msg.url.startsWith('blob:')) return 'recordFailed';
        if (msg.action === 'file') {
          const ext = await tools.fileType(player);
          if (!ext || player.currentSrc !== msg.url) return 'invalidVideo';
          save(msg.url, msg.name + '.' + ext);
          return 'sent';
        }
        if (msg.action === 'record') return tools.start(player, msg, shadow, save);
        return 'recordFailed';
      }
      handle().then(reply, () => reply('recordFailed'));
      return true;
    }
    if (msg.type === 'target') {
      reply(lastTarget && Date.now() - lastTarget.timestamp < 60000 ? lastTarget : null);
      lastTarget = null;
      return;
    }
    if (msg.type === 'scan') {
      const items = [];
      for (const tag of document.querySelectorAll('script[type="application/ld+json"]')) {
        try {
          const root = JSON.parse(tag.textContent);
          for (const row of Array.isArray(root) ? root : root['@graph'] || [root]) {
            if (row?.['@type'] !== 'VideoObject' || !row.contentUrl) continue;
            const thumb = Array.isArray(row.thumbnailUrl) ? row.thumbnailUrl[0] : row.thumbnailUrl;
            items.push({
              url: new URL(row.contentUrl, document.baseURI).href,
              kind: 'video',
              player: true,
              title: String(row.name || row.description || '').slice(0, 200),
              thumbnail: typeof thumb === 'string' ? thumb : '',
            });
          }
        } catch {}
      }
      for (const el of document.querySelectorAll('video')) {
        const url = sourceOf(el);
        if (url)
          items.push({
            url,
            ...metadata(el),
            kind: 'video',
            height: el.videoHeight,
            duration: Number.isFinite(el.duration) ? el.duration : 0,
            playing: !el.paused,
          });
      }
      if (
        !items.some((x) => x.url.startsWith('http')) &&
        document.querySelectorAll('video').length <= 1
      ) {
        const media = document.querySelector(
          'meta[property="og:video:secure_url"],meta[property="og:video:url"],meta[property="og:video"]',
        )?.content;
        if (media && /\.(mp4|webm|m3u8|mpd)(?:[?#]|$)/i.test(media)) {
          const player = document.querySelector('video');
          items.push({ url: media, kind: 'video', ...metadata(player) });
        }
      }
      const tools = globalThis.lehaPlayerTools;
      const players = [...document.querySelectorAll('video')];
      Promise.all(
        items
          .filter((x) => x.url.startsWith('blob:'))
          .map(async (item) => {
            const player = players.find((el) => sourceOf(el) === item.url);
            if (!player) return;
            item.recording = tools.sessions.has(item.url);
            item.canRecord = tools.possible(player);
            const ext = await tools.fileType(player);
            if (ext) {
              item.fileBlob = true;
              item.blobExt = ext;
            }
          }),
      ).then(
        () => reply(items),
        () => reply(items),
      );
      return true;
    }
    if (msg.type === 'saveBlob' && msg.item.url.startsWith('blob:'))
      save(msg.item.url, msg.item.name);
  });
  document.addEventListener(
    'load',
    (event) => {
      if (event.target?.matches?.('img')) inspect(event.target);
    },
    true,
  );
  new PerformanceObserver((entries) =>
    entries.getEntries().forEach((e) => observe(e.name)),
  ).observe({ type: 'resource', buffered: true });
  for (const event of ['playing', 'play', 'loadedmetadata', 'loadeddata', 'pause'])
    document.addEventListener(
      event,
      (e) => {
        inspect(e.target);
        if (event === 'play' || event === 'playing') publishMetadata(e.target);
      },
      true,
    );
  new MutationObserver((records) => {
    for (const r of records)
      if (r.type === 'attributes') inspect(r.target);
      else r.addedNodes.forEach(scan);
  }).observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: [
      'src',
      'href',
      'srcset',
      'style',
      'class',
      'data-src',
      'data-srcset',
      'data-original',
      'poster',
      'aria-label',
      'title',
    ],
  });
  publishMetadata();
  scan(document.body);
})();
