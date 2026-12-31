(() => {
  try {
    const saved = localStorage.getItem('elementales-theme');
    const dark = (saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
    document.documentElement.classList.toggle('dark', dark);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#14101b' : '#f9f6fa');
  } catch {}
})();
