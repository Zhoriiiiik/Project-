// ============ НАСТРОЙКА PDF.JS ============
if (window.pdfjsLib) {
    pdfjsLib.GlobalWorkerOptions.workerSrc =
        'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

// ============ ТЁМНАЯ ТЕМА ============
function applyTheme(theme) {
    const isDark = theme === 'dark';
    if (isDark) {
        document.documentElement.setAttribute('data-theme', 'dark');
    } else {
        document.documentElement.removeAttribute('data-theme');
    }
    try { localStorage.setItem('cryptolab_theme', theme); } catch (e) {}
    // 🔧 sync meta theme-color
    const meta = document.getElementById('metaThemeColor');
    if (meta) meta.setAttribute('content', isDark ? '#120e18' : '#fdf9f6');
}

function currentTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
}

function toggleTheme() {
    applyTheme(currentTheme() === 'dark' ? 'light' : 'dark');
    render();
}

(function initThemeOnLoad() {
    try {
        const saved = localStorage.getItem('cryptolab_theme');
        let theme = null;
        if (saved === 'dark' || saved === 'light') {
            theme = saved;
        } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
            theme = 'dark';
        }
        if (theme === 'dark') {
            document.documentElement.setAttribute('data-theme', 'dark');
            const meta = document.getElementById('metaThemeColor');
            if (meta) meta.setAttribute('content', '#120e18');
        } else if (theme === 'light') {
            document.documentElement.removeAttribute('data-theme');
        }
    } catch (e) {}
})();

// ============ СОСТОЯНИЕ ============
let state = {
    currentPage: 'login',
    studentFilterGroup: 'all',
    teacherGroupFilter: '3-1',
    loginRole: 'student',
    isAuthenticated: false,
    role: null,
    currentUser: null,
    userId: null,
    userMeta: null,
    baseExperience: 0,
    experience: 0,
    activityId: null,
    activityFilter: 'all',
    journalLessons: [],
    journalGroup: '3-1',

    // === 🔧 NEW: раздел III (студент) ===
    lectureNotes: null,
    prepPlan: null,
    _prepPlan: null,
    _scenarioId: null,

    // === 🔧 NEW: П.10 — возврат к открытой карточке ===
    _returnScrollY: 0,
    _returnActivityId: null,

    // === 🔧 NEW: П.14 — вопросы, в которых ошиблись (для тренировки) ===
    _lastFailedQuestionIds: [],
    _lastTestDetails: null,

    // === 🔧 NEW: состояние для teacher.js (используется во второй половине) ===
    submissionFilterGroup: 'all',
    submissionFilterActivity: 'all',
    submissionFilterStatus: 'all',
    submissionQueue: [],
    submissionQueueIdx: 0,
    previewAsStudent: false,
    previewReturnPage: null
};

let _allActivities = [];
let _allLectures = [];
let _journalStudents = [];
let _submissions = [];

let _tempQuestions = [];
let _editTempQuestions = [];

let _selectedFileData = null;
let _selectedFileName = null;
let _selectedFileType = null;

let _editActFileData = null;
let _editActFileName = null;
let _editActFileType = null;

let _selectedLecFileData = null;
let _selectedLecFileName = null;
let _selectedLecFileType = null;

let _editLecFileData = null;
let _editLecFileName = null;
let _editLecFileType = null;

let quizTimerInterval = null;
let quizTimeLeft = 0;
let _editCountdownInterval = null;

let _calViewYear = new Date().getFullYear();
let _calViewMonth = new Date().getMonth();
let _calSelectedDates = new Set();

// Текущая загруженная активность (для retry тестов без перезапроса)
let _currentActivityData = null;

// 🔧 NEW: ID сценария, из которого пришли в лекцию/активность
let _currentScenarioId = null;

// 🔧 NEW: метаданные текущей лекции (для заметок на полях)
let _currentLectureMeta = null;

// 🔧 NEW: состояние зума PDF в модалке лекции
let _pdfZoom = 1;

// 🔧 FIX (П.3): флаг восстановления UI-состояния после F5
let _uiRestored = false;

// 🔧 FIX (П.3): сохранение/восстановление раздела/группы/activityId
function saveUIState() {
    if (!state.isAuthenticated) return;
    try {
        localStorage.setItem('cryptolab_ui', JSON.stringify({
            role: state.role,
            userId: state.userId,
            currentPage: state.currentPage,
            teacherGroupFilter: state.teacherGroupFilter,
            journalGroup: state.journalGroup,
            activityId: state.activityId,
            activityFilter: state.activityFilter,
            studentFilterGroup: state.studentFilterGroup
        }));
    } catch (e) {}
}

function restoreUIState() {
    try {
        const raw = localStorage.getItem('cryptolab_ui');
        if (!raw) return;
        const saved = JSON.parse(raw);
        if (saved.role !== state.role) return;
        if (saved.userId && state.userId && Number(saved.userId) !== Number(state.userId)) return;
        if (saved.currentPage && saved.currentPage !== 'login' && saved.currentPage !== 'register') {
            state.currentPage = saved.currentPage;
        }
        if (saved.teacherGroupFilter) state.teacherGroupFilter = saved.teacherGroupFilter;
        if (saved.journalGroup) state.journalGroup = saved.journalGroup;
        if (saved.activityFilter) state.activityFilter = saved.activityFilter;
        if (saved.studentFilterGroup) state.studentFilterGroup = saved.studentFilterGroup;
        if (saved.activityId && state.currentPage === 'activity') {
            state.activityId = saved.activityId;
        }
    } catch (e) {}
}

window.addEventListener('beforeunload', saveUIState);

window.addEventListener('beforeunload', () => {
    try {
        if (state.currentPage === 'activity' && _currentActivityData &&
            (_currentActivityData.type === 'test' || _currentActivityData.type === 'quiz')) {
            saveTestDraft();
        }
    } catch (e) {}
});

// 🔧 FIX (П.10): natural-сортировка по названию (для «Тест: 2» → «Тест: 10»)
function naturalSort(a, b) {
    return String(a.title || '').localeCompare(String(b.title || ''), 'ru', {
        numeric: true,
        sensitivity: 'base'
    });
}

// 🔧 FIX (П.13): черновик теста в localStorage
function draftKey() {
    return `cryptolab_draft_${state.userId}_${state.activityId}`;
}
function loadTestDraft() {
    try {
        const raw = localStorage.getItem(draftKey());
        return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
}
function saveTestDraft() {
    if (!state.activityId || !_currentActivityData) return;
    const questions = _currentActivityData.questions || [];
    const draft = {};
    for (const q of questions) {
        const isText = (q.question_type || 'choice') === 'text';
        if (isText) {
            const el = document.querySelector(`[name="q_${q.id}"]`);
            if (el && el.value) draft[q.id] = el.value;
        } else {
            const checked = document.querySelector(`input[name="q_${q.id}"]:checked`);
            if (checked) draft[q.id] = Number(checked.value);
        }
    }
    try { localStorage.setItem(draftKey(), JSON.stringify(draft)); } catch (e) {}
}
function clearTestDraft() {
    try { localStorage.removeItem(draftKey()); } catch (e) {}
}
function restoreTestDraft(draft, questions) {
    if (!draft) return 0;
    let restored = 0;
    for (const q of questions) {
        if (draft[q.id] === undefined) continue;
        const isText = (q.question_type || 'choice') === 'text';
        if (isText) {
            const el = document.querySelector(`[name="q_${q.id}"]`);
            if (el && typeof draft[q.id] === 'string' && draft[q.id]) {
                el.value = draft[q.id];
                restored++;
            }
        } else {
            const input = document.querySelector(`input[name="q_${q.id}"][value="${draft[q.id]}"]`);
            if (input) { input.checked = true; restored++; }
        }
    }
    return restored;
}

// 🔧 NEW (III.C): локальное хранилище заметок студента (legacy — не используется)
function notesKey() {
    return `cryptolab_notes_${state.userId || 'anon'}`;
}
function loadNotes() {
    try {
        const raw = localStorage.getItem(notesKey());
        return raw ? JSON.parse(raw) : [];
    } catch (e) { return []; }
}
function saveNotes(notes) {
    try { localStorage.setItem(notesKey(), JSON.stringify(notes)); } catch (e) {}
}

function openActivityCard(id, fromScenarioId = null) {
    _currentScenarioId = fromScenarioId ? Number(fromScenarioId) : null;
    state._returnScrollY = window.scrollY || 0;
    state._returnActivityId = Number(id) || null;
    navigate('activity', { id });
}

function restoreScrollIfNeeded() {
    if (!state._returnScrollY) return;
    if (state.currentPage !== 'materials') return;
    setTimeout(() => {
        const id = state._returnActivityId;
        if (id) {
            const el = document.querySelector(`[data-activity-id="${id}"]`);
            if (el) {
                el.scrollIntoView({ block: 'center', behavior: 'auto' });
                state._returnScrollY = 0;
                state._returnActivityId = null;
                return;
            }
        }
        window.scrollTo(0, state._returnScrollY);
        state._returnScrollY = 0;
        state._returnActivityId = null;
    }, 50);
}

// 🔧 NEW (П.5): открыть тест, связанный с лекцией (по позиции)
function openRelatedTest(lectureId) {
    const lectures = _allLectures.slice().sort(naturalSort);
    const idx = lectures.findIndex(l => Number(l.id) === Number(lectureId));
    if (idx < 0) return;
    const tests = _allActivities
        .filter(a => a.type === 'test' || a.type === 'quiz')
        .sort(naturalSort);
    const test = tests[idx];
    if (!test) {
        alert('Тест к этой лекции пока не добавлен');
        return;
    }
    navigate('activity', { id: test.id });
}

// ============ ВСПОМОГАТЕЛЬНЫЕ ============
function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/[&<>"']/g, c => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[c]));
}

function formatDate(dateStr) {
    if (!dateStr) return '';
    try {
        const normalized = dateStr.length === 10
            ? dateStr + 'T00:00:00Z'
            : dateStr.replace(' ', 'T') + 'Z';
        const d = new Date(normalized);
        return d.toLocaleString('ru-RU', {
            day: '2-digit', month: '2-digit', year: 'numeric',
            hour: '2-digit', minute: '2-digit'
        });
    } catch (e) { return dateStr; }
}

function formatLessonDate(dateStr) {
    if (!dateStr) return '';
    const datePart = String(dateStr).split(/[T ]/)[0];
    const [y, m, d] = datePart.split('-');
    if (!y || !m || !d) return dateStr;
    return `${d}.${m}.${y}`;
}

function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function todayISO() {
    const d = new Date();
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function calcLinkedXP(baseXP) {
    return Number(baseXP) || 0;
}
function calcEffectivePoints(journalPoints) {
    return Number(journalPoints) || 0;
}
function calcGradeByPoints(points) {
    const p = Number(points) || 0;
    if (p <= 0) return 0;
    return Math.min(10, Math.floor(p / 10));
}

async function api(path, opts = {}) {
    const res = await fetch(path, {
        headers: { 'Content-Type': 'application/json' },
        ...opts
    });
    let data = null;
    try { data = await res.json(); } catch (e) {}
    return { ok: res.ok, data: data || {}, status: res.status };
}

function getFileIcon(fileName) {
    if (!fileName) return null;
    const ext = fileName.split('.').pop().toLowerCase();
    if (['pdf'].includes(ext)) return { icon: 'fa-file-pdf', color: 'text-blush-500', bg: 'bg-blush-50' };
    if (['doc', 'docx'].includes(ext)) return { icon: 'fa-file-word', color: 'text-lav-500', bg: 'bg-lav-50' };
    if (['xls', 'xlsx'].includes(ext)) return { icon: 'fa-file-excel', color: 'text-lav-600', bg: 'bg-lav-50' };
    if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) return { icon: 'fa-file-archive', color: 'text-sand-500', bg: 'bg-sand-100' };
    if (['py', 'js', 'ts', 'c', 'cpp', 'java'].includes(ext)) return { icon: 'fa-file-code', color: 'text-lav-600', bg: 'bg-lav-50' };
    if (['html', 'css', 'json', 'xml'].includes(ext)) return { icon: 'fa-file-code', color: 'text-peach-600', bg: 'bg-peach-50' };
    if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'].includes(ext)) return { icon: 'fa-file-image', color: 'text-blush-500', bg: 'bg-blush-50' };
    if (['ppt', 'pptx'].includes(ext)) return { icon: 'fa-file-powerpoint', color: 'text-peach-600', bg: 'bg-peach-50' };
    if (['txt', 'md', 'csv'].includes(ext)) return { icon: 'fa-file-lines', color: 'text-mute', bg: 'bg-sand-100' };
    return { icon: 'fa-file', color: 'text-mute', bg: 'bg-sand-100' };
}

function isImageFile(fileName) {
    if (!fileName) return false;
    const ext = String(fileName).split('.').pop().toLowerCase();
    return ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'].includes(ext);
}

function isPdfFile(fileName) {
    if (!fileName) return false;
    return String(fileName).toLowerCase().endsWith('.pdf');
}

const TYPE_CONFIG = {
    custom: { label: 'Задача', icon: 'fa-pen-fancy', bg: 'bg-lav-50', border: 'border-lav-200', text: 'text-lav-700', iconBg: 'bg-lav-100', badge: 'badge-lav' },
    cipher: { label: 'Шифры', icon: 'fa-key', bg: 'bg-peach-50', border: 'border-peach-200', text: 'text-peach-700', iconBg: 'bg-peach-100', badge: 'badge-rose' },
    quiz:   { label: 'Квиз',   icon: 'fa-question', bg: 'bg-blush-50', border: 'border-blush-200', text: 'text-blush-700', iconBg: 'bg-blush-100', badge: 'badge-rose' },
    game:   { label: 'Своя игра', icon: 'fa-dice', bg: 'bg-sand-200', border: 'border-sand-300', text: 'text-ink', iconBg: 'bg-sand-300', badge: 'badge-neutral' },
    test:   { label: 'Тест',   icon: 'fa-square-check', bg: 'bg-peach-100', border: 'border-peach-300', text: 'text-peach-700', iconBg: 'bg-peach-200', badge: 'badge-mint' },
    // 🔧 NEW: тип для наград за сценарий в истории XP
    scenario: { label: 'Занятие', icon: 'fa-calendar-check', bg: 'bg-lav-50', border: 'border-lav-200', text: 'text-lav-700', iconBg: 'bg-lav-100', badge: 'badge-lav' }
};

const MONTH_NAMES_RU = [
    'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
    'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'
];

function skeletonCards(count = 4, aspect = 'aspect-square') {
    return Array.from({ length: count }).map(() => `
        <div class="skeleton ${aspect} w-full" style="border-radius: var(--radius-lg);"></div>
    `).join('');
}

function emptyState(icon, title, text, ctaHtml = '') {
    return `
        <div class="empty-state">
            <div class="empty-state-icon"><i class="fas ${icon}"></i></div>
            <div class="empty-state-title">${title}</div>
            <div class="empty-state-text">${text}</div>
            ${ctaHtml ? `<div class="mt-4">${ctaHtml}</div>` : ''}
        </div>
    `;
}

function injectCustomStyles() {
    if (document.getElementById('journalFixStyles')) return;
    const style = document.createElement('style');
    style.id = 'journalFixStyles';
    style.textContent = `
        .journal-wrap { overflow-x: auto; width: 100%; padding: 8px 0; }
        .journal-table { width: 100%; border-collapse: collapse; font-size: 14px; background: #fff; }
        .journal-table th, .journal-table td { border: 1px solid #e5e7eb; padding: 8px 10px; text-align: center; vertical-align: middle; }
        .journal-head-top th { background: #f9fafb; }
        .journal-month-th { background: #fdf2f8 !important; color: #1f2937 !important; font-weight: 700 !important; padding: 8px 6px !important; border-color: #fbcfe8 !important; white-space: nowrap; }
        .journal-date-th { background: #fce7f3 !important; color: #be185d !important; font-weight: 600 !important; min-width: 52px; padding: 6px 4px !important; border-color: #fbcfe8 !important; white-space: nowrap; }
        .journal-del-date { display: inline-flex; align-items: center; justify-content: center; margin-left: 4px; background: transparent; border: none; color: #e11d48; font-weight: 800; cursor: pointer; padding: 0 2px; font-size: 13px; line-height: 1; border-radius: 4px; }
        .journal-del-date:hover { background: #ffe4e6; }
        .journal-col-num { width: 40px; font-weight: 700; color: #6b7280; background: #f9fafb; }
        .journal-col-name { min-width: 190px; text-align: left !important; font-weight: 600; padding-left: 12px !important; background: #f9fafb; }
        .journal-student-btn { background: transparent; border: none; color: #1f2937; font-weight: 600; cursor: pointer; text-align: left; padding: 0; text-decoration: underline dotted; }
        .journal-student-btn:hover { color: #db2777; }
        .journal-cell { cursor: pointer; min-width: 52px; height: 42px; transition: background .15s; background: #fff; }
        .journal-cell:hover { background: #fdf2f8; }
        .journal-cell.has-mark { background: #f0fdf4; }
        .journal-cell.absent { background: #fef2f2; }
        .journal-mark { display: inline-flex; align-items: center; justify-content: center; min-width: 26px; height: 26px; border-radius: 6px; background: #d1fae5; color: #065f46; font-weight: 800; font-size: 13px; padding: 0 4px; }
        .journal-mark-absent { display: inline-flex; align-items: center; justify-content: center; min-width: 26px; height: 26px; border-radius: 6px; background: #fee2e2; color: #b91c1c; font-weight: 800; font-size: 13px; }
        .journal-mark-empty { color: #d1d5db; font-weight: 700; }

        /* 🔧 NEW: колонка итоговой оценки в журнале */
        .journal-col-grade { width: 86px; text-align: center !important; background: #fdf2f8 !important; }
        .journal-grade { display: inline-flex; align-items: center; justify-content: center; min-width: 34px; height: 28px; border-radius: 8px; background: #fce7f3; color: #be185d; font-weight: 800; font-size: 14px; padding: 0 8px; }

        .submission-card { background: #fff; border-radius: 16px; border: 1px solid var(--line, #e5e7eb); overflow: hidden; margin-bottom: 16px; box-shadow: 0 2px 8px rgba(0,0,0,.03); }
        .submission-card-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 18px; border-bottom: 1px solid var(--line, #e5e7eb); flex-wrap: wrap; }
        .submission-card-body { padding: 16px 18px; }
        .submission-photo { width: 96px; height: 96px; object-fit: cover; border-radius: 10px; border: 1px solid #e5e7eb; cursor: pointer; transition: transform .15s; background: #f9fafb; }
        .submission-photo:hover { transform: scale(1.03); }

        .cal-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            margin-bottom: 10px;
        }
        .cal-header .btn-icon {
            width: 34px;
            height: 34px;
            border-radius: 10px;
        }
        .cal-grid {
            display: grid;
            grid-template-columns: repeat(7, minmax(0, 1fr));
            gap: 4px;
        }
        .cal-weekdays { margin-bottom: 4px; }
        .cal-weekday {
            text-align: center;
            font-size: 11px;
            font-weight: 700;
            color: var(--mute);
            text-transform: uppercase;
            letter-spacing: .03em;
            padding: 4px 0;
        }
        .cal-cell {
            display: flex;
            align-items: center;
            justify-content: center;
            height: 38px;
            padding: 0;
            border-radius: 10px;
            border: 1px solid var(--line);
            background: #fff;
            font-family: inherit;
            font-weight: 600;
            font-size: 13px;
            color: var(--ink);
            cursor: pointer;
            transition: background .15s, border-color .15s, transform .1s;
        }
        .cal-cell:hover:not(.existing):not(.empty):not(:disabled) {
            background: var(--lav-50);
            border-color: var(--lav-300);
        }
        .cal-cell.selected {
            background: var(--lav-500);
            border-color: var(--lav-500);
            color: #fff;
            box-shadow: 0 4px 10px -4px rgba(168,85,247,.6);
        }
        .cal-cell.existing {
            background: var(--cream-100);
            border-color: var(--line);
            color: var(--mute);
            cursor: not-allowed;
            opacity: .7;
        }
        .cal-cell.empty {
            background: transparent;
            border: none;
            cursor: default;
        }

        /* 🔧 П.6: на 320–420px разрешаем шапке переноситься, чтобы кнопка выхода не уезжала */
        @media (max-width: 420px) {
            header.glass > div > .flex {
                flex-wrap: wrap;
                row-gap: 8px;
            }
        }

        /* 🔧 NEW: скрытие панели заметок в модалке лекции */
        .lecture-notes-panel.is-hidden { display: none !important; }
        .lecture-modal-grid.notes-hidden { grid-template-columns: 1fr !important; }
    `;
    document.head.appendChild(style);
}

// ============ МОДАЛКА ПРОСМОТРА ФОТО ============
function openPhotoModal(src) {
    document.getElementById('photoModal')?.remove();
    const modal = document.createElement('div');
    modal.id = 'photoModal';
    modal.innerHTML = `
        <div class="modal-backdrop" onclick="if(event.target===this) this.remove()">
            <div class="relative max-w-5xl max-h-[92vh]">
                <img src="${src}" class="max-w-full max-h-[92vh] rounded-2xl shadow-2xl bg-white" />
                <button onclick="document.getElementById('photoModal').remove()"
                        class="btn-icon absolute -top-3 -right-3 shadow-lg"
                        style="background:var(--surface-1); border-radius:9999px;" title="Закрыть">
                    <i class="fas fa-times"></i>
                </button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

// ============ ШАПКА ============
function renderHeader() {
    if (!state.isAuthenticated) return '';

    const isTeacher = state.role === 'teacher';
    const homePage = isTeacher ? 'teacher-materials' : 'materials';
    const isDark = currentTheme() === 'dark';

    const navTeacher = [
        { page: 'teacher-students', icon: 'fa-clipboard-list', label: 'Журнал' },
        { page: 'teacher-materials', icon: 'fa-book', label: 'Материалы' },
        { page: 'teacher-submissions', icon: 'fa-camera', label: 'Проверка' },
        { page: 'teacher-leaderboard', icon: 'fa-trophy', label: 'Рейтинг' },
        { page: 'teacher', icon: 'fa-user-circle', label: 'Кабинет' }
    ];
    const navStudent = [
        { page: 'materials', icon: 'fa-book-open', label: 'Материалы', match: ['materials', 'activity'] },
        { page: 'leaderboard', icon: 'fa-trophy', label: 'Рейтинг' },
        { page: 'profile', icon: 'fa-user', label: 'Профиль' }
    ];

    const nav = isTeacher ? navTeacher : navStudent;
    const navHtml = nav.map(item => {
        const active = state.currentPage === item.page || (item.match && item.match.includes(state.currentPage));
        return `
            <button onclick="navigate('${item.page}')"
                    class="segmented-item ${active ? 'active' : ''}">
                <i class="fas ${item.icon}"></i>
                <span class="hidden sm:inline">${item.label}</span>
            </button>
        `;
    }).join('');

    return `
        <header class="sticky top-0 z-50 glass">
            <div style="max-width: var(--maxw); margin: 0 auto; padding: 12px var(--gutter);">
                <div class="flex items-center justify-between gap-4">
                    <button onclick="navigate('${homePage}')"
                            class="flex items-center gap-3 group"
                            style="background:transparent; border:none; cursor:pointer;">
                        <div class="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                             style="background: linear-gradient(135deg, var(--rose-400), var(--rose-600)); box-shadow: 0 8px 20px -6px rgba(219,39,119,.5);">
                            <i class="fas fa-shield-halved text-white"></i>
                        </div>
                        <div class="text-left hidden sm:block">
                            <div class="font-extrabold leading-tight" style="font-size: 1.1rem; color: var(--ink);">
                                Crypto<span style="color: var(--rose-500);">Lab</span>
                            </div>
                            <div class="text-[10px] uppercase tracking-wider font-semibold" style="color: var(--mute);">
                                ${isTeacher ? 'Преподаватель' : 'Студент'}
                            </div>
                        </div>
                    </button>
                    <div class="flex items-center gap-2 sm:gap-3">
                        <div class="segmented">${navHtml}</div>
                        <button onclick="toggleTheme()" class="btn-icon" title="Сменить тему">
                            <i class="fas fa-${isDark ? 'sun' : 'moon'}"></i>
                        </button>
                        <button onclick="logout()" class="btn-icon" title="Выйти">
                            <i class="fas fa-sign-out-alt"></i>
                        </button>
                    </div>
                </div>
            </div>
        </header>
    `;
}

// ============ ЛОГИН ============
function renderLoginPage() {
    const isStudent = state.loginRole === 'student';
    const loginLabel = isStudent ? 'Логин (Фамилия и имя)' : 'Логин преподавателя';
    return `
        <div class="min-h-screen flex items-center justify-center p-4 relative"
             style="background:
                 radial-gradient(700px 400px at 15% 15%, rgba(252, 231, 243, 0.7), transparent 60%),
                 radial-gradient(700px 400px at 85% 85%, rgba(243, 232, 255, 0.55), transparent 60%),
                 var(--cream-50);">
            <div class="relative w-full max-w-md z-10 fade-in">
                <div class="panel p-8">
                    <div class="text-center mb-8">
                        <div class="inline-flex items-center justify-center w-16 h-16 rounded-2xl mb-4 mx-auto"
                             style="background: linear-gradient(135deg, var(--rose-400), var(--rose-600)); box-shadow: 0 12px 28px -8px rgba(219,39,119,.5);">
                            <i class="fas fa-shield-halved text-white text-2xl"></i>
                        </div>
                        <h1 style="margin-bottom: 4px;">Вход в систему</h1>
                        <p class="text-mute text-sm">CryptoLab — учебная платформа</p>
                    </div>

                    <div class="segmented w-full mb-6" style="display:flex;">
                        <button type="button" onclick="switchLoginRole('student')"
                                class="segmented-item flex-1 justify-center ${isStudent ? 'active' : ''}">
                            <i class="fas fa-user-graduate"></i> Студент
                        </button>
                        <button type="button" onclick="switchLoginRole('teacher')"
                                class="segmented-item flex-1 justify-center ${!isStudent ? 'active' : ''}">
                            <i class="fas fa-chalkboard-teacher"></i> Преподаватель
                        </button>
                    </div>

                    <form id="loginForm" class="space-y-4">
                        <div id="loginError" class="hidden p-3 rounded-xl text-sm"
                             style="background:var(--coral-50); border:1px solid var(--coral-200); color:var(--coral-500);"></div>

                        <div class="form-group mb-0">
                            <label class="form-label">${loginLabel}</label>
                            <input type="text" id="loginUsername" class="form-input"
                                   placeholder="Иванов Иван" autocomplete="username" required />
                        </div>

                        <div class="form-group mb-0">
                            <label class="form-label">Пароль</label>
                            <input type="password" id="loginPassword" class="form-input"
                                   placeholder="••••••••" autocomplete="current-password" required />
                        </div>

                        <button type="submit" class="btn btn-primary btn-lg btn-block">
                            <i class="fas fa-sign-in-alt"></i> Войти
                        </button>

                        ${isStudent ? `
                        <div class="text-center pt-4" style="border-top:1px solid var(--line);">
                            <p class="text-mute text-sm">
                                Нет аккаунта?
                                <a href="#" onclick="event.preventDefault(); navigate('register')"
                                   class="font-semibold" style="color:var(--rose-500); text-decoration:none;">
                                    Создать аккаунт
                                </a>
                            </p>
                        </div>` : ''}
                    </form>
                </div>
            </div>
        </div>
    `;
}

function switchLoginRole(role) {
    state.loginRole = role;
    render();
}

// ============ РЕГИСТРАЦИЯ ============
function renderRegisterPage() {
    return `
        <div class="min-h-screen flex items-center justify-center p-4 relative"
             style="background:
                 radial-gradient(700px 400px at 15% 15%, rgba(243, 232, 255, 0.7), transparent 60%),
                 radial-gradient(700px 400px at 85% 85%, rgba(252, 231, 243, 0.55), transparent 60%),
                 var(--cream-50);">
            <div class="relative w-full max-w-md z-10 fade-in">
                <div class="panel p-8">
                    <div class="text-center mb-6">
                        <div class="inline-flex items-center justify-center w-16 h-16 rounded-2xl mb-4 mx-auto"
                             style="background: linear-gradient(135deg, var(--lav-400), var(--lav-600)); box-shadow: 0 12px 28px -8px rgba(168,85,247,.5);">
                            <i class="fas fa-user-plus text-white text-2xl"></i>
                        </div>
                        <h1 style="margin-bottom: 4px;">Регистрация</h1>
                        <p class="text-mute text-sm">Создайте аккаунт студента</p>
                    </div>

                    <div class="p-4 rounded-xl text-sm mb-6"
                         style="background: var(--rose-50); border: 1px solid var(--rose-200); color: var(--rose-700);">
                        <div class="font-bold flex items-center gap-2 mb-1">
                            <i class="fas fa-triangle-exclamation"></i> Важно запомнить
                        </div>
                        <div style="font-weight: 500; font-size: 13px; line-height: 1.5;">
                            Логин и пароль восстановить <b>невозможно</b> —
                            <b>запишите или сохраните</b> их в надёжном месте.
                        </div>
                        <div class="mt-2 pt-2" style="border-top: 1px solid var(--rose-200); font-size: 12px; line-height: 1.5;">
                            <b>Забыли пароль?</b> Обратитесь к преподавателю — он поможет восстановить доступ
                            к вашему профилю (вручную сбросит пароль или проверит, что вы не завели второй аккаунт).
                        </div>
                    </div>

                    <form id="registerForm" class="space-y-4">
                        <div id="registerError" class="hidden p-3 rounded-xl text-sm"
                             style="background:var(--coral-50); border:1px solid var(--coral-200); color:var(--coral-500);"></div>

                        <div class="form-group mb-0">
                            <label class="form-label">Фамилия и имя (это будет ваш логин)</label>
                            <input type="text" id="registerUsername" class="form-input"
                                   placeholder="Иванов Иван" autocomplete="username" required />
                            <div class="text-xs text-mute mt-1">
                                Сначала фамилия, затем имя. По этой записи вас будет видно в списке группы.
                            </div>
                        </div>

                        <div class="grid grid-cols-2 gap-3">
                            <div class="form-group mb-0">
                                <label class="form-label">Курс</label>
                                <select id="registerCourse" class="form-select" required
                                        onchange="updateRegisterSemesterOptions()">
                                    <option value="">Выбери</option>
                                    <option value="3">3</option>
                                    <option value="4">4</option>
                                </select>
                            </div>
                            <div class="form-group mb-0">
                                <label class="form-label">Семестр</label>
                                <select id="registerSemester" class="form-select" required>
                                    <option value="">Сначала курс</option>
                                </select>
                            </div>
                        </div>

                        <div class="form-group mb-0">
                            <label class="form-label">Пароль</label>
                            <input type="password" id="registerPassword" class="form-input"
                                   placeholder="минимум 6 символов" autocomplete="new-password" required />
                        </div>

                        <div class="form-group mb-0">
                            <label class="form-label">Подтверждение пароля</label>
                            <input type="password" id="registerConfirmPassword" class="form-input"
                                   placeholder="повтори пароль" autocomplete="new-password" required />
                        </div>

                        <button type="submit" class="btn btn-primary btn-lg btn-block">
                            <i class="fas fa-user-plus"></i> Создать аккаунт
                        </button>

                        <div class="text-center pt-4" style="border-top:1px solid var(--line);">
                            <p class="text-mute text-sm">
                                Есть аккаунт?
                                <a href="#" onclick="event.preventDefault(); navigate('login')"
                                   class="font-semibold" style="color:var(--rose-500); text-decoration:none;">
                                    Войти
                                </a>
                            </p>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    `;
}

function updateRegisterSemesterOptions() {
    const course = document.getElementById('registerCourse')?.value;
    const sem = document.getElementById('registerSemester');
    if (!sem) return;

    if (course === '3') {
        sem.innerHTML = '<option value="1">1 семестр</option><option value="2">2 семестр</option>';
    } else if (course === '4') {
        sem.innerHTML = '<option value="1">1 семестр</option>';
    } else {
        sem.innerHTML = '<option value="">Сначала курс</option>';
    }
}

// ============ ПРОФИЛЬ СТУДЕНТА ============
function renderProfilePage() {
    const meta = state.userMeta || {};
    const progress = Math.min(100, (state.experience / 500) * 100);

    return `
        <div class="page-wrap fade-in">
            <div class="page-header">
                <div class="page-header-icon"><i class="fas fa-user"></i></div>
                <div class="page-header-text">
                    <h1>Профиль</h1>
                    <p>Личные данные и безопасность аккаунта</p>
                </div>
            </div>

            <div class="grid md:grid-cols-5 gap-6">
                <div class="md:col-span-3">
                    <div class="panel">
                        <div class="panel-body">
                            <div class="flex items-center gap-4 mb-6">
                                <div class="w-16 h-16 rounded-2xl flex items-center justify-center shrink-0"
                                     style="background: linear-gradient(135deg, var(--rose-400), var(--rose-600)); box-shadow: 0 8px 20px -6px rgba(219,39,119,.5);">
                                    <i class="fas fa-user text-white text-2xl"></i>
                                </div>
                                <div class="min-w-0">
                                    <h2 class="text-xl font-extrabold text-ink truncate">
                                        ${escapeHtml(state.currentUser || '')}
                                    </h2>
                                    <p class="text-mute text-sm">
                                        Группа ${escapeHtml(meta.group || '').replace('-', '.')}
                                    </p>
                                </div>
                            </div>

                            <div class="p-5 rounded-2xl" style="background:var(--cream-50); border:1px solid var(--line);">
                                <div class="flex items-center justify-between mb-3">
                                    <span class="text-xs uppercase tracking-wider font-bold" style="color: var(--mute);">Опыт</span>
                                    <span class="font-extrabold" id="profileXPValue" style="font-size: 1.8rem; color: var(--rose-500); line-height: 1;">
                                        ${state.experience} <span style="font-size: .9rem;">XP</span>
                                    </span>
                                </div>
                                <div class="progress">
                                    <div class="progress-bar" id="profileXPBar" style="width:${progress}%"></div>
                                </div>
                                <div class="text-xs text-mute mt-2" id="profileXPText">
                                    ${state.experience} / 500 XP до следующего уровня
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="md:col-span-2">
                    <div class="panel">
                        <div class="panel-header">
                            <h3 class="flex items-center gap-2">
                                <i class="fas fa-key" style="color: var(--rose-400);"></i> Смена пароля
                            </h3>
                        </div>
                        <div class="panel-body">
                            <form id="changePasswordForm" class="space-y-4">
                                <div id="changePassError" class="hidden p-3 rounded-xl text-sm"
                                     style="background:var(--coral-50); border:1px solid var(--coral-200); color:var(--coral-500);"></div>
                                <div id="changePassSuccess" class="hidden p-3 rounded-xl text-sm"
                                     style="background:var(--mint-50); border:1px solid var(--mint-200); color:var(--mint-500);"></div>

                                <div class="form-group mb-0">
                                    <label class="form-label">Текущий пароль</label>
                                    <input type="password" id="currentPassword" class="form-input"
                                           placeholder="Введите текущий пароль" required />
                                </div>

                                <div class="form-group mb-0">
                                    <label class="form-label">Новый пароль</label>
                                    <input type="password" id="newPassword" class="form-input"
                                           placeholder="Минимум 6 символов" required />
                                </div>

                                <button type="submit" class="btn btn-primary btn-block">
                                    <i class="fas fa-save"></i> Обновить пароль
                                </button>
                            </form>
                        </div>
                    </div>
                </div>
            </div>

            <div class="panel mt-6">
                <div class="panel-header">
                    <h3 class="flex items-center gap-2" style="margin:0;">
                        <i class="fas fa-bolt" style="color: var(--rose-400);"></i>
                        Опыт — за что начислялся
                    </h3>
                </div>
                <div class="panel-body" id="studentXpHistory">
                    <div class="skeleton skeleton-line" style="width:50%;"></div>
                </div>
            </div>

            <div class="panel mt-6">
                <div class="panel-header">
                    <h3 class="flex items-center gap-2" style="margin:0;">
                        <i class="fas fa-clipboard-list" style="color: var(--rose-400);"></i>
                        Журнал (баллы и оценка)
                    </h3>
                </div>
                <div class="panel-body" id="studentJournal">
                    <div class="skeleton skeleton-line" style="width:50%;"></div>
                </div>
            </div>

            <!-- 🔧 NEW (III.C): заметки и вопросы на полях лекций -->
            <div class="panel mt-6">
                <div class="panel-header">
                    <h3 class="flex items-center gap-2" style="margin:0;">
                        <i class="fas fa-note-sticky" style="color: var(--rose-400);"></i>
                        Мои заметки к лекциям
                    </h3>
                </div>
                <div class="panel-body" id="studentNotesSummary">
                    <div class="skeleton skeleton-line" style="width:50%;"></div>
                </div>
            </div>
        </div>
    `;
}

async function loadProfile() {
    const { ok, data } = await api('/api/profile');
    if (ok) {
        if (data.username) state.currentUser = data.username;
        if (data.experience !== undefined) {
            state.baseExperience = Number(data.experience) || 0;
            state.experience = state.baseExperience;
        }
        if (data.group || data.course || data.semester) {
            state.userMeta = {
                group: data.group || (state.userMeta && state.userMeta.group) || '3-1',
                course: Number(data.course || (state.userMeta && state.userMeta.course) || 3),
                semester: Number(data.semester || (state.userMeta && state.userMeta.semester) || 1)
            };
        }
        const progress = Math.min(100, (state.experience / 500) * 100);
        const xpValEl = document.getElementById('profileXPValue');
        const xpBarEl = document.getElementById('profileXPBar');
        const xpTextEl = document.getElementById('profileXPText');
        if (xpValEl) xpValEl.innerHTML = `${state.experience} <span style="font-size: .9rem;">XP</span>`;
        if (xpBarEl) xpBarEl.style.width = `${progress}%`;
        if (xpTextEl) xpTextEl.textContent = `${state.experience} / 500 XP до следующего уровня`;
    }
    await loadXpHistory();
    await loadStudentJournal();
    // 🔧 NEW (III.C): сводка заметок
    renderStudentNotesSummary();
}

async function loadXpHistory() {
    const c = document.getElementById('studentXpHistory');
    if (!c) return;

    const { ok, data } = await api('/api/profile/xp-history');
    if (!ok) {
        c.innerHTML = '<div class="text-mute">Не удалось загрузить историю опыта</div>';
        return;
    }

    const items = data.items || [];
    if (!items.length) {
        c.innerHTML = '<div class="text-mute">Пока нет начислений опыта</div>';
        return;
    }

    // 🔧 FIX (П.15): responsive-table + data-label; статус и XP под названием
    c.innerHTML = `
        <div class="overflow-x-auto">
            <table class="data-table responsive-table">
                <thead>
                    <tr>
                        <th>Дата</th>
                        <th>Активность</th>
                        <th>Тип</th>
                    </tr>
                </thead>
                <tbody>
                    ${items.map(it => {
                        const cfg = TYPE_CONFIG[it.type] || TYPE_CONFIG.custom;
                        let statusBadge;
                        let xpBadge = '';
                        if (it.status === 'completed') {
                            statusBadge = `<span class="badge badge-mint"><i class="fas fa-check"></i> Пройдено</span>`;
                            if (it.earned_xp > 0) {
                                xpBadge = `<span class="badge badge-rose"><i class="fas fa-star"></i> +${it.earned_xp} XP</span>`;
                            }
                        } else if (it.status === 'pending') {
                            statusBadge = `<span class="badge badge-neutral"><i class="fas fa-clock"></i> На проверке</span>`;
                        } else {
                            statusBadge = `<span class="badge badge-coral"><i class="fas fa-times"></i> Не зачтено</span>`;
                        }
                        return `
                            <tr>
                                <td class="text-xs text-mute" data-label="Дата">${escapeHtml(formatDate(it.completed_at))}</td>
                                <td data-label="Активность">
                                    <div class="font-semibold text-ink">${escapeHtml(it.title)}</div>
                                    <div class="mt-1 flex gap-1 flex-wrap">${statusBadge}${xpBadge}</div>
                                </td>
                                <td class="text-xs text-mute" data-label="Тип">${cfg.label}</td>
                            </tr>`;
                    }).join('')}
                </tbody>
            </table>
        </div>
    `;
}

async function loadStudentJournal() {
    const c = document.getElementById('studentJournal');
    if (!c) return;

    const { ok, data } = await api('/api/profile/journal');
    if (!ok) {
        c.innerHTML = '<div class="text-mute">Не удалось загрузить журнал</div>';
        return;
    }

    const { total_points, grade, entries } = data;
    const journalPoints = Number(total_points) || 0;
    const baseXP = Number(state.baseExperience) || 0;

    const linkedXP = calcLinkedXP(baseXP);
    const effectivePoints = calcEffectivePoints(journalPoints);
    const effectiveGrade = calcGradeByPoints(effectivePoints);

    state.experience = linkedXP;
    const progress = Math.min(100, (linkedXP / 500) * 100);

    const xpValEl = document.getElementById('profileXPValue');
    const xpBarEl = document.getElementById('profileXPBar');
    const xpTextEl = document.getElementById('profileXPText');
    if (xpValEl) xpValEl.innerHTML = `${linkedXP} <span style="font-size: .9rem;">XP</span>`;
    if (xpBarEl) xpBarEl.style.width = `${progress}%`;
    if (xpTextEl) xpTextEl.textContent = `${linkedXP} / 500 XP до следующего уровня`;

    // 🔧 FIX (П.15): если записей ещё нет — не показываем «Оценка 0»
    const hasEntries = entries && entries.length > 0;
    if (!hasEntries) {
        c.innerHTML = `
            <div class="p-5 rounded-2xl text-sm"
                 style="background:var(--cream-50); border:1px dashed var(--line); color:var(--mute);">
                <i class="fas fa-info-circle mr-1"></i>
                Оценок пока нет. Как только преподаватель выставит первую отметку — она появится здесь.
            </div>`;
        return;
    }

    c.innerHTML = `
        <div class="flex items-center gap-3 mb-4 flex-wrap">
            <span class="badge badge-rose" style="padding:8px 14px; font-size:14px;">
                <i class="fas fa-star"></i> ${effectivePoints} балл.
            </span>
            <span class="badge badge-mint" style="padding:8px 14px; font-size:14px;">
                <i class="fas fa-medal"></i> Оценка: ${effectiveGrade}
            </span>
            <span class="badge badge-lav" style="padding:8px 14px; font-size:14px;">
                <i class="fas fa-bolt"></i> Опыт: ${linkedXP} XP
            </span>
        </div>
        <div class="overflow-x-auto">
            <table class="data-table responsive-table">
                <thead>
                    <tr>
                        <th>Дата</th>
                        <th>Баллы</th>
                        <th>Тип</th>
                        <th>Комментарий</th>
                    </tr>
                </thead>
                <tbody>
                    ${entries.map(e => `
                        <tr>
                            <td class="text-xs text-mute" data-label="Дата">${escapeHtml(formatLessonDate(e.lesson_date || e.created_at))}</td>
                            <td data-label="Баллы">
                                <span class="badge ${e.type === 'visit' ? 'badge-mint' : e.type === 'absent' ? 'badge-neutral' : 'badge-rose'}">
                                    ${e.type === 'absent' ? 'н' : `${e.points > 0 ? '+' : ''}${e.points}`}
                                </span>
                            </td>
                            <td class="text-xs text-mute" data-label="Тип">
                                ${e.type === 'visit' ? 'Посещение' : e.type === 'absent' ? 'Пропуск' : 'Активность'}
                            </td>
                            <td data-label="Комментарий">${escapeHtml(e.comment || '—')}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;
}

// 🔧 NEW (III.C): сводка заметок в профиле (серверные данные)
async function renderStudentNotesSummary() {
    const c = document.getElementById('studentNotesSummary');
    if (!c) return;
    const { ok, data } = await api('/api/lecture-notes');
    const notes = ok ? (data.notes || []) : [];
    if (!notes.length) {
        c.innerHTML = `<div class="text-sm" style="color: var(--mute);">
            <i class="fas fa-info-circle mr-1"></i>
            Заметок пока нет. Откройте лекцию и добавьте заметку — она появится здесь.
        </div>`;
        return;
    }
    c.innerHTML = `
        <div class="note-summary">
            <div class="note-summary-head">
                <div class="note-summary-title">
                    <i class="fas fa-list-check" style="color: var(--rose-400);"></i>
                    <span>Перед занятием — ${notes.length}</span>
                </div>
            </div>
            <div class="note-list">
                ${notes.map(n => `
                    <div class="note-card ${n.kind === 'question' ? 'is-question' : ''}">
                        <div class="note-avatar">
                            <i class="fas ${n.kind === 'question' ? 'fa-question' : 'fa-note-sticky'}"></i>
                        </div>
                        <div class="note-main">
                            <div class="note-meta">
                                <span class="note-lecture">${escapeHtml(n.lecture_title || 'Лекция')}</span>
                                ${n.page ? `<span class="note-page">стр. ${n.page}</span>` : ''}
                            </div>
                            <div class="note-text">${escapeHtml(n.text)}</div>
                        </div>
                        <div class="note-actions">
                            <button class="icon-btn" title="Удалить" onclick="deleteLectureNote(${n.id})">
                                <i class="fas fa-trash" style="font-size: 12px;"></i>
                            </button>
                        </div>
                    </div>`).join('')}
            </div>
        </div>`;
}

// legacy — оставлен, но не используется (заметки теперь на сервере)
function removeNote(noteId) {
    const notes = loadNotes().filter(n => n.id !== noteId);
    saveNotes(notes);
    renderStudentNotesSummary();
}

// ============ МАТЕРИАЛЫ СТУДЕНТА ============
function renderMaterialsPage() {
    const isCipherAllowed = state.userMeta && state.userMeta.group === '3-1';

    const filterBtn = (type, icon, label) => `
        <button onclick="setFilter('${type}')"
                class="tab-btn ${state.activityFilter === type ? 'active' : ''}">
            <i class="fas ${icon}"></i> ${label}
        </button>
    `;

    return `
        <div class="page-wrap fade-in">
            <div class="page-header">
                <div class="page-header-icon"><i class="fas fa-book-open"></i></div>
                <div class="page-header-text grow">
                    <h1>Учебный материал</h1>
                    <p>Группа ${state.userMeta ? escapeHtml(state.userMeta.group).replace('-', '.') : ''}</p>
                </div>
                <div class="chip" style="background: var(--rose-50); border-color: var(--rose-200); color: var(--rose-600); font-weight: 700; padding: 8px 14px;">
                    <i class="fas fa-star"></i> ${state.experience} XP
                </div>
            </div>
            <!-- 🔧 NEW: сценарии занятия от преподавателя — СВЕРХУ, как окошко перед лекцией -->
            <div id="scenariosForStudent" class="mb-6"></div>

            <!-- 🔧 NEW (III.A): план подготовки к следующей паре -->
            <div id="prepPlanContainer" class="mb-6"></div>

            <section class="page-section">
                <div class="flex items-center gap-3 mb-4">
                    <div class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                         style="background:var(--lav-100); color:var(--lav-500);">
                        <i class="fas fa-book"></i>
                    </div>
                    <h2 style="margin:0;">Теория</h2>
                </div>
                <div id="lecturesList"
                     class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-3">
                    ${skeletonCards(6)}
                </div>
            </section>

            <section class="page-section">
                <div class="flex items-center justify-between gap-3 mb-4 flex-wrap">
                    <div class="flex items-center gap-3">
                        <div class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                             style="background:var(--rose-100); color:var(--rose-500);">
                            <i class="fas fa-tasks"></i>
                        </div>
                        <h2 style="margin:0;">Активности</h2>
                    </div>
                </div>

                <div class="flex flex-wrap gap-2 mb-6" id="activityFilters">
                    ${filterBtn('all', 'fa-th-large', 'Все')}
                    ${filterBtn('custom', 'fa-pen-fancy', 'Задачи')}
                    ${isCipherAllowed ? filterBtn('cipher', 'fa-key', 'Шифры') : ''}
                    ${filterBtn('quiz', 'fa-question', 'Квизы')}
                    ${filterBtn('test', 'fa-square-check', 'Тесты')}
                    ${filterBtn('game', 'fa-dice', 'Своя игра')}
                </div>

                <div id="activitiesGrid"
                     class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-4">
                    ${skeletonCards(5)}
                </div>
            </section>
        </div>
    `;
}

async function loadMaterials() {
    if (!state.userMeta) return;

    const [lecRes, actRes, profRes] = await Promise.all([
        api(`/api/lectures?course=${state.userMeta.course}&semester=${state.userMeta.semester}`),
        api(`/api/activities?course=${state.userMeta.course}&semester=${state.userMeta.semester}`),
        api('/api/profile')
    ]);

    if (profRes.ok) {
        state.baseExperience = Number(profRes.data.experience) || 0;
        state.experience = state.baseExperience;
    }

    const lecContainer = document.getElementById('lecturesList');
    if (lecContainer) {
        if (!lecRes.ok || !lecRes.data.length) {
            lecContainer.innerHTML = emptyState(
                'fa-book',
                'Лекций пока нет',
                'Преподаватель ещё не добавил теоретический материал'
            );
        } else {
            // 🔧 FIX (П.10): natural-сортировка лекций
            const lecs = lecRes.data.slice().sort(naturalSort);
            // 🔧 NEW (П.5): для openRelatedTest
            _allLectures = lecs;
            lecContainer.innerHTML = lecs.map(l => {
                const hasFile = Number(l.has_file) === 1 || !!l.file_name;
                const fIcon = l.file_name
                    ? getFileIcon(l.file_name)
                    : { icon: 'fa-file-alt', color: 'text-lav-600', bg: 'bg-lav-50' };
                const extLabel = l.file_name
                    ? String(l.file_name).split('.').pop().toUpperCase()
                    : 'Текст';

                // 🔧 NEW (П.5): карточка-обёртка div, чтобы внутри была кнопка «Пройти тест»
                return `
                    <div class="tile-card text-left"
                         onclick="openLecture(${l.id})"
                         role="button" tabindex="0"
                         onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault(); openLecture(${l.id});}"
                         style="background:var(--lav-50); border:1px solid var(--lav-200); min-height: 140px; cursor:pointer;">
                        <div class="flex justify-between items-start z-10 relative">
                            <div class="tile-icon" style="background:var(--lav-100); color:var(--lav-500);">
                                <i class="fas ${fIcon.icon}"></i>
                            </div>
                            <span class="badge badge-lav">${hasFile ? extLabel : 'Текст'}</span>
                        </div>
                        <div class="z-10 relative">
                            <h3 class="font-bold text-ink text-sm line-clamp-2 leading-snug" style="margin:0;">
                                ${escapeHtml(l.title)}
                            </h3>
                            <div class="lecture-card-actions">
                                <button onclick="event.stopPropagation(); openRelatedTest(${l.id})"
                                        class="btn btn-secondary btn-sm">
                                    <i class="fas fa-square-check"></i> Пройти тест
                                </button>
                            </div>
                        </div>
                    </div>
                `;
            }).join('');
        }
    }

    _allActivities = actRes.ok ? actRes.data : [];
    renderActivityGrid();

    // 🔧 NEW (III.A): план подготовки с сервера
    const prepRes = await api('/api/student/prep-plan');
    state._prepPlan = prepRes.ok ? prepRes.data.plan : null;
    const prepContainer = document.getElementById('prepPlanContainer');
    if (prepContainer) prepContainer.innerHTML = renderPrepPlan();

    // 🔧 NEW: сценарии занятия от преподавателя
    const scenRes = await api('/api/student/scenarios');
    const scenContainer = document.getElementById('scenariosForStudent');
    if (scenContainer) {
        const scenarios = scenRes.ok ? (scenRes.data.scenarios || []) : [];
        scenContainer.innerHTML = renderStudentScenarios(scenarios);
    }

    // 🔧 NEW (П.10): возврат к открытой карточке
    restoreScrollIfNeeded();
}

// 🔧 NEW (III.A): план подготовки к следующей паре (данные преподавателя)
function renderPrepPlan() {
    const plan = state._prepPlan;

    // 🔧 скрываем план, если его дата уже прошла
    if (plan && plan.date) {
        const planDate = String(plan.date).slice(0, 10);
        if (planDate < todayISO()) {
            return '';
        }
    }

    if (!plan || !Array.isArray(plan.steps) || !plan.steps.length) {
        return `
        <div class="prep-plan">
            <div class="prep-plan-head">
                <div class="prep-plan-title">
                    <i class="fas fa-calendar-check"></i>
                    План подготовки к следующей паре
                </div>
                <div class="prep-plan-meta">
                    <span class="chip">Преподаватель ещё не добавил план</span>
                </div>
            </div>
        </div>`;
    }

    const stepsHtml = plan.steps.map((st, idx) => {
        const icon = st.lecture_id ? 'fa-book' : st.activity_id ? 'fa-tasks' : 'fa-note-sticky';
        return `
            <li class="prep-step">
                <div class="prep-step-icon"><i class="fas ${icon}"></i></div>
                <div class="prep-step-main">
                    <div class="prep-step-title">${escapeHtml(st.title || '')}</div>
                    <div class="prep-step-meta">
                        <span class="prep-step-time">
                            <i class="fas fa-hourglass-half"></i> ${escapeHtml(st.time || '')}
                        </span>
                    </div>
                </div>
                <button class="prep-step-action" onclick="executePrepStep(${idx})">
                    ${escapeHtml(st.action || 'Открыть')} <i class="fas fa-arrow-right"></i>
                </button>
            </li>`;
    }).join('');

    return `
        <div class="prep-plan">
            <div class="prep-plan-head">
                <div class="prep-plan-title">
                    <i class="fas fa-calendar-check"></i>
                    ${escapeHtml(plan.title || 'План подготовки к следующей паре')}
                </div>
                <div class="prep-plan-meta">
                    ${plan.date ? `
                        <span class="prep-plan-date">
                            <i class="fas fa-calendar-day"></i> ${escapeHtml(formatLessonDate(plan.date))}
                        </span>` : ''}
                </div>
            </div>
            <ol class="prep-steps">${stepsHtml}</ol>
        </div>`;
}

// 🔧 NEW: карточки сценариев для студента (окошко сверху перед лекциями)
function renderStudentScenarios(scenarios) {
    if (!Array.isArray(scenarios) || !scenarios.length) return '';

    const now = Date.now();
    const items = scenarios.map(sc => {
        const accepted = !!sc.accepted_at;
        let status = 'active';
        if (Number(sc.completed) === 1) status = 'completed';
        else if (!sc.accepted_at) status = 'new';
        else status = 'accepted';

        if (sc.deadline) {
            const dl = new Date(String(sc.deadline).replace(' ', 'T')).getTime();
            if (!isNaN(dl) && now > dl && status !== 'completed') status = 'expired';
        }

        const label = {
            new: 'Новое занятие',
            accepted: 'Вы приняли',
            completed: 'Выполнено',
            expired: 'Время истекло'
        }[status];

        const color = {
            new: 'var(--rose-500)',
            accepted: 'var(--lav-500)',
            completed: 'var(--mint-500)',
            expired: 'var(--coral-500)'
        }[status];

        const clickAction = accepted
            ? `openScenarioById(${sc.id})`
            : `acceptScenario(${sc.id})`;

        return `
            <div class="prep-step" style="cursor:pointer;" onclick="${clickAction}">
                <div class="prep-step-icon"><i class="fas fa-calendar-check" style="color:${color};"></i></div>
                <div class="prep-step-main">
                    <div class="prep-step-title">Занятие ${escapeHtml(formatLessonDate(sc.date))}</div>
                    <div class="prep-step-meta" style="display:flex; gap:10px; flex-wrap:wrap;">
                        <span style="color:${color}; font-weight:600;">${label}</span>
                        ${sc.xp > 0 ? `<span><i class="fas fa-star" style="color:var(--rose-400);"></i> ${sc.xp} XP</span>` : ''}
                        ${sc.deadline ? `<span><i class="fas fa-hourglass-half"></i> до ${escapeHtml(formatDate(sc.deadline))}</span>` : ''}
                    </div>
                </div>
                ${accepted
                    ? `<button class="prep-step-action" onclick="event.stopPropagation(); openScenarioById(${sc.id})">
                           Открыть <i class="fas fa-arrow-right"></i>
                       </button>`
                    : `<button class="prep-step-action" onclick="event.stopPropagation(); acceptScenario(${sc.id})">
                           Принял <i class="fas fa-check"></i>
                       </button>`}
            </div>`;
    }).join('');

    return `
        <div class="panel" style="border-color:var(--rose-200); box-shadow: 0 4px 16px -6px rgba(236,72,153,.2);">
            <div class="panel-header" style="background: linear-gradient(135deg, var(--rose-50), var(--surface-1));">
                <h2 class="flex items-center gap-3" style="margin:0; font-size:1.1rem;">
                    <div class="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                         style="background: var(--rose-100); color: var(--rose-500);">
                        <i class="fas fa-calendar-check"></i>
                    </div>
                    Занятия от преподавателя
                </h2>
            </div>
            <div class="panel-body">
                <div class="space-y-2">${items}</div>
            </div>
        </div>`;
}

async function executePrepStep(idx) {
    const plan = state._prepPlan;
    if (!plan || !plan.steps || !plan.steps[idx]) return;
    const st = plan.steps[idx];

    if (st.lecture_id) {
        await openLecture(Number(st.lecture_id));
        return;
    }
    if (st.activity_id) {
        openActivityCard(Number(st.activity_id));
        return;
    }
    if (st.type === 'note') {
        navigate('profile');
        return;
    }
    navigate('materials');
}

async function openLecture(id) {
    const { ok, data } = await api(`/api/lectures/${id}`);
    if (!ok) {
        alert('Не удалось загрузить лекцию');
        return;
    }
    // 🔧 NEW (III.C): сохраняем метаданные для заметок
    _currentLectureMeta = {
        id: Number(id),
        title: data.title || 'Лекция',
        fileName: data.file_name || null
    };
    if (data.file_name) {
        const fileUrl = `/lectures/${encodeURIComponent(data.file_name)}`;
        showLectureModal(data.title, fileUrl, data.content || '', data.file_name);
    } else {
        showLectureModal(data.title, null, data.content || 'Без текста', null);
    }
}

// 🔧 NEW (III.C): модалка лекции + боковая панель заметок
function showLectureModal(title, fileUrl, textContent, fileName) {
    closeLectureModal();

    const modal = document.createElement('div');
    modal.id = 'lectureModal';

    const isPdf = isPdfFile(fileName);
    const isImg = isImageFile(fileName);
    _pdfZoom = 1;

    let bodyHtml = '';
    if (fileUrl && isPdf) {
        bodyHtml = `
            <div id="pdfContainer"
                 class="modal-body flex flex-col items-center gap-6 relative"
                 style="background:var(--cream-100); overflow:auto; flex:1 1 auto;">
                <div class="pdf-zoom-bar"
                     style="position: sticky; top: 0; z-index: 20; align-self: flex-end;">
                    <button onclick="zoomPdf(-0.25)" title="Уменьшить"><i class="fas fa-minus"></i></button>
                    <span id="pdfZoomValue">100%</span>
                    <button onclick="zoomPdf(0.25)" title="Увеличить"><i class="fas fa-plus"></i></button>
                </div>
                <div class="absolute inset-0 flex items-center justify-center pointer-events-none z-10" id="pdfLoader">
                    <div class="card px-5 py-3 flex items-center gap-2 font-medium text-ink">
                        <i class="fas fa-spinner fa-spin" style="color:var(--rose-400);"></i>
                        Загрузка лекции...
                    </div>
                </div>
            </div>`;
    } else if (fileUrl && isImg) {
        bodyHtml = `
            <div class="modal-body flex flex-col items-center gap-4" style="background:var(--cream-100); overflow:auto; flex:1 1 auto;">
                <img src="${fileUrl}" class="max-w-full rounded-xl shadow-md bg-white" alt="${escapeHtml(fileName)}" />
                ${textContent ? `<p class="text-ink whitespace-pre-wrap leading-relaxed text-base" style="margin:0;">${escapeHtml(textContent)}</p>` : ''}
            </div>`;
    } else if (fileUrl) {
        const fIcon = getFileIcon(fileName) || { icon: 'fa-file', color: 'text-mute' };
        bodyHtml = `
            <div class="modal-body space-y-4" style="background:var(--cream-100); overflow:auto; flex:1 1 auto;">
                <div class="card p-5 flex items-center justify-between gap-4 flex-wrap">
                    <div class="flex items-center gap-3 min-w-0">
                        <div class="w-12 h-12 rounded-xl flex items-center justify-center text-2xl shrink-0" style="background:var(--lav-50); color:var(--lav-500);">
                            <i class="fas ${fIcon.icon}"></i>
                        </div>
                        <div class="min-w-0">
                            <div class="font-bold text-ink truncate">${escapeHtml(fileName)}</div>
                            <div class="text-xs text-mute">Файл лекции</div>
                        </div>
                    </div>
                    <a href="${fileUrl}" download="${escapeHtml(fileName || 'lecture')}" class="btn btn-secondary btn-sm shrink-0">
                        <i class="fas fa-download"></i> Скачать
                    </a>
                </div>
                ${textContent ? `<div class="card p-5"><p class="text-ink whitespace-pre-wrap leading-relaxed" style="margin:0;">${escapeHtml(textContent)}</p></div>` : ''}
            </div>`;
    } else {
        bodyHtml = `<div class="modal-body" style="overflow:auto; flex:1 1 auto;"><p class="text-ink whitespace-pre-wrap leading-relaxed text-lg" style="margin:0;">${escapeHtml(textContent || 'Без текста')}</p></div>`;
    }

    const actionsHtml = fileUrl
        ? `
            <a href="${fileUrl}" download="${escapeHtml(fileName || 'lecture')}" class="btn btn-secondary btn-sm">
                <i class="fas fa-download"></i> Скачать
            </a>
            <a href="${fileUrl}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">
                <i class="fas fa-external-link-alt"></i> Открыть
            </a>` : '';

    const notesToggleBtn = `
        <button id="lectureNotesToggle" onclick="toggleLectureNotes()" class="btn btn-secondary btn-sm" title="Показать/скрыть заметки">
            <i class="fas fa-columns"></i>
            <span class="hidden sm:inline">Заметки</span>
        </button>`;

    const noteBtn = `
        <button onclick="openNoteModal()" class="btn btn-secondary btn-sm" title="Заметка на полях">
            <i class="fas fa-note-sticky"></i>
            <span class="hidden sm:inline">Заметка</span>
        </button>`;

    modal.innerHTML = `
        <div class="modal-backdrop" onclick="if(event.target===this) closeLectureModal()">
            <div class="modal" style="max-width:1180px; height:92vh;">
                <div class="modal-header">
                    <h2 class="truncate" style="margin:0;">${escapeHtml(title)}</h2>
                    <div class="flex items-center gap-2 shrink-0">
                        ${notesToggleBtn}
                        ${noteBtn}
                        ${actionsHtml}
                        <button onclick="closeLectureModal()" class="btn-icon" title="Закрыть">
                            <i class="fas fa-times"></i>
                        </button>
                    </div>
                </div>
                <div class="lecture-modal-grid">
                    <div class="lecture-main-col">
                        ${bodyHtml}
                    </div>
                    <aside class="lecture-notes-panel" id="lectureNotesPanel">
                        <div class="lecture-notes-head">
                            <span><i class="fas fa-note-sticky" style="color:var(--rose-400);"></i> Заметки</span>
                            <div class="flex gap-1">
                                <button type="button" class="btn btn-secondary btn-sm" onclick="openNoteModal()" title="Новая заметка">+</button>
                                <button type="button" class="btn-icon" onclick="toggleLectureNotes()" title="Скрыть заметки">
                                    <i class="fas fa-times"></i>
                                </button>
                            </div>
                        </div>
                        <div class="lecture-notes-list" id="lectureNotesList">
                            <div class="text-xs text-mute">Загрузка…</div>
                        </div>
                        <div class="lecture-notes-form">
                            <div class="flex gap-2">
                                <input type="number" id="lectureNotePage" class="form-input" min="1"
                                       placeholder="Стр." style="width:80px;" />
                                <select id="lectureNoteKind" class="form-select" style="flex:1;">
                                    <option value="note">Заметка</option>
                                    <option value="question">Вопрос</option>
                                </select>
                            </div>
                            <textarea id="lectureNoteText" class="form-textarea" rows="2"
                                      placeholder="Текст заметки..."></textarea>
                            <button type="button" class="btn btn-primary btn-sm" onclick="addLectureNoteFromPanel()">
                                <i class="fas fa-plus"></i> Добавить
                            </button>
                        </div>
                    </aside>
                </div>
            </div>
        </div>
    `;

    document.body.appendChild(modal);

    // 🔧 на телефоне панель заметок по умолчанию скрыта
    if (window.innerWidth <= 900) {
        const panel = document.getElementById('lectureNotesPanel');
        const grid = modal.querySelector('.lecture-modal-grid');
        if (panel) panel.classList.add('is-hidden');
        if (grid) {
            grid.classList.add('notes-hidden');
            grid.style.gridTemplateColumns = '1fr';
        }
    }

    if (fileUrl && isPdf) renderPdfInModal(fileUrl);
    loadLectureNotes();
}

// 🔧 NEW: скрыть/показать панель заметок в модалке лекции
function toggleLectureNotes() {
    const panel = document.getElementById('lectureNotesPanel');
    const grid = document.querySelector('.lecture-modal-grid');
    if (!panel) return;

    const willHide = !panel.classList.contains('is-hidden');
    panel.classList.toggle('is-hidden', willHide);

    if (grid) {
        grid.classList.toggle('notes-hidden', willHide);
        grid.style.gridTemplateColumns = willHide ? '1fr' : '';
    }
}

// 🔧 NEW (III.C): загрузка заметок для текущей лекции
async function loadLectureNotes() {
    const list = document.getElementById('lectureNotesList');
    if (!list || !_currentLectureMeta) return;
    const { ok, data } = await api(`/api/lectures/${_currentLectureMeta.id}/notes`);
    if (!ok) {
        list.innerHTML = '<div class="text-xs text-mute">Не удалось загрузить заметки</div>';
        return;
    }
    const notes = data.notes || [];
    if (!notes.length) {
        list.innerHTML = '<div class="text-xs text-mute">Заметок пока нет</div>';
        return;
    }
    list.innerHTML = notes.map(n => `
        <div class="lecture-note-item ${n.kind === 'question' ? 'is-question' : ''}">
            <div class="lecture-note-meta">
                ${n.kind === 'question' ? '<span class="badge badge-lav">Вопрос</span>' : '<span class="badge badge-neutral">Заметка</span>'}
                ${n.page ? `<span class="note-page">стр. ${n.page}</span>` : ''}
                <button type="button" class="icon-btn" style="width:22px;height:22px;margin-left:auto;"
                        onclick="deleteLectureNote(${n.id})" title="Удалить">
                    <i class="fas fa-trash" style="font-size:10px;"></i>
                </button>
            </div>
            <div class="lecture-note-text">${escapeHtml(n.text)}</div>
        </div>`).join('');
}

async function addLectureNoteFromPanel() {
    if (!_currentLectureMeta) return;
    const textEl = document.getElementById('lectureNoteText');
    const pageEl = document.getElementById('lectureNotePage');
    const kindEl = document.getElementById('lectureNoteKind');
    const text = (textEl && textEl.value || '').trim();
    if (!text) return;
    const res = await api(`/api/lectures/${_currentLectureMeta.id}/notes`, {
        method: 'POST',
        body: JSON.stringify({
            text,
            page: pageEl && pageEl.value ? Number(pageEl.value) : null,
            kind: kindEl ? kindEl.value : 'note'
        })
    });
    if (!res.ok) {
        alert(res.data?.message || 'Не удалось сохранить заметку');
        return;
    }
    if (textEl) textEl.value = '';
    if (pageEl) pageEl.value = '';
    await loadLectureNotes();
    if (document.getElementById('studentNotesSummary')) renderStudentNotesSummary();
}

async function deleteLectureNote(id) {
    await api(`/api/lecture-notes/${id}`, { method: 'DELETE' });
    await loadLectureNotes();
    if (document.getElementById('studentNotesSummary')) renderStudentNotesSummary();
}

// 🔧 NEW (П.6): масштаб PDF в модалке
function zoomPdf(delta) {
    _pdfZoom = Math.max(0.5, Math.min(3, (_pdfZoom || 1) + delta));
    const pct = Math.round(_pdfZoom * 100);
    const container = document.getElementById('pdfContainer');
    const containerW = container ? Math.max(200, container.clientWidth - 48) : 800;
    const canvases = document.querySelectorAll('#pdfContainer canvas');
    canvases.forEach(c => {
        const aspect = c.height / c.width || 0.7;
        const w = Math.round(containerW * _pdfZoom);
        c.style.maxWidth = 'none';
        c.style.width = w + 'px';
        c.style.height = Math.round(w * aspect) + 'px';
    });
    const zoomEl = document.getElementById('pdfZoomValue');
    if (zoomEl) zoomEl.textContent = pct + '%';
}

async function renderPdfInModal(url) {
    const container = document.getElementById('pdfContainer');
    const loader = document.getElementById('pdfLoader');
    if (!container || !window.pdfjsLib) return;

    try {
        const pdf = await pdfjsLib.getDocument(url).promise;
        for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const viewport = page.getViewport({ scale: 1.5 });
            const canvas = document.createElement('canvas');
            canvas.height = viewport.height;
            canvas.width = viewport.width;
            canvas.className = 'max-w-full h-auto bg-white shadow-md rounded-lg';
            container.appendChild(canvas);
            await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
            if (i === 1 && loader) loader.style.display = 'none';
        }
    } catch (error) {
        if (loader) {
            loader.innerHTML = `
                <div class="card px-4 py-3 font-bold" style="color:var(--coral-500);">
                    <i class="fas fa-exclamation-triangle mr-2"></i>
                    Ошибка отображения PDF
                </div>`;
        }
    }
}

function closeLectureModal() {
    const m = document.getElementById('lectureModal');
    if (m) m.remove();
    if (_currentScenarioId) {
        const sid = _currentScenarioId;
        _currentScenarioId = null;
        openScenarioById(sid).catch(() => {});
    }
}

// 🔧 NEW (III.C): модалка заметки/вопроса к лекции
function openNoteModal() {
    if (!_currentLectureMeta) return;
    const { id, title } = _currentLectureMeta;

    document.getElementById('noteModal')?.remove();

    const modal = document.createElement('div');
    modal.id = 'noteModal';
    modal.innerHTML = `
        <div class="modal-backdrop" onclick="if(event.target===this) document.getElementById('noteModal').remove()">
            <div class="modal" style="max-width: 560px;">
                <div class="modal-header">
                    <h2 style="margin:0;">
                        <i class="fas fa-note-sticky" style="color:var(--rose-400);"></i>
                        Заметка на полях
                    </h2>
                    <button onclick="document.getElementById('noteModal').remove()" class="btn-icon">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="modal-body">
                    <div class="mb-4 text-sm text-mute">
                        Лекция: <b class="text-ink">${escapeHtml(title)}</b>
                    </div>

                    <div class="form-group">
                        <label class="form-label">Тип</label>
                        <div class="segmented" id="noteKindSegmented">
                            <button type="button" class="segmented-item active" data-note-kind="note"
                                    onclick="setNoteKind(this)">
                                <i class="fas fa-note-sticky"></i> Заметка
                            </button>
                            <button type="button" class="segmented-item" data-note-kind="question"
                                    onclick="setNoteKind(this)">
                                <i class="fas fa-question"></i> Вопрос преподавателю
                            </button>
                        </div>
                    </div>

                    <div class="form-group">
                        <label class="form-label">Страница (необязательно)</label>
                        <input type="number" id="notePageInput" class="form-input" min="1"
                               placeholder="Например, 12" />
                    </div>

                    <div class="form-group">
                        <label class="form-label">Текст</label>
                        <textarea id="noteTextInput" class="form-textarea" rows="4"
                                  placeholder="Что запомнить или что спросить у преподавателя"></textarea>
                    </div>

                    <div id="noteError" class="hidden text-sm" style="color: var(--coral-500);"></div>
                </div>
                <div class="modal-footer">
                    <button onclick="document.getElementById('noteModal').remove()" class="btn btn-ghost">
                        Отмена
                    </button>
                    <button onclick="saveNoteFromModal()" class="btn btn-primary">
                        <i class="fas fa-save"></i> Сохранить
                    </button>
                </div>
            </div>
        </div>`;
    document.body.appendChild(modal);
}

function setNoteKind(btn) {
    const parent = btn.parentElement;
    if (!parent) return;
    parent.querySelectorAll('.segmented-item').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
}

// 🔧 NEW: сохранение заметки через сервер
async function saveNoteFromModal() {
    if (!_currentLectureMeta) return;
    const textEl = document.getElementById('noteTextInput');
    const pageEl = document.getElementById('notePageInput');
    const kindEl = document.querySelector('#noteModal [data-note-kind].active');
    const text = (textEl && textEl.value || '').trim();
    if (!text) {
        const err = document.getElementById('noteError');
        if (err) {
            err.textContent = 'Введите текст заметки';
            err.classList.remove('hidden');
        }
        return;
    }
    const res = await api(`/api/lectures/${_currentLectureMeta.id}/notes`, {
        method: 'POST',
        body: JSON.stringify({
            text,
            page: pageEl && pageEl.value ? Number(pageEl.value) : null,
            kind: kindEl ? kindEl.dataset.noteKind : 'note'
        })
    });
    if (!res.ok) {
        alert(res.data?.message || 'Не удалось сохранить заметку');
        return;
    }
    document.getElementById('noteModal')?.remove();
    await loadLectureNotes();
    if (document.getElementById('studentNotesSummary')) renderStudentNotesSummary();
}

function setFilter(type) {
    state.activityFilter = type;
    document.querySelectorAll('#activityFilters .tab-btn').forEach(btn => {
        if ((btn.getAttribute('onclick') || '').includes(`'${type}'`)) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });
    renderActivityGrid();
}

function renderActivityGrid() {
    const grid = document.getElementById('activitiesGrid');
    if (!grid) return;

    let filtered = _allActivities.slice();
    if (state.activityFilter !== 'all') {
        filtered = filtered.filter(a => a.type === state.activityFilter);
    }
    // 🔧 FIX (П.10): natural-сортировка (сервер, возможно, не отсортировал)
    filtered.sort(naturalSort);

    if (!filtered.length) {
        grid.innerHTML = emptyState('fa-inbox', 'В этой категории пока пусто', 'Попробуйте выбрать другой фильтр');
        return;
    }

    grid.innerHTML = filtered.map(a => {
        const cfg = TYPE_CONFIG[a.type] || TYPE_CONFIG.custom;
        const fileIcon = getFileIcon(a.file_name);
        const status = a.status;

        let statusIcon = '';
        let statusLabel = '';
        if (status === 'completed') {
            statusIcon = `
                <div class="w-6 h-6 rounded-full bg-white flex items-center justify-center shadow-sm" title="Пройдено">
                    <i class="fas fa-check text-xs" style="color:var(--mint-500);"></i>
                </div>`;
            statusLabel = '<span class="badge badge-mint" style="font-size:9px; padding:1px 6px;"><i class="fas fa-check"></i> Пройдено</span>';
        } else if (status === 'pending') {
            statusIcon = `
                <div class="w-6 h-6 rounded-full bg-white flex items-center justify-center shadow-sm" title="На проверке">
                    <i class="fas fa-clock text-xs" style="color:var(--peach-500);"></i>
                </div>`;
            statusLabel = '<span class="badge badge-neutral" style="font-size:9px; padding:1px 6px;"><i class="fas fa-clock"></i> На проверке</span>';
        } else if (status === 'failed') {
            statusIcon = `
                <div class="w-6 h-6 rounded-full bg-white flex items-center justify-center shadow-sm" title="Не зачтено">
                    <i class="fas fa-times text-xs" style="color:var(--coral-500);"></i>
                </div>`;
            statusLabel = '<span class="badge badge-coral" style="font-size:9px; padding:1px 6px;"><i class="fas fa-times"></i> Не зачтено</span>';
        } else if (status === 'needs_revision') {
            statusIcon = `
                <div class="w-6 h-6 rounded-full bg-white flex items-center justify-center shadow-sm" title="На доработке">
                    <i class="fas fa-redo text-xs" style="color:#b45309;"></i>
                </div>`;
            statusLabel = '<span class="badge badge-warn" style="font-size:9px; padding:1px 6px;"><i class="fas fa-redo"></i> На доработке</span>';
        }

        // 🔧 NEW (П.10): data-activity-id для возврата к карточке + openActivityCard
        return `
            <button data-activity-id="${a.id}"
                    onclick="openActivityCard(${a.id})"
                    class="tile-card ${cfg.bg} ${cfg.border} border ${cfg.text} text-left">
                <div class="flex justify-between items-start z-10 relative">
                    <div class="tile-icon ${cfg.iconBg} shadow-sm">
                        <i class="fas ${cfg.icon}"></i>
                    </div>
                    <div class="flex items-center gap-1">
                        ${fileIcon ? `<div class="text-xl ${fileIcon.color}"><i class="fas ${fileIcon.icon}"></i></div>` : ''}
                        ${statusIcon}
                    </div>
                </div>

                <div class="z-10 relative">
                    <span class="text-[10px] uppercase tracking-wider font-bold opacity-70">${cfg.label}</span>
                    <h3 class="font-bold text-ink text-sm mt-1 line-clamp-2 leading-snug" style="margin:0;">
                        ${escapeHtml(a.title)}
                    </h3>
                    <div class="mt-2 flex items-center gap-1.5 flex-wrap">
                        <div class="inline-flex items-center gap-1 text-[11px] font-bold bg-white/80 rounded-full px-2 py-1 text-ink">
                            <i class="fas fa-star text-peach-400"></i> ${a.xp || 10} XP
                        </div>
                        ${statusLabel}
                    </div>
                </div>
            </button>
        `;
    }).join('');
}

// ============ СТРАНИЦА АКТИВНОСТИ (СТУДЕНТ) ============
function renderActivityPage() {
    return `
        <div class="page-wrap fade-in" style="max-width: 960px;">
            ${_currentScenarioId
                ? `<button onclick="openScenarioById(${_currentScenarioId})" class="btn btn-secondary btn-sm mb-4">
                       <i class="fas fa-arrow-left"></i> Назад к занятию
                   </button>`
                : `<button onclick="navigate('materials')" class="btn btn-ghost btn-sm mb-4">
                       <i class="fas fa-arrow-left"></i> Назад к материалам
                   </button>`}
            <div id="activityContent">
                <div class="panel">
                    <div class="panel-body">
                        <div class="skeleton skeleton-line" style="width:40%; height:20px;"></div>
                        <div class="skeleton skeleton-line mt-4" style="width:70%;"></div>
                        <div class="skeleton skeleton-line" style="width:90%;"></div>
                        <div class="skeleton skeleton-line short"></div>
                    </div>
                </div>
            </div>
        </div>
    `;
}

// 🔧 NEW (III.C): HTML-форма для custom-задачи (создание/редактирование pending)
function buildCustomFormHtml(data, isEdit, editableUntil) {
    const prevAnswer = data.answer_text || '';
    const prevExplanation = data.explanation || '';
    const countdown = isEdit && editableUntil
        ? `<div class="mb-3 text-sm">
               Время на редактирование: <span id="editCountdown" class="edit-countdown" data-until="${editableUntil}">--:--</span>
           </div>`
        : '';
    return `${countdown}
        <div class="mb-4 p-3 rounded-xl text-sm"
             style="background:var(--peach-50); border:1px solid var(--peach-200); color:var(--peach-700);">
            <i class="fas fa-info-circle"></i>
            Достаточно ввести ответ.
        </div>
        <div class="form-group">
            <label class="form-label">Введите ответ:</label>
            <input type="text" id="customAnswerInput" class="form-input" placeholder="Ваш ответ" value="${escapeHtml(prevAnswer)}" />
        </div>
        <div class="form-group">
            <label class="form-label">Пояснение решения (текст):</label>
            <textarea id="customExplanationInput" class="form-textarea" rows="4" placeholder="Опишите, как вы решали задачу">${escapeHtml(prevExplanation)}</textarea>
        </div>
        <div class="form-group">
            <label class="form-label">Фото решения:</label>
            <input type="file" id="taskPhotoInput" accept="image/*" multiple
                   class="form-input" style="padding: 8px 12px; font-size: 13px;" />
        </div>
        <button id="customSubmitBtn" onclick="submitCustomTask(${isEdit ? 'true' : 'false'})" class="btn btn-primary btn-lg btn-block">
            <i class="fas fa-paper-plane"></i> ${isEdit ? 'Сохранить изменения' : 'Отправить на проверку'}
        </button>
        <div id="customAnswerResult" class="mt-4"></div>`;
}

// 🔧 NEW (III.C): рендер секции custom-задачи в зависимости от статуса
function renderCustomActionHtml(data) {
    if (data.status === 'completed') {
        return `
            <div class="flex items-center gap-3 font-bold text-lg p-4 rounded-2xl"
                 style="background:var(--mint-50); border:1px solid var(--mint-200); color:var(--mint-500);">
                <i class="fas fa-check-circle text-2xl"></i> Задача решена
            </div>`;
    }

    if (data.status === 'pending') {
        const firstTime = data.first_submitted_at || data.completed_at;
        const timeLine = firstTime ? `<div class="text-xs text-mute mb-3">Отправлено: ${escapeHtml(formatDate(firstTime))}</div>` : '';
        if (data.can_edit) {
            return `
                <div class="mb-4 p-4 rounded-xl" style="background:var(--mint-50); border:1px solid var(--mint-200);">
                    <div class="font-bold text-ink mb-1">Работа отправлена на проверку</div>
                    <div class="text-sm text-mute">Вы можете редактировать решение, пока не истёк таймер (30 минут с первого отправления).</div>
                    ${timeLine}
                </div>
                ${buildCustomFormHtml(data, true, data.editable_until)}`;
        }
        return `
            <div class="p-5 rounded-2xl"
                 style="background:var(--peach-50); border:1px solid var(--peach-200); color:var(--peach-700);">
                <div class="flex items-center gap-2 font-bold text-lg mb-2">
                    <i class="fas fa-clock"></i> Отправлено на проверку преподавателю
                </div>
                ${timeLine}
                <div class="text-sm">Ответ: <b>${escapeHtml(data.answer_text || '—')}</b></div>
                ${data.explanation ? `<div class="text-sm mt-1">Пояснение: ${escapeHtml(data.explanation)}</div>` : ''}
                <div class="text-sm mt-2 text-mute">Время на редактирование истекло. Ожидайте проверки.</div>
            </div>`;
    }

    if (data.status === 'needs_revision') {
        const rev = data.revision || {};
        const criterion = rev.criterion || data.revision_criterion || '';
        const comment = rev.comment || data.revision_comment || '';
        return `
            <div class="revision-panel mb-4">
                <div class="revision-panel-head">
                    <div class="revision-status" style="color:#b45309;"><i class="fas fa-redo"></i> На доработке</div>
                </div>
                ${criterion ? `<div class="text-sm text-ink"><b>Критерий:</b> ${escapeHtml(criterion)}</div>` : ''}
                ${comment ? `<div class="text-sm text-ink"><b>Комментарий:</b> ${escapeHtml(comment)}</div>` : ''}
                <div class="p-3 rounded-xl" style="background:var(--surface-1); border:1px solid var(--line);">
                    <div class="text-xs uppercase font-bold text-mute mb-1">Ваш предыдущий ответ</div>
                    <div class="font-bold text-ink" style="overflow-wrap:anywhere;">${escapeHtml(data.answer_text || '—')}</div>
                    ${data.explanation ? `<div class="text-xs uppercase font-bold text-mute mt-2 mb-1">Предыдущее пояснение</div>
                    <div class="text-ink whitespace-pre-wrap" style="font-size:13px;">${escapeHtml(data.explanation)}</div>` : ''}
                </div>
            </div>
            ${buildCustomFormHtml(data, false, null)}`;
    }

    const failedNote = data.status === 'failed'
        ? `<div class="mb-4 p-3 rounded-xl text-sm" style="background:var(--coral-50); border:1px solid var(--coral-200); color:var(--coral-500);">
               <i class="fas fa-times-circle mr-1"></i> Преподаватель не зачёл предыдущую попытку. Попробуйте ещё раз.
           </div>`
        : '';
    return failedNote + buildCustomFormHtml(data, false, null);
}

// 🔧 NEW (III.C): таймер редактирования pending
function startEditCountdown() {
    if (_editCountdownInterval) { clearInterval(_editCountdownInterval); _editCountdownInterval = null; }
    const el = document.getElementById('editCountdown');
    if (!el) return;
    const end = new Date(el.dataset.until).getTime();
    const tick = () => {
        const diff = end - Date.now();
        if (diff <= 0) {
            el.textContent = 'время истекло';
            el.classList.add('expired');
            const btn = document.getElementById('customSubmitBtn');
            if (btn) btn.disabled = true;
            clearInterval(_editCountdownInterval);
            _editCountdownInterval = null;
        } else {
            const m = Math.floor(diff / 60000);
            const s = Math.floor((diff % 60000) / 1000);
            el.textContent = `${m}:${String(s).padStart(2, '0')}`;
        }
    };
    tick();
    _editCountdownInterval = setInterval(tick, 1000);
}

async function loadActivity() {
    if (!state.activityId) { navigate('materials', {}, { replace: true }); return; }

    const { ok, data } = await api(`/api/activities/${state.activityId}`);
    const container = document.getElementById('activityContent');
    if (!container) return;

    // 🔧 NEW (III.C): сброс таймера редактирования при перезагрузке
    if (_editCountdownInterval) { clearInterval(_editCountdownInterval); _editCountdownInterval = null; }

    if (!ok) {
        container.innerHTML = `
            <div class="panel p-8 text-center" style="color:var(--coral-500);">
                <i class="fas fa-exclamation-triangle text-3xl mb-3"></i>
                <div class="font-bold">Не удалось загрузить активность</div>
            </div>`;
        return;
    }

    _currentActivityData = data;

    const cfg = TYPE_CONFIG[data.type] || TYPE_CONFIG.custom;
    const fileIcon = data.file_name ? getFileIcon(data.file_name) : null;
    const isTest = data.type === 'test' || data.type === 'quiz';
    const isCustom = data.type === 'custom';

    let downloadBtn = '';
    if (data.file_data && data.file_name) {
        downloadBtn = `
            <div class="mt-6 p-4 rounded-2xl flex items-center justify-between gap-4 flex-wrap"
                 style="border:1px solid var(--line); background:var(--cream-50);">
                <div class="flex items-center gap-3 min-w-0">
                    <div class="w-12 h-12 rounded-xl flex items-center justify-center text-2xl shrink-0"
                         style="background:var(--lav-50); color:var(--lav-500);">
                        <i class="fas ${fileIcon.icon}"></i>
                    </div>
                    <div class="min-w-0">
                        <div class="font-bold text-ink truncate">${escapeHtml(data.file_name)}</div>
                        <div class="text-xs text-mute">Прикрепленный файл</div>
                    </div>
                </div>
                <a href="data:application/octet-stream;base64,${data.file_data}"
                   download="${escapeHtml(data.file_name)}"
                   class="btn btn-secondary btn-sm shrink-0">
                    <i class="fas fa-download"></i> Скачать
                </a>
            </div>`;
    } else if (data.file_name) {
        downloadBtn = `
            <div class="mt-6 p-4 rounded-2xl flex items-center justify-between gap-4 flex-wrap"
                 style="border:1px solid var(--line); background:var(--cream-50);">
                <div class="flex items-center gap-3 min-w-0">
                    <div class="w-12 h-12 rounded-xl flex items-center justify-center text-2xl shrink-0"
                         style="background:var(--lav-50); color:var(--lav-500);">
                        <i class="fas ${fileIcon.icon}"></i>
                    </div>
                    <div class="min-w-0">
                        <div class="font-bold text-ink truncate">${escapeHtml(data.file_name)}</div>
                        <div class="text-xs text-mute">Файл из папки tasks</div>
                    </div>
                </div>
                <a href="/tasks/${encodeURIComponent(data.file_name)}"
                   target="_blank"
                   class="btn btn-secondary btn-sm shrink-0">
                    <i class="fas fa-download"></i> Скачать
                </a>
            </div>`;
    }

    let photoBlock = '';
    if (isCustom) {
        // 🔧 FIX (П.12): после сдачи не просим фото
        const submitted = ['pending', 'completed', 'needs_revision'].includes(data.status);
        const hintText = submitted ? '' : 'Прикрепите фото решения при отправке задачи.';
        photoBlock = `
            <div class="mt-6 p-4 rounded-2xl"
                 style="border:1px solid var(--line); background:var(--cream-50);">
                <h3 class="font-bold text-ink mb-3 flex items-center gap-2">
                    <i class="fas fa-camera" style="color:var(--rose-400);"></i> Фото решения
                </h3>
                <div id="photosList" class="flex flex-wrap gap-2 mb-2"></div>
                ${hintText ? `<div class="photo-hint text-sm text-mute">${hintText}</div>` : ''}
            </div>`;
    }

    let actionHtml = '';

    if (isTest) {
        const alreadyNote = data.completed
            ? `<div class="mb-4 p-3 rounded-xl text-sm"
                    style="background:var(--mint-50); border:1px solid var(--mint-200); color:var(--mint-500);">
                   <i class="fas fa-info-circle mr-1"></i>
                   Вы уже проходили этот тест. Повторное прохождение не начисляет XP.
               </div>` : '';

        const timerHtml =
            data.type === 'quiz' && data.time_limit
                ? `<div class="mb-4 p-3 rounded-xl text-center font-bold text-xl"
                        style="background:var(--rose-50); border:1px solid var(--rose-200); color:var(--rose-600);">
                       Осталось: <span id="quizTimer">--:--</span>
                   </div>` : '';

        const questionsHtml = (data.questions || []).map((q, i) => {
            const isText = (q.question_type || 'choice') === 'text';
            let body = '';
            if (isText) {
                body = `<textarea name="q_${q.id}" rows="2" class="form-textarea" placeholder="Введите ответ"></textarea>`;
            } else {
                body = (q.options || []).map((opt, optIdx) => `
                    <label class="flex items-center gap-3 p-3 rounded-xl cursor-pointer transition"
                           style="background:var(--white); border:1px solid var(--line);">
                        <input type="radio" name="q_${q.id}" value="${optIdx}" class="form-radio" />
                        <span class="text-ink" style="overflow-wrap: anywhere;">${escapeHtml(opt)}</span>
                    </label>`).join('');
            }
            return `
                <div class="p-4 rounded-xl" data-test-qid="${q.id}" style="background:var(--cream-50); border:1px solid var(--line);">
                    <div class="test-question-text font-bold text-ink mb-3 text-lg" style="overflow-wrap: anywhere;">
                        <span class="chip" style="margin-right:8px;">#${i + 1}</span> ${escapeHtml(q.text)}
                    </div>
                    <div class="space-y-2">${body}</div>
                </div>`;
        }).join('');

        actionHtml = `
            ${alreadyNote}
            <div>
                ${timerHtml}
                <div class="space-y-4" id="testQuestions">${questionsHtml}</div>
            </div>
            <button onclick="submitTestAnswers()" class="btn btn-primary btn-lg btn-block mt-4">
                <i class="fas fa-paper-plane"></i> Отправить ответы
            </button>
            <div id="testResult" class="mt-4"></div>`;
    } else if (isCustom) {
        // 🔧 NEW (III.C): вся custom-логика делегируется в renderCustomActionHtml
        actionHtml = renderCustomActionHtml(data);
    } else if (data.status === 'completed') {
        actionHtml = `
            <div class="flex items-center gap-3 font-bold text-lg p-4 rounded-2xl"
                 style="background:var(--mint-50); border:1px solid var(--mint-200); color:var(--mint-500);">
                <i class="fas fa-check-circle text-2xl"></i>
                Задача решена
            </div>`;
    } else if (data.status === 'pending') {
        actionHtml = `
            <div class="p-5 rounded-2xl"
                 style="background:var(--peach-50); border:1px solid var(--peach-200); color:var(--peach-700);">
                <div class="flex items-center gap-2 font-bold text-lg mb-2">
                    <i class="fas fa-clock"></i> Отправлено на проверку преподавателю
                </div>
                <div class="text-sm">Ответ: <b>${escapeHtml(data.answer_text || '—')}</b></div>
                ${data.explanation ? `<div class="text-sm mt-1">Пояснение: ${escapeHtml(data.explanation)}</div>` : ''}
                <div class="text-sm mt-2 text-mute">Опыт будет начислен после проверки.</div>
            </div>`;
    } else {
        actionHtml = `
            <button onclick="completeActivity()" class="btn btn-primary btn-lg btn-block">
                <i class="fas fa-check"></i> Отметить как выполненное
            </button>`;
    }

    const statusBadgeHeader = (() => {
        if (data.status === 'completed') return '<span class="badge badge-mint"><i class="fas fa-check"></i> Пройдено</span>';
        if (data.status === 'pending') return '<span class="badge badge-neutral"><i class="fas fa-clock"></i> На проверке</span>';
        if (data.status === 'failed') return '<span class="badge badge-coral"><i class="fas fa-times"></i> Не зачтено</span>';
        if (data.status === 'needs_revision') return '<span class="badge badge-warn"><i class="fas fa-redo"></i> На доработке</span>';
        return '';
    })();

    container.innerHTML = `
        <div class="panel">
            <div class="p-6 sm:p-8"
                 style="border-bottom:1px solid var(--line); background: linear-gradient(135deg, var(--cream-50), var(--surface-1));">
                <div class="inline-flex items-center gap-2 mb-3 flex-wrap">
                    <span class="badge ${cfg.badge}"><i class="fas ${cfg.icon}"></i> ${cfg.label}</span>
                    <span class="badge badge-rose"><i class="fas fa-star"></i> ${data.xp || 10} XP</span>
                    ${statusBadgeHeader}
                </div>
                <h1 style="margin:0; font-size: 1.9rem;">${escapeHtml(data.title)}</h1>
            </div>
            <div class="p-6 sm:p-8">
                <p class="text-ink whitespace-pre-wrap leading-relaxed" style="font-size: 1.05rem; margin:0;">
                    ${escapeHtml(data.description || 'Без описания')}
                </p>
                ${downloadBtn}
                ${photoBlock}
                <div class="mt-8 pt-6" style="border-top:1px solid var(--line);" id="activityAction">
                    ${actionHtml}
                </div>
            </div>
        </div>`;

    if (data.type === 'quiz' && data.time_limit) startQuizTimer(data.time_limit);

    if (isCustom) {
        loadTaskPhotos();
        startEditCountdown();
    }

  // 🔧 FIX (П.13): восстановление черновика и подписка на изменения для теста/квиза
    if (isTest) {
        const questions = data.questions || [];
        const draft = loadTestDraft();
        if (draft) {
            const restored = restoreTestDraft(draft, questions);
            if (restored > 0) {
                const note = document.createElement('div');
                note.className = 'mb-4 p-3 rounded-xl text-sm';
                note.style.background = 'var(--peach-50)';
                note.style.border = '1px solid var(--peach-200)';
                note.style.color = 'var(--peach-700)';
                note.innerHTML = `<i class="fas fa-info-circle mr-1"></i> Восстановлены сохранённые ответы (${restored}). Продолжите попытку или измените ответы.`;
                const qContainer = document.getElementById('testQuestions');
                if (qContainer && qContainer.parentNode) {
                    qContainer.parentNode.insertBefore(note, qContainer);
                }
            }
        }
        // Подписка на изменения
        questions.forEach(q => {
            const isText = (q.question_type || 'choice') === 'text';
            if (isText) {
                const el = document.querySelector(`[name="q_${q.id}"]`);
                if (el) el.addEventListener('input', saveTestDraft);
            } else {
                document.querySelectorAll(`input[name="q_${q.id}"]`).forEach(r => {
                    r.addEventListener('change', saveTestDraft);
                });
            }
        });
        // 🔧 NEW (5.2): делегирование на контейнер вопросов
        const testQuestionsEl = document.getElementById('testQuestions');
        if (testQuestionsEl) {
            testQuestionsEl.addEventListener('input', saveTestDraft);
            testQuestionsEl.addEventListener('change', saveTestDraft);
        }
    }
}

function startQuizTimer(seconds) {
    if (quizTimerInterval) clearInterval(quizTimerInterval);
    quizTimeLeft = seconds;
    const timerEl = document.getElementById('quizTimer');
    if (timerEl) timerEl.textContent = formatTime(quizTimeLeft);
    quizTimerInterval = setInterval(() => {
        quizTimeLeft--;
        if (timerEl) timerEl.textContent = formatTime(quizTimeLeft);
        if (quizTimeLeft <= 0) {
            clearInterval(quizTimerInterval);
            quizTimerInterval = null;
            submitTestAnswers(true);
        }
    }, 1000);
}

function applyTestResults(questions, details) {
    if (!Array.isArray(details) || !details.length) return;
    const detailsMap = new Map();
    for (const d of details) detailsMap.set(Number(d.id), d);

    for (const q of questions) {
        const d = detailsMap.get(Number(q.id));
        if (!d) continue;
        const card = document.querySelector(`[data-test-qid="${q.id}"]`);
        if (!card) continue;

        const isText = (q.question_type || 'choice') === 'text';
        let correctText = '';
        if (isText) {
            correctText = d.correct_answer || '';
        } else {
            const idx = Number(d.correct_answer);
            correctText = (q.options && q.options[idx] !== undefined) ? q.options[idx] : '';
        }

        const old = card.querySelector('.test-q-result');
        if (old) old.remove();

        const mark = document.createElement('div');
        mark.className = 'test-q-result mt-3 pt-3 text-sm';
        mark.style.borderTop = '1px solid var(--line)';
        if (d.is_correct) {
            mark.innerHTML = `<div style="color:var(--mint-500); font-weight:700;"><i class="fas fa-check-circle"></i> Верно</div>`;
        } else {
            mark.innerHTML = `
                <div style="color:var(--coral-500); font-weight:700;"><i class="fas fa-times-circle"></i> Неверно</div>
                <div class="mt-1 text-ink">Правильный ответ: <b>${escapeHtml(String(correctText))}</b></div>`;
        }
        card.appendChild(mark);
    }
}

function resetTestForm() {
    if (!_currentActivityData || !_currentActivityData.questions) return;
    for (const q of _currentActivityData.questions) {
        const isText = (q.question_type || 'choice') === 'text';
        if (isText) {
            const el = document.querySelector(`[name="q_${q.id}"]`);
            if (el) el.value = '';
        } else {
            document.querySelectorAll(`input[name="q_${q.id}"]`).forEach(r => { r.checked = false; });
        }
        const card = document.querySelector(`[data-test-qid="${q.id}"]`);
        if (card) {
            const old = card.querySelector('.test-q-result');
            if (old) old.remove();
        }
    }
    const resultDiv = document.getElementById('testResult');
    if (resultDiv) resultDiv.innerHTML = '';
}

// 🔧 NEW (III.B): тренировка по ошибкам (без оценки и без XP)
function startPractice() {
    if (!_currentActivityData || !_currentActivityData.questions) return;
    const qids = (state._lastFailedQuestionIds || []).map(Number);
    if (!qids.length) {
        alert('Нет вопросов для повторения');
        return;
    }

    const detailsMap = new Map();
    (state._lastTestDetails || []).forEach(d => detailsMap.set(Number(d.id), d));

    const failed = _currentActivityData.questions
        .map((q, idx) => ({ q, idx: idx + 1 }))
        .filter(item => qids.includes(Number(item.q.id)));

    if (!failed.length) { alert('Нет вопросов для повторения'); return; }

    document.getElementById('practiceModal')?.remove();

    const modal = document.createElement('div');
    modal.id = 'practiceModal';
    modal.innerHTML = `
        <div class="modal-backdrop" onclick="if(event.target===this) document.getElementById('practiceModal').remove()">
            <div class="modal" style="max-width: 720px;">
                <div class="modal-header">
                    <h2 style="margin:0;">
                        <i class="fas fa-lightbulb" style="color:var(--rose-400);"></i>
                        Повторить за 5 минут
                    </h2>
                    <button onclick="document.getElementById('practiceModal').remove()" class="btn-icon">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="modal-body">
                    <p class="text-mute text-sm mb-4">
                        Разбор вопросов, в которых вы ошиблись. Тренировка не влияет на рейтинг и не начисляет XP.
                    </p>
                    <div class="space-y-4">
                        ${failed.map(({ q, idx }) => {
                            const d = detailsMap.get(Number(q.id)) || {};
                            const isText = (q.question_type || 'choice') === 'text';
                            let correctText = '';
                            if (isText) {
                                correctText = d.correct_answer || '';
                            } else {
                                const cIdx = Number(d.correct_answer);
                                correctText = (q.options && q.options[cIdx] !== undefined) ? q.options[cIdx] : '';
                            }
                            const userAnswer = d.user_answer !== undefined ? d.user_answer : null;
                            let userAnswerText = '';
                            if (userAnswer !== null) {
                                if (isText) userAnswerText = String(userAnswer);
                                else {
                                    const uIdx = Number(userAnswer);
                                    userAnswerText = (q.options && q.options[uIdx] !== undefined) ? q.options[uIdx] : '—';
                                }
                            }

                            return `
                                <div class="p-4 rounded-xl" style="background:var(--cream-50); border:1px solid var(--line);">
                                    <div class="font-bold text-ink mb-2" style="overflow-wrap: anywhere;">
                                        <span class="chip" style="margin-right:8px;">#${idx}</span>
                                        ${escapeHtml(q.text)}
                                    </div>
                                    ${userAnswer !== null ? `
                                        <div class="text-sm mb-1" style="color:var(--coral-500);">
                                            <i class="fas fa-times-circle"></i> Ваш ответ: <b>${escapeHtml(userAnswerText || '—')}</b>
                                        </div>` : ''}
                                    <div class="text-sm" style="color:var(--mint-500);">
                                        <i class="fas fa-check-circle"></i> Правильный ответ: <b>${escapeHtml(String(correctText))}</b>
                                    </div>
                                </div>`;
                        }).join('')}
                    </div>
                </div>
                <div class="modal-footer">
                    <button onclick="openRelatedLecturePDF()" class="btn btn-secondary">
                        <i class="fas fa-book-open"></i> Открыть лекцию (PDF)
                    </button>
                    <button onclick="document.getElementById('practiceModal').remove()"
                            class="btn btn-primary">
                        Понятно
                    </button>
                </div>
            </div>
        </div>`;
    document.body.appendChild(modal);
}

// 🔧 NEW (5.7): открыть связанную лекцию в PDF (для практики)
async function openRelatedLecturePDF() {
    document.getElementById('practiceModal')?.remove();
    if (!_currentActivityData) return;
    const title = _currentActivityData.title || '';
    const meta = state.userMeta || {};
    const res = await api(`/api/lectures?course=${meta.course}&semester=${meta.semester}`);
    if (!res.ok || !res.data.length) { navigate('materials'); return; }
    const lectures = res.data.slice().sort(naturalSort);
    const norm = s => String(s || '').toLowerCase().replace(/^тест:\s*/, '').replace(/^\d+\.\s*/, '').trim();
    let match = lectures.find(l => norm(l.title) === norm(title));
    if (!match) {
        const m = String(title).match(/^\s*(\d+)/);
        if (m) match = lectures.find(l => String(l.title).trim().startsWith(m[1] + '.'));
    }
    if (!match) match = lectures[0];
    await openLecture(match.id);
}

async function submitTestAnswers(auto = false) {
    if (quizTimerInterval) { clearInterval(quizTimerInterval); quizTimerInterval = null; }

    if (!_currentActivityData || !_currentActivityData.questions) return;
    const questions = _currentActivityData.questions;

    const answers = questions.map(q => {
        const isText = (q.question_type || 'choice') === 'text';
        if (isText) {
            const el = document.querySelector(`[name="q_${q.id}"]`);
            return { id: q.id, answer: el ? el.value.trim() : '' };
        }
        const checked = document.querySelector(`input[name="q_${q.id}"]:checked`);
        return { id: q.id, answer: checked ? Number(checked.value) : -1 };
    });

    if (!auto) {
        const hasEmpty = answers.some(a => a.answer === -1 || a.answer === '' || a.answer === null);
        if (hasEmpty) { alert('Ответьте на все вопросы!'); return; }
    }

    const elapsed = _currentActivityData.time_limit ? _currentActivityData.time_limit - quizTimeLeft : undefined;

    const res = await api(`/api/activities/${state.activityId}/complete`, {
        method: 'POST',
        body: JSON.stringify({ answers, elapsed })
    });

    const resultDiv = document.getElementById('testResult');
    const actionDiv = document.getElementById('activityAction');

    applyTestResults(questions, res.data?.details || []);

    // 🔧 NEW (III.B): сохраняем детали и failed-ids для тренировки
    if (Array.isArray(res.data?.details)) {
        state._lastTestDetails = res.data.details;
        state._lastFailedQuestionIds = res.data.details
            .filter(d => !d.is_correct)
            .map(d => Number(d.id));
    }

    if (!res.ok) {
        if (resultDiv) {
            resultDiv.innerHTML = `
                <div class="p-5 rounded-2xl text-center"
                     style="background:var(--coral-50); border:1px solid var(--coral-200); color:var(--coral-500);">
                    <div class="font-bold text-lg mb-1">${res.data.message || 'Тест не пройден'}</div>
                    <div>Правильных ответов: <strong>${res.data.score || 0}%</strong> (нужно 70%)</div>
                    <div class="mt-3 flex items-center justify-center gap-2 flex-wrap">
                        <button onclick="resetTestForm()" class="btn btn-danger">
                            <i class="fas fa-redo"></i> Попробовать снова
                        </button>
                        ${state._lastFailedQuestionIds.length ? `
                        <button onclick="startPractice()" class="btn btn-secondary">
                            <i class="fas fa-lightbulb"></i> Повторить за 5 минут
                        </button>` : ''}
                    </div>
                </div>`;
        }
    } else {
        if (res.data.xp) {
            state.baseExperience += Number(res.data.xp) || 0;
            state.experience = state.baseExperience;
        }
        // 🔧 FIX (П.13): успешная сдача — черновик больше не нужен
        clearTestDraft();

        // 🔧 FIX (П.14): показываем «X из Y», номера вопросов с ошибками, отличие повторной попытки
        const details = Array.isArray(res.data.details) ? res.data.details : [];
        const total = details.length || questions.length;
        const correct = details.filter(d => d.is_correct).length;
        const failedIds = details.filter(d => !d.is_correct).map(d => Number(d.id));
        const failedNums = failedIds
            .map(id => {
                const idx = questions.findIndex(q => Number(q.id) === id);
                return idx >= 0 ? idx + 1 : null;
            })
            .filter(n => n !== null);

        const failedNoteHtml = failedNums.length
            ? `<div class="text-sm text-ink">Вопросы для повторения: <b>${failedNums.join(', ')}</b></div>`
            : '';

        // 🔧 NEW (III.B): кнопка тренировки, если есть ошибки
        const practiceBtn = failedIds.length
            ? `<button onclick="startPractice()" class="btn btn-secondary btn-sm">
                   <i class="fas fa-lightbulb"></i> Повторить за 5 минут
               </button>`
            : '';

        if (actionDiv) {
            if (res.data.already) {
                actionDiv.innerHTML = `
                    <div class="flex flex-col items-center gap-2 py-6 px-4 rounded-2xl text-center"
                         style="background:var(--mint-50); border:1px solid var(--mint-200);">
                        <div style="font-size: 3.5rem;">🎉</div>
                        <div class="font-extrabold text-lg" style="color: var(--mint-500);">
                            Вы уже проходили этот тест
                        </div>
                        <div class="text-ink font-bold">
                            Текущая попытка: ${correct} из ${total} (${res.data.score || 0}%)
                        </div>
                        <div class="flex items-center gap-2 font-bold" style="color:var(--mint-500);">
                            <i class="fas fa-check-circle"></i> Тест пройден
                        </div>
                        ${failedNoteHtml}
                        ${practiceBtn}
                        <div class="text-xs text-mute mt-1">Повторное прохождение не начисляет XP</div>
                    </div>`;
            } else {
                actionDiv.innerHTML = `
                    <div class="flex flex-col items-center gap-3 py-6 rounded-2xl">
                        <div style="font-size: 3.5rem;">🎉</div>
                        <div class="font-extrabold text-lg" style="color: var(--mint-500);">
                            +${res.data.xp} XP · Результат: ${correct} из ${total} (${res.data.score || 0}%)
                        </div>
                        <div class="flex items-center gap-2 font-bold" style="color:var(--mint-500);">
                            <i class="fas fa-check-circle"></i> Тест пройден
                        </div>
                        ${practiceBtn}
                    </div>`;
            }
        }
    }
}

// 🔧 NEW (III.C): единая функция отправки/обновления custom-задачи
async function submitCustomTask(isUpdate = false) {
    const input = document.getElementById('customAnswerInput');
    const answer = input ? input.value.trim() : '';
    if (!answer) { alert('Введите ответ'); return; }

    const explInput = document.getElementById('customExplanationInput');
    const explanation = explInput ? explInput.value.trim() : '';

    const photoInput = document.getElementById('taskPhotoInput');
    const hasNewPhotos = photoInput && photoInput.files && photoInput.files.length;

    if (hasNewPhotos) {
        await uploadTaskPhotosFromInput(photoInput);
    }

    const res = await api(`/api/activities/${state.activityId}/complete`, {
        method: 'POST',
        body: JSON.stringify({ answer, explanation })
    });

    const resultDiv = document.getElementById('customAnswerResult');

    if (!res.ok) {
        if (resultDiv) {
            resultDiv.innerHTML = `
                <div class="p-4 rounded-xl text-center"
                     style="background:var(--coral-50); border:1px solid var(--coral-200); color:var(--coral-500);">
                    <i class="fas fa-times-circle mr-1"></i> ${escapeHtml(res.data.message || 'Ошибка отправки')}
                </div>`;
        }
        return;
    }

    await loadActivity();
}

async function uploadTaskPhotosFromInput(input) {
    if (!input || !input.files.length) return;
    if (input.files.length > 5) { alert('Максимум 5 фото за раз'); return; }
    const photos = [];
    for (const file of input.files) {
        if (file.size > 8 * 1024 * 1024) { alert('Фото слишком большое (макс 8 МБ)'); return; }
        const base64 = await new Promise(resolve => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result.split(',')[1]);
            reader.readAsDataURL(file);
        });
        photos.push({ name: file.name, data: base64 });
    }
    await api(`/api/activities/${state.activityId}/photos`, {
        method: 'POST',
        body: JSON.stringify({ photos })
    });
    input.value = '';
}

async function completeActivity() {
    const { ok, data } = await api(`/api/activities/${state.activityId}/complete`, { method: 'POST' });
    if (!ok) { alert(data.message || 'Ошибка'); return; }
    const action = document.getElementById('activityAction');
    if (data.already) {
        if (action) {
            action.innerHTML = `
                <div class="flex items-center gap-3 font-bold text-lg p-4 rounded-2xl"
                     style="background:var(--cream-100); color:var(--mute);">
                    <i class="fas fa-check-circle text-2xl"></i>
                    Вы уже выполнили это задание
                </div>`;
        }
        return;
    }
    state.baseExperience += Number(data.xp) || 0;
    state.experience = state.baseExperience;
    if (action) {
        action.innerHTML = `
            <div class="flex flex-col items-center gap-3 py-6 rounded-2xl">
                <div style="font-size: 3.5rem;">🎉</div>
                <div class="font-extrabold text-lg" style="color: var(--mint-500);">+${data.xp} XP</div>
                <div class="flex items-center gap-2 font-bold" style="color:var(--mint-500);">
                    <i class="fas fa-check-circle"></i> Задача решена
                </div>
            </div>`;
    }
}

async function loadTaskPhotos() {
    const res = await api(`/api/activities/${state.activityId}/photos`);
    const list = document.getElementById('photosList');
    if (!list) return;

    // 🔧 FIX (П.12): для сданных работ без фото — нейтральное сообщение
    const submitted = _currentActivityData
        && ['pending', 'completed', 'needs_revision'].includes(_currentActivityData.status);

    if (!res.ok || !res.data.photos || !res.data.photos.length) {
        list.innerHTML = `<span class="text-xs text-mute">${submitted
            ? 'Фото не приложено — достаточно текстового пояснения'
            : 'Фото пока нет'}</span>`;
        return;
    }
    list.innerHTML = res.data.photos.map(p => `
        <img src="data:image/jpeg;base64,${p.photo_data}"
             alt="${escapeHtml(p.photo_name)}"
             class="photo-thumb"
             onclick="openPhotoModal(this.src)" />
    `).join('');
}

// ============ СЦЕНАРИЙ ПО QR (5.8) ============
function getScenarioIdFromLocation() {
    const m = window.location.pathname.match(/^\/scenario\/(\d+)/);
    if (m) return Number(m[1]);
    const sp = new URLSearchParams(window.location.search).get('scenario');
    return sp ? Number(sp) : null;
}

async function openScenarioById(id) {
    if (!id) return;
    const res = await api(`/api/scenario/${id}`);
    if (!res.ok || !res.data.scenario) {
        alert(res.data?.message || 'Сценарий не найден');
        return;
    }
    const sc = res.data.scenario;
    const progress = res.data.progress || null;

    const now = Date.now();
    let timeStatus = 'active';
    if (sc.date) {
        const start = new Date(sc.date).getTime();
        if (!isNaN(start) && now < start) timeStatus = 'not_started';
    }
    if (sc.deadline) {
        const end = new Date(sc.deadline).getTime();
        if (!isNaN(end) && now > end) timeStatus = 'ended';
    }

    const items = [];
    if (sc.lecture) items.push({
        key: 'lecture', icon: 'fa-book', title: sc.lecture.title,
        done: !!(progress?.lecture_opened),
        action: `openScenarioLecture(${id}, ${sc.lecture.id})`, actionLabel: 'Открыть'
    });
    if (sc.test) items.push({
        key: 'test', icon: 'fa-square-check', title: sc.test.title,
        done: !!(progress?.test_done),
        action: `openScenarioActivity(${id}, ${sc.test.id})`, actionLabel: 'Пройти'
    });
    if (sc.task) items.push({
        key: 'task', icon: 'fa-pen-fancy', title: sc.task.title,
        done: !!(progress?.task_done),
        action: `openScenarioActivity(${id}, ${sc.task.id})`, actionLabel: 'Открыть'
    });

    const allDone = items.length > 0 && items.every(it => it.done);
    const doneCount = items.filter(it => it.done).length;

    document.getElementById('scenarioPublicModal')?.remove();
    const modal = document.createElement('div');
    modal.id = 'scenarioPublicModal';
    modal.innerHTML = `
        <div class="modal-backdrop" onclick="if(event.target===this) document.getElementById('scenarioPublicModal').remove()">
            <div class="modal" style="max-width:600px;">
                <div class="modal-header">
                    <div class="flex items-center gap-3">
                        <div class="w-10 h-10 rounded-xl flex items-center justify-center" style="background:var(--lav-100); color:var(--lav-500);">
                            <i class="fas fa-calendar-check"></i>
                        </div>
                        <div>
                            <h2 style="margin:0;">Занятие ${escapeHtml(formatLessonDate(sc.date))}</h2>
                            <div class="text-xs text-mute">Группа ${escapeHtml(String(sc.group_label||'').replace('-','.'))}</div>
                        </div>
                    </div>
                    <button class="btn-icon" onclick="document.getElementById('scenarioPublicModal').remove()"><i class="fas fa-times"></i></button>
                </div>
                <div class="modal-body space-y-3">
                    ${sc.date ? `<div class="text-xs text-mute"><i class="fas fa-play"></i> Начало: ${escapeHtml(formatDate(sc.date))}</div>` : ''}
                    ${sc.xp > 0 ? `<div class="text-xs" style="color:var(--rose-500); font-weight:600;"><i class="fas fa-star"></i> +${sc.xp} XP за полное выполнение</div>` : ''}
                    ${sc.deadline ? `<div class="text-xs text-mute"><i class="fas fa-stop"></i> Окончание: ${escapeHtml(formatDate(sc.deadline))}</div>` : ''}
                    ${timeStatus === 'not_started' ? `<div class="p-3 rounded-xl text-sm" style="background:var(--peach-50); border:1px solid var(--peach-200); color:var(--peach-700);"><i class="fas fa-clock"></i> Занятие начнётся ${escapeHtml(formatDate(sc.date))}</div>` : ''}
                    ${timeStatus === 'ended' ? `<div class="p-3 rounded-xl text-sm" style="background:var(--coral-50); border:1px solid var(--coral-200); color:var(--coral-500);"><i class="fas fa-times-circle"></i> Время занятия истекло</div>` : ''}
                    ${!state.isAuthenticated ? `<div class="p-3 rounded-xl text-sm" style="background:var(--lav-50); border:1px solid var(--lav-200); color:var(--lav-700);"><i class="fas fa-info-circle"></i> Войдите как студент, чтобы принять занятие.</div>` : ''}
                    ${state.isAuthenticated && state.role === 'student' && !progress?.accepted ? `
                        <button onclick="acceptScenario(${id})" class="btn btn-primary btn-lg btn-block">
                            <i class="fas fa-check"></i> Принял
                        </button>` : ''}
                    ${progress?.accepted ? `
                        <div class="p-3 rounded-xl text-sm" style="background:var(--mint-50); border:1px solid var(--mint-200); color:var(--mint-500);">
                            <i class="fas fa-check-circle"></i> Вы приняли занятие
                            ${progress.accepted_at ? ` · ${escapeHtml(formatDate(progress.accepted_at))}` : ''}
                        </div>
                        <div class="space-y-2 mt-3">
                            ${items.map(it => `
                                <div class="prep-step" style="opacity:${it.done ? 0.7 : 1};">
                                    <div class="prep-step-icon">
                                        ${it.done ? '<i class="fas fa-check-circle" style="color:var(--mint-500);"></i>' : `<i class="fas ${it.icon}"></i>`}
                                    </div>
                                    <div class="prep-step-main">
                                        <div class="prep-step-title">${escapeHtml(it.title)}</div>
                                        ${it.done ? '<div class="text-xs" style="color:var(--mint-500);">Выполнено</div>' : ''}
                                    </div>
                                    ${!it.done && timeStatus === 'active' ? `
                                        <button class="prep-step-action" onclick="${it.action}">
                                            ${escapeHtml(it.actionLabel)} <i class="fas fa-arrow-right"></i>
                                        </button>` : ''}
                                </div>
                            `).join('')}
                        </div>
                        ${allDone ? `
                            <div class="p-4 rounded-xl text-center" style="background:var(--mint-50); border:2px solid var(--mint-300); color:var(--mint-500);">
                                <div class="text-3xl mb-1">🎉</div>
                                <div class="font-bold">Занятие выполнено полностью!</div>
                            </div>` : `
                            <div class="text-xs text-mute text-center mt-2">Отмечено: ${doneCount} из ${items.length}</div>`}
                    ` : ''}
                </div>
                <div class="modal-footer">
                    <button class="btn btn-secondary" onclick="document.getElementById('scenarioPublicModal').remove()">Закрыть</button>
                </div>
            </div>
        </div>`;
    document.body.appendChild(modal);
}

async function acceptScenario(id) {
    const res = await api(`/api/scenario/${id}/accept`, { method: 'POST' });
    if (!res.ok) {
        alert(res.data?.message || 'Не удалось принять');
        return;
    }
    await openScenarioById(id);
}

async function openScenarioLecture(scenarioId, lectureId) {
    _currentScenarioId = scenarioId;
    await api(`/api/scenario/${scenarioId}/lecture-opened`, { method: 'POST' });
    document.getElementById('scenarioPublicModal')?.remove();
    await openLecture(lectureId);
}

function openScenarioActivity(scenarioId, activityId) {
    document.getElementById('scenarioPublicModal')?.remove();
    openActivityCard(activityId, scenarioId);
}

// ============ РЕЙТИНГ ============
function renderLeaderboardPage() {
    return `
        <div class="page-wrap fade-in" style="max-width: 780px;">
            <div class="page-header">
                <div class="page-header-icon" style="background: linear-gradient(135deg, var(--rose-400), var(--rose-600)); color: var(--on-accent);">
                    <i class="fas fa-trophy"></i>
                </div>
                <div class="page-header-text">
                    <h1>Рейтинг группы</h1>
                    <p>Топ-10 студентов по опыту</p>
                </div>
            </div>
            <div id="leaderboardList" class="space-y-3">
                <div class="card p-4"><div class="skeleton skeleton-line" style="width:30%;"></div></div>
                <div class="card p-4"><div class="skeleton skeleton-line" style="width:40%;"></div></div>
            </div>
        </div>
    `;
}

async function loadLeaderboard() {
    const { ok, data } = await api('/api/leaderboard');
    const container = document.getElementById('leaderboardList');
    if (!container) return;

    if (!ok || !data.leaders) {
        container.innerHTML = `
            <div class="panel p-8 text-center" style="color:var(--coral-500);">
                <i class="fas fa-exclamation-triangle text-3xl mb-2"></i>
                <div class="font-bold">Не удалось загрузить рейтинг</div>
            </div>`;
        return;
    }
    if (!data.leaders.length) {
        container.innerHTML = emptyState('fa-users', 'Пока никого нет', 'В вашей группе ещё нет студентов с опытом');
        return;
    }

    const medals = ['🥇', '🥈', '🥉'];
    container.innerHTML = data.leaders.map((l, i) => {
        const isMe = Number(l.id) === Number(state.userId);
        return `
            <div class="card p-4 flex items-center gap-4"
                 style="${isMe ? 'border-color:var(--rose-300); background: linear-gradient(135deg, var(--rose-50), var(--surface-1)); box-shadow: 0 8px 24px -8px rgba(236,72,153,.35);' : ''}">
                <div class="w-12 h-12 rounded-xl flex items-center justify-center font-extrabold text-lg shrink-0"
                     style="${i < 3 ? 'background: linear-gradient(135deg, var(--rose-100), var(--rose-200)); color:var(--rose-600);' : 'background:var(--cream-100); color:var(--mute);'}">
                    ${i < 3 ? medals[i] : i + 1}
                </div>
                <div class="grow">
                    <div class="font-bold text-ink truncate flex items-center gap-2">
                        ${escapeHtml(l.username)}
                        ${isMe ? '<span class="badge badge-rose">Ты</span>' : ''}
                    </div>
                </div>
                <div class="text-right shrink-0">
                    <div class="font-extrabold text-lg" style="color:var(--rose-500); line-height:1;">${l.experience}</div>
                    <div class="text-[10px] uppercase tracking-wider text-mute font-bold">XP</div>
                </div>
            </div>`;
    }).join('');
}

// ============ ПРЕПОДАВАТЕЛЬ: КАБИНЕТ ============
function renderTeacherHome() {
    const quickBtn = (page, icon, title, subtitle, tone) => `
        <button onclick="navigate('${page}')"
                class="p-5 rounded-2xl text-left transition flex flex-col gap-2"
                style="background: ${tone.bg}; border: 1px solid ${tone.border}; cursor:pointer;">
            <div class="w-11 h-11 rounded-xl flex items-center justify-center"
                 style="background: ${tone.iconBg}; color: ${tone.iconColor};">
                <i class="fas ${icon}"></i>
            </div>
            <div class="font-bold text-ink">${title}</div>
            <div class="text-xs text-mute">${subtitle}</div>
        </button>`;

    return `
        <div class="page-wrap fade-in">
            <div class="page-header">
                <div class="page-header-icon"><i class="fas fa-user-circle"></i></div>
                <div class="page-header-text">
                    <h1>Личный кабинет</h1>
                    <p>Статистика и настройки аккаунта преподавателя</p>
                </div>
            </div>

            <div class="grid md:grid-cols-5 gap-6">
                <div class="md:col-span-3 space-y-6">
                    <div class="panel">
                        <div class="panel-body">
                            <div class="flex items-center gap-4 mb-6">
                                <div class="w-16 h-16 rounded-2xl flex items-center justify-center shrink-0"
                                     style="background: linear-gradient(135deg, var(--rose-400), var(--rose-600)); box-shadow: 0 8px 20px -6px rgba(219,39,119,.5);">
                                    <i class="fas fa-chalkboard-teacher text-white text-2xl"></i>
                                </div>
                                <div class="min-w-0">
                                    <h2 class="text-xl font-extrabold text-ink truncate">
                                        ${escapeHtml(state.currentUser || '')}
                                    </h2>
                                    <p class="text-mute text-sm">Преподаватель</p>
                                </div>
                            </div>

                            <div id="teacherHomeStats" class="grid grid-cols-2 gap-4">
                                <div class="stat-tile">
                                    <div class="stat-label">Всего студентов</div>
                                    <div class="stat-value">–</div>
                                </div>
                                <div class="stat-tile">
                                    <div class="stat-label">Групп</div>
                                    <div class="stat-value">–</div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div>
                        <h3 class="text-xs font-bold uppercase tracking-wider text-mute mb-3" style="margin-bottom: 12px;">
                            Быстрый переход
                        </h3>
                        <div class="grid grid-cols-2 gap-4">
                            ${quickBtn('teacher-students', 'fa-clipboard-list', 'Журнал', 'Посещения и баллы', {
                                bg: 'var(--lav-50)', border: 'var(--lav-200)',
                                iconBg: 'var(--lav-100)', iconColor: 'var(--lav-500)'
                            })}
                            ${quickBtn('teacher-materials', 'fa-book', 'Материалы', 'Лекции и задачи', {
                                bg: 'var(--rose-50)', border: 'var(--rose-200)',
                                iconBg: 'var(--rose-100)', iconColor: 'var(--rose-500)'
                            })}
                            ${quickBtn('teacher-submissions', 'fa-camera', 'Проверка работ', 'Фото решений', {
                                bg: 'var(--cream-50)', border: 'var(--line)',
                                iconBg: 'var(--cream-200)', iconColor: 'var(--mute)'
                            })}
                            ${quickBtn('teacher-leaderboard', 'fa-trophy', 'Рейтинг', 'Опыт и баллы группы', {
                                bg: 'var(--lav-50)', border: 'var(--lav-200)',
                                iconBg: 'var(--lav-100)', iconColor: 'var(--lav-500)'
                            })}
                        </div>
                    </div>
                </div>

                <div class="md:col-span-2">
                    <div class="panel">
                        <div class="panel-header">
                            <h3 class="flex items-center gap-2" style="margin:0;">
                                <i class="fas fa-key" style="color:var(--rose-400);"></i> Смена пароля
                            </h3>
                        </div>
                        <div class="panel-body">
                            <form id="teacherPasswordForm" class="space-y-4">
                                <div id="teacherPassError" class="hidden p-3 rounded-xl text-sm"
                                     style="background:var(--coral-50); border:1px solid var(--coral-200); color:var(--coral-500);"></div>
                                <div id="teacherPassSuccess" class="hidden p-3 rounded-xl text-sm"
                                     style="background:var(--mint-50); border:1px solid var(--mint-200); color:var(--mint-500);"></div>

                                <div class="form-group mb-0">
                                    <label class="form-label">Текущий пароль</label>
                                    <input type="password" id="teacherCurrentPassword" class="form-input"
                                           placeholder="Введите текущий пароль" required />
                                </div>
                                <div class="form-group mb-0">
                                    <label class="form-label">Новый пароль</label>
                                    <input type="password" id="teacherNewPassword" class="form-input"
                                           placeholder="Минимум 6 символов" required />
                                </div>

                                <button type="submit" class="btn btn-primary btn-block">
                                    <i class="fas fa-save"></i> Обновить пароль
                                </button>
                            </form>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;
}

async function loadTeacherHomeStats() {
    const { ok, data } = await api('/api/teacher/stats');
    if (!ok) return;
    const c = document.getElementById('teacherHomeStats');
    if (!c) return;
    c.innerHTML = `
        <div class="stat-tile">
            <div class="stat-label">Всего студентов</div>
            <div class="stat-value">${data.total || 0}</div>
        </div>
        <div class="stat-tile">
            <div class="stat-label">Групп</div>
            <div class="stat-value">${(data.groups || []).length}</div>
        </div>`;
}

// ============ ЖУРНАЛ (преподаватель) ============
// 🔧 П.01: флаг загрузки журнала (используется для блокировки действий и календаря)
let _journalLoading = false;

function renderTeacherStudents() {
    injectCustomStyles();
    const groups = ['3-1', '3-2', '4-1'];
    const activeGroup = state.teacherGroupFilter || '3-1';

    const tabsHtml = groups.map(g => `
        <button onclick="setJournalGroup('${g}')"
                data-group="${g}"
                class="tab-btn journal-group-tab ${activeGroup === g ? 'active' : ''}">
            <i class="fas fa-users"></i> Группа ${g.replace('-', '.')}
        </button>
    `).join('');

    return `
        <div class="page-wrap fade-in">
            <div class="page-header">
                <div class="page-header-icon">
                    <i class="fas fa-clipboard-list"></i>
                </div>
                <div class="page-header-text grow">
                    <h1>Журнал</h1>
                    <p>Даты занятий и отметки студентов</p>
                </div>
                <div class="flex items-center gap-2 flex-wrap">
                    <button onclick="openAddLessonDatesModal()" class="btn btn-primary btn-sm" id="journalAddDatesBtn">
                        <i class="fas fa-calendar-plus"></i> Добавить даты занятий
                    </button>
                    <button onclick="navigate('teacher-materials')" class="btn btn-secondary btn-sm">
                        <i class="fas fa-book"></i> К материалам
                    </button>
                </div>
            </div>

            <div class="flex gap-2 mb-6 flex-wrap">${tabsHtml}</div>

            <div id="journalContent">
                <div class="panel">
                    <div class="panel-body">
                        <div class="skeleton skeleton-line" style="width:50%;"></div>
                    </div>
                </div>
            </div>
        </div>
    `;
}

// 🔧 П.01: при смене группы — сброс старых дат + закрытие открытого календаря
function setJournalGroup(group) {
    if (state.teacherGroupFilter === group && !_journalLoading) return;

    state.teacherGroupFilter = group;
    state.journalGroup = group;
    // Сбрасываем список дат, чтобы календарь не показал даты прошлой группы
    state.journalLessons = [];
    _journalStudents = [];

    // Если открыт календарь для старой группы — закрываем (П.01)
    if (document.getElementById('addLessonDatesModal')) {
        closeAddLessonDatesModal();
    }

    document.querySelectorAll('.journal-group-tab').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.group === group);
    });
    loadJournal(group);
}

async function loadJournal(group) {
    injectCustomStyles();
    const c = document.getElementById('journalContent');
    if (!c) return;

    // 🔧 П.01: показываем скелетон и блокируем действия на время загрузки
    _journalLoading = true;
    const addBtn = document.getElementById('journalAddDatesBtn');
    if (addBtn) addBtn.disabled = true;
    c.innerHTML = `
        <div class="panel">
            <div class="panel-header">
                <div class="skeleton skeleton-line" style="width:160px;"></div>
                <div class="skeleton skeleton-line" style="width:200px;"></div>
            </div>
            <div class="panel-body">
                <div class="skeleton skeleton-line" style="width:80%;"></div>
                <div class="skeleton skeleton-line" style="width:70%;"></div>
                <div class="skeleton skeleton-line" style="width:60%;"></div>
            </div>
        </div>`;

    state.journalGroup = group;

    const { ok, data } = await api(`/api/teacher/journal/${group}`);

    // 🔧 П.01: если пользователь уже переключил другую группу — игнорируем устаревший ответ
    if (state.journalGroup !== group) return;

    _journalLoading = false;
    const addBtn2 = document.getElementById('journalAddDatesBtn');
    if (addBtn2) addBtn2.disabled = false;

    if (!ok) {
        c.innerHTML = `
            <div class="panel p-8 text-center" style="color:var(--coral-500);">
                <i class="fas fa-exclamation-triangle text-3xl mb-2"></i>
                <div class="font-bold">Не удалось загрузить журнал</div>
            </div>`;
        return;
    }

    _journalStudents = data.students || [];
    state.journalLessons = Array.isArray(data.lessons) ? data.lessons.slice().sort() : [];
    renderJournalTable(group);

    // 🔧 П.01: если календарь открыт — перерисовываем с актуальными датами группы
    if (document.getElementById('calRoot')) {
        renderCalendar();
        updateSelectedDatesUI();
    }
}

function renderJournalTable(group) {
    injectCustomStyles();
    const c = document.getElementById('journalContent');
    if (!c) return;

    const lessons = state.journalLessons || [];
    const sorted = [..._journalStudents].sort((a, b) =>
        String(a.username || '').localeCompare(String(b.username || ''), 'ru', { sensitivity: 'base' })
    );

    const monthGroups = [];
    for (const dateStr of lessons) {
        const [y, m] = dateStr.split('-').map(Number);
        const key = `${y}-${String(m).padStart(2, '0')}`;
        let grp = monthGroups.find(g => g.key === key);
        if (!grp) {
            grp = {
                key,
                year: y,
                month: m,
                title: `${MONTH_NAMES_RU[m - 1]} ${y}`,
                dates: []
            };
            monthGroups.push(grp);
        }
        grp.dates.push(dateStr);
    }

    if (!lessons.length && !sorted.length) {
        c.innerHTML = emptyState('fa-user-slash', 'Студентов нет', 'В этой группе пока никого нет');
        return;
    }

    const monthHeaders = monthGroups.map(g =>
        `<th colspan="${g.dates.length}" class="journal-month-th">${g.title}</th>`
    ).join('');

    const dateHeaders = monthGroups.map(g =>
        g.dates.map(d => {
            const day = d.slice(8, 10);
            return `
                <th class="journal-date-th" title="${formatLessonDate(d)}">
                    <div style="display:flex; align-items:center; justify-content:center; gap:2px;">
                        <span>${day}</span>
                        <button type="button"
                                class="journal-del-date"
                                onclick="event.stopPropagation(); deleteLessonDate('${group}', '${d}')"
                                title="Удалить колонку ${formatLessonDate(d)}">×</button>
                    </div>
                </th>`;
        }).join('')
    ).join('');

    const rowsHtml = sorted.map((s, i) => {
        const entriesByDate = {};
        for (const e of (s.entries || [])) {
            const d = e.lesson_date || (e.created_at ? String(e.created_at).slice(0, 10) : null);
            if (d) {
                if (!entriesByDate[d]) entriesByDate[d] = [];
                entriesByDate[d].push(e);
            }
        }

        const cellsHtml = monthGroups.map(g =>
            g.dates.map(d => {
                const dayEntries = entriesByDate[d] || [];
                let content = '';
                let cls = 'journal-cell';
                let titleText = `${s.username} · ${formatLessonDate(d)}`;

                if (!dayEntries.length) {
                    content = '<span class="journal-mark-empty">·</span>';
                } else {
                    const allAbsent = dayEntries.every(
                        e => e.type === 'absent' || (Number(e.points) === 0 && e.comment === 'н')
                    );
                    const total = dayEntries.reduce((sum, e) => sum + Number(e.points || 0), 0);

                    const parts = dayEntries.map(e => {
                        if (e.type === 'absent' || (Number(e.points) === 0 && e.comment === 'н')) {
                            return 'н';
                        }
                        const sign = Number(e.points) > 0 ? '+' : '';
                        return `${e.type === 'visit' ? 'посещение' : 'активность'} ${sign}${e.points}`;
                    });
                    titleText += ' · ' + parts.join(', ');

                    if (allAbsent) {
                        content = '<span class="journal-mark-absent">н</span>';
                        cls += ' has-mark absent';
                    } else {
                        content = `<span class="journal-mark">${total}</span>`;
                        cls += ' has-mark';
                    }
                }

                const safeUsername = escapeHtml(s.username).replace(/'/g, "\\'");
                return `
                    <td class="${cls}" title="${titleText}" data-student-id="${s.id}" data-lesson-date="${d}"
                        onclick="openMarkModal(${s.id}, '${safeUsername}', '${d}')">
                        ${content}
                    </td>`;
            }).join('')
        ).join('');

        // 🔧 NEW: итоговая оценка 1–10
        const rawGrade = Number(s.grade);
        const finalGrade = Math.min(10, Math.max(1, Number.isFinite(rawGrade) && rawGrade > 0 ? rawGrade : 1));

        return `
            <tr>
                <td class="journal-col-num">${i + 1}</td>
                <td class="journal-col-name">
                    <button type="button" class="journal-student-btn"
                            onclick="openStudentActivityModal(${s.id})"
                            title="Подробная активность студента">
                        ${escapeHtml(s.username)}
                    </button>
                </td>
                ${cellsHtml}
                <td class="journal-col-grade" title="Итоговая оценка (${finalGrade} из 10)"
                    style="background: var(--surface-1) !important; color: var(--ink) !important;">
                    <span class="journal-grade"
                          style="background: var(--rose-100) !important; color: var(--rose-600) !important; border: 1px solid var(--rose-200) !important; border-radius: 999px; padding: 2px 10px; font-weight: 700; display: inline-block; min-width: 28px; text-align: center;">
                        ${finalGrade}
                    </span>
                </td>
            </tr>`;
    }).join('');

    const tableHtml = lessons.length
        ? `
            <div class="journal-wrap">
                <table class="journal-table">
                    <thead>
                        <tr class="journal-head-top">
                            <th rowspan="2" class="journal-col-num">№</th>
                            <th rowspan="2" class="journal-col-name">Фамилия, имя обучающегося</th>
                            ${monthHeaders}
                            <th rowspan="2" class="journal-col-grade"
                                style="background: var(--surface-1) !important; color: var(--ink) !important;">Оценка</th>
                        </tr>
                        <tr class="journal-head-dates">
                            ${dateHeaders}
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHtml || `<tr><td colspan="${3 + lessons.length}" class="text-mute text-center" style="padding:24px;">Студентов нет</td></tr>`}
                    </tbody>
                </table>
            </div>`
        : `
            <div class="p-8 text-center">
                ${emptyState(
                    'fa-calendar-plus',
                    'Даты занятий ещё не добавлены',
                    'Нажмите «Добавить даты занятий», выберите дни в календаре — появятся колонки для выставления отметок.',
                    `<button onclick="openAddLessonDatesModal()" class="btn btn-primary">
                        <i class="fas fa-calendar-plus"></i> Добавить даты занятий
                    </button>`
                )}
            </div>`;

    c.innerHTML = `
        <div class="panel">
            <div class="panel-header flex-wrap">
                <h2 style="margin:0; font-size: 1.15rem;">
                    <i class="fas fa-clipboard-list mr-2"></i>
                    Группа ${group.replace('-', '.')}
                </h2>
                <div class="flex gap-2 flex-wrap">
                    <button onclick="openAddLessonDatesModal()" class="btn btn-primary btn-sm">
                        <i class="fas fa-calendar-plus"></i> Даты занятий
                    </button>
                    <button onclick="loadJournal('${group}')" class="btn btn-secondary btn-sm">
                        <i class="fas fa-sync-alt"></i> Обновить
                    </button>
                    <button onclick="cleanupGroup('${group}')" class="btn btn-danger btn-sm">
                        <i class="fas fa-trash"></i> Удалить группу
                    </button>
                </div>
            </div>
            <div class="panel-body" style="padding: 0;">
                ${tableHtml}
            </div>
        </div>
    `;
}

// ---- Отметки за день (несколько записей + добавление) ----
function openMarkModal(studentId, studentName, lessonDate) {
    document.getElementById('markModal')?.remove();

    const student = _journalStudents.find(st => Number(st.id) === Number(studentId));
    const dayEntries = student
        ? (student.entries || []).filter(e => {
            const d = e.lesson_date || (e.created_at ? String(e.created_at).slice(0, 10) : null);
            return d === lessonDate;
        })
        : [];

    const entriesHtml = dayEntries.length
        ? dayEntries.map(e => {
            const isAbsent = e.type === 'absent' || (Number(e.points) === 0 && e.comment === 'н');
            const label = isAbsent ? 'Пропуск' : e.type === 'visit' ? 'Посещение' : 'Активность';
            const val = isAbsent ? 'н' : `${e.points > 0 ? '+' : ''}${e.points}`;
            return `
                <div class="flex items-center justify-between gap-3 p-3 rounded-xl"
                     style="background:var(--cream-50); border:1px solid var(--line);">
                    <div class="min-w-0">
                        <div class="font-bold text-ink">${val}</div>
                        <div class="text-xs text-mute">${label}${e.comment ? ' · ' + escapeHtml(e.comment) : ''}</div>
                    </div>
                    <button type="button" onclick="deleteMarkEntry(${e.id}, ${studentId}, '${lessonDate}')"
                            class="btn-icon" title="Удалить запись"
                            style="color:var(--coral-500);">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>`;
        }).join('')
        : '<div class="text-xs text-mute p-3 text-center" style="border:1px dashed var(--line); border-radius: 12px;">За этот день записей нет</div>';

    const modal = document.createElement('div');
    modal.id = 'markModal';
    modal.innerHTML = `
        <div class="modal-backdrop" onclick="if(event.target===this) this.remove()">
            <div class="modal" style="max-width: 520px;">
                <div class="modal-header">
                    <div class="flex items-center gap-3">
                        <div class="w-10 h-10 rounded-xl flex items-center justify-center"
                             style="background:var(--rose-100); color:var(--rose-500);">
                            <i class="fas fa-pen"></i>
                        </div>
                        <div class="min-w-0">
                            <h2 style="margin:0; font-size:1.1rem;">Отметки за день</h2>
                            <div class="text-xs text-mute truncate">${escapeHtml(studentName)} · ${formatLessonDate(lessonDate)}</div>
                        </div>
                    </div>
                    <button type="button" class="btn-icon"
                            onclick="document.getElementById('markModal').remove()">
                        <i class="fas fa-times"></i>
                    </button>
                </div>

                <div class="modal-body space-y-4">
                    <div>
                        <div class="form-label">Записи за день</div>
                        <div class="space-y-2">${entriesHtml}</div>
                    </div>

                    <div class="pt-4" style="border-top:1px solid var(--line);">
                        <div class="form-label">Добавить запись</div>
                        <div class="space-y-3">
                            <div>
                                <label class="form-label">Баллы (1–10)</label>
                                <input type="number" id="markValueInput" class="form-input"
                                       placeholder="Например: 5, 8, 10" min="-999" max="999" />
                            </div>

                            <div>
                                <div class="form-label">Быстрый выбор</div>
                                <div class="flex flex-wrap gap-2">
                                    ${[1,2,3,4,5,6,7,8,9,10].map(n => `
                                        <button type="button" onclick="setMarkInput(${n})"
                                                class="btn btn-secondary btn-sm" style="min-width:38px;">
                                            ${n}
                                        </button>
                                    `).join('')}
                                </div>
                            </div>

                            <div>
                                <label class="form-label">Комментарий (необязательно)</label>
                                <input type="text" id="markCommentInput" class="form-input"
                                       placeholder="Например: работа на уроке, ответ у доски" />
                            </div>
                        </div>
                    </div>
                </div>

                <div class="modal-footer" style="justify-content: space-between;">
                    <div class="flex gap-2 flex-wrap">
                        <button type="button" onclick="saveMark(${studentId}, '${lessonDate}', 'visit')"
                                class="btn btn-secondary"
                                title="Присутствовал — автоматически 1 балл">
                            <i class="fas fa-user-check"></i> Присутствовал (1)
                        </button>
                        <button type="button" onclick="saveMark(${studentId}, '${lessonDate}', 'absent')"
                                class="btn btn-secondary"
                                title="Отметить пропуск буквой «н»">
                            <i class="fas fa-user-slash"></i> Н (пропуск)
                        </button>
                    </div>
                    <div class="flex gap-2">
                        <button type="button" class="btn btn-secondary"
                                onclick="document.getElementById('markModal').remove()">
                            Закрыть
                        </button>
                        <button type="button" onclick="saveMarkFromInput(${studentId}, '${lessonDate}')"
                                class="btn btn-primary">
                            <i class="fas fa-plus"></i> Добавить
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `;

    document.body.appendChild(modal);
    setTimeout(() => document.getElementById('markValueInput')?.focus(), 50);
}

function setMarkInput(val) {
    const inp = document.getElementById('markValueInput');
    if (inp) inp.value = val;
}

async function saveMarkFromInput(studentId, lessonDate) {
    const inp = document.getElementById('markValueInput');
    const commentInp = document.getElementById('markCommentInput');
    const val = inp ? inp.value.trim() : '';
    if (!val || isNaN(Number(val))) {
        alert('Введите число (или нажмите «Н» для пропуска)');
        return;
    }
    const points = Number(val);
    const comment = commentInp ? commentInp.value.trim() : '';

    await saveMark(studentId, lessonDate, 'grade', points, comment);
}

async function saveMark(studentId, lessonDate, type, pointsOverride, commentOverride) {
    let points = pointsOverride;
    let comment = commentOverride;

    if (type === 'absent') {
        points = 0;
        comment = 'н';
    } else if (type === 'visit') {
        points = 1;
        comment = null;
    }

    const res = await api('/api/teacher/journal', {
        method: 'POST',
        body: JSON.stringify({
            studentId,
            lesson_date: lessonDate,
            points,
            type,
            comment: comment || null,
            xp: type === 'grade' ? Number(points) * 10 : 0
        })
    });

    if (!res.ok) {
        alert(res.data?.message || 'Ошибка сохранения');
        return;
    }

    await loadJournal(state.journalGroup);
    const student = _journalStudents.find(st => Number(st.id) === Number(studentId));
    const studentName = student ? student.username : '';
    openMarkModal(studentId, studentName, lessonDate);
}

async function deleteMarkEntry(entryId, studentId, lessonDate) {
    const res = await api(`/api/teacher/journal/${entryId}`, { method: 'DELETE' });
    if (!res.ok) {
        alert('Не удалось удалить отметку');
        return;
    }
    await loadJournal(state.journalGroup);
    const student = _journalStudents.find(st => Number(st.id) === Number(studentId));
    const studentName = student ? student.username : '';
    if (lessonDate) {
        openMarkModal(studentId, studentName, lessonDate);
    }
}

// ---- Календарь добавления нескольких дат занятий ----
function openAddLessonDatesModal() {
    injectCustomStyles();
    document.getElementById('addLessonDatesModal')?.remove();

    const now = new Date();
    _calViewYear = now.getFullYear();
    _calViewMonth = now.getMonth();
    _calSelectedDates = new Set();

    // 🔧 П.01: заголовок с текущей группой
    const groupLabel = (state.journalGroup || state.teacherGroupFilter || '3-1').replace('-', '.');
    const isLoading = _journalLoading;

    const modal = document.createElement('div');
    modal.id = 'addLessonDatesModal';
    modal.innerHTML = `
        <div class="modal-backdrop" onclick="if(event.target===this) closeAddLessonDatesModal()">
            <div class="modal" style="max-width: 520px;">
                <div class="modal-header">
                    <div class="flex items-center gap-3">
                        <div class="w-10 h-10 rounded-xl flex items-center justify-center"
                             style="background:var(--lav-100); color:var(--lav-500);">
                            <i class="fas fa-calendar-plus"></i>
                        </div>
                        <div class="min-w-0">
                            <h2 style="margin:0;">Даты занятий</h2>
                            <div class="text-xs text-mute truncate">
                                Группа ${groupLabel}
                            </div>
                        </div>
                    </div>
                    <button type="button" class="btn-icon" onclick="closeAddLessonDatesModal()">
                        <i class="fas fa-times"></i>
                    </button>
                </div>

                <div class="modal-body space-y-4">
                    ${isLoading ? `
                        <div class="p-3 rounded-xl text-sm flex items-center gap-2"
                             style="background:var(--lav-50); border:1px solid var(--lav-200); color:var(--lav-500);">
                            <i class="fas fa-spinner fa-spin"></i>
                            Загружаем даты группы ${groupLabel}…
                        </div>
                    ` : ''}

                    <div class="text-xs text-mute">
                        Нажимайте на дни в календаре, чтобы выбрать сразу несколько занятий.
                        Уже добавленные даты отмечены серым.
                    </div>

                    <div id="calRoot"></div>

                    <div class="pt-3" style="border-top:1px solid var(--line);">
                        <label class="form-label">Или вручную:</label>
                        <div class="flex gap-2">
                            <input type="date" id="manualLessonDate" class="form-input" />
                            <button type="button" class="btn btn-secondary" onclick="addManualDateToSelection()">
                                <i class="fas fa-plus"></i>
                            </button>
                        </div>
                    </div>

                    <div>
                        <div class="text-xs font-bold uppercase tracking-wider text-mute mb-2">
                            Выбрано дат: <span id="calSelectedCount">0</span>
                        </div>
                        <div id="calSelectedList" class="flex flex-wrap gap-2"></div>
                    </div>
                </div>

                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" onclick="closeAddLessonDatesModal()">
                        Отмена
                    </button>
                    <button type="button" class="btn btn-primary" onclick="submitLessonDates()" id="calSubmitBtn"
                            ${isLoading ? 'disabled' : ''}>
                        <i class="fas fa-check"></i> Внести даты
                    </button>
                </div>
            </div>
        </div>
    `;

    document.body.appendChild(modal);
    renderCalendar();
    updateSelectedDatesUI();
}

function closeAddLessonDatesModal() {
    document.getElementById('addLessonDatesModal')?.remove();
}

function renderCalendar() {
    const root = document.getElementById('calRoot');
    if (!root) return;

    const year = _calViewYear;
    const month = _calViewMonth;

    const firstDay = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const startWeekday = (firstDay.getDay() + 6) % 7;

    // 🔧 П.01: если журнал ещё грузится — не помечаем «существующие» даты
    // (чтобы не показать даты старой группы). После loadJournal перерисуем.
    const existingSet = _journalLoading
        ? new Set()
        : new Set(state.journalLessons || []);
    const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

    let cellsHtml = '';
    for (let i = 0; i < startWeekday; i++) {
        cellsHtml += `<div class="cal-cell empty"></div>`;
    }
    for (let d = 1; d <= daysInMonth; d++) {
        const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const isExisting = existingSet.has(iso);
        const isSelected = _calSelectedDates.has(iso);

        let cls = 'cal-cell';
        if (isExisting) cls += ' existing';
        else if (isSelected) cls += ' selected';

        cellsHtml += `
            <button type="button"
                    class="${cls}"
                    ${isExisting ? 'disabled title="Уже добавлена"' : `onclick="toggleCalDate('${iso}')"`}>
                <span>${d}</span>
            </button>`;
    }

    const groupLabel = (state.journalGroup || state.teacherGroupFilter || '3-1').replace('-', '.');

    root.innerHTML = `
        <div class="cal-header">
            <button type="button" class="btn-icon" onclick="changeCalMonth(-1)">
                <i class="fas fa-chevron-left"></i>
            </button>
            <div class="font-bold text-ink">${MONTH_NAMES_RU[month]} ${year} · Группа ${groupLabel}</div>
            <button type="button" class="btn-icon" onclick="changeCalMonth(1)">
                <i class="fas fa-chevron-right"></i>
            </button>
        </div>
        <div class="cal-grid cal-weekdays">
            ${weekdays.map(w => `<div class="cal-weekday">${w}</div>`).join('')}
        </div>
        <div class="cal-grid">
            ${cellsHtml}
        </div>
    `;
}

function changeCalMonth(delta) {
    let m = _calViewMonth + delta;
    let y = _calViewYear;
    if (m < 0) { m = 11; y--; }
    if (m > 11) { m = 0; y++; }
    _calViewMonth = m;
    _calViewYear = y;
    renderCalendar();
}

function toggleCalDate(iso) {
    if (_calSelectedDates.has(iso)) _calSelectedDates.delete(iso);
    else _calSelectedDates.add(iso);
    renderCalendar();
    updateSelectedDatesUI();
}

function addManualDateToSelection() {
    const inp = document.getElementById('manualLessonDate');
    if (!inp || !inp.value) return;
    const iso = inp.value;
    const existingSet = new Set(state.journalLessons || []);
    if (existingSet.has(iso)) {
        alert('Эта дата уже добавлена');
        return;
    }
    _calSelectedDates.add(iso);
    inp.value = '';
    renderCalendar();
    updateSelectedDatesUI();
}

function updateSelectedDatesUI() {
    const countEl = document.getElementById('calSelectedCount');
    const listEl = document.getElementById('calSelectedList');
    if (countEl) countEl.textContent = String(_calSelectedDates.size);
    if (!listEl) return;

    if (!_calSelectedDates.size) {
        listEl.innerHTML = '<span class="text-xs text-mute">Ничего не выбрано</span>';
        return;
    }

    const sorted = Array.from(_calSelectedDates).sort();
    listEl.innerHTML = sorted.map(d => `
        <span class="chip" style="display:inline-flex; align-items:center; gap:6px;">
            ${formatLessonDate(d)}
            <button type="button" onclick="removeCalDate('${d}')"
                    style="background:transparent; border:none; cursor:pointer; color:var(--coral-500); font-weight:700; padding:0;">
                ×
            </button>
        </span>
    `).join('');
}

function removeCalDate(iso) {
    _calSelectedDates.delete(iso);
    renderCalendar();
    updateSelectedDatesUI();
}

async function submitLessonDates() {
    // 🔧 П.01: не даём отправить, пока грузятся актуальные даты группы
    if (_journalLoading) {
        alert('Подождите, журнал ещё загружается');
        return;
    }
    if (!_calSelectedDates.size) {
        alert('Выберите хотя бы одну дату');
        return;
    }

    const dates = Array.from(_calSelectedDates).sort();

    const res = await api('/api/teacher/journal/lessons', {
        method: 'POST',
        body: JSON.stringify({
            group: state.journalGroup,
            dates
        })
    });

    if (!res.ok) {
        alert(res.data?.message || 'Не удалось добавить даты');
        return;
    }

    closeAddLessonDatesModal();
    await loadJournal(state.journalGroup);
}

async function deleteLessonDate(group, date) {
    if (!confirm(`Удалить колонку ${formatLessonDate(date)} вместе со всеми отметками за этот день?`)) return;

    const res = await api(`/api/teacher/journal/lessons/${group}/${date}`, {
        method: 'DELETE'
    });

    if (!res.ok) {
        alert('Не удалось удалить дату');
        return;
    }

    await loadJournal(group);
}

// ---- Модалка подробной активности студента ----
async function openStudentActivityModal(studentId) {
    document.getElementById('studentActivityModal')?.remove();

    const modal = document.createElement('div');
    modal.id = 'studentActivityModal';
    modal.innerHTML = `
        <div class="modal-backdrop" onclick="if(event.target===this) this.remove()">
            <div class="modal" style="max-width: 920px;">
                <div class="modal-header">
                    <div class="flex items-center gap-3">
                        <div class="w-10 h-10 rounded-xl flex items-center justify-center"
                             style="background:var(--rose-100); color:var(--rose-500);">
                            <i class="fas fa-user"></i>
                        </div>
                        <h2 style="margin:0;" id="studentActivityTitle">Активность студента</h2>
                    </div>
                    <button type="button" class="btn-icon"
                            onclick="document.getElementById('studentActivityModal').remove()">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="modal-body">
                    <div id="studentActivityContent">
                        <div class="skeleton skeleton-line" style="width:60%;"></div>
                    </div>
                </div>
            </div>
        </div>
    `;
    document.body.appendChild(modal);

    await loadStudentActivity(studentId);
}

async function loadStudentActivity(studentId) {
    const c = document.getElementById('studentActivityContent');
    if (!c) return;

    const { ok, data } = await api(`/api/teacher/students/${studentId}/activity`);
    if (!ok) {
        c.innerHTML = '<div class="text-mute">Не удалось загрузить данные</div>';
        return;
    }

    const { student, journal, completions } = data;

    const titleEl = document.getElementById('studentActivityTitle');
    if (titleEl) {
        titleEl.textContent = `${student.username} · группа ${String(student.group_label || '').replace('-', '.')}`;
    }

    const totalActivityXP = (completions || []).reduce((sum, item) => sum + (Number(item.earned_xp) || 0), 0);
    const journalPoints = Number(journal.total_points) || 0;
    const effectivePoints = calcEffectivePoints(journalPoints);
    const effectiveGrade = calcGradeByPoints(effectivePoints);
    const linkedXP = calcLinkedXP(totalActivityXP);

    const journalEntriesHtml = journal.entries.length
        ? journal.entries.map(e => `
            <tr>
                <td class="text-xs text-mute">${escapeHtml(formatLessonDate(e.lesson_date || e.created_at))}</td>
                <td>
                    <span class="badge ${e.type === 'visit' ? 'badge-mint' : e.type === 'absent' ? 'badge-neutral' : 'badge-rose'}">
                        ${e.type === 'absent' ? 'н' : `${e.points > 0 ? '+' : ''}${e.points}`}
                    </span>
                </td>
                <td class="text-xs text-mute">
                    ${e.type === 'visit' ? 'Посещение' : e.type === 'absent' ? 'Пропуск' : 'Активность'}
                </td>
                <td>${escapeHtml(e.comment || '—')}</td>
                <td class="text-right" style="width:40px;">
                    <button onclick="deleteJournalEntry(${e.id}, ${studentId})"
                            class="btn-icon" title="Удалить запись"
                            style="color:var(--coral-500); width:28px; height:28px;">
                        <i class="fas fa-trash"></i>
                    </button>
                </td>
            </tr>
        `).join('')
        : '<tr><td colspan="5" class="text-mute text-center">Записей нет</td></tr>';

    const completionsHtml = completions.length
        ? completions.map(c2 => {
            const statusBadge = Number(c2.checked) === 1
                ? '<span class="badge badge-mint">Верно</span>'
                : Number(c2.checked) === 2
                ? '<span class="badge badge-coral">Неверно</span>'
                : '<span class="badge badge-neutral">Не проверено</span>';

            const photosHtml = c2.photos && c2.photos.length
                ? `<div class="flex gap-2 flex-wrap">${c2.photos.map(p =>
                    `<img src="data:image/jpeg;base64,${p.photo_data}"
                          class="photo-thumb"
                          style="width:60px; height:60px;"
                          onclick="openPhotoModal(this.src)" />`).join('')}</div>`
                : '<span class="text-xs text-mute">без фото</span>';

            return `
                <tr>
                    <td class="text-xs text-mute">${escapeHtml(formatDate(c2.completed_at))}</td>
                    <td class="font-semibold text-ink">${escapeHtml(c2.title)}</td>
                    <td>
                        <span class="badge badge-rose">
                            <i class="fas fa-star"></i> ${c2.earned_xp}
                        </span>
                    </td>
                    <td>${statusBadge}</td>
                    <td>${photosHtml}</td>
                </tr>`;
        }).join('')
        : '<tr><td colspan="5" class="text-mute text-center">Пока ничего не решено</td></tr>';

    c.innerHTML = `
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
            <div class="stat-tile">
                <div class="stat-label">Посещения</div>
                <div class="stat-value">${journal.entries.filter(e => e.type === 'visit').length}</div>
            </div>
            <div class="stat-tile">
                <div class="stat-label">Итого баллов</div>
                <div class="stat-value">${effectivePoints}</div>
            </div>
            <div class="stat-tile">
                <div class="stat-label">Оценка</div>
                <div class="stat-value">${effectiveGrade}</div>
            </div>
            <div class="stat-tile">
                <div class="stat-label">Опыт (XP)</div>
                <div class="stat-value">${linkedXP}</div>
            </div>
        </div>

        <div class="mb-6">
            <h3 class="text-xs font-bold uppercase tracking-wider text-mute mb-3"
                style="display:flex; align-items:center; gap:6px;">
                <i class="fas fa-clipboard-list"></i> Журнал баллов
            </h3>
            <div class="overflow-x-auto">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th>Дата</th>
                            <th>Баллы</th>
                            <th>Тип</th>
                            <th>Комментарий</th>
                            <th></th>
                        </tr>
                    </thead>
                    <tbody>${journalEntriesHtml}</tbody>
                </table>
            </div>
        </div>

        <div>
            <h3 class="text-xs font-bold uppercase tracking-wider text-mute mb-3"
                style="display:flex; align-items:center; gap:6px;">
                <i class="fas fa-tasks"></i> Решённые активности в системе
            </h3>
            <div class="overflow-x-auto">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th>Дата</th>
                            <th>Активность</th>
                            <th>XP</th>
                            <th>Статус</th>
                            <th>Фото</th>
                        </tr>
                    </thead>
                    <tbody>${completionsHtml}</tbody>
                </table>
            </div>
        </div>
    `;
}

async function deleteJournalEntry(id, studentId) {
    if (!confirm('Удалить эту запись?')) return;
    await api(`/api/teacher/journal/${id}`, { method: 'DELETE' });
    await loadJournal(state.journalGroup);
    if (document.getElementById('studentActivityModal')) {
        await loadStudentActivity(studentId);
    }
}

async function cleanupGroup(group) {
    if (!confirm(`Удалить группу ${group}? Все практические задания этой группы будут скрыты (лекции останутся).`)) return;
    if (!confirm('Точно?')) return;

    await api('/api/teacher/students/cleanup', {
        method: 'POST',
        body: JSON.stringify({ group, confirm: 'DELETE' })
    });

    await loadJournal(group);
}

// ============ НАВИГАЦИЯ И ЯДРО ============
function navigate(page, params = {}, opts = {}) {
    if (page !== 'activity') _currentScenarioId = null;
    state.currentPage = page;
    if (params && params.id) {
        if (state.activityId !== params.id) {
            _currentActivityData = null;
        }
        state.activityId = params.id;
    }

    const histState = { page: state.currentPage, activityId: state.activityId };
    if (!opts.fromHistory) {
        if (opts.replace) {
            history.replaceState(histState, '');
        } else {
            history.pushState(histState, '');
        }
    }

    // 🔧 FIX (П.3): сохраняем UI-состояние при навигации
    saveUIState();
    render();
}

function render() {
    // 🔧 FIX (П.3): один раз восстанавливаем UI-состояние после F5 (до расчёта контента)
    if (state.isAuthenticated && !_uiRestored) {
        _uiRestored = true;
        restoreUIState();
    }

    const contentHtml = (() => {
        if (!state.isAuthenticated) {
            if (state.currentPage === 'register') return renderRegisterPage();
            return renderLoginPage();
        }
        switch (state.currentPage) {
            case 'materials': return renderMaterialsPage();
            case 'activity': return renderActivityPage();
            case 'profile': return renderProfilePage();
            case 'leaderboard': return renderLeaderboardPage();
            case 'teacher': return renderTeacherHome();
            case 'teacher-students': return renderTeacherStudents();
            case 'teacher-materials': return renderTeacherMaterials();
            case 'teacher-submissions': return renderTeacherSubmissions();
            case 'teacher-leaderboard': return renderTeacherLeaderboard();
            default:
                return state.role === 'teacher'
                    ? renderTeacherMaterials()
                    : renderMaterialsPage();
        }
    })();

    const target = document.getElementById('app') || document.getElementById('root');
    const html = `
        ${renderHeader()}
        <main class="pb-12">${contentHtml}</main>
    `;

    if (target) target.innerHTML = html;
    else document.body.innerHTML = html;

    if (state.isAuthenticated) {
        if (state.currentPage === 'materials') loadMaterials();
        else if (state.currentPage === 'activity') loadActivity();
        else if (state.currentPage === 'profile') loadProfile();
        else if (state.currentPage === 'leaderboard') loadLeaderboard();
        else if (state.currentPage === 'teacher') loadTeacherHomeStats();
        else if (state.currentPage === 'teacher-students') loadJournal(state.teacherGroupFilter || '3-1');
        else if (state.currentPage === 'teacher-materials') loadTeacherMaterials();
        else if (state.currentPage === 'teacher-submissions') loadSubmissions();
        else if (state.currentPage === 'teacher-leaderboard') loadTeacherLeaderboard();
    }

    bindForms();
    // 🔧 FIX (П.3): всегда сохраняем актуальное состояние
    saveUIState();
}

function bindForms() {
    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
        loginForm.onsubmit = async (e) => {
            e.preventDefault();
            const username = document.getElementById('loginUsername')?.value.trim();
            const password = document.getElementById('loginPassword')?.value;
            const errEl = document.getElementById('loginError');
            if (errEl) errEl.classList.add('hidden');

            const res = await api('/api/auth/login', {
                method: 'POST',
                body: JSON.stringify({ username, password, role: state.loginRole })
            });

            if (!res.ok) {
                if (errEl) {
                    errEl.textContent = res.data?.message || 'Неверный логин или пароль';
                    errEl.classList.remove('hidden');
                }
                return;
            }

            const user = res.data.user || res.data;
            state.isAuthenticated = true;
            state.role = user.role || state.loginRole;
            state.currentUser = user.username || username;
            state.userId = user.id || user.userId || null;
            state.userMeta = {
                group: user.group || user.group_label || '3-1',
                course: Number(user.course) || 3,
                semester: Number(user.semester) || 1
            };
            state.baseExperience = Number(user.experience) || 0;
            state.experience = state.baseExperience;
            state.currentPage = state.role === 'teacher' ? 'teacher-materials' : 'materials';
            state.activityId = null;
            _currentActivityData = null;
            // 🔧 FIX (П.3): после логина начинаем с домашней страницы, не восстанавливаем старое
            try { localStorage.removeItem('cryptolab_ui'); } catch (e) {}
            _uiRestored = true;
            history.replaceState({ page: state.currentPage, activityId: null }, '');
            render();
        };
    }

    const registerForm = document.getElementById('registerForm');
    if (registerForm) {
        registerForm.onsubmit = async (e) => {
            e.preventDefault();
            const username = document.getElementById('registerUsername')?.value.trim();
            const password = document.getElementById('registerPassword')?.value;
            const confirmPassword = document.getElementById('registerConfirmPassword')?.value;
            const course = document.getElementById('registerCourse')?.value;
            const semester = document.getElementById('registerSemester')?.value;
            const errEl = document.getElementById('registerError');
            if (errEl) errEl.classList.add('hidden');

            if (password !== confirmPassword) {
                if (errEl) {
                    errEl.textContent = 'Пароли не совпадают';
                    errEl.classList.remove('hidden');
                }
                return;
            }

            const res = await api('/api/auth/register', {
                method: 'POST',
                body: JSON.stringify({
                    username,
                    password,
                    course: Number(course),
                    semester: Number(semester)
                })
            });

            if (!res.ok) {
                if (errEl) {
                    errEl.textContent = res.data?.message || 'Ошибка регистрации';
                    errEl.classList.remove('hidden');
                }
                return;
            }

            state.currentPage = 'login';
            state.activityId = null;
            history.replaceState({ page: 'login', activityId: null }, '');
            render();
        };
    }

    const changePasswordForm = document.getElementById('changePasswordForm');
    if (changePasswordForm) {
        changePasswordForm.onsubmit = async (e) => {
            e.preventDefault();
            const currentPassword = document.getElementById('currentPassword')?.value;
            const newPassword = document.getElementById('newPassword')?.value;
            const errEl = document.getElementById('changePassError');
            const okEl = document.getElementById('changePassSuccess');
            if (errEl) errEl.classList.add('hidden');
            if (okEl) okEl.classList.add('hidden');

            const res = await api('/api/profile/password', {
                method: 'POST',
                body: JSON.stringify({ currentPassword, newPassword })
            });

            if (!res.ok) {
                if (errEl) {
                    errEl.textContent = res.data?.message || 'Не удалось обновить пароль';
                    errEl.classList.remove('hidden');
                }
            } else {
                if (okEl) {
                    okEl.textContent = 'Пароль успешно обновлён';
                    okEl.classList.remove('hidden');
                }
                changePasswordForm.reset();
            }
        };
    }

    const teacherPasswordForm = document.getElementById('teacherPasswordForm');
    if (teacherPasswordForm) {
        teacherPasswordForm.onsubmit = async (e) => {
            e.preventDefault();
            const currentPassword = document.getElementById('teacherCurrentPassword')?.value;
            const newPassword = document.getElementById('teacherNewPassword')?.value;
            const errEl = document.getElementById('teacherPassError');
            const okEl = document.getElementById('teacherPassSuccess');
            if (errEl) errEl.classList.add('hidden');
            if (okEl) okEl.classList.add('hidden');

            const res = await api('/api/teacher/password', {
                method: 'POST',
                body: JSON.stringify({ currentPassword, newPassword })
            });

            if (!res.ok) {
                if (errEl) {
                    errEl.textContent = res.data?.message || 'Не удалось обновить пароль';
                    errEl.classList.remove('hidden');
                }
            } else {
                if (okEl) {
                    okEl.textContent = 'Пароль успешно обновлён';
                    okEl.classList.remove('hidden');
                }
                teacherPasswordForm.reset();
            }
        };
    }

    const addLectureForm = document.getElementById('addLectureForm');
    if (addLectureForm) {
        addLectureForm.onsubmit = async (e) => {
            e.preventDefault();
            const groups = Array.from(document.querySelectorAll('.lec-group-cb:checked')).map(cb => cb.value);
            const title = document.getElementById('lecTitle')?.value.trim();
            const selectedFromServer = document.getElementById('lecFileName')?.value || null;
            const content = document.getElementById('lecContent')?.value.trim();

            const fileName = _selectedLecFileName || selectedFromServer;
            const payload = {
                groups,
                title,
                content,
                file_name: fileName,
                fileName,
                file_data: _selectedLecFileData,
                fileData: _selectedLecFileData,
                file_type: _selectedLecFileType,
                fileType: _selectedLecFileType
            };

            const res = await api('/api/teacher/lectures', {
                method: 'POST',
                body: JSON.stringify(payload)
            });

            if (!res.ok) {
                alert(res.data?.message || 'Не удалось создать лекцию');
                return;
            }
            closeAddLectureModal();
            await loadTeacherMaterials();
        };
    }

    const addActivityForm = document.getElementById('addActivityForm');
    if (addActivityForm) {
        addActivityForm.onsubmit = async (e) => {
            e.preventDefault();
            const groups = Array.from(document.querySelectorAll('.act-group-cb:checked')).map(cb => cb.value);
            const type = document.getElementById('actType')?.value;
            const xp = Number(document.getElementById('actXp')?.value) || 10;
            const title = document.getElementById('actTitle')?.value.trim();
            const description = document.getElementById('actDesc')?.value.trim();
            const correct_answer = document.getElementById('actCorrectAnswer')?.value.trim() || null;
            const serverFileName = document.getElementById('actServerFileName')?.value || null;
            const time_limit = document.getElementById('actTimeLimit')?.value ? Number(document.getElementById('actTimeLimit').value) : null;

            const isQuiz = type === 'test' || type === 'quiz';
            const questions = isQuiz ? _tempQuestions.map(q => ({
                text: q.text,
                question_type: q.question_type,
                options: q.question_type === 'text' ? [] : q.options,
                correct: q.question_type === 'text' ? null : q.correct,
                correct_text: q.question_type === 'text' ? q.correct_text : null
            })) : [];

            const fileName = _selectedFileName || serverFileName;

            const payload = {
                groups,
                type,
                xp,
                title,
                description,
                correct_answer,
                file_name: fileName,
                fileName,
                file_data: _selectedFileData,
                fileData: _selectedFileData,
                file_type: _selectedFileType,
                fileType: _selectedFileType,
                time_limit: type === 'quiz' ? time_limit : null,
                questions
            };

            const res = await api('/api/teacher/activities', {
                method: 'POST',
                body: JSON.stringify(payload)
            });

            if (!res.ok) {
                alert(res.data?.message || 'Не удалось создать активность');
                return;
            }

            closeAddActivityModal();
            await loadTeacherMaterials();
        };
    }

    const editLectureForm = document.getElementById('editLectureForm');
    if (editLectureForm) {
        editLectureForm.onsubmit = async (e) => {
            e.preventDefault();
            const id = editLectureForm.dataset.editId;
            const course = Number(document.getElementById('editLecCourse')?.value);
            const semester = Number(document.getElementById('editLecSemester')?.value);
            const title = document.getElementById('editLecTitle')?.value.trim();
            const selectedFromServer = document.getElementById('editLecFileName')?.value || null;
            const content = document.getElementById('editLecContent')?.value.trim();

            const fileName = _editLecFileName || selectedFromServer;

            const payload = {
                course,
                semester,
                title,
                content,
                file_name: fileName,
                fileName,
                file_data: _editLecFileData,
                fileData: _editLecFileData,
                file_type: _editLecFileType,
                fileType: _editLecFileType
            };

            const res = await api(`/api/teacher/lectures/${id}`, {
                method: 'PUT',
                body: JSON.stringify(payload)
            });

            if (!res.ok) {
                alert(res.data?.message || 'Не удалось сохранить лекцию');
                return;
            }

            document.getElementById('editLectureModal')?.remove();
            await loadTeacherMaterials();
        };
    }

    const editActivityForm = document.getElementById('editActivityForm');
    if (editActivityForm) {
        editActivityForm.onsubmit = async (e) => {
            e.preventDefault();
            const id = editActivityForm.dataset.editId;
            const course = Number(document.getElementById('editActCourse')?.value);
            const semester = Number(document.getElementById('editActSemester')?.value);
            const groups = Array.from(document.querySelectorAll('.edit-act-group-cb:checked')).map(cb => cb.value);
            const type = document.getElementById('editActType')?.value;
            const xp = Number(document.getElementById('editActXp')?.value) || 10;
            const title = document.getElementById('editActTitle')?.value.trim();
            const description = document.getElementById('editActDesc')?.value.trim();
            const correct_answer = document.getElementById('editActCorrectAnswer')?.value.trim() || null;
            const serverFileName = document.getElementById('editActServerFileName')?.value || null;
            const time_limit = document.getElementById('editActTimeLimit')?.value ? Number(document.getElementById('editActTimeLimit').value) : null;

            const isQuiz = type === 'test' || type === 'quiz';
            const questions = isQuiz ? _editTempQuestions.map(q => ({
                text: q.text,
                question_type: q.question_type,
                options: q.question_type === 'text' ? [] : q.options,
                correct: q.question_type === 'text' ? null : q.correct,
                correct_text: q.question_type === 'text' ? q.correct_text : null
            })) : [];

            const fileName = _editActFileName || serverFileName;

            const payload = {
                course,
                semester,
                groups,
                type,
                xp,
                title,
                description,
                correct_answer,
                file_name: fileName,
                fileName,
                file_data: _editActFileData,
                fileData: _editActFileData,
                file_type: _editActFileType,
                fileType: _editActFileType,
                time_limit: type === 'quiz' ? time_limit : null,
                questions
            };

            const res = await api(`/api/teacher/activities/${id}`, {
                method: 'PUT',
                body: JSON.stringify(payload)
            });

            if (!res.ok) {
                alert(res.data?.message || 'Не удалось сохранить активность');
                return;
            }

            document.getElementById('editActivityModal')?.remove();
            await loadTeacherMaterials();
        };
    }
}

function logout() {
    state.isAuthenticated = false;
    state.role = null;
    state.currentUser = null;
    state.userId = null;
    state.userMeta = null;
    state.baseExperience = 0;
    state.experience = 0;
    state.currentPage = 'login';
    state.activityId = null;
    _currentActivityData = null;
    // 🔧 FIX (П.3): очищаем сохранённое UI-состояние
    try { localStorage.removeItem('cryptolab_ui'); } catch (e) {}
    _uiRestored = false;
    api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    history.replaceState({ page: 'login', activityId: null }, '');
    render();
}

async function checkAuth() {
    try {
        const { ok, data } = await api('/api/auth/me');
        if (ok && (data.user || data.username || data.id)) {
            const user = data.user || data;
            state.isAuthenticated = true;
            state.role = user.role || 'student';
            state.currentUser = user.username || null;
            state.userId = user.id || user.userId || null;
            state.userMeta = {
                group: user.group || user.group_label || '3-1',
                course: Number(user.course) || 3,
                semester: Number(user.semester) || 1
            };
            state.baseExperience = Number(user.experience) || 0;
            state.experience = state.baseExperience;
            state.currentPage = state.role === 'teacher' ? 'teacher-materials' : 'materials';
        }
    } catch (e) {}
}

// ============ КНОПКА «НАЗАД / ВПЕРЁД» БРАУЗЕРА ============
window.addEventListener('popstate', (e) => {
    const st = e.state || {};
    const defaultPage = state.role === 'teacher' ? 'teacher-materials' : 'materials';
    const page = st.page || defaultPage;

    // Защита: если роль не та — не пускаем на чужую страницу
    if (String(page).startsWith('teacher') && state.role !== 'teacher') {
        return;
    }
    if (String(page) === 'register' && state.isAuthenticated) {
        return;
    }

    const newId = st.activityId || null;
    if (state.activityId !== newId) {
        _currentActivityData = null;
    }
    state.activityId = newId;
    state.currentPage = page;
    render();
});

// ============ ЗАПУСК ПРИЛОЖЕНИЯ ============
async function initApp() {
    injectCustomStyles();
    await checkAuth();
    render();
    history.replaceState(
        { page: state.currentPage, activityId: state.activityId },
        ''
    );

    // 🔧 NEW: сценарий по QR/ссылке — окно только после принятия
    const sid = getScenarioIdFromLocation();
    if (sid) {
        const sidNum = Number(sid);
        if (state.isAuthenticated && state.role === 'student') {
            const res = await api(`/api/scenario/${sidNum}`);
            const accepted = !!(res.ok && res.data?.progress?.accepted);
            if (accepted) {
                openScenarioById(sidNum);
            } else if (state.currentPage !== 'materials') {
                navigate('materials', {}, { replace: true });
            }
        } else {
            openScenarioById(sidNum);
        }
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
} else {
    initApp();
}