// Runs before the page paints so the saved theme is applied without a flash.
// Kept as an external file (not inline) so the production Content-Security-Policy
// can stay strict: script-src 'self'.
(function () {
  try {
    var saved = localStorage.getItem('asap_sky_theme');
    document.documentElement.setAttribute('data-theme', saved === 'light' ? 'light' : 'dark');
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'dark');
  }
})();
