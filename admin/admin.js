(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const endpoint = new URL('api.php', document.currentScript.src);
  const stockDialog = byId('admin-stock-dialog');
  const stockInput = byId('admin-stock-quantity');
  const stockCounts = document.querySelectorAll('[data-stock-count]');
  const words = {
    'Administration': 'ადმინისტრაცია', 'Welcome back.': 'მოგესალმებით.',
    'Sign in to view website orders.': 'შედით საიტის შეკვეთების სანახავად.',
    'Username': 'მომხმარებლის სახელი', 'Password': 'პაროლი', 'Sign in': 'შესვლა', 'Sign out': 'გასვლა',
    'Show password': 'პაროლის ჩვენება', 'Hide password': 'პაროლის დამალვა', 'Language': 'ენა',
    'Orders': 'შეკვეთები', 'Order': 'შეკვეთა', 'Orders received through the website.': 'ვებსაიტიდან მიღებული შეკვეთები.',
    'Refresh': 'განახლება', 'Load more orders': 'მეტი შეკვეთის ჩვენება', 'Showing': 'ნაჩვენებია',
    'Order ID': 'შეკვეთის ID', 'Search by customer name': 'მომხმარებლის სახელით ძიება', 'Search': 'ძიება', 'Clear search': 'ძიების გასუფთავება',
    'Filters': 'ფილტრები', 'Search by': 'ძიების კრიტერიუმი', 'Customer name': 'მომხმარებლის სახელი', 'Date of order': 'შეკვეთის თარიღი',
    'Search by order ID': 'შეკვეთის ID-ით ძიება', 'Search by order date': 'შეკვეთის თარიღით ძიება', 'Sort by': 'დალაგება',
    'Date: oldest first': 'თარიღი: ჯერ ძველი', 'Date: newest first': 'თარიღი: ჯერ ახალი', 'Price: low to high': 'ფასი: ზრდადობით', 'Price: high to low': 'ფასი: კლებადობით',
    'Minimum price (₾)': 'მინიმალური ფასი (₾)', 'Maximum price (₾)': 'მაქსიმალური ფასი (₾)', 'Reset filters': 'ფილტრების გასუფთავება',
    'Choose valid search filters.': 'აირჩიეთ ძიების სწორი ფილტრები.', 'Enter a valid order ID, such as HRF1C.': 'შეიყვანეთ შეკვეთის სწორი ID, მაგალითად HRF1C.',
    'Choose a valid order date.': 'აირჩიეთ შეკვეთის სწორი თარიღი.', 'Enter a valid price range.': 'შეიყვანეთ ფასის სწორი დიაპაზონი.',
    'Try another order ID.': 'სცადეთ შეკვეთის სხვა ID.', 'Try another date.': 'სცადეთ სხვა თარიღი.', 'Try different filters.': 'სცადეთ სხვა ფილტრები.',
    'No matching orders.': 'შესაბამისი შეკვეთები ვერ მოიძებნა.', 'Try another customer name.': 'სცადეთ მომხმარებლის სხვა სახელი.',
    'Enter a customer name of up to 120 characters.': 'შეიყვანეთ მომხმარებლის სახელი, მაქსიმუმ 120 სიმბოლო.',
    'No orders yet.': 'შეკვეთები ჯერ არ არის.', 'New website orders will appear here.': 'ვებსაიტიდან მიღებული ახალი შეკვეთები აქ გამოჩნდება.',
    'Order status': 'შეკვეთის სტატუსი', 'Ordered on': 'შეკვეთის დრო', 'Delivery time': 'მიწოდების დრო',
    'Digital menu requested': 'ციფრული მენიუ მოთხოვნილია',
    'Single image menu': 'მენიუ ერთ სურათად',
    'Classic Multilingual Menu': 'კლასიკური მრავალენოვანი მენიუ',
    'Website + Multilingual Menu': 'ვებსაიტი და მრავალენოვანი მენიუ',
    'More details': 'დამატებითი დეტალები',
    'Being reviewed': 'განიხილება', 'Gathering': 'კომპლექტდება', 'Ready to Ship': 'მზადაა გასაგზავნად', 'Delivered': 'მიწოდებულია',
    'Current orders': 'მიმდინარე შეკვეთები', 'Past orders': 'წინა შეკვეთები',
    'Deleted orders': 'წაშლილი შეკვეთები', 'No deleted orders.': 'წაშლილი შეკვეთები არ არის.',
    'Stock:': 'მარაგი:', 'Change stock': 'მარაგის შეცვლა',
    'Available stock': 'მარაგში დარჩა', 'New stock quantity': 'მარაგის ახალი რაოდენობა',
    'Save stock': 'მარაგის შენახვა', 'Stock not set': 'რაოდენობა მიუთითებელია',
    'Enter a whole stock quantity from 0 to 999,999,999.': 'შეიყვანეთ მთელი რიცხვი 0-დან 999 999 999-მდე.',
    'Stock changed. Check the current amount and enter it again.': 'მარაგი შეიცვალა. შეამოწმეთ მიმდინარე რაოდენობა და ხელახლა შეიყვანეთ.',
    'Set the stock quantity before confirming an order.': 'შეკვეთის დადასტურებამდე შეიყვანეთ მარაგის რაოდენობა.',
    'There is not enough stock to confirm this order.': 'ამ შეკვეთის დასადასტურებლად მარაგი საკმარისი არ არის.',
    'Confirm this order before changing its fulfillment status.': 'სტატუსის შეცვლამდე დაადასტურეთ შეკვეთა.',
    'Deleted admin orders can be restored here.': 'ადმინისტრაციიდან წაშლილი შეკვეთების აღდგენა აქ შეგიძლიათ.',
    'Cancel order': 'შეკვეთის გაუქმება', 'Delete order': 'შეკვეთის წაშლა', 'Restore order': 'შეკვეთის აღდგენა',
    'Cancel this order?': 'გავაუქმოთ შეკვეთა?', 'Delete this past order?': 'წავშალოთ წინა შეკვეთა?',
    'The customer will see Cancelled, and this order will move to Past orders.': 'მომხმარებელი დაინახავს სტატუსს „გაუქმებულია“ და შეკვეთა გადავა წინა შეკვეთებში.',
    'This removes the order from admin history. You can restore it from Deleted orders. The customer’s history is kept.': 'შეკვეთა წაიშლება ადმინისტრაციის ისტორიიდან. მისი აღდგენა შეგიძლიათ წაშლილი შეკვეთებიდან. მომხმარებლის ისტორია შენარჩუნდება.',
    'Go back': 'დაბრუნება', 'Close': 'დახურვა',
    'Order cancelled.': 'შეკვეთა გაუქმებულია.', 'Order deleted. You can restore it from Deleted orders.': 'შეკვეთა წაშლილია. მისი აღდგენა შეგიძლიათ წაშლილი შეკვეთებიდან.',
    'Retry email': 'ელფოსტის ხელახლა გაგზავნა',
    'Customer email could not be sent. You can retry it.': 'ელფოსტა მომხმარებელთან ვერ გაიგზავნა. შეგიძლიათ ხელახლა სცადოთ.',
    'Customer email is waiting to be sent.': 'მომხმარებლის ელფოსტა გაგზავნას ელოდება.',
    'Customer email is being sent.': 'ელფოსტა მომხმარებელთან იგზავნება.',
    'Email delivery could not be confirmed. Refresh before retrying.': 'ელფოსტის გაგზავნა ვერ დადასტურდა. ხელახლა ცდამდე განაახლეთ გვერდი.',
    'There is no customer email to resend.': 'ხელახლა გასაგზავნი მომხმარებლის ელფოსტა არ არის.',
    'Order restored to Past orders.': 'შეკვეთა აღდგენილია წინა შეკვეთებში.',
    'Only pending orders can be cancelled.': 'შესაძლებელია მხოლოდ მიმდინარე შეკვეთების გაუქმება.',
    'Only past orders can be deleted.': 'შესაძლებელია მხოლოდ წინა შეკვეთების წაშლა.',
    'This order is not deleted.': 'ეს შეკვეთა წაშლილი არ არის.', 'This order is no longer editable.': 'ამ შეკვეთის შეცვლა აღარ შეიძლება.',
    'No past orders yet.': 'წინა შეკვეთები ჯერ არ არის.', 'Delivered orders will appear here.': 'მიწოდებული შეკვეთები აქ გამოჩნდება.',
    'Save status': 'სტატუსის შენახვა', 'Saving…': 'ინახება…', 'Status saved.': 'სტატუსი შენახულია.',
    'Order moved to Past orders.': 'შეკვეთა გადავიდა წინა შეკვეთებში.', 'Order moved to Current orders.': 'შეკვეთა გადავიდა მიმდინარე შეკვეთებში.',
    'Choose a valid order status.': 'აირჩიეთ შეკვეთის სწორი სტატუსი.', 'This order could not be found.': 'შეკვეთა ვერ მოიძებნა.',
    'This order has not been sent successfully yet.': 'ამ შეკვეთის მოთხოვნა წარმატებით ჯერ არ გაგზავნილა.',
    'This order changed. Refresh the orders and try again.': 'შეკვეთა შეიცვალა. განაახლეთ შეკვეთები და სცადეთ ხელახლა.',
    'Processing request': 'მოთხოვნა მუშავდება', 'Confirmed': 'დადასტურებულია', 'Not sent': 'არ გაიგზავნა',
    'In progress': 'მზადდება', 'Completed': 'დასრულებულია', 'Cancelled': 'გაუქმებულია',
    'To be arranged': 'შეთანხმდება', 'Not recorded': 'არ არის მითითებული', 'Not applicable': 'არ ვრცელდება',
    'Item': 'პროდუქტი', 'Quantity': 'რაოდენობა', 'Price per card': 'ბარათის ფასი', 'Subtotal': 'ჯამი',
    'With 3M backing': '3M წებოვანი ზურგით', 'Without backing': 'წებოვანი ზურგის გარეშე',
    'Name': 'სახელი', 'Email': 'ელფოსტა', 'City': 'ქალაქი', 'Address': 'მისამართი',
    'Tbilisi': 'თბილისი', 'Tap destination': 'შეხების ბმული',
    'The username or password is incorrect.': 'მომხმარებლის სახელი ან პაროლი არასწორია.',
    'Sign in to view orders.': 'შეკვეთების სანახავად შედით ანგარიშში.',
    'Please refresh the page and try again.': 'განაახლეთ გვერდი და სცადეთ ხელახლა.',
    'Administration is temporarily unavailable.': 'ადმინისტრაცია დროებით მიუწვდომელია.',
    'Too many attempts. Please wait a few minutes and try again.': 'ძალიან ბევრი მცდელობა. მოიცადეთ რამდენიმე წუთი და სცადეთ ხელახლა.',
    'Use the secure website to sign in.': 'შესასვლელად გამოიყენეთ ვებსაიტის დაცული ვერსია.',
    'Please use the sign-in form.': 'გამოიყენეთ შესვლის ფორმა.',
    'Please check your sign-in details.': 'გადაამოწმეთ შესვლის მონაცემები.',
    'Please check the order page.': 'გადაამოწმეთ შეკვეთების გვერდი.'
  };
  const statusNames = { reviewing: 'Being reviewed', confirmed: 'Confirmed', gathering: 'Gathering', ready_to_ship: 'Ready to Ship', delivered: 'Delivered', sending: 'Processing request', failed: 'Not sent', cancelled: 'Cancelled' };
  const fulfillment = ['reviewing', 'confirmed', 'gathering', 'ready_to_ship', 'delivered'];
  const pending = new Set(), drafts = new Map(), statusMessages = new Map();
  const detailMotions = new WeakMap(), entrances = new WeakMap();
  let actionContext = null, search = '', searchBy = 'customer', sortOrder = 'oldest', minPrice = '', maxPrice = '';
  const narrowed = () => search !== '' || minPrice !== '' || maxPrice !== '';
  let language = 'ka', csrf = '', user = null, rows = [], total = 0, cursor = null, generation = 0, loading = false, loginBusy = false, view = 'current', ordersSuccess = false;
  let loginMessage = '', ordersMessage = '';
  let emailMessage = '', emailWarning = false, retryEmailOrder = null, emailNoticeVersion = 0;
  let stock = null, stockDraftRevision = null, stockMessage = '';
  const query = new URL(location.href).searchParams.get('lang');
  try { const saved = localStorage.getItem('nfc-language-v2'); if (saved === 'en' || saved === 'ka') language = saved; } catch (_) {}
  if (query === 'en' || query === 'ka') language = query;
  const t = text => language === 'ka' ? words[text] || text : text;
  const customerName = name => window.NfcNames?.display(name, language) || name;
  const make = (tag, className = '', text) => { const node = document.createElement(tag); node.className = className; if (text !== undefined) node.textContent = text; return node; };
  const money = value => Number(value).toLocaleString('en-US') + ' ₾';
  const date = value => new Intl.DateTimeFormat(language === 'ka' ? 'ka-GE' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tbilisi' }).format(new Date(value));
  const detail = (label, value) => { const node = make('div'); node.append(make('dt', '', t(label)), make('dd', '', value || '—')); return node; };
  const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  function rise(node) {
    entrances.get(node)?.cancel();
    if (typeof node.animate !== 'function' || reducedMotion()) return;
    const motion = node.animate([{ opacity: 0, transform: 'translateY(28px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 700, easing: 'cubic-bezier(.25,.1,.25,1)' });
    entrances.set(node, motion);
    motion.onfinish = motion.oncancel = () => { if (entrances.get(node) === motion) entrances.delete(node); };
  }
  function animateDetails(row, summary, content) {
    let expanded = row.open, animation = null;
    function reflect() {
      summary.setAttribute('aria-expanded', String(expanded)); content.inert = !expanded;
      row.classList.toggle('is-closing', !expanded && row.open);
    }
    function settle() { row.open = expanded; row.style.height = ''; row.classList.remove('is-closing'); reflect(); }
    summary.addEventListener('click', event => {
      event.preventDefault(); const start = row.getBoundingClientRect().height; expanded = !expanded;
      const previous = animation; animation = null; previous?.cancel();
      if (typeof row.animate !== 'function' || reducedMotion() || start <= 0) { settle(); return; }
      row.style.height = start + 'px'; row.open = true; reflect();
      const style = getComputedStyle(row), border = (parseFloat(style.borderTopWidth) || 0) + (parseFloat(style.borderBottomWidth) || 0);
      const end = summary.getBoundingClientRect().height + border + (expanded ? content.getBoundingClientRect().height : 0);
      const next = row.animate([{ height: start + 'px' }, { height: end + 'px' }], { duration: 380, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'forwards' });
      animation = next;
      const finish = () => { if (animation !== next) return; animation = null; settle(); next.cancel(); };
      next.onfinish = next.oncancel = finish;
    });
    row.addEventListener('toggle', () => { if (!animation) { expanded = row.open; reflect(); } });
    reflect();
    detailMotions.set(row, { get expanded() { return animation ? expanded : row.open; }, dispose() { const previous = animation; animation = null; previous?.cancel(); } });
  }
  function feedback() {
    byId('admin-login-feedback').textContent = t(loginMessage);
    byId('admin-stock-feedback').textContent = t(stockMessage);
    byId('admin-orders-feedback').textContent = [t(ordersMessage), t(emailMessage)].filter(Boolean).join(' ');
    byId('admin-orders-feedback').classList.toggle('is-success', ordersSuccess && !emailWarning);
    byId('admin-retry-email').hidden = retryEmailOrder === null;
    byId('admin-retry-email').disabled = pending.size > 0 || loading;
  }
  function emailText(notification) {
    return notification?.state === 'sent' ? '' : notification?.state === 'sending' ? 'Customer email is being sent.' : notification?.state === 'pending' ? 'Customer email is waiting to be sent.' : notification?.state === 'failed' ? 'Customer email could not be sent. You can retry it.' : 'Email delivery could not be confirmed. Refresh before retrying.';
  }
  function emailResult(id, notification) {
    if (!notification) return;
    emailMessage = emailText(notification); emailWarning = notification.state !== 'sent'; retryEmailOrder = notification.canRetry ? id : null;
  }
  function clearEmailNotice() { emailMessage = ''; emailWarning = false; retryEmailOrder = null; emailNoticeVersion++; }
  async function monitorEmail(id, notification) {
    emailResult(id, notification);
    if (!['pending', 'sending'].includes(notification?.state)) return;
    const version = emailNoticeVersion;
    for (const delay of [1000, 2000, 4000, 8000, 12000]) {
      await new Promise(resolve => setTimeout(resolve, delay));
      if (version !== emailNoticeVersion) return;
      let update;
      try { ({ notification: update } = await api('notification', null, { id })); }
      catch (_) { continue; }
      if (version !== emailNoticeVersion || update?.id !== notification.id) return;
      if (update.state !== notification.state) {
        rows = rows.map(row => row.id === id ? { ...row, notification: update } : row);
        emailResult(id, update); renderOrders(); feedback();
        notification = update;
      }
      if (!['pending', 'sending'].includes(update.state)) return;
    }
  }
  function controls() {
    byId('admin-refresh').disabled = byId('admin-more').disabled = loading || pending.size > 0;
    for (const button of document.querySelectorAll('[data-order-view]')) button.disabled = pending.size > 0;
    for (const control of byId('admin-search-form').querySelectorAll('input, button, select')) control.disabled = pending.size > 0;
    const label = !stock ? '—' : stock.quantity === null ? t('Stock not set') : new Intl.NumberFormat(language).format(stock.quantity);
    for (const count of stockCounts) {
      if (count.textContent !== label) count.textContent = label;
    }
    const saveStockButton = byId('admin-stock-save');
    const savingStock = pending.has('stock');
    stockInput.disabled = saveStockButton.disabled = byId('admin-stock-edit').disabled = !stock || loading || pending.size > 0;
    byId('admin-stock-close').disabled = savingStock;
    saveStockButton.textContent = t(savingStock ? 'Saving…' : 'Save stock');
  }
  function renderOrders() {
    const list = byId('admin-order-list');
    const previous = [...list.children], opened = new Set(previous.filter(row => detailMotions.get(row)?.expanded ?? row.open).map(row => row.dataset.id));
    for (const row of previous) detailMotions.get(row)?.dispose();
    list.replaceChildren();
    for (const order of rows) {
      const row = make('details', 'admin-order'); row.dataset.id = String(order.id); row.open = opened.has(row.dataset.id);
      const summary = make('summary'), identity = make('span', 'admin-order-identity');
      identity.append(make('span', 'admin-order-title', t('Order ID') + ': HRF' + order.id + 'C'), make('span', 'admin-order-customer', customerName(order.customer.name) + ' · ' + date(order.orderedAt)));
      if (order.digitalMenuRequested === true) {
        const request = t('Digital menu requested');
        const label = order.digitalMenuPlanLabel ? request + ' · ' + t(order.digitalMenuPlanLabel) : request;
        identity.append(make('strong', 'admin-order-customer', label));
      }
      const key = Object.hasOwn(statusNames, order.status) ? order.status : 'sending';
      const badge = make('span', 'admin-status admin-status-' + key, t(statusNames[key]));
      const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); arrow.setAttribute('viewBox', '0 0 24 24'); arrow.setAttribute('class', 'admin-chevron'); arrow.setAttribute('aria-hidden', 'true');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path'); path.setAttribute('d', 'm6 9 6 6 6-6'); arrow.append(path);
      summary.append(identity, badge, make('strong', 'admin-order-price', money(order.total)), arrow);
      const content = make('div', 'admin-order-content'), meta = make('dl', 'admin-order-meta');
      meta.append(detail('Order status', t(statusNames[key])), detail('Ordered on', date(order.orderedAt)), detail('Delivery time', order.deliveryAt ? date(order.deliveryAt) : t(key === 'cancelled' ? 'Not applicable' : key === 'delivered' ? 'Not recorded' : 'To be arranged')), detail('Quantity', String(order.quantity)));
      if (order.canUpdate) {
        const form = make('form', 'admin-status-form'), field = make('div', 'admin-status-field'), label = make('label', '', t('Order status')), select = make('select');
        select.id = 'admin-status-' + order.id; select.name = 'status'; label.htmlFor = select.id;
        const availableStatuses = order.status === 'reviewing' ? ['reviewing', 'confirmed'] : fulfillment;
        for (const value of availableStatuses) { const option = make('option', '', t(statusNames[value])); option.value = value; select.append(option); }
        select.value = drafts.get(order.id) || order.status; select.disabled = pending.size > 0 || loading;
        const save = make('button', 'primary-button', t(pending.has(order.id) ? 'Saving…' : 'Save status')); save.type = 'submit'; save.disabled = select.disabled || select.value === order.status;
        select.addEventListener('change', () => { drafts.set(order.id, select.value); save.disabled = select.disabled || select.value === order.status; });
        form.addEventListener('submit', event => { event.preventDefault(); void saveStatus(order.id, select.value); });
        field.append(label, select); form.append(field, save, make('p', 'feedback', t(statusMessages.get(order.id) || ''))); content.append(form);
      }
      const scroll = make('div', 'admin-table-scroll'), table = make('table', 'admin-items'), head = make('thead'), heading = make('tr'), body = make('tbody');
      for (const label of ['Item', 'Quantity', 'Price per card', 'Subtotal']) { const cell = make('th', '', t(label)); cell.scope = 'col'; heading.append(cell); }
      head.append(heading);
      for (const item of order.items) {
        const line = make('tr'), name = make('td'), product = make('div', 'admin-item-product'), picture = make('span', 'admin-item-picture'), copy = make('div', 'admin-item-copy');
        const design = typeof item.id === 'string' ? item.id.replace(/^ready-/, '') : '';
        if (item.kind === 'ready' && /^(?:google-(?:white|black|blue)|instagram-(?:white|black|gradient)|menu-black)$/.test(design)) {
          const image = make('img'); image.src = new URL('../assets/' + (design === 'menu-black' ? 'menu' : design) + '.png', endpoint).href; image.alt = ''; image.width = image.height = 44; image.loading = 'lazy'; image.decoding = 'async'; picture.append(image);
        } else picture.append(make('span', '', 'NFC'));
        copy.append(make('strong', '', item.name), make('small', '', t(item.backing === 'without' ? 'Without backing' : 'With 3M backing'))); product.append(picture, copy); name.append(product);
        line.append(name, make('td', '', String(item.quantity)), make('td', '', money(item.unitPrice)), make('td', 'admin-item-subtotal', money(item.subtotal))); body.append(line);
      }
      table.append(head, body); scroll.append(table);
      const customer = make('dl', 'admin-customer-details');
      customer.append(detail('Name', customerName(order.customer.name)), detail('Email', order.customer.email), detail('City', t(order.customer.city)), detail('Address', order.customer.address));
      if (order.destination) {
        const destination = detail('Tap destination', order.destination), value = destination.querySelector('dd');
        try { const url = new URL(order.destination); if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) { const link = make('a', '', order.destination); link.href = url.href; link.target = '_blank'; link.rel = 'noopener noreferrer'; value.replaceChildren(link); } } catch (_) {}
        customer.append(destination);
      }
      if (order.moreDetails) {
        const notes = detail('More details', order.moreDetails);
        notes.className = 'admin-order-notes';
        customer.append(notes);
      }
      content.append(meta, scroll, customer);
      const actions = make('div', 'admin-order-actions');
      for (const [action, allowed, label] of [['cancel', order.canCancel, 'Cancel order'], ['delete', order.canDelete, 'Delete order'], ['restore', order.deleted, 'Restore order']]) {
        if (!allowed) continue;
        const button = make('button', action === 'restore' ? 'quiet-button' : 'danger-button', t(label)); button.type = 'button'; button.dataset.orderAction = action; button.disabled = pending.size > 0 || loading;
        button.addEventListener('click', () => requestAction(order.id, action)); actions.append(button);
      }
      if (actions.children.length) content.append(actions);
      if (order.notification && order.notification.state !== 'sent') {
        const email = make('div', 'admin-order-actions'), note = make('p', 'feedback', t(emailText(order.notification)));
        email.append(note);
        if (order.notification.canRetry) { const retry = make('button', 'quiet-button', t('Retry email')); retry.type = 'button'; retry.disabled = pending.size > 0 || loading; retry.addEventListener('click', () => { void retryEmail(order.id); }); email.append(retry); }
        content.append(email);
      }
      row.append(summary, content); list.append(row); animateDetails(row, summary, content);
    }
    byId('admin-order-count').textContent = user ? t('Showing') + ' ' + rows.length + ' / ' + total : '';
    byId('admin-more').hidden = cursor === null;
    byId('admin-empty-title').textContent = t(narrowed() ? 'No matching orders.' : view === 'deleted' ? 'No deleted orders.' : view === 'past' ? 'No past orders yet.' : 'No orders yet.');
    byId('admin-empty-copy').textContent = t(narrowed() ? !search ? 'Try different filters.' : searchBy === 'id' ? 'Try another order ID.' : searchBy === 'date' ? 'Try another date.' : 'Try another customer name.' : view === 'deleted' ? 'Deleted admin orders can be restored here.' : view === 'past' ? 'Delivered orders will appear here.' : 'New website orders will appear here.');
    if (previous.length && !rows.length && !byId('admin-empty').hidden && user && !loading) rise(byId('admin-empty'));
    controls();
  }
  function setLanguage(value) {
    language = value; document.documentElement.lang = value; document.title = t('Administration') + ' — NFC Tbilisi';
    document.querySelector('.admin-languages').setAttribute('aria-label', t('Language'));
    document.querySelector('.admin-order-tabs').setAttribute('aria-label', t('Orders'));
    for (const node of document.querySelectorAll('[data-copy]')) node.textContent = t(node.dataset.copy);
    reflectSearchField();
    if (byId('admin-price-max').validity.customError) byId('admin-price-max').setCustomValidity(t('Enter a valid price range.'));
    for (const button of document.querySelectorAll('[data-language]')) button.setAttribute('aria-pressed', String(button.dataset.language === value));
    byId('admin-password-toggle').setAttribute('aria-label', t(byId('admin-password').type === 'password' ? 'Show password' : 'Hide password'));
    byId('admin-action-close').setAttribute('aria-label', t('Close'));
    byId('admin-stock-close').setAttribute('aria-label', t('Close'));
    byId('admin-orders-title').textContent = customerName(user || 'Kajaia');
    renderActionDialog(); feedback(); renderOrders();
  }
  class ApiError extends Error { constructor(message, status = 0) { super(message); this.status = status; } }
  async function api(action = 'session', data = null, params = {}) {
    const target = new URL(endpoint);
    if (!data) {
      target.searchParams.set('action', action);
      for (const [key, value] of Object.entries(params)) target.searchParams.set(key, value);
    }
    if (action === 'orders') {
      target.searchParams.set('view', view); target.searchParams.set('searchBy', searchBy); target.searchParams.set('sort', sortOrder);
      if (search) target.searchParams.set('q', search);
      if (minPrice !== '') target.searchParams.set('minPrice', minPrice);
      if (maxPrice !== '') target.searchParams.set('maxPrice', maxPrice);
    }
    const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch(target, { credentials: 'same-origin', cache: 'no-store', signal: controller.signal, ...(data ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-NFC-Admin-Token': csrf }, body: JSON.stringify({ ...data, action }) } : {}) });
      let result; try { result = await response.json(); } catch (_) { throw new ApiError('Administration is temporarily unavailable.'); }
      if (!response.ok || !result.ok) throw new ApiError(result.message || 'Administration is temporarily unavailable.', response.status);
      return result;
    } catch (error) { if (error instanceof ApiError) throw error; throw new ApiError('Administration is temporarily unavailable.'); }
    finally { clearTimeout(timeout); }
  }
  function enter(name) {
    user = name; generation++; rows = []; cursor = null; total = 0; loading = false; ordersMessage = ''; ordersSuccess = false; drafts.clear(); statusMessages.clear(); pending.clear(); clearEmailNotice();
    stock = null; stockDraftRevision = null; stockInput.value = ''; stockMessage = '';
    if (stockDialog.open) stockDialog.close();
    byId('admin-login').hidden = !!user; byId('admin-dashboard').hidden = !user; byId('admin-logout').hidden = !user;
    search = ''; searchBy = 'customer'; sortOrder = 'oldest'; minPrice = maxPrice = '';
    byId('admin-search-by').value = searchBy; byId('admin-sort').value = sortOrder; byId('admin-price-min').value = byId('admin-price-max').value = '';
    byId('admin-price-max').setCustomValidity(''); byId('admin-search').value = ''; reflectSearchField(); reflectSearch();
    byId('admin-orders-title').textContent = customerName(user || 'Kajaia'); byId('admin-empty').hidden = true;
    closeActionDialog();
    byId('admin-refresh').disabled = byId('admin-more').disabled = false;
    renderOrders(); feedback(); if (user) void loadOrders(true);
  }
  async function loadOrders(reset = false) {
    if (loading || !user || pending.size) return;
    const version = generation, previousCount = rows.length; let received = false;
    loading = true; ordersMessage = ''; ordersSuccess = false; clearEmailNotice(); feedback(); controls();
    try {
      const result = await api('orders', null, !reset && cursor !== null ? { after: cursor } : undefined);
      if (generation !== version) return;
      rows = reset ? result.orders : rows.concat(result.orders); total = result.total; cursor = result.nextCursor;
      stock = result.stock;
      if (reset) { drafts.clear(); statusMessages.clear(); }
      byId('admin-empty').hidden = rows.length > 0;
      received = true;
    } catch (error) {
      if (generation !== version) return;
      if (error.status === 401) { csrf = ''; enter(null); loginMessage = 'Sign in to view orders.'; }
      else ordersMessage = error.message;
      feedback();
    } finally {
      if (generation === version) {
        loading = false; renderOrders();
        if (received && reset) rise(rows.length ? byId('admin-order-list') : byId('admin-empty'));
        else if (received) for (const row of [...byId('admin-order-list').children].slice(previousCount)) rise(row);
      }
    }
  }
  async function saveStock(event) {
    event.preventDefault();
    if (!stockDialog.open || !user || !stock || loading || pending.size || !stockInput.reportValidity()) return;
    const version = generation;
    const quantity = stockInput.valueAsNumber;
    const expectedRevision = stockDraftRevision ?? stock.revision;
    let refreshStock = false, saved = false;
    pending.add('stock');
    stockMessage = '';
    renderOrders(); feedback();
    try {
      const result = await api('stock', { quantity, expectedRevision });
      if (generation !== version) return;
      stock = result.stock;
      saved = true;
    } catch (error) {
      if (generation !== version) return;
      if (error.status === 401) {
        csrf = ''; enter(null); loginMessage = 'Sign in to view orders.'; feedback();
      } else {
        stockMessage = error.message;
        if (error.status === 409) {
          stockInput.value = ''; stockDraftRevision = null; refreshStock = true;
        }
      }
    } finally {
      if (generation === version) {
        pending.delete('stock');
        renderOrders(); feedback();
        if (saved) stockDialog.close();
        if (refreshStock) void loadOrders(true);
      }
    }
  }
  function renderActionDialog() {
    if (!actionContext) return;
    const cancelling = actionContext.action === 'cancel';
    byId('admin-action-order').textContent = t('Order ID') + ': HRF' + actionContext.id + 'C';
    byId('admin-action-title').textContent = t(cancelling ? 'Cancel this order?' : 'Delete this past order?');
    byId('admin-action-copy').textContent = t(cancelling ? 'The customer will see Cancelled, and this order will move to Past orders.' : 'This removes the order from admin history. You can restore it from Deleted orders. The customer’s history is kept.');
    byId('admin-action-confirm').textContent = t(cancelling ? 'Cancel order' : 'Delete order');
  }
  function closeActionDialog() { if (byId('admin-action-dialog').open) byId('admin-action-dialog').close(); actionContext = null; }
  function requestAction(id, action) {
    if (loading || pending.size || !user) return;
    const order = rows.find(row => row.id === id);
    if (!order || !(action === 'cancel' ? order.canCancel : action === 'delete' ? order.canDelete : order.deleted)) return;
    if (action === 'restore') { void runAction(id, action, order.status); return; }
    actionContext = { id, action, expectedStatus: order.status, version: generation }; renderActionDialog(); byId('admin-action-dialog').showModal();
  }
  async function runAction(id, action, expectedStatus) {
    if (!user || loading || pending.size) return;
    const version = generation; pending.add(id); ordersMessage = ''; ordersSuccess = false; clearEmailNotice(); renderOrders(); feedback();
    try {
      const result = await api(action, { id, expectedStatus });
      if (generation !== version) return;
      stock = result.stock ?? stock;
      rows = rows.filter(row => row.id !== id); total = narrowed() ? Math.max(0, total - 1) : result.counts[view];
      drafts.delete(id); statusMessages.delete(id); byId('admin-empty').hidden = rows.length > 0;
      ordersMessage = action === 'cancel' ? 'Order cancelled.' : action === 'delete' ? 'Order deleted. You can restore it from Deleted orders.' : 'Order restored to Past orders.'; ordersSuccess = true;
      if (action === 'cancel') void monitorEmail(id, result.notification);
    } catch (error) {
      if (generation !== version) return;
      if (error.status === 401) { csrf = ''; enter(null); loginMessage = 'Sign in to view orders.'; }
      else ordersMessage = error.message;
      feedback();
    } finally { pending.delete(id); if (generation === version) { renderOrders(); feedback(); } }
  }
  async function saveStatus(id, status) {
    const order = rows.find(row => row.id === id);
    if (!user || loading || pending.size || !order?.canUpdate || status === order.status) return;
    const version = generation; pending.add(id); statusMessages.delete(id); ordersMessage = ''; ordersSuccess = false; clearEmailNotice(); renderOrders(); feedback();
    try {
      const result = await api('status', { id, status, expectedStatus: order.status });
      if (generation !== version) return;
      stock = result.stock;
      const past = result.order.status === 'delivered';
      const stays = (view === 'past') === past;
      rows = stays ? rows.map(row => row.id === id ? updatedOrder(row, result.order, result.notification) : row) : rows.filter(row => row.id !== id);
      if (!narrowed()) total = result.counts[view]; else if (!stays) total = Math.max(0, total - 1);
      drafts.delete(id);
      byId('admin-empty').hidden = rows.length > 0;
      ordersMessage = stays ? 'Status saved.' : past ? 'Order moved to Past orders.' : 'Order moved to Current orders.'; ordersSuccess = true;
      void monitorEmail(id, result.notification);
    } catch (error) {
      if (generation !== version) return;
      if (error.status === 401) { csrf = ''; enter(null); loginMessage = 'Sign in to view orders.'; feedback(); }
      else statusMessages.set(id, error.message);
    } finally { pending.delete(id); if (generation === version) { renderOrders(); feedback(); } }
  }
  async function retryEmail(id) {
    if (!user || loading || pending.size) return;
    const version = generation; pending.add(id); ordersMessage = ''; ordersSuccess = false; clearEmailNotice(); renderOrders(); feedback();
    try {
      const result = await api('retry-email', { id });
      if (generation !== version) return;
      rows = rows.map(row => row.id === id ? { ...row, notification: result.notification } : row); ordersSuccess = result.notification?.state === 'sent'; emailResult(id, result.notification);
    } catch (error) {
      if (generation !== version) return;
      if (error.status === 401) { csrf = ''; enter(null); loginMessage = 'Sign in to view orders.'; }
      else { ordersMessage = error.message; retryEmailOrder = id; }
      feedback();
    } finally { pending.delete(id); if (generation === version) { renderOrders(); feedback(); } }
  }
  const viewControls = [...document.querySelectorAll('[data-order-view]')];
  const tabs = viewControls.filter(button => button.getAttribute('role') === 'tab');
  function updatedOrder(row, update, notification) {
    const next = { ...row, ...update, notification: notification || row.notification };
    const past = ['delivered', 'cancelled'].includes(next.status), accepted = !['sending', 'failed', 'cancelled'].includes(next.status);
    return { ...next, canUpdate: !next.deleted && accepted, canCancel: !next.deleted && accepted && !past, canDelete: !next.deleted && past };
  }
  function reflectSearch() {
    byId('admin-search-clear').hidden = !search;
    byId('admin-filter-toggle').classList.toggle('is-active', searchBy !== 'customer' || sortOrder !== 'oldest' || minPrice !== '' || maxPrice !== '');
  }
  function reflectSearchField() {
    const kind = byId('admin-search-by').value, input = byId('admin-search');
    byId('admin-search-label').textContent = t(kind === 'id' ? 'Search by order ID' : kind === 'date' ? 'Search by order date' : 'Search by customer name');
    input.type = kind === 'date' ? 'date' : 'search';
    input.placeholder = kind === 'id' ? 'HRF1C' : kind === 'customer' ? t('Customer name') : '';
  }
  function showFilters(visible) {
    byId('admin-filter-panel').hidden = !visible; byId('admin-filter-toggle').setAttribute('aria-expanded', String(visible));
  }
  function searchOrders(value) {
    if (pending.size || !user) return;
    const minimum = byId('admin-price-min').value, maximum = byId('admin-price-max').value;
    byId('admin-price-max').setCustomValidity(minimum !== '' && maximum !== '' && Number(minimum) > Number(maximum) ? t('Enter a valid price range.') : '');
    if (!byId('admin-search-form').checkValidity()) { showFilters(true); byId('admin-search-form').reportValidity(); return; }
    searchBy = byId('admin-search-by').value; sortOrder = byId('admin-sort').value;
    minPrice = minimum === '' ? '' : Number(minimum).toFixed(2); maxPrice = maximum === '' ? '' : Number(maximum).toFixed(2);
    search = value.trim(); generation++; loading = false; rows = []; cursor = null; total = 0;
    closeActionDialog(); drafts.clear(); statusMessages.clear(); reflectSearch(); byId('admin-empty').hidden = true;
    renderOrders(); void loadOrders(true);
  }
  byId('admin-search-form').addEventListener('submit', event => { event.preventDefault(); searchOrders(byId('admin-search').value); });
  byId('admin-search-form').addEventListener('invalid', () => showFilters(true), true);
  byId('admin-filter-toggle').addEventListener('click', () => showFilters(byId('admin-filter-panel').hidden));
  byId('admin-search-by').addEventListener('change', () => { byId('admin-search').value = ''; reflectSearchField(); searchOrders(''); });
  for (const id of ['admin-sort', 'admin-price-min', 'admin-price-max']) byId(id).addEventListener('change', () => searchOrders(byId('admin-search').value));
  for (const id of ['admin-price-min', 'admin-price-max']) byId(id).addEventListener('input', () => byId('admin-price-max').setCustomValidity(''));
  byId('admin-filter-reset').addEventListener('click', () => {
    byId('admin-search-by').value = 'customer'; byId('admin-sort').value = 'oldest'; byId('admin-search').value = byId('admin-price-min').value = byId('admin-price-max').value = '';
    byId('admin-price-max').setCustomValidity(''); reflectSearchField(); searchOrders('');
  });
  byId('admin-search-clear').addEventListener('click', () => { byId('admin-search').value = ''; searchOrders(''); byId('admin-search').focus(); });
  byId('admin-search').addEventListener('input', () => { if (search && !byId('admin-search').value.trim()) searchOrders(''); });
  function selectView(tab) {
    if (view === tab.dataset.orderView || pending.size) return;
    view = tab.dataset.orderView; generation++; loading = false; rows = []; cursor = null; total = 0;
    entrances.get(byId('admin-order-list'))?.cancel(); entrances.get(byId('admin-empty'))?.cancel();
    document.querySelector('.admin-order-tabs').dataset.view = view;
    for (const button of tabs) { button.setAttribute('aria-selected', String(button === tab)); button.tabIndex = button === tab || (view === 'deleted' && button.dataset.orderView === 'current') ? 0 : -1; }
    byId('admin-tab-deleted').setAttribute('aria-pressed', String(view === 'deleted'));
    byId('admin-order-list').setAttribute('role', view === 'deleted' ? 'region' : 'tabpanel');
    byId('admin-order-list').setAttribute('aria-labelledby', tab.id); byId('admin-empty').hidden = true;
    renderOrders(); if (user) void loadOrders(true);
  }
  for (const tab of viewControls) tab.addEventListener('click', () => selectView(tab));
  for (const tab of tabs) {
    tab.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key) || pending.size) return;
      event.preventDefault(); const index = tabs.indexOf(tab), next = event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs[tabs.length - 1] : tabs[(index + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]; selectView(next); next.focus();
    });
  }
  async function initialize() {
    await window.NfcNames?.ready;
    try { const result = await api(); csrf = result.csrf; enter(result.user); }
    catch (error) { loginMessage = error.message; feedback(); }
  }
  byId('admin-login-form').addEventListener('submit', async event => {
    event.preventDefault(); if (loginBusy || !event.currentTarget.reportValidity()) return;
    loginBusy = true; loginMessage = ''; feedback(); byId('admin-submit').disabled = true;
    try {
      await ready;
      if (!csrf) { const result = await api(); csrf = result.csrf; }
      const result = await api('login', { username: byId('admin-username').value.trim(), password: byId('admin-password').value });
      csrf = result.csrf; enter(result.user);
    } catch (error) { if (error.status === 403) csrf = ''; loginMessage = error.message; feedback(); }
    finally { byId('admin-password').value = ''; byId('admin-password').type = 'password'; byId('admin-password-toggle').setAttribute('aria-pressed', 'false'); byId('admin-password-toggle').setAttribute('aria-label', t('Show password')); loginBusy = false; byId('admin-submit').disabled = false; }
  });
  byId('admin-password-toggle').addEventListener('click', event => {
    const visible = byId('admin-password').type === 'password'; byId('admin-password').type = visible ? 'text' : 'password';
    event.currentTarget.setAttribute('aria-pressed', String(visible)); event.currentTarget.setAttribute('aria-label', t(visible ? 'Hide password' : 'Show password'));
  });
  byId('admin-logout').addEventListener('click', async () => {
    byId('admin-logout').disabled = true;
    try { const result = await api('logout', {}); csrf = result.csrf; enter(null); byId('admin-username').focus(); }
    catch (error) { ordersMessage = error.message; feedback(); }
    finally { byId('admin-logout').disabled = false; }
  });
  byId('admin-refresh').addEventListener('click', () => { void loadOrders(true); });
  byId('admin-stock-edit').addEventListener('click', () => {
    stockInput.value = ''; stockDraftRevision = null; stockMessage = '';
    feedback();
    stockDialog.showModal();
  });
  byId('admin-stock-close').addEventListener('click', () => stockDialog.close());
  stockDialog.addEventListener('cancel', event => { if (pending.has('stock')) event.preventDefault(); });
  byId('admin-stock-form').addEventListener('submit', saveStock);
  stockInput.addEventListener('input', () => {
    stockDraftRevision = stockInput.value ? stockDraftRevision ?? stock?.revision ?? null : null;
  });
  byId('admin-more').addEventListener('click', () => { void loadOrders(); });
  byId('admin-retry-email').addEventListener('click', () => { if (retryEmailOrder !== null) void retryEmail(retryEmailOrder); });
  byId('admin-action-back').addEventListener('click', closeActionDialog);
  byId('admin-action-close').addEventListener('click', closeActionDialog);
  byId('admin-action-dialog').addEventListener('close', () => { if (!byId('admin-action-dialog').open) actionContext = null; });
  byId('admin-action-dialog').addEventListener('click', event => {
    if (event.target !== event.currentTarget) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeActionDialog();
  });
  byId('admin-action-confirm').addEventListener('click', () => {
    const request = actionContext; closeActionDialog();
    if (request && request.version === generation) void runAction(request.id, request.action, request.expectedStatus);
  });
  for (const button of document.querySelectorAll('[data-language]')) button.addEventListener('click', () => {
    setLanguage(button.dataset.language);
    try { localStorage.setItem('nfc-language-v2', language); } catch (_) {}
    const url = new URL(location.href); url.searchParams.set('lang', language); history.replaceState(null, '', url);
  });
  window.addEventListener('pageshow', event => { if (event.persisted) { enter(null); void initialize(); } });
  setLanguage(language); const ready = initialize();
})();
