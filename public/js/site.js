// Shared helpers + mobile menu. Loaded on every page before the page's own script.
'use strict';

(function () {
  // ---- mobile nav
  const toggle = document.querySelector('.nav-toggle');
  const nav = document.getElementById('site-nav');
  if (toggle && nav) {
    toggle.addEventListener('click', () => {
      const open = nav.classList.toggle('is-open');
      toggle.setAttribute('aria-expanded', String(open));
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && nav.classList.contains('is-open')) {
        nav.classList.remove('is-open');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.focus();
      }
    });
  }

  // ---- tiny DOM builder: h('p', { class: 'x' }, 'text', child)
  // Text is always inserted as text (never HTML), so user-entered content is safe.
  function h(tag, attrs, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs || {})) {
      if (value === false || value == null) continue;
      if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else if (key === 'html') node.innerHTML = value; // only ever used with fixed icon markup
      else node.setAttribute(key, value === true ? '' : value);
    }
    for (const child of children.flat()) {
      if (child == null || child === false) continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  // ---- dates. Market dates are stored as "YYYY-MM-DD" and treated as local dates.
  const pad = (n) => String(n).padStart(2, '0');
  const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fromKey = (key) => {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
  };
  const todayKey = () => toKey(new Date());

  const fmt = (options) => new Intl.DateTimeFormat('en-GB', options);
  const longDate = fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const shortDate = fmt({ weekday: 'short', day: 'numeric', month: 'short' });

  function dateText(market) {
    const start = fromKey(market.date);
    if (!market.endDate) return longDate.format(start);
    return `${shortDate.format(start)} – ${longDate.format(fromKey(market.endDate))}`;
  }

  function timeText(market) {
    if (market.startTime && market.endTime) return `${market.startTime} – ${market.endTime}`;
    if (market.startTime) return `From ${market.startTime}`;
    if (market.endTime) return `Until ${market.endTime}`;
    return '';
  }

  const lastDay = (m) => m.endDate || m.date;
  const isUpcoming = (m) => lastDay(m) >= todayKey();
  const covers = (m, key) => key >= m.date && key <= lastDay(m);

  const ICONS = {
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
    calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  };

  function dateBadge(market) {
    const d = fromKey(market.date);
    return h('div', { class: 'date-badge', 'aria-hidden': 'true' },
      h('span', { class: 'date-badge__month' }, fmt({ month: 'short' }).format(d)),
      h('span', { class: 'date-badge__day' }, d.getDate()),
      h('span', { class: 'date-badge__dow' }, fmt({ weekday: 'short' }).format(d)));
  }

  function eventDetails(market) {
    const place = [market.venue, market.town].filter(Boolean).join(', ');
    const time = timeText(market);
    return [
      h('h3', {}, market.title),
      h('div', { class: 'event__meta' },
        h('span', {}, h('span', { html: ICONS.calendar }), dateText(market)),
        time && h('span', {}, h('span', { html: ICONS.clock }), time),
        place && h('span', {}, h('span', { html: ICONS.pin }), place)),
      market.notes && h('p', { class: 'event__notes' }, market.notes),
      market.link && h('a', { class: 'event__link', href: market.link, target: '_blank', rel: 'noopener' }, 'Event details ↗'),
    ];
  }

  async function getJson(url, options) {
    const res = await fetch(url, { credentials: 'same-origin', ...options });
    let data = null;
    try {
      data = await res.json();
    } catch {
      /* no body */
    }
    if (!res.ok) {
      const err = new Error((data && data.error) || 'Something went wrong, please try again');
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function sendJson(url, method, body) {
    return getJson(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  const money = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });
  const price = (n) => (Number.isInteger(n) ? `£${n}` : money.format(n));

  window.Site = {
    h, toKey, fromKey, todayKey, dateText, timeText, isUpcoming, covers, lastDay,
    dateBadge, eventDetails, getJson, sendJson, price, fmt,
  };
})();
