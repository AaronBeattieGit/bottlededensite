// Home page: show the next market from the calendar.
'use strict';

(async function () {
  const { h, getJson, isUpcoming, dateBadge, eventDetails } = window.Site;
  const box = document.getElementById('next-market');
  if (!box) return;

  try {
    const markets = await getJson('/api/markets');
    const next = markets.find(isUpcoming);
    if (!next) {
      box.replaceChildren(h('div', { class: 'empty' },
        h('span', { class: 'hand' }, 'Planning the next one…'),
        'No markets in the diary just yet. Check back soon, or follow along on Instagram for news.'));
      return;
    }
    box.replaceChildren(h('div', { class: 'next-market' },
      dateBadge(next),
      h('div', {}, ...eventDetails(next)),
      h('a', { class: 'btn btn--clay', href: '/markets' }, 'See all dates')));
  } catch {
    box.replaceChildren(h('p', {}, 'Couldn’t load the calendar just now. ', h('a', { href: '/markets' }, 'See where I’ll be'), '.'));
  }
})();
