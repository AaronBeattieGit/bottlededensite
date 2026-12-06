// Contact page: commission / keyring enquiry form.
'use strict';

(async function () {
  const { h, getJson, sendJson, price } = window.Site;
  const form = document.getElementById('contact-form');
  const status = document.getElementById('form-status');
  const productSelect = document.getElementById('product');
  const params = new URLSearchParams(window.location.search);

  // Show only the fields that matter for the chosen type of enquiry.
  function updateFields() {
    const type = form.elements.type.value;
    form.querySelectorAll('[data-show-for]').forEach((field) => {
      field.hidden = field.dataset.showFor !== type;
    });
  }
  form.querySelectorAll('input[name="type"]').forEach((r) => r.addEventListener('change', updateFields));

  const wantedType = params.get('type');
  if (['commission', 'keyring', 'other'].includes(wantedType)) {
    form.querySelector(`input[name="type"][value="${wantedType}"]`).checked = true;
  }
  updateFields();

  // Fill the keyring list from the shop, pre-selecting one if we came from the shop page.
  try {
    const products = await getJson('/content/products.json');
    for (const p of products) {
      const label = `${p.name} (${price(Number(p.price))})${p.status === 'sold-out' ? ' (sold out)' : ''}`;
      productSelect.append(h('option', { value: p.name }, label));
    }
    const wanted = params.get('product');
    if (wanted && products.some((p) => p.name === wanted)) productSelect.value = wanted;
  } catch {
    /* the "not sure" option is still there */
  }

  function setStatus(text, ok) {
    status.textContent = text;
    status.className = `form-status ${ok ? 'form-status--ok' : 'form-status--error'}`;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    // Don't send answers for fields hidden for this type of enquiry.
    form.querySelectorAll('[data-show-for][hidden] [name]').forEach((field) => {
      data[field.name] = '';
    });

    const missing = [];
    if (!data.name.trim()) missing.push('your name');
    if (!data.email.trim()) missing.push('your email');
    if (!data.message.trim()) missing.push('a message');
    if (missing.length) {
      const list = missing.length > 1 ? `${missing.slice(0, -1).join(', ')} and ${missing.at(-1)}` : missing[0];
      setStatus(`Please add ${list}.`, false);
      const first = !data.name.trim() ? 'name' : !data.email.trim() ? 'email' : 'message';
      form.elements[first].focus();
      return;
    }
    if (!form.elements.email.checkValidity()) {
      setStatus('That email address doesn’t look quite right.', false);
      form.elements.email.focus();
      return;
    }

    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    setStatus('Sending…', true);
    try {
      await sendJson('/api/enquiries', 'POST', data);
      const card = document.getElementById('form-card');
      card.replaceChildren(h('div', { class: 'thanks', tabindex: '-1' },
        h('img', { src: '/img/keyring-fern.svg', alt: '', width: 90, height: 90 }),
        h('h2', {}, 'Thank you!'),
        h('p', {}, `Your message is on its way, ${data.name.trim().split(' ')[0]}. I’ll get back to you at ${data.email.trim()} within a few days.`),
        h('a', { class: 'btn btn--ghost', href: '/portfolio' }, 'Browse the portfolio while you wait')));
      card.querySelector('.thanks').focus();
    } catch (err) {
      setStatus(err.message, false);
      button.disabled = false;
    }
  });
})();
