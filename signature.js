'use strict';
(() => {
  const menu = document.querySelector('.mobile-toggle');
  const links = document.getElementById('mobile-nav');
  if (menu && links) {
    menu.addEventListener('click', () => {
      const expanded = menu.getAttribute('aria-expanded') === 'true';
      menu.setAttribute('aria-expanded', String(!expanded));
      menu.setAttribute('aria-label', expanded ? 'Apri menu' : 'Chiudi menu');
      links.hidden = expanded;
    });
    links.addEventListener('click', event => {if (event.target.closest('a')) {links.hidden = true;menu.setAttribute('aria-expanded','false');}});
  }
  const lang = document.getElementById('language');
  if (lang) lang.addEventListener('change', () => { const url = new URL(lang.value); if (url.origin === 'https://gossmere.com') window.location.assign(url.href); });
})();
