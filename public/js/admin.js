// Admin page: log in, manage the markets calendar, read enquiries.
'use strict';

(function () {
  const { h, getJson, sendJson, dateText, timeText, isUpcoming, fmt } = window.Site;
  const $ = (id) => document.getElementById(id);

  const loginView = $('login-view');
  const adminView = $('admin-view');
  const marketForm = $('market-form');
  const marketStatus = $('market-status');
  let markets = [];
  let messages = [];
  let toastTimer;

  function toast(text, isError) {
    const el = $('toast');
    el.textContent = text;
    el.className = `toast is-visible${isError ? ' toast--error' : ''}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-visible'), 3200);
  }

  // Any 401 means the session ran out: go back to the login screen.
  async function call(fn) {
    try {
      return await fn();
    } catch (err) {
      if (err.status === 401) {
        showLogin();
        toast('Please log in again', true);
      } else {
        toast(err.message, true);
      }
      throw err;
    }
  }

  // ------------------------------------------------------------ login

  function showLogin() {
    adminView.hidden = true;
    loginView.hidden = false;
    $('password').focus();
  }

  async function showAdmin() {
    loginView.hidden = true;
    adminView.hidden = false;
    await Promise.all([loadMarkets(), loadPortfolio(), loadMessages()]);
  }

  $('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const status = $('login-status');
    status.textContent = '';
    try {
      await sendJson('/api/login', 'POST', { password: $('password').value });
      $('password').value = '';
      await showAdmin();
    } catch (err) {
      status.textContent = err.message;
    }
  });

  $('logout').addEventListener('click', async () => {
    await sendJson('/api/logout', 'POST', {}).catch(() => {});
    showLogin();
  });

  // ------------------------------------------------------------ tabs

  const tabs = [$('tab-markets'), $('tab-portfolio'), $('tab-messages')];
  function selectTab(tab) {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      $(t.getAttribute('aria-controls')).hidden = !on;
    }
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => selectTab(tab));
    tab.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
        selectTab(next);
        next.focus();
      }
    });
  });

  // ------------------------------------------------------------ markets

  async function loadMarkets() {
    markets = await call(() => getJson('/api/markets'));
    renderMarkets();
  }

  function marketItem(m) {
    const place = [m.venue, m.town].filter(Boolean).join(', ');
    const editing = marketForm.elements.id.value === m.id;
    return h('li', { class: `admin-item${editing ? ' is-editing' : ''}` },
      h('div', {},
        h('h3', {}, m.title),
        h('p', {}, [dateText(m), timeText(m)].filter(Boolean).join(' · ')),
        place && h('p', {}, place)),
      h('div', { class: 'admin-item__actions' },
        h('button', { type: 'button', class: 'btn btn--ghost btn--small', onclick: () => editMarket(m) }, 'Edit'),
        h('button', { type: 'button', class: 'btn btn--danger btn--small', onclick: () => deleteMarket(m) }, 'Delete')));
  }

  function renderMarkets() {
    const upcoming = markets.filter(isUpcoming);
    const past = markets.filter((m) => !isUpcoming(m)).reverse();
    $('admin-upcoming').replaceChildren(...(upcoming.length
      ? upcoming.map(marketItem)
      : [h('li', { class: 'empty' }, 'No upcoming markets yet. Add one with the form.')]));
    $('admin-past').replaceChildren(...(past.length
      ? past.slice(0, 20).map(marketItem)
      : [h('li', { class: 'empty' }, 'Past markets will show here.')]));
  }

  function resetMarketForm() {
    marketForm.reset();
    marketForm.elements.id.value = '';
    $('market-form-title').textContent = 'Add a market';
    $('market-submit').textContent = 'Add to calendar';
    $('market-cancel').hidden = true;
    marketStatus.textContent = '';
    renderMarkets();
  }

  function editMarket(m) {
    for (const key of ['id', 'title', 'date', 'endDate', 'startTime', 'endTime', 'venue', 'town', 'link', 'notes']) {
      marketForm.elements[key].value = m[key] || '';
    }
    $('market-form-title').textContent = 'Edit market';
    $('market-submit').textContent = 'Save changes';
    $('market-cancel').hidden = false;
    marketStatus.textContent = '';
    renderMarkets();
    marketForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('m-title').focus({ preventScroll: true });
  }

  async function deleteMarket(m) {
    if (!window.confirm(`Delete “${m.title}” on ${dateText(m)}? This can’t be undone.`)) return;
    await call(() => sendJson(`/api/markets/${encodeURIComponent(m.id)}`, 'DELETE'));
    if (marketForm.elements.id.value === m.id) resetMarketForm();
    toast('Market deleted');
    await loadMarkets();
  }

  $('market-cancel').addEventListener('click', resetMarketForm);

  marketForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    marketStatus.textContent = '';
    const data = Object.fromEntries(new FormData(marketForm));
    if (!data.title.trim() || !data.date) {
      marketStatus.textContent = 'Please add at least a name and a date.';
      return;
    }
    const id = data.id;
    delete data.id;
    const button = $('market-submit');
    button.disabled = true;
    try {
      if (id) {
        await call(() => sendJson(`/api/markets/${encodeURIComponent(id)}`, 'PUT', data));
        toast('Changes saved');
      } else {
        await call(() => sendJson('/api/markets', 'POST', data));
        toast('Added to the calendar');
      }
      resetMarketForm();
      await loadMarkets();
    } catch (err) {
      if (err.status !== 401) marketStatus.textContent = err.message;
    } finally {
      button.disabled = false;
    }
  });


  // ------------------------------------------------------------ portfolio

  const pieceForm = $('piece-form');
  const pieceStatus = $('piece-status');
  const photoInput = $('p-photo');
  let pieces = [];
  let previewUrl = null;

  async function loadPortfolio() {
    pieces = await call(() => getJson('/api/portfolio'));
    renderPortfolio();
  }

  function renderPortfolio() {
    const categories = [...new Set(pieces.map((p) => p.category).filter(Boolean))];
    $('p-categories').replaceChildren(...categories.map((c) => h('option', { value: c })));

    if (!pieces.length) {
      $('admin-portfolio').replaceChildren(h('li', { class: 'empty' }, 'No pieces yet. Add your first one with the form.'));
      return;
    }
    const editingId = pieceForm.elements.id.value;
    $('admin-portfolio').replaceChildren(...pieces.map((p, i) => h('li', { class: `admin-item admin-item--thumb${p.id === editingId ? ' is-editing' : ''}` },
      h('img', { class: 'thumb', src: p.image, alt: '', loading: 'lazy' }),
      h('div', {},
        h('h3', {}, p.title),
        p.category && h('span', { class: 'tag' }, p.category),
        p.description && h('p', { class: 'clamp' }, p.description)),
      h('div', { class: 'admin-item__actions' },
        h('button', { type: 'button', class: 'icon-btn icon-btn--small', 'aria-label': `Move ${p.title} up`, disabled: i === 0, onclick: () => movePiece(p, 'up'), html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6"/></svg>' }),
        h('button', { type: 'button', class: 'icon-btn icon-btn--small', 'aria-label': `Move ${p.title} down`, disabled: i === pieces.length - 1, onclick: () => movePiece(p, 'down'), html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>' }),
        h('button', { type: 'button', class: 'btn btn--ghost btn--small', onclick: () => editPiece(p) }, 'Edit'),
        h('button', { type: 'button', class: 'btn btn--danger btn--small', onclick: () => deletePiece(p) }, 'Delete')))));
  }

  function showPreview(src) {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = src && src.startsWith('blob:') ? src : null;
    $('p-preview').hidden = !src;
    $('p-empty').hidden = Boolean(src);
    if (src) $('p-preview').src = src;
    else $('p-preview').removeAttribute('src');
  }

  photoInput.addEventListener('change', () => {
    const file = photoInput.files[0];
    if (file) showPreview(URL.createObjectURL(file));
    else showPreview(pieceForm.dataset.currentImage || null);
  });

  function resetPieceForm() {
    pieceForm.reset();
    pieceForm.elements.id.value = '';
    delete pieceForm.dataset.currentImage;
    showPreview(null);
    $('piece-form-title').textContent = 'Add a portfolio piece';
    $('piece-submit').textContent = 'Add to portfolio';
    $('piece-cancel').hidden = true;
    pieceStatus.textContent = '';
    renderPortfolio();
  }

  function editPiece(p) {
    pieceForm.reset();
    pieceForm.elements.id.value = p.id;
    pieceForm.elements.title.value = p.title || '';
    pieceForm.elements.category.value = p.category || '';
    pieceForm.elements.description.value = p.description || '';
    pieceForm.dataset.currentImage = p.image;
    showPreview(p.image);
    $('piece-form-title').textContent = 'Edit portfolio piece';
    $('piece-submit').textContent = 'Save changes';
    $('piece-cancel').hidden = false;
    pieceStatus.textContent = '';
    renderPortfolio();
    pieceForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('p-title').focus({ preventScroll: true });
  }

  async function movePiece(p, direction) {
    await call(() => sendJson(`/api/portfolio/${encodeURIComponent(p.id)}/move`, 'POST', { direction }));
    await loadPortfolio();
  }

  async function deletePiece(p) {
    if (!window.confirm(`Delete “${p.title}” from the portfolio? This can’t be undone.`)) return;
    await call(() => sendJson(`/api/portfolio/${encodeURIComponent(p.id)}`, 'DELETE'));
    if (pieceForm.elements.id.value === p.id) resetPieceForm();
    toast('Piece deleted');
    await loadPortfolio();
  }

  // Shrink big phone photos before uploading. Redrawing the photo also drops hidden
  // details such as GPS location.
  async function preparePhoto(file) {
    let bitmap;
    try {
      bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      throw new Error('That photo couldn’t be opened. Please choose a JPEG or PNG (on iPhone, set Camera › Formats to “Most Compatible”, or share the photo first).');
    }
    const MAX = 1600;
    const scale = Math.min(1, MAX / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff'; // transparent PNGs get a white background
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (!blob) throw new Error('That photo couldn’t be prepared – please try another');
    return blob;
  }

  $('piece-cancel').addEventListener('click', resetPieceForm);

  pieceForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    pieceStatus.textContent = '';
    const id = pieceForm.elements.id.value;
    const file = photoInput.files[0];
    const data = {
      title: pieceForm.elements.title.value,
      category: pieceForm.elements.category.value,
      description: pieceForm.elements.description.value,
      image: pieceForm.dataset.currentImage || '',
    };
    if (!file && !data.image) {
      pieceStatus.textContent = 'Please choose a photo.';
      return;
    }
    if (!data.title.trim()) {
      pieceStatus.textContent = 'Please add a title.';
      $('p-title').focus();
      return;
    }
    const button = $('piece-submit');
    button.disabled = true;
    try {
      if (file) {
        button.textContent = 'Uploading photo…';
        const blob = await preparePhoto(file);
        const uploaded = await call(() => getJson('/api/uploads', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob }));
        data.image = uploaded.url;
      }
      if (id) {
        await call(() => sendJson(`/api/portfolio/${encodeURIComponent(id)}`, 'PUT', data));
        toast('Changes saved');
      } else {
        await call(() => sendJson('/api/portfolio', 'POST', data));
        toast('Added to the portfolio');
      }
      resetPieceForm();
      await loadPortfolio();
    } catch (err) {
      if (err.status !== 401) pieceStatus.textContent = err.message;
    } finally {
      button.disabled = false;
      button.textContent = pieceForm.elements.id.value ? 'Save changes' : 'Add to portfolio';
    }
  });

  // ------------------------------------------------------------ messages

  const received = fmt({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const TYPE_LABEL = { commission: 'Commission', keyring: 'Keyring order', other: 'General' };

  async function loadMessages() {
    messages = await call(() => getJson('/api/enquiries'));
    renderMessages();
  }

  function renderMessages() {
    const unread = messages.filter((m) => !m.read).length;
    const counter = $('unread-count');
    counter.textContent = unread;
    counter.hidden = unread === 0;

    if (!messages.length) {
      $('messages').replaceChildren(h('li', { class: 'empty' }, 'No messages yet. Enquiries from the contact page will appear here.'));
      return;
    }
    $('messages').replaceChildren(...messages.map((m) => {
      const details = [
        TYPE_LABEL[m.type] || 'General',
        m.product && `Keyring: ${m.product}`,
        m.size && `Size: ${m.size}`,
        m.budget && `Budget: ${m.budget}`,
        m.town && `Area: ${m.town}`,
      ].filter(Boolean);
      const replySubject = encodeURIComponent(m.type === 'commission' ? 'Your terrarium commission' : 'Your message');
      return h('li', { class: `admin-item message${m.read ? '' : ' is-unread'}` },
        h('div', { class: 'message__head' },
          h('h3', {}, m.name),
          h('p', {}, received.format(new Date(m.receivedAt)))),
        h('p', {},
          h('a', { href: `mailto:${m.email}?subject=${replySubject}` }, m.email),
          m.phone ? ` · ${m.phone}` : ''),
        h('div', { class: 'message__details' }, ...details.map((d) => h('span', { class: 'tag' }, d))),
        h('p', { class: 'message__body' }, m.message),
        h('div', { class: 'admin-item__actions' },
          h('a', { class: 'btn btn--small', href: `mailto:${m.email}?subject=${replySubject}` }, 'Reply by email'),
          h('button', { type: 'button', class: 'btn btn--ghost btn--small', onclick: () => markRead(m, !m.read) }, m.read ? 'Mark unread' : 'Mark as read'),
          h('button', { type: 'button', class: 'btn btn--danger btn--small', onclick: () => deleteMessage(m) }, 'Delete')));
    }));
  }

  async function markRead(m, read) {
    await call(() => sendJson(`/api/enquiries/${encodeURIComponent(m.id)}`, 'PATCH', { read }));
    m.read = read;
    renderMessages();
  }

  async function deleteMessage(m) {
    if (!window.confirm(`Delete the message from ${m.name}? This can’t be undone.`)) return;
    await call(() => sendJson(`/api/enquiries/${encodeURIComponent(m.id)}`, 'DELETE'));
    messages = messages.filter((x) => x !== m);
    renderMessages();
    toast('Message deleted');
  }

  // ------------------------------------------------------------ start

  getJson('/api/session')
    .then((s) => (s.authenticated ? showAdmin() : showLogin()))
    .catch(showLogin);
})();
