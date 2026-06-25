// Версия кэша, меняем чтобы обновить файлы на устройстве
const CACHE_NAME = 'hero-pwa-cache-v3';

// Какие файлы кэшировать для оффлайн работы
const urlsToCache = [
  '/',
  '/index.html',
  '/style.css',
  '/app.js',
  '/manifest.json',
  '/icon.svg'
];

// Установка SW и добавление файлов в кэш
self.addEventListener('install', (event) => {
    self.skipWaiting(); // Форсируем обновление (не ждем закрытия старых вкладок)
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => {
                console.log('Кэширование файлов для оффлайн работы успешно');
                return cache.addAll(urlsToCache);
            })
    );
});

// Интерцептор сетевых запросов
// Позволяет загружать закэшированные файлы оффлайн
self.addEventListener('fetch', (event) => {
    event.respondWith(
        caches.match(event.request)
            .then((response) => {
                // Возвращаем из кэша. Если нет — делаем запрос в сеть
                return response || fetch(event.request);
            })
    );
});

// Активация и удаление старых версий кэша
self.addEventListener('activate', (event) => {
    event.waitUntil(self.clients.claim()); // Захватываем контроль над открытыми страницами немедленно
    const cacheWhitelist = [CACHE_NAME];
    event.waitUntil(
        caches.keys().then((cacheNames) => {
            return Promise.all(
                cacheNames.map((cacheName) => {
                    if (cacheWhitelist.indexOf(cacheName) === -1) {
                        return caches.delete(cacheName);
                    }
                })
            );
        })
    );
});

// Вспомогательная легковесная обертка над IndexedDB для хранения счетчика бейджей (sw-state)
const dbName = 'PwaDB';
const storeName = 'badges';

function openDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(dbName, 2); // Повышаем версию БД до 2
        request.onupgradeneeded = (e) => {
            if (!e.target.result.objectStoreNames.contains(storeName)) {
                e.target.result.createObjectStore(storeName);
            }
        };
        request.onsuccess = (e) => resolve(e.target.result);
        request.onerror = (e) => reject(e.target.error);
    });
}

function getBadgeCount() {
    return openDB().then(db => {
        return new Promise((resolve, reject) => {
            const tx = db.transaction(storeName, 'readonly');
            const store = tx.objectStore(storeName);
            const request = store.get('unreadCount');
            request.onsuccess = () => resolve(request.result || 0);
            request.onerror = () => reject(request.error);
        });
    });
}

function setBadgeCount(count) {
    return openDB().then(db => {
        return new Promise((resolve, reject) => {
            const tx = db.transaction(storeName, 'readwrite');
            const store = tx.objectStore(storeName);
            const request = store.put(count, 'unreadCount');
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    });
}

// ФОНОВЫЕ УВЕДОМЛЕНИЯ (Срабатывают, даже если PWA закрыто)
self.addEventListener('push', (event) => {
    let data = { title: 'Новое уведомление', body: '...' };

    if (event.data) {
        data = event.data.json();
    }

    const options = {
        body: data.body,
        icon: '/icon.svg',
        vibrate: [200, 100, 200],
        badge: '/icon.svg'
    };

    // Обязательно показываем системное уведомление поверх всего! На iOS это должно происходить немедленно и без ошибок.
    const showNotificationPromise = self.registration.showNotification(data.title, options);

    // Параллельно обновляем счетчики
    const badgePromise = getBadgeCount().then(currentCount => {
        const newCount = currentCount + 1;
        
        // Магия бейджей на иконке (macOS, Android, Windows)
        if (navigator.setAppBadge) {
            navigator.setAppBadge(newCount).catch((e) => console.log('Badge API Error:', e));
        }

        // Уведомляем открытое приложение (чтобы обновить счетчик в HTML на всех устройствах, включая iOS)
        self.clients.matchAll().then(clients => {
            clients.forEach(client => client.postMessage({ type: 'UPDATE_BADGE', count: newCount }));
        });
        
        return setBadgeCount(newCount);
    }).catch(err => {
        console.log('IndexedDB save error:', err);
    });

    event.waitUntil(Promise.all([showNotificationPromise, badgePromise]));
});

// Обработчик клика по Push-уведомлению (открывает приложение при клике)
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    
    // При клике по уведомлению обнуляем счетчик и очищаем бейдж
    const resetBadgePromise = setBadgeCount(0).then(() => {
        if (navigator.clearAppBadge) {
            navigator.clearAppBadge();
        }
    });

    event.waitUntil(
        Promise.all([
            clients.openWindow('/'),
            resetBadgePromise
        ])
    );
});
