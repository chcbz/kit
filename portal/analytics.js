(() => {
  // Tag Assistant appends a millisecond timestamp when connecting to a page.
  // Keep blocking URLs that could carry other query data.
  const tagAssistant = /^\?gtm_debug=\d{13}$/.test(location.search);
  if (location.origin !== 'https://kit.chcbz.net' ||
      !['/', '/zh/'].includes(location.pathname) || (location.search && !tagAssistant) ||
      (location.hash && !['#tools', '#examples', '#commerce-tools', '#print-tools', '#media-tools'].includes(location.hash)) ||
      navigator.globalPrivacyControl === true || navigator.doNotTrack === '1') return;

  // Keep explicit opt-outs recorded by the previous footer control.
  try {
    if (localStorage.getItem('kit-portal-analytics-v1') === 'deny') return;
  } catch (_) {
    return; // Do not override a preference we cannot read.
  }

  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  gtag('consent', 'default', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied'
  });
  window.dataLayer.push({
    'gtm.start': Date.now(),
    event: 'gtm.js'
  });
  const script = document.createElement('script');
  script.async = true;
  script.referrerPolicy = 'no-referrer';
  script.src = 'https://www.googletagmanager.com/gtm.js?id=GTM-MQD5K43L';
  document.head.appendChild(script);
})();
