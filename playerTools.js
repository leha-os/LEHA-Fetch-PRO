/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

/** Only operate on a selected, unprotected HTML video in its original document. */
globalThis.lehaPlayerTools = (() => {
  const sessions = new Map();
  const extensions = {
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'video/quicktime': 'mov',
    'video/ogg': 'ogv',
  };
  async function fileType(player) {
    if (
      !player.currentSrc.startsWith('blob:') ||
      player.mediaKeys ||
      player.srcObject ||
      !player.videoWidth
    )
      return '';
    try {
      const response = await fetch(player.currentSrc, {
        headers: { Range: 'bytes=0-31' },
        signal: AbortSignal.timeout(1500),
      });
      if (!response.ok) {
        await response.body?.cancel();
        return '';
      }
      const reader = response.body.getReader();
      const { value } = await reader.read();
      await reader.cancel();
      const signature = new TextDecoder('latin1').decode(value?.slice(0, 16));
      if (signature.slice(4, 8) === 'ftyp') return 'mp4';
      if (signature.startsWith('OggS')) return 'ogv';
      if (value?.[0] === 26 && value[1] === 69 && value[2] === 223 && value[3] === 163)
        return 'webm';
      return extensions[response.headers.get('content-type')?.split(';')[0]] || '';
    } catch {
      return '';
    }
  }
  function possible(player) {
    return !!(
      player.captureStream &&
      globalThis.MediaRecorder &&
      player.videoWidth &&
      !player.mediaKeys &&
      !player.srcObject
    );
  }
  function start(player, msg, shadow, save) {
    if (!possible(player) || player.paused || player.ended) return 'playFirst';
    if (sessions.has(msg.url)) return 'recording';
    const stream = player.captureStream();
    const tracks = stream.getTracks();
    const cleanup = () => tracks.forEach((track) => track.stop());
    if (!stream.getVideoTracks().length) {
      cleanup();
      return 'recordFailed';
    }
    const audio = stream.getAudioTracks().length > 0;
    const type = [
      audio ? 'video/mp4;codecs=avc1.42E01E,mp4a.40.2' : 'video/mp4;codecs=avc1.42E01E',
      audio ? 'video/webm;codecs=vp8,opus' : 'video/webm;codecs=vp8',
      'video/webm',
    ].find((t) => MediaRecorder.isTypeSupported(t));
    if (!type) {
      cleanup();
      return 'recordFailed';
    }
    let recorder;
    try {
      recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8000000 });
    } catch {
      cleanup();
      return 'recordFailed';
    }
    const parts = [];
    const stopButton = document.createElement('button');
    stopButton.style.cssText =
      'position:fixed;z-index:2147483647;bottom:20px;right:20px;padding:12px 16px;border:0;border-radius:8px;background:#9f2424;color:white;font:600 14px system-ui;cursor:pointer';
    stopButton.textContent = msg.stopLabel;
    let previous = player.currentTime,
      total = 0,
      failed = false;
    function stop() {
      if (recorder.state !== 'inactive') recorder.stop();
    }
    function check() {
      if (
        player.currentSrc !== msg.url ||
        !player.isConnected ||
        player.mediaKeys ||
        player.ended ||
        player.currentTime + 0.5 < previous
      )
        stop();
      previous = player.currentTime;
    }
    const timer = setInterval(check, 250);
    function finish() {
      clearInterval(timer);
      for (const event of ['ended', 'emptied', 'encrypted'])
        player.removeEventListener(event, stop);
      sessions.delete(msg.url);
      cleanup();
      if (failed || !total) {
        stopButton.textContent = msg.failureLabel;
        setTimeout(() => stopButton.remove(), 5000);
        return;
      }
      stopButton.remove();
      const blob = new Blob(parts, { type: type.split(';')[0] });
      const url = URL.createObjectURL(blob);
      save(url, msg.name + (type.startsWith('video/mp4') ? '.mp4' : '.webm'));
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
    recorder.ondataavailable = ({ data }) => {
      if (data.size) {
        parts.push(data);
        total += data.size;
        if (total >= 512 * 1024 * 1024) stop();
      }
    };
    recorder.onerror = () => {
      failed = true;
      stop();
    };
    recorder.onstop = finish;
    stopButton.onclick = (event) => {
      if (event.isTrusted) stop();
    };
    for (const event of ['ended', 'emptied', 'encrypted'])
      player.addEventListener(event, stop, { once: true });
    shadow.append(stopButton);
    sessions.set(msg.url, stop);
    try {
      recorder.start(1000);
    } catch {
      failed = true;
      finish();
      return 'recordFailed';
    }
    return 'recording';
  }
  return { fileType, possible, sessions, start };
})();
