// Kopieerknoppen
document.addEventListener('click', e => {
  const b = e.target.closest('button[data-copy], button[data-copy-from]');
  if (!b) return;
  const t = b.dataset.copy ?? document.getElementById(b.dataset.copyFrom).textContent;
  navigator.clipboard.writeText(t).then(() => {
    const el = b.querySelector('span') || b, old = el.textContent;
    el.textContent = 'Gekopieerd'; b.classList.add('ok');
    setTimeout(() => { el.textContent = old; b.classList.remove('ok'); }, 1500);
  });
});

// Voor de pdf (pagina geopend met ?pdf): links naar andere pagina's wijzen naar de echte site,
// zodat ze ook in de pdf werken.
if (new URLSearchParams(location.search).has('pdf')) {
  const basis = 'https://jobvandonselaar.github.io/aanmeldkiosk/info/';
  document.querySelectorAll('a[href]').forEach(a => {
    const h = a.getAttribute('href');
    if (!/^(#|https?:|mailto:)/.test(h)) a.href = new URL(h, basis).href;
  });
}
