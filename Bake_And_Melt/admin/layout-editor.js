(() => {
  'use strict';

  window.createBakeLayoutEditor = function ({panel, canvas, items, resizePhoto, csrf, onChange}) {
    let draft = canvas.savedSettings();
    let sectionId = draft.sections[0].id;
    let itemId = '';
    let changed = false;
    let busy = false;
    let logoFile;
    let logoUrl;

    const form = document.createElement('form');
    const actions = document.createElement('div');
    actions.className = 'publish-actions';
    const publish = document.createElement('button');
    publish.type = 'submit';
    publish.className = 'button primary';
    publish.textContent = 'Publish menu settings';
    const status = document.createElement('p');
    status.className = 'layout-status';
    status.setAttribute('role', 'status');
    const sectionFields = document.createElement('div');
    sectionFields.id = 'layout-sections';
    const logoInput = document.createElement('input');
    logoInput.type = 'file';
    logoInput.accept = 'image/jpeg,image/png,image/webp';

    function resetLogo() {
      if (logoUrl) URL.revokeObjectURL(logoUrl);
      logoFile = logoUrl = undefined;
      logoInput.value = '';
    }

    function button(label, action) {
      const element = document.createElement('button');
      element.className = 'button';
      element.type = 'button';
      element.textContent = label;
      element.addEventListener('click', action);
      return element;
    }

    function update() {
      changed = true;
      canvas.previewSettings(logoUrl ? {...draft, previewLogo: logoUrl} : draft);
      status.textContent = 'Unpublished menu settings.';
      status.classList.remove('error');
      publish.disabled = discard.disabled = false;
      onChange();
    }

    function discardChanges() {
      canvas.previewSettings(null);
      draft = canvas.savedSettings();
      changed = false;
      resetLogo();
      render();
      status.classList.remove('error');
      status.textContent = 'Menu settings restored.';
      onChange();
    }

    const discard = button('Discard changes', discardChanges);
    actions.append(publish, discard);
    panel.append(form);

    function labelled(label, control) {
      const field = document.createElement('label');
      field.append(label, control);
      if (control.type === 'checkbox') field.className = 'availability';
      return field;
    }

    function select(options, value, change) {
      const control = document.createElement('select');
      for (const [id, name] of options) control.add(new Option(name, id));
      control.value = value;
      control.addEventListener('change', () => change(control.value));
      return control;
    }

    function textField(label, model, key, limit, options = {}) {
      const control = document.createElement(options.multiline ? 'textarea' : 'input');
      if (options.multiline) control.rows = 2;
      else control.type = options.type ?? 'text';
      control.maxLength = limit;
      control.required = options.required ?? false;
      control.value = model[key];
      if (options.language) control.lang = options.language;
      control.addEventListener('input', () => {
        model[key] = control.value;
        update();
        options.afterChange?.(control.value);
      });
      return labelled(label, control);
    }

    function localized(label, model, key, limit, options = {}) {
      const fields = document.createElement('div');
      fields.className = 'layout-localized';
      fields.append(
        textField(`${label} (EN)`, model[key], 'en', limit, {...options, language: 'en'}),
        textField(`${label} (ქართული)`, model[key], 'ka', limit, {...options, afterChange: undefined, language: 'ka'}),
      );
      return fields;
    }

    function toggle(label, model, key) {
      const control = document.createElement('input');
      control.type = 'checkbox';
      control.checked = model[key];
      control.addEventListener('change', () => {
        model[key] = control.checked;
        update();
      });
      return labelled(label, control);
    }

    function choices(label, model, key, options) {
      return labelled(label, select(options, model[key], value => {
        model[key] = value;
        update();
      }));
    }

    function group(title, children, open) {
      const section = document.createElement('details');
      section.className = 'layout-group';
      section.open = open;
      const heading = document.createElement('summary');
      heading.textContent = title;
      const inner = document.createElement('div');
      inner.append(...children);
      section.append(heading, inner);
      return section;
    }

    function orderButtons(index, length, move, label) {
      const up = button('↑', () => move(-1));
      const down = button('↓', () => move(1));
      up.setAttribute('aria-label', `Move ${label} up`);
      down.setAttribute('aria-label', `Move ${label} down`);
      up.disabled = index < 1;
      down.disabled = index < 0 || index === length - 1;
      return [up, down];
    }

    function swap(list, index, delta) {
      const target = index + delta;
      [list[index], list[target]] = [list[target], list[index]];
      update();
      renderSections();
    }

    function renderSections() {
      const sections = draft.sections;
      const current = sections.find(section => section.id === sectionId) ?? sections[0];
      sectionId = current.id;
      const index = sections.indexOf(current);
      const options = sections.map(section => [section.id, section.name.en]);
      const selectSection = select(options, sectionId, id => {
        sectionId = id;
        renderSections();
      });
      const buttons = document.createElement('div');
      buttons.className = 'layout-buttons';
      const add = button('+ Add section', () => {
        const id = `section-${crypto.randomUUID()}`;
        sections.push({id, name: {en: 'New section', ka: 'ახალი განყოფილება'}, caption: {en: '', ka: ''},
          layout: 'cards', items: [], visible: true});
        sectionId = id;
        update();
        renderSections();
        sectionFields.querySelector('input')?.focus();
      });
      add.disabled = sections.length >= 25;
      buttons.append(...orderButtons(index, sections.length, delta => swap(sections, index, delta), 'section'), add);
      sectionFields.replaceChildren(
        labelled('Section', selectSection), buttons,
        localized('Heading', current, 'name', 100, {required: true, afterChange: value => {
          selectSection.selectedOptions[0].textContent = value;
        }}),
        localized('Subtitle', current, 'caption', 240),
        toggle('Show on the public menu', current, 'visible'),
      );
      if (sectionId === 'extras') return;
      sectionFields.append(choices('Section layout', current, 'layout',
        [['original', 'Original'], ['cards', 'Cards'], ['list', 'List']]));

      const placement = canvas.itemOrder();
      const list = placement.get(sectionId).filter(id => items.has(id) && !items.get(id).deleted && !items.get(id).create);
      if (list.length === 0) {
        if (sectionId.startsWith('section-') && !canvas.savedSettings().sections.some(section => section.id === sectionId)) {
          sectionFields.append(button('Remove empty section', () => {
            sections.splice(index, 1);
            update();
            renderSections();
          }));
        }
        return;
      }
      if (!list.includes(itemId)) itemId = list[0];
      const saveOrder = () => {
        for (const section of sections) {
          section.items = placement.get(section.id).filter(id => items.has(id) && !items.get(id).create);
        }
        update();
        renderSections();
      };
      const itemIndex = list.indexOf(itemId);
      const itemButtons = document.createElement('div');
      itemButtons.className = 'layout-buttons';
      itemButtons.append(...orderButtons(itemIndex, list.length, delta => {
        const next = list[itemIndex + delta];
        const order = placement.get(sectionId);
        const first = order.indexOf(itemId);
        const second = order.indexOf(next);
        [order[first], order[second]] = [order[second], order[first]];
        saveOrder();
      }, 'item'));
      const targets = options.filter(([id]) => id !== 'extras' && id !== sectionId);
      sectionFields.append(
        labelled('Item order', select(list.map(id => [id, items.get(id).name.en]), itemId, id => {
          itemId = id;
          renderSections();
        })),
        itemButtons,
        labelled('Move item to', select([['', 'Choose another section'], ...targets], '', id => {
          if (!id) return;
          const from = placement.get(sectionId);
          from.splice(from.indexOf(itemId), 1);
          placement.get(id).push(itemId);
          sectionId = id;
          saveOrder();
        })),
      );
    }

    logoInput.addEventListener('change', async () => {
      if (busy || !logoInput.files.length) return;
      const file = logoInput.files[0];
      setBusy(true);
      status.textContent = 'Preparing logo…';
      try {
        const prepared = await resizePhoto(file);
        resetLogo();
        logoFile = prepared;
        logoUrl = URL.createObjectURL(prepared);
        draft.brand.logoMode = 'custom';
        render();
        update();
      } catch (error) {
        status.textContent = error.message;
        status.classList.add('error');
      } finally {
        setBusy(false);
      }
    });

    function render() {
      const {brand, theme, labels} = draft;
      const colors = document.createElement('div');
      colors.className = 'layout-colors';
      for (const [key, name] of [['page','Page'], ['paper','Menu'], ['accent','Accent'], ['ink','Text']]) {
        colors.append(textField(name, theme, key, 7, {type: 'color'}));
      }
      const groupsOpen = [...form.querySelectorAll(':scope > details')].map(section => section.open);
      form.replaceChildren(
        group('Brand & footer', [
          localized('Menu name', brand, 'title', 100, {required: true}),
          choices('Logo', brand, 'logoMode', [['original','Original Bake & Melt logo'], ['custom','Uploaded logo'], ['text','Name as text']]),
          labelled('Upload a logo', logoInput),
          localized('Introduction', brand, 'intro', 350, {multiline: true}),
          localized('Menu heading label', brand, 'kicker', 80),
          localized('Footer tagline', brand, 'tagline', 160),
          localized('Address', brand, 'address', 150),
          textField('Phone', brand, 'phone', 36, {type: 'tel'}),
          textField('Email', brand, 'email', 254, {type: 'email'}),
          toggle('Show footer details', brand, 'showFooter'),
          toggle('Show website credit', brand, 'showCredit'),
        ], groupsOpen[0] ?? false),
        group('Sections & order', [sectionFields], groupsOpen[1] ?? true),
        group('Colors & typography', [
          toggle('Use custom colors', theme, 'custom'), colors,
          choices('English headings', theme, 'font', [['original','Bake & Melt'], ['modern','Manrope'], ['serif','Georgia']]),
          choices('Georgian headings', theme, 'georgianFont', [['serif','Noto Serif Georgian'], ['sans','Noto Sans Georgian']]),
          choices('Spacing', theme, 'density', [['original','Original'], ['compact','Compact'], ['spacious','Spacious']]),
        ], groupsOpen[2] ?? false),
        group('Menu labels', [
          ['details', 'Details button'], ['currency', 'Currency note'], ['drizzles', 'Toppings group'],
          ['fruits', 'Fruit group'], ['extraDrizzle', 'Toppings in details'], ['extraFruit', 'Fruit in details'],
          ['total', 'Total'], ['done', 'Done button'],
        ].map(([key, label]) => localized(label, labels, key, 100, {required: true})), groupsOpen[3] ?? false),
        actions, status,
      );
      renderSections();
      publish.disabled = discard.disabled = !changed;
    }

    function setBusy(value) {
      busy = value;
      form.inert = busy;
      publish.disabled = discard.disabled = busy || !changed;
      onChange();
    }

    form.addEventListener('invalid', event => {
      const group = event.target.closest('details');
      if (group) group.open = true;
    }, true);

    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (busy || !changed) return;
      setBusy(true);
      status.classList.remove('error');
      status.textContent = 'Publishing menu settings…';
      try {
        const body = new FormData();
        body.set('item', JSON.stringify({...draft, action: 'settings'}));
        if (logoFile) body.set('photo', logoFile, 'menu-logo');
        const response = await fetch('publish.php', {method: 'POST', headers: {'X-CSRF-Token': csrf}, body});
        const result = await response.json().catch(() => null);
        if (!response.ok || !result?.settings) throw new Error(result?.error ?? 'The menu settings could not be published.');
        canvas.saveSettings(result.settings);
        draft = canvas.savedSettings();
        changed = false;
        resetLogo();
        render();
        status.textContent = 'Published to the live menu.';
      } catch (error) {
        status.textContent = error.message;
        status.classList.add('error');
      } finally {
        setBusy(false);
        if (!publish.disabled) publish.focus();
      }
    });

    render();
    return {refresh: renderSections, get changed() { return changed; }, get busy() { return busy; }};
  };
})();
