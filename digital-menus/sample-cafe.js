(() => {
  'use strict';

  const menu = document.getElementById('sample-menu');
  const categories = menu.querySelector('.sample-cafe-categories');
  const categoryLinks = [...categories.querySelectorAll('a')];
  const sections = categoryLinks.map(link => document.getElementById(link.hash.slice(1)));
  const dialog = document.getElementById('sample-item-dialog');
  const title = document.getElementById('sample-item-title');
  const description = dialog.querySelector('.sample-detail-description');
  const photo = dialog.querySelector('.sample-detail-photo');
  const total = dialog.querySelector('.sample-detail-total strong');
  const extraGroups = [...dialog.querySelectorAll('[data-extra-for]')];
  let basePrice = 0;
  let currentCategory = 0;
  let scrollFrame = 0;
  let categoryScrollTimer = 0;

  function setCurrentCategory(index) {
    if (index === currentCategory) return;
    categoryLinks[currentCategory].removeAttribute('aria-current');
    categoryLinks[index].setAttribute('aria-current', 'location');
    currentCategory = index;
  }

  function updateCategory() {
    scrollFrame = 0;
    if (categoryScrollTimer) return;
    const threshold = categories.getBoundingClientRect().bottom + 40;
    const root = document.documentElement;
    const atBottom = root.scrollHeight - window.scrollY - root.clientHeight <= 2;
    const next = atBottom ? sections.length - 1 : Math.max(0, sections.findLastIndex(section =>
      section.getBoundingClientRect().top <= threshold
    ));
    setCurrentCategory(next);
  }

  function syncCategory() {
    if (!categoryScrollTimer && !scrollFrame) scrollFrame = requestAnimationFrame(updateCategory);
  }

  function waitForCategoryScroll() {
    window.clearTimeout(categoryScrollTimer);
    categoryScrollTimer = window.setTimeout(() => {
      categoryScrollTimer = 0;
      syncCategory();
    }, 150);
  }

  categories.addEventListener('click', event => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const index = categoryLinks.indexOf(event.target.closest('a'));
    if (index < 0) return;
    setCurrentCategory(index);
    waitForCategoryScroll();
  });

  window.addEventListener('scroll', () => {
    if (categoryScrollTimer) waitForCategoryScroll();
    else syncCategory();
  }, { passive: true });
  window.addEventListener('resize', syncCategory);
  window.addEventListener('pageshow', syncCategory);
  window.addEventListener('nfc-language-change', syncCategory);
  syncCategory();

  function updateTotal() {
    const price = extraGroups.reduce((sum, group) => {
      return !group.hidden && group.querySelector('input:checked')
        ? sum + Number(group.dataset.extraFee)
        : sum;
    }, basePrice);
    const amount = (price / 100).toLocaleString(document.documentElement.lang, { maximumFractionDigits: 2 });
    total.textContent = `${amount}\u00a0₾`;
  }

  menu.addEventListener('click', event => {
    const button = event.target.closest('button[data-sample-price]');
    if (!button) return;

    const feature = button.dataset.sampleFeature || '';
    basePrice = Number(button.dataset.samplePrice);
    title.textContent = button.querySelector('strong').textContent;
    description.textContent = button.closest('li').querySelector('p').textContent;
    photo.src = button.querySelector('.sample-item-photo').src;

    extraGroups.forEach(group => {
      group.hidden = group.dataset.extraFor !== feature;
      group.querySelectorAll('input').forEach(input => { input.checked = false; });
    });

    updateTotal();
    dialog.showModal();
  });

  dialog.addEventListener('input', updateTotal);
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
})();
