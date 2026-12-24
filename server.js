require('dotenv').config();
const express = require('express');
const crypto = require('node:crypto');
const bcrypt = require('bcrypt');
const path = require('path');
const fs = require('fs');

const { db, ready: dbReady } = require('./database');
const { teacherDb, ready: teacherDbReady } = require('./teacherDatabase');

const app = express();
app.set('trust proxy', 1);
const port = Number(process.env.PORT || 3000);
const saltRounds = 10;

app.disable('x-powered-by');
app.use(express.json({ limit: '100mb' }));

const LECTURES_DIR = path.join(__dirname, 'lectures');
const TASKS_DIR = path.join(__dirname, 'tasks');

if (!fs.existsSync(LECTURES_DIR)) fs.mkdirSync(LECTURES_DIR, { recursive: true });
if (!fs.existsSync(TASKS_DIR)) fs.mkdirSync(TASKS_DIR, { recursive: true });

app.use('/lectures', express.static(LECTURES_DIR));
app.use('/tasks', express.static(TASKS_DIR));

const limits = new Map();
const SESSION_MS = 8 * 60 * 60 * 1000;
const secureCookie =
    process.env.COOKIE_SECURE === 'true' ? '; Secure' : '';

const ACTIVITY_TYPES = ['custom', 'cipher', 'quiz', 'game', 'test'];
const CIPHER_GROUP = '3-1';

// ============ ФАЙЛЫ: СОХРАНЕНИЕ НА ДИСК И ОПРЕДЕЛЕНИЕ ТИПА ============
function sanitizeFileName(name) {
    const base = path.basename(String(name || 'file')).trim();
    const cleaned = base
        .replace(/[\\/:*?"<>|]+/g, '_')
        .replace(/\s+/g, '_')
        .replace(/_+/g, '_');
    return cleaned || 'file';
}

function guessMimeType(fileName) {
    const ext = String(fileName || '').split('.').pop().toLowerCase();
    const map = {
        pdf: 'application/pdf',
        doc: 'application/msword',
        docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        xls: 'application/vnd.ms-excel',
        xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ppt: 'application/vnd.ms-powerpoint',
        pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        zip: 'application/zip',
        rar: 'application/vnd.rar',
        '7z': 'application/x-7z-compressed',
        tar: 'application/x-tar',
        gz: 'application/gzip',
        txt: 'text/plain',
        md: 'text/markdown',
        csv: 'text/csv',
        png: 'image/png',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        gif: 'image/gif',
        webp: 'image/webp',
        svg: 'image/svg+xml',
        bmp: 'image/bmp',
        html: 'text/html',
        htm: 'text/html',
        css: 'text/css',
        js: 'application/javascript',
        json: 'application/json',
        xml: 'application/xml',
        py: 'text/x-python',
        c: 'text/x-c',
        cpp: 'text/x-c++',
        java: 'text/x-java'
    };
    return map[ext] || 'application/octet-stream';
}

async function saveBase64ToDir(dir, originalName, base64Data) {
    const safeName = sanitizeFileName(originalName || 'file');
    const targetPath = path.join(dir, safeName);
    const buffer = Buffer.from(String(base64Data), 'base64');
    await fs.promises.writeFile(targetPath, buffer);
    return safeName;
}

function listFilesInDir(dir) {
    try {
        return fs
            .readdirSync(dir, { withFileTypes: true })
            .filter(d => d.isFile() && !d.name.startsWith('.'))
            .map(d => d.name)
            .sort((a, b) => a.localeCompare(b, 'ru'));
    } catch (e) {
        return [];
    }
}

function tokenOf(req) {
    return (req.headers.cookie || '').match(
        /(?:^|;\s*)cyber_session=([a-f0-9]{64})(?:;|$)/
    )?.[1];
}

function requireAuth(allowedRoles) {
    return async (req, res, next) => {
        try {
            const token = tokenOf(req);
            if (!token) {
                return res.status(401).json({ error: 'Войдите снова' });
            }

            const { rows } = await db.execute({
                sql: 'SELECT user_id, role, expires FROM sessions WHERE token = ?',
                args: [token]
            });

            const session = rows[0];

            if (!session || Number(session.expires) <= Date.now()) {
                if (session) {
                    await db.execute({
                        sql: 'DELETE FROM sessions WHERE token = ?',
                        args: [token]
                    });
                }
                return res.status(401).json({ error: 'Сессия истекла' });
            }

            if (allowedRoles && !allowedRoles.includes(session.role)) {
                return res.status(403).json({ error: 'Доступ запрещён' });
            }

            req.userId = Number(session.user_id);
            req.userRole = session.role;
            next();
        } catch (e) {
            res.status(500).json({ error: 'Ошибка' });
        }
    };
}

const requireStudent = requireAuth(['student']);
const requireTeacher = requireAuth(['teacher']);

async function getStudentMeta(userId) {
    const { rows } = await db.execute({
        sql: 'SELECT course, semester, group_label FROM students WHERE id = ?',
        args: [userId]
    });
    return rows[0] || null;
}

async function getActivityForStudent(userId, activityId) {
    const meta = await getStudentMeta(userId);
    if (!meta) return null;

    const { rows } = await db.execute({
        sql: `
            SELECT *
            FROM activities
            WHERE id = ?
              AND course = ?
              AND semester = ?
              AND is_visible = 1
              AND is_deleted = 0
        `,
        args: [activityId, meta.course, meta.semester]
    });

    const act = rows[0];
    if (!act) return null;

    if (act.type === 'cipher' && meta.group_label !== CIPHER_GROUP) {
        return null;
    }

    return act;
}

function rateLimit(name, max, windowMs) {
    return (req, res, next) => {
        const key = `${name}:${req.ip}`;
        const now = Date.now();

        let entry = limits.get(key);
        if (!entry || entry.expires <= now) {
            entry = { count: 0, expires: now + windowMs };
            limits.set(key, entry);
        }

        if (++entry.count > max) {
            return res.status(429).json({ error: 'Слишком много запросов' });
        }

        next();
    };
}

// ============ XP И БАЛЛЫ — РАЗВЯЗАНЫ ============
// XP = только активности (earned_xp из completions) + награды сценариев (scenario_awards)
// Баллы = только журнал (points из journal_entries)
// Оценка = floor(баллы / 10), минимум 0, максимум 10
function calcLinkedXP(activityXP) {
    return Number(activityXP) || 0;
}

function calcEffectivePoints(journalPoints) {
    return Number(journalPoints) || 0;
}

function calcGrade(points) {
    const p = Number(points) || 0;
    if (p <= 0) return 0;
    return Math.min(10, Math.floor(p / 10));
}

function normalizeGroup(g) {
    return String(g || '').replace('.', '-').trim();
}

function parseSqlTs(str) {
    if (!str) return null;
    const s = String(str);
    const iso = s.includes('T') ? s : s.replace(' ', 'T');
    const d = new Date(iso.endsWith('Z') ? iso : iso + 'Z');
    return isNaN(d.getTime()) ? null : d;
}

// ============ ПЕРЕМЕШИВАНИЕ: вопросы — случайно, варианты — детерминированно ============
// Fisher–Yates для перемешивания вопросов
function shuffleArray(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

// Детерминированное перемешивание вариантов ответа.
// Один и тот же (questionId, userId) → один и тот же порядок.
// Возвращает массив исходных индексов в новом порядке:
// order[k] = исходный индекс варианта, стоящего на позиции k.
function shuffledIndices(length, seed) {
    const idx = Array.from({ length }, (_, i) => i);
    if (length <= 1) return idx;

    let s = (Number(seed) || 1) & 0x7fffffff;
    if (s === 0) s = 1;

    const rand = () => {
        s = (s * 1103515245 + 12345) & 0x7fffffff;
        return s / 0x7fffffff;
    };

    for (let i = idx.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    return idx;
}

function optionsSeed(questionId, userId) {
    return (Number(questionId) * 2654435761 + Number(userId) * 40503) & 0x7fffffff;
}

async function getStudentActivityXP(studentId) {
    const { rows } = await db.execute({
        sql: `
            SELECT
                COALESCE((SELECT SUM(earned_xp) FROM completions WHERE student_id = ?), 0)
              + COALESCE((SELECT SUM(xp) FROM scenario_awards WHERE student_id = ?), 0) AS xp
        `,
        args: [studentId, studentId]
    });
    return Number(rows[0]?.xp || 0);
}

// 🔧 NEW: проверить, выполнен ли сценарий, и начислить его XP один раз
async function checkAndAwardScenario(scenarioId, studentId) {
    try {
        const scId = Number(scenarioId);
        const stId = Number(studentId);
        if (!scId || !stId) return false;

        const { rows: scRows } = await db.execute({
            sql: 'SELECT * FROM scenarios WHERE id = ?',
            args: [scId]
        });
        const sc = scRows[0];
        if (!sc) return false;

        const { rows: accRows } = await db.execute({
            sql: 'SELECT * FROM scenario_acceptances WHERE scenario_id = ? AND student_id = ?',
            args: [scId, stId]
        });
        const acc = accRows[0];
        if (!acc) return false;

        if (sc.lecture_id && !acc.lecture_opened_at) return false;

        if (sc.test_id) {
            const { rows: tc } = await db.execute({
                sql: 'SELECT checked FROM completions WHERE student_id = ? AND activity_id = ?',
                args: [stId, sc.test_id]
            });
            if (!tc[0] || Number(tc[0].checked) !== 1) return false;
        }

        if (sc.task_id) {
            const { rows: tc } = await db.execute({
                sql: 'SELECT 1 FROM completions WHERE student_id = ? AND activity_id = ? LIMIT 1',
                args: [stId, sc.task_id]
            });
            if (!tc.length) return false;
        }

        const xp = Math.max(0, Number(sc.xp) || 0);
        if (xp > 0) {
            await db.execute({
                sql: `INSERT OR IGNORE INTO scenario_awards (scenario_id, student_id, xp)
                      VALUES (?, ?, ?)`,
                args: [scId, stId, xp]
            });
        }
        return true;
    } catch (e) {
        console.error('checkAndAwardScenario error:', e);
        return false;
    }
}

async function checkScenariosForActivity(studentId, activityId, groupLabel) {
    try {
        if (!studentId || !activityId || !groupLabel) return;
        const { rows } = await db.execute({
            sql: `SELECT id FROM scenarios
                  WHERE group_label = ? AND (test_id = ? OR task_id = ?)`,
            args: [groupLabel, activityId, activityId]
        });
        for (const r of rows) {
            await checkAndAwardScenario(r.id, studentId);
        }
    } catch (e) {
        console.error('checkScenariosForActivity error:', e);
    }
}

async function ensureTeacherExists() {
    if (process.env.TEACHER_RESET === 'true') {
        await teacherDb.execute({ sql: 'DELETE FROM teacher', args: [] });
    }

    const username = process.env.TEACHER_USERNAME;
    const password = process.env.TEACHER_PASSWORD;
    if (!username || !password) return;

    const { rows } = await teacherDb.execute({
        sql: 'SELECT id FROM teacher LIMIT 1',
        args: []
    });

    if (rows.length > 0) return;

    const hash = await bcrypt.hash(password, saltRounds);
    await teacherDb.execute({
        sql: 'INSERT INTO teacher (username, password) VALUES (?, ?)',
        args: [username, hash]
    });
}

// 🔧 ЖУРНАЛ: таблицы дат занятий и записей баллов/посещений/пропусков
// + миграции для completions (answer_text, explanation, checked)
// + 🔧 NEW: revision_criterion / revision_comment (III.C), таблицы question_attempts (III.B), scenarios (III.A)
async function ensureJournalTable() {
    await db.batch([
        {
            sql: `
                CREATE TABLE IF NOT EXISTS journal_entries (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    student_id INTEGER NOT NULL,
                    points INTEGER NOT NULL,
                    type TEXT DEFAULT 'activity',
                    comment TEXT,
                    lesson_date TEXT,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            `,
            args: []
        },
        {
            sql: `
                CREATE TABLE IF NOT EXISTS journal_lessons (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    group_label TEXT NOT NULL,
                    lesson_date TEXT NOT NULL,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE(group_label, lesson_date)
                )
            `,
            args: []
        },
        {
            sql: 'CREATE INDEX IF NOT EXISTS idx_journal_entries_lesson ON journal_entries(lesson_date)',
            args: []
        },
        {
            sql: 'CREATE INDEX IF NOT EXISTS idx_journal_entries_student ON journal_entries(student_id)',
            args: []
        },

        // 🔧 III.B: таблица попыток ответов на вопросы (для разбора ошибок)
        {
            sql: `
                CREATE TABLE IF NOT EXISTS question_attempts (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    student_id INTEGER NOT NULL,
                    activity_id INTEGER NOT NULL,
                    question_id INTEGER NOT NULL,
                    chosen_option INTEGER,
                    chosen_text TEXT,
                    is_correct INTEGER NOT NULL DEFAULT 0,
                    attempt_number INTEGER NOT NULL DEFAULT 1,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            `,
            args: []
        },
        {
            sql: 'CREATE INDEX IF NOT EXISTS idx_qa_activity ON question_attempts(activity_id)',
            args: []
        },
        {
            sql: 'CREATE INDEX IF NOT EXISTS idx_qa_student_activity ON question_attempts(student_id, activity_id)',
            args: []
        },

        // 🔧 III.A: таблица сценариев занятия
        {
            sql: `
                CREATE TABLE IF NOT EXISTS scenarios (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    group_label TEXT NOT NULL,
                    date TEXT NOT NULL,
                    lecture_id INTEGER,
                    test_id INTEGER,
                    task_id INTEGER,
                    deadline TEXT,
                    created_at TEXT DEFAULT CURRENT_TIMESTAMP
                )
            `,
            args: []
        },
        {
            sql: 'CREATE INDEX IF NOT EXISTS idx_scenarios_group ON scenarios(group_label, date)',
            args: []
        },

        // 🔧 NEW: заметки к лекциям
        {
            sql: `
                CREATE TABLE IF NOT EXISTS lecture_notes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER NOT NULL,
                    role TEXT NOT NULL DEFAULT 'student',
                    lecture_id INTEGER NOT NULL,
                    page INTEGER,
                    kind TEXT DEFAULT 'note',
                    text TEXT NOT NULL,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME
                )
            `,
            args: []
        },

        // 🔧 NEW: план подготовки к следующей паре
        {
            sql: `
                CREATE TABLE IF NOT EXISTS prep_plans (
                    group_label TEXT PRIMARY KEY,
                    title TEXT,
                    date TEXT,
                    steps_json TEXT,
                    updated_at DATETIME
                )
            `,
            args: []
        },

        // 🔧 NEW: принятие сценария студентом (QR-флоу)
        {
            sql: `
                CREATE TABLE IF NOT EXISTS scenario_acceptances (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    scenario_id INTEGER NOT NULL,
                    student_id INTEGER NOT NULL,
                    accepted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    lecture_opened_at DATETIME,
                    UNIQUE(scenario_id, student_id)
                )
            `,
            args: []
        },
        // 🔧 NEW: награда XP за полностью пройденный сценарий
        {
            sql: `
                CREATE TABLE IF NOT EXISTS scenario_awards (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    scenario_id INTEGER NOT NULL,
                    student_id INTEGER NOT NULL,
                    xp INTEGER NOT NULL DEFAULT 0,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE(scenario_id, student_id)
                )
            `,
            args: []
        },
        {
            sql: 'CREATE INDEX IF NOT EXISTS idx_scenario_awards_student ON scenario_awards(student_id)',
            args: []
        }
    ]);

    try {
        await db.execute({
            sql: 'ALTER TABLE journal_entries ADD COLUMN lesson_date TEXT',
            args: []
        });
    } catch (e) {}

    // --- Миграции completions: поля для проверки работ ---
    try {
        await db.execute({
            sql: 'ALTER TABLE completions ADD COLUMN answer_text TEXT',
            args: []
        });
    } catch (e) {}

    try {
        await db.execute({
            sql: 'ALTER TABLE completions ADD COLUMN explanation TEXT',
            args: []
        });
    } catch (e) {}

    try {
        await db.execute({
            sql: 'ALTER TABLE completions ADD COLUMN checked INTEGER DEFAULT 0',
            args: []
        });
    } catch (e) {}

    // 🔧 III.C: возврат на доработку
    try {
        await db.execute({
            sql: 'ALTER TABLE completions ADD COLUMN revision_criterion TEXT',
            args: []
        });
    } catch (e) {}

    try {
        await db.execute({
            sql: 'ALTER TABLE completions ADD COLUMN revision_comment TEXT',
            args: []
        });
    } catch (e) {}

    // 🔧 NEW: first_submitted_at / updated_at + бэкфилл
    try { await db.execute({ sql: 'ALTER TABLE completions ADD COLUMN first_submitted_at DATETIME', args: [] }); } catch (e) {}
    try { await db.execute({ sql: 'ALTER TABLE completions ADD COLUMN updated_at DATETIME', args: [] }); } catch (e) {}
    // 🔧 NEW: xp для сценария
    try { await db.execute({ sql: 'ALTER TABLE scenarios ADD COLUMN xp INTEGER DEFAULT 0', args: [] }); } catch (e) {}
    try {
        await db.execute({
            sql: `UPDATE completions SET first_submitted_at = COALESCE(first_submitted_at, completed_at, CURRENT_TIMESTAMP) WHERE first_submitted_at IS NULL`,
            args: []
        });
    } catch (e) {}

    // 🔧 NEW: миграция attempt_number для существующих БД
    try {
        await db.execute({
            sql: 'ALTER TABLE question_attempts ADD COLUMN attempt_number INTEGER NOT NULL DEFAULT 1',
            args: []
        });
    } catch (e) {}

    // Бэкфилл: старые custom-записи с уже начисленным XP считаем проверенными
    try {
        await db.execute({
            sql: `
                UPDATE completions
                SET checked = 1
                WHERE earned_xp > 0
                  AND COALESCE(checked, 0) = 0
                  AND activity_id IN (SELECT id FROM activities WHERE type = 'custom')
            `,
            args: []
        });
    } catch (e) {}
}

// ============ ПРЕСЕТЫ: колонка preset_key + синхронизация из presets.js ============
async function ensurePresetColumns() {
    try {
        await db.execute({
            sql: 'ALTER TABLE lectures ADD COLUMN preset_key TEXT',
            args: []
        });
    } catch (e) { /* колонка уже есть */ }

    try {
        await db.execute({
            sql: 'ALTER TABLE activities ADD COLUMN preset_key TEXT',
            args: []
        });
    } catch (e) { /* колонка уже есть */ }

    try {
        await db.execute({
            sql: 'CREATE INDEX IF NOT EXISTS idx_lectures_preset ON lectures(preset_key)',
            args: []
        });
    } catch (e) {}
    try {
        await db.execute({
            sql: 'CREATE INDEX IF NOT EXISTS idx_activities_preset ON activities(preset_key)',
            args: []
        });
    } catch (e) {}
}

async function seedPresets() {
    let presets;
    try {
        presets = require('./presets');
    } catch (e) {
        console.log('ℹ️ presets.js не найден — сидирование пропущено');
        return;
    }

    const lecturesList =
        Array.isArray(presets.lectures) ? presets.lectures : [];
    const activitiesList =
        Array.isArray(presets.activities) ? presets.activities : [];

    let added = 0;
    let updated = 0;
    let warned = 0;

    // ----- ЛЕКЦИИ -----
    for (const lec of lecturesList) {
        if (!lec.key || !lec.title) {
            console.warn('⚠️ Пропущена лекция без key/title:', lec.title);
            warned++;
            continue;
        }

        const groups =
            Array.isArray(lec.groups) && lec.groups.length
                ? lec.groups
                : ['3-1'];

        for (const group of groups) {
            const [c, s] = String(group).split('-').map(Number);
            if (![3, 4].includes(c) || ![1, 2].includes(s)) {
                console.warn(`⚠️ Лекция ${lec.key}: неверная группа ${group}`);
                warned++;
                continue;
            }
            if (c === 4 && s !== 1) {
                console.warn(`⚠️ Лекция ${lec.key}: 4 курс — только 1 семестр, пропускаю ${group}`);
                warned++;
                continue;
            }

            let fileName = lec.file_name || null;
            if (fileName && !fs.existsSync(path.join(LECTURES_DIR, fileName))) {
                console.warn(`⚠️ lectures/${fileName} не найден (лекция ${lec.key})`);
                fileName = null;
                warned++;
            }

            const presetKey = `${lec.key}_${group}`;
            const fileType = fileName ? guessMimeType(fileName) : null;

            const { rows } = await db.execute({
                sql: 'SELECT id FROM lectures WHERE preset_key = ?',
                args: [presetKey]
            });

            if (rows.length) {
                await db.execute({
                    sql: `
                        UPDATE lectures
                        SET course = ?, semester = ?, title = ?, content = ?,
                            file_name = ?, file_type = ?,
                            is_visible = 1
                        WHERE preset_key = ?
                    `,
                    args: [
                        c,
                        s,
                        String(lec.title).trim(),
                        lec.content || '',
                        fileName,
                        fileType,
                        presetKey
                    ]
                });
                updated++;
            } else {
                await db.execute({
                    sql: `
                        INSERT INTO lectures
                            (course, semester, title, content,
                             file_name, file_type, is_visible, preset_key)
                        VALUES (?, ?, ?, ?, ?, ?, 1, ?)
                    `,
                    args: [
                        c,
                        s,
                        String(lec.title).trim(),
                        lec.content || '',
                        fileName,
                        fileType,
                        presetKey
                    ]
                });
                added++;
            }
        }
    }

    // ----- АКТИВНОСТИ -----
    let processed = 0;
    for (const act of activitiesList) {
        if (!act.key || !act.title) {
            console.warn('⚠️ Пропущена активность без key/title:', act.title);
            warned++;
            continue;
        }
        if (!ACTIVITY_TYPES.includes(act.type)) {
            console.warn(`⚠️ ${act.key}: неверный тип ${act.type}`);
            warned++;
            continue;
        }

        const groups =
            Array.isArray(act.groups) && act.groups.length
                ? act.groups
                : ['3-1'];

        for (const group of groups) {
            const [c, s] = String(group).split('-').map(Number);
            if (![3, 4].includes(c) || ![1, 2].includes(s)) {
                console.warn(`⚠️ Активность ${act.key}: неверная группа ${group}`);
                warned++;
                continue;
            }
            if (c === 4 && s !== 1) {
                console.warn(`⚠️ Активность ${act.key}: 4 курс — только 1 семестр, пропускаю ${group}`);
                warned++;
                continue;
            }
            if (act.type === 'cipher' && !(c === 3 && s === 1)) {
                console.warn(`⚠️ ${act.key} (cipher) — только для 3-1, пропускаю ${group}`);
                warned++;
                continue;
            }

            let fileName = act.file_name || null;
            if (fileName && !fs.existsSync(path.join(TASKS_DIR, fileName))) {
                console.warn(`⚠️ tasks/${fileName} не найден (активность ${act.key})`);
                fileName = null;
                warned++;
            }

            const presetKey = `${act.key}_${group}`;
            const fileType = fileName ? guessMimeType(fileName) : null;
            const correctAnswer =
                act.type === 'custom' ? (act.correct_answer || null) : null;
            const timeLimit =
                act.type === 'quiz' && act.time_limit
                    ? Number(act.time_limit)
                    : null;

            const { rows } = await db.execute({
                sql: 'SELECT id FROM activities WHERE preset_key = ?',
                args: [presetKey]
            });

            let actId;
            if (rows.length) {
                actId = Number(rows[0].id);
                await db.execute({
                    sql: `
                        UPDATE activities
                        SET course = ?, semester = ?, type = ?, title = ?,
                            description = ?, xp = ?,
                            file_name = ?, file_type = ?,
                            correct_answer = ?, time_limit = ?,
                            is_visible = 1, is_deleted = 0
                        WHERE id = ?
                    `,
                    args: [
                        c,
                        s,
                        act.type,
                        String(act.title).trim(),
                        act.description || '',
                        Number(act.xp) || 10,
                        fileName,
                        fileType,
                        correctAnswer,
                        timeLimit,
                        actId
                    ]
                });
                updated++;
            } else {
                const result = await db.execute({
                    sql: `
                        INSERT INTO activities
                            (course, semester, type, title, description, xp,
                             file_name, file_type, is_visible,
                             correct_answer, time_limit, preset_key)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
                    `,
                    args: [
                        c,
                        s,
                        act.type,
                        String(act.title).trim(),
                        act.description || '',
                        Number(act.xp) || 10,
                        fileName,
                        fileType,
                        correctAnswer,
                        timeLimit,
                        presetKey
                    ]
                });
                actId = Number(result.lastInsertRowid);
                added++;
            }

            // Вопросы переписываем целиком
            await db.execute({
                sql: 'DELETE FROM activity_questions WHERE activity_id = ?',
                args: [actId]
            });

            if (
                (act.type === 'test' || act.type === 'quiz') &&
                Array.isArray(act.questions) &&
                act.questions.length
            ) {
                const stmts = act.questions.map(q => {
                    const qType = q.question_type || 'choice';
                    const qOptions = qType === 'text' ? [] : (q.options || []);
                    const qCorrect = qType === 'text' ? 0 : Number(q.correct || 0);
                    const qCorrectText = qType === 'text' ? (q.correct_text || '') : null;
                    return {
                        sql: `
                            INSERT INTO activity_questions
                                (activity_id, question_text, options_json,
                                 correct_option, question_type, correct_text)
                            VALUES (?, ?, ?, ?, ?, ?)
                        `,
                        args: [
                            actId,
                            q.text || q.question_text || '',
                            JSON.stringify(qOptions),
                            qCorrect,
                            qType,
                            qCorrectText
                        ]
                    };
                });
                await db.batch(stmts);
            }
        }
        if (++processed % 10 === 0) console.log(`… сид: ${processed} активностей`);
    }

    console.log(
        `✅ Пресеты: +${added} новых, ~${updated} обновлено, ⚠️ ${warned} предупреждений`
    );
}

setInterval(async () => {
    try {
        await db.execute({
            sql: 'DELETE FROM sessions WHERE expires <= ?',
            args: [Date.now()]
        });
    } catch (e) {}

    const now = Date.now();
    for (const [key, entry] of limits.entries()) {
        if (entry.expires <= now) limits.delete(key);
    }
}, 60000).unref();

app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    const allowedOrigin =
        process.env.APP_ORIGIN || `${req.protocol}://${req.get('host')}`;

    if (origin && origin !== allowedOrigin) {
        return res.status(403).json({ error: 'Чужой источник' });
    }

    next();
});

const allowedFiles = ['index.html', 'styles.css', 'app.js', 'teacher.js'];

for (const file of allowedFiles) {
    app.get('/' + file, (req, res) =>
        res.sendFile(path.join(__dirname, file))
    );
}

app.get('/', (req, res) =>
    res.sendFile(path.join(__dirname, 'index.html'))
);

// ========== HEALTH CHECK ==========
app.get('/api/health', (req, res) => {
    res.status(200).json({ status: 'ok', timestamp: Date.now() });
});

// ========== АВТОРИЗАЦИЯ ==========
async function handleRegister(req, res) {
    const { username, password, course, semester } = req.body || {};

    if (typeof username !== 'string' || typeof password !== 'string') {
        return res.status(400).json({ message: 'Неверные данные' });
    }

    const trimmed = username.trim();

    if (!trimmed || password.length < 6) {
        return res.status(400).json({ message: 'Неверные данные' });
    }

    const c = Number(course);
    const s = Number(semester);

    if (![3, 4].includes(c)) {
        return res.status(400).json({ message: 'Некорректный курс' });
    }

    if (c === 3 && ![1, 2].includes(s)) {
        return res
            .status(400)
            .json({ message: 'Для 3 курса семестры 1 или 2' });
    }

    if (c === 4 && s !== 1) {
        return res
            .status(400)
            .json({ message: 'Для 4 курса только 1 семестр' });
    }

    const groupLabel = `${c}-${s}`;

    try {
        const hash = await bcrypt.hash(password, saltRounds);

        const result = await db.execute({
            sql: `
                INSERT INTO students (username, password, course, semester, group_label)
                VALUES (?, ?, ?, ?, ?)
            `,
            args: [trimmed, hash, c, s, groupLabel]
        });

        res.status(201).json({
            message: 'OK',
            userId: Number(result.lastInsertRowid),
            username: trimmed,
            course: c,
            semester: s,
            group: groupLabel
        });
    } catch (err) {
        res.status(400).json({ message: 'Пользователь уже существует' });
    }
}

async function handleLogin(req, res) {
    const { username, password, role } = req.body || {};

    if (role !== 'student' && role !== 'teacher') {
        return res.status(400).json({ message: 'Нет роли' });
    }

    if (typeof username !== 'string' || typeof password !== 'string') {
        return res.status(400).json({ message: 'Неверные данные' });
    }

    try {
        const client = role === 'teacher' ? teacherDb : db;
        const table = role === 'teacher' ? 'teacher' : 'students';

        const { rows } = await client.execute({
            sql: `SELECT * FROM ${table} WHERE username = ? LIMIT 1`,
            args: [username.trim()]
        });

        const row = rows[0];

        if (!row || !(await bcrypt.compare(password, row.password))) {
            return res.status(401).json({ message: 'Неверные данные' });
        }

        const oldToken = tokenOf(req);
        if (oldToken) {
            await db.execute({
                sql: 'DELETE FROM sessions WHERE token = ?',
                args: [oldToken]
            });
        }

        const token = crypto.randomBytes(32).toString('hex');

        await db.execute({
            sql: 'INSERT INTO sessions (token, user_id, role, expires) VALUES (?, ?, ?, ?)',
            args: [
                token,
                Number(row.id),
                role,
                Date.now() + SESSION_MS
            ]
        });

        res.set(
            'Set-Cookie',
            `cyber_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${secureCookie}`
        );

        const payload = {
            message: 'OK',
            role,
            userId: Number(row.id),
            username: row.username
        };

        if (role === 'student') {
            payload.course = row.course;
            payload.semester = row.semester;
            payload.group = row.group_label;
            payload.experience = await getStudentActivityXP(Number(row.id));
        }

        res.json(payload);
    } catch (err) {
        res.status(500).json({ message: 'Ошибка входа' });
    }
}

app.post('/api/register', rateLimit('register', 10, 900000), handleRegister);
app.post('/api/auth/register', rateLimit('register', 10, 900000), handleRegister);

app.post('/api/login', rateLimit('login', 15, 900000), handleLogin);
app.post('/api/auth/login', rateLimit('login', 15, 900000), handleLogin);

async function handleLogout(req, res) {
    const token = tokenOf(req);
    if (token) {
        await db.execute({
            sql: 'DELETE FROM sessions WHERE token = ?',
            args: [token]
        });
    }

    res.set(
        'Set-Cookie',
        `cyber_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secureCookie}`
    );

    res.json({ message: 'OK' });
}

app.post('/api/logout', handleLogout);
app.post('/api/auth/logout', handleLogout);

// /api/auth/me — проверка сессии
app.get('/api/auth/me', async (req, res) => {
    try {
        const token = tokenOf(req);
        if (!token) return res.status(401).json({ error: 'Нет сессии' });

        const { rows } = await db.execute({
            sql: 'SELECT user_id, role, expires FROM sessions WHERE token = ?',
            args: [token]
        });

        const session = rows[0];
        if (!session || Number(session.expires) <= Date.now()) {
            return res.status(401).json({ error: 'Сессия истекла' });
        }

        const userId = Number(session.user_id);
        const role = session.role;

        if (role === 'teacher') {
            const { rows: tRows } = await teacherDb.execute({
                sql: 'SELECT id, username FROM teacher WHERE id = ?',
                args: [userId]
            });
            if (!tRows[0]) return res.status(404).json({ error: 'Не найден' });
            return res.json({
                user: {
                    id: tRows[0].id,
                    username: tRows[0].username,
                    role: 'teacher'
                },
                role: 'teacher',
                userId: tRows[0].id,
                username: tRows[0].username
            });
        }

        const [sRes, xpRes] = await db.batch([
            {
                sql: 'SELECT id, username, course, semester, group_label FROM students WHERE id = ?',
                args: [userId]
            },
            {
                sql: `
                    SELECT
                        COALESCE((SELECT SUM(earned_xp) FROM completions WHERE student_id = ?), 0)
                      + COALESCE((SELECT SUM(xp) FROM scenario_awards WHERE student_id = ?), 0) AS xp
                `,
                args: [userId, userId]
            }
        ]);

        const sRows = sRes.rows;
        if (!sRows[0]) return res.status(404).json({ error: 'Не найден' });

        const experience = Number(xpRes.rows[0]?.xp || 0);

        return res.json({
            user: {
                id: sRows[0].id,
                username: sRows[0].username,
                role: 'student',
                course: sRows[0].course,
                semester: sRows[0].semester,
                group: sRows[0].group_label,
                experience
            },
            role: 'student',
            userId: sRows[0].id,
            username: sRows[0].username,
            course: sRows[0].course,
            semester: sRows[0].semester,
            group: sRows[0].group_label,
            experience
        });
    } catch (e) {
        res.status(500).json({ error: 'Ошибка' });
    }
});

// ========== ПРОФИЛЬ ==========
app.get('/api/profile', requireStudent, async (req, res) => {
    const { rows } = await db.execute({
        sql: `
            SELECT
                s.id,
                s.username,
                s.course,
                s.semester,
                s.group_label,
                s.registration_date,
                COALESCE(SUM(c.earned_xp), 0)
                + COALESCE((SELECT SUM(sa.xp) FROM scenario_awards sa WHERE sa.student_id = s.id), 0) AS experience
            FROM students s
            LEFT JOIN completions c ON c.student_id = s.id
            WHERE s.id = ?
            GROUP BY s.id
        `,
        args: [req.userId]
    });

    if (!rows[0]) {
        return res.status(404).json({ message: 'Не найден' });
    }

    const row = rows[0];
    res.json({
        ...row,
        group: row.group_label
    });
});

// История начислений опыта (XP) для личного кабинета студента
app.get('/api/profile/xp-history', requireStudent, async (req, res) => {
    const [compRes, awardRes] = await db.batch([
        {
            sql: `
                SELECT
                    c.activity_id,
                    c.completed_at,
                    c.earned_xp,
                    c.checked,
                    a.title,
                    a.type,
                    a.xp AS max_xp
                FROM completions c
                JOIN activities a ON a.id = c.activity_id
                WHERE c.student_id = ?
                ORDER BY c.completed_at DESC
            `,
            args: [req.userId]
        },
        {
            sql: `
                SELECT sa.scenario_id, sa.xp, sa.created_at, s.date AS scenario_date
                FROM scenario_awards sa
                JOIN scenarios s ON s.id = sa.scenario_id
                WHERE sa.student_id = ?
                ORDER BY sa.created_at DESC
            `,
            args: [req.userId]
        }
    ]);

    const items = compRes.rows.map(r => {
        const checked = Number(r.checked) || 0;
        const earnedXP = Number(r.earned_xp) || 0;
        let status;

        if (r.type === 'custom') {
            if (checked === 0) status = 'pending';
            else if (checked === 2) status = 'failed';
            else if (checked === 3) status = 'needs_revision';
            else status = 'completed';
        } else {
            status = earnedXP > 0 ? 'completed' : 'failed';
        }

        return {
            activity_id: r.activity_id,
            title: r.title,
            type: r.type,
            completed_at: r.completed_at,
            earned_xp: earnedXP,
            max_xp: Number(r.max_xp) || 0,
            checked,
            status
        };
    });

    for (const a of awardRes.rows) {
        items.push({
            activity_id: null,
            scenario_id: a.scenario_id,
            title: `Занятие ${a.scenario_date || ''}`.trim(),
            type: 'scenario',
            completed_at: a.created_at,
            earned_xp: Number(a.xp) || 0,
            max_xp: Number(a.xp) || 0,
            checked: 1,
            status: 'completed'
        });
    }

    items.sort((a, b) => String(b.completed_at || '').localeCompare(String(a.completed_at || '')));
    res.json({ items });
});

app.get('/api/teacher/profile', requireTeacher, async (req, res) => {
    const { rows } = await teacherDb.execute({
        sql: 'SELECT id, username FROM teacher WHERE id = ?',
        args: [req.userId]
    });
    res.json(rows[0]);
});

async function handleStudentPasswordChange(req, res) {
    const { currentPassword, newPassword } = req.body || {};

    if (typeof newPassword !== 'string' || newPassword.length < 6) {
        return res.status(400).json({ message: 'Короткий пароль' });
    }

    if (typeof currentPassword !== 'string') {
        return res.status(400).json({ message: 'Неверные данные' });
    }

    const { rows } = await db.execute({
        sql: 'SELECT password FROM students WHERE id = ?',
        args: [req.userId]
    });

    if (
        !rows[0] ||
        !(await bcrypt.compare(currentPassword, rows[0].password))
    ) {
        return res.status(401).json({ message: 'Неверный пароль' });
    }

    await db.execute({
        sql: 'UPDATE students SET password = ? WHERE id = ?',
        args: [
            await bcrypt.hash(newPassword, saltRounds),
            req.userId
        ]
    });

    res.json({ message: 'Пароль обновлён' });
}

app.post('/api/profile/change-password', requireStudent, handleStudentPasswordChange);
app.post('/api/profile/password', requireStudent, handleStudentPasswordChange);

async function handleTeacherPasswordChange(req, res) {
    const { currentPassword, newPassword } = req.body || {};

    if (typeof newPassword !== 'string' || newPassword.length < 6) {
        return res.status(400).json({ message: 'Короткий пароль' });
    }

    if (typeof currentPassword !== 'string') {
        return res.status(400).json({ message: 'Неверные данные' });
    }

    const { rows } = await teacherDb.execute({
        sql: 'SELECT password FROM teacher WHERE id = ?',
        args: [req.userId]
    });

    if (
        !rows[0] ||
        !(await bcrypt.compare(currentPassword, rows[0].password))
    ) {
        return res.status(401).json({ message: 'Неверный пароль' });
    }

    await teacherDb.execute({
        sql: 'UPDATE teacher SET password = ? WHERE id = ?',
        args: [
            await bcrypt.hash(newPassword, saltRounds),
            req.userId
        ]
    });

    res.json({ message: 'Пароль обновлён' });
}

app.post('/api/teacher/change-password', requireTeacher, handleTeacherPasswordChange);
app.post('/api/teacher/password', requireTeacher, handleTeacherPasswordChange);

// ========== СТУДЕНТЫ ==========
app.get('/api/teacher/students', requireTeacher, async (req, res) => {
    const { rows } = await db.execute({
        sql: `
            SELECT
                s.*,
                COALESCE(SUM(c.earned_xp), 0) AS experience
            FROM students s
            LEFT JOIN completions c ON c.student_id = s.id
            GROUP BY s.id
            ORDER BY s.course, s.semester, s.username
        `,
        args: []
    });

    res.json({ students: rows });
});

app.get('/api/teacher/stats', requireTeacher, async (req, res) => {
    const { rows } = await db.execute({
        sql: 'SELECT group_label, COUNT(*) AS count FROM students GROUP BY group_label',
        args: []
    });

    res.json({
        total: rows.reduce((s, r) => s + Number(r.count), 0),
        groups: rows
    });
});

app.delete('/api/teacher/students/:id', requireTeacher, async (req, res) => {
    const id = req.params.id;
    await db.batch([
        { sql: "DELETE FROM sessions WHERE user_id = ? AND role = 'student'", args: [id] },
        { sql: 'DELETE FROM task_photos WHERE student_id = ?', args: [id] },
        { sql: 'DELETE FROM completions WHERE student_id = ?', args: [id] },
        { sql: 'DELETE FROM question_attempts WHERE student_id = ?', args: [id] },
        { sql: 'DELETE FROM journal_entries WHERE student_id = ?', args: [id] },
        { sql: "DELETE FROM lecture_notes WHERE user_id = ? AND role = 'student'", args: [id] },
        { sql: 'DELETE FROM students WHERE id = ?', args: [id] }
    ]);

    res.json({ message: 'OK' });
});

app.post(
    '/api/teacher/students/cleanup',
    requireTeacher,
    async (req, res) => {
        const { group, confirm } = req.body || {};

        if (confirm !== 'DELETE' && confirm !== 'DELETE_ALL') {
            return res.status(400).json({ message: 'Нужно подтверждение' });
        }

        if (!group && confirm !== 'DELETE_ALL') {
            return res.status(400).json({
                message:
                    'Укажите группу или confirm: DELETE_ALL для удаления всех'
            });
        }

        if (group) {
            const [c, s] = String(group).split('-').map(Number);

            if (![3, 4].includes(c) || ![1, 2].includes(s)) {
                return res
                    .status(400)
                    .json({ message: 'Неверная группа' });
            }

            await db.batch([
                {
                    sql: 'UPDATE activities SET is_visible = 0 WHERE course = ? AND semester = ?',
                    args: [c, s]
                },
                {
                    sql: `
                        DELETE FROM sessions
                        WHERE role = 'student'
                          AND user_id IN (
                              SELECT id FROM students WHERE group_label = ?
                          )
                    `,
                    args: [group]
                },
                {
                    sql: `
                        DELETE FROM task_photos
                        WHERE student_id IN (
                            SELECT id FROM students WHERE group_label = ?
                        )
                    `,
                    args: [group]
                },
                {
                    sql: `
                        DELETE FROM completions
                        WHERE student_id IN (
                            SELECT id FROM students WHERE group_label = ?
                        )
                    `,
                    args: [group]
                },
                {
                    sql: `
                        DELETE FROM question_attempts
                        WHERE student_id IN (
                            SELECT id FROM students WHERE group_label = ?
                        )
                    `,
                    args: [group]
                },
                {
                    sql: `
                        DELETE FROM journal_entries
                        WHERE student_id IN (
                            SELECT id FROM students WHERE group_label = ?
                        )
                    `,
                    args: [group]
                },
                {
                    sql: `
                        DELETE FROM lecture_notes
                        WHERE role = 'student'
                          AND user_id IN (SELECT id FROM students WHERE group_label = ?)
                    `,
                    args: [group]
                },
                {
                    sql: 'DELETE FROM prep_plans WHERE group_label = ?',
                    args: [group]
                },
                {
                    sql: 'DELETE FROM journal_lessons WHERE group_label = ?',
                    args: [group]
                },
                {
                    sql: 'DELETE FROM scenarios WHERE group_label = ?',
                    args: [group]
                },
                {
                    sql: 'DELETE FROM students WHERE group_label = ?',
                    args: [group]
                }
            ]);
        } else {
            await db.batch([
                { sql: "DELETE FROM sessions WHERE role = 'student'", args: [] },
                { sql: 'DELETE FROM task_photos', args: [] },
                { sql: 'DELETE FROM completions', args: [] },
                { sql: 'DELETE FROM question_attempts', args: [] },
                { sql: 'DELETE FROM journal_entries', args: [] },
                { sql: 'DELETE FROM journal_lessons', args: [] },
                { sql: 'DELETE FROM scenarios', args: [] },
                { sql: 'DELETE FROM students', args: [] }
            ]);
        }

        res.json({ message: 'OK' });
    }
);

// ========== ЖУРНАЛ (даты занятий + отметки) — БЕЗ N+1 ==========
app.get('/api/teacher/journal/:group', requireTeacher, async (req, res) => {
    const group = String(req.params.group || '');
    const [c, s] = group.split('-').map(Number);
    if (![3, 4].includes(c) || ![1, 2].includes(s)) {
        return res.status(400).json({ message: 'Неверная группа' });
    }

    const [studentsRes, lessonsRes] = await db.batch([
        {
            sql: `SELECT id, username, group_label
                  FROM students
                  WHERE group_label = ?
                  ORDER BY username COLLATE NOCASE ASC`,
            args: [group]
        },
        {
            sql: `SELECT lesson_date FROM journal_lessons
                  WHERE group_label = ?
                  ORDER BY lesson_date ASC`,
            args: [group]
        }
    ]);

    const students = studentsRes.rows;
    const lessonsSet = new Set(
        lessonsRes.rows.map(r => r.lesson_date).filter(Boolean)
    );

    const studentIds = students.map(st => Number(st.id));
    let entriesAll = [];
    let xpAll = [];

    if (studentIds.length) {
        const ph = studentIds.map(() => '?').join(',');
        const [entriesRes, xpRes] = await db.batch([
            {
                sql: `SELECT id, student_id, points, type, comment, lesson_date, created_at
                      FROM journal_entries
                      WHERE student_id IN (${ph})
                      ORDER BY COALESCE(lesson_date, substr(created_at, 1, 10)) ASC, id ASC`,
                args: studentIds
            },
            {
                sql: `SELECT student_id, COALESCE(SUM(earned_xp), 0) AS xp
                      FROM completions
                      WHERE student_id IN (${ph})
                      GROUP BY student_id`,
                args: studentIds
            }
        ]);
        entriesAll = entriesRes.rows;
        xpAll = xpRes.rows;
    }

    const entriesByStudent = new Map();
    for (const e of entriesAll) {
        const sid = Number(e.student_id);
        if (!entriesByStudent.has(sid)) entriesByStudent.set(sid, []);
        entriesByStudent.get(sid).push(e);
        const d = e.lesson_date || (e.created_at ? String(e.created_at).slice(0, 10) : null);
        if (d) lessonsSet.add(d);
    }

    const xpByStudent = new Map();
    for (const x of xpAll) {
        xpByStudent.set(Number(x.student_id), Number(x.xp || 0));
    }

    const result = students.map(st => {
        const entries = entriesByStudent.get(Number(st.id)) || [];
        const journalPoints = entries.reduce((sum, e) => sum + Number(e.points || 0), 0);
        const activityXP = xpByStudent.get(Number(st.id)) || 0;
        const effectivePoints = calcEffectivePoints(journalPoints);
        const grade = calcGrade(effectivePoints);

        return {
            id: st.id,
            username: st.username,
            total_points: journalPoints,
            activity_xp: activityXP,
            effective_points: effectivePoints,
            grade,
            entries
        };
    });

    const lessons = Array.from(lessonsSet).sort();

    res.json({ group, lessons, students: result });
});

// Массовое добавление дат занятий
app.post('/api/teacher/journal/lessons', requireTeacher, async (req, res) => {
    const { group, dates } = req.body || {};

    if (!group || !Array.isArray(dates) || !dates.length) {
        return res.status(400).json({ message: 'Неверные данные' });
    }

    const [c, s] = String(group).split('-').map(Number);
    if (![3, 4].includes(c) || ![1, 2].includes(s)) {
        return res.status(400).json({ message: 'Неверная группа' });
    }

    const validDates = dates
        .map(d => String(d).trim())
        .filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d));

    if (validDates.length) {
        await db.batch(
            validDates.map(d => ({
                sql: 'INSERT OR IGNORE INTO journal_lessons (group_label, lesson_date) VALUES (?, ?)',
                args: [group, d]
            }))
        );
    }

    res.json({ message: 'OK', added: validDates.length });
});

// Удаление колонки-даты вместе со всеми отметками за этот день
app.delete(
    '/api/teacher/journal/lessons/:group/:date',
    requireTeacher,
    async (req, res) => {
        const group = String(req.params.group || '');
        const date = String(req.params.date || '');

        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
            return res.status(400).json({ message: 'Неверная дата' });
        }

        await db.batch([
            {
                sql: 'DELETE FROM journal_lessons WHERE group_label = ? AND lesson_date = ?',
                args: [group, date]
            },
            {
                sql: `
                    DELETE FROM journal_entries
                    WHERE lesson_date = ?
                      AND student_id IN (SELECT id FROM students WHERE group_label = ?)
                `,
                args: [date, group]
            }
        ]);

        res.json({ message: 'OK' });
    }
);

// Поставить отметку (или «н») студенту за конкретную дату занятия.
// Несколько записей на один день разрешены — просто добавляем новую.
app.post('/api/teacher/journal', requireTeacher, async (req, res) => {
    const { studentId, points, comment, type, lesson_date } = req.body || {};

    if (!studentId) {
        return res.status(400).json({ message: 'Неверные данные' });
    }

    const entryType =
        type === 'visit' ? 'visit'
        : type === 'absent' ? 'absent'
        : 'activity';

    let p;
    if (entryType === 'absent') {
        p = 0;
    } else {
        p = Number(points);
        if (!Number.isFinite(p) || p === 0) {
            return res
                .status(400)
                .json({ message: 'Баллы должны быть числом ≠ 0' });
        }
    }

    const dateStr =
        lesson_date && /^\d{4}-\d{2}-\d{2}$/.test(String(lesson_date))
            ? String(lesson_date)
            : null;

    if (dateStr) {
        const { rows: stuRows } = await db.execute({
            sql: 'SELECT group_label FROM students WHERE id = ?',
            args: [Number(studentId)]
        });
        if (stuRows[0]) {
            await db.execute({
                sql: 'INSERT OR IGNORE INTO journal_lessons (group_label, lesson_date) VALUES (?, ?)',
                args: [stuRows[0].group_label, dateStr]
            });
        }
    }

    await db.execute({
        sql: `
            INSERT INTO journal_entries (student_id, points, type, comment, lesson_date)
            VALUES (?, ?, ?, ?, ?)
        `,
        args: [
            Number(studentId),
            p,
            entryType,
            comment ? String(comment).trim() : null,
            dateStr
        ]
    });

    res.json({ message: 'OK' });
});

app.delete('/api/teacher/journal/:id', requireTeacher, async (req, res) => {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ message: 'Неверный ID' });

    await db.execute({
        sql: 'DELETE FROM journal_entries WHERE id = ?',
        args: [id]
    });

    res.json({ message: 'OK' });
});

// Журнал для студента (в его профиле)
app.get('/api/profile/journal', requireStudent, async (req, res) => {
    const [entriesRes, compRes] = await db.batch([
        {
            sql: `SELECT id, points, type, comment, lesson_date, created_at
                  FROM journal_entries
                  WHERE student_id = ?
                  ORDER BY COALESCE(lesson_date, substr(created_at, 1, 10)) DESC, id DESC`,
            args: [req.userId]
        },
        {
            sql: `
                SELECT
                    COALESCE((SELECT SUM(earned_xp) FROM completions WHERE student_id = ?), 0)
                  + COALESCE((SELECT SUM(xp) FROM scenario_awards WHERE student_id = ?), 0) AS xp
            `,
            args: [req.userId, req.userId]
        }
    ]);

    const entries = entriesRes.rows;
    const activityTotal = Number(compRes.rows[0]?.xp || 0);
    const journalTotal = entries.reduce(
        (sum, e) => sum + Number(e.points || 0),
        0
    );

    const effectivePoints = calcEffectivePoints(journalTotal);
    const grade = calcGrade(effectivePoints);
    const linkedXP = calcLinkedXP(activityTotal);

    res.json({
        total_points: journalTotal,
        grade,
        entries,
        journal_total: journalTotal,
        activity_total: activityTotal,
        effective_points: effectivePoints,
        linked_xp: linkedXP
    });
});

// Активность студента: журнал + все решённые задачи (для преподавателя) — 1 BATCH
app.get('/api/teacher/students/:id/activity', requireTeacher, async (req, res) => {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ message: 'Неверный ID' });

    const [stuRes, entriesRes, compRes, photosRes] = await db.batch([
        {
            sql: 'SELECT id, username, group_label FROM students WHERE id = ?',
            args: [id]
        },
        {
            sql: `SELECT id, points, type, comment, lesson_date, created_at
                  FROM journal_entries
                  WHERE student_id = ?
                  ORDER BY COALESCE(lesson_date, substr(created_at, 1, 10)) DESC, id DESC`,
            args: [id]
        },
        {
            sql: `
                SELECT c.activity_id, c.completed_at, c.earned_xp, c.checked,
                       c.answer_text, c.explanation,
                       c.revision_criterion, c.revision_comment,
                       a.title, a.type
                FROM completions c
                JOIN activities a ON a.id = c.activity_id
                WHERE c.student_id = ?
                ORDER BY c.completed_at DESC
            `,
            args: [id]
        },
        {
            sql: `SELECT id, activity_id, photo_data, photo_name
                  FROM task_photos
                  WHERE student_id = ?`,
            args: [id]
        }
    ]);

    if (!stuRes.rows[0]) return res.status(404).json({ message: 'Не найден' });

    const student = stuRes.rows[0];
    const entries = entriesRes.rows;
    const compRows = compRes.rows;

    const photosByActivity = new Map();
    for (const p of photosRes.rows) {
        const aid = Number(p.activity_id);
        if (!photosByActivity.has(aid)) photosByActivity.set(aid, []);
        photosByActivity.get(aid).push(p);
    }

    const journalTotal = entries.reduce(
        (sum, e) => sum + Number(e.points || 0),
        0
    );
    const activityTotal = compRows.reduce(
        (sum, c) => sum + Number(c.earned_xp || 0),
        0
    );
    const effectivePoints = calcEffectivePoints(journalTotal);
    const grade = calcGrade(effectivePoints);

    const completions = compRows.map(c => ({
        activity_id: c.activity_id,
        title: c.title,
        type: c.type,
        completed_at: c.completed_at,
        earned_xp: c.earned_xp,
        checked: c.checked,
        answer_text: c.answer_text || null,
        explanation: c.explanation || null,
        revision_criterion: c.revision_criterion || null,
        revision_comment: c.revision_comment || null,
        photos: photosByActivity.get(Number(c.activity_id)) || []
    }));

    res.json({
        student,
        journal: {
            total_points: journalTotal,
            grade,
            entries,
            journal_total: journalTotal,
            activity_total: activityTotal,
            effective_points: effectivePoints
        },
        completions
    });
});

// ========== ЛЕКЦИИ ==========
app.get(
    '/api/lectures',
    requireAuth(['student', 'teacher']),
    async (req, res) => {
        const { course, semester } = req.query;

        let sql = `
            SELECT
                id, course, semester, title, content,
                file_name, file_type, is_visible,
                CASE WHEN file_name IS NOT NULL AND file_name != '' THEN 1 ELSE 0 END AS has_file,
                CASE WHEN preset_key IS NOT NULL AND preset_key != '' THEN 1 ELSE 0 END AS is_preset
            FROM lectures
        `;

        const args = [];
        const conditions = [];

        if (course && semester) {
            conditions.push('course = ? AND semester = ?');
            args.push(Number(course), Number(semester));
        }

        if (req.userRole === 'student') {
            conditions.push('is_visible = 1');
        }

        if (conditions.length) {
            sql += ' WHERE ' + conditions.join(' AND ');
        }

        sql += `
            ORDER BY
                CASE WHEN CAST(title AS INTEGER) = 0 THEN 1 ELSE 0 END,
                CAST(title AS INTEGER) ASC,
                title COLLATE NOCASE ASC
        `;

        const { rows } = await db.execute({ sql, args });
        res.json(rows);
    }
);

function listLectureFiles(req, res) {
    res.json(listFilesInDir(LECTURES_DIR));
}

app.get('/api/teacher/lectures/files', requireTeacher, listLectureFiles);
app.get('/api/teacher/files/lectures', requireTeacher, listLectureFiles);

app.get(
    '/api/lectures/:id',
    requireAuth(['student', 'teacher']),
    async (req, res) => {
        const { rows } = await db.execute({
            sql: 'SELECT * FROM lectures WHERE id = ?',
            args: [Number(req.params.id)]
        });

        if (!rows[0]) {
            return res.status(404).json({ message: 'Не найдено' });
        }

        if (req.userRole === 'student') {
            const meta = await getStudentMeta(req.userId);

            if (
                !meta ||
                Number(rows[0].course) !== Number(meta.course) ||
                Number(rows[0].semester) !== Number(meta.semester) ||
                !rows[0].is_visible
            ) {
                return res.status(404).json({ message: 'Не найдено' });
            }
        }

        res.json(rows[0]);
    }
);

app.post('/api/teacher/lectures', requireTeacher, async (req, res) => {
    const body = req.body || {};
    const { groups, title, content } = body;
    let fileName = body.fileName ?? body.file_name ?? null;
    const fileData = body.fileData ?? body.file_data ?? null;

    if (!title || !String(title).trim()) {
        return res.status(400).json({ message: 'Название обязательно' });
    }

   if (fileData) {
        fileName = await saveBase64ToDir(LECTURES_DIR, fileName || 'lecture', fileData);
    }

    if ((!content || !String(content).trim()) && !fileName) {
        return res
            .status(400)
            .json({ message: 'Добавьте текст лекции или выберите файл' });
    }

    if (fileName && !fs.existsSync(path.join(LECTURES_DIR, fileName))) {
        return res
            .status(400)
            .json({ message: 'Файл не найден в папке lectures' });
    }

    const groupList = Array.isArray(groups) ? groups : [];
    if (!groupList.length) {
        return res
            .status(400)
            .json({ message: 'Выберите хотя бы одну группу' });
    }

    const parsed = [];

    for (const g of groupList) {
        const [c, s] = String(g).split('-').map(Number);

        if (![3, 4].includes(c) || ![1, 2].includes(s)) {
            return res
                .status(400)
                .json({ message: `Неверная группа: ${g}` });
        }

        if (c === 4 && s !== 1) {
            return res
                .status(400)
                .json({ message: 'Для 4 курса только 1 семестр' });
        }

        parsed.push([c, s]);
    }
  // 🔧 Оптимизация: параллельно, возвращаем созданные объекты клиенту
    const createdLectures = await Promise.all(parsed.map(async ([c, s]) => {
        const result = await db.execute({
            sql: `
                INSERT INTO lectures
                    (course, semester, title, content, file_name, file_type, is_visible)
                VALUES (?, ?, ?, ?, ?, ?, 1)
            `,
            args: [
                c,
                s,
                String(title).trim(),
                content || '',
                fileName || null,
                fileName ? guessMimeType(fileName) : null
            ]
        });
        const id = Number(result.lastInsertRowid);
        return {
            id,
            course: c,
            semester: s,
            title: String(title).trim(),
            content: content || '',
            file_name: fileName || null,
            file_type: fileName ? guessMimeType(fileName) : null,
            is_visible: 1,
            has_file: fileName ? 1 : 0,
            is_preset: 0
        };
    }));

    res.json({ message: 'OK', file_name: fileName, lectures: createdLectures });
});

app.put('/api/teacher/lectures/:id', requireTeacher, async (req, res) => {
    const id = Number(req.params.id);
    const body = req.body || {};
    const { course, semester, title, content } = body;
    let fileName = body.fileName ?? body.file_name ?? null;
    const fileData = body.fileData ?? body.file_data ?? null;

    if (!id) {
        return res.status(400).json({ message: 'Неверный ID' });
    }

    const { rows: presetRows } = await db.execute({
        sql: 'SELECT preset_key FROM lectures WHERE id = ?',
        args: [id]
    });
    if (presetRows[0] && presetRows[0].preset_key) {
        return res
            .status(403)
            .json({ message: 'Лекция задана в presets.js — редактировать нельзя' });
    }

    if (!title || !String(title).trim()) {
        return res.status(400).json({ message: 'Название обязательно' });
    }

        if (fileData) {
        fileName = await saveBase64ToDir(LECTURES_DIR, fileName || 'lecture', fileData);
    }

    if ((!content || !String(content).trim()) && !fileName) {
        return res
            .status(400)
            .json({ message: 'Добавьте текст лекции или выберите файл' });
    }

    if (fileName && !fs.existsSync(path.join(LECTURES_DIR, fileName))) {
        return res
            .status(400)
            .json({ message: 'Файл не найден в папке lectures' });
    }

    await db.execute({
        sql: `
            UPDATE lectures
            SET course = ?, semester = ?, title = ?,
                content = ?, file_name = ?, file_type = ?
            WHERE id = ?
        `,
        args: [
            Number(course),
            Number(semester),
            String(title).trim(),
            content || '',
            fileName || null,
            fileName ? guessMimeType(fileName) : null,
            id
        ]
    });

    res.json({ message: 'OK', file_name: fileName });
});

app.patch(
    '/api/teacher/lectures/:id/visibility',
    requireTeacher,
    async (req, res) => {
        const id = Number(req.params.id);
        const { is_visible } = req.body;

        if (!id || is_visible === undefined) {
            return res.status(400).json({ message: 'Неверные данные' });
        }

        await db.execute({
            sql: 'UPDATE lectures SET is_visible = ? WHERE id = ?',
            args: [Number(is_visible) ? 1 : 0, id]
        });

        res.json({ message: 'OK' });
    }
);

app.delete('/api/teacher/lectures/:id', requireTeacher, async (req, res) => {
    const id = Number(req.params.id);

    if (!id) {
        return res.status(400).json({ message: 'Неверный ID' });
    }

    const { rows: presetRows } = await db.execute({
        sql: 'SELECT preset_key FROM lectures WHERE id = ?',
        args: [id]
    });
    if (presetRows[0] && presetRows[0].preset_key) {
        return res
            .status(403)
            .json({ message: 'Лекция задана в presets.js — удалить нельзя' });
    }

    await db.execute({
        sql: 'DELETE FROM lectures WHERE id = ?',
        args: [id]
    });

    res.json({ message: 'OK' });
});

// ========== ЗАМЕТКИ К ЛЕКЦИЯМ ==========
app.get('/api/lectures/:id/notes', requireAuth(['student', 'teacher']), async (req, res) => {
    const lectureId = Number(req.params.id);
    if (!lectureId) return res.status(400).json({ message: 'Неверный ID' });
    const { rows } = await db.execute({
        sql: `SELECT id, lecture_id, page, kind, text, created_at, updated_at
              FROM lecture_notes
              WHERE lecture_id = ? AND user_id = ? AND role = ?
              ORDER BY created_at DESC, id DESC`,
        args: [lectureId, req.userId, req.userRole]
    });
    res.json({ notes: rows });
});

app.post('/api/lectures/:id/notes', requireAuth(['student', 'teacher']), async (req, res) => {
    const lectureId = Number(req.params.id);
    const { text, page, kind } = req.body || {};
    if (!lectureId || !text || !String(text).trim()) {
        return res.status(400).json({ message: 'Введите текст заметки' });
    }
    const result = await db.execute({
        sql: `INSERT INTO lecture_notes (user_id, role, lecture_id, page, kind, text)
              VALUES (?, ?, ?, ?, ?, ?)`,
        args: [
            req.userId,
            req.userRole,
            lectureId,
            page ? Number(page) : null,
            kind === 'question' ? 'question' : 'note',
            String(text).trim()
        ]
    });
    res.json({ message: 'OK', id: Number(result.lastInsertRowid) });
});

app.delete('/api/lecture-notes/:id', requireAuth(['student', 'teacher']), async (req, res) => {
    const id = Number(req.params.id);
    await db.execute({
        sql: 'DELETE FROM lecture_notes WHERE id = ? AND user_id = ? AND role = ?',
        args: [id, req.userId, req.userRole]
    });
    res.json({ message: 'OK' });
});

app.get('/api/lecture-notes', requireAuth(['student', 'teacher']), async (req, res) => {
    const { rows } = await db.execute({
        sql: `SELECT n.id, n.lecture_id, n.page, n.kind, n.text, n.created_at,
                     l.title AS lecture_title
              FROM lecture_notes n
              LEFT JOIN lectures l ON l.id = n.lecture_id
              WHERE n.user_id = ? AND n.role = ?
              ORDER BY n.created_at DESC`,
        args: [req.userId, req.userRole]
    });
    res.json({ notes: rows });
});

// ========== ПЛАН ПОДГОТОВКИ К СЛЕДУЮЩЕЙ ПАРЕ ==========
app.get('/api/teacher/prep-plan/:group', requireTeacher, async (req, res) => {
    const group = normalizeGroup(req.params.group);
    const { rows } = await db.execute({
        sql: 'SELECT * FROM prep_plans WHERE group_label = ?',
        args: [group]
    });
    if (!rows[0]) return res.json({ plan: null });
    let steps = [];
    try { steps = JSON.parse(rows[0].steps_json || '[]'); } catch (e) {}
    res.json({
        plan: {
            group: rows[0].group_label,
            title: rows[0].title || '',
            date: rows[0].date || '',
            steps
        }
    });
});

app.post('/api/teacher/prep-plan', requireTeacher, async (req, res) => {
    const { group: rawGroup, title, date, steps } = req.body || {};
    const group = normalizeGroup(rawGroup);
    if (!group) return res.status(400).json({ message: 'Неверная группа' });
    const [c, s] = group.split('-').map(Number);
    if (![3, 4].includes(c) || ![1, 2].includes(s)) {
        return res.status(400).json({ message: 'Неверная группа' });
    }

    const cleanSteps = Array.isArray(steps)
        ? steps.slice(0, 3).map(st => ({
              type: st.type || 'custom',
              lecture_id: st.lecture_id ? Number(st.lecture_id) : null,
              activity_id: st.activity_id ? Number(st.activity_id) : null,
              title: String(st.title || '').trim(),
              time: String(st.time || '').trim(),
              action: String(st.action || 'Открыть').trim()
          }))
        : [];

    try {
        await db.execute({
            sql: `
                INSERT INTO prep_plans (group_label, title, date, steps_json, updated_at)
                VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
                ON CONFLICT(group_label) DO UPDATE SET
                    title = excluded.title,
                    date = excluded.date,
                    steps_json = excluded.steps_json,
                    updated_at = CURRENT_TIMESTAMP
            `,
            args: [
                String(group),
                String(title || 'Подготовка к следующей паре').trim(),
                date ? String(date) : null,
                JSON.stringify(cleanSteps)
            ]
        });
    } catch (err) {
        console.error('prep-plan save error:', err);
        return res.status(500).json({ message: 'Ошибка сохранения плана: ' + (err.message || 'unknown') });
    }
    res.json({ message: 'OK' });
});

app.get('/api/student/prep-plan', requireStudent, async (req, res) => {
    const meta = await getStudentMeta(req.userId);
    if (!meta) return res.json({ plan: null });
    const { rows } = await db.execute({
        sql: 'SELECT * FROM prep_plans WHERE group_label = ?',
        args: [meta.group_label]
    });
    if (!rows[0]) return res.json({ plan: null });
    let steps = [];
    try { steps = JSON.parse(rows[0].steps_json || '[]'); } catch (e) {}
    res.json({
        plan: {
            title: rows[0].title || 'Подготовка к следующей паре',
            date: rows[0].date || '',
            steps
        }
    });
});

// ========== СЦЕНАРИЙ ЗАНЯТИЯ (QR) ==========
app.get('/scenario/:id', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/api/scenario/:id', async (req, res) => {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ message: 'Неверный ID' });
    const { rows } = await db.execute({ sql: 'SELECT * FROM scenarios WHERE id = ?', args: [id] });
    if (!rows[0]) return res.status(404).json({ message: 'Сценарий не найден' });
    const sc = rows[0];
    const out = {
        id: sc.id, group_label: sc.group_label, date: sc.date, deadline: sc.deadline,
        xp: Number(sc.xp) || 0,
        lecture: null, test: null, task: null
    };
    if (sc.lecture_id) {
        const lr = await db.execute({ sql: 'SELECT id, title, file_name FROM lectures WHERE id = ?', args: [sc.lecture_id] });
        if (lr.rows[0]) out.lecture = lr.rows[0];
    }
    if (sc.test_id) {
        const ar = await db.execute({ sql: 'SELECT id, title, type, xp FROM activities WHERE id = ?', args: [sc.test_id] });
        if (ar.rows[0]) out.test = ar.rows[0];
    }
    if (sc.task_id) {
        const ar = await db.execute({ sql: 'SELECT id, title, type, xp FROM activities WHERE id = ?', args: [sc.task_id] });
        if (ar.rows[0]) out.task = ar.rows[0];
    }

    // Прогресс студента, если авторизован
    let progress = null;
    const token = tokenOf(req);
    if (token) {
        const { rows: sess } = await db.execute({
            sql: 'SELECT user_id, role, expires FROM sessions WHERE token = ?', args: [token]
        });
        if (sess[0] && sess[0].role === 'student' && Number(sess[0].expires) > Date.now()) {
            const userId = Number(sess[0].user_id);
            const { rows: acc } = await db.execute({
                sql: 'SELECT * FROM scenario_acceptances WHERE scenario_id = ? AND student_id = ?',
                args: [id, userId]
            });
            const accepted = acc.length > 0;
            const lectureOpened = !!(acc[0] && acc[0].lecture_opened_at);

            let testDone = false;
            if (sc.test_id) {
                const { rows: tc } = await db.execute({
                    sql: 'SELECT checked FROM completions WHERE student_id = ? AND activity_id = ?',
                    args: [userId, sc.test_id]
                });
                testDone = !!(tc[0] && Number(tc[0].checked) === 1);
            }
            let taskDone = false;
            if (sc.task_id) {
                const { rows: tc } = await db.execute({
                    sql: 'SELECT checked FROM completions WHERE student_id = ? AND activity_id = ?',
                    args: [userId, sc.task_id]
                });
                taskDone = tc.length > 0; // любая отправка считается
            }

            const allDone = accepted &&
                (!sc.lecture_id || lectureOpened) &&
                (!sc.test_id || testDone) &&
                (!sc.task_id || taskDone);

            if (allDone) {
                await checkAndAwardScenario(id, userId);
            }

            progress = {
                accepted,
                accepted_at: acc[0]?.accepted_at || null,
                lecture_opened: lectureOpened,
                lecture_opened_at: acc[0]?.lecture_opened_at || null,
                test_done: testDone,
                task_done: taskDone,
                completed: allDone
            };
        }
    }

    res.json({ scenario: out, progress });
});

// ========== АКТИВНОСТИ ==========
app.get(
    '/api/activities',
    requireAuth(['student', 'teacher']),
    async (req, res) => {
        const { course, semester } = req.query;

        let sql = `
            SELECT
                a.id, a.course, a.semester, a.type, a.title,
                a.description, a.xp, a.file_name, a.file_type,
                a.is_visible, a.is_deleted, a.time_limit,
                a.correct_answer,
                CASE WHEN c.student_id IS NOT NULL THEN 1 ELSE 0 END AS completed,
                c.checked AS comp_checked,
                CASE
                    WHEN c.student_id IS NULL THEN NULL
                    WHEN a.type = 'custom' AND COALESCE(c.checked, 0) = 0 THEN 'pending'
                    WHEN a.type = 'custom' AND c.checked = 2 THEN 'failed'
                    WHEN a.type = 'custom' AND c.checked = 3 THEN 'needs_revision'
                    ELSE 'completed'
                END AS status,
                CASE WHEN a.preset_key IS NOT NULL AND a.preset_key != '' THEN 1 ELSE 0 END AS is_preset
            FROM activities a
            LEFT JOIN completions c
                ON a.id = c.activity_id AND c.student_id = ?
        `;

        const args = [req.userId || 0];
        const conditions = [];

        if (course && semester) {
            conditions.push('a.course = ? AND a.semester = ?');
            args.push(Number(course), Number(semester));
        }

        if (req.userRole === 'student') {
            conditions.push('a.is_visible = 1', 'a.is_deleted = 0');
        } else if (req.userRole === 'teacher') {
            conditions.push('a.is_deleted = 0');
        }

        if (conditions.length) {
            sql += ' WHERE ' + conditions.join(' AND ');
        }

        sql += `
            ORDER BY
                CASE WHEN CAST(a.title AS INTEGER) = 0 THEN 1 ELSE 0 END,
                CAST(a.title AS INTEGER) ASC,
                a.title COLLATE NOCASE ASC
        `;

        const { rows } = await db.execute({ sql, args });
        let result = rows;

        if (req.userRole === 'student') {
            const meta = await getStudentMeta(req.userId);

            if (!meta || meta.group_label !== CIPHER_GROUP) {
                result = rows.filter(a => a.type !== 'cipher');
            }

            result = result.map(a => {
                const { correct_answer, ...rest } = a;
                return rest;
            });
        } else if (req.userRole === 'teacher') {
            const quizIds = result
                .filter(a => a.type === 'test' || a.type === 'quiz')
                .map(a => Number(a.id));

            if (quizIds.length) {
                const ph = quizIds.map(() => '?').join(',');
                const { rows: qRows } = await db.execute({
                    sql: `
                        SELECT
                            id, activity_id, question_text, options_json,
                            correct_option, question_type, correct_text
                        FROM activity_questions
                        WHERE activity_id IN (${ph})
                        ORDER BY id ASC
                    `,
                    args: quizIds
                });

                const qMap = new Map();
                for (const q of qRows) {
                    const aid = Number(q.activity_id);
                    if (!qMap.has(aid)) qMap.set(aid, []);
                    qMap.get(aid).push({
                        id: q.id,
                        question_text: q.question_text,
                        options: JSON.parse(q.options_json || '[]'),
                        correct_option: q.correct_option,
                        question_type: q.question_type || 'choice',
                        correct_text: q.correct_text || ''
                    });
                }

                for (const a of result) {
                    if (a.type === 'test' || a.type === 'quiz') {
                        a.questions = qMap.get(Number(a.id)) || [];
                    }
                }
            }
        }

        res.json(result);
    }
);

function listTaskFiles(req, res) {
    res.json(listFilesInDir(TASKS_DIR));
}

app.get('/api/teacher/tasks/files', requireTeacher, listTaskFiles);
app.get('/api/teacher/files/tasks', requireTeacher, listTaskFiles);

// 🔧 ФИКС (III.C + П.12): возвращаем status = needs_revision + revision объект
app.get('/api/activities/:id', requireStudent, async (req, res) => {
    const act = await getActivityForStudent(
        req.userId,
        Number(req.params.id)
    );

    if (!act) {
        return res.status(404).json({ message: 'Не найдено' });
    }

    const { rows: comp } = await db.execute({
        sql: `SELECT checked, earned_xp, answer_text, explanation, completed_at,
                     first_submitted_at, updated_at,
                     revision_criterion, revision_comment
              FROM completions
              WHERE student_id = ? AND activity_id = ?`,
        args: [req.userId, act.id]
    });

    const completion = comp[0] || null;
    const compChecked = completion ? Number(completion.checked) || 0 : null;

    let status = null;
    if (completion) {
        if (act.type === 'custom') {
            if (compChecked === 0) status = 'pending';
            else if (compChecked === 2) status = 'failed';
            else if (compChecked === 3) status = 'needs_revision';
            else status = 'completed';
        } else {
            status = 'completed';
        }
    }

    let editableUntil = null;
    let canEdit = false;
    if (completion && act.type === 'custom' && compChecked === 0) {
        const base = parseSqlTs(completion.first_submitted_at || completion.completed_at);
        if (base) {
            const until = base.getTime() + 30 * 60 * 1000;
            editableUntil = new Date(until).toISOString();
            canEdit = Date.now() < until;
        }
    }

    let questions = [];

    if (act.type === 'test' || act.type === 'quiz') {
        const { rows: qRows } = await db.execute({
            sql: `
                SELECT
                    id,
                    question_text,
                    options_json,
                    question_type
                FROM activity_questions
                WHERE activity_id = ?
                ORDER BY id ASC
            `,
            args: [act.id]
        });

        questions = qRows.map(r => {
            const opts = JSON.parse(r.options_json || '[]');
            const qType = r.question_type || 'choice';
            let outOpts = opts;

            if (qType === 'choice' && opts.length > 1) {
                const order = shuffledIndices(
                    opts.length,
                    optionsSeed(r.id, req.userId)
                );
                outOpts = order.map(i => opts[i]);
            }

            return {
                id: r.id,
                text: r.question_text,
                options: outOpts,
                question_type: qType
            };
        });

        questions = shuffleArray(questions);
    }

    const { correct_answer, ...actRest } = act;

    // 🔧 III.C: объект revision для удобства фронта
    const revisionCriterion = completion ? (completion.revision_criterion || null) : null;
    const revisionComment = completion ? (completion.revision_comment || null) : null;

    res.json({
        ...actRest,
        completed: comp.length > 0,
        status,
        checked: completion ? compChecked : null,
        earned_xp: completion ? Number(completion.earned_xp) || 0 : 0,
        answer_text: completion ? (completion.answer_text || null) : null,
        explanation: completion ? (completion.explanation || null) : null,
        first_submitted_at: completion ? (completion.first_submitted_at || completion.completed_at || null) : null,
        updated_at: completion ? (completion.updated_at || null) : null,
        editable_until: editableUntil,
        can_edit: canEdit,
        revision_criterion: revisionCriterion,
        revision_comment: revisionComment,
        revision: (revisionCriterion || revisionComment)
            ? { criterion: revisionCriterion || '', comment: revisionComment || '' }
            : null,
        questions
    });
});

app.post('/api/activities/:id/complete', requireStudent, async (req, res) => {
    const act = await getActivityForStudent(
        req.userId,
        Number(req.params.id)
    );

    if (!act) {
        return res.status(404).json({ message: 'Не найдено' });
    }

    const { rows } = await db.execute({
        sql: 'SELECT checked, earned_xp, first_submitted_at, completed_at FROM completions WHERE student_id = ? AND activity_id = ?',
        args: [req.userId, act.id]
    });

    const alreadyDone = rows.length > 0;
    const existingChecked = alreadyDone ? Number(rows[0].checked) || 0 : 0;
    const groupLabel = `${act.course}-${act.semester}`;

    // ---------- CUSTOM: отправка на проверку преподавателю ----------
    if (act.type === 'custom') {
        const { answer, explanation } = req.body || {};

        if (!answer || !String(answer).trim()) {
            return res.status(400).json({ message: 'Введите ответ' });
        }
        if (!act.correct_answer) {
            return res.status(400).json({ message: 'Не задан правильный ответ' });
        }

        const isAnswerCorrect =
            String(answer).trim().toLowerCase() ===
            String(act.correct_answer).trim().toLowerCase();
        if (!isAnswerCorrect) {
            return res.status(400).json({ message: 'Неверный ответ' });
        }

        const explanationText = explanation ? String(explanation).trim() : '';

        if (alreadyDone) {
            if (existingChecked === 1) {
                await checkScenariosForActivity(req.userId, act.id, groupLabel);
                return res.json({ message: 'OK', already: true, status: 'completed' });
            }

            // 🔧 Редактирование pending в течение 30 минут с первого отправления
            if (existingChecked === 0) {
                const firstTs = parseSqlTs(rows[0].first_submitted_at || rows[0].completed_at);
                if (!firstTs || Date.now() > firstTs.getTime() + 30 * 60 * 1000) {
                    return res.status(403).json({
                        message: 'Время на редактирование истекло (30 минут)'
                    });
                }
                await db.execute({
                    sql: `UPDATE completions
                          SET answer_text = ?, explanation = ?,
                              updated_at = CURRENT_TIMESTAMP
                          WHERE student_id = ? AND activity_id = ?`,
                    args: [String(answer).trim(), explanationText || null, req.userId, act.id]
                });
                await checkScenariosForActivity(req.userId, act.id, groupLabel);
                return res.json({ message: 'OK', pending: true, status: 'pending', updated: true });
            }

            // checked 2 или 3 — новая попытка
            await db.execute({
                sql: `UPDATE completions
                      SET checked = 0, earned_xp = 0,
                          answer_text = ?, explanation = ?,
                          revision_criterion = NULL, revision_comment = NULL,
                          first_submitted_at = CURRENT_TIMESTAMP,
                          updated_at = CURRENT_TIMESTAMP
                      WHERE student_id = ? AND activity_id = ?`,
                args: [String(answer).trim(), explanationText || null, req.userId, act.id]
            });
            await checkScenariosForActivity(req.userId, act.id, groupLabel);
            return res.json({ message: 'OK', pending: true, status: 'pending' });
        }

        const insRes = await db.execute({
            sql: `INSERT OR IGNORE INTO completions
                  (student_id, activity_id, earned_xp, checked, answer_text, explanation,
                   first_submitted_at, updated_at)
                  VALUES (?, ?, 0, 0, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
            args: [req.userId, act.id, String(answer).trim(), explanationText || null]
        });

        if (Number(insRes.rowsAffected) === 0) {
            const { rows: r2 } = await db.execute({
                sql: 'SELECT checked FROM completions WHERE student_id = ? AND activity_id = ?',
                args: [req.userId, act.id]
            });
            const curChecked = r2[0] ? Number(r2[0].checked) || 0 : 0;
            if (curChecked === 1) {
                await checkScenariosForActivity(req.userId, act.id, groupLabel);
                return res.json({ message: 'OK', already: true, status: 'completed' });
            }
            await checkScenariosForActivity(req.userId, act.id, groupLabel);
            return res.json({ message: 'OK', already: true, status: 'pending' });
        }

        await checkScenariosForActivity(req.userId, act.id, groupLabel);
        return res.json({ message: 'OK', pending: true, status: 'pending' });
    }

    // ---------- ТЕСТЫ / КВИЗЫ ----------
    if (act.type === 'test' || act.type === 'quiz') {
        const { answers, elapsed } = req.body;

        if (!Array.isArray(answers)) {
            return res.status(400).json({ message: 'Нет ответов' });
        }

        if (
            act.type === 'quiz' &&
            act.time_limit &&
            elapsed &&
            Number(elapsed) > Number(act.time_limit)
        ) {
            return res.status(400).json({ message: 'Время вышло' });
        }

        const { rows: qRows } = await db.execute({
            sql: `
                SELECT
                    id,
                    correct_option,
                    question_type,
                    correct_text,
                    options_json
                FROM activity_questions
                WHERE activity_id = ?
            `,
            args: [act.id]
        });

        if (qRows.length === 0) {
            return res.status(400).json({ message: 'В тесте нет вопросов' });
        }

        let correctCount = 0;
        const details = [];
        const attemptRecords = [];

        // 🔧 III.B: заранее определяем номер попытки (MAX + 1)
        let nextAttemptNumber = 1;
        try {
            const { rows: maxRows } = await db.execute({
                sql: 'SELECT COALESCE(MAX(attempt_number), 0) AS mx FROM question_attempts WHERE student_id = ? AND activity_id = ?',
                args: [req.userId, act.id]
            });
            nextAttemptNumber = Number(maxRows[0]?.mx || 0) + 1;
        } catch (e) {
            nextAttemptNumber = 1;
        }

        for (const q of qRows) {
            const ans = answers.find(a => Number(a.id) === Number(q.id));
            const qType = q.question_type || 'choice';

            let isCorrect = false;
            let correctAnswerValue = null;
            let userAnswerValue = ans ? ans.answer : null;

            // Для сохранения в question_attempts (нормализованные значения)
            let chosenOption = null;
            let chosenText = null;

            if (qType === 'text') {
                const userText = String(ans?.answer || '').trim();
                const rightText = String(q.correct_text || '').trim();
                isCorrect = !!(userText && userText.toLowerCase() === rightText.toLowerCase());
                correctAnswerValue = q.correct_text || '';
                chosenText = userText || null;
            } else {
                // Варианты были перемешаны детерминированно по (q.id, userId).
                // Восстанавливаем ту же перестановку и находим, на какой позиции
                // в перемешанном массиве стоит правильный вариант.
                const opts = JSON.parse(q.options_json || '[]');
                const correctIdx = Number(q.correct_option);
                let expectedIdx = correctIdx;
                let order = null;

                if (opts.length > 1) {
                    order = shuffledIndices(
                        opts.length,
                        optionsSeed(q.id, req.userId)
                    );
                    expectedIdx = order.indexOf(correctIdx);
                }

                isCorrect = ans ? Number(ans.answer) === expectedIdx : false;
                correctAnswerValue = expectedIdx;

                // Нормализуем: сохраняем «оригинальный» индекс варианта (до перемешивания)
                if (ans && ans.answer !== null && ans.answer !== undefined && Number(ans.answer) >= 0) {
                    const uIdx = Number(ans.answer);
                    chosenOption = order ? (order[uIdx] !== undefined ? order[uIdx] : null) : uIdx;
                }
            }

            if (isCorrect) correctCount++;

            details.push({
                id: q.id,
                is_correct: isCorrect,
                correct_answer: correctAnswerValue,
                user_answer: userAnswerValue
            });

            attemptRecords.push({
                question_id: q.id,
                chosen_option: chosenOption,
                chosen_text: chosenText,
                is_correct: isCorrect ? 1 : 0
            });
        }

        const scorePercent = Math.round(
            (correctCount / qRows.length) * 100
        );

        // 🔧 III.B: ВСЕГДА сохраняем попытки (и провал, и успех, и повторные)
        try {
            if (attemptRecords.length) {
                await db.batch(
                    attemptRecords.map(rec => ({
                        sql: `INSERT INTO question_attempts
                              (student_id, activity_id, question_id,
                               chosen_option, chosen_text, is_correct, attempt_number)
                              VALUES (?, ?, ?, ?, ?, ?, ?)`,
                        args: [
                            req.userId,
                            act.id,
                            rec.question_id,
                            rec.chosen_option,
                            rec.chosen_text,
                            rec.is_correct,
                            nextAttemptNumber
                        ]
                    }))
                );
            }
        } catch (e) {
            console.error('question_attempts save error:', e);
        }

        if (scorePercent < 70) {
            return res.status(400).json({
                message: 'Тест не пройден',
                score: scorePercent,
                details
            });
        }

        if (alreadyDone) {
            await checkScenariosForActivity(req.userId, act.id, groupLabel);
            return res.json({
                message: 'OK',
                xp: 0,
                already: true,
                score: scorePercent,
                details
            });
        }

        // Race-safe вставка
        const insRes = await db.execute({
            sql: 'INSERT OR IGNORE INTO completions (student_id, activity_id, earned_xp, checked) VALUES (?, ?, ?, 1)',
            args: [req.userId, act.id, Number(act.xp) || 10]
        });

        const inserted = Number(insRes.rowsAffected) > 0;

        await checkScenariosForActivity(req.userId, act.id, groupLabel);

        return res.json({
            message: 'OK',
            xp: inserted ? (Number(act.xp) || 10) : 0,
            already: !inserted,
            score: scorePercent,
            details
        });
    }

    // ---------- ПРОЧИЕ ТИПЫ ----------
    if (alreadyDone) {
        return res.json({ message: 'Уже выполнено', xp: 0, already: true });
    }

    const insRes = await db.execute({
        sql: 'INSERT OR IGNORE INTO completions (student_id, activity_id, earned_xp, checked) VALUES (?, ?, ?, 1)',
        args: [req.userId, act.id, Number(act.xp) || 10]
    });

    const inserted = Number(insRes.rowsAffected) > 0;

    await checkScenariosForActivity(req.userId, act.id, groupLabel);

    res.json({
        message: 'OK',
        xp: inserted ? (Number(act.xp) || 10) : 0,
        already: !inserted
    });
});

app.post('/api/activities/:id/photos', requireStudent, async (req, res) => {
    const act = await getActivityForStudent(
        req.userId,
        Number(req.params.id)
    );

    if (!act) {
        return res.status(404).json({ message: 'Не найдено' });
    }

    if (act.type !== 'custom') {
        return res.status(400).json({ message: 'Фото только для задач' });
    }

    const { photos } = req.body || {};

    if (!Array.isArray(photos) || !photos.length) {
        return res.status(400).json({ message: 'Нет фото' });
    }

    const valid = photos.filter(p => p && p.data);
    if (valid.length) {
        await db.batch(
            valid.map(p => ({
                sql: 'INSERT INTO task_photos (student_id, activity_id, photo_data, photo_name) VALUES (?, ?, ?, ?)',
                args: [
                    req.userId,
                    act.id,
                    p.data,
                    p.name || 'photo.jpg'
                ]
            }))
        );
    }

    res.json({ message: 'OK' });
});

app.get('/api/activities/:id/photos', requireStudent, async (req, res) => {
    const { rows } = await db.execute({
        sql: `
            SELECT id, photo_data, photo_name, created_at
            FROM task_photos
            WHERE student_id = ? AND activity_id = ?
            ORDER BY id ASC
        `,
        args: [req.userId, Number(req.params.id)]
    });

    res.json({ photos: rows });
});

// Нормализация файла для активностей (с сохранением на диск в tasks/)
async function resolveActivityFile(body) {
    const rawFileName = body.fileName ?? body.file_name ?? body.serverFileName ?? null;
    const rawFileData = body.fileData ?? body.file_data ?? null;
    const rawFileType = body.fileType ?? body.file_type ?? null;

    if (rawFileData) {
        const savedName = await saveBase64ToDir(TASKS_DIR, rawFileName || 'task_file', rawFileData);
        return {
            finalFileData: null,
            finalFileName: savedName,
            finalFileType: rawFileType || guessMimeType(savedName),
            error: null
        };
    }

    if (rawFileName) {
        if (fs.existsSync(path.join(TASKS_DIR, rawFileName))) {
            return {
                finalFileData: null,
                finalFileName: rawFileName,
                finalFileType: rawFileType || guessMimeType(rawFileName),
                error: null
            };
        }
        return {
            finalFileData: null,
            finalFileName: null,
            finalFileType: null,
            error: 'Файл не найден в папке tasks'
        };
    }

    return { finalFileData: null, finalFileName: null, finalFileType: null, error: null };
}

app.post('/api/teacher/activities', requireTeacher, async (req, res) => {
    const body = req.body || {};
    const {
        groups,
        type,
        title,
        description,
        xp,
        questions,
        time_limit,
        correct_answer
    } = body;

    if (!ACTIVITY_TYPES.includes(type)) {
        return res.status(400).json({ message: 'Неверный тип активности' });
    }

    if (!title || !String(title).trim()) {
        return res.status(400).json({ message: 'Название обязательно' });
    }

    const groupList = Array.isArray(groups) ? groups : [];
    if (!groupList.length) {
        return res
            .status(400)
            .json({ message: 'Выберите хотя бы одну группу' });
    }

      const fileInfo = await resolveActivityFile(body);
    if (fileInfo.error) {
        return res.status(400).json({ message: fileInfo.error });
    }

    const parsed = [];

    for (const g of groupList) {
        const [c, s] = String(g).split('-').map(Number);

        if (![3, 4].includes(c) || ![1, 2].includes(s)) {
            return res
                .status(400)
                .json({ message: `Неверная группа: ${g}` });
        }

        if (c === 4 && s !== 1) {
            return res
                .status(400)
                .json({ message: 'Для 4 курса только 1 семестр' });
        }

        if (type === 'cipher' && !(c === 3 && s === 1)) {
            return res
                .status(400)
                .json({ message: 'Шифры доступны только для группы 3.1' });
        }

        parsed.push([c, s]);
    }

    const createdActivities = await Promise.all(parsed.map(async ([c, s]) => {
        const result = await db.execute({
            sql: `
                INSERT INTO activities
                    (course, semester, type, title, description, xp,
                     file_data, file_name, file_type,
                     is_visible, time_limit, correct_answer)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
            `,
            args: [
                c,
                s,
                type,
                title,
                description || '',
                Number(xp) || 10,
                fileInfo.finalFileData,
                fileInfo.finalFileName,
                fileInfo.finalFileType,
                time_limit ? Number(time_limit) : null,
                type === 'custom' ? (correct_answer || null) : null
            ]
        });

        const actId = Number(result.lastInsertRowid);

        if ((type === 'test' || type === 'quiz') && Array.isArray(questions) && questions.length) {
            await db.batch(
                questions.map(q => {
                    const qText = q.text || q.question_text || '';
                    const qType = q.question_type || 'choice';
                    const qOptions = qType === 'text' ? [] : (q.options || []);
                    const qCorrect =
                        q.correct !== undefined
                            ? q.correct
                            : q.correct_option || 0;
                    const qCorrectText =
                        qType === 'text' ? (q.correct_text || null) : null;

                    return {
                        sql: `
                            INSERT INTO activity_questions
                                (activity_id, question_text, options_json,
                                 correct_option, question_type, correct_text)
                            VALUES (?, ?, ?, ?, ?, ?)
                        `,
                        args: [
                            actId,
                            qText,
                            JSON.stringify(qOptions),
                            Number(qCorrect),
                            qType,
                            qCorrectText
                        ]
                    };
                })
            );
        }

        return {
            id: actId,
            course: c,
            semester: s,
            type,
            title,
            description: description || '',
            xp: Number(xp) || 10,
            file_name: fileInfo.finalFileName,
            file_type: fileInfo.finalFileType,
            time_limit: time_limit ? Number(time_limit) : null,
            correct_answer: type === 'custom' ? (correct_answer || null) : null,
            is_visible: 1,
            is_deleted: 0,
            is_preset: 0
        };
    }));

    res.json({ message: 'OK', activities: createdActivities });
});

app.put('/api/teacher/activities/:id', requireTeacher, async (req, res) => {
    const id = Number(req.params.id);
    const body = req.body || {};
    const {
        course,
        semester,
        type,
        title,
        description,
        xp,
        questions,
        time_limit,
        correct_answer
    } = body;

    const c = Number(course);
    const s = Number(semester);

    if (!id) {
        return res.status(400).json({ message: 'Неверный ID' });
    }

    const { rows: presetRows } = await db.execute({
        sql: 'SELECT preset_key FROM activities WHERE id = ?',
        args: [id]
    });
    if (presetRows[0] && presetRows[0].preset_key) {
        return res
            .status(403)
            .json({ message: 'Активность задана в presets.js — редактировать нельзя' });
    }

    if (![3, 4].includes(c) || ![1, 2].includes(s)) {
        return res.status(400).json({ message: 'Неверный курс/семестр' });
    }

    if (!ACTIVITY_TYPES.includes(type)) {
        return res.status(400).json({ message: 'Неверный тип активности' });
    }

    if (!title || !String(title).trim()) {
        return res.status(400).json({ message: 'Название обязательно' });
    }

    if (type === 'cipher' && !(c === 3 && s === 1)) {
        return res
            .status(400)
            .json({ message: 'Шифры доступны только для группы 3.1' });
    }

      const fileInfo = await resolveActivityFile(body);
    if (fileInfo.error) {
        return res.status(400).json({ message: fileInfo.error });
    }

    const correctAnswerValue =
        type === 'custom' ? (correct_answer || null) : null;

    if (fileInfo.finalFileName) {
        await db.execute({
            sql: `
                UPDATE activities
                SET course = ?, semester = ?, type = ?, title = ?,
                    description = ?, xp = ?, file_data = NULL,
                    file_name = ?, file_type = ?, time_limit = ?,
                    correct_answer = ?
                WHERE id = ?
            `,
            args: [
                c,
                s,
                type,
                title,
                description || '',
                Number(xp) || 10,
                fileInfo.finalFileName,
                fileInfo.finalFileType,
                time_limit ? Number(time_limit) : null,
                correctAnswerValue,
                id
            ]
        });
    } else {
        await db.execute({
            sql: `
                UPDATE activities
                SET course = ?, semester = ?, type = ?, title = ?,
                    description = ?, xp = ?, time_limit = ?,
                    correct_answer = ?
                WHERE id = ?
            `,
            args: [
                c,
                s,
                type,
                title,
                description || '',
                Number(xp) || 10,
                time_limit ? Number(time_limit) : null,
                correctAnswerValue,
                id
            ]
        });
    }

    const delStmt = {
        sql: 'DELETE FROM activity_questions WHERE activity_id = ?',
        args: [id]
    };

    if ((type === 'test' || type === 'quiz') && Array.isArray(questions) && questions.length) {
        const insStmts = questions.map(q => {
            const qText = q.text || q.question_text || '';
            const qType = q.question_type || 'choice';
            const qOptions = qType === 'text' ? [] : (q.options || []);
            const qCorrect =
                q.correct !== undefined
                    ? q.correct
                    : q.correct_option || 0;
            const qCorrectText =
                qType === 'text' ? (q.correct_text || null) : null;

            return {
                sql: `
                    INSERT INTO activity_questions
                        (activity_id, question_text, options_json,
                         correct_option, question_type, correct_text)
                    VALUES (?, ?, ?, ?, ?, ?)
                `,
                args: [
                    id,
                    qText,
                    JSON.stringify(qOptions),
                    Number(qCorrect),
                    qType,
                    qCorrectText
                ]
            };
        });
        await db.batch([delStmt, ...insStmts]);
    } else {
        await db.execute(delStmt);
    }

    res.json({ message: 'OK' });
});

// Просмотр активности преподавателем (с правильными ответами) — 1 BATCH
app.get('/api/teacher/activities/:id', requireTeacher, async (req, res) => {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ message: 'Неверный ID' });

    const [actRes, qRes] = await db.batch([
        { sql: 'SELECT * FROM activities WHERE id = ?', args: [id] },
        {
            sql: `
                SELECT id, question_text, options_json,
                       correct_option, question_type, correct_text
                FROM activity_questions
                WHERE activity_id = ?
                ORDER BY id ASC
            `,
            args: [id]
        }
    ]);

    if (!actRes.rows[0]) return res.status(404).json({ message: 'Не найдено' });

    const act = actRes.rows[0];
    let questions = [];

    if (act.type === 'test' || act.type === 'quiz') {
        questions = qRes.rows.map(q => ({
            id: q.id,
            question_text: q.question_text,
            options: JSON.parse(q.options_json || '[]'),
            correct_option: q.correct_option,
            question_type: q.question_type || 'choice',
            correct_text: q.correct_text || ''
        }));
    }

    res.json({ ...act, questions });
});

// 🔧 III.B: разбор ошибок по вопросам (для преподавателя)
app.get('/api/teacher/activities/:id/analytics', requireTeacher, async (req, res) => {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ message: 'Неверный ID' });

    const mode = req.query.attempts === 'repeat' ? 'repeat' : 'first';

    const { rows: qRows } = await db.execute({
        sql: `
            SELECT id, question_text, options_json,
                   correct_option, question_type, correct_text
            FROM activity_questions
            WHERE activity_id = ?
            ORDER BY id ASC
        `,
        args: [id]
    });

    if (!qRows.length) {
        return res.json({ questions: [], attempts_mode: mode });
    }

    const cond = mode === 'repeat' ? 'attempt_number > 1' : 'attempt_number = 1';

    let attRows = [];
    try {
        const { rows } = await db.execute({
            sql: `
                SELECT question_id, chosen_option, chosen_text, is_correct,
                       COUNT(*) AS cnt
                FROM question_attempts
                WHERE activity_id = ? AND ${cond}
                GROUP BY question_id, chosen_option, chosen_text, is_correct
            `,
            args: [id]
        });
        attRows = rows;
    } catch (e) {
        attRows = [];
    }

    const byQuestion = new Map();
    for (const r of attRows) {
        if (!byQuestion.has(r.question_id)) byQuestion.set(r.question_id, []);
        byQuestion.get(r.question_id).push(r);
    }

    const questions = qRows.map(q => {
        const attempts = byQuestion.get(q.id) || [];
        const total = attempts.reduce((s, a) => s + Number(a.cnt || 0), 0);
        const correctCount = attempts
            .filter(a => Number(a.is_correct) === 1)
            .reduce((s, a) => s + Number(a.cnt || 0), 0);

        const correct_pct = total ? Math.round((correctCount / total) * 100) : 0;
        const qType = q.question_type || 'choice';

        let distribution = [];

        if (qType === 'text') {
            distribution = [
                { count: correctCount, is_correct: true },
                { count: Math.max(0, total - correctCount), is_correct: false }
            ];
        } else {
            const opts = JSON.parse(q.options_json || '[]');
            const countsByOption = new Map();
            for (let i = 0; i < opts.length; i++) countsByOption.set(i, 0);

            for (const a of attempts) {
                const optIdx = (a.chosen_option === null || a.chosen_option === undefined)
                    ? -1
                    : Number(a.chosen_option);
                if (optIdx >= 0 && countsByOption.has(optIdx)) {
                    countsByOption.set(optIdx, countsByOption.get(optIdx) + Number(a.cnt || 0));
                }
            }

            distribution = opts.map((opt, idx) => ({
                count: countsByOption.get(idx) || 0,
                is_correct: Number(q.correct_option) === idx,
                option: opt
            }));
        }

        return {
            text: q.question_text,
            type: qType,
            total,
            correct_pct,
            distribution
        };
    });

    res.json({ questions, attempts_mode: mode });
});

// 🔧 NEW: принятие сценария студентом (QR-флоу)
app.post('/api/scenario/:id/accept', requireStudent, async (req, res) => {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ message: 'Неверный ID' });
    const { rows: sc } = await db.execute({ sql: 'SELECT * FROM scenarios WHERE id = ?', args: [id] });
    if (!sc[0]) return res.status(404).json({ message: 'Сценарий не найден' });
    const meta = await getStudentMeta(req.userId);
    if (!meta || meta.group_label !== sc[0].group_label) {
        return res.status(403).json({ message: 'Сценарий для другой группы' });
    }
    await db.execute({
        sql: 'INSERT OR IGNORE INTO scenario_acceptances (scenario_id, student_id) VALUES (?, ?)',
        args: [id, req.userId]
    });
    await checkAndAwardScenario(id, req.userId);
    res.json({ message: 'OK', accepted: true });
});

// 🔧 NEW: отметка открытия лекции по сценарию
app.post('/api/scenario/:id/lecture-opened', requireStudent, async (req, res) => {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ message: 'Неверный ID' });
    await db.execute({
        sql: `UPDATE scenario_acceptances SET lecture_opened_at = CURRENT_TIMESTAMP
              WHERE scenario_id = ? AND student_id = ? AND lecture_opened_at IS NULL`,
        args: [id, req.userId]
    });
    await checkAndAwardScenario(id, req.userId);
    res.json({ message: 'OK' });
});

// 🔧 NEW: список сценариев для преподавателя (по группе)
app.get('/api/teacher/scenarios', requireTeacher, async (req, res) => {
    const group = normalizeGroup(req.query.group);
    if (!group) return res.status(400).json({ message: 'Укажите группу' });

    const { rows } = await db.execute({
        sql: `
            SELECT s.*,
                   l.title AS lecture_title,
                   t.title AS test_title,
                   tk.title AS task_title
            FROM scenarios s
            LEFT JOIN lectures l ON l.id = s.lecture_id
            LEFT JOIN activities t ON t.id = s.test_id
            LEFT JOIN activities tk ON tk.id = s.task_id
            WHERE s.group_label = ?
            ORDER BY s.date DESC, s.id DESC
        `,
        args: [group]
    });

    res.json({ scenarios: rows });
});

// 🔧 NEW: удалить сценарий
app.delete('/api/teacher/scenarios/:id', requireTeacher, async (req, res) => {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ message: 'Неверный ID' });
    await db.batch([
        { sql: 'DELETE FROM scenario_acceptances WHERE scenario_id = ?', args: [id] },
        { sql: 'DELETE FROM scenarios WHERE id = ?', args: [id] }
    ]);
    res.json({ message: 'OK' });
});

// 🔧 NEW: редактировать сценарий
app.put('/api/teacher/scenarios/:id', requireTeacher, async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!id) return res.status(400).json({ message: 'Неверный ID' });

        const { group: rawGroup, date, lecture_id, test_id, task_id, deadline, xp } = req.body || {};
        const group = normalizeGroup(rawGroup);
        if (!group) return res.status(400).json({ message: 'Неверная группа' });
        const [c, s] = group.split('-').map(Number);
        if (![3, 4].includes(c) || ![1, 2].includes(s)) {
            return res.status(400).json({ message: 'Неверная группа' });
        }
        // мягкий формат даты: YYYY-MM-DD, YYYY-MM-DDTHH:MM, YYYY-MM-DDTHH:MM:SS, с пробелом вместо T
        if (!date || !/^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?)?$/.test(String(date))) {
            return res.status(400).json({ message: 'Неверная дата: ' + String(date) });
        }
        if (!lecture_id && !test_id && !task_id) {
            return res.status(400).json({ message: 'Выберите хотя бы один материал' });
        }

        const xpValue = (xp !== undefined && xp !== null && xp !== '')
            ? Math.max(0, Number(xp) || 0) : 0;

        await db.execute({
            sql: `UPDATE scenarios
                  SET group_label = ?, date = ?, lecture_id = ?, test_id = ?, task_id = ?, deadline = ?, xp = ?
                  WHERE id = ?`,
            args: [
                String(group),
                String(date),
                lecture_id ? Number(lecture_id) : null,
                test_id ? Number(test_id) : null,
                task_id ? Number(task_id) : null,
                deadline ? String(deadline) : null,
                xpValue,
                id
            ]
        });

        res.json({ message: 'OK' });
    } catch (err) {
        console.error('PUT /api/teacher/scenarios/:id error:', err);
        return res.status(500).json({ message: 'Ошибка сохранения: ' + (err.message || 'unknown') });
    }
});

// 🔧 NEW: список сценариев для студента (его группа)
// FIX: sa.completed_at не существует — вычисляем completed на лету
app.get('/api/student/scenarios', requireStudent, async (req, res) => {
    const meta = await getStudentMeta(req.userId);
    if (!meta) return res.json({ scenarios: [] });

    const { rows } = await db.execute({
        sql: `
            SELECT s.*,
                   l.title AS lecture_title,
                   t.title AS test_title,
                   tk.title AS task_title,
                   sa.accepted_at,
                   sa.lecture_opened_at,
                   CASE
                       WHEN sa.accepted_at IS NOT NULL
                            AND (s.lecture_id IS NULL OR sa.lecture_opened_at IS NOT NULL)
                            AND (s.test_id IS NULL OR (SELECT checked FROM completions
                                                       WHERE student_id = ? AND activity_id = s.test_id LIMIT 1) = 1)
                            AND (s.task_id IS NULL OR (SELECT 1 FROM completions
                                                       WHERE student_id = ? AND activity_id = s.task_id LIMIT 1) IS NOT NULL)
                       THEN 1 ELSE 0
                   END AS completed
            FROM scenarios s
            LEFT JOIN lectures l ON l.id = s.lecture_id
            LEFT JOIN activities t ON t.id = s.test_id
            LEFT JOIN activities tk ON tk.id = s.task_id
            LEFT JOIN scenario_acceptances sa
                   ON sa.scenario_id = s.id AND sa.student_id = ?
            WHERE s.group_label = ?
            ORDER BY s.date DESC, s.id DESC
        `,
        args: [req.userId, req.userId, req.userId, meta.group_label]
    });

    res.json({ scenarios: rows });
});

// 🔧 III.A: сценарий занятия для группы
app.post('/api/teacher/scenario', requireTeacher, async (req, res) => {
    try {
        const { group: rawGroup, date, lecture_id, test_id, task_id, deadline, xp } = req.body || {};
        const group = normalizeGroup(rawGroup);
        if (!group) return res.status(400).json({ message: 'Неверная группа' });
        const [c, s] = group.split('-').map(Number);
        if (![3, 4].includes(c) || ![1, 2].includes(s)) {
            return res.status(400).json({ message: 'Неверная группа' });
        }
        // мягкий формат: YYYY-MM-DD, YYYY-MM-DDTHH:MM, YYYY-MM-DDTHH:MM:SS, с пробелом вместо T
        if (!date || !/^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?)?$/.test(String(date))) {
            return res.status(400).json({ message: 'Неверная дата: ' + String(date) });
        }

        if (!lecture_id && !test_id && !task_id) {
            return res.status(400).json({ message: 'Выберите хотя бы один материал' });
        }

        const xpValue = (xp !== undefined && xp !== null && xp !== '') ? Math.max(0, Number(xp) || 0) : 0;

        const result = await db.execute({
            sql: `
                INSERT INTO scenarios
                    (group_label, date, lecture_id, test_id, task_id, deadline, xp)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `,
            args: [
                String(group),
                String(date),
                lecture_id ? Number(lecture_id) : null,
                test_id ? Number(test_id) : null,
                task_id ? Number(task_id) : null,
                deadline ? String(deadline) : null,
                xpValue
            ]
        });

        const id = Number(result.lastInsertRowid);
        const url = `${req.protocol}://${req.get('host')}/scenario/${id}`;

        res.json({ message: 'OK', id, url });
    } catch (err) {
        console.error('POST /api/teacher/scenario error:', err);
        return res.status(500).json({ message: 'Ошибка сохранения сценария: ' + (err.message || 'unknown') });
    }
});

app.patch(
    '/api/teacher/activities/:id/visibility',
    requireTeacher,
    async (req, res) => {
        const id = Number(req.params.id);
        const { is_visible } = req.body;

        if (!id || is_visible === undefined) {
            return res.status(400).json({ message: 'Неверные данные' });
        }

        await db.execute({
            sql: 'UPDATE activities SET is_visible = ? WHERE id = ?',
            args: [Number(is_visible) ? 1 : 0, id]
        });

        res.json({ message: 'OK' });
    }
);

app.delete('/api/teacher/activities/:id', requireTeacher, async (req, res) => {
    const id = Number(req.params.id);

    if (!id) {
        return res.status(400).json({ message: 'Неверный ID' });
    }

    const { rows: presetRows } = await db.execute({
        sql: 'SELECT preset_key FROM activities WHERE id = ?',
        args: [id]
    });
    if (presetRows[0] && presetRows[0].preset_key) {
        return res
            .status(403)
            .json({ message: 'Активность задана в presets.js — удалить нельзя' });
    }

    await db.batch([
        { sql: 'DELETE FROM activity_questions WHERE activity_id = ?', args: [id] },
        { sql: 'DELETE FROM question_attempts WHERE activity_id = ?', args: [id] },
        { sql: 'DELETE FROM task_photos WHERE activity_id = ?', args: [id] },
        { sql: 'DELETE FROM completions WHERE activity_id = ?', args: [id] },
        { sql: 'DELETE FROM activities WHERE id = ?', args: [id] }
    ]);

    res.json({ message: 'OK' });
});

// ========== ПРОВЕРКА РАБОТ (БЕЗ N+1 И БЕЗ c.id) ==========
// 🔧 ФИКС (П.04 + III.C): добавлены group_label, revision_criterion, revision_comment
app.get('/api/teacher/submissions', requireTeacher, async (req, res) => {
    try {
        const [compRes, photosRes] = await db.batch([
            {
                sql: `
                    SELECT
                        c.student_id,
                        c.activity_id,
                        c.completed_at,
                        c.first_submitted_at,
                        c.updated_at,
                        c.checked,
                        c.answer_text,
                        c.explanation,
                        c.earned_xp,
                        c.revision_criterion,
                        c.revision_comment,
                        s.username,
                        s.group_label,
                        a.title,
                        a.course,
                        a.semester,
                        a.xp AS max_xp
                    FROM completions c
                    JOIN students s ON s.id = c.student_id
                    JOIN activities a ON a.id = c.activity_id
                    WHERE a.type = 'custom'
                    ORDER BY COALESCE(c.updated_at, c.first_submitted_at, c.completed_at) DESC
                `,
                args: []
            },
            {
                sql: `
                    SELECT tp.id, tp.student_id, tp.activity_id, tp.photo_data, tp.photo_name
                    FROM task_photos tp
                    JOIN activities a ON a.id = tp.activity_id
                    WHERE a.type = 'custom'
                `,
                args: []
            }
        ]);

        const photosMap = new Map();
        for (const p of photosRes.rows) {
            const key = `${p.student_id}:${p.activity_id}`;
            if (!photosMap.has(key)) photosMap.set(key, []);
            photosMap.get(key).push({
                id: p.id,
                photo_data: p.photo_data,
                photo_name: p.photo_name
            });
        }

        const result = compRes.rows.map(r => ({
            id: Number(r.student_id) * 100000 + Number(r.activity_id),
            ...r,
            revision_criterion: r.revision_criterion || null,
            revision_comment: r.revision_comment || null,
            photos: photosMap.get(`${r.student_id}:${r.activity_id}`) || []
        }));

        res.json({ submissions: result });
    } catch (err) {
        console.error('submissions error:', err);
        res.status(500).json({ message: 'Ошибка загрузки работ' });
    }
});

// Основной эндпоинт проверки (по синтетическому id или studentId+activityId)
// checked = 1 → начисляем XP активности; checked = 2, 3, 0 → 0 XP
// 🔧 III.C: поддерживает verdict = 3 (на доработку) + revision_criterion / revision_comment
app.patch('/api/teacher/submissions/:id', requireTeacher, async (req, res) => {
    const raw = Number(req.params.id);
    let studentId = Number(req.body?.studentId);
    let activityId = Number(req.body?.activityId);
    const checked = Number(req.body?.checked);

    if ((!studentId || !activityId) && raw > 100000) {
        studentId = Math.floor(raw / 100000);
        activityId = raw % 100000;
    }

    if (!studentId || !activityId || ![0, 1, 2, 3].includes(checked)) {
        return res.status(400).json({ message: 'Неверные данные' });
    }

    const { rows: actRows } = await db.execute({
        sql: 'SELECT xp FROM activities WHERE id = ?',
        args: [activityId]
    });
    const actXP = Number(actRows[0]?.xp || 0);
    const earnedXP = checked === 1 ? actXP : 0;

    const revCriterion = checked === 3 ? (req.body?.revision_criterion || null) : null;
    const revComment = checked === 3 ? (req.body?.revision_comment || null) : null;

    await db.execute({
        sql: `UPDATE completions
              SET checked = ?, earned_xp = ?,
                  revision_criterion = ?, revision_comment = ?
              WHERE student_id = ? AND activity_id = ?`,
        args: [checked, earnedXP, revCriterion, revComment, studentId, activityId]
    });

    res.json({ message: 'OK', earned_xp: earnedXP });
});

// Совместимость со старым эндпоинтом
// 🔧 III.C: verdict = 3 (на доработку) + revision_criterion / revision_comment
app.patch(
    '/api/teacher/completions/check',
    requireTeacher,
    async (req, res) => {
        const { studentId, activityId, verdict, checked } = req.body || {};

        if (!studentId || !activityId) {
            return res.status(400).json({ message: 'Неверные данные' });
        }

        const raw = verdict !== undefined ? verdict : checked;
        let value = 1;
        if (raw !== undefined) {
            const v = Number(raw);
            if (![0, 1, 2, 3].includes(v)) {
                return res.status(400).json({ message: 'Неверный вердикт' });
            }
            value = v;
        }

        const { rows: actRows } = await db.execute({
            sql: 'SELECT xp FROM activities WHERE id = ?',
            args: [Number(activityId)]
        });
        const actXP = Number(actRows[0]?.xp || 0);
        const earnedXP = value === 1 ? actXP : 0;

        const revCriterion = value === 3 ? (req.body?.revision_criterion || null) : null;
        const revComment = value === 3 ? (req.body?.revision_comment || null) : null;

        await db.execute({
            sql: `
                UPDATE completions
                SET checked = ?, earned_xp = ?,
                    revision_criterion = ?, revision_comment = ?
                WHERE student_id = ? AND activity_id = ?
            `,
            args: [
                value,
                earnedXP,
                revCriterion,
                revComment,
                Number(studentId),
                Number(activityId)
            ]
        });

        res.json({ message: 'OK', earned_xp: earnedXP });
    }
);

// ========== РЕЙТИНГ (СТУДЕНТ) ==========
app.get('/api/leaderboard', requireStudent, async (req, res) => {
    const { rows: stu } = await db.execute({
        sql: 'SELECT group_label FROM students WHERE id = ?',
        args: [req.userId]
    });

    if (!stu[0]) {
        return res.status(404).json({ message: 'Не найден' });
    }

    const { rows } = await db.execute({
        sql: `
            SELECT
                s.id,
                s.username,
                COALESCE((SELECT SUM(c.earned_xp) FROM completions c WHERE c.student_id = s.id), 0)
                + COALESCE((SELECT SUM(sa.xp) FROM scenario_awards sa WHERE sa.student_id = s.id), 0) AS activity_xp,
                COALESCE((SELECT SUM(j.points) FROM journal_entries j WHERE j.student_id = s.id), 0) AS journal_points
            FROM students s
            WHERE s.group_label = ?
        `,
        args: [stu[0].group_label]
    });

    const leaders = rows.map(r => ({
        id: r.id,
        username: r.username,
        experience: calcLinkedXP(r.activity_xp)
    }));

    leaders.sort((a, b) => b.experience - a.experience);
    leaders.splice(10);

    res.json({ group: stu[0].group_label, leaders });
});

// ========== РЕЙТИНГ (ПРЕПОДАВАТЕЛЬ) ==========
// Возвращает обе сортировки по группе: по опыту (XP) и по баллам журнала.
app.get('/api/teacher/leaderboard/:group', requireTeacher, async (req, res) => {
    const group = String(req.params.group || '');
    const [c, s] = group.split('-').map(Number);
    if (![3, 4].includes(c) || ![1, 2].includes(s)) {
        return res.status(400).json({ message: 'Неверная группа' });
    }

    const { rows } = await db.execute({
        sql: `
            SELECT
                s.id,
                s.username,
                COALESCE((SELECT SUM(c.earned_xp) FROM completions c WHERE c.student_id = s.id), 0)
                + COALESCE((SELECT SUM(sa.xp) FROM scenario_awards sa WHERE sa.student_id = s.id), 0) AS activity_xp,
                COALESCE((SELECT SUM(j.points) FROM journal_entries j WHERE j.student_id = s.id), 0) AS journal_points
            FROM students s
            WHERE s.group_label = ?
        `,
        args: [group]
    });

    const students = rows.map(r => {
        const activityXP = Number(r.activity_xp) || 0;
        const journalPoints = Number(r.journal_points) || 0;
        return {
            id: r.id,
            username: r.username,
            experience: calcLinkedXP(activityXP),
            journal_points: calcEffectivePoints(journalPoints),
            grade: calcGrade(journalPoints)
        };
    });

    const by_experience = [...students].sort((a, b) => b.experience - a.experience);
    const by_points = [...students].sort((a, b) => b.journal_points - a.journal_points);

    res.json({ group, by_experience, by_points });
});

app.use((req, res) =>
    res.status(404).json({ message: 'Маршрут не найден' })
);

app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);

    if (err.status >= 400 && err.status < 500) {
        return res
            .status(err.status)
            .json({ error: 'Недопустимые данные' });
    }

    res.status(500).json({ message: 'Внутренняя ошибка' });
});

(async () => {
    try {
        await dbReady;
        await teacherDbReady;
        await ensureTeacherExists();
        await ensureJournalTable();
        await ensurePresetColumns();

        app.listen(port, '0.0.0.0', () =>
            console.log(`🚀 http://localhost:${port}`)
        );

        // сидируем в фоне, чтобы не блокировать открытие порта
        seedPresets().catch(err => console.error('❌ seedPresets:', err));
    } catch (err) {
        console.error('❌', err);
        process.exit(1);
    }
})();