const express = require('express');
const bodyParser = require('body-parser');
const webpush = require('web-push');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.static(path.join(__dirname)));
app.use(bodyParser.json());

// ==== НАСТРОЙКА WEB PUSH (VAPID) ====
// При реальном деплое ключи нужно сохранить в .env файле
const vapidKeys = webpush.generateVAPIDKeys();

webpush.setVapidDetails(
    'mailto:test@example.com',
    vapidKeys.publicKey,
    vapidKeys.privateKey
);

// В памяти храним подписки всех подключившихся устройств
let subscriptions = [];

// 1. Отдаем публичный ключ клиенту (чтобы он мог подписаться)
app.get('/api/vapidPublicKey', (req, res) => {
    res.send(vapidKeys.publicKey);
});

// 2. Эндпоинт для сохранения новой подписки от клиента
app.post('/api/subscribe', (req, res) => {
    const subscription = req.body;
    subscriptions.push(subscription);
    console.log(`Новая подписка сохранена! Всего подписок: ${subscriptions.length}`);
    res.status(201).json({});
});

// 3. Эндпоинт для запуска рассылки (Админ-панель)
app.post('/api/trigger-push', async (req, res) => {
    const payload = JSON.stringify({
        title: req.body.title,
        body: req.body.body,
    });

    console.log(`Начинаем рассылку "${req.body.title}" по ${subscriptions.length} устройствам...`);

    const promises = subscriptions.map((sub, index) => {
        return webpush.sendNotification(sub, payload)
            .catch((err) => {
                console.error(`Ошибка отправки на устройство ${index + 1}:`, err);
                if (err.statusCode === 404 || err.statusCode === 410) {
                    console.log('Подписка устарела, удаляем...');
                    subscriptions[index] = null;
                }
            });
    });

    await Promise.all(promises);
    
    // Очищаем устаревшие подписки
    subscriptions = subscriptions.filter(sub => sub !== null);
    
    res.status(200).json({ success: true, activeSubscribers: subscriptions.length });
});

// Запускаем сервер
app.listen(PORT, () => {
    console.log(`
🚀 WEB PUSH Сервер успешно запущен!
===================================
Тестирование локально: http://localhost:${PORT}
(Уведомления теперь будут приходить даже если вкладка закрыта!)
===================================
    `);
});
