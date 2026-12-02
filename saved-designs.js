(() => {
  'use strict';
  const root = document.getElementById('saved-designs');
  const account = window.NfcAccount, editor = window.NfcDesigner;
  if (!root || !account) return;
  const byId = id => document.getElementById(id), list = byId('saved-design-list');
  const feedback = byId('saved-design-status'), save = byId('save-design'), name = byId('saved-design-name');
  const base = new URL('.', document.currentScript.src);
  let selected = null, owner = null, generation = 0, busy = false, pendingDelete = null;
  const node = (tag, className, text) => {
    const item = document.createElement(tag); item.className = className;
    if (text !== undefined) item.textContent = text;
    return item;
  };
  function clearSelected() {
    selected = null;
    if (name) name.value = '';
    if (save) save.textContent = 'Save design';
  }
  function choose(design) {
    editor.load(design.snapshot); selected = { id: design.id, version: design.version };
    name.value = design.name; save.textContent = 'Save changes';
    byId('designer-preview').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
    feedback.textContent = 'Design opened. Make your changes, then save.';
  }
  function editLink(id, reorder = false) {
    const url = new URL('customize-your-nfc/index.html', base);
    url.searchParams.set('design', id); url.searchParams.set('lang', document.documentElement.lang);
    if (reorder) url.searchParams.set('reorder', '1');
    return url.href;
  }
  async function act(work) {
    if (busy) return;
    busy = true; const token = generation, user = owner;
    root.setAttribute('aria-busy', 'true');
    for (const button of root.querySelectorAll('button')) button.disabled = true;
    try { await work(() => generation === token && owner === user); }
    catch (error) { if (generation === token) feedback.textContent = error.message || 'Your design could not be saved. Please try again.'; }
    finally {
      busy = false; root.removeAttribute('aria-busy');
      for (const button of root.querySelectorAll('button')) button.disabled = false;
    }
  }
  function card(design) {
    const article = node('article', 'saved-design-card');
    const image = node('img', 'saved-design-image'); image.src = design.preview; image.alt = ''; image.loading = 'lazy'; image.width = image.height = 320;
    const title = node('h3', '', design.name); title.setAttribute('translate', 'no');
    const date = node('p', 'saved-design-date');
    const updateDate = () => { date.textContent = new Intl.DateTimeFormat(document.documentElement.lang === 'ka' ? 'ka-GE' : 'en-GB', { dateStyle: 'medium' }).format(new Date(design.updatedAt)); };
    date.dataset.savedDate = design.updatedAt; updateDate();
    const actions = node('div', 'saved-design-actions');
    if (editor) {
      const edit = node('button', '', 'Edit'); edit.type = 'button';
      edit.addEventListener('click', () => act(async valid => {
        const result = await account.designs(design.id); if (valid()) choose(result.design);
      })); actions.append(edit);
    } else {
      const edit = node('a', '', 'Edit'); edit.href = editLink(design.id); actions.append(edit);
    }
    const duplicate = node('button', '', 'Duplicate'); duplicate.type = 'button';
    duplicate.addEventListener('click', () => act(async valid => {
      await account.request('duplicate-design', { id: design.id });
      if (valid()) { await refresh(); feedback.textContent = 'A copy was saved to your library.'; }
    }));
    const reorder = node('button', 'saved-design-order', 'Add to order'); reorder.type = 'button';
    reorder.addEventListener('click', () => act(async valid => {
      feedback.textContent = 'Adding your design…';
      const result = await account.designs(design.id);
      if (!valid()) return;
      const snapshot = window.NfcDesignExport.clean(result.design.snapshot);
      const png = await window.NfcDesignExport.png(snapshot);
      if (!valid()) return;
      await window.NfcOrderCart.addCustom(snapshot, png, result.design.preview);
      if (!valid()) return;
      window.NfcOrderFeedback?.added(reorder);
      feedback.textContent = 'Your design was added to your order.';
    }));
    const remove = node('button', 'saved-design-remove', 'Delete'); remove.type = 'button';
    remove.addEventListener('click', () => {
      if (pendingDelete !== design.id) {
        pendingDelete = design.id;
        for (const button of list.querySelectorAll('.saved-design-remove')) button.textContent = 'Delete';
        remove.textContent = 'Confirm delete'; feedback.textContent = 'Click Confirm delete to remove this saved design.';
        return;
      }
      void act(async valid => {
        await account.request('delete-design', { id: design.id, version: design.version });
        if (valid()) { if (selected?.id === design.id) clearSelected(); pendingDelete = null; await refresh(); feedback.textContent = 'Design deleted.'; }
      });
    });
    actions.append(duplicate, reorder, remove); article.append(image, title, date, actions);
    return article;
  }
  async function refresh() {
    const token = generation, user = owner;
    feedback.textContent = 'Loading your saved designs…';
    const result = await account.designs();
    if (token !== generation || user !== owner) return;
    list.replaceChildren(...result.designs.map(card));
    byId('saved-design-empty').hidden = result.designs.length > 0;
    feedback.textContent = '';
  }
  async function sync() {
    const user = account.state.user;
    byId('saved-design-guest').hidden = !!user;
    byId('saved-design-content').hidden = !user;
    if (save) save.disabled = !user;
    if (user?.id === owner) return;
    generation++; owner = user?.id || null; list.replaceChildren(); clearSelected();
    feedback.textContent = '';
    if (!owner) return;
    try {
      await refresh();
      const id = new URL(location.href).searchParams.get('design');
      if (editor && id) {
        const token = generation, result = await account.designs(id);
        if (token !== generation) return;
        choose(result.design);
        const url = new URL(location.href), reorder = url.searchParams.get('reorder') === '1';
        url.searchParams.delete('design'); url.searchParams.delete('reorder'); history.replaceState(null, '', url);
        if (reorder) {
          const button = byId('add-custom-order');
          // The existing submit handler generates the production PNG and adds it to the cart.
          byId('customize-form').requestSubmit(button);
        }
      }
    } catch (error) { feedback.textContent = error.message; }
  }
  byId('saved-design-signin')?.addEventListener('click', event => {
    try { editor.persistDraft(); }
    catch (_) { event.preventDefault(); feedback.textContent = 'Your draft could not be kept on this device. Download your design before signing in.'; }
  });
  byId('open-saved-designs')?.addEventListener('click', () => {
    root.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
    if (owner) name.focus({ preventScroll: true });
  });
  if (save) save.addEventListener('click', () => {
    if (!name.reportValidity()) return;
    void act(async valid => {
      const snapshot = editor.snapshot(), preview = await editor.preview(snapshot);
      if (!valid()) return;
      const result = await account.request('save-design', { ...selected, name: name.value.trim(), snapshot, preview });
      if (!valid()) return;
      selected = { id: result.design.id, version: result.design.version }; save.textContent = 'Save changes';
      await refresh(); feedback.textContent = 'Design saved to your account.';
    });
  });
  byId('saved-design-refresh').addEventListener('click', () => act(async () => { await refresh(); }));
  window.addEventListener('nfc-design-reset', clearSelected);
  window.addEventListener('nfc-account-change', () => { void sync(); });
  window.addEventListener('nfc-language-change', () => {
    for (const date of list.querySelectorAll('[data-saved-date]')) date.textContent = new Intl.DateTimeFormat(document.documentElement.lang === 'ka' ? 'ka-GE' : 'en-GB', { dateStyle: 'medium' }).format(new Date(date.dataset.savedDate));
  });
  account.ready.then(sync);
})();
