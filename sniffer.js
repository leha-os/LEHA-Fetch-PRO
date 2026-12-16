/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

const groups = {
  video: 'mp4 m4v webm mov avi mkv mpg mpeg flv ts m4s m3u8 mpd ogv 3gp',
  music: 'flac wav mp3 m4a aac ogg oga opus wma aiff alac',
  images: 'jpg jpeg gif png webp avif bmp svg heic tiff ico jxl',
  files:
    'pdf zip rar 7z gz tar bz2 xz doc docx xls xlsx ppt pptx txt epub srt vtt csv odt rtf apk iso dmg exe msi bin psd torrent',
};
export function safeName(name) {
  return (
    name
      .replace(/[\x00-\x1f\\/:*?"<>|\u202a-\u202e]/g, '_')
      .replace(/^[. ]+|[. ]+$/g, '')
      .slice(-145)
      .replace(/^\.+/, '') || 'download'
  );
}
/** Normalize observations without changing signed query parameters. */
export function classify(item) {
  let url;
  try {
    url = new URL(item.url);
  } catch {
    return;
  }
  if (!['https:', 'http:', 'blob:'].includes(url.protocol) || url.username || url.password) return;
  let name = url.pathname.split('/').pop() || 'download';
  try {
    name = decodeURIComponent(name);
  } catch {}
  let mime = (item.mime || '').split(';')[0].toLowerCase();
  let ext = (item.name || name).includes('.')
    ? (item.name || name).split('.').pop().toLowerCase()
    : '';
  if (!ext && mime)
    ext =
      {
        'audio/mpeg': 'mp3',
        'audio/x-flac': 'flac',
        'audio/mp4': 'm4a',
        'video/mp4': 'mp4',
        'image/jpeg': 'jpg',
      }[mime] ||
      mime.split('/')[1]?.split('+')[0] ||
      '';
  if (mime.includes('mpegurl')) ext = 'm3u8';
  if (mime === 'application/dash+xml') ext = 'mpd';
  let kind =
    Object.keys(groups).find((k) => groups[k].split(' ').includes(ext)) ||
    { audio: 'music', video: 'video', image: 'images' }[mime.split('/')[0]] ||
    item.kind;
  if (
    !kind &&
    (/^(application\/(octet-stream|pdf|zip|x-rar|vnd\.|msword|epub)|text\/vtt)/.test(mime) ||
      item.attachment)
  )
    kind = 'files';
  if (mime.startsWith('audio/') && ext === 'mp4') {
    kind = 'music';
    ext = 'm4a';
  }
  if (!kind) return;
  if (ext === 'm3u8' || ext === 'mpd') kind = 'video';
  if (!name.includes('.') && mime)
    name +=
      '.' +
      ({ 'audio/mpeg': 'mp3', 'image/jpeg': 'jpg' }[mime] ||
        mime.split('/')[1]?.split('+')[0] ||
        'bin');
  if (ext.length > 10) ext = '';
  const bitrate = item.bitrate || Number(url.href.match(/(\d{2,5})k(?:bps)?\b/i)?.[1] || 0) * 1000;
  let hint = Number(url.href.match(/(?:^|\D)(2160|1440|1080|720|480|360)p\b/i)?.[1] || 0);
  return {
    ...item,
    bitrate,
    url: url.href,
    name: safeName(item.name || name),
    kind,
    ext,
    height: item.height || hint,
  };
}
export function rank(x) {
  const penalty = /preview|sample|teaser/i.test(x.url) || x.duration === 30 ? -1e14 : 0;
  let quality =
    x.kind === 'music' ? { flac: 5, wav: 4, mp3: 3, m4a: 2 }[x.ext] || 1 : x.height || x.width || 0;
  return penalty + quality * 1e9 + (x.bitrate || 0) + (x.size || 0) / 1e7;
}
