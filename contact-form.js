(() => {
  'use strict';

  const form = document.querySelector('.contact-message-form');
  const fields = form.querySelector('.contact-message-controls');
  const choices = form.querySelector('.contact-topic-choices');
  const topic = form.elements.namedItem('topic');
  const message = form.elements.namedItem('message');
  const replyEmail = form.elements.namedItem('email');
  const status = form.querySelector('.contact-message-status');
  const referenceField = form.querySelector('#contact-reference-file');
  const referenceRemove = form.querySelector('#contact-reference-remove');
  const referenceStatus = form.querySelector('#contact-reference-status');
  const referenceReadError = 'The reference file could not be attached. Choose the file again.';
  const starters = {
    cards: 'Hi! I’m interested in NFC cards for my business.',
    menus: 'Hi! I’d like a digital menu for my café or restaurant.',
    orders: 'Hi! I have a question about an order.',
    other: 'Hi! I have a question for the NFC Tbilisi team.'
  };
  let insertedStarter = '';
  let accountReply = '';
  let replyEdited = false;

  function localize(text) {
    return window.NfcI18n?.t(text) || text;
  }

  function updateMessageValidity() {
    if (!message.value.startsWith(insertedStarter)) insertedStarter = '';
    const starterOnly = insertedStarter && !message.value.slice(insertedStarter.length).trim();
    message.setCustomValidity(starterOnly ? localize('Add a few details to your message before sending.') : '');
  }

  function syncStarter() {
    const nextStarter = localize(starters[topic.value] || starters.other);
    if (!message.value) {
      insertedStarter = nextStarter;
      message.value = nextStarter + '\n\n';
      message.setSelectionRange(message.value.length, message.value.length);
    } else if (insertedStarter && nextStarter !== insertedStarter && message.value.startsWith(insertedStarter)) {
      message.value = nextStarter + message.value.slice(insertedStarter.length);
      insertedStarter = nextStarter;
    }
    updateMessageValidity();
  }

  function showStatus(message, isError = false) {
    status.hidden = false;
    status.toggleAttribute('data-error', isError);
    status.textContent = message;
  }

  function syncReplyEmail() {
    const email = window.NfcAccount?.state.user?.email || '';
    if (!replyEdited && (!replyEmail.value || replyEmail.value === accountReply)) {
      replyEmail.value = email;
    }
    accountReply = email;
  }

  function syncReferenceSelection() {
    if (!referenceField) return;
    const file = referenceField.files[0];
    const error = window.NfcReferenceFile.error(file);
    referenceField.setCustomValidity(localize(error));
    referenceStatus.textContent = error;
    referenceRemove.hidden = !file;
  }

  choices.addEventListener('change', syncStarter);
  window.addEventListener('nfc-language-change', syncStarter);
  window.addEventListener('nfc-language-change', syncReferenceSelection);
  window.addEventListener('nfc-account-change', syncReplyEmail);
  message.addEventListener('input', updateMessageValidity);
  replyEmail.addEventListener('input', () => { replyEdited = true; });
  referenceField?.addEventListener('change', syncReferenceSelection);
  referenceRemove?.addEventListener('click', () => {
    referenceField.value = '';
    syncReferenceSelection();
    referenceField.focus();
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (fields.disabled) return;

    const payload = Object.fromEntries(new FormData(form));
    const reference = referenceField?.files[0];
    const failure = 'We couldn’t send your message. Please try again.';
    fields.disabled = true;
    showStatus('Sending…');

    try {
      if (reference) {
        payload.referenceAttachment = { name: reference.name, data: await window.NfcReferenceFile.read(reference, referenceReadError) };
      }
      const response = await fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        showStatus(result.message || failure, true);
        return;
      }
      form.reset();
      syncReferenceSelection();
      replyEdited = false;
      syncReplyEmail();
      syncStarter();
      showStatus('Message sent. We’ll reply by email.');
      status.focus();
    } catch (error) {
      showStatus(error.message === referenceReadError ? referenceReadError : failure, true);
    } finally {
      fields.disabled = false;
    }
  });

  const linkedTopic = new URLSearchParams(window.location.search).get('topic');
  const linkedChoice = [...topic].find(choice => choice.value === linkedTopic);
  if (linkedChoice) {
    linkedChoice.defaultChecked = true;
    linkedChoice.checked = true;
  }

  syncStarter();
  syncReplyEmail();
  syncReferenceSelection();
  fields.disabled = false;
})();
