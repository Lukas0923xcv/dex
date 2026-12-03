// Apply the saved theme before first paint (light, dark or auto = follow the system).
// Kept as a file (not inline) because the server's Content-Security-Policy only allows 'self' scripts.
(function () {
  try {
    var t = localStorage.getItem('pogo_dex_theme') || 'light';
    var dark = t === 'dark' || (t === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (dark) document.documentElement.classList.add('dark');
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', dark ? '#0D0F12' : '#F3F4F1');
  } catch (e) {}
})();
