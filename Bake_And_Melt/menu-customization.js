(() => {
  'use strict';

  window.createBakeMenuCustomization = function (copy, editorMode) {
    const root = document.documentElement;
    const main = document.querySelector('main');
    const sectionNodes = new Map([...main.querySelectorAll(':scope > .menu-section')].map(node => [node.id, node]));
    const destinations = new Map([
      ['desserts', main.querySelector('.treat-grid')],
      ['hot-drinks', main.querySelector('.hot-list')],
      ['iced-coffees', main.querySelector('#iced-coffees .drink-grid')],
      ['lemonades', main.querySelector('#lemonades .drink-grid')],
    ]);
    const masthead = document.querySelector('.masthead');
    const logo = masthead.querySelector('.brand img');
    const originalLogo = logo.getAttribute('src');
    const brandLink = logo.parentElement;
    const brandText = document.createElement('span');
    brandText.className = 'custom-brand-name';
    brandLink.append(brandText);
    const intro = document.createElement('p');
    intro.className = 'custom-menu-intro';
    main.querySelector('.currency').after(intro);
    const footer = document.querySelector('footer');
    const phone = footer.querySelector('a[href^="tel:"]');
    const email = document.createElement('a');
    phone.after(email);
    const credit = footer.querySelector('.credit');
    const localized = key => ({en: copy.en[key], ka: copy.ka[key]});
    const blank = () => ({en: '', ka: ''});
    const labels = Object.fromEntries(['details', 'currency', 'drizzles', 'fruits', 'extraDrizzle', 'extraFruit', 'total', 'done']
      .map(key => [key, localized(key)]));
    const defaults = {
      revision: 0,
      theme: {page: '#efb4c4', paper: '#f7cbd6', accent: '#a83150', ink: '#77364b',
        font: 'original', georgianFont: 'serif', density: 'original', custom: false},
      brand: {title: {en: 'Bake & Melt', ka: 'Bake & Melt'}, intro: blank(),
        kicker: localized('madeForYou'), tagline: localized('footerTagline'), address: localized('address'),
        phone: phone.textContent.trim(), email: '', logoMode: 'original', showFooter: true, showCredit: true},
      labels,
      sections: [...sectionNodes.keys()].map(id => ({id, name: localized(id),
        caption: id === 'hot-drinks' ? localized('hotCaption') : blank(), visible: true, layout: 'original', items: []})),
    };
    let saved = defaults;
    let draft = null;
    const active = () => draft ?? saved;

    function createSection(section) {
      if (sectionNodes.has(section.id) || !/^section-[a-f0-9-]{36}$/.test(section.id)) return;
      const node = document.createElement('section');
      node.className = 'menu-section custom-menu-section';
      node.id = section.id;
      node.setAttribute('aria-labelledby', `title-${section.id}`);
      node.innerHTML = '<div class="section-heading"><div><h2></h2></div></div><div class="custom-section-items"></div>';
      node.querySelector('h2').id = `title-${section.id}`;
      main.append(node);
      sectionNodes.set(section.id, node);
      destinations.set(section.id, node.lastElementChild);
    }

    function restoreOrder(parent, nodes) {
      const wanted = new Set(nodes);
      const existing = [...parent.children].filter(node => wanted.has(node));
      if (existing.length === nodes.length && existing.every((node, i) => node === nodes[i])) return;
      for (const node of nodes) parent.append(node);
    }

    function resolvePlacement(cards) {
      const placed = new Set();
      const available = new Map(cards.map(card => [card.id, card]));
      const order = new Map(active().sections.map(section => [section.id, []]));
      for (const {id, items} of active().sections) {
        if (!destinations.has(id)) continue;
        const target = order.get(id);
        for (const itemId of items) {
          const card = available.get(itemId);
          if (!card || placed.has(itemId)) continue;
          target.push(card);
          placed.add(itemId);
        }
      }
      for (const card of cards) {
        if (!placed.has(card.id)) order.get(card.original.category)?.push(card);
      }
      return order;
    }

    function renderSections(language, cards) {
      const settings = active();
      const visibleNodes = new Set();
      for (const section of settings.sections) {
        createSection(section);
        const node = sectionNodes.get(section.id);
        if (!node) continue;
        visibleNodes.add(node);
        node.hidden = !editorMode && (!section.visible || (section.id === 'extras' && node.dataset.noExtras === 'true'));
        node.classList.toggle('section-unlisted', editorMode && !section.visible);
        node.dataset.layout = section.layout;
        const heading = node.querySelector('.section-heading h2');
        heading.textContent = section.name[language];
        let caption = node.querySelector('.section-heading .section-caption');
        if (!caption && section.caption[language]) {
          caption = document.createElement('p');
          caption.className = 'section-caption';
          heading.after(caption);
        }
        if (caption) {
          caption.textContent = section.caption[language];
          caption.hidden = !caption.textContent;
        }
        if (section.id === 'desserts') node.classList.toggle('show-section-heading',
          section.name[language] !== defaults.sections[0].name[language] || Boolean(section.caption[language]));
      }
      restoreOrder(main, [...visibleNodes]);
      for (const node of sectionNodes.values()) if (!visibleNodes.has(node)) node.hidden = true;
      for (const [sectionId, entries] of resolvePlacement(cards)) {
        const target = destinations.get(sectionId);
        if (!target) continue;
        for (const card of entries) {
          card.node.classList.toggle('relocated-card', sectionId !== card.original.category);
          card.node.dataset.displaySection = sectionId;
        }
        restoreOrder(target, entries.map(card => card.node));
      }
    }

    return {
      setSaved(config) { saved = config ?? defaults; draft = null; },
      setDraft(config) { draft = config; },
      getSaved() { return structuredClone(saved); },
      getSections() { return active().sections; },
      getOrder(cards) {
        return new Map([...resolvePlacement(cards)].map(([id, entries]) => [id, entries.map(card => card.id)]));
      },
      canAdd(sectionId) { return saved.sections.some(section => section.id === sectionId); },
      destination(sectionId) { return destinations.get(sectionId); },
      prepareSections() { active().sections.forEach(createSection); },
      words(language) {
        const settings = active();
        const words = {...copy[language]};
        Object.entries(settings.labels).forEach(([key, values]) => { words[key] = values[language]; });
        settings.sections.forEach(section => { words[section.id] = section.name[language]; });
        words.madeForYou = settings.brand.kicker[language];
        words.footerTagline = settings.brand.tagline[language];
        words.address = settings.brand.address[language];
        return words;
      },
      render(language, cards) {
        const {theme, brand, photo, previewLogo} = active();
        root.dataset.menuTheme = theme.custom ? 'custom' : 'original';
        root.dataset.menuFont = theme.font;
        root.dataset.georgianFont = theme.georgianFont;
        root.dataset.menuDensity = theme.density;
        for (const color of ['page', 'paper', 'accent', 'ink']) root.style.setProperty(`--menu-${color}`, theme[color]);
        const name = brand.title[language];
        document.title = `${name} · ${language === 'ka' ? 'მენიუ' : 'The menu'}`;
        brandLink.setAttribute('aria-label', name);
        brandText.textContent = name;
        brandText.hidden = brand.logoMode !== 'text';
        logo.alt = name;
        logo.hidden = brand.logoMode === 'text';
        const uploadedLogo = previewLogo ?? (photo && /^[a-f0-9]{64}$/.test(photo)
          ? `menu-photo.php?${new URLSearchParams({id: 'menu-settings', v: photo})}` : null);
        const logoSrc = brand.logoMode === 'custom' && uploadedLogo ? uploadedLogo : originalLogo;
        if (logo.getAttribute('src') !== logoSrc) logo.setAttribute('src', logoSrc);
        masthead.classList.toggle('uploaded-logo', logoSrc !== originalLogo);
        intro.textContent = brand.intro[language];
        intro.hidden = !intro.textContent;
        const tagline = footer.querySelector('.footer-tagline');
        tagline.hidden = !brand.tagline[language];
        const address = footer.querySelector('[data-copy="address"]');
        address.hidden = !brand.address[language];
        phone.textContent = brand.phone;
        phone.href = `tel:${brand.phone.replace(/[^+0-9]/g, '')}`;
        phone.hidden = !brand.phone;
        email.textContent = brand.email;
        email.href = `mailto:${brand.email}`;
        email.hidden = !brand.email;
        credit.hidden = !brand.showCredit;
        // Keep the staff sign-in link available in the footer.
        footer.classList.toggle('hide-footer-details', !brand.showFooter);
        renderSections(language, cards);
      },
    };
  };
})();
