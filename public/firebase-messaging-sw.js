importScripts('https://www.gstatic.com/firebasejs/12.3.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/12.3.0/firebase-messaging-compat.js');

firebase.initializeApp({
    // apiKey: "AIzaSyBTWyQvUi2c8eeKDQR9JUez3Sd6UnWihos",
    // authDomain: "rushclick-f5035.firebaseapp.com",
    // projectId: "rushclick-f5035",
    // storageBucket: "rushclick-f5035.firebasestorage.app",
    // messagingSenderId: "749183492921",
    // appId: "1:749183492921:web:b7b042eb1b8db32ee17ee8"



    apiKey: "AIzaSyAYhshylyjWGi-ouCEOw3jwNTeERS5sIdw",
  authDomain: "maxpine-crm.firebaseapp.com",
  projectId: "maxpine-crm",
  storageBucket: "maxpine-crm.firebasestorage.app",
  messagingSenderId: "205775163588",
  appId: "1:205775163588:web:1b6280676354b361763991",

});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
    console.log('Background message received:', payload);

    const notificationTitle = payload.notification.title;
    const notificationOptions = {
        body: payload.notification.body,
        icon: '/logo.png'
    };

    self.registration.showNotification(notificationTitle, notificationOptions);
});
