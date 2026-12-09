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

function tokenOf(req) {
    return (req.headers.cookie || '').match(/(?:^|;\s*)cyber_session=([a-f0-9]{64})(?:;|$)/)?.[1];
}

function requireAuth(allowedRoles) {
    return async (req, res, next) => {
        try {
            const token = tokenOf(req);
            if (!token) return res.status(401).json({ error: 'Войдите в систему снова' });
            const { rows } = await db.execute({ sql: 'SELECT user_id, role, expires FROM sessions WHERE token = ?', args: [token] });
            const session = rows[0];
            if (!session || Number(session.expires) <= Date.now()) {
                if (session) await db.execute({ sql: 'DELETE FROM sessions WHERE token = ?', args: [token] });
                return res.status(401).json({ error: 'Войдите в систему снова' });
            }
            if (allowedRoles && !allowedRoles.includes(session.role)) return res.status(403).json({ error: 'Доступ запрещён' });
            req.userId = Number(session.user_id);
            req.userRole = session.role;
            next();
        } catch (e) { res.status(500).json({ error: 'Внутренняя ошибка' }); }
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
        if (++entry.count > max) return res.status(429).json({ error: 'Слишком много запросов' });
        next();
    };
}

async function ensureTeacherExists() {
    if (process.env.TEACHER_RESET === 'true') await teacherDb.execute({ sql: 'DELETE FROM teacher', args: [] });
    const username = process.env.TEACHER_USERNAME;
    const password = process.env.TEACHER_PASSWORD;
    if (!username || !password) return;
    const { rows } = await teacherDb.execute({ sql: 'SELECT id FROM teacher LIMIT 1', args: [] });
    if (rows.length > 0) return;
    const hash = await bcrypt.hash(password, saltRounds);
    await teacherDb.execute({ sql: 'INSERT INTO teacher (username, password) VALUES (?, ?)', args: [username, hash] });
    console.log(`✓ Преподаватель: ${username}`);
}

setInterval(async () => {
    try { await db.execute({ sql: 'DELETE FROM sessions WHERE expires <= ?', args: [Date.now()] }); } catch (e) {}
}, 60000).unref();

app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    const allowedOrigin = process.env.APP_ORIGIN || `${req.protocol}://${req.get('host')}`;
    if (origin && origin !== allowedOrigin) return res.status(403).json({ error: 'Недопустимый источник' });
    next();
});

const allowedFiles = ['index.html', 'styles.css', 'app.js'];
for (const file of allowedFiles) app.get('/' + file, (req, res) => res.sendFile(path.join(__dirname, file)));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

// ========== АВТОРИЗАЦИЯ ==========
app.post('/api/register', rateLimit('register', 10, 900000), async (req, res) => {
    const { username, password, course, semester } = req.body || {};
    if (typeof username !== 'string' || !username.trim() || typeof password !== 'string' || password.length < 6) {
        return res.status(400).json({ message: 'Неверные данные' });
    }
    const courseNum = Number(course), semesterNum = Number(semester);
    if (![3, 4].includes(courseNum)) return res.status(400).json({ message: 'Некорректный курс' });
    if (courseNum === 3 && ![1, 2].includes(semesterNum)) return res.status(400).json({ message: 'Для 3 курса семестры 1 или 2' });
    if (courseNum === 4 && semesterNum !== 1) return res.status(400).json({ message: 'Для 4 курса семестр 1' });

    const groupLabel = `${courseNum}-${semesterNum}`;
    try {
        const hashedPassword = await bcrypt.hash(password, saltRounds);
        const result = await db.execute({
            sql: 'INSERT INTO students (username, password, course, semester, group_label) VALUES (?, ?, ?, ?, ?)',
            args: [username.trim(), hashedPassword, courseNum, semesterNum, groupLabel]
        });
        res.status(201).json({ message: 'OK', userId: Number(result.lastInsertRowid), username: username.trim(), course: courseNum, semester: semesterNum, group: groupLabel });
    } catch (err) { res.status(400).json({ message: 'Пользователь уже существует' }); }
});

app.post('/api/login', rateLimit('login', 15, 900000), async (req, res) => {
    const { username, password, role } = req.body || {};
    if (role !== 'student' && role !== 'teacher') return res.status(400).json({ message: 'Не указана роль' });
    try {
        const client = role === 'teacher' ? teacherDb : db;
        const table = role === 'teacher' ? 'teacher' : 'students';
        const { rows } = await client.execute({ sql: `SELECT * FROM ${table} WHERE username = ? LIMIT 1`, args: [username.trim()] });
        const row = rows[0];
        if (!row || !(await bcrypt.compare(password, row.password))) return res.status(401).json({ message: 'Неверные данные' });

        const oldToken = tokenOf(req);
        if (oldToken) await db.execute({ sql: 'DELETE FROM sessions WHERE token = ?', args: [oldToken] });

        const token = crypto.randomBytes(32).toString('hex');
        await db.execute({ sql: 'INSERT INTO sessions (token, user_id, role, expires) VALUES (?, ?, ?, ?)', args: [token, Number(row.id), role, Date.now() + SESSION_MS] });

        res.set('Set-Cookie', `cyber_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${secureCookie}`);
        const payload = { message: 'OK', role, userId: Number(row.id), username: row.username };
        if (role === 'student') { payload.course = row.course; payload.semester = row.semester; payload.group = row.group_label; }
        res.json(payload);
    } catch (err) { res.status(500).json({ message: 'Ошибка входа' }); }
});

app.post('/api/logout', async (req, res) => {
    const token = tokenOf(req);
    if (token) await db.execute({ sql: 'DELETE FROM sessions WHERE token = ?', args: [token] });
    res.set('Set-Cookie', `cyber_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secureCookie}`);
    res.json({ message: 'OK' });
});

// ========== ПРОФИЛИ (с опытом) ==========
app.get('/api/profile', requireStudent, async (req, res) => {
    try {
        const { rows } = await db.execute({
            sql: `SELECT s.id, s.username, s.course, s.semester, s.group_label, s.registration_date,
                         COALESCE(SUM(a.xp), 0) as experience
                  FROM students s
                  LEFT JOIN completions c ON c.student_id = s.id
                  LEFT JOIN activities a ON a.id = c.activity_id
                  WHERE s.id = ?
                  GROUP BY s.id`,
            args: [req.userId]
        });
        if (!rows[0]) return res.status(404).json({ message: 'Не найден' });
        res.json(rows[0]);
    } catch (err) { res.status(500).json({ message: 'Ошибка' }); }
});

app.get('/api/teacher/profile', requireTeacher, async (req, res) => {
    const { rows } = await teacherDb.execute({ sql: 'SELECT id, username FROM teacher WHERE id = ?', args: [req.userId] });
    res.json(rows[0]);
});

app.post('/api/profile/change-password', requireStudent, async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (newPassword.length < 6) return res.status(400).json({ message: 'Короткий пароль' });
    const { rows } = await db.execute({ sql: 'SELECT password FROM students WHERE id = ?', args: [req.userId] });
    if (!(await bcrypt.compare(currentPassword, rows[0].password))) return res.status(401).json({ message: 'Неверный пароль' });
    const hash = await bcrypt.hash(newPassword, saltRounds);
    await db.execute({ sql: 'UPDATE students SET password = ? WHERE id = ?', args: [hash, req.userId] });
    res.json({ message: 'Пароль обновлён' });
});

app.post('/api/teacher/change-password', requireTeacher, async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (newPassword.length < 6) return res.status(400).json({ message: 'Короткий пароль' });
    const { rows } = await teacherDb.execute({ sql: 'SELECT password FROM teacher WHERE id = ?', args: [req.userId] });
    if (!(await bcrypt.compare(currentPassword, rows[0].password))) return res.status(401).json({ message: 'Неверный пароль' });
    const hash = await bcrypt.hash(newPassword, saltRounds);
    await teacherDb.execute({ sql: 'UPDATE teacher SET password = ? WHERE id = ?', args: [hash, req.userId] });
    res.json({ message: 'Пароль обновлён' });
});

// ========== СТУДЕНТЫ ДЛЯ ПРЕПОДАВАТЕЛЯ ==========
app.get('/api/teacher/students', requireTeacher, async (req, res) => {
    const { rows } = await db.execute({ sql: 'SELECT * FROM students ORDER BY course, semester, username', args: [] });
    res.json({ students: rows });
});

app.get('/api/teacher/stats', requireTeacher, async (req, res) => {
    const { rows } = await db.execute({ sql: 'SELECT group_label, COUNT(*) as count FROM students GROUP BY group_label', args: [] });
    res.json({ total: rows.reduce((s, r) => s + Number(r.count), 0), groups: rows });
});

app.delete('/api/teacher/students/:id', requireTeacher, async (req, res) => {
    await db.execute({ sql: 'DELETE FROM sessions WHERE user_id = ? AND role = "student"', args: [req.params.id] });
    await db.execute({ sql: 'DELETE FROM completions WHERE student_id = ?', args: [req.params.id] });
    await db.execute({ sql: 'DELETE FROM students WHERE id = ?', args: [req.params.id] });
    res.json({ message: 'Удалён' });
});

app.post('/api/teacher/students/cleanup', requireTeacher, async (req, res) => {
    const { group, confirm } = req.body || {};
    if (confirm !== 'DELETE') return res.status(400).json({ message: 'Нужно подтверждение' });
    if (group) {
        await db.execute({ sql: `DELETE FROM sessions WHERE role = 'student' AND user_id IN (SELECT id FROM students WHERE group_label = ?)`, args: [group] });
        await db.execute({ sql: `DELETE FROM completions WHERE student_id IN (SELECT id FROM students WHERE group_label = ?)`, args: [group] });
        await db.execute({ sql: 'DELETE FROM students WHERE group_label = ?', args: [group] });
    } else {
        await db.execute({ sql: `DELETE FROM sessions WHERE role = 'student'`, args: [] });
        await db.execute({ sql: 'DELETE FROM completions', args: [] });
        await db.execute({ sql: 'DELETE FROM students', args: [] });
    }
    res.json({ message: 'Очищено' });
});

// ========== ЛЕКЦИИ ==========
app.get('/api/lectures', requireAuth(['student', 'teacher']), async (req, res) => {
    const { course, semester } = req.query;
    let sql = 'SELECT * FROM lectures', args = [];
    if (course && semester) { sql += ' WHERE course = ? AND semester = ?'; args = [Number(course), Number(semester)]; }
    sql += ' ORDER BY id DESC';
    const { rows } = await db.execute({ sql, args });
    res.json(rows);
});

app.post('/api/teacher/lectures', requireTeacher, async (req, res) => {
    const { course, semester, title, content } = req.body;
    await db.execute({ sql: 'INSERT INTO lectures (course, semester, title, content) VALUES (?, ?, ?, ?)', args: [Number(course), Number(semester), title, content] });
    res.json({ message: 'OK' });
});

app.delete('/api/teacher/lectures/:id', requireTeacher, async (req, res) => {
    await db.execute({ sql: 'DELETE FROM lectures WHERE id = ?', args: [req.params.id] });
    res.json({ message: 'OK' });
});

// ========== АКТИВНОСТИ ==========
app.get('/api/activities', requireAuth(['student', 'teacher']), async (req, res) => {
    const { course, semester } = req.query;
    let sql = 'SELECT * FROM activities', args = [];
    if (course && semester) { sql += ' WHERE course = ? AND semester = ?'; args = [Number(course), Number(semester)]; }
    sql += ' ORDER BY id DESC';
    const { rows } = await db.execute({ sql, args });
    res.json(rows);
});

// Детали одной активности + статус выполнения
app.get('/api/activities/:id', requireStudent, async (req, res) => {
    const id = Number(req.params.id);
    const { rows } = await db.execute({ sql: 'SELECT * FROM activities WHERE id = ?', args: [id] });
    if (!rows[0]) return res.status(404).json({ message: 'Не найдено' });
    const { rows: comp } = await db.execute({ sql: 'SELECT 1 FROM completions WHERE student_id = ? AND activity_id = ?', args: [req.userId, id] });
    res.json({ ...rows[0], completed: comp.length > 0 });
});

// Отметить выполненным + начислить XP
app.post('/api/activities/:id/complete', requireStudent, async (req, res) => {
    const id = Number(req.params.id);
    const { rows } = await db.execute({ sql: 'SELECT xp FROM activities WHERE id = ?', args: [id] });
    if (!rows[0]) return res.status(404).json({ message: 'Не найдено' });
    try {
        await db.execute({ sql: 'INSERT INTO completions (student_id, activity_id) VALUES (?, ?)', args: [req.userId, id] });
        res.json({ message: 'Опыт начислен!', xp: Number(rows[0].xp) || 10 });
    } catch (err) {
        res.status(400).json({ message: 'Уже выполнено' });
    }
});

app.post('/api/teacher/activities', requireTeacher, async (req, res) => {
    const { course, semester, type, title, description, xp } = req.body;
    await db.execute({
        sql: 'INSERT INTO activities (course, semester, type, title, description, xp) VALUES (?, ?, ?, ?, ?, ?)',
        args: [Number(course), Number(semester), type, title, description, Number(xp) || 10]
    });
    res.json({ message: 'OK' });
});

app.delete('/api/teacher/activities/:id', requireTeacher, async (req, res) => {
    await db.execute({ sql: 'DELETE FROM completions WHERE activity_id = ?', args: [req.params.id] });
    await db.execute({ sql: 'DELETE FROM activities WHERE id = ?', args: [req.params.id] });
    res.json({ message: 'OK' });
});

// ========== РЕЙТИНГ ГРУППЫ ==========
app.get('/api/leaderboard', requireStudent, async (req, res) => {
    const { rows: stu } = await db.execute({ sql: 'SELECT group_label FROM students WHERE id = ?', args: [req.userId] });
    if (!stu[0]) return res.status(404).json({ message: 'Не найден' });
    const group = stu[0].group_label;
    const { rows } = await db.execute({
        sql: `SELECT s.id, s.username, COALESCE(SUM(a.xp), 0) as experience
              FROM students s
              LEFT JOIN completions c ON c.student_id = s.id
              LEFT JOIN activities a ON a.id = c.activity_id
              WHERE s.group_label = ?
              GROUP BY s.id
              ORDER BY experience DESC
              LIMIT 10`,
        args: [group]
    });
    res.json({ group, leaders: rows });
});

// ========== 404 И ЗАПУСК ==========
app.use((req, res) => res.status(404).json({ message: 'Маршрут не найден' }));
app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err.status >= 400 && err.status < 500) return res.status(err.status).json({ error: 'Недопустимые данные' });
    res.status(500).json({ message: 'Внутренняя ошибка сервера' });
});

(async () => {
    try {
        await dbReady; await teacherDbReady; await ensureTeacherExists();
        app.listen(port, '0.0.0.0', () => console.log(`🚀 http://localhost:${port}`));
    } catch (err) { console.error('❌', err); process.exit(1); }
})();