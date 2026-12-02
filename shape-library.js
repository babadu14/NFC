(() => {
  'use strict';
  window.createNfcShapeLibrary = ({ onAdd, renderIcon }) => {
    const byId = id => document.getElementById(id);
    const shapes = window.NfcDesignGeometry.shapes;
    const dialog = byId('shape-library'), trigger = byId('open-shape-library');
    const search = byId('shape-search'), grid = byId('shape-library-grid');
    const filters = byId('shape-library-filters'), count = byId('shape-library-count');
    const empty = byId('shape-library-empty'), error = byId('shape-library-error');
    const normalize = text => String(text).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    let category = 'All', previousFocus = null;
    const entries = [], categoryButtons = [];
    const addButton = type => {
      const definition = shapes[type], button = document.createElement('button');
      button.type = 'button'; button.className = 'shape-add'; button.dataset.shape = type;
      button.setAttribute('aria-label', 'Add ' + definition.name.toLowerCase());
      button.title = definition.name;
      const label = document.createElement('span'); label.textContent = definition.name;
      button.append(renderIcon(type), label);
      button.addEventListener('click', () => {
        if (onAdd(type) === false) {
          error.textContent = 'You can add up to 50 shapes to one card. Remove a shape to add another.';
          error.hidden = false;
          return;
        }
        if (dialog.open && dialog.contains(button)) dialog.close();
      });
      return button;
    };
    const quick = ['square', 'circle', 'triangle', 'diamond', 'hexagon', 'star', 'heart', 'arch', 'wave', 'ring'];
    for (const type of quick) byId('shape-picker').append(addButton(type));
    for (const [type, definition] of Object.entries(shapes)) {
      const button = addButton(type);
      grid.append(button);
      entries.push({ button, category: definition.category, terms: normalize([definition.name, type.replaceAll('-', ' '), definition.category, definition.tags || '', window.NfcI18n?.t(definition.name, 'ka') || '', window.NfcI18n?.t(definition.category, 'ka') || ''].join(' ')) });
    }
    function filter() {
      const words = normalize(search.value).split(/\s+/).filter(Boolean);
      let visible = 0;
      for (const entry of entries) {
        entry.button.hidden = (category !== 'All' && entry.category !== category) || !words.every(word => entry.terms.includes(word));
        if (!entry.button.hidden) ++visible;
      }
      for (const { button, name } of categoryButtons) button.setAttribute('aria-pressed', String(name === category));
      count.textContent = visible + (visible === 1 ? ' shape' : ' shapes') + (words.length ? ' found' : ' to explore');
      empty.hidden = visible !== 0;
      grid.scrollTop = 0;
      error.hidden = true;
    }
    for (const name of ['All', 'Basics', 'Polygons', 'Stars', 'Organic', 'Symbols', 'Frames', 'Waves']) {
      const button = document.createElement('button');
      button.type = 'button'; button.textContent = name; button.className = 'shape-category';
      button.addEventListener('click', () => { category = name; filter(); });
      filters.append(button); categoryButtons.push({ button, name });
    }
    search.addEventListener('input', filter);
    window.addEventListener('nfc-language-change', filter);
    search.addEventListener('keydown', event => { if (event.key === 'Enter') event.preventDefault(); });
    trigger.addEventListener('click', () => {
      if (dialog.open) return;
      previousFocus = document.activeElement;
      filter(); dialog.showModal();
      document.documentElement.classList.add('is-shape-library-open');
      search.focus({ preventScroll: true });
    });
    byId('close-shape-library').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
    });
    dialog.addEventListener('close', () => {
      document.documentElement.classList.remove('is-shape-library-open');
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
      previousFocus = null;
    });
    filter();
    return { filter };
  };
})();
