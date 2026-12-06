// Shop page: list keyrings from /content/products.json with simple filters.
'use strict';

(async function () {
  const { h, getJson, price } = window.Site;
  const grid = document.getElementById('products');
  const chips = document.querySelectorAll('[data-filter]');
  let products = [];
  let filter = 'all';

  function card(p) {
    const sold = p.status === 'sold-out';
    const enquire = `/contact?type=keyring&product=${encodeURIComponent(p.name)}`;
    return h('article', { class: `product${sold ? ' is-sold' : ''}` },
      h('div', { class: 'product__img' },
        h('img', { src: p.image, alt: p.alt || `${p.name} terrarium keyring`, loading: 'lazy', width: 400, height: 400 }),
        sold
          ? h('span', { class: 'product__badge product__badge--sold' }, 'Sold out')
          : p.badge && h('span', { class: 'product__badge' }, p.badge)),
      h('div', { class: 'product__body' },
        h('div', { class: 'product__top' },
          h('h3', { class: 'product__name' }, p.name),
          h('span', { class: 'product__price' }, price(Number(p.price)))),
        h('p', { class: 'product__desc' }, p.description),
        sold
          ? h('a', { class: 'btn btn--ghost btn--small', href: enquire }, 'Ask about a restock')
          : h('a', { class: 'btn btn--small', href: enquire }, 'Enquire to order')));
  }

  function render() {
    const list = products.filter((p) => filter === 'all' || (filter === 'sold-out' ? p.status === 'sold-out' : p.status !== 'sold-out'));
    if (!list.length) {
      grid.replaceChildren(h('div', { class: 'empty' },
        h('span', { class: 'hand' }, 'Nothing here right now'),
        'New keyrings are on the way. Pop back soon!'));
      return;
    }
    grid.replaceChildren(...list.map(card));
  }

  chips.forEach((chip) => chip.addEventListener('click', () => {
    filter = chip.dataset.filter;
    chips.forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
    render();
  }));

  try {
    products = await getJson('/content/products.json');
    render();
  } catch {
    grid.replaceChildren(h('p', {}, 'Couldn’t load the shop just now, please refresh the page.'));
  }
})();
