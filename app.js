// Глобальная переменная для хранения события установки
let deferredPrompt;

// Вспомогательная функция для конвертации VAPID ключа
const urlB64ToUint8Array = (base64String) => {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding).replace(/\-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
};

// ==== UI Счетчик ====
const updateGlobalBadgeUI = (count) => {
    const badgeDiv = document.getElementById('globalBadge');
    const badgeCountSpan = document.getElementById('globalBadgeCount');
    if (badgeDiv && badgeCountSpan) {
        if (count > 0) {
            badgeDiv.style.display = 'flex';
            badgeCountSpan.textContent = count;
        } else {
            badgeDiv.style.display = 'none';
        }
    }
};

// Слушаем сообщения от фонового Service Worker
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', (event) => {
        if (event.data && event.data.type === 'UPDATE_BADGE') {
            updateGlobalBadgeUI(event.data.count);
        }
    });
}

// ==== Элементы DOM ====
const installBtn = document.getElementById('installBtn');
const iosPrompt = document.getElementById('iosPrompt');
const closeIosPrompt = document.getElementById('closeIosPrompt');

// Элементы для уведомлений
const notifyPermissionBtn = document.getElementById('notifyPermissionBtn');
const notifyActions = document.getElementById('notifyActions');
const testNotifyBtn1 = document.getElementById('testNotifyBtn1');
const testNotifyBtn2 = document.getElementById('testNotifyBtn2');

// Проверка: является ли ОС iOS
const isIos = () => {
    const userAgent = window.navigator.userAgent.toLowerCase();
    return /iphone|ipad|ipod/.test(userAgent);
};

// Проверка: является ли браузер Safari на macOS
const isMacSafari = () => {
    const userAgent = window.navigator.userAgent.toLowerCase();
    return /macintosh/.test(userAgent) && /safari/.test(userAgent) && !/chrome/.test(userAgent) && !/edge/.test(userAgent);
};

// Проверка: установлено ли приложение уже как PWA (standalone)
const isInStandaloneMode = () => {
    return ('standalone' in window.navigator && window.navigator.standalone) ||
           window.matchMedia('(display-mode: standalone)').matches;
};

// Слушатель для браузеров (Chrome, Edge, Android), поддерживающих программный prompt
window.addEventListener('beforeinstallprompt', (e) => {
    // Отменяем стандартное системное всплывающее уведомление
    e.preventDefault();
    // Сохраняем событие на будущее использование
    deferredPrompt = e;
});

// Обработка клика по кнопке
installBtn.addEventListener('click', async () => {
    // 1. Проверяем iOS, чтобы показать инструкцию в Safari
    if (isIos() && !isInStandaloneMode()) {
        iosPrompt.classList.add('show');
        return;
    }

    // 2. Если уже установлено (например на Desktop или Android)
    if (isInStandaloneMode()) {
        alert('Приложение уже установлено и работает как отдельная программа!');
        return;
    }

    // 3. Используем сохраненный prompt на Android и Desktop (Chrome / Edge)
    if (deferredPrompt) {
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === 'accepted') {
            console.log('Пользователь принял установку PWA');
        } else {
            console.log('Пользователь отменил установку PWA');
        }
        deferredPrompt = null;
    } else {
        // Если событие не перехвачено (Safari на Mac или нет HTTPS)
        if (isMacSafari()) {
            alert('Для установки в Safari на Mac: выберите в верхнем меню «Файл» -> «Добавить в Dock».');
        } else {
            alert('Автоматическая установка недоступна.\n\nВозможные причины:\n1. Вы используете браузер, не поддерживающий эту функцию (например, Firefox).\n2. Сайт открыт без HTTPS (для работы PWA обязательно защищенное соединение или localhost).\n3. Приложение уже установлено.\n\nПопробуйте установить через меню браузера (настройки -> Добавить на главный экран / Установить приложение).');
        }
    }
});

// Обработчик закрытия модального окна на iOS
closeIosPrompt.addEventListener('click', () => {
    iosPrompt.classList.remove('show');
});

// ==== ЛОГИКА УВЕДОМЛЕНИЙ ====

// Проверяем текущий статус и обновляем UI
const updateNotificationUI = () => {
    if (!('Notification' in window)) {
        notifyPermissionBtn.innerHTML = '<span>❌ Уведомления не поддерживаются браузером</span>';
        notifyPermissionBtn.disabled = true;
        return;
    }

    if (Notification.permission === 'granted') {
        notifyPermissionBtn.innerHTML = '<span>🔕 Выключить уведомления</span>';
        notifyPermissionBtn.classList.add('active');
        notifyActions.classList.remove('hidden');
    } else if (Notification.permission === 'denied') {
        notifyPermissionBtn.innerHTML = '<span>❌ Уведомления заблокированы (вкл. в настройках)</span>';
        notifyPermissionBtn.classList.remove('active');
        notifyActions.classList.add('hidden');
    } else {
        notifyPermissionBtn.innerHTML = '<span>🔔 Включить уведомления</span>';
        notifyPermissionBtn.classList.remove('active');
        notifyActions.classList.add('hidden');
    }
};

// Запрос и управление разрешениями
notifyPermissionBtn.addEventListener('click', async () => {
    if (!('Notification' in window)) return;

    if (Notification.permission === 'granted') {
        // Программного API для отзыва (revoke) разрешений не существует в современных браузерах по соображениям безопасности.
        // Поэтому для "отключения" мы просто показываем пользователю alert с инструкцией, как это сделать в браузере.
        alert('Браузеры запрещают сайтам самим отключать уведомления.\n\nЧтобы отключить их: нажмите на значок "замочка" 🔒 рядом с адресом сайта и снимите галочку "Уведомления".');
        return;
    }
    
    // Если еще не заблокировано - запрашиваем
    if (Notification.permission !== 'denied') {
        const permission = await Notification.requestPermission();
        updateNotificationUI();
        
        if (permission === 'granted') {
            try {
                // 1. Получаем публичный ключ сервера
                const response = await fetch('/api/vapidPublicKey');
                const vapidPublicKey = await response.text();
                
                // 2. Достаем Service Worker
                const registration = await navigator.serviceWorker.ready;
                
                // 3. Создаем подписку через сервера Apple/Google
                const subscription = await registration.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: urlB64ToUint8Array(vapidPublicKey)
                });
                
                // 4. Отправляем подписку на наш сервер
                await fetch('/api/subscribe', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(subscription)
                });

                sendNotification('Спасибо!', 'Уведомления успешно включены 🚀');
                console.log('Успешная подписка на Web Push');
            } catch (err) {
                console.error('Ошибка при подписке на push:', err);
                alert('Не удалось настроить фоновые уведомления. ' + err.message);
            }
        }
    } else {
        alert('Вы ранее заблокировали уведомления для этого сайта.\n\nЧтобы разблокировать, нажмите на "замочек" 🔒 рядом с адресной строкой.');
    }
});

// Очистка бейджа с иконки и чтение для UI при загрузке
window.addEventListener('load', () => {
    if ('clearAppBadge' in navigator) {
        navigator.clearAppBadge().catch(console.error);
    }
    
    // Читаем текущий счетчик из базы IndexedDB для синхронизации HTML
    const request = indexedDB.open('PwaDB', 2); // Повышаем версию БД до 2
    request.onupgradeneeded = (e) => {
        if (!e.target.result.objectStoreNames.contains('badges')) {
            e.target.result.createObjectStore('badges');
        }
    };
    request.onsuccess = (e) => {
        const db = e.target.result;
        try {
            // Читаем последнее значение 
            const readTx = db.transaction('badges', 'readonly');
            const getReq = readTx.objectStore('badges').get('unreadCount');
            getReq.onsuccess = () => {
                const count = getReq.result || 0;
                updateGlobalBadgeUI(count);
                
                // Сразу же обнуляем в базе
                const writeTx = db.transaction('badges', 'readwrite');
                writeTx.objectStore('badges').put(0, 'unreadCount');
            };
        } catch (err) {
            // Игнорируем ошибку (если БД/Store еще не созданы)
        }
    };
});

// Добавляем обработчик на HTML-кнопку закрытия бейджа
const clearBadgeBtn = document.getElementById('clearBadgeBtn');
if (clearBadgeBtn) {
    clearBadgeBtn.addEventListener('click', () => {
        updateGlobalBadgeUI(0);
        if ('clearAppBadge' in navigator) {
            navigator.clearAppBadge().catch(console.error);
        }
    });
}

// Функция отправки локального push-уведомления (только для "Спасибо!")
const sendNotification = (title, body) => {
    if (Notification.permission === 'granted') {
        navigator.serviceWorker.getRegistration().then((reg) => {
            if (reg) {
                reg.showNotification(title, {
                    body: body,
                    icon: '/icon.svg',
                    vibrate: [200, 100, 200],
                    badge: '/icon.svg'
                });
            } else {
                new Notification(title, { body, icon: '/icon.svg' });
            }
        });
    }
};

// Функция отправки команды на сервер (Админ-рассылка)
const triggerServerPush = async (title, body) => {
    try {
        const res = await fetch('/api/trigger-push', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title, body })
        });
        const data = await res.json();
        console.log(`Сервер разослал PUSH ${data.activeSubscribers} устройствам`);
    } catch (err) {
        console.error('Ошибка вызова серверного Push:', err);
    }
};

// Слушатели кнопок тестирования уведомлений (Админ-панель)
testNotifyBtn1.addEventListener('click', () => {
    triggerServerPush('Новое сообщение! 📩', 'Привет! Это фоновое уведомление №1 от HeroApp.');
});

testNotifyBtn2.addEventListener('click', () => {
    triggerServerPush('Внимание! ⚠️', 'Это уведомление №2. PWA получило его даже в фоне!');
});

// Инициализируем отрисовку кнопок при загрузке
updateNotificationUI();

// Регистрация Service Worker (Обязательное требование для PWA и Push-уведомлений)
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js')
            .then(registration => {
                console.log('ServiceWorker успешно работает: ', registration.scope);
            })
            .catch(error => {
                console.log('Ошибка при регистрации ServiceWorker: ', error);
            });
    });
}
