// Portfolio page: gallery from /content/portfolio.json, category filter and a lightbox.
'use strict';

(async function () {
  const { h, getJson } = window.Site;
  const gallery = document.getElementById('gallery');
  const filtersBox = document.getElementById('portfolio-filters');
  const dialog = document.getElementById('lightbox');
  let pieces = [];
  let filter = 'All';

  function open(piece) {
    document.getElementById('lightbox-img').src = piece.image;
    document.getElementById('lightbox-img').alt = piece.alt || piece.title;
    document.getElementById('lightbox-title').textContent = piece.title;
    document.getElementById('lightbox-desc').textContent = piece.description || '';
    const tag = document.getElementById('lightbox-tag');
    tag.textContent = piece.category || '';
    tag.hidden = !piece.category;
    dialog.showModal();
  }

  dialog.addEventListener('click', (e) => {
    // close when clicking the dark backdrop or the close button
    if (e.target === dialog || e.target.closest('[data-close]')) dialog.close();
  });

  const columnCount = () => (gallery.clientWidth >= 880 ? 3 : gallery.clientWidth >= 540 ? 2 : 1);
  let columns = 0;

  function render() {
    const list = pieces.filter((p) => filter === 'All' || p.category === filter);
    if (!list.length) {
      columns = 0;
      gallery.replaceChildren(h('div', { class: 'empty' },
        h('span', { class: 'hand' }, 'New pieces coming soon'),
        'Photos of recent terrariums will appear here.'));
      return;
    }
    columns = columnCount();
    const cols = Array.from({ length: columns }, () => h('div', { class: 'gallery__col' }));
    list.map((p) => h('figure', { class: 'piece' },
      h('button', { type: 'button', 'aria-label': `View larger: ${p.title}`, onclick: () => open(p) },
        h('img', { src: p.image, alt: p.alt || p.title, loading: 'lazy' })),
      h('figcaption', {},
        p.category && h('span', { class: 'tag' }, p.category),
        h('h3', {}, p.title),
        p.description && h('p', {}, p.description))))
      .forEach((card, i) => cols[i % columns].append(card));
    gallery.replaceChildren(...cols);
  }

  window.addEventListener('resize', () => {
    if (columns && columnCount() !== columns) render();
  });

  function renderFilters() {
    const categories = ['All', ...new Set(pieces.map((p) => p.category).filter(Boolean))];
    if (categories.length < 3) return; // not worth filtering
    filtersBox.replaceChildren(...categories.map((c) => h('button', {
      type: 'button',
      class: 'chip',
      'aria-pressed': String(c === filter),
      onclick: (e) => {
        filter = c;
        filtersBox.querySelectorAll('.chip').forEach((chip) => chip.setAttribute('aria-pressed', String(chip === e.currentTarget)));
        render();
      },
    }, c)));
  }

  try {
    pieces = await getJson('/api/portfolio');
    renderFilters();
    render();
  } catch {
    gallery.replaceChildren(h('p', {}, 'Couldn’t load the portfolio just now, please refresh the page.'));
  }
})();
