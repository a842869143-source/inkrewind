if (location.protocol !== 'file:' && location.hash.startsWith('#pair=')) {
  const invitation = location.hash.slice(6);
  history.replaceState(null, '', location.pathname + location.search);
  import('./phone.ts').then(({ sender }) => sender(invitation));
} else {
  import('./app.ts');
}

if (location.protocol !== 'file:' && 'serviceWorker' in navigator && isSecureContext) {
  window.addEventListener('load', () =>
    navigator.serviceWorker.register('./sw.js').catch(() => {}),
  );
}
