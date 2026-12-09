require('dotenv').config();
const { createClient } = require('@libsql/client');
const path = require('path');

const url = process.env.TURSO_TEACHER_URL || `file:${path.join(__dirname, 'teacher.sqlite')}`;
const authToken = process.env.TURSO_TEACHER_TOKEN;

const teacherDb = createClient(authToken ? { url, authToken } : { url });

async function initTeacherDb() {
    await teacherDb.execute({ sql: `
        CREATE TABLE IF NOT EXISTS teacher (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `, args: [] });
}

const ready = initTeacherDb();

module.exports = { teacherDb, ready };