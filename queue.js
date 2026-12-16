/*
 * LEHA Fetch Studio - Universal Download Manager Extension
 * Copyright (c) 2026 LEHA. All rights reserved.
 * Licensed under the Apache License 2.0.
 */

import { api, $, button, node, t, mb } from './ui.js';
import { fullSource } from './catalog.js';
const records = new Map();
const cards = new Map();
async function control(action, id) {
  const response = await api.runtime.sendMessage({ type: 'control', action, id });
  if (response?.error) throw Error(response.error);
}
function report(job, element) {
  element.replaceChildren();
  const save = element.parentElement?.querySelector('.row .primary');
  if (save) save.disabled = !!job && ['queued', 'running', 'saving'].includes(job.state);
  if (!job) return;
  const fraction = job.segments ? job.completed / job.segments : job.done / job.size;
  const stats = [t(job.state)];
  if (job.done) stats.push(mb(job.done));
  if (Number.isFinite(fraction) && job.state !== 'complete')
    stats.push(Math.round(100 * fraction) + '%');
  if (job.speed > 0) stats.push(mb(job.speed) + '/s');
  if (job.speed > 0 && job.size && !job.segments)
    stats.push('ETA ' + Math.max(0, Math.ceil((job.size - job.done) / job.speed)) + 's');
  if (['running', 'saving', 'queued'].includes(job.state)) {
    const bar = node('progress');
    if (Number.isFinite(fraction)) bar.value = fraction;
    element.append(bar);
  }
  const row = node('div', null, 'row');
  row.append(node('small', stats.join(' · ')));
  const action =
    job.state === 'complete'
      ? null
      : ['running', 'saving', 'queued'].includes(job.state)
        ? 'pause'
        : 'resume';
  if (action) row.append(button(action, () => control(action, job.id)));
  if (!['running', 'saving', 'queued'].includes(job.state))
    row.append(button('remove', () => control('remove', job.id)));
  element.append(row);
  if (job.error) element.append(node('p', t(job.error), 'error'));
}
function repaint() {
  const ordered = [...records.values()].sort((a, b) => b.created - a.created);
  for (const [url, element] of cards)
    report(
      ordered.find((job) => job.url === url),
      element,
    );
  const list = $('queueItems');
  if (!list || list.parentElement.hidden) return;
  list.replaceChildren();
  if (!ordered.length) list.append(node('p', t('empty')));
  for (const job of ordered) {
    const card = node('article'),
      status = node('div');
    card.append(node('strong', job.name), status);
    report(job, status);
    list.append(card);
  }
}
export function resetCards() {
  cards.clear();
}
export function track(item, card) {
  const status = node('div', null, 'status');
  cards.set(fullSource(item.url), status);
  card.append(status);
  report(
    [...records.values()]
      .filter((x) => x.url === fullSource(item.url))
      .sort((a, b) => b.created - a.created)[0],
    status,
  );
}
export function queueView(show) {
  $('queue').hidden = !show;
  if ($('discovery')) $('discovery').hidden = show;
  if ($('manager')) $('manager').textContent = t(show ? 'back' : 'managerShort');
  repaint();
}
export async function connectQueue() {
  $('actions').append(
    button('pauseAll', () => control('pause')),
    button('resumeAll', () => control('resume'), 'primary'),
  );
  api.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    for (const [key, change] of Object.entries(changes)) {
      if (!key.startsWith('job:')) continue;
      if (change.newValue) records.set(key, change.newValue);
      else records.delete(key);
    }
    repaint();
  });
  for (const [key, job] of Object.entries(await api.storage.local.get(null)))
    if (key.startsWith('job:')) records.set(key, job);
  if ([...records.values()].some((x) => ['running', 'queued', 'saving'].includes(x.state)))
    await control('restore');
  repaint();
}
