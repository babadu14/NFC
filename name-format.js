/* Display names only. Customer-entered names and form values remain unchanged. */
(() => {
  'use strict';
  let data = null;
  const endpoint = new URL('assets/georgian-names.json', document.currentScript.src);
  function display(value, language = document.documentElement.lang) {
    const name = String(value ?? '');
    if (language !== 'ka' || !data) return name;
    const tokens = Object.keys(data.letters).sort((a, b) => b.length - a.length);
    const pattern = new RegExp(tokens.map(token => token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
    return name.replace(/[A-Za-z]+(?:['’][A-Za-z]+)*'?/g, word => {
      const latin = word.toLowerCase().replaceAll('’', "'");
      return Object.hasOwn(data.words, latin) ? data.words[latin] : latin.replace(pattern, token => data.letters[token]);
    });
  }
  const ready = (async () => {
    const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 4000);
    try {
      const response = await fetch(endpoint, { credentials: 'omit', cache: 'no-cache', signal: controller.signal });
      if (!response.ok) return;
      const result = await response.json();
      if (result?.words && result.letters && !Array.isArray(result.words) && !Array.isArray(result.letters) && Object.keys(result.letters).length && [...Object.values(result.words), ...Object.values(result.letters)].every(value => typeof value === 'string')) data = result;
    } catch (_) { /* Keep the original name when the display dictionary is unavailable. */ }
    finally { clearTimeout(timeout); }
  })();
  window.NfcNames = Object.freeze({ display, ready });
})();
