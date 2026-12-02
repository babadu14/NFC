(() => {
  'use strict';
  const key = 'tap-order-cart-v2';
  const listeners = new Set();
  const prices = Object.freeze({ ready: 25, custom: 35 });
  const priceTiers = Object.freeze({
    ready: Object.freeze([{ minimum: 1, price: 25 }, { minimum: 10, price: 22 }, { minimum: 20, price: 20 }, { minimum: 35, price: 18 }].map(Object.freeze)),
    custom: Object.freeze([{ minimum: 1, price: 35 }, { minimum: 20, price: 30 }].map(Object.freeze))
  });
  function unitPrice(item) {
    if (!Object.hasOwn(priceTiers, item?.kind)) return 0;
    const tiers = priceTiers[item.kind], quantity = Math.max(1, Number(item.quantity) || 1);
    return [...tiers].reverse().find(tier => quantity >= tier.minimum).price;
  }
  const designs = {
    'google-white': { name: 'Google · Classic White', image: 'google-white.png' },
    'google-black': { name: 'Google · Midnight', image: 'google-black.png' },
    'google-blue': { name: 'Google · Electric Blue', image: 'google-blue.png' },
    'instagram-white': { name: 'Instagram · Classic White', image: 'instagram-white.png' },
    'instagram-black': { name: 'Instagram · Midnight', image: 'instagram-black.png' },
    'instagram-gradient': { name: 'Instagram · Sunset Gradient', image: 'instagram-gradient.png' },
    'menu-black': { name: 'Menu · The Table Edit', image: 'menu.png' }
  };
  let memory = [], database;
  const copy = items => items.map(item => ({ ...item }));
  function clean(items) {
    if (!Array.isArray(items)) return [];
    const seen = new Set();
    return items.filter(item => {
      if (!item || typeof item.id !== 'string' || seen.has(item.id) || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 1000) return false;
      const valid = item.kind === 'ready' ? Object.hasOwn(designs, item.designId) && item.id === 'ready-' + item.designId : item.kind === 'custom' && /^custom-[a-f\d]{16}$/.test(item.id) && /^data:image\/(png|jpeg);base64,[a-z\d+/=]+$/i.test(item.preview || '');
      if (valid) seen.add(item.id);
      return valid;
    }).map(item => ({ id: item.id, kind: item.kind, ...(item.kind === 'ready' ? { designId: item.designId } : { name: String(item.name || 'My custom design').slice(0, 80), preview: item.preview }), quantity: item.quantity, backing: item.backing === 'without' ? 'without' : 'with' }));
  }
  function getItems() {
    try { memory = clean(JSON.parse(localStorage.getItem(key) || '[]')); } catch (_) { /* Keep the current session available. */ }
    return copy(memory);
  }
  function commit(items) {
    const next = clean(items);
    localStorage.setItem(key, JSON.stringify(next));
    memory = next;
    for (const listener of listeners) listener(copy(next));
    return copy(next);
  }
  function add(item) {
    const items = getItems(), existing = items.find(line => line.id === item.id);
    if (existing) {
      if (existing.quantity >= 1000) throw new Error('This card is already at the maximum quantity of 1,000.');
      existing.quantity++;
    } else items.push(item);
    commit(items);
    return items.find(line => line.id === item.id);
  }
  function edit(id, change) {
    const items = getItems(), item = items.find(line => line.id === id);
    if (!item) throw new Error('This card is no longer in your order.');
    change(item); return commit(items);
  }
  function openDatabase() {
    if (database) return database;
    database = new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('Local image storage is unavailable.')); return; }
      const request = window.indexedDB.open('nfc-tbilisi-orders-v2', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('designs');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('Local image storage is busy.'));
    });
    return database;
  }
  async function assetTransaction(mode, operation) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('designs', mode);
      const request = operation(transaction.objectStore('designs'));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = transaction.onabort = () => reject(transaction.error || new Error('Could not store the design.'));
    });
  }
  function blobData(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(reader.error); reader.readAsDataURL(blob);
    });
  }
  function customId(snapshot) {
    // Two independent hashes identify repeated additions of the same snapshot.
    const text = JSON.stringify(snapshot); let a = 2166136261, b = 5381;
    for (let i = 0; i < text.length; i++) { a = Math.imul(a ^ text.charCodeAt(i), 16777619); b = Math.imul(b, 33) ^ text.charCodeAt(i); }
    return 'custom-' + (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
  }
  async function addCustom(snapshot, png, preview) {
    const id = customId(snapshot), existing = getItems().find(item => item.id === id);
    if (existing) return add(existing);
    let fallback = false;
    try { await assetTransaction('readwrite', store => store.put({ snapshot, png }, id)); }
    catch (_) {
      // A browser that blocks IndexedDB can still retain a small custom design.
      localStorage.setItem(key + ':' + id, JSON.stringify({ snapshot, png: await blobData(png) }));
      fallback = true;
    }
    try {
      return add({ id, kind: 'custom', name: snapshot.title.trim() || 'My custom design', preview, quantity: 1, backing: snapshot.backing ? 'with' : 'without' });
    } catch (error) {
      if (fallback) localStorage.removeItem(key + ':' + id);
      else void assetTransaction('readwrite', store => store.delete(id)).catch(() => {});
      throw error;
    }
  }
  async function getCustomAsset(id) {
    if (!/^custom-[a-f\d]{16}$/.test(id)) throw new Error('Unknown custom design.');
    try { const asset = await assetTransaction('readonly', store => store.get(id)); if (asset) return asset; } catch (_) { /* Check the local fallback. */ }
    const saved = JSON.parse(localStorage.getItem(key + ':' + id) || 'null');
    if (!saved?.png || !/^data:image\/png;base64,[a-z\d+/=]+$/i.test(saved.png)) throw new Error('The saved design image is unavailable.');
    const bytes = Uint8Array.from(atob(saved.png.split(',')[1]), character => character.charCodeAt(0));
    return { snapshot: saved.snapshot, png: new Blob([bytes], { type: 'image/png' }) };
  }
  function removeAsset(id) {
    if (!/^custom-[a-f\d]{16}$/.test(id)) return;
    try { localStorage.removeItem(key + ':' + id); } catch (_) { /* Metadata is already removed. */ }
    void assetTransaction('readwrite', store => store.delete(id)).catch(() => {});
  }
  window.NfcOrderCart = {
    designs, prices, priceTiers, unitPrice, getItems, addCustom, getCustomAsset,
    addReady(designId) {
      if (!Object.hasOwn(designs, designId)) throw new Error('Choose a card first.');
      return add({ id: 'ready-' + designId, kind: 'ready', designId, quantity: 1, backing: 'with' });
    },
    setQuantity(id, quantity) {
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000) throw new Error('Choose a whole number from 1 to 1,000.');
      return edit(id, item => { item.quantity = quantity; });
    },
    setBacking(value) {
      if (!['with', 'without'].includes(value)) return;
      return commit(getItems().map(item => ({ ...item, backing: value })));
    },
    remove(id) {
      commit(getItems().filter(item => item.id !== id));
      removeAsset(id);
    },
    completeOrder(orderedItems) {
      const ordered = new Map(orderedItems.map(item => [item.id, item]));
      const removed = [], remaining = [];
      for (const item of getItems()) {
        const sent = ordered.get(item.id);
        if (!sent || item.backing !== sent.backing) { remaining.push(item); continue; }
        if (item.quantity > sent.quantity) remaining.push({ ...item, quantity: item.quantity - sent.quantity });
        else removed.push(item.id);
      }
      commit(remaining);
      removed.forEach(removeAsset);
    },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); }
  };
  window.addEventListener('storage', event => { if (event.key === key || event.key === null) for (const listener of listeners) listener(getItems()); });
})();
