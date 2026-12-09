const express = require('express');
const crypto = require('node:crypto');
const db = require('./database');
const bcrypt = require('bcrypt');
const path = require('path');

const app = express();
app.set('trust proxy', 1);
const port = Number(process.env.PORT || 3000);
const saltRounds = 10;

app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

const limits = new Map();
const SESSION_MS = 8 * 60 * 60 * 1000;
const secureCookie = process.env.COOKIE_SECURE === 'true' ? '; Secure' : '';

function tokenOf(req) {
    return (req.headers.cookie || '').match(/(?:^|;\s*)cyber_session=([a-f0-9]{64})(?:;|$)/)?.[1];
}

function requireAuth(req, res, next) {
    const token = tokenOf(req);
    if (!token) {
        return res.status(401).json({ error: 'Войдите в систему снова', message: 'Войдите в систему снова' });
    }

    db.get('SELECT user_id, expires FROM sessions WHERE token = ?', [token], (err, session) => {
        if (err) {
            console.error('Ошибка проверки сессии в БД:', err);
            return res.status(500).json({ error: 'Внутренняя ошибка сервера' });
        }
        if (!session || session.expires <= Date.now()) {
            if (session) db.run('DELETE FROM sessions WHERE token = ?', [token]);
            return res.status(401).json({ error: 'Войдите в систему снова', message: 'Сессия истекла' });
        }
        req.userId = session.user_id;
        next();
    });
}

function rateLimit(name, max, windowMs, byUser = false) {
    return (req, res, next) => {
        const key = `${name}:${byUser ? req.userId : req.ip}`;
        const now = Date.now();
        let entry = limits.get(key);
        if (!entry || entry.expires <= now) { entry = { count: 0, expires: now + windowMs }; limits.set(key, entry); }
        if (++entry.count > max) {
            res.set('Retry-After', String(Math.ceil((entry.expires - now) / 1000)));
            return res.status(429).json({ error: 'Слишком много запросов', message: 'Слишком много запросов. Попробуйте позже.' });
        }
        next();
    };
}

setInterval(() => {
    const now = Date.now();
    db.run('DELETE FROM sessions WHERE expires <= ?', [now]);
    for (const [key, value] of limits) if (value.expires <= now) limits.delete(key);
}, 60000).unref();

app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    const allowedOrigin = process.env.APP_ORIGIN || `${req.protocol}://${req.get('host')}`;
    if (origin && origin !== allowedOrigin) return res.status(403).json({ error: 'Недопустимый источник запроса' });
    next();
});

// ========== СТАТИЧЕСКИЕ ФАЙЛЫ ==========
const allowedFiles = ['index.html', 'styles.css', 'app.js'];

for (const file of allowedFiles) app.get('/' + file, (req, res) => res.sendFile(path.join(__dirname, file)));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

// ========== API МАРШРУТЫ ==========

app.get('/api/health', (req, res) => {
    res.json({ status: 'OK', version: '1.0.0' });
});

// Регистрация (ТОЛЬКО username и password)
app.post('/api/register', rateLimit('register', 10, 900000), async (req, res) => {
    const { username, password } = req.body || {};

    if (typeof username !== 'string' || !username.trim() || username.length > 80 ||
        typeof password !== 'string' || !password || Buffer.byteLength(password, 'utf8') > 72) {
        return res.status(400).json({ message: 'Не указаны имя пользователя или пароль' });
    }
    if (password.length < 6) {
        return res.status(400).json({ message: 'Пароль должен содержать минимум 6 символов' });
    }

    try {
        const hashedPassword = await bcrypt.hash(password, saltRounds);
        db.run(
            'INSERT INTO users (username, password) VALUES (?, ?)',
            [username.trim(), hashedPassword],
            function (err) {
                if (err) {
                    const msg = String(err.message || '');
                    if (msg.includes('users.username')) {
                        return res.status(400).json({ message: 'Пользователь с таким именем уже существует' });
                    }
                    console.error('Ошибка при регистрации:', err);
                    return res.status(500).json({ message: 'Ошибка при регистрации пользователя' });
                }
                res.status(201).json({ message: 'Пользователь успешно зарегистрирован', userId: this.lastID, username: username.trim() });
            }
        );
    } catch (error) {
        res.status(500).json({ message: 'Внутренняя ошибка сервера' });
    }
});

// Вход (ТОЛЬКО по username)
app.post('/api/login', rateLimit('login', 15, 900000), async (req, res) => {
    const { username, password } = req.body || {};

    if (typeof username !== 'string' || !username.trim() || username.length > 80 || typeof password !== 'string' || !password || Buffer.byteLength(password, 'utf8') > 72) {
        return res.status(400).json({ message: 'Не указаны имя пользователя или пароль' });
    }

    try {
        const identifier = String(username).trim();

        db.get(
            'SELECT * FROM users WHERE username = ? LIMIT 1',
            [identifier],
            async (err, row) => {
                if (err) return res.status(500).json({ message: 'Внутренняя ошибка сервера' });
                if (!row) return res.status(401).json({ message: 'Неверное имя пользователя или пароль' });

                let passwordMatch;
                try { passwordMatch = await bcrypt.compare(password, row.password); }
                catch (e) { return res.status(500).json({ message: 'Ошибка проверки пароля' }); }
                if (!passwordMatch) return res.status(401).json({ message: 'Неверное имя пользователя или пароль' });

                const oldToken = tokenOf(req);
                if (oldToken) db.run('DELETE FROM sessions WHERE token = ?', [oldToken]);

                const token = crypto.randomBytes(32).toString('hex');

                db.run('INSERT INTO sessions (token, user_id, expires) VALUES (?, ?, ?)',
                    [token, row.id, Date.now() + SESSION_MS],
                    (insertErr) => {
                        if (insertErr) return res.status(500).json({ message: 'Ошибка сохранения сессии' });
                        res.set('Set-Cookie', `cyber_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${secureCookie}`);
                        res.json({ message: 'Вход выполнен успешно', userId: row.id, username: row.username });
                    }
                );
            }
        );
    } catch (error) {
        res.status(500).json({ message: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/logout', (req, res) => {
    const token = tokenOf(req);
    if (token) db.run('DELETE FROM sessions WHERE token = ?', [token]);
    res.set('Set-Cookie', `cyber_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secureCookie}`);
    res.json({ message: 'Выход выполнен' });
});

app.get('/api/profile', requireAuth, (req, res) => {
    const userId = req.userId;
    db.get('SELECT id, username, registration_date FROM users WHERE id = ?', [userId], (err, row) => {
        if (err) return res.status(500).json({ message: 'Внутренняя ошибка сервера' });
        if (!row) return res.status(404).json({ message: 'Пользователь не найден' });
        res.json(row);
    });
});

app.post('/api/profile/change-password', requireAuth, async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    const userId = req.userId;
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') return res.status(400).json({ message: 'Неверный формат данных' });
    if (newPassword.length < 6) return res.status(400).json({ message: 'Новый пароль должен содержать минимум 6 символов' });

    try {
        db.get('SELECT password FROM users WHERE id = ?', [userId], async (err, row) => {
            if (err) return res.status(500).json({ message: 'Ошибка сервера' });
            if (!row) return res.status(404).json({ message: 'Пользователь не найден' });

            const passwordMatch = await bcrypt.compare(currentPassword, row.password);
            if (!passwordMatch) return res.status(401).json({ message: 'Неверный текущий пароль' });

            const hashedNewPassword = await bcrypt.hash(newPassword, saltRounds);
            db.run('UPDATE users SET password = ? WHERE id = ?', [hashedNewPassword, userId], (updateErr) => {
                if (updateErr) return res.status(500).json({ message: 'Ошибка при сохранении пароля' });
                res.json({ message: 'Пароль успешно изменен' });
            });
        });
    } catch (error) {
        res.status(500).json({ message: 'Внутренняя ошибка сервера' });
    }
});

// ========== ОБРАБОТКА ОШИБОК ==========
app.use((req, res) => res.status(404).json({ message: 'Маршрут не найден' }));
app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err.status >= 400 && err.status < 500) return res.status(err.status).json({ error: 'Недопустимые данные запроса' });
    console.error('Непредвиденная ошибка:', err.message);
    res.status(500).json({ message: 'Внутренняя ошибка сервера' });
});

// ========== ЗАПУСК СЕРВЕРА (С ИСПРАВЛЕНИЕМ ДЛЯ RENDER) ==========
app.listen(port, '0.0.0.0', () => {
    console.log(`╔═══════════════════════════════════════════════╗`);
    console.log(`║    🚀 Server v1.0.0                          ║`);
    console.log(`║    📍 http://localhost:${port}                ║`);
    console.log(`╚═══════════════════════════════════════════════╝`);
});