(() => {
  'use strict';

  const types = new Map([
    ['pdf', 'application/pdf'], ['jpg', 'image/jpeg'], ['jpeg', 'image/jpeg'], ['png', 'image/png'], ['webp', 'image/webp']
  ]);

  function error(file) {
    if (!file) return '';
    const extension = /\.([a-z]+)$/i.exec(file.name)?.[1].toLowerCase();
    const expectedType = types.get(extension);
    if (!expectedType || (file.type && file.type !== 'application/octet-stream' && file.type !== expectedType)) {
      return 'Choose a PDF, JPG, PNG, or WebP reference file.';
    }
    if (file.size > 5 * 1024 * 1024) return 'The reference file must be 5 MB or smaller.';
    if (!file.size) return 'The reference file is empty. Choose another file.';
    return '';
  }

  function read(file, errorMessage) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      const fail = () => reject(new Error(errorMessage));
      reader.onload = () => {
        const data = String(reader.result).split(',')[1];
        if (data) resolve(data);
        else fail();
      };
      reader.onerror = reader.onabort = fail;
      try { reader.readAsDataURL(file); }
      catch (_) { fail(); }
    });
  }

  window.NfcReferenceFile = Object.freeze({ error, read });
})();
