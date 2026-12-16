/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

export const api = globalThis.browser || chrome;
export const $ = (id) => document.getElementById(id);
const { language } = await api.storage.local.get({ language: 'en' });
const messages = await (await fetch(language === 'vi' ? 'vi.json' : 'en.json')).json();
export const t = (k) => (Object.hasOwn(messages, k) ? messages[k] : messages.failure);
document.documentElement.lang = language;
for (const el of document.querySelectorAll('[data-text]')) el.textContent = t(el.dataset.text);
export function node(tag, text, style) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (style) el.className = style;
  return el;
}
export function button(label, action, style) {
  const el = node('button', t(label), style);
  el.onclick = async () => {
    try {
      await action();
    } catch {
      $('notice').textContent = t('failure');
    }
  };
  return el;
}
export const mb = (bytes) => (bytes / 1e6).toFixed(2) + ' MB';
