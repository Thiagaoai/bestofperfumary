(() => {
  try {
    const theme = localStorage.getItem('bop-theme');
    if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
    const requested = new URLSearchParams(location.search).get('lang');
    const language = requested === 'en' || requested === 'pt' ? requested : localStorage.getItem('bop-lang');
    if (language === 'en') document.documentElement.lang = 'en';
  } catch {}
})();
