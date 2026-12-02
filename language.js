/* Locale changes update interface copy only, never input values or customer artwork. */
(() => {
  'use strict';
  const supported = new Set(['en', 'ka']);
  const storageKey = 'nfc-language-v2';
  const dictionary = window.NfcGeorgian || {};
  const root = document.documentElement;
  const siteBase = new URL('.', document.currentScript.src);
  const searchMetadata = document.getElementById('nfc-search-metadata');
  let localizedMetadata;
  if (searchMetadata) {
    try { localizedMetadata = JSON.parse(searchMetadata.textContent); } catch (_) { /* The HTML metadata remains available. */ }
    // Static hosting may serve the HTML directly, without the PHP canonical.
    if (!document.querySelector('link[rel="canonical"]')) {
      const locale = new URL(location.href).searchParams.get('lang') === 'en' ? 'en' : 'ka';
      const alternate = document.querySelector(`link[rel="alternate"][hreflang="${locale}"]`);
      if (alternate) {
        const canonical = document.createElement('link');
        canonical.rel = 'canonical';
        canonical.href = alternate.href;
        document.head.append(canonical);
      }
    }
  }
  const normalize = value => String(value).replace(/\s+/g, ' ').trim();
  const textSources = new WeakMap(), attributeSources = new WeakMap();
  const attributes = ['aria-label', 'aria-description', 'placeholder', 'title', 'alt'];
  const excluded = 'script,style,noscript,svg:not([data-localize]),code,pre,textarea,[translate="no"],[data-no-translate],#card-design,.inspection-front';
  const shapeNames = ['Square', 'Circle', 'Triangle', 'Diamond', 'Hexagon', 'Star', 'Heart', 'Arch', 'Wave', 'Ring', 'Rectangle', 'Rounded square', 'Rounded rectangle', 'Oval', 'Pill', 'Semicircle', 'Quarter circle', 'Pentagon', 'Heptagon', 'Octagon', 'Nonagon', 'Decagon', 'Trapezoid', 'Parallelogram', 'Right triangle', 'Chevron', 'Arrow', 'Double arrow', 'Bent arrow', 'Cross', 'Diagonal cross', 'Lightning', 'Shield', 'Badge', 'Tag', 'Ticket', 'Speech bubble', 'Cloud', 'Teardrop', 'Leaf', 'Petal', 'Crescent', 'Eye', 'Lens', 'Diamond frame', 'Square frame', 'Triangle frame', 'Four-point star', 'Six-point star', 'Eight-point star', 'Sparkle', 'Sun', 'Flower', 'Clover', 'Blob', 'Bookmark', 'Soft wave', 'Double wave', 'Rising wave', 'Ripple wave'];
  const shapeLookup = new Map(shapeNames.map(name => [name.toLowerCase(), name]));
  let language = 'ka';
  try {
    const query = new URL(location.href).searchParams.get('lang');
    const saved = localStorage.getItem(storageKey);
    language = supported.has(query) ? query : supported.has(saved) ? saved : 'ka';
  } catch (_) {
    const query = new URL(location.href).searchParams.get('lang');
    if (supported.has(query)) language = query;
  }

  function t(source, locale = language) {
    const key = normalize(source);
    if (locale !== 'ka') return key;
    if (Object.hasOwn(dictionary, key)) return dictionary[key];
    let match;
    if ((match = /^(\d[\d,]*) cards?$/.exec(key))) return match[1] + ' ბარათი';
    if ((match = /^(\d+) shapes? (found|to explore)$/.exec(key))) return match[2] === 'found' ? 'მოიძებნა ' + match[1] + ' ფორმა' : match[1] + ' ფორმა ასარჩევად';
    if ((match = /^Order, (\d+) different card designs?$/.exec(key))) return 'შეკვეთა, ' + match[1] + ' განსხვავებული დიზაინი';
    if (key === 'Order, empty') return 'შეკვეთა ცარიელია';
    if ((match = /^Add (.+)$/.exec(key)) && shapeLookup.has(match[1])) return 'დამატება: ' + t(shapeLookup.get(match[1]), locale);
    if ((match = /^(.+) (\d+)$/.exec(key)) && shapeNames.includes(match[1])) return t(match[1], locale) + ' ' + match[2];
    if ((match = /^(.+) selected\. Move it on the card or use Position and Scale below\.$/.exec(key)) && shapeNames.includes(match[1])) return 'არჩეულია: ' + t(match[1], locale) + '. გადაადგილეთ ფორმა ბარათზე ან გამოიყენეთ პოზიციისა და მასშტაბის ხელსაწყოები.';
    if ((match = /^Your request has been sent to Nikoloz and Andria\. We will reply to (.+)\.$/.exec(key))) return 'მოთხოვნა გაეგზავნა ნიკოლოზსა და ანდრიას. პასუხს მიიღებთ მისამართზე ' + match[1] + '.';
    if ((match = /^Your design was added\. (\d+) cards? in your order\.$/.exec(key))) return 'დიზაინი დამატებულია. თქვენს შეკვეთაშია ' + match[1] + ' ბარათი.';
    if ((match = /^(.+) added\. (\d+) cards? in your order\.$/.exec(key))) return t(match[1], locale) + ' დაემატა. თქვენს შეკვეთაშია ' + match[2] + ' ბარათი.';
    if ((match = /^Your design could not be added\. (.+)$/.exec(key))) return 'დიზაინი ვერ დაემატა. ' + t(match[1], locale);
    if ((match = /^Please check your (name|business|email|phone|notes|destination)\.$/.exec(key))) {
      const fields = { name: 'სახელი', business: 'ბიზნესის სახელი', email: 'ელფოსტა', phone: 'ტელეფონი', notes: 'დამატებითი ინფორმაცია', destination: 'ბმული' };
      return 'გადაამოწმეთ: ' + fields[match[1]] + '.';
    }
    // The name inside order actions may be customer-authored: keep it verbatim.
    if ((match = /^Remove (.+) from your order$/.exec(key))) return 'შეკვეთიდან წაშლა: ' + match[1];
    if ((match = /^Quantity for (.+)$/.exec(key))) return 'რაოდენობა: ' + match[1];
    if ((match = /^(.+) NFC card$/.exec(key))) return 'NFC ბარათი: ' + match[1];
    if ((match = /^(Card color|Text color|Shape color)(.*)$/.exec(key))) {
      const suffixes = {
        ' basic colors': ' — ძირითადი ფერები', ' custom colors': ' — თქვენი ფერები',
        ' custom palette': ' — ფერთა პალიტრა', ' hue. Use arrow keys to change hue.': ' — ტონი. შესაცვლელად გამოიყენეთ ისრის ღილაკები.',
        ' color strength': ' — ინტენსივობა', ' light & dark': ' — სინათლე და სიბნელე', ' hex value': ' — HEX მნიშვნელობა'
      };
      if (Object.hasOwn(suffixes, match[2])) return t(match[1], locale) + suffixes[match[2]];
      const color = /^, (#[a-f0-9]+)\. Open custom palette\.$/i.exec(match[2]);
      if (color) return t(match[1], locale) + ', ' + color[1] + '. ფერთა პალიტრის გახსნა.';
    }
    if ((match = /^(Black|White|Green|Blue|Red|Custom) (#[a-f0-9]+)$/i.exec(key))) return t(match[1], locale) + ' ' + match[2];
    if ((match = /^(.+)\. Backspace to remove\.$/.exec(key))) return t(match[1], locale) + '. წასაშლელად დააჭირეთ Backspace-ს.';
    if ((match = /^(.+) · (Classic White|Midnight|Electric Blue|Sunset Gradient|The Table Edit)$/.exec(key))) return t(match[1], locale) + ' · ' + t(match[2], locale);
    if ((match = /^(Google Reviews|Instagram|Digital Menu), (Classic White|Midnight|Electric Blue|Sunset Gradient|The Table Edit)\. (.+)$/.exec(key))) return t(match[1], locale) + ', ' + t(match[2], locale) + '. ' + t(match[3], locale);
    if ((match = /^(.+) Made to stay put\. Strong adhesion\. Slim, neat fit\. Clean surfaces\.$/.exec(key))) return t(match[1], locale) + ' საიმედო დამაგრება. ძლიერი წებოვანი ფენა. თხელი და სუფთა ფორმა. სუფთა ზედაპირებისთვის.';
    return key;
  }

  function translateText(node) {
    const parent = node.parentElement;
    if (!parent || parent.closest(excluded) || !node.nodeValue.trim()) return;
    const previous = textSources.get(node);
    const source = previous && node.nodeValue === previous.applied ? previous.source : node.nodeValue;
    const translated = t(source);
    const value = language === 'en' || translated === normalize(source) ? source : source.match(/^\s*/)[0] + translated + source.match(/\s*$/)[0];
    textSources.set(node, { source, applied: value });
    if (node.nodeValue !== value) node.nodeValue = value;
  }
  function translateAttributes(element) {
    // Attributes on inputs remain translatable even though their user-entered values do not.
    if (element.closest('script,style,svg:not([data-localize]),[translate="no"],[data-no-translate],#card-design,.inspection-front')) return;
    let sources = attributeSources.get(element);
    if (!sources) { sources = new Map(); attributeSources.set(element, sources); }
    for (const name of attributes) {
      if (!element.hasAttribute(name)) continue;
      const current = element.getAttribute(name), previous = sources.get(name);
      const source = previous && previous.applied === current ? previous.source : current;
      const translated = language === 'en' ? source : t(source);
      sources.set(name, { source, applied: translated });
      if (current !== translated) element.setAttribute(name, translated);
    }
  }
  function localizeTree(node) {
    if (node.nodeType === Node.TEXT_NODE) { translateText(node); return; }
    if (node.nodeType !== Node.ELEMENT_NODE && node.nodeType !== Node.DOCUMENT_NODE) return;
    if (node.nodeType === Node.ELEMENT_NODE) {
      translateAttributes(node);
      if (node.matches(excluded)) return;
    }
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(child) {
        if (child.nodeType === Node.ELEMENT_NODE && child.matches(excluded)) {
          translateAttributes(child);
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    let child;
    while ((child = walker.nextNode())) {
      if (child.nodeType === Node.TEXT_NODE) translateText(child);
      else translateAttributes(child);
    }
  }
  function carryLanguage(link) {
    if (!link.matches('a[href]') || link.hasAttribute('download')) return;
    const href = link.getAttribute('href');
    if (!href || href.startsWith('#')) return;
    let url;
    try { url = new URL(href, location.href); } catch (_) { return; }
    if (url.protocol !== siteBase.protocol || url.host !== siteBase.host || !url.pathname.startsWith(siteBase.pathname)) return;
    if (!link.hasAttribute('data-page-link') && !/\/(?:index\.html)?$/.test(url.pathname)) return;
    if (url.searchParams.get('lang') === language) return;
    url.searchParams.set('lang', language);
    link.setAttribute('href', url.href);
  }
  function refreshLinks(node = document) {
    if (node.nodeType === Node.ELEMENT_NODE && node.matches('a[href]')) carryLanguage(node);
    node.querySelectorAll?.('a[href]').forEach(carryLanguage);
  }
  function refresh() {
    localizeTree(document);
    const description = document.querySelector('meta[name="description"]');
    const pageMetadata = localizedMetadata?.[language];
    if (pageMetadata) {
      document.title = pageMetadata.title;
      if (description) description.content = pageMetadata.description;
    } else if (description) {
      const saved = attributeSources.get(description)?.get('content');
      const current = description.getAttribute('content');
      const source = saved && saved.applied === current ? saved.source : current;
      const translated = t(source);
      attributeSources.set(description, new Map([['content', { source, applied: translated }]]));
      description.setAttribute('content', translated);
    }
    refreshLinks();
  }
  function setLanguage(next, announce = true) {
    if (!supported.has(next)) return;
    language = next;
    root.lang = next;
    try { localStorage.setItem(storageKey, next); } catch (_) { /* The query string also carries the choice. */ }
    try {
      const url = new URL(location.href);
      url.searchParams.set('lang', next);
      history.replaceState(history.state, '', url.href);
    } catch (_) { /* Some file previews disallow history updates. Links still carry the choice. */ }
    for (const button of document.querySelectorAll('[data-language]')) button.setAttribute('aria-pressed', String(button.dataset.language === next));
    refresh();
    if (announce) window.dispatchEvent(new CustomEvent('nfc-language-change', { detail: { language: next } }));
  }

  window.NfcI18n = Object.freeze({ get language() { return language; }, t, setLanguage, refresh });
  const header = document.querySelector('.header');
  if (header) {
    const chooser = document.createElement('div');
    chooser.className = 'language-switcher'; chooser.setAttribute('role', 'group'); chooser.setAttribute('aria-label', 'Language');
    for (const [code, label, title] of [['en', 'EN', 'English'], ['ka', 'ქარ', 'ქართული']]) {
      const button = document.createElement('button');
      button.type = 'button'; button.dataset.language = code; button.lang = code;
      button.textContent = label; button.title = title; button.setAttribute('aria-label', title);
      button.setAttribute('translate', 'no');
      button.addEventListener('click', () => setLanguage(code));
      chooser.append(button);
    }
    header.insertBefore(chooser, header.querySelector('.header-nav'));
  }
  setLanguage(language, false);
  const observer = new MutationObserver(records => {
    const trees = new Set(), labels = new Set(), links = new Set();
    for (const record of records) {
      if (record.type === 'childList') for (const node of record.addedNodes) { trees.add(node); links.add(node); }
      else if (record.type === 'characterData') trees.add(record.target);
      else if (record.attributeName === 'href') links.add(record.target);
      else labels.add(record.target);
    }
    for (const node of trees) if (node.isConnected) localizeTree(node);
    for (const node of labels) if (node.isConnected) translateAttributes(node);
    for (const node of links) if (node.isConnected) refreshLinks(node);
  });
  observer.observe(document.body, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: [...attributes, 'href'] });
  // Returning from the back/forward cache also honors a choice made on another page.
  window.addEventListener('pageshow', () => {
    let selected = language;
    try { const saved = localStorage.getItem(storageKey); if (supported.has(saved)) selected = saved; } catch (_) { /* Storage is optional. */ }
    if (selected !== language) setLanguage(selected);
    else refresh();
  });
})();
