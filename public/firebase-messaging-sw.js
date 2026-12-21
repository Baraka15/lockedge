/* Messaging only: never cache HTML, odds or application assets. */
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js');
// Handle taps only on this origin. Never open bookmaker pages automatically.
self.addEventListener('notificationclick', event => {
 event.notification.close();
 event.stopImmediatePropagation();
 event.waitUntil((async () => {
  const windows = await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const existing = windows.find(w => new URL(w.url).origin === self.location.origin);
  if(existing) { await existing.navigate('/dashboard'); await existing.focus(); }
  else await self.clients.openWindow('/dashboard');
 })());
});
firebase.initializeApp(Object.fromEntries(new URL(self.location).searchParams));
firebase.messaging();
