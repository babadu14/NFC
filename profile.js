(() => {
  'use strict';
  const byId = id => document.getElementById(id), account = window.NfcAccount;
  const siteBase = new URL('.', document.currentScript.src);
  if (!account || !byId('profile-workspace')) return;
  const list = byId('profile-order-list'), more = byId('profile-orders-more'), feedback = byId('profile-orders-status');
  let activeUser = null, generation = 0, cursor = null, loading = false, refreshing = false, view = 'current';
  let initialized = false, deleting = false, deleteContext = null;
  const deleteDialog = byId('profile-delete-dialog');
  const customerName = name => window.NfcNames?.display(name) || name;
  const snapshots = new WeakMap();
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const literal = (tag, className, text) => { const node = make(tag, className, text); node.setAttribute('translate', 'no'); return node; };
  const money = amount => Number(amount).toLocaleString('en-US') + ' ₾';
  function dateText(date) {
    return new Intl.DateTimeFormat(document.documentElement.lang === 'ka' ? 'ka-GE' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tbilisi' }).format(new Date(date));
  }
  function dateNode(date) {
    const node = literal('time', '', dateText(date)); node.dateTime = date; return node;
  }
  function detailRow(label, value, isLiteral = false) {
    const row = make('div'); row.append(make('dt', '', label), isLiteral ? literal('dd', '', value || '—') : make('dd', '', value || '—')); return row;
  }
  function animateOrderDetails(row, summary, content, label) {
    let expanded = row.open, animation = null;
    function reflect() {
      label.textContent = expanded ? 'Close order' : 'View order';
      summary.setAttribute('aria-expanded', String(expanded));
      content.inert = !expanded;
      row.classList.toggle('is-closing', !expanded && row.open);
    }
    function settle() {
      row.open = expanded;
      row.style.height = '';
      row.classList.remove('is-closing');
      reflect();
    }
    summary.addEventListener('click', event => {
      event.preventDefault();
      const start = row.getBoundingClientRect().height;
      expanded = !expanded;
      const previous = animation; animation = null;
      if (previous) previous.cancel();
      if (typeof row.animate !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches || start <= 0) { settle(); return; }
      row.style.height = start + 'px';
      // Keep native details open until a closing animation has finished.
      row.open = true; reflect();
      const style = getComputedStyle(row);
      const border = (parseFloat(style.borderTopWidth) || 0) + (parseFloat(style.borderBottomWidth) || 0);
      const end = summary.getBoundingClientRect().height + border + (expanded ? content.getBoundingClientRect().height : 0);
      const next = row.animate([{ height: start + 'px' }, { height: end + 'px' }], { duration: 320, easing: 'cubic-bezier(.2, .7, .2, 1)', fill: 'forwards' });
      animation = next;
      const finish = () => {
        if (animation !== next) return;
        animation = null; settle(); next.cancel();
      };
      next.onfinish = finish; next.oncancel = finish;
    });
    row.addEventListener('toggle', () => { if (!animation) { expanded = row.open; reflect(); } });
    reflect();
  }
  function orderRow(order) {
    const row = make('details', 'profile-order'), summary = make('summary', 'profile-order-summary');
    row.dataset.number = String(order.number); row.dataset.id = String(order.id ?? order.number); snapshots.set(row, JSON.stringify(order));
    const identity = make('span', 'profile-order-identity'), title = make('span', 'profile-order-number');
    title.append(make('span', '', 'Order'), literal('span', '', String(order.number)));
    identity.append(title, dateNode(order.orderedAt));
    if (Number.isSafeInteger(order.id) && order.id > 0) {
      const reference = make('span', 'profile-order-reference'); reference.append(make('span', '', 'Order ID:'), literal('span', '', 'HRF' + order.id + 'C')); identity.append(reference);
    }
    const statusNames = { reviewing: 'Being reviewed', confirmed: 'Confirmed', gathering: 'Gathering', ready_to_ship: 'Ready to Ship', delivered: 'Delivered', sending: 'Processing request', failed: 'Not sent', processing: 'In progress', completed: 'Completed', cancelled: 'Cancelled' };
    const statusKey = Object.hasOwn(statusNames, order.status) ? order.status : 'sending';
    const statusClass = 'profile-order-status profile-order-status-' + statusKey;
    const summaryStatus = make('span', statusClass + ' profile-order-summary-status', statusNames[statusKey]);
    const amount = literal('strong', 'profile-order-total', money(order.total)), toggle = make('span', 'profile-order-toggle');
    const toggleLabel = make('span', 'profile-order-toggle-label', 'View order');
    const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    arrow.setAttribute('viewBox', '0 0 24 24'); arrow.setAttribute('aria-hidden', 'true'); arrow.setAttribute('focusable', 'false'); arrow.classList.add('profile-order-chevron');
    const arrowPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    arrowPath.setAttribute('d', 'm6 9 6 6 6-6'); arrowPath.setAttribute('fill', 'none'); arrowPath.setAttribute('stroke', 'currentColor'); arrowPath.setAttribute('stroke-width', '2'); arrowPath.setAttribute('stroke-linecap', 'round'); arrowPath.setAttribute('stroke-linejoin', 'round'); arrow.append(arrowPath);
    toggle.append(toggleLabel, arrow);
    summary.append(identity, summaryStatus, amount, toggle); row.append(summary);
    const content = make('div', 'profile-order-content'), meta = make('div', 'profile-order-meta');
    const status = make('div'); status.append(make('span', 'profile-order-label', 'Order status'));
    status.append(make('strong', statusClass, statusNames[statusKey]));
    const placed = make('div'); placed.append(make('span', 'profile-order-label', 'Ordered on'), dateNode(order.orderedAt));
    const delivery = make('div'); delivery.append(make('span', 'profile-order-label', 'Delivery time'), order.deliveryAt ? dateNode(order.deliveryAt) : make('span', '', order.status === 'cancelled' ? 'Not applicable' : ['delivered', 'completed'].includes(order.status) ? 'Not recorded' : 'To be arranged'));
    meta.append(status, placed, delivery);
    content.append(meta, make('h3', '', 'Items ordered'));
    const items = make('ul', 'profile-order-items');
    for (const item of order.items) {
      const line = make('li'), picture = make('span', 'profile-item-picture');
      const design = window.NfcOrderCart?.designs[item.id.replace(/^ready-/, '')];
      if (item.kind === 'ready' && design) {
        const image = make('img'); image.src = new URL('assets/' + design.image, siteBase).href; image.alt = ''; image.loading = 'lazy'; picture.append(image);
      } else picture.append(make('span', '', 'NFC'));
      const copy = make('div', 'profile-item-copy');
      copy.append(item.kind === 'custom' ? literal('h4', '', item.name) : make('h4', '', item.name));
      copy.append(make('p', '', item.backing === 'without' ? 'Without backing' : 'With 3M backing'));
      const quantity = make('p', 'profile-item-quantity'); quantity.append(make('span', '', 'Quantity'), literal('span', '', String(item.quantity)), literal('span', '', '× ' + money(item.unitPrice))); copy.append(quantity);
      line.append(picture, copy, literal('strong', '', money(item.subtotal))); items.append(line);
    }
    content.append(items);
    const information = make('dl', 'profile-order-details');
    const nameRow = detailRow('Name', customerName(order.customer.name), true); nameRow.querySelector('dd').dataset.customerName = order.customer.name;
    information.append(nameRow, detailRow('Email', order.customer.email, true), detailRow('City', order.customer.city), detailRow('Address', order.customer.address, true));
    if (order.destination) {
      const destination = make('div'), value = make('dd'), link = literal('a', '', order.destination);
      try { const url = new URL(order.destination); if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) { link.href = url.href; link.target = '_blank'; link.rel = 'noopener noreferrer'; } } catch (_) { /* Keep an invalid saved destination as text. */ }
      value.append(link); destination.append(make('dt', '', 'Tap destination'), value); information.append(destination);
    }
    const total = detailRow('Total price', money(order.total), true); total.className = 'profile-order-grand-total'; information.append(total); content.append(information); row.append(content);
    if (view === 'past' && order.canDelete && Number.isSafeInteger(order.id) && order.id > 0) {
      const actions = make('div', 'profile-history-actions'), remove = make('button', 'profile-delete-button', 'Delete order'); remove.type = 'button';
      remove.addEventListener('click', () => openDelete(order)); actions.append(remove); content.append(actions);
    }
    animateOrderDetails(row, summary, content, toggleLabel);
    return row;
  }
  function updateEmptyState() {
    byId('profile-orders-empty').hidden = list.children.length > 0;
    byId('profile-empty-title').textContent = view === 'past' ? 'No past orders yet.' : 'Your next tap starts here.';
    byId('profile-empty-copy').textContent = view === 'past' ? 'Delivered orders will appear here.' : 'Your orders will appear here after you send a request.';
  }
  async function loadOrders(reset = false) {
    if (deleting) return;
    if (loading && !reset) return;
    if (refreshing) generation++;
    if (reset) { list.replaceChildren(); cursor = null; byId('profile-orders-empty').hidden = true; }
    const version = generation, owner = activeUser;
    loading = true; more.hidden = true; byId('profile-orders-retry').hidden = true; feedback.textContent = '';
    try {
      const result = await account.orders(cursor, view);
      if (generation !== version || account.state.user?.id !== owner) return;
      for (const order of result.orders) list.append(orderRow(order));
      cursor = result.nextCursor; more.hidden = cursor === null;
      updateEmptyState();
      feedback.textContent = '';
      const visiblePanel = list.children.length ? list : byId('profile-orders-empty');
      if (reset && typeof visiblePanel.animate === 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches) visiblePanel.animate([{ opacity: 0, transform: 'translateY(28px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 700, easing: 'cubic-bezier(.25, .1, .25, 1)' });
    } catch (error) {
      if (generation !== version) return;
      feedback.textContent = error.message; byId('profile-orders-retry').hidden = false;
    } finally { if (generation === version) loading = false; }
  }
  async function refreshOrders() {
    if (loading || refreshing || deleting || deleteDialog?.open || !activeUser || document.hidden) return;
    const version = generation, owner = activeUser, target = Math.max(20, list.children.length);
    refreshing = true;
    try {
      const orders = []; let next = null;
      do {
        const result = await account.orders(next, view);
        if (generation !== version || account.state.user?.id !== owner) return;
        orders.push(...result.orders); next = result.nextCursor;
      } while (next !== null && orders.length < target);
      const previous = [...list.children];
      if (previous.length !== orders.length || orders.some((order, index) => snapshots.get(previous[index]) !== JSON.stringify(order))) {
        const existing = new Map(previous.map(row => [row.dataset.id, row]));
        const focus = document.activeElement, focusRow = focus?.closest('.profile-order'), fragment = document.createDocumentFragment();
        for (const order of orders) {
          const old = existing.get(String(order.id ?? order.number));
          const row = old && snapshots.get(old) === JSON.stringify(order) ? old : orderRow(order);
          if (row !== old && old?.open) row.open = old.querySelector('summary').getAttribute('aria-expanded') !== 'false';
          fragment.append(row);
        }
        list.replaceChildren(fragment);
        if (focusRow && document.contains(focus)) focus.focus({ preventScroll: true });
        else if (focusRow && focus?.matches('summary')) [...list.children].find(row => row.dataset.id === focusRow.dataset.id)?.querySelector('summary').focus({ preventScroll: true });
      }
      cursor = next; more.hidden = cursor === null;
      feedback.textContent = ''; byId('profile-orders-retry').hidden = true; updateEmptyState();
    } catch (_) { /* Keep the current order information during a temporary connection failure. */ }
    finally { refreshing = false; }
  }
  function sync() {
    if (!initialized) return;
    const user = account.state.user;
    if (account.state.error) { byId('profile-workspace').hidden = true; byId('profile-feedback').textContent = account.state.error; byId('profile-retry').hidden = false; return; }
    byId('profile-retry').hidden = true;
    if (!user) {
      generation++; activeUser = null; closeDelete(true); setDeleting(false); list.replaceChildren(); byId('profile-workspace').hidden = true;
      const url = new URL('../account/index.html', location.href); url.searchParams.set('mode', 'signin'); url.searchParams.set('returnTo', 'profile'); url.searchParams.set('lang', document.documentElement.lang === 'ka' ? 'ka' : 'en'); location.replace(url.href); return;
    }
    byId('profile-feedback').textContent = ''; byId('profile-workspace').hidden = false;
    for (const [id, value] of Object.entries({ 'profile-full-name': user.firstName + ' ' + user.lastName, 'profile-email': user.email, 'profile-city': user.city, 'profile-address': user.address, 'profile-business': user.businessName, 'profile-code': user.businessCode })) byId(id).textContent = value || '—';
    byId('profile-type').textContent = user.accountType === 'legal' ? 'Legal entity' : 'Individual';
    byId('profile-full-name').dataset.customerName = user.firstName + ' ' + user.lastName;
    byId('profile-full-name').textContent = customerName(user.firstName + ' ' + user.lastName);
    byId('profile-business-row').hidden = byId('profile-code-row').hidden = user.accountType !== 'legal';
    if (activeUser !== user.id) { generation++; activeUser = user.id; loading = false; closeDelete(true); setDeleting(false); void loadOrders(true); }
  }
  more.addEventListener('click', () => { void loadOrders(); });
  const tabs = [...document.querySelectorAll('[data-order-view]')];
  function selectView(tab) {
    if (deleting || view === tab.dataset.orderView) return;
    view = tab.dataset.orderView; generation++;
    tab.closest('.profile-order-tabs').dataset.view = view;
    for (const button of tabs) { button.setAttribute('aria-selected', String(button === tab)); button.tabIndex = button === tab ? 0 : -1; }
    list.setAttribute('aria-labelledby', tab.id);
    if (activeUser) void loadOrders(true);
  }
  for (const tab of tabs) {
    tab.addEventListener('click', () => selectView(tab));
    tab.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault(); const next = event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs[1] : tabs[tab === tabs[0] ? 1 : 0]; selectView(next); next.focus();
    });
  }
  byId('profile-orders-retry').addEventListener('click', () => { void loadOrders(true); });
  byId('profile-retry').addEventListener('click', async () => { await account.refresh(); sync(); });
  function setDeleting(value) {
    deleting = value;
    for (const button of document.querySelectorAll('[data-order-view], .profile-delete-button, #profile-delete-dialog button, #profile-orders-more, #profile-orders-retry')) button.disabled = value;
    deleteDialog?.setAttribute('aria-busy', String(value));
  }
  function openDelete(order) {
    if (deleting || loading || view !== 'past' || !account.state.user || !deleteDialog) return;
    generation++; deleteContext = { id: order.id, owner: account.state.user.id };
    byId('profile-delete-id').textContent = 'HRF' + order.id + 'C'; byId('profile-delete-error').textContent = ''; deleteDialog.showModal();
  }
  function closeDelete(force = false) {
    if (deleting && !force) return;
    if (deleteDialog?.open) deleteDialog.close(); deleteContext = null;
  }
  byId('profile-delete-close')?.addEventListener('click', () => closeDelete());
  byId('profile-delete-back')?.addEventListener('click', () => closeDelete());
  deleteDialog?.addEventListener('cancel', event => { event.preventDefault(); closeDelete(); });
  deleteDialog?.addEventListener('close', () => { if (!deleteDialog.open) deleteContext = null; });
  deleteDialog?.addEventListener('click', event => {
    const rect = deleteDialog.getBoundingClientRect();
    if (event.target === deleteDialog && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) closeDelete();
  });
  byId('profile-delete-confirm')?.addEventListener('click', async () => {
    const context = deleteContext; if (deleting || !context || account.state.user?.id !== context.owner) return;
    const version = ++generation; setDeleting(true); byId('profile-delete-error').textContent = '';
    try {
      await account.request('delete-order', { id: context.id });
      if (generation !== version || account.state.user?.id !== context.owner) return;
      [...list.children].find(row => row.dataset.id === String(context.id))?.remove(); closeDelete(true); setDeleting(false);
      if (!list.children.length && cursor !== null) await loadOrders();
      if (generation !== version || account.state.user?.id !== context.owner) return;
      updateEmptyState(); feedback.textContent = 'The order was removed from your history.'; byId('profile-tab-past').focus({ preventScroll: true });
    } catch (error) { if (generation === version) byId('profile-delete-error').textContent = error.message; }
    finally { if (generation === version) setDeleting(false); }
  });
  window.addEventListener('nfc-account-change', sync);
  window.addEventListener('focus', () => { void refreshOrders(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void refreshOrders(); });
  setInterval(() => { void refreshOrders(); }, 30000);
  window.addEventListener('nfc-language-change', () => {
    for (const node of list.querySelectorAll('time')) node.textContent = dateText(node.dateTime);
    for (const node of document.querySelectorAll('[data-customer-name]')) node.textContent = customerName(node.dataset.customerName);
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) { byId('profile-workspace').hidden = true; activeUser = null; generation++; void account.refresh(); }
  });
  Promise.all([account.ready, window.NfcNames?.ready]).then(() => { initialized = true; sync(); });
})();
