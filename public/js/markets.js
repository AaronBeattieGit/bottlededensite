// "Where I'll be" page: month calendar + list of upcoming markets.
'use strict';

(async function () {
  const { h, getJson, toKey, fromKey, todayKey, isUpcoming, covers, dateBadge, eventDetails, fmt } = window.Site;
  const grid = document.getElementById('cal-grid');
  const title = document.getElementById('cal-title');
  const upcomingBox = document.getElementById('upcoming');
  const monthTitle = fmt({ month: 'long', year: 'numeric' });
  const dayLabel = fmt({ weekday: 'long', day: 'numeric', month: 'long' });

  let markets = [];
  const now = new Date();
  let view = new Date(now.getFullYear(), now.getMonth(), 1);
  let selected = null;

  function marketsOn(key) {
    return markets.filter((m) => covers(m, key));
  }

  function renderCalendar() {
    title.textContent = monthTitle.format(view);
    const cells = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => h('div', { class: 'calendar__dow', 'aria-hidden': 'true' }, d));
    const offset = (view.getDay() + 6) % 7; // weeks start on Monday
    for (let i = 0; i < offset; i += 1) cells.push(h('div', { class: 'day day--blank', 'aria-hidden': 'true' }));

    const daysInMonth = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
    const today = todayKey();
    for (let d = 1; d <= daysInMonth; d += 1) {
      const date = new Date(view.getFullYear(), view.getMonth(), d);
      const key = toKey(date);
      const events = marketsOn(key);
      const classes = ['day'];
      if (key < today) classes.push('day--past');
      if (key === today) classes.push('day--today');
      if (events.length) classes.push('day--has-event');
      if (key === selected) classes.push('day--selected');

      const content = [
        h('span', { class: 'day__num' }, d),
        ...events.slice(0, 2).map((m) => h('span', { class: 'day__event' }, m.title)),
        events.length ? h('span', { class: 'day__dot', 'aria-hidden': 'true' }) : null,
      ];
      if (events.length) {
        const label = `${dayLabel.format(date)}: ${events.map((m) => m.title).join(', ')}`;
        cells.push(h('button', {
          type: 'button',
          class: classes.join(' '),
          'aria-label': label,
          'aria-pressed': String(key === selected),
          onclick: () => selectDay(key),
        }, ...content));
      } else {
        cells.push(h('div', { class: classes.join(' ') }, ...content));
      }
    }
    grid.replaceChildren(...cells);
  }

  function eventItem(m, highlighted) {
    return h('li', { class: `event${highlighted ? ' is-highlighted' : ''}`, 'data-id': m.id },
      dateBadge(m),
      h('div', {}, ...eventDetails(m)));
  }

  function renderList() {
    if (selected) {
      const onDay = marketsOn(selected);
      upcomingBox.replaceChildren(
        h('p', {}, h('strong', {}, dayLabel.format(fromKey(selected))), ' · ',
          h('button', { type: 'button', class: 'link-btn', onclick: () => selectDay(null) }, 'show all upcoming')),
        h('ul', { class: 'event-list' }, ...onDay.map((m) => eventItem(m, true))));
      return;
    }
    const upcoming = markets.filter(isUpcoming);
    if (!upcoming.length) {
      upcomingBox.replaceChildren(h('div', { class: 'empty' },
        h('span', { class: 'hand' }, 'Diary’s empty for now'),
        'New markets will appear here as soon as they’re booked.'));
      return;
    }
    upcomingBox.replaceChildren(h('ul', { class: 'event-list' }, ...upcoming.slice(0, 8).map((m) => eventItem(m, false))));
  }

  function selectDay(key) {
    selected = key === selected ? null : key;
    renderCalendar();
    renderList();
    if (selected && window.matchMedia('(max-width: 960px)').matches) {
      upcomingBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  document.querySelector('[data-cal="prev"]').addEventListener('click', () => {
    view = new Date(view.getFullYear(), view.getMonth() - 1, 1);
    renderCalendar();
  });
  document.querySelector('[data-cal="next"]').addEventListener('click', () => {
    view = new Date(view.getFullYear(), view.getMonth() + 1, 1);
    renderCalendar();
  });
  document.querySelector('[data-cal="today"]').addEventListener('click', () => {
    view = new Date(now.getFullYear(), now.getMonth(), 1);
    selected = null;
    renderCalendar();
    renderList();
  });

  renderCalendar();
  try {
    markets = await getJson('/api/markets');
    renderCalendar();
    renderList();
  } catch {
    upcomingBox.replaceChildren(h('p', {}, 'Couldn’t load the calendar just now, please refresh the page.'));
  }
})();
