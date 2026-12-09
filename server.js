require('dotenv').config();
const express = require('express');
const crypto = require('node:crypto');
const bcrypt = require('bcrypt');
const path = require('path');

const { db, ready: dbReady } = require('./database');
const { teacherDb, ready: teacherDbReady } = require('./teacherDatabase');

const app = express();
app.set('trust proxy', 1);
const port = Number(process.env.PORT || 3000);
const saltRounds = 10;

app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

const limits = new Map();
const SESSION_MS = 8 * 60 * 60 * 1000;
const secureCookie = process.env.COOKIE_SECURE === 'true' ? '; Secure' : '';

// ========== ХЕЛПЕРЫ ==========
function tokenOf(req) {
    return (req.headers.cookie || '').match(/(?:^|;\s*)cyber_session=([a-f0-9]{64})(?:;|$)/)?.[1];
}

function requireAuth(allowedRoles) {
    return async (req, res, next) => {
        try {
            const token = tokenOf(req);
            if (!token) return res.status(401).json({ error: 'Войдите в систему снова' });
            const { rows } = await db.execute({
                sql: 'SELECT user_id, role, expires FROM sessions WHERE token = ?',
                args: [token]
            });
            const session = rows[0];
            if (!session || Number(session.expires) <= Date.now()) {
                if (session) await db.execute({ sql: 'DELETE FROM sessions WHERE token = ?', args: [token] });
                return res.status(401).json({ error: 'Войдите в систему снова' });
            }
            if (allowedRoles && !allowedRoles.includes(session.role)) {
                return res.status(403).json({ error: 'Доступ запрещён' });
            }
            req.userId = Number(session.user_id);
            req.userRole = session.role;
            req.sessionToken = token;
            next();
        } catch (e) {
            console.error('Auth error:', e);
            res.status(500).json({ error: 'Внутренняя ошибка сервера' });
        }
    };
}

const requireStudent = requireAuth(['student']);
const requireTeacher = requireAuth(['teacher']);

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

// ========== ИНИЦИАЛИЗАЦИЯ ПРЕПОДАВАТЕЛЯ ==========
async function ensureTeacherExists() {
    if (process.env.TEACHER_RESET === 'true') {
        await teacherDb.execute({ sql: 'DELETE FROM teacher', args: [] });
        console.log('⚠️  TEACHER_RESET: старая запись преподавателя удалена');
    }
    const username = process.env.TEACHER_USERNAME;
    const password = process.env.TEACHER_PASSWORD;
    if (!username || !password) {
        console.warn('⚠️  TEACHER_USERNAME / TEACHER_PASSWORD не заданы — учётка преподавателя не создана');
        return;
    }
    const { rows } = await teacherDb.execute({ sql: 'SELECT id FROM teacher LIMIT 1', args: [] });
    if (rows.length > 0) {
        console.log('✓ Преподаватель уже настроен');
        return;
    }
    const hash = await bcrypt.hash(password, saltRounds);
    await teacherDb.execute({
        sql: 'INSERT INTO teacher (username, password) VALUES (?, ?)',
        args: [username, hash]
    });
    console.log(`✓ Создана учётка преподавателя: ${username}`);
}

// ========== ФОНОВЫЕ ЗАДАЧИ ==========
setInterval(async () => {
    try {
        await db.execute({ sql: 'DELETE FROM sessions WHERE expires <= ?', args: [Date.now()] });
    } catch (e) {
        console.error('Ошибка очистки сессий:', e.message);
    }
    const now = Date.now();
    for (const [key, value] of limits) if (value.expires <= now) limits.delete(key);
}, 60000).unref();

// ========== ЗАЩИТА /api ОТ ЧУЖИХ ORIGIN ==========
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

// ========== HEALTH ==========
app.get('/api/health', (req, res) => res.json({ status: 'OK', version: '2.0.0' }));

// ========== РЕГИСТРАЦИЯ ==========
app.post('/api/register', rateLimit('register', 10, 900000), async (req, res) => {
    const { username, password, course, semester } = req.body || {};

    if (typeof username !== 'string' || !username.trim() || username.length > 80 ||
        typeof password !== 'string' || !password || Buffer.byteLength(password, 'utf8') > 72) {
        return res.status(400).json({ message: 'Не указаны имя пользователя или пароль' });
    }
    if (password.length < 6) {
        return res.status(400).json({ message: 'Пароль должен содержать минимум 6 символов' });
    }

    const courseNum = Number(course);
    const semesterNum = Number(semester);
    if (![3, 4].includes(courseNum)) return res.status(400).json({ message: 'Некорректный курс' });
    if (courseNum === 3 && ![1, 2].includes(semesterNum)) return res.status(400).json({ message: 'Для 3 курса доступны семестры 1 и 2' });
    if (courseNum === 4 && semesterNum !== 1) return res.status(400).json({ message: 'Для 4 курса доступен только семестр 1' });

    const groupLabel = `${courseNum}-${semesterNum}`;

    try {
        const hashedPassword = await bcrypt.hash(password, saltRounds);
        const result = await db.execute({
            sql: 'INSERT INTO students (username, password, course, semester, group_label) VALUES (?, ?, ?, ?, ?)',
            args: [username.trim(), hashedPassword, courseNum, semesterNum, groupLabel]
        });
        res.status(201).json({
            message: 'Пользователь успешно зарегистрирован',
            userId: result.lastInsertRowid != null ? Number(result.lastInsertRowid) : null,
            username: username.trim(),
            course: courseNum,
            semester: semesterNum,
            group: groupLabel
        });
    } catch (err) {
        const msg = String(err.message || '');
        if (msg.includes('UNIQUE') || msg.includes('students.username')) {
            return res.status(400).json({ message: 'Пользователь с таким именем уже существует' });
        }
        console.error('Ошибка при регистрации:', err);
        res.status(500).json({ message: 'Ошибка при регистрации' });
    }
});

// ========== ЛОГИН ==========
app.post('/api/login', rateLimit('login', 15, 900000), async (req, res) => {
    const { username, password, role } = req.body || {};

    if (role !== 'student' && role !== 'teacher') {
        return res.status(400).json({ message: 'Не указана роль' });
    }
    if (typeof username !== 'string' || !username.trim() || username.length > 80 ||
        typeof password !== 'string' || !password) {
        return res.status(400).json({ message: 'Не указаны имя пользователя или пароль' });
    }

    try {
        const client = role === 'teacher' ? teacherDb : db;
        const table = role === 'teacher' ? 'teacher' : 'students';

        const { rows } = await client.execute({
            sql: `SELECT * FROM ${table} WHERE username = ? LIMIT 1`,
            args: [username.trim()]
        });
        const row = rows[0];
        if (!row) return res.status(401).json({ message: 'Неверное имя пользователя или пароль' });

        const match = await bcrypt.compare(password, row.password);
        if (!match) return res.status(401).json({ message: 'Неверное имя пользователя или пароль' });

        const oldToken = tokenOf(req);
        if (oldToken) await db.execute({ sql: 'DELETE FROM sessions WHERE token = ?', args: [oldToken] });

        const token = crypto.randomBytes(32).toString('hex');
        await db.execute({
            sql: 'INSERT INTO sessions (token, user_id, role, expires) VALUES (?, ?, ?, ?)',
            args: [token, Number(row.id), role, Date.now() + SESSION_MS]
        });

        res.set('Set-Cookie', `cyber_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${secureCookie}`);

        const payload = { message: 'Вход выполнен успешно', role, userId: Number(row.id), username: row.username };
        if (role === 'student') {
            payload.course = row.course;
            payload.semester = row.semester;
            payload.group = row.group_label;
        }
        res.json(payload);
    } catch (err) {
        console.error('Login error:', err);
        res.status(500).json({ message: 'Внутренняя ошибка сервера' });
    }
});

// ========== ЛОГАУТ ==========
app.post('/api/logout', async (req, res) => {
    const token = tokenOf(req);
    if (token) {
        try { await db.execute({ sql: 'DELETE FROM sessions WHERE token = ?', args: [token] }); } catch {}
    }
    res.set('Set-Cookie', `cyber_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secureCookie}`);
    res.json({ message: 'Выход выполнен' });
});

// ========== ПРОФИЛЬ СТУДЕНТА ==========
app.get('/api/profile', requireStudent, async (req, res) => {
    try {
        const { rows } = await db.execute({
            sql: 'SELECT id, username, course, semester, group_label, registration_date FROM students WHERE id = ?',
            args: [req.userId]
        });
        const row = rows[0];
        if (!row) return res.status(404).json({ message: 'Пользователь не найден' });
        res.json(row);
    } catch (err) {
        console.error('Profile error:', err);
        res.status(500).json({ message: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/profile/change-password', requireStudent, async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
        return res.status(400).json({ message: 'Неверный формат данных' });
    }
    if (newPassword.length < 6) return res.status(400).json({ message: 'Новый пароль должен содержать минимум 6 символов' });

    try {
        const { rows } = await db.execute({ sql: 'SELECT password FROM students WHERE id = ?', args: [req.userId] });
        const row = rows[0];
        if (!row) return res.status(404).json({ message: 'Пользователь не найден' });

        const match = await bcrypt.compare(currentPassword, row.password);
        if (!match) return res.status(401).json({ message: 'Неверный текущий пароль' });

        const hash = await bcrypt.hash(newPassword, saltRounds);
        await db.execute({ sql: 'UPDATE students SET password = ? WHERE id = ?', args: [hash, req.userId] });
        res.json({ message: 'Пароль успешно изменён' });
    } catch (err) {
        console.error('Change password error:', err);
        res.status(500).json({ message: 'Внутренняя ошибка сервера' });
    }
});

// ========== ПАНЕЛЬ ПРЕПОДАВАТЕЛЯ ==========
app.get('/api/teacher/profile', requireTeacher, async (req, res) => {
    try {
        const { rows } = await teacherDb.execute({
            sql: 'SELECT id, username, created_at FROM teacher WHERE id = ?',
            args: [req.userId]
        });
        const row = rows[0];
        if (!row) return res.status(404).json({ message: 'Преподаватель не найден' });
        res.json(row);
    } catch (err) {
        console.error('Teacher profile error:', err);
        res.status(500).json({ message: 'Внутренняя ошибка сервера' });
    }
});

app.post('/api/teacher/change-password', requireTeacher, async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
        return res.status(400).json({ message: 'Неверный формат данных' });
    }
    if (newPassword.length < 6) return res.status(400).json({ message: 'Новый пароль должен содержать минимум 6 символов' });

    try {
        const { rows } = await teacherDb.execute({ sql: 'SELECT password FROM teacher WHERE id = ?', args: [req.userId] });
        const row = rows[0];
        if (!row) return res.status(404).json({ message: 'Преподаватель не найден' });

        const match = await bcrypt.compare(currentPassword, row.password);
        if (!match) return res.status(401).json({ message: 'Неверный текущий пароль' });

        const hash = await bcrypt.hash(newPassword, saltRounds);
        await teacherDb.execute({ sql: 'UPDATE teacher SET password = ? WHERE id = ?', args: [hash, req.userId] });
        res.json({ message: 'Пароль успешно изменён' });
    } catch (err) {
        console.error('Teacher change password error:', err);
        res.status(500).json({ message: 'Внутренняя ошибка сервера' });
    }
});

app.get('/api/teacher/students', requireTeacher, async (req, res) => {
    const { group } = req.query;
    try {
        let sql = 'SELECT id, username, course, semester, group_label, registration_date FROM students';
        const args = [];
        if (group) { sql += ' WHERE group_label = ?'; args.push(group); }
        sql += ' ORDER BY course, semester, username';
        const { rows } = await db.execute({ sql, args });
        res.json({ students: rows });
    } catch (err) {
        console.error('List students error:', err);
        res.status(500).json({ message: 'Внутренняя ошибка сервера' });
    }
});

app.get('/api/teacher/stats', requireTeacher, async (req, res) => {
    try {
        const { rows } = await db.execute({ 
            sql: 'SELECT group_label, COUNT(*) as count FROM students GROUP BY group_label ORDER BY group_label',
            args: []
        });
        const total = rows.reduce((s, r) => s + Number(r.count || 0), 0);
        res.json({ total, groups: rows });
    } catch (err) {
        console.error('Stats error:', err);
        res.status(500).json({ message: 'Внутренняя ошибка сервера' });
    }
});

app.delete('/api/teacher/students/:id', requireTeacher, async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'Некорректный ID' });
    try {
        await db.execute({ sql: 'DELETE FROM sessions WHERE user_id = ? AND role = ?', args: [id, 'student'] });
        const result = await db.execute({ sql: 'DELETE FROM students WHERE id = ?', args: [id] });
        if (result.rowsAffected === 0) return res.status(404).json({ message: 'Студент не найден' });
        res.json({ message: 'Студент удалён' });
    } catch (err) {
        console.error('Delete student error:', err);
        res.status(500).json({ message: 'Ошибка удаления' });
    }
});

app.post('/api/teacher/students/cleanup', requireTeacher, async (req, res) => {
    const { group, confirm } = req.body || {};
    if (confirm !== 'DELETE') return res.status(400).json({ message: 'Требуется подтверждение' });

    try {
        if (group) {
            if (!['3-1', '3-2', '4-1'].includes(group)) return res.status(400).json({ message: 'Некорректная группа' });
            await db.execute({
                sql: `DELETE FROM sessions WHERE role = 'student' AND user_id IN (SELECT id FROM students WHERE group_label = ?)`,
                args: [group]
            });
            const result = await db.execute({ sql: 'DELETE FROM students WHERE group_label = ?', args: [group] });
            res.json({ message: `Удалено студентов из группы ${group}: ${result.rowsAffected}`, deleted: Number(result.rowsAffected) });
        } else {
            await db.execute({ sql: `DELETE FROM sessions WHERE role = 'student'`, args: [] });
            const result = await db.execute({ sql: 'DELETE FROM students', args: [] });
            res.json({ message: `Удалены все студенты: ${result.rowsAffected}`, deleted: Number(result.rowsAffected) });
        }
    } catch (err) {
        console.error('Cleanup error:', err);
        res.status(500).json({ message: 'Ошибка удаления' });
    }
});

// ========== 404 и ошибки ==========
app.use((req, res) => res.status(404).json({ message: 'Маршрут не найден' }));
app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err.status >= 400 && err.status < 500) return res.status(err.status).json({ error: 'Недопустимые данные запроса' });
    console.error('Непредвиденная ошибка:', err.message);
    res.status(500).json({ message: 'Внутренняя ошибка сервера' });
});

// ========== ЗАПУСК ==========
(async () => {
    try {
        await dbReady;
        await teacherDbReady;
        await ensureTeacherExists();
        app.listen(port, '0.0.0.0', () => {
            console.log(`╔═══════════════════════════════════════════════╗`);
            console.log(`║    🚀 Server v2.0.0                          ║`);
            console.log(`║    📍 http://localhost:${port}                ║`);
            console.log(`╚═══════════════════════════════════════════════╝`);
        });
    } catch (err) {
        console.error('❌ Не удалось запустить сервер:', err);
        process.exit(1);
    }
})();