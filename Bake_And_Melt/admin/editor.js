(() => {
  'use strict';

  const host = document.querySelector('.editor');
  const iframe = document.querySelector('#menu-preview');
  const picker = document.querySelector('#item-picker');
  const form = document.querySelector('#item-form');
  const emptySelection = document.querySelector('#empty-selection');
  const newHeading = document.querySelector('#new-item-heading');
  const extraGroupField = document.querySelector('#extra-group-field');
  const offerExtrasField = document.querySelector('#offer-extras-field');
  const freeToppingsField = document.querySelector('#free-toppings-field');
  const layoutPanel = document.querySelector('#layout-panel');
  const itemPanel = document.querySelector('#item-panel');
  const showLayout = document.querySelector('#edit-layout');
  const showItems = document.querySelector('#edit-items');
  const nameFields = document.querySelector('#name-fields');
  const descriptionFields = document.querySelector('#description-fields');
  const ingredientsFields = document.querySelector('#ingredients-fields');
  const photoFields = document.querySelector('#photo-fields');
  const photoInput = form.elements['photo-file'];
  const changePhoto = document.querySelector('#change-photo');
  const photoNotice = document.querySelector('#photo-notice');
  const restorePhoto = document.querySelector('#restore-photo');
  const priceField = document.querySelector('#price-field');
  const priceLabel = document.querySelector('#price-label');
  const visibilityField = document.querySelector('#visibility-field');
  const publishButton = document.querySelector('#publish-item');
  const resetButton = document.querySelector('#reset-item');
  const previewButton = document.querySelector('#preview-item');
  const deleteButton = document.querySelector('#delete-item');
  const confirmation = document.querySelector('#delete-confirmation');
  const deleteMessage = document.querySelector('#delete-message');
  const trash = document.querySelector('#menu-trash');
  const trashList = document.querySelector('#trash-list');
  const trashEmpty = document.querySelector('#trash-empty');
  const trashCount = document.querySelector('#trash-count');
  const status = document.querySelector('#editor-status');
  const fields = form.elements;
  const categories = {
    desserts: 'Desserts',
    'hot-drinks': 'Hot drinks',
    'iced-coffees': 'Iced coffees',
    lemonades: 'Lemonades',
    extras: 'Extras',
  };
  const items = new Map();
  const drafts = new Map();
  const groups = new Map();
  let canvas;
  let layoutEditor;
  let activeId = '';
  let canPublish = false;
  let saving = false;
  let preparing = false;

  function announce(message, error = false) {
    status.textContent = message;
    status.classList.toggle('error', error);
  }

  function updateActions() {
    const changed = drafts.has(activeId);
    publishButton.disabled = saving || preparing || !canPublish || !changed;
    resetButton.disabled = saving || preparing || !changed;
    picker.disabled = saving || preparing;
    photoInput.disabled = saving || preparing;
    changePhoto.disabled = saving || preparing;
    restorePhoto.disabled = saving || preparing;
    deleteButton.disabled = !canPublish || saving || preparing;
    showLayout.disabled = !canPublish || saving || preparing || Boolean(layoutEditor?.busy);
    showItems.disabled = Boolean(layoutEditor?.busy);
    for (const button of trashList.querySelectorAll('button')) button.disabled = !canPublish || saving || preparing;
    canvas?.setAddBusy(!canPublish || saving || preparing || Boolean(layoutEditor?.busy));
  }

  function showSettings(isSettings) {
    layoutPanel.hidden = !isSettings;
    itemPanel.hidden = isSettings;
    showLayout.setAttribute('aria-pressed', String(isSettings));
    showItems.setAttribute('aria-pressed', String(!isSettings));
    if (isSettings) layoutEditor.refresh();
  }

  function categoryName(category) {
    return canvas?.sectionName(category) ?? categories[category] ?? category;
  }

  function updatePhotoControls(item) {
    photoFields.hidden = !item.photoEditable;
    restorePhoto.hidden = !item.photo && !item.previewPhoto;
    restorePhoto.textContent = item.hasOriginalPhoto ? 'Return to original' : 'Remove photo';
    photoNotice.textContent = item.removePhoto
      ? (item.hasOriginalPhoto ? 'Original photo selected. Publish item to update the menu.'
        : 'Publish item to remove the photo from the menu.')
      : item.photoName || '';
  }

  function itemOption(item) {
    if (!groups.has(item.category)) {
      const group = document.createElement('optgroup');
      group.label = categoryName(item.category);
      picker.append(group);
      groups.set(item.category, group);
    }
    const label = item.name.en || (item.kind === 'extra' ? 'New extra' : 'New item');
    groups.get(item.category).append(new Option(label, item.id));
  }

  function renderTrash() {
    trashList.replaceChildren();
    const deleted = [...items.values()].filter(item => item.deleted);
    for (const item of deleted) {
      const row = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = item.name.en;
      const restore = document.createElement('button');
      restore.className = 'button';
      restore.type = 'button';
      restore.dataset.restore = item.id;
      restore.textContent = 'Restore';
      restore.setAttribute('aria-label', `Restore ${item.name.en}`);
      row.append(name, restore);
      trashList.append(row);
    }
    trashCount.textContent = deleted.length ? `(${deleted.length})` : '';
    trashEmpty.hidden = deleted.length > 0;
  }

  function selectItem(id, scroll = false) {
    showSettings(false);
    activeId = id;
    picker.value = id;
    const item = drafts.get(id) ?? items.get(id);
    form.hidden = !item;
    emptySelection.hidden = Boolean(item);
    canvas.select(id, scroll);
    if (!item) {
      updateActions();
      return;
    }

    const isGroup = item.kind === 'group';
    newHeading.hidden = !item.create;
    newHeading.textContent = item.create ? `Add to ${categoryName(item.category)}` : '';
    extraGroupField.hidden = item.kind !== 'extra';
    fields['extra-group'].value = item.group || 'drizzles';
    offerExtrasField.hidden = item.kind !== 'item';
    fields['offer-extras'].checked = Boolean(item.extras);
    freeToppingsField.hidden = !item.extras || item.kind !== 'item';
    fields['free-toppings'].checked = Boolean(item.freeToppings);
    nameFields.hidden = isGroup;
    descriptionFields.hidden = item.kind !== 'item' || item.description === null;
    ingredientsFields.hidden = !item.ingredients;
    previewButton.hidden = descriptionFields.hidden;
    priceField.hidden = item.kind === 'extra';
    priceLabel.textContent = isGroup ? 'Group price (GEL)' : 'Price (GEL)';
    visibilityField.hidden = isGroup;
    updatePhotoControls(item);
    publishButton.textContent = item.kind === 'item' ? 'Publish item' : 'Publish extra';
    deleteButton.hidden = item.create || isGroup;
    deleteButton.textContent = item.kind === 'extra' ? 'Delete extra' : 'Delete item';
    resetButton.textContent = item.create ? 'Discard new entry' : 'Discard edits';
    for (const language of ['en', 'ka']) {
      fields[`name-${language}`].required = !isGroup;
      fields[`name-${language}`].value = item.name[language];
      fields[`description-${language}`].value = item.description?.[language] ?? '';
      fields[`ingredients-${language}`].value = item.ingredients?.[language] ?? '';
    }
    fields.price.required = !priceField.hidden;
    fields.price.value = priceField.hidden || item.price == null ? '' : (item.price / 100).toFixed(2);
    fields.visible.checked = item.visible ?? true;
    updateActions();
  }

  function currentValues() {
    const item = drafts.get(activeId) ?? items.get(activeId);
    const localized = key => ({
      en: fields[`${key}-en`].value,
      ka: fields[`${key}-ka`].value,
    });
    return {
      ...item,
      name: item.kind === 'group' ? item.name : localized('name'),
      price: !priceField.hidden && fields.price.validity.valid ? Math.round(fields.price.valueAsNumber * 100) : item.price,
      visible: fields.visible.checked,
      description: item.description && localized('description'),
      ingredients: item.ingredients && localized('ingredients'),
      group: extraGroupField.hidden ? item.group : fields['extra-group'].value,
      extras: offerExtrasField.hidden ? item.extras : fields['offer-extras'].checked,
      freeToppings: freeToppingsField.hidden ? item.freeToppings : fields['free-toppings'].checked,
    };
  }

  function updateDraft(draft) {
    drafts.set(activeId, draft);
    canvas.setDraft(activeId, draft);
    updatePhotoControls(draft);
    freeToppingsField.hidden = !draft.extras || draft.kind !== 'item';
    if (canPublish) announce('Unpublished changes');
    updateActions();
  }

  async function resizePhoto(file) {
    const format = /^image\/(?:jpeg|png|webp)$/i;
    if ((!file.type && !/\.(?:jpe?g|png|webp)$/i.test(file.name)) || (file.type && !format.test(file.type))) {
      throw new Error('Choose a JPG, PNG or WebP image.');
    }
    if (file.size > 20000000) throw new Error('Choose a photo under 20 MB.');
    let image;
    try {
      image = await createImageBitmap(file);
      const output = document.createElement('canvas');
      const context = output.getContext('2d');
      for (const edge of [1600, 1200, 900, 640]) {
        const scale = Math.min(1, edge / Math.max(image.width, image.height));
        output.width = Math.max(1, Math.round(image.width * scale));
        output.height = Math.max(1, Math.round(image.height * scale));
        context.drawImage(image, 0, 0, output.width, output.height);
        const blob = await new Promise(resolve => output.toBlob(resolve, 'image/webp', 0.85));
        if (blob && blob.size <= 1900000) return blob;
      }
    } catch {
      throw new Error('This photo could not be read. Choose another JPG, PNG or WebP image.');
    } finally {
      image?.close();
    }
    throw new Error('Choose a smaller photo.');
  }

  function releasePhoto(draft) {
    if (draft?.previewPhoto) URL.revokeObjectURL(draft.previewPhoto);
  }

  function addNew(category) {
    if (saving || preparing || layoutEditor?.busy || !canPublish) return;
    const isExtra = category === 'extras';
    const hasDetails = !isExtra;
    const emptyText = {en: '', ka: ''};
    const id = (isExtra ? 'extra-new-' : 'new-') + crypto.randomUUID();
    const item = {
      id, category, kind: isExtra ? 'extra' : 'item', added: true, create: true, revision: 0,
      name: emptyText, price: null, visible: true, photoEditable: hasDetails,
      description: hasDetails ? emptyText : null,
      ingredients: category === 'desserts' ? emptyText : null,
      group: isExtra ? 'drizzles' : undefined, extras: false, freeToppings: false,
    };
    items.set(id, item);
    itemOption(item);
    drafts.set(id, item);
    canvas.setDraft(id, item);
    selectItem(id, true);
    announce('');
    fields['name-en'].focus();
  }

  async function connectCanvas() {
    if (canvas) return;
    canvas = iframe.contentWindow.bakeMenuCanvas;
    if (!canvas) {
      announce('The menu canvas could not load. Reload the editor to try again.', true);
      return;
    }
    canPublish = await canvas.ready;
    if (!canPublish) announce('Published edits could not load. Reload the editor before making changes.', true);
    for (const item of canvas.list()) {
      items.set(item.id, item);
      if (!item.deleted) itemOption(item);
    }
    renderTrash();
    if (canPublish) {
      layoutEditor = window.createBakeLayoutEditor({
        panel: layoutPanel, canvas, items, resizePhoto, csrf: host.dataset.csrf,
        onChange() {
          for (const [category, group] of groups) group.label = categoryName(category);
          updateActions();
        },
      });
    }
    canvas.onSelect(id => {
      if (saving || preparing || layoutEditor?.busy) return;
      selectItem(id);
      if (matchMedia('(max-width: 780px)').matches) picker.scrollIntoView({block: 'start'});
    });
    canvas.onAdd(addNew, canPublish);
    updateActions();
  }

  iframe.addEventListener('load', connectCanvas, {once: true});
  if (iframe.contentWindow.bakeMenuCanvas) connectCanvas();
  showLayout.addEventListener('click', () => showSettings(true));
  showItems.addEventListener('click', () => showSettings(false));
  picker.addEventListener('change', () => selectItem(picker.value, true));

  form.addEventListener('input', event => {
    if (event.target !== photoInput) updateDraft(currentValues());
  });
  changePhoto.addEventListener('click', () => photoInput.click());
  photoInput.addEventListener('change', async () => {
    const file = photoInput.files[0];
    photoInput.value = '';
    if (!file || preparing) return;
    preparing = true;
    updateActions();
    announce('Preparing photo…');
    try {
      const photoFile = await resizePhoto(file);
      const previous = currentValues();
      const previewPhoto = URL.createObjectURL(photoFile);
      updateDraft({...previous, photoFile, previewPhoto, photoName: file.name, removePhoto: false});
      releasePhoto(previous);
    } catch (error) {
      announce(error.message, true);
    } finally {
      preparing = false;
      updateActions();
    }
  });
  restorePhoto.addEventListener('click', () => {
    const saved = items.get(activeId);
    const previous = currentValues();
    const hasTextEdits = ['name', 'description', 'ingredients'].some(key => (
      ['en', 'ka'].some(language => previous[key]?.[language] !== saved[key]?.[language])
    ));
    const hasOtherEdits = hasTextEdits || previous.price !== saved.price
      || previous.extras !== saved.extras || previous.freeToppings !== saved.freeToppings
      || previous.visible !== saved.visible || !fields.price.validity.valid;
    if (saved.create || saved.photo || hasOtherEdits) {
      updateDraft({
        ...previous, photo: null, photoFile: null, previewPhoto: null, photoName: '',
        removePhoto: Boolean(saved.photo),
      });
    } else {
      drafts.delete(activeId);
      canvas.setDraft(activeId, null);
      updatePhotoControls(saved);
      updateActions();
      announce('');
    }
    if (!saved.photo) photoNotice.textContent = saved.hasOriginalPhoto ? 'Original photo restored.' : 'Photo removed.';
    releasePhoto(previous);
    changePhoto.focus();
  });
  resetButton.addEventListener('click', () => {
    const previous = drafts.get(activeId);
    drafts.delete(activeId);
    releasePhoto(previous);
    if (previous?.create) {
      items.delete(activeId);
      canvas.discardNew(activeId);
      picker.selectedOptions[0]?.remove();
      selectItem('');
    } else {
      canvas.setDraft(activeId, null);
      selectItem(activeId);
    }
    announce('Edits discarded.');
  });
  previewButton.addEventListener('click', () => {
    iframe.scrollIntoView({block: 'nearest'});
    canvas.openItem(activeId);
  });

  async function requestUpdate(body) {
    const headers = {'X-CSRF-Token': host.dataset.csrf};
    if (typeof body === 'string') headers['Content-Type'] = 'application/json';
    const response = await fetch('publish.php', {method: 'POST', headers, body});
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.item) {
      throw new Error(result?.error ?? 'The change could not be saved. Please try again.');
    }
    return result.item;
  }

  async function changeTrash(id, action) {
    if (!canPublish || saving || preparing) return;
    const item = items.get(id);
    const deleting = action === 'delete';
    if (!item || item.create || item.kind === 'group' || Boolean(item.deleted) === deleting) return;
    saving = true;
    for (const field of fields) field.disabled = true;
    updateActions();
    announce(deleting ? 'Moving to Trash…' : 'Restoring…');
    try {
      const result = await requestUpdate(JSON.stringify({action, id, revision: item.revision}));
      const updated = {...item, ...result};
      items.set(id, updated);
      canvas.setDeleted(id, result);
      if (deleting) {
        releasePhoto(drafts.get(id));
        drafts.delete(id);
        [...picker.options].find(option => option.value === id)?.remove();
        selectItem('');
        trash.open = true;
      } else {
        itemOption(updated);
      }
      renderTrash();
      announce(deleting ? 'Moved to Trash.' : 'Restored to the menu editor.');
    } catch (error) {
      announce(error.message, true);
    } finally {
      saving = false;
      for (const field of fields) field.disabled = false;
      updateActions();
      trash.querySelector('summary').focus();
    }
  }

  deleteButton.addEventListener('click', () => {
    const item = items.get(activeId);
    deleteMessage.textContent = `“${item.name.en}” will be removed from the menu. You can restore it from Trash.`;
    if (drafts.has(activeId)) deleteMessage.textContent += ' Unpublished edits will be discarded.';
    confirmation.returnValue = '';
    confirmation.showModal();
  });
  confirmation.addEventListener('close', () => {
    if (confirmation.returnValue === 'delete') void changeTrash(activeId, 'delete');
  });
  trashList.addEventListener('click', event => {
    const button = event.target.closest('[data-restore]');
    if (button) void changeTrash(button.dataset.restore, 'restore');
  });

  window.addEventListener('beforeunload', event => {
    if (drafts.size === 0 && !layoutEditor?.changed) return;
    event.preventDefault();
    event.returnValue = true;
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!canPublish || saving || preparing || !drafts.has(activeId)) return;
    const id = activeId;
    const {photoFile, previewPhoto, photoName, removePhoto, create, ...item} = currentValues();
    saving = true;
    for (const field of fields) field.disabled = true;
    updateActions();
    announce('Publishing…');
    try {
      const request = new FormData();
      request.set('item', JSON.stringify({...item, create, removePhoto}));
      if (photoFile) request.set('photo', photoFile, 'menu-photo');
      const result = await requestUpdate(request);
      const saved = {...item, ...result};
      items.set(id, saved);
      canvas.accept(id, result);
      if (previewPhoto) URL.revokeObjectURL(previewPhoto);
      drafts.delete(id);
      picker.selectedOptions[0].textContent = saved.name.en;
      selectItem(id);
      announce('Published to the live menu.');
    } catch (error) {
      announce(error.message || 'The change could not be published.', true);
    } finally {
      saving = false;
      for (const field of fields) field.disabled = false;
      updateActions();
    }
  });
})();
