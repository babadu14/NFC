(() => {
  'use strict';
  const data=JSON.parse(document.getElementById('menu-data').textContent);
  const items=new Map(data.items.map(item=>[item.id,item]));
  const extras=new Map(data.extras.map(extra=>[extra.id,extra]));
  const $=selector=>document.querySelector(selector);
  const $$=selector=>[...document.querySelectorAll(selector)];
  const esc=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const money=cents=>`${(cents/100).toFixed(2)} ₾`;
  let language='en',currentItem=null,selected=[];
  try{language=JSON.parse(localStorage.getItem('bm-cafe-language'))==='ka'?'ka':'en';}catch{}
  const copy={
    en:{details:'Details',skip:'Skip to menu',address:'3a Vekua St, Tbilisi',currency:'All prices in GEL (₾)',madeForYou:'BAKE & MELT',hotCaption:'Your favourite, freshly poured.',extras:'A little extra happiness',drizzles:'Warm drizzles',fruits:'Fruits',groupTotal:'total',footerTagline:'A little bake. A lot of melt.',close:'Close',view:'View',total:'Total',extraDrizzle:'Toppings / warm drizzles',extraFruit:'Fruits',done:'Done',desserts:'The sweet stuff','hot-drinks':'Hot drinks','iced-coffees':'Iced coffees',lemonades:'Signature lemonades'},
    ka:{details:'დეტალები',skip:'მენიუზე გადასვლა',address:'ვეკუას ქ. 3ა, თბილისი',currency:'ფასები მოცემულია ლარში (₾)',madeForYou:'BAKE & MELT',hotCaption:'შენი საყვარელი, ახლად მომზადებული.',extras:'ცოტა მეტი ბედნიერება',drizzles:'თბილი სოუსები',fruits:'ხილი',groupTotal:'ჯამში',footerTagline:'ცოტა ცხობა. ბევრი სიტკბო.',close:'დახურვა',view:'დეტალები:',total:'ჯამი',extraDrizzle:'მოსაყრელები / თბილი სოუსები',extraFruit:'ხილი',done:'მზადაა',desserts:'ტკბილეული','hot-drinks':'ცხელი სასმელები','iced-coffees':'ცივი ყავა',lemonades:'საფირმო ლიმონათები'}
  };
  const title=item=>item.name[language];
  const editorMode = window.parent !== window && new URLSearchParams(location.search).get('editor') === '1';
  const customization = window.createBakeMenuCustomization(copy, editorMode);
  const words = () => customization.words(language);
  const emptyText = {en: '', ka: ''};
  function readCard(node, item) {
    const name = node.querySelector('h3[data-en][data-ka]');
    const ingredients = node.querySelector('.ingredients');
    const image = node.querySelector('.photo img');
    const id = node.dataset.item;
    const hotPrice = node.querySelector('.hot-price');
    let hotDetails;
    if (hotPrice && editorMode) {
      hotDetails = document.createElement('button');
      hotDetails.className = 'dish-details open-item hot-details';
      hotDetails.type = 'button';
      hotDetails.dataset.open = id;
      hotDetails.dataset.copy = 'details';
      hotDetails.hidden = true;
      node.append(hotDetails);
    }
    return {
      id, node, name, ingredients, image, hotDetails, hotPrice,
      cardDescription: node.querySelector('.treat-description'),
      originalImage: image?.getAttribute('src'),
      originalName: {en: name.dataset.en, ka: name.dataset.ka},
      originalIngredients: ingredients && {en: ingredients.dataset.en, ka: ingredients.dataset.ka},
      original: item,
      badge: node.querySelector('.price-tag'),
      customPrice: node.querySelector('.custom-price'),
    };
  }
  const cards = $$('.item[data-item]').map(node => readCard(node, items.get(node.dataset.item)));
  const extraOptions = data.extras.map(extra => ({
    ...extra,
    entryId: `extra-${extra.id}`,
    node: document.querySelector(`[data-extra-entry="extra-${extra.id}"]`),
  }));
  const extraGroups = Object.entries(data.extraGroupPrices).map(([group, price]) => ({
    group, price,
    entryId: `extra-group-${group}`,
    node: document.querySelector(`[data-extra-entry="extra-group-${group}"]`),
  }));
  const groupPrices = {...data.extraGroupPrices};
  const freeLabel = {en: 'Included', ka: 'ფასში შედის'};
  const published = new Map();
  const drafts = new Map();
  const entryUpdate = id => drafts.get(id) ?? published.get(id);
  const selectable = new Map([
    ...cards.map(card => [card.id, card.node]),
    ...extraOptions.map(option => [option.entryId, option.node]),
    ...extraGroups.map(group => [group.entryId, group.node]),
  ].filter(([, node]) => node));
  const optionsFor = group => extraOptions.map(option => extras.get(option.id))
    .filter(option => option.group === group && isListed(option));

  function isListed(entry) {
    return entry.visible !== false && !entry.deleted;
  }

  function makeSelectable(node) {
    if (!editorMode || node.querySelector('button:not(.hot-details)')) return;
    node.tabIndex = 0;
    node.setAttribute('role', 'button');
  }

  function extraList(group) {
    return extraGroups.find(entry => entry.group === group)?.node?.nextElementSibling;
  }

  function insertAddedEntry(id, entry) {
    if (selectable.has(id)) return;
    if (entry.kind === 'extra') {
      const container = extraList(entry.group);
      if (!container) return;
      const node = document.createElement('li');
      node.dataset.extraEntry = id;
      const option = {...entry, id: id.slice('extra-'.length), entryId: id, node};
      extraOptions.push(option);
      container.append(node);
      selectable.set(id, node);
      makeSelectable(node);
      return;
    }

    const container = customization.destination(entry.category);
    if (!container) return;
    const node = document.createElement('article');
    node.dataset.item = id;
    const heading = '<h3 data-en="" data-ka=""></h3>';
    const price = '<strong class="custom-price"></strong>';
    const photo = `<button class="photo open-item" type="button" data-open="${esc(id)}"><img alt="" loading="lazy" decoding="async"></button>`;
    const details = `<button class="dish-details open-item" type="button" data-open="${esc(id)}" data-copy="details"></button>`;
    if (entry.category === 'hot-drinks') {
      node.className = 'item hot-row';
      node.innerHTML = `${heading}<span class="leader"></span><strong class="hot-price"></strong>`;
    } else if (entry.category === 'desserts') {
      node.className = 'item treat-card custom-treat';
      node.innerHTML = `<div class="treat-photo">${photo}</div><div class="treat-copy">${heading}<p class="ingredients" data-en="" data-ka=""></p>${price}${details}</div>`;
    } else {
      node.className = 'item drink-card custom-drink';
      node.innerHTML = `<div class="drink-photo">${photo}</div>${heading}<div class="custom-drink-actions">${price}${details}</div>`;
    }
    cards.push(readCard(node, {...entry, id}));
    container.append(node);
    selectable.set(id, node);
    makeSelectable(node);
  }

  function replacementPhoto(id, update) {
    if (editorMode && update?.previewPhoto) return update.previewPhoto;
    if (!update?.photo || !/^[a-f0-9]{64}$/.test(update.photo)) return null;
    return `menu-photo.php?${new URLSearchParams({id, v: update.photo})}`;
  }

  function renderExtras() {
    for (const option of extraOptions) {
      const update = entryUpdate(option.entryId);
      const entry = {...option, ...update};
      extras.set(option.id, entry);
      if (!option.node) continue;
      const container = extraList(entry.group);
      if (container && option.node.parentElement !== container) container.append(option.node);
      option.node.textContent = title(entry) || (editorMode ? 'New extra' : '');
      const unlisted = !isListed(entry);
      option.node.hidden = Boolean(entry.deleted) || (unlisted && !editorMode);
      option.node.classList.toggle('editor-unlisted', unlisted && editorMode);
    }
    for (const group of extraGroups) {
      const price = entryUpdate(group.entryId)?.price ?? group.price;
      groupPrices[group.group] = price;
      if (!group.node) continue;
      group.node.querySelector('.extra-price').textContent = money(price);
      group.node.parentElement.hidden = !editorMode && optionsFor(group.group).length === 0;
    }
    $('#extras').dataset.noExtras = String(extraGroups.every(group => optionsFor(group.group).length === 0));
    selected = selected.filter(id => extras.has(id) && isListed(extras.get(id)));
  }

  function renderBadge(badge, price, originalPrice) {
    const amount = badge.querySelector('.price-amount');
    if (!amount) return;
    const changed = price !== originalPrice;
    let updatedAmount = badge.querySelector('.updated-price');
    if (changed && !updatedAmount) {
      updatedAmount = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      updatedAmount.classList.add('updated-price');
      updatedAmount.setAttribute('x', '50');
      updatedAmount.setAttribute('y', '50.1');
      updatedAmount.setAttribute('text-anchor', 'middle');
      updatedAmount.setAttribute('fill', 'currentColor');
      updatedAmount.setAttribute('font-family', 'Manrope, sans-serif');
      updatedAmount.setAttribute('font-weight', '800');
      amount.after(updatedAmount);
    }
    amount.style.display = changed ? 'none' : '';
    if (updatedAmount) {
      updatedAmount.style.display = changed ? '' : 'none';
      updatedAmount.setAttribute('font-size', price >= 10000 ? '20' : '23');
      updatedAmount.textContent = (price / 100).toFixed(2);
    }
    badge.dataset.price = price;
    badge.setAttribute('aria-label', `${(price / 100).toFixed(2)} GEL`);
  }

  function renderCards() {
    for (const card of cards) {
      const update = entryUpdate(card.id);
      const photo = replacementPhoto(card.id, update);
      const item = {description: emptyText, ...card.original, ...update, replacementPhoto: photo};
      items.set(card.id, item);
      card.node.hidden = Boolean(item.deleted) || (!editorMode && !isListed(item));
      if (editorMode) card.node.classList.toggle('editor-unlisted', !isListed(item));
      card.name.textContent = (update?.name ?? card.originalName)[language] || (editorMode ? 'New item' : '');
      if (card.ingredients) card.ingredients.textContent = (update?.ingredients ?? card.originalIngredients)[language];
      if (card.cardDescription && update?.description) card.cardDescription.textContent = update.description[language];
      if (card.hotPrice) card.hotPrice.textContent = money(item.price);
      if (card.hotDetails) card.hotDetails.hidden = !photo && !item.extras && !item.description?.[language];
      if (card.customPrice) card.customPrice.textContent = money(item.price);
      if (card.badge) renderBadge(card.badge, item.price, card.original.price);
      if (card.image) {
        const source = photo ?? card.originalImage;
        if (!source) card.image.removeAttribute('src');
        else if (card.image.getAttribute('src') !== source) card.image.setAttribute('src', source);
        if (item.added) card.node.classList.toggle('has-photo', Boolean(source));
      }
    }
  }

  const dataFile = editorMode ? 'admin/menu-data.php' : 'menu-data.php';
  const updatesReady = fetch(dataFile, {cache: 'no-store'}).then(async response => {
    if (!response.ok) return false;
    const {updates} = await response.json();
    customization.setSaved(updates['menu-settings']);
    customization.prepareSections();
    for (const [id, update] of Object.entries(updates)) {
      if (update.added) insertAddedEntry(id, update);
      if (selectable.has(id)) published.set(id, update);
    }
    applyLanguage();
    return true;
  }).catch(() => false);

  const groupPriceForItem = group => group === 'drizzles' && currentItem.freeToppings ? 0 : groupPrices[group];
  const fee=()=>[...new Set(selected.map(id=>extras.get(id).group))].reduce((sum,group)=>sum+groupPriceForItem(group),0);
  const total=()=>currentItem.price+fee();
  function optionGroup(group){
    const options = optionsFor(group);
    if (options.length === 0) return '';
    const name = group === 'drizzles' ? words().extraDrizzle : words().extraFruit;
    const price = groupPriceForItem(group);
    const priceLabel = price === 0 ? freeLabel[language] : `+${money(price)} ${words().groupTotal}`;
    return `<fieldset><legend>${esc(name)}<small>${esc(priceLabel)}</small></legend><div class="option-grid">${options.map(extra=>`<label class="extra-option"><input type="checkbox" value="${extra.id}" name="extras" ${selected.includes(extra.id)?'checked':''}><span>${esc(title(extra))}</span></label>`).join('')}</div></fieldset>`;
  }
  function renderItem(){
    const item=currentItem;
    const originalImage = item.detailImage ?? item.image;
    const detailImage = item.replacementPhoto ?? (originalImage && `assets/${originalImage}`);
    const optionsMarkup = item.extras ? extraGroups.map(group => optionGroup(group.group)).join('') : '';
    const dialog = $('#item-dialog');
    dialog.dataset.item = item.id;
    dialog.classList.toggle('has-extras', Boolean(optionsMarkup));
    dialog.classList.toggle('has-replacement-photo', Boolean(item.replacementPhoto));
    dialog.classList.toggle('no-photo', !detailImage);
    const photoMarkup = detailImage
      ? `<div class="detail-photo-wrap"><img class="detail-photo" src="${esc(detailImage)}" alt="${esc(title(item))}"></div>`
      : '';
    const destination = selectable.get(item.id)?.dataset.displaySection ?? item.category;
    $('#item-content').innerHTML=`${photoMarkup}<div class="detail-body"><p class="eyebrow">${esc(words()[destination] ?? words()[item.category] ?? '')}</p><div class="detail-heading"><h2 id="item-title">${esc(title(item))}</h2><strong>${money(item.price)}</strong></div><p class="item-description">${esc(item.description?.[language] ?? '')}</p>${optionsMarkup}</div><div class="detail-actions"><div class="detail-total"><span>${esc(words().total)}</span><strong id="selection-total" aria-live="polite">${money(total())}</strong></div><button class="primary" data-close="item-dialog">${esc(words().done)}</button></div>`;
  }
  function applyLanguage(){
    document.documentElement.lang=language;
    $$('[data-copy]').forEach(node=>{const text=words()[node.dataset.copy];if(text)node.textContent=text;});
    $$('[data-en][data-ka]').forEach(node=>{node.textContent=node.dataset[language];});
    renderCards();
    renderExtras();
    customization.render(language, cards);
    if (editorMode) syncAddButtons();
    $$('[data-language]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.language===language)));
    $$('[data-close]').forEach(button=>button.setAttribute('aria-label',words().close));
    $$('[data-open]').forEach(button=>button.setAttribute('aria-label',`${words().view} ${title(items.get(button.dataset.open))}`));
    $$('.item').forEach(node=>{const img=node.querySelector('img');if(img)img.alt=`${title(items.get(node.dataset.item))} · ${money(items.get(node.dataset.item).price)}`;});
    try{localStorage.setItem('bm-cafe-language',JSON.stringify(language));}catch{}
    if($('#item-dialog').open&&currentItem){
      currentItem=items.get(currentItem.id);
      if (!currentItem || currentItem.deleted || (!isListed(currentItem) && !editorMode)) $('#item-dialog').close();
      else renderItem();
    }
  }
  function openItem(id) {
    const item = items.get(id);
    if (!item || item.deleted || (!editorMode && !isListed(item))) return;
    currentItem = item;
    selected = [];
    renderItem();
    $('#item-dialog').showModal();
  }
  document.addEventListener('click',event=>{
    const lang=event.target.closest('[data-language]');if(lang){language=lang.dataset.language;applyLanguage();return;}
    const opener=event.target.closest('[data-open]');if(opener){openItem(opener.dataset.open);return;}
    const closer=event.target.closest('[data-close]');if(closer)document.getElementById(closer.dataset.close).close();
  });
  $('#item-content').addEventListener('change',event=>{
    if(!event.target.matches('input[name="extras"]'))return;
    selected=$$('#item-content input[name="extras"]:checked').map(input=>input.value);
    $('#selection-total').textContent=money(total());
  });
  $('#item-dialog').addEventListener('close',()=>{currentItem=null;selected=[];});
  $('#item-dialog').addEventListener('click',event=>{if(event.target!==event.currentTarget)return;const b=event.currentTarget.getBoundingClientRect();if(event.clientX<b.left||event.clientX>b.right||event.clientY<b.top||event.clientY>b.bottom)event.currentTarget.close();});
  const menuFrame = $('.menu-frame');
  const menuPaper = $('.menu-paper');
  function fitMenuToViewport() {
    const canvasWidth = parseFloat(getComputedStyle(menuFrame).getPropertyValue('--menu-canvas-width'));
    if (!canvasWidth) {
      menuFrame.classList.remove('is-fitted');
      return;
    }

    const fit = Math.min(1, menuFrame.clientWidth / canvasWidth);
    const scale = String(fit);
    if (menuFrame.style.getPropertyValue('--menu-fit') !== scale) menuFrame.style.setProperty('--menu-fit', scale);
    menuFrame.classList.add('is-fitted');

    // A transform leaves the layout size intact. Give the frame the visible height plus both gutters.
    const height = `${Math.ceil(menuPaper.getBoundingClientRect().height + 48 * fit)}px`;
    if (menuFrame.style.getPropertyValue('--menu-fitted-height') !== height) menuFrame.style.setProperty('--menu-fitted-height', height);
  }
  let fitFrame = null;
  function scheduleMenuFit() {
    if (fitFrame !== null) return;
    fitFrame = requestAnimationFrame(() => { fitFrame = null; fitMenuToViewport(); });
  }
  // Safari can apply the phone media query after a deferred script's first
  // layout read. Recheck once layout settles and whenever the viewport changes.
  window.addEventListener('resize', scheduleMenuFit, {passive: true});
  window.addEventListener('load', scheduleMenuFit, {once: true});
  window.addEventListener('pageshow', scheduleMenuFit);
  window.visualViewport?.addEventListener('resize', scheduleMenuFit, {passive: true});
  const menuObserver = new ResizeObserver(scheduleMenuFit);
  menuObserver.observe(document.documentElement);
  menuObserver.observe(menuPaper);
  document.fonts.ready.then(scheduleMenuFit);
  fitMenuToViewport();
  scheduleMenuFit();
  let addBusy = true;

  function syncAddButtons() {
    for (const {id, name} of customization.getSections()) {
      const heading = document.getElementById(id)?.querySelector('.section-heading');
      if (!heading) continue;
      let button = heading.querySelector('.editor-add');
      if (!button) {
        button = document.createElement('button');
        button.type = 'button';
        button.className = 'editor-add';
        button.dataset.addCategory = id;
        button.textContent = '+ Add';
        heading.append(button);
      }
      button.disabled = addBusy || !customization.canAdd(id);
      button.setAttribute('aria-label', `Add to ${name.en}`);
    }
  }

  applyLanguage();
  if (editorMode) {
    document.documentElement.classList.add('menu-editor');
    for (const node of selectable.values()) makeSelectable(node);
    window.bakeMenuCanvas = {
      ready: updatesReady,
      savedSettings: customization.getSaved,
      itemOrder() { return customization.getOrder(cards); },
      sectionName(id) { return customization.getSections().find(section => section.id === id)?.name.en; },
      previewSettings(config) {
        customization.setDraft(config);
        applyLanguage();
      },
      saveSettings(config) {
        customization.setSaved(config);
        applyLanguage();
      },
      list() {
        const menuItems = cards.map(({id, original, originalName, originalIngredients, image}) => ({
          id, kind: 'item', category: original.category, name: originalName, price: original.price,
          description: original.description ?? emptyText,
          ingredients: originalIngredients, photoEditable: true, hasOriginalPhoto: Boolean(original.image),
          extras: Boolean(original.extras), freeToppings: Boolean(original.freeToppings),
          visible: true, revision: 0, ...published.get(id),
        }));
        const prices = extraGroups.map(group => ({
          id: group.entryId, kind: 'group', category: 'extras',
          name: {en: copy.en[group.group] + ' price', ka: copy.ka[group.group]},
          price: group.price, revision: 0, ...published.get(group.entryId),
        }));
        const options = extraOptions.map(option => ({
          id: option.entryId, kind: 'extra', category: 'extras', group: option.group,
          name: option.name, visible: true, revision: 0, ...published.get(option.entryId),
        }));
        return [...menuItems, ...prices, ...options];
      },
      setDraft(id, draft) {
        if (draft) {
          if (draft.create) insertAddedEntry(id, draft);
          drafts.set(id, draft);
        }
        else drafts.delete(id);
        applyLanguage();
      },
      discardNew(id) {
        const index = cards.findIndex(card => card.id === id);
        if (index !== -1) cards.splice(index, 1);
        const extraIndex = extraOptions.findIndex(option => option.entryId === id);
        if (extraIndex !== -1) {
          extras.delete(extraOptions[extraIndex].id);
          extraOptions.splice(extraIndex, 1);
        }
        selectable.get(id)?.remove();
        selectable.delete(id);
        items.delete(id);
        drafts.delete(id);
        applyLanguage();
      },
      accept(id, item) {
        published.set(id, item);
        drafts.delete(id);
        applyLanguage();
      },
      setDeleted(id, result) {
        published.set(id, {...published.get(id), ...result});
        drafts.delete(id);
        applyLanguage();
      },
      select(id, scroll) {
        for (const [entryId, node] of selectable) {
          node.classList.toggle('editor-selected', entryId === id);
          if (scroll && entryId === id) node.scrollIntoView({block: 'center'});
        }
      },
      openItem,
      onAdd(callback, enabled) {
        if (!enabled) return;
        addBusy = false;
        syncAddButtons();
        document.addEventListener('click', event => {
          const button = event.target.closest('[data-add-category]');
          if (button) callback(button.dataset.addCategory);
        });
      },
      setAddBusy(busy) {
        addBusy = busy;
        syncAddButtons();
      },
      onSelect(callback) {
        document.addEventListener('keydown', event => {
          const node = event.target;
          if (!node.matches('.item[role="button"], [data-extra-entry][role="button"]')
            || (event.key !== 'Enter' && event.key !== ' ')) return;
          event.preventDefault();
          callback(node.dataset.item ?? node.dataset.extraEntry);
        });
        document.addEventListener('click', event => {
          const card = event.target.closest('.item[data-item], [data-extra-entry]');
          if (!card) return;
          event.preventDefault();
          event.stopPropagation();
          callback(card.dataset.item ?? card.dataset.extraEntry);
        }, true);
      },
    };
  }
})();
