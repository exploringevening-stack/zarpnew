/* Placeholder: replace with the Firebase-generated service worker for web push.
   See https://firebase.google.com/docs/cloud-messaging/js/receive */

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});
