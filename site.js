const byId = id => document.getElementById(id);
const storage = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch {} }
};
function setTheme(dark) {
  document.documentElement.classList.toggle('dark', dark);
  byId('theme').setAttribute('aria-pressed', String(dark));
}
setTheme((storage.get('elementales-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark');
byId('theme').onclick = () => {
  const dark = !document.documentElement.classList.contains('dark');
  setTheme(dark);
  storage.set('elementales-theme', dark ? 'dark' : 'light');
};
function setMenu(open) {
  byId('navigation').classList.toggle('open', open);
  byId('menu').setAttribute('aria-expanded', String(open));
}
byId('menu').onclick = () => setMenu(!byId('navigation').classList.contains('open'));
byId('navigation').onclick = () => setMenu(false);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && byId('navigation').classList.contains('open')) {
    setMenu(false);
    byId('menu').focus();
  }
});
const plain = value => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function filter() {
  const terms = plain(byId('query').value.trim()).split(/\s+/);
  let count = 0;
  for (const row of byId('folders').children) {
    const source = plain(row.textContent + ' ' + row.dataset.tags);
    row.hidden = !terms.every(term => source.includes(term)) || Boolean(byId('semester').value && row.dataset.sem !== byId('semester').value);
    if (!row.hidden) count++;
  }
  byId('matches').textContent = count ? count + (count === 1 ? ' carpeta disponible' : ' carpetas disponibles') : 'Sin coincidencias. Prueba otro término o semestre.';
}
byId('query').oninput = filter;
byId('semester').onchange = filter;
byId('quickSearch').onsubmit = event => {
  event.preventDefault();
  byId('query').value = byId('quickQuery').value;
  byId('semester').value = '';
  filter();
  location.hash = 'materiales';
  byId('query').focus({preventScroll:true});
};
filter();

