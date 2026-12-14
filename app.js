// ============ НАСТРОЙКА PDF.JS ============
if (window.pdfjsLib) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

// ============ СОСТОЯНИЕ ============
let state = {
    currentPage: 'login',
    studentFilterGroup: 'all',
    loginRole: 'student',
    isAuthenticated: false,
    role: null,
    currentUser: null,
    userId: null,
    userMeta: null,
    experience: 0,
    activityId: null,
    activityFilter: 'all'
};

let _allActivities = [];
let _allLectures = [];
let _tempQuestions = [];
let _editTempQuestions = [];
let _selectedFileData = null;
let _selectedFileName = null;
let _selectedFileType = null;
let _editActFileData = null;
let _editActFileName = null;
let _editActFileType = null;
let quizTimerInterval = null;
let quizTimeLeft = 0;

// ============ ВСПОМОГАТЕЛЬНЫЕ ============
function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function formatDate(dateStr) {
    if (!dateStr) return '';
    try { const d = new Date(dateStr.replace(' ', 'T') + 'Z'); return d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return dateStr; }
}
function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
}
async function api(path, opts = {}) {
    const res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...opts });
    let data = null; try { data = await res.json(); } catch {}
    return { ok: res.ok, data: data || {}, status: res.status };
}
function getFileIcon(fileName) {
    if (!fileName) return null;
    const ext = fileName.split('.').pop().toLowerCase();
    if (['pdf'].includes(ext)) return { icon: 'fa-file-pdf', color: 'text-blush-500', bg: 'bg-blush-50' };
    if (['doc', 'docx'].includes(ext)) return { icon: 'fa-file-word', color: 'text-lav-500', bg: 'bg-lav-50' };
    if (['xls', 'xlsx'].includes(ext)) return { icon: 'fa-file-excel', color: 'text-lav-600', bg: 'bg-lav-50' };
    if (['zip', 'rar', '7z', 'tar'].includes(ext)) return { icon: 'fa-file-archive', color: 'text-sand-500', bg: 'bg-sand-100' };
    if (['py'].includes(ext)) return { icon: 'fa-file-code', color: 'text-lav-600', bg: 'bg-lav-50' };
    if (['js', 'ts'].includes(ext)) return { icon: 'fa-file-code', color: 'text-lav-600', bg: 'bg-lav-50' };
    if (['html', 'css', 'json'].includes(ext)) return { icon: 'fa-file-code', color: 'text-peach-600', bg: 'bg-peach-50' };
    return { icon: 'fa-file', color: 'text-mute', bg: 'bg-sand-100' };
}
const TYPE_CONFIG = {
    custom: { label: 'Задача', icon: 'fa-pen-fancy', bg: 'bg-lav-50', border: 'border-lav-200', text: 'text-lav-700', iconBg: 'bg-lav-100' },
    cipher: { label: 'Шифры', icon: 'fa-key', bg: 'bg-peach-50', border: 'border-peach-200', text: 'text-peach-700', iconBg: 'bg-peach-100' },
    quiz: { label: 'Квиз', icon: 'fa-question', bg: 'bg-blush-50', border: 'border-blush-200', text: 'text-blush-700', iconBg: 'bg-blush-100' },
    game: { label: 'Своя игра', icon: 'fa-dice', bg: 'bg-sand-200', border: 'border-sand-300', text: 'text-ink', iconBg: 'bg-sand-300' },
    test: { label: 'Тест', icon: 'fa-check-square', bg: 'bg-peach-100', border: 'border-peach-300', text: 'text-peach-700', iconBg: 'bg-peach-200' }
};

// ============ ШАПКА ============
function renderHeader() {
    if (!state.isAuthenticated) return '';
    const isTeacher = state.role === 'teacher';
    const homePage = isTeacher ? 'teacher' : 'materials';

    return `
        <header class="sticky top-0 z-50 bg-white/80 backdrop-blur-xl border-b border-sand-200">
            <div class="w-full px-4 lg:px-6 2xl:px-8 py-3">
                <div class="flex items-center justify-between gap-4">
                    <button onclick="navigate('${homePage}')" class="flex items-center gap-2 group">
                        <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-peach-400 to-peach-600 flex items-center justify-center shadow-lg shadow-peach-200 group-hover:scale-105 transition-transform">
                            <i class="fas fa-shield-alt text-white"></i>
                        </div>
                        <div class="text-left hidden sm:block">
                            <div class="font-extrabold text-ink leading-tight text-lg">Crypto<span class="text-peach-500">Lab</span></div>
                            <div class="text-[10px] uppercase tracking-wider text-mute font-semibold">${isTeacher ? 'Преподаватель' : 'Студент'}</div>
                        </div>
                    </button>

                    ${isTeacher ? `
                    <div class="flex items-center gap-2">
                        <div class="flex items-center gap-1 bg-sand-100 p-1 rounded-xl flex-wrap">
                            <button onclick="navigate('teacher-students')" class="px-3 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition ${state.currentPage === 'teacher-students' ? 'bg-white text-peach-600 shadow-sm' : 'text-mute hover:text-ink'}">
                                <i class="fas fa-users"></i><span class="hidden sm:inline">Студенты</span>
                            </button>
                            <button onclick="navigate('teacher-materials')" class="px-3 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition ${state.currentPage === 'teacher-materials' ? 'bg-white text-peach-600 shadow-sm' : 'text-mute hover:text-ink'}">
                                <i class="fas fa-book"></i><span class="hidden sm:inline">Материалы</span>
                            </button>
                            <button onclick="navigate('teacher-submissions')" class="px-3 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition ${state.currentPage === 'teacher-submissions' ? 'bg-white text-peach-600 shadow-sm' : 'text-mute hover:text-ink'}">
                                <i class="fas fa-camera"></i><span class="hidden sm:inline">Проверка</span>
                            </button>
                            <button onclick="navigate('teacher')" class="px-3 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition ${state.currentPage === 'teacher' ? 'bg-white text-peach-600 shadow-sm' : 'text-mute hover:text-ink'}">
                                <i class="fas fa-user-circle"></i><span class="hidden sm:inline">Кабинет</span>
                            </button>
                        </div>
                        <button onclick="logout()" class="w-9 h-9 rounded-xl flex items-center justify-center text-blush-400 hover:bg-blush-50 transition" title="Выйти">
                            <i class="fas fa-sign-out-alt"></i>
                        </button>
                    </div>
                    ` : `
                    <div class="flex items-center gap-2 sm:gap-3">
                        <button onclick="navigate('leaderboard')" class="flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium transition ${state.currentPage === 'leaderboard' ? 'bg-sand-200 text-ink' : 'text-mute hover:bg-sand-100'}">
                            <i class="fas fa-trophy text-peach-500"></i><span class="hidden sm:inline">Рейтинг</span>
                        </button>
                        <button onclick="navigate('profile')" class="flex items-center gap-2 px-2 py-1.5 rounded-xl hover:bg-sand-100 transition">
                            <div class="w-9 h-9 rounded-full bg-gradient-to-br from-peach-400 to-peach-600 flex items-center justify-center shadow-md">
                                <i class="fas fa-user text-white text-sm"></i>
                            </div>
                            <span class="hidden md:inline text-sm text-ink font-semibold">${escapeHtml(state.currentUser || '')}</span>
                        </button>
                        <button onclick="logout()" class="w-9 h-9 rounded-xl flex items-center justify-center text-blush-400 hover:bg-blush-50 transition" title="Выйти">
                            <i class="fas fa-sign-out-alt"></i>
                        </button>
                    </div>
                    `}
                </div>
            </div>
        </header>
    `;
}

// ============ ЛОГИН / РЕГИСТРАЦИЯ ============
function renderLoginPage() {
    const isStudent = state.loginRole === 'student';
    const tabBase = 'flex-1 py-3 font-semibold border-b-2 transition text-sm flex items-center justify-center gap-2';
    return `
        <div class="min-h-screen flex items-center justify-center p-4 relative">
            <div class="absolute top-10 left-10 w-72 h-72 bg-peach-200 rounded-full blur-3xl opacity-40 pointer-events-none"></div>
            <div class="absolute bottom-10 right-10 w-96 h-96 bg-lav-200 rounded-full blur-3xl opacity-30 pointer-events-none"></div>
            <div class="relative w-full max-w-md z-10 fade-in">
                <div class="cyber-card p-8">
                    <div class="text-center mb-6">
                        <div class="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-peach-400 to-peach-600 rounded-2xl mb-4 mx-auto shadow-lg shadow-peach-200">
                            <i class="fas fa-shield-alt text-white text-2xl"></i>
                        </div>
                        <h1 class="text-2xl font-bold mb-1 text-ink">Вход</h1>
                        <p class="text-mute text-sm">CryptoLab Platform</p>
                    </div>
                    <div class="flex border-b border-sand-200 mb-6">
                        <button type="button" onclick="switchLoginRole('student')" class="${tabBase} ${isStudent ? 'border-peach-400 text-peach-600' : 'border-transparent text-mute hover:text-ink'}">Студент</button>
                        <button type="button" onclick="switchLoginRole('teacher')" class="${tabBase} ${!isStudent ? 'border-peach-400 text-peach-600' : 'border-transparent text-mute hover:text-ink'}">Преподаватель</button>
                    </div>
                    <form id="loginForm" class="space-y-5">
                        <div id="loginError" class="hidden bg-blush-50 border border-blush-200 text-blush-600 p-3 rounded-lg text-sm"></div>
                        <div class="space-y-2">
                            <label class="block text-sm font-medium text-ink">Имя пользователя</label>
                            <div class="relative">
                                <input type="text" id="loginUsername" class="w-full px-4 py-3 pl-10 bg-white border border-sand-300 rounded-lg outline-none focus:border-peach-400 focus:ring-2 focus:ring-peach-200 transition" placeholder="username" required />
                                <i class="fas fa-user absolute left-3 top-3.5 text-mute"></i>
                            </div>
                        </div>
                        <div class="space-y-2">
                            <label class="block text-sm font-medium text-ink">Пароль</label>
                            <div class="relative">
                                <input type="password" id="loginPassword" class="w-full px-4 py-3 pl-10 bg-white border border-sand-300 rounded-lg outline-none focus:border-peach-400 focus:ring-2 focus:ring-peach-200 transition" placeholder="••••••••" required />
                                <i class="fas fa-lock absolute left-3 top-3.5 text-mute"></i>
                            </div>
                        </div>
                        <button type="submit" class="w-full py-3 neon-button">Войти</button>
                        ${isStudent ? `<div class="text-center pt-2 border-t border-sand-200"><p class="text-mute text-sm">Нет аккаунта? <a href="#" onclick="navigate('register')" class="text-peach-600 font-medium hover:text-peach-700">Создать</a></p></div>` : ''}
                    </form>
                </div>
            </div>
        </div>`;
}

function renderRegisterPage() {
    return `
        <div class="min-h-screen flex items-center justify-center p-4 relative">
            <div class="absolute top-10 right-10 w-72 h-72 bg-lav-200 rounded-full blur-3xl opacity-40 pointer-events-none"></div>
            <div class="relative w-full max-w-md z-10 fade-in">
                <div class="cyber-card p-8">
                    <div class="text-center mb-6">
                        <div class="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-lav-400 to-lav-600 rounded-2xl mb-4 mx-auto shadow-lg shadow-lav-200">
                            <i class="fas fa-user-plus text-white text-2xl"></i>
                        </div>
                        <h1 class="text-2xl font-bold mb-1 text-ink">Регистрация</h1>
                        <p class="text-mute text-sm">Присоединяйся к группе</p>
                    </div>
                    <form id="registerForm" class="space-y-4">
                        <div id="registerError" class="hidden bg-blush-50 border border-blush-200 text-blush-600 p-3 rounded-lg text-sm"></div>
                        <div class="space-y-2">
                            <label class="block text-sm font-medium text-ink">Имя пользователя</label>
                            <input type="text" id="registerUsername" class="w-full px-4 py-3 bg-white border border-sand-300 rounded-lg outline-none focus:border-lav-400 focus:ring-2 focus:ring-lav-200 transition" placeholder="username" required />
                        </div>
                        <div class="grid grid-cols-2 gap-3">
                            <div class="space-y-2">
                                <label class="block text-sm font-medium text-ink">Курс</label>
                                <select id="registerCourse" class="w-full px-3 py-3 bg-white border border-sand-300 rounded-lg outline-none" required>
                                    <option value="">Выбери</option><option value="3">3</option><option value="4">4</option>
                                </select>
                            </div>
                            <div class="space-y-2">
                                <label class="block text-sm font-medium text-ink">Семестр</label>
                                <select id="registerSemester" class="w-full px-3 py-3 bg-white border border-sand-300 rounded-lg outline-none" required>
                                    <option value="">Сначала курс</option>
                                </select>
                            </div>
                        </div>
                        <div class="space-y-2">
                            <label class="block text-sm font-medium text-ink">Пароль</label>
                            <input type="password" id="registerPassword" class="w-full px-4 py-3 bg-white border border-sand-300 rounded-lg outline-none" placeholder="минимум 6 символов" required />
                        </div>
                        <div class="space-y-2">
                            <label class="block text-sm font-medium text-ink">Подтверждение</label>
                            <input type="password" id="registerConfirmPassword" class="w-full px-4 py-3 bg-white border border-sand-300 rounded-lg outline-none" placeholder="повтори пароль" required />
                        </div>
                        <button type="submit" class="w-full py-3 btn-primary">Создать аккаунт</button>
                        <div class="text-center pt-2 border-t border-sand-200">
                            <p class="text-mute text-sm">Есть аккаунт? <a href="#" onclick="navigate('login')" class="text-peach-600 font-medium">Войти</a></p>
                        </div>
                    </form>
                </div>
            </div>
        </div>`;
}

// ============ ПРОФИЛЬ СТУДЕНТА ============
function renderProfilePage() {
    const meta = state.userMeta || {};
    return `
        <div class="w-full px-4 lg:px-6 xl:px-8 py-8 fade-in">
            <div class="w-full max-w-6xl mx-auto">
                <h1 class="text-3xl font-bold mb-6 text-ink">Профиль</h1>
                <div class="grid md:grid-cols-2 gap-6">
                    <div class="cyber-card p-6 relative overflow-hidden">
                        <div class="absolute top-0 right-0 w-32 h-32 bg-peach-100 rounded-full blur-2xl opacity-60 -mr-16 -mt-16"></div>
                        <div class="relative">
                            <div class="flex items-center gap-4 mb-6">
                                <div class="w-16 h-16 rounded-2xl bg-gradient-to-br from-peach-400 to-peach-600 flex items-center justify-center shadow-lg shadow-peach-200">
                                    <i class="fas fa-user text-white text-2xl"></i>
                                </div>
                                <div>
                                    <h2 class="text-xl font-bold text-ink">${escapeHtml(state.currentUser || '')}</h2>
                                    <p class="text-mute text-sm">Группа ${escapeHtml(meta.group || '').replace('-', '.')}</p>
                                </div>
                            </div>
                            <div class="bg-gradient-to-br from-sand-50 to-sand-100 rounded-xl p-4 border border-sand-200">
                                <div class="flex items-center justify-between mb-2">
                                    <span class="text-xs uppercase tracking-wider text-mute font-semibold">Опыт</span>
                                    <span class="text-2xl font-extrabold text-peach-600">${state.experience} XP</span>
                                </div>
                                <div class="h-2 bg-white rounded-full overflow-hidden">
                                    <div class="h-full bg-gradient-to-r from-peach-300 to-peach-500 rounded-full transition-all" style="width: ${Math.min(100, (state.experience / 500) * 100)}%"></div>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div class="cyber-card p-6">
                        <h3 class="text-lg font-bold text-ink mb-4"><i class="fas fa-key text-peach-500 mr-2"></i>Смена пароля</h3>
                        <form id="changePasswordForm" class="space-y-4">
                            <div id="changePassError" class="hidden bg-blush-50 border border-blush-200 text-blush-600 p-3 rounded-lg text-sm"></div>
                            <div id="changePassSuccess" class="hidden bg-lav-50 border border-lav-200 text-lav-600 p-3 rounded-lg text-sm"></div>
                            <input type="password" id="currentPassword" class="w-full px-4 py-2 bg-white border border-sand-300 rounded-lg outline-none" placeholder="Текущий пароль" required />
                            <input type="password" id="newPassword" class="w-full px-4 py-2 bg-white border border-sand-300 rounded-lg outline-none" placeholder="Новый пароль" required />
                            <button type="submit" class="w-full py-2 bg-peach-500 text-white rounded-lg hover:bg-peach-600 font-medium">Обновить</button>
                        </form>
                    </div>
                </div>
            </div>
        </div>`;
}

// ============ МАТЕРИАЛЫ (студент) ============
function renderMaterialsPage() {
    const isCipherAllowed = state.userMeta && state.userMeta.group === '3-1';
    return `
        <div class="w-full px-4 lg:px-6 xl:px-8 2xl:px-10 py-6 fade-in">
            <div class="mb-8 p-6 rounded-2xl bg-gradient-to-r from-peach-100 via-peach-200 to-lav-100 text-ink shadow-lg shadow-peach-100/50 border border-peach-200 relative overflow-hidden">
                <div class="absolute top-0 right-0 w-64 h-64 bg-white rounded-full blur-3xl opacity-40 -mr-20 -mt-20"></div>
                <div class="relative flex items-center justify-between flex-wrap gap-4">
                    <div>
                        <p class="text-peach-700 text-sm font-bold uppercase tracking-wider">${state.userMeta ? escapeHtml(state.userMeta.group).replace('-', '.') : ''}</p>
                        <h1 class="text-3xl font-bold mt-1">Учебный материал</h1>
                    </div>
                    <div class="bg-white/70 backdrop-blur rounded-xl px-4 py-2 border border-white">
                        <div class="text-xs uppercase tracking-wider text-mute font-semibold">Твой опыт</div>
                        <div class="text-2xl font-extrabold text-peach-600">${state.experience} XP</div>
                    </div>
                </div>
            </div>
            <div class="mb-12">
                <div class="flex items-center gap-3 mb-4">
                    <div class="w-9 h-9 rounded-lg bg-lav-100 flex items-center justify-center"><i class="fas fa-book text-lav-600"></i></div>
                    <h2 class="text-2xl font-bold text-ink">Теория</h2>
                </div>
                <div id="lecturesList" class="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8 gap-3">
                    <p class="text-mute">Загрузка...</p>
                </div>
            </div>
            <div>
                <div class="flex items-center gap-3 mb-4">
                    <div class="w-9 h-9 rounded-lg bg-peach-100 flex items-center justify-center"><i class="fas fa-tasks text-peach-600"></i></div>
                    <h2 class="text-2xl font-bold text-ink">Активности</h2>
                </div>
                <div class="flex flex-wrap gap-2 mb-6" id="activityFilters">
                    <button onclick="setFilter('all')" class="tab-btn ${state.activityFilter === 'all' ? 'active' : ''}"><i class="fas fa-th-large"></i> Все</button>
                    <button onclick="setFilter('custom')" class="tab-btn ${state.activityFilter === 'custom' ? 'active' : ''}"><i class="fas fa-pen-fancy"></i> Задачи</button>
                    ${isCipherAllowed ? `<button onclick="setFilter('cipher')" class="tab-btn ${state.activityFilter === 'cipher' ? 'active' : ''}"><i class="fas fa-key"></i> Шифры</button>` : ''}
                    <button onclick="setFilter('quiz')" class="tab-btn ${state.activityFilter === 'quiz' ? 'active' : ''}"><i class="fas fa-question"></i> Квизы</button>
                    <button onclick="setFilter('test')" class="tab-btn ${state.activityFilter === 'test' ? 'active' : ''}"><i class="fas fa-check-square"></i> Тесты</button>
                    <button onclick="setFilter('game')" class="tab-btn ${state.activityFilter === 'game' ? 'active' : ''}"><i class="fas fa-dice"></i> Своя игра</button>
                </div>
                <div id="activitiesGrid" class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-4">
                    <p class="text-mute">Загрузка...</p>
                </div>
            </div>
        </div>`;
}

async function loadMaterials() {
    if (!state.userMeta) return;
    const [lecRes, actRes, profRes] = await Promise.all([
        api(`/api/lectures?course=${state.userMeta.course}&semester=${state.userMeta.semester}`),
        api(`/api/activities?course=${state.userMeta.course}&semester=${state.userMeta.semester}`),
        api('/api/profile')
    ]);

    if (profRes.ok) {
        state.experience = Number(profRes.data.experience) || 0;
        const heroXp = document.querySelector('.text-2xl.font-extrabold.text-peach-600');
        if (heroXp) heroXp.textContent = `${state.experience} XP`;
    }

    const lecContainer = document.getElementById('lecturesList');
    if (lecContainer) {
        if (!lecRes.ok || !lecRes.data.length) {
            lecContainer.innerHTML = '<p class="text-mute col-span-full">Лекций нет.</p>';
        } else {
            lecContainer.innerHTML = lecRes.data.map(l => {
                const hasFile = Number(l.has_file) === 1 || !!l.file_name;
                const fIcon = l.file_name ? getFileIcon(l.file_name) : { icon: 'fa-file-alt', color: 'text-lav-600', bg: 'bg-lav-50' };
                const label = hasFile ? 'PDF' : 'Текст';
                return `
                    <button onclick="openLecture(${l.id})" class="tile-card bg-lav-50 border-lav-200 border text-lav-700 text-left relative overflow-hidden p-3">
                        <div class="flex justify-between items-start z-10 relative">
                            <div class="tile-icon bg-lav-100 shadow-sm w-8 h-8 text-sm">
                                <i class="fas ${fIcon.icon}"></i>
                            </div>
                            <span class="text-[9px] font-bold uppercase tracking-wider bg-white/70 rounded-full px-1.5 py-0.5 text-lav-700">${label}</span>
                        </div>
                        <div class="z-10 relative mt-1">
                            <h3 class="font-bold text-ink text-xs mt-1 line-clamp-2 leading-snug">${escapeHtml(l.title)}</h3>
                        </div>
                    </button>
                `;
            }).join('');
        }
    }

    _allActivities = actRes.ok ? actRes.data : [];
    renderActivityGrid();
}

async function openLecture(id) {
    const { ok, data } = await api(`/api/lectures/${id}`);
    if (!ok) { alert('Не удалось загрузить лекцию'); return; }

    if (data.file_name) {
        const fileUrl = `/lectures/${encodeURIComponent(data.file_name)}`;
        showLectureModal(data.title, fileUrl, null, data.file_name);
    } else {
        showLectureModal(data.title, null, data.content || 'Без текста', null);
    }
}

function showLectureModal(title, pdfUrl, textContent, fileName) {
    closeLectureModal();
    const modal = document.createElement('div');
    modal.id = 'lectureModal';
    const bodyHtml = pdfUrl
        ? `<div id="pdfContainer" class="flex-1 w-full bg-sand-100 overflow-auto p-4 sm:p-8 flex flex-col items-center gap-6 relative">
             <div class="absolute inset-0 flex items-center justify-center pointer-events-none z-10" id="pdfLoader">
                 <div class="bg-white/90 backdrop-blur px-4 py-3 rounded-xl shadow-sm text-ink font-medium flex items-center gap-2"><i class="fas fa-spinner fa-spin text-peach-500"></i> Загрузка лекции...</div>
             </div>
           </div>`
        : `<div class="flex-1 overflow-auto p-6"><p class="text-ink whitespace-pre-wrap leading-relaxed text-lg">${escapeHtml(textContent)}</p></div>`;
    const actionsHtml = pdfUrl ? `
        <a href="${pdfUrl}" download="${escapeHtml(fileName || 'lecture.pdf')}" class="px-3 py-1.5 text-sm bg-sand-100 rounded-lg hover:bg-sand-200 transition"><i class="fas fa-download mr-1"></i>Скачать</a>
        <a href="${pdfUrl}" target="_blank" rel="noopener" class="px-3 py-1.5 text-sm bg-sand-100 rounded-lg hover:bg-sand-200 transition"><i class="fas fa-external-link-alt mr-1"></i>В новой вкладке</a>
    ` : '';
    modal.innerHTML = `
        <div class="fixed inset-0 z-[100] bg-ink/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4" onclick="if(event.target===this) closeLectureModal()">
            <div class="bg-white rounded-2xl w-full max-w-5xl h-[92vh] flex flex-col overflow-hidden shadow-2xl">
                <div class="flex items-center justify-between gap-3 p-3 sm:p-4 border-b border-sand-200 shrink-0">
                    <h2 class="font-bold text-ink truncate">${escapeHtml(title)}</h2>
                    <div class="flex items-center gap-2 shrink-0">${actionsHtml}
                        <button onclick="closeLectureModal()" class="w-8 h-8 rounded-lg hover:bg-sand-100 transition flex items-center justify-center" title="Закрыть"><i class="fas fa-times"></i></button>
                    </div>
                </div>${bodyHtml}
            </div>
        </div>`;
    document.body.appendChild(modal);
    if (pdfUrl) renderPdfInModal(pdfUrl);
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
            canvas.className = 'max-w-full h-auto bg-white shadow-md rounded-sm border border-sand-200';
            container.appendChild(canvas);
            await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
            if (i === 1 && loader) loader.style.display = 'none';
        }
    } catch (error) {
        if (loader) loader.innerHTML = `<div class="text-blush-600 font-bold bg-white px-4 py-2 rounded-lg"><i class="fas fa-exclamation-triangle mr-2"></i>Ошибка отображения PDF</div>`;
    }
}

function closeLectureModal() {
    const m = document.getElementById('lectureModal');
    if (m) m.remove();
}

function setFilter(type) {
    state.activityFilter = type;
    document.querySelectorAll('#activityFilters .tab-btn').forEach(btn => {
        if ((btn.getAttribute('onclick') || '').includes(`'${type}'`)) btn.classList.add('active');
        else btn.classList.remove('active');
    });
    renderActivityGrid();
}

function renderActivityGrid() {
    const grid = document.getElementById('activitiesGrid');
    if (!grid) return;
    let filtered = _allActivities;
    if (state.activityFilter !== 'all') filtered = _allActivities.filter(a => a.type === state.activityFilter);

    if (!filtered.length) {
        grid.innerHTML = '<p class="text-mute col-span-full">В этой категории пока пусто.</p>';
        return;
    }

    grid.innerHTML = filtered.map(a => {
        const cfg = TYPE_CONFIG[a.type] || TYPE_CONFIG.custom;
        const fileIcon = getFileIcon(a.file_name);
        const isCompleted = Number(a.completed) === 1;
        return `
            <button onclick="navigate('activity', {id: ${a.id}})" class="tile-card ${cfg.bg} ${cfg.border} border ${cfg.text} text-left relative overflow-hidden">
                ${isCompleted ? `<div class="absolute top-2 right-2 bg-white rounded-full w-6 h-6 flex items-center justify-center shadow-sm z-20"><i class="fas fa-check text-lav-500 text-xs"></i></div>` : ''}
                <div class="flex justify-between items-start z-10 relative">
                    <div class="tile-icon ${cfg.iconBg} shadow-sm">
                        <i class="fas ${cfg.icon}"></i>
                    </div>
                    ${fileIcon && !isCompleted ? `<div class="text-xl ${fileIcon.color}"><i class="fas ${fileIcon.icon}"></i></div>` : ''}
                </div>
                <div class="z-10 relative mt-2">
                    <span class="text-[10px] uppercase tracking-wider font-bold opacity-70">${cfg.label}</span>
                    <h3 class="font-bold text-ink text-sm mt-1 line-clamp-2 leading-snug">${escapeHtml(a.title)}</h3>
                    <div class="mt-2 inline-flex items-center gap-1 text-[11px] font-bold bg-white/70 rounded-full px-2 py-0.5 text-ink">
                        <i class="fas fa-star text-peach-400"></i> ${a.xp || 10} XP
                    </div>
                </div>
            </button>
        `;
    }).join('');
}

// ============ СТРАНИЦА АКТИВНОСТИ (студент) ============
function renderActivityPage() {
    return `
        <div class="w-full px-4 lg:px-6 xl:px-8 py-8 fade-in">
            <div class="w-full max-w-5xl mx-auto">
                <button onclick="navigate('materials')" class="text-sm text-mute hover:text-ink mb-4 inline-flex items-center gap-2 transition">
                    <i class="fas fa-arrow-left"></i> Назад
                </button>
                <div id="activityContent"><p class="text-mute">Загрузка...</p></div>
            </div>
        </div>`;
}

async function loadActivity() {
    if (!state.activityId) { navigate('materials'); return; }
    const { ok, data } = await api(`/api/activities/${state.activityId}`);
    const container = document.getElementById('activityContent');
    if (!container) return;
    if (!ok) { container.innerHTML = '<p class="text-blush-600">Ошибка</p>'; return; }

    const cfg = TYPE_CONFIG[data.type] || TYPE_CONFIG.custom;
    const fileIcon = data.file_name ? getFileIcon(data.file_name) : null;
    const isTest = data.type === 'test' || data.type === 'quiz';
    const isCustom = data.type === 'custom';

    let downloadBtn = '';
    if (data.file_data && data.file_name) {
        downloadBtn = `
            <div class="mt-6 p-4 rounded-xl border border-sand-200 bg-sand-50 flex items-center justify-between gap-4 flex-wrap">
                <div class="flex items-center gap-3 min-w-0">
                    <div class="w-12 h-12 rounded-lg ${fileIcon.bg} flex items-center justify-center text-2xl ${fileIcon.color} shrink-0"><i class="fas ${fileIcon.icon}"></i></div>
                    <div class="min-w-0">
                        <div class="font-bold text-ink truncate">${escapeHtml(data.file_name)}</div>
                        <div class="text-xs text-mute">Прикрепленный файл (base64)</div>
                    </div>
                </div>
                <a href="data:application/octet-stream;base64,${data.file_data}" download="${escapeHtml(data.file_name)}" class="px-4 py-2 bg-white border border-sand-300 rounded-lg text-sm font-medium hover:bg-sand-100 transition flex items-center gap-2 shrink-0"><i class="fas fa-download"></i> Скачать</a>
            </div>`;
    } else if (data.file_name) {
        downloadBtn = `
            <div class="mt-6 p-4 rounded-xl border border-sand-200 bg-sand-50 flex items-center justify-between gap-4 flex-wrap">
                <div class="flex items-center gap-3 min-w-0">
                    <div class="w-12 h-12 rounded-lg ${fileIcon.bg} flex items-center justify-center text-2xl ${fileIcon.color} shrink-0"><i class="fas ${fileIcon.icon}"></i></div>
                    <div class="min-w-0">
                        <div class="font-bold text-ink truncate">${escapeHtml(data.file_name)}</div>
                        <div class="text-xs text-mute">Файл из папки tasks</div>
                    </div>
                </div>
                <a href="/tasks/${encodeURIComponent(data.file_name)}" target="_blank" class="px-4 py-2 bg-white border border-sand-300 rounded-lg text-sm font-medium hover:bg-sand-100 transition flex items-center gap-2 shrink-0"><i class="fas fa-download"></i> Скачать</a>
            </div>`;
    }

    let photoBlock = '';
    if (isCustom) {
        photoBlock = `
            <div class="mt-6 p-4 rounded-xl border border-sand-200 bg-sand-50">
                <h3 class="font-bold text-ink mb-3"><i class="fas fa-camera text-peach-500 mr-2"></i>Фото решения</h3>
                <div id="photosList" class="flex flex-wrap gap-2 mb-3"></div>
                <div class="flex items-center gap-2 flex-wrap">
                    <input type="file" id="taskPhotoInput" accept="image/*" multiple class="text-sm" />
                    <button onclick="uploadTaskPhotos()" class="px-4 py-2 bg-peach-500 text-white rounded-lg hover:bg-peach-600 text-sm font-medium"><i class="fas fa-upload mr-1"></i>Загрузить фото</button>
                </div>
                <div id="photoUploadStatus" class="text-sm text-mute mt-2"></div>
            </div>`;
    }

    let actionHtml = '';
    if (isTest) {
        const alreadyNote = data.completed
            ? `<div class="mb-4 p-3 bg-lav-50 border border-lav-200 rounded-xl text-sm text-lav-700">Вы уже проходили этот тест. Повторное прохождение не начисляет XP.</div>`
            : '';
        const timerHtml = (data.type === 'quiz' && data.time_limit)
            ? `<div class="mb-4 p-3 bg-peach-100 rounded-xl text-center font-bold text-peach-700 text-xl">Осталось: <span id="quizTimer">--:--</span></div>`
            : '';
        actionHtml = `
            ${alreadyNote}
            <div class="flex justify-end mb-2">
                <button onclick="toggleTestFullscreen()" class="px-3 py-2 text-sm bg-sand-100 rounded-lg hover:bg-sand-200 transition"><i class="fas fa-expand mr-1"></i>На весь экран</button>
            </div>
            <div id="testFullscreenContainer" class="bg-white rounded-xl p-4">
                ${timerHtml}
                <div class="space-y-4" id="testQuestions">
                    ${data.questions.map((q, i) => `
                        <div class="bg-sand-50 p-4 rounded-xl border border-sand-200">
                            <div class="font-bold text-ink mb-3 text-lg">${i + 1}. ${escapeHtml(q.text)}</div>
                            <div class="space-y-2">
                                ${q.options.map((opt, optIdx) => `
                                    <label class="flex items-center gap-3 p-3 bg-white rounded-lg border border-sand-200 cursor-pointer hover:bg-lav-50 transition">
                                        <input type="radio" name="q_${q.id}" value="${optIdx}" class="w-5 h-5 text-peach-600 focus:ring-peach-400" />
                                        <span class="text-ink text-base">${escapeHtml(opt)}</span>
                                    </label>
                                `).join('')}
                            </div>
                        </div>
                    `).join('')}
                </div>
            </div>
            <button onclick="submitTestAnswers()" class="neon-button w-full py-3 mt-4"><i class="fas fa-paper-plane mr-2"></i> Отправить ответы</button>
            <div id="testResult" class="mt-4"></div>`;
    } else if (data.completed) {
        actionHtml = `<div class="flex items-center gap-3 text-lav-600 font-bold text-lg"><i class="fas fa-check-circle text-2xl"></i> Задача решена</div>`;
    } else {
        actionHtml = `<button onclick="completeActivity()" class="neon-button w-full py-3"><i class="fas fa-check mr-2"></i> Отметить как выполненное</button>`;
    }

    container.innerHTML = `
        <div class="cyber-card overflow-hidden">
            <div class="bg-gradient-to-r ${cfg.bg} to-white p-8 relative border-b ${cfg.border}">
                <div class="relative">
                    <div class="inline-flex items-center gap-2 bg-white/80 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider ${cfg.text} mb-3"><i class="fas ${cfg.icon}"></i> ${cfg.label}</div>
                    <h1 class="text-3xl font-extrabold text-ink">${escapeHtml(data.title)}</h1>
                    <div class="mt-3 inline-flex items-center gap-2 bg-white/80 rounded-full px-3 py-1 text-sm font-bold text-ink"><i class="fas fa-star text-peach-400"></i> ${data.xp || 10} XP</div>
                </div>
            </div>
            <div class="p-8">
                <p class="text-ink whitespace-pre-wrap leading-relaxed text-lg">${escapeHtml(data.description || 'Без описания')}</p>
                ${downloadBtn}
                ${photoBlock}
                <div class="mt-8 pt-6 border-t border-sand-200" id="activityAction">${actionHtml}</div>
            </div>
        </div>
    `;

    if (data.type === 'quiz' && data.time_limit) startQuizTimer(data.time_limit);
    if (isCustom) loadTaskPhotos();
}

function toggleTestFullscreen() {
    const el = document.getElementById('testFullscreenContainer');
    if (!el) return;
    if (!document.fullscreenElement) el.requestFullscreen().catch(() => {});
    else document.exitFullscreen();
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

async function submitTestAnswers(auto = false) {
    if (quizTimerInterval) { clearInterval(quizTimerInterval); quizTimerInterval = null; }
    const data = await api(`/api/activities/${state.activityId}`);
    if (!data.ok) return;

    const answers = data.data.questions.map(q => {
        const checked = document.querySelector(`input[name="q_${q.id}"]:checked`);
        return { id: q.id, answer: checked ? Number(checked.value) : -1 };
    });

    if (!auto && answers.some(a => a.answer === -1)) {
        alert('Ответьте на все вопросы!');
        return;
    }

    const elapsed = data.data.time_limit ? data.data.time_limit - quizTimeLeft : undefined;
    const res = await api(`/api/activities/${state.activityId}/complete`, {
        method: 'POST',
        body: JSON.stringify({ answers, elapsed })
    });

    const resultDiv = document.getElementById('testResult');
    const actionDiv = document.getElementById('activityAction');

    if (!res.ok) {
        if (resultDiv) {
            resultDiv.innerHTML = `
                <div class="bg-blush-50 text-blush-600 p-4 rounded-xl border border-blush-200 text-center">
                    <div class="font-bold text-lg mb-1">${res.data.message || 'Тест не пройден'}</div>
                    <div>Правильных ответов: <strong>${res.data.score || 0}%</strong> (нужно 70%)</div>
                    <button onclick="submitTestAnswers()" class="mt-3 px-4 py-2 bg-blush-400 text-white rounded-lg hover:bg-blush-500 transition">Попробовать снова</button>
                </div>`;
        }
    } else {
        if (res.data.xp) state.experience += Number(res.data.xp) || 0;
        if (actionDiv) {
            actionDiv.innerHTML = `
                <div class="flex flex-col items-center gap-2 py-2">
                    <div class="text-5xl">🎉</div>
                    <div class="text-lav-600 font-bold text-lg">${res.data.already ? 'Вы уже проходили этот тест' : `+${res.data.xp} XP (Результат: ${res.data.score}%)`}</div>
                    <div class="flex items-center gap-2 text-lav-600 font-bold"><i class="fas fa-check-circle"></i> Задача решена</div>
                </div>`;
        }
    }
}

async function completeActivity() {
    const { ok, data } = await api(`/api/activities/${state.activityId}/complete`, { method: 'POST' });
    if (!ok) { alert(data.message || 'Ошибка'); return; }
    const action = document.getElementById('activityAction');
    if (data.already) {
        if (action) action.innerHTML = `<div class="flex items-center gap-3 text-mute font-bold text-lg"><i class="fas fa-check-circle text-2xl"></i> Вы уже выполнили это задание</div>`;
        return;
    }
    state.experience += Number(data.xp) || 0;
    if (action) {
        action.innerHTML = `
            <div class="flex flex-col items-center gap-2 py-2">
                <div class="text-5xl">🎉</div>
                <div class="text-lav-600 font-bold text-lg">+${data.xp} XP</div>
                <div class="flex items-center gap-2 text-lav-600 font-bold"><i class="fas fa-check-circle"></i> Задача решена</div>
            </div>`;
    }
}

async function loadTaskPhotos() {
    const res = await api(`/api/activities/${state.activityId}/photos`);
    const list = document.getElementById('photosList');
    if (!list) return;
    if (!res.ok || !res.data.photos || !res.data.photos.length) {
        list.innerHTML = '<span class="text-xs text-mute">Фото пока нет</span>';
        return;
    }
    list.innerHTML = res.data.photos.map(p => `
        <img src="data:image/jpeg;base64,${p.photo_data}" alt="${escapeHtml(p.photo_name)}"
             class="w-20 h-20 object-cover rounded-lg border border-sand-200 cursor-pointer"
             onclick="window.open(this.src, '_blank')" />
    `).join('');
}

async function uploadTaskPhotos() {
    const input = document.getElementById('taskPhotoInput');
    const status = document.getElementById('photoUploadStatus');
    if (!input || !input.files.length) { if (status) status.textContent = 'Выберите фото'; return; }
    if (input.files.length > 5) { alert('Максимум 5 фото за раз'); return; }
    if (status) status.textContent = 'Загрузка...';

    const photos = [];
    for (const file of input.files) {
        if (file.size > 8 * 1024 * 1024) { alert('Фото слишком большое (макс 8 МБ)'); if (status) status.textContent = ''; return; }
        const base64 = await new Promise((resolve) => {
            const r = new FileReader();
            r.onload = () => resolve(r.result.split(',')[1]);
            r.readAsDataURL(file);
        });
        photos.push({ name: file.name, data: base64 });
    }

    const res = await api(`/api/activities/${state.activityId}/photos`, {
        method: 'POST',
        body: JSON.stringify({ photos })
    });
    if (res.ok) {
        if (status) status.textContent = 'Фото загружены!';
        input.value = '';
        loadTaskPhotos();
    } else {
        if (status) status.textContent = res.data.message || 'Ошибка';
    }
}

// ============ РЕЙТИНГ ============
function renderLeaderboardPage() {
    return `
        <div class="w-full px-4 lg:px-6 xl:px-8 py-8 fade-in">
            <div class="w-full max-w-4xl mx-auto">
                <div class="text-center mb-8">
                    <div class="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-peach-200 to-peach-400 rounded-2xl mb-4 shadow-lg shadow-peach-200"><i class="fas fa-trophy text-white text-2xl"></i></div>
                    <h1 class="text-3xl font-bold text-ink">Рейтинг группы</h1>
                    <p class="text-mute">Топ-10 по опыту</p>
                </div>
                <div id="leaderboardList" class="space-y-2"><p class="text-mute text-center">Загрузка...</p></div>
            </div>
        </div>`;
}

async function loadLeaderboard() {
    const { ok, data } = await api('/api/leaderboard');
    const container = document.getElementById('leaderboardList');
    if (!container) return;
    if (!ok || !data.leaders) { container.innerHTML = '<p class="text-blush-600">Ошибка</p>'; return; }

    const medals = ['🥇', '🥈', '🥉'];
    container.innerHTML = data.leaders.map((l, i) => {
        const isMe = Number(l.id) === Number(state.userId);
        return `
            <div class="flex items-center gap-4 p-4 rounded-xl transition ${isMe ? 'bg-gradient-to-r from-peach-50 to-peach-100 border-2 border-peach-300 shadow-md' : 'bg-white border border-sand-200'}">
                <div class="w-12 h-12 rounded-xl flex items-center justify-center font-extrabold text-lg ${i < 3 ? 'bg-gradient-to-br from-peach-100 to-peach-300 text-peach-800' : 'bg-sand-100 text-mute'}">${i < 3 ? medals[i] : i + 1}</div>
                <div class="flex-1 min-w-0"><div class="font-bold text-ink truncate">${escapeHtml(l.username)} ${isMe ? '<span class="text-[10px] uppercase tracking-wider text-peach-600 ml-1">(ты)</span>' : ''}</div></div>
                <div class="text-right"><div class="font-extrabold text-peach-600 text-lg">${l.experience}</div><div class="text-[10px] uppercase tracking-wider text-mute">XP</div></div>
            </div>
        `;
    }).join('');
}

// ============ ПРЕПОДАВАТЕЛЬ: ЛИЧНЫЙ КАБИНЕТ ============
function renderTeacherHome() {
    return `
        <div class="w-full px-4 lg:px-6 xl:px-8 py-8 fade-in">
            <div class="w-full max-w-6xl mx-auto">
                <h1 class="text-3xl font-bold mb-6 text-ink">Личный кабинет</h1>
                <div class="grid md:grid-cols-2 gap-6">
                    <div class="cyber-card p-6 relative overflow-hidden">
                        <div class="absolute top-0 right-0 w-32 h-32 bg-peach-100 rounded-full blur-2xl opacity-60 -mr-16 -mt-16"></div>
                        <div class="relative">
                            <div class="flex items-center gap-4 mb-6">
                                <div class="w-16 h-16 rounded-2xl bg-gradient-to-br from-peach-400 to-peach-600 flex items-center justify-center shadow-lg shadow-peach-200">
                                    <i class="fas fa-chalkboard-teacher text-white text-2xl"></i>
                                </div>
                                <div>
                                    <h2 class="text-xl font-bold text-ink">${escapeHtml(state.currentUser || '')}</h2>
                                    <p class="text-mute text-sm">Преподаватель</p>
                                </div>
                            </div>
                            <div id="teacherHomeStats" class="grid grid-cols-2 gap-3 mb-6">
                                <div class="bg-sand-50 rounded-xl p-3 border border-sand-200">
                                    <div class="text-xs uppercase text-mute font-semibold">Загрузка...</div>
                                </div>
                            </div>
                            <div class="grid grid-cols-2 gap-3">
                                <button onclick="navigate('teacher-students')" class="p-4 rounded-xl bg-lav-50 border border-lav-200 hover:bg-lav-100 transition text-left">
                                    <i class="fas fa-users text-lav-600 text-xl mb-2"></i>
                                    <div class="font-bold text-ink">Студенты</div>
                                    <div class="text-xs text-mute">Управление</div>
                                </button>
                                <button onclick="navigate('teacher-materials')" class="p-4 rounded-xl bg-peach-50 border border-peach-200 hover:bg-peach-100 transition text-left">
                                    <i class="fas fa-book text-peach-600 text-xl mb-2"></i>
                                    <div class="font-bold text-ink">Материалы</div>
                                    <div class="text-xs text-mute">Лекции и задачи</div>
                                </button>
                                <button onclick="navigate('teacher-submissions')" class="p-4 rounded-xl bg-blush-50 border border-blush-200 hover:bg-blush-100 transition text-left col-span-2">
                                    <i class="fas fa-camera text-blush-600 text-xl mb-2"></i>
                                    <div class="font-bold text-ink">Проверка работ</div>
                                    <div class="text-xs text-mute">Фото решений студентов</div>
                                </button>
                            </div>
                        </div>
                    </div>
                    <div class="cyber-card p-6">
                        <h3 class="text-lg font-bold text-ink mb-4"><i class="fas fa-key text-peach-500 mr-2"></i>Смена пароля</h3>
                        <form id="teacherPasswordForm" class="space-y-4">
                            <div id="teacherPassError" class="hidden bg-blush-50 border border-blush-200 text-blush-600 p-3 rounded-lg text-sm"></div>
                            <div id="teacherPassSuccess" class="hidden bg-lav-50 border border-lav-200 text-lav-600 p-3 rounded-lg text-sm"></div>
                            <input type="password" id="teacherCurrentPassword" class="w-full px-4 py-2 bg-white border border-sand-300 rounded-lg outline-none" placeholder="Текущий пароль" required />
                            <input type="password" id="teacherNewPassword" class="w-full px-4 py-2 bg-white border border-sand-300 rounded-lg outline-none" placeholder="Новый пароль" required />
                            <button type="submit" class="w-full py-2 bg-peach-500 text-white rounded-lg hover:bg-peach-600 font-medium">Обновить</button>
                        </form>
                    </div>
                </div>
            </div>
        </div>`;
}

async function loadTeacherHomeStats() {
    const { ok, data } = await api('/api/teacher/stats');
    if (!ok) return;
    const c = document.getElementById('teacherHomeStats');
    if (!c) return;
    c.innerHTML = `
        <div class="bg-sand-50 rounded-xl p-3 border border-sand-200">
            <div class="text-xs uppercase text-mute font-semibold">Всего студентов</div>
            <div class="text-2xl font-bold text-ink">${data.total || 0}</div>
        </div>
        <div class="bg-sand-50 rounded-xl p-3 border border-sand-200">
            <div class="text-xs uppercase text-mute font-semibold">Групп</div>
            <div class="text-2xl font-bold text-ink">${(data.groups || []).length}</div>
        </div>
    `;
}

// ============ ПРЕПОДАВАТЕЛЬ: СТУДЕНТЫ ============
function renderTeacherStudents() {
    const groupBtn = (group, label) => `<button onclick="filterStudents('${group}')" class="px-4 py-2 rounded-lg text-sm font-bold transition ${state.studentFilterGroup === group ? 'bg-peach-400 text-white shadow-sm' : 'bg-sand-100 text-mute hover:bg-sand-200'}">${label}</button>`;
    return `
        <div class="w-full px-4 lg:px-6 xl:px-8 2xl:px-10 py-8 fade-in">
            <div class="flex items-center gap-3 mb-6">
                <button onclick="navigate('teacher')" class="w-9 h-9 rounded-xl bg-sand-100 hover:bg-sand-200 flex items-center justify-center transition"><i class="fas fa-arrow-left text-ink"></i></button>
                <h1 class="text-3xl font-bold text-ink">Студенты</h1>
            </div>
            <div id="teacherStats" class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6"></div>
            <div class="flex gap-2 mb-4 flex-wrap">
                ${groupBtn('all', 'Все')}
                ${groupBtn('3-1', 'Группа 3.1')}
                ${groupBtn('3-2', 'Группа 3.2')}
                ${groupBtn('4-1', 'Группа 4.1')}
            </div>
            <div class="cyber-card p-6">
                <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <h2 class="text-lg font-bold text-ink">Список студентов</h2>
                    <div class="flex gap-2">
                        <button onclick="loadStudents()" class="btn-ghost text-sm py-2 px-3"><i class="fas fa-sync-alt mr-1"></i>Обновить</button>
                        <button onclick="cleanupAll()" class="text-sm py-2 px-3 rounded-lg bg-blush-300 text-blush-700 hover:bg-blush-400 font-medium">Удалить всех</button>
                    </div>
                </div>
                <div id="studentsList" class="space-y-4">Загрузка...</div>
            </div>
        </div>`;
}

function filterStudents(group) { state.studentFilterGroup = group; renderApp(); }

async function loadStats() {
    const { ok, data } = await api('/api/teacher/stats');
    if (!ok) return;
    const container = document.getElementById('teacherStats'); if (!container) return;
    container.innerHTML = [
        `<div class="cyber-card p-4"><div class="text-mute text-xs uppercase tracking-wider">Всего</div><div class="text-2xl font-bold text-ink">${data.total || 0}</div></div>`,
        ...(data.groups || []).map(g => `<div class="cyber-card p-4"><div class="text-mute text-xs uppercase tracking-wider">${escapeHtml(g.group_label).replace('-', '.')}</div><div class="text-2xl font-bold text-ink">${g.count}</div></div>`)
    ].join('');
}

async function loadStudents() {
    const { ok, data } = await api('/api/teacher/students');
    if (!ok) return;
    const container = document.getElementById('studentsList'); if (!container) return;
    let students = data.students || [];
    if (state.studentFilterGroup !== 'all') {
        students = students.filter(s => s.group_label === state.studentFilterGroup);
    }
    if (!students.length) { container.innerHTML = '<p class="text-mute">В этой группе студентов нет</p>'; return; }
    const groups = {};
    for (const s of students) (groups[s.group_label] = groups[s.group_label] || []).push(s);
    container.innerHTML = Object.entries(groups).map(([group, list]) => `
        <div class="border border-sand-200 rounded-lg p-4 bg-sand-50">
            <div class="flex justify-between items-center mb-3 flex-wrap gap-2">
                <h3 class="font-bold text-ink">Группа ${escapeHtml(group).replace('-', '.')} <span class="text-mute font-normal">(${list.length})</span></h3>
                <button onclick="cleanupGroup('${group}')" class="text-sm text-blush-400"><i class="fas fa-trash mr-1"></i>Удалить</button>
            </div>
            <table class="w-full text-sm">
                <tbody>${list.map(s => `
                    <tr class="border-b border-sand-200 last:border-0">
                        <td class="py-2 pr-3 text-mute text-xs">#${s.id}</td>
                        <td class="py-2 pr-3 font-medium text-ink">${escapeHtml(s.username)}</td>
                        <td class="py-2 pr-3 text-mute text-xs">${escapeHtml(formatDate(s.registration_date))}</td>
                        <td class="py-2 pr-3 text-peach-600 font-bold text-sm">${s.experience || 0} XP</td>
                        <td class="py-2 text-right"><button onclick="deleteStudent(${s.id})" class="text-blush-400"><i class="fas fa-times"></i></button></td>
                    </tr>`).join('')}</tbody>
            </table>
        </div>`).join('');
}

async function deleteStudent(id) { if (!confirm('Удалить?')) return; await api(`/api/teacher/students/${id}`, { method: 'DELETE' }); loadStudents(); loadStats(); }
async function cleanupGroup(group) { if (!confirm(`Удалить группу ${group}? Все практические задания этой группы будут скрыты (лекции останутся).`)) return; if (!confirm('Точно?')) return; await api('/api/teacher/students/cleanup', { method: 'POST', body: JSON.stringify({ group, confirm: 'DELETE' }) }); loadStudents(); loadStats(); }
async function cleanupAll() { if (!confirm('Удалить ВСЕХ?')) return; if (!confirm('Точно?')) return; await api('/api/teacher/students/cleanup', { method: 'POST', body: JSON.stringify({ confirm: 'DELETE' }) }); loadStudents(); loadStats(); }

// ============ ПРЕПОДАВАТЕЛЬ: МАТЕРИАЛЫ ============
function renderTeacherMaterials() {
    return `
        <div class="w-full px-4 lg:px-6 xl:px-8 2xl:px-10 py-8 fade-in">
            <div class="flex items-center gap-3 mb-6">
                <button onclick="navigate('teacher')" class="w-9 h-9 rounded-xl bg-sand-100 hover:bg-sand-200 flex items-center justify-center transition"><i class="fas fa-arrow-left text-ink"></i></button>
                <h1 class="text-3xl font-bold text-ink">Учебные материалы</h1>
            </div>
            <div class="grid lg:grid-cols-3 gap-6">
                <div class="lg:col-span-2">
                    <div id="teacherMaterialsContent" class="space-y-6">
                        <p class="text-mute">Загрузка...</p>
                    </div>
                </div>
                <div class="space-y-6">
                    <div class="cyber-card p-6">
                        <h3 class="font-bold mb-4 flex items-center gap-2"><i class="fas fa-book text-lav-600"></i>Добавить лекцию</h3>
                        <form id="addLectureForm" class="space-y-3">
                            <div class="space-y-1">
                                <label class="text-base text-mute">Группы:</label>
                                <div id="lecGroups" class="flex flex-wrap gap-4">
                                    <label class="flex items-center gap-2 text-base"><input type="checkbox" value="3-1" class="lec-group-cb w-5 h-5" /> 3.1</label>
                                    <label class="flex items-center gap-2 text-base"><input type="checkbox" value="3-2" class="lec-group-cb w-5 h-5" /> 3.2</label>
                                    <label class="flex items-center gap-2 text-base"><input type="checkbox" value="4-1" class="lec-group-cb w-5 h-5" /> 4.1</label>
                                </div>
                            </div>
                            <input type="text" id="lecTitle" class="w-full px-3 py-3 border rounded-lg outline-none text-base" placeholder="Название темы" required />
                            <div class="space-y-1">
                                <div class="flex justify-between items-center">
                                    <label class="text-base text-mute">PDF из папки:</label>
                                    <button type="button" onclick="loadLectureFilesForSelect('lecFileName', '')" class="text-xs text-peach-600 hover:underline"><i class="fas fa-sync-alt"></i></button>
                                </div>
                                <select id="lecFileName" class="w-full px-3 py-3 border rounded-lg outline-none text-base">
                                    <option value="">-- Без файла --</option>
                                </select>
                            </div>
                            <textarea id="lecContent" class="w-full px-3 py-3 border rounded-lg outline-none text-base" rows="3" placeholder="Текст лекции"></textarea>
                            <button type="submit" class="w-full py-3 bg-lav-500 text-white rounded-lg hover:bg-lav-600 text-base">Создать</button>
                        </form>
                    </div>

                    <div class="cyber-card p-6">
                        <h3 class="font-bold mb-4 flex items-center gap-2"><i class="fas fa-tasks text-peach-600"></i>Добавить активность</h3>
                        <form id="addActivityForm" class="space-y-3">
                            <div class="space-y-1">
                                <label class="text-base text-mute">Группы:</label>
                                <div id="actGroups" class="flex flex-wrap gap-4">
                                    <label class="flex items-center gap-2 text-base"><input type="checkbox" value="3-1" class="act-group-cb w-5 h-5" /> 3.1</label>
                                    <label class="flex items-center gap-2 text-base"><input type="checkbox" value="3-2" class="act-group-cb w-5 h-5" /> 3.2</label>
                                    <label class="flex items-center gap-2 text-base"><input type="checkbox" value="4-1" class="act-group-cb w-5 h-5" /> 4.1</label>
                                </div>
                            </div>
                            <select id="actType" class="w-full px-3 py-3 border rounded-lg outline-none text-base" required onchange="handleActTypeChange()">
                                <option value="custom">Задача</option>
                                <option value="cipher">Шифр</option>
                                <option value="quiz">Квиз</option>
                                <option value="test">Тест</option>
                                <option value="game">Своя игра</option>
                            </select>
                            <input type="text" id="actTitle" class="w-full px-3 py-3 border rounded-lg outline-none text-base" placeholder="Название" required />
                            <textarea id="actDesc" class="w-full px-3 py-3 border rounded-lg outline-none text-base" rows="3" placeholder="Описание / условие" required></textarea>

                            <div class="space-y-1">
                                <div class="flex justify-between items-center">
                                    <label class="text-base text-mute">Файл из папки tasks:</label>
                                    <button type="button" onclick="loadTaskFilesForSelect('actServerFileName', '')" class="text-xs text-peach-600 hover:underline"><i class="fas fa-sync-alt"></i></button>
                                </div>
                                <select id="actServerFileName" class="w-full px-3 py-3 border rounded-lg outline-none text-base">
                                    <option value="">-- Не использовать --</option>
                                </select>
                            </div>
                            <div class="text-center text-xs text-mute">ИЛИ</div>
                            <div class="border-2 border-dashed border-sand-300 rounded-lg p-3 text-center hover:bg-sand-50 transition cursor-pointer relative">
                                <input type="file" id="actFile" class="absolute inset-0 w-full h-full opacity-0 cursor-pointer" onchange="handleFileSelect(this)" />
                                <i class="fas fa-cloud-upload-alt text-xl text-mute mb-1"></i>
                                <div class="text-xs text-mute" id="fileNameDisplay">Прикрепить файл с компьютера</div>
                            </div>

                            <div id="quizTimeLimitContainer" class="hidden">
                                <label class="text-base text-mute">Время на квиз (секунд):</label>
                                <input type="number" id="actTimeLimit" class="w-full px-3 py-3 border rounded-lg outline-none text-base" value="300" min="30" max="3600" />
                            </div>

                            <div id="actQuestionsContainer" class="hidden space-y-4 border-t border-sand-200 pt-3">
                                <div class="flex justify-between items-center">
                                    <label class="text-base font-bold text-ink">Вопросы:</label>
                                    <button type="button" onclick="addActQuestion()" class="text-xs bg-lav-100 text-lav-700 px-2 py-1 rounded hover:bg-lav-200 transition"><i class="fas fa-plus"></i> Добавить</button>
                                </div>
                                <div id="actQuestionsList" class="space-y-3"></div>
                            </div>

                            <div class="flex items-center gap-2">
                                <label class="text-base text-mute whitespace-nowrap">XP:</label>
                                <input type="number" id="actXp" class="w-full px-3 py-3 border rounded-lg outline-none text-base" value="10" min="1" max="100" required />
                            </div>
                            <button type="submit" class="w-full py-3 bg-peach-500 text-white rounded-lg hover:bg-peach-600 text-base">Создать</button>
                        </form>
                    </div>
                </div>
            </div>
        </div>`;
}

function handleActTypeChange() {
    const type = document.getElementById('actType')?.value;
    const cbs = document.querySelectorAll('.act-group-cb');
    cbs.forEach(cb => {
        if (type === 'cipher' && cb.value !== '3-1') {
            cb.checked = false;
            cb.disabled = true;
        } else {
            cb.disabled = false;
        }
    });
    if (type === 'cipher') {
        const cb31 = document.querySelector('.act-group-cb[value="3-1"]');
        if (cb31) cb31.checked = true;
    }

    const qContainer = document.getElementById('actQuestionsContainer');
    const tlContainer = document.getElementById('quizTimeLimitContainer');
    if (qContainer) qContainer.classList.toggle('hidden', !(type === 'test' || type === 'quiz'));
    if (tlContainer) tlContainer.classList.toggle('hidden', type !== 'quiz');
}

function addActQuestion() {
    _tempQuestions.push({ text: '', options: ['', '', ''], correct: 0 });
    renderQuestionsList();
}
function removeActQuestion(index) {
    _tempQuestions.splice(index, 1);
    renderQuestionsList();
}
function updateActQuestion(index, field, value) {
    if (field === 'text') _tempQuestions[index].text = value;
    if (field === 'opt0') _tempQuestions[index].options[0] = value;
    if (field === 'opt1') _tempQuestions[index].options[1] = value;
    if (field === 'opt2') _tempQuestions[index].options[2] = value;
    if (field === 'correct') _tempQuestions[index].correct = Number(value);
}
function renderQuestionsList() {
    const list = document.getElementById('actQuestionsList');
    if (!list) return;
    list.innerHTML = _tempQuestions.map((q, i) => `
        <div class="bg-sand-50 p-3 rounded-lg border border-sand-200 relative">
            <button type="button" onclick="removeActQuestion(${i})" class="absolute top-2 right-2 text-blush-400 hover:text-blush-600"><i class="fas fa-times"></i></button>
            <input type="text" value="${escapeHtml(q.text)}" oninput="updateActQuestion(${i}, 'text', this.value)" class="w-full px-2 py-2 mb-2 border rounded outline-none text-base" placeholder="Текст вопроса" required />
            <div class="grid grid-cols-1 gap-2">
                ${[0, 1, 2].map(idx => `
                    <div class="flex items-center gap-2">
                        <input type="radio" name="correct_${i}" value="${idx}" ${q.correct === idx ? 'checked' : ''} onchange="updateActQuestion(${i}, 'correct', ${idx})" class="w-4 h-4" />
                        <input type="text" value="${escapeHtml(q.options[idx])}" oninput="updateActQuestion(${i}, 'opt${idx}', this.value)" class="flex-1 px-2 py-2 border rounded outline-none text-base" placeholder="Вариант ${idx + 1}" required />
                    </div>
                `).join('')}
            </div>
        </div>
    `).join('');
}

function updateTeacherSemesterOptions(prefix) {
    const course = document.getElementById(prefix + 'Course')?.value;
    const sem = document.getElementById(prefix + 'Semester'); if (!sem) return;
    if (course === '3') sem.innerHTML = '<option value="1">1 сем</option><option value="2">2 сем</option>';
    else if (course === '4') sem.innerHTML = '<option value="1">1 сем</option>';
    else sem.innerHTML = '<option value="">-</option>';
}

async function loadTeacherMaterials() {
    const [lecRes, actRes] = await Promise.all([
        api('/api/lectures'),
        api('/api/activities')
    ]);
    _allLectures = lecRes.ok ? lecRes.data : [];
    _allActivities = actRes.ok ? actRes.data : [];
    renderTeacherMaterialsContent();
}

function renderTeacherMaterialsContent() {
    const c = document.getElementById('teacherMaterialsContent');
    if (!c) return;

    const groups = ['3-1', '3-2', '4-1'];
    const groupsHtml = groups.map(group => {
        const [course, semester] = group.split('-').map(Number);
        const lecs = _allLectures.filter(l => Number(l.course) === course && Number(l.semester) === semester);
        const acts = _allActivities.filter(a => Number(a.course) === course && Number(a.semester) === semester);
        if (!lecs.length && !acts.length) return '';
        return `
            <div class="cyber-card p-5">
                <h2 class="text-xl font-bold text-ink mb-4 flex items-center gap-2">
                    <div class="w-8 h-8 rounded-lg bg-peach-100 flex items-center justify-center"><i class="fas fa-users text-peach-600 text-sm"></i></div>
                    Группа ${group.replace('-', '.')}
                </h2>
                <div class="mb-4">
                    <h3 class="text-sm font-bold uppercase tracking-wider text-mute mb-2"><i class="fas fa-book mr-1"></i>Лекции (${lecs.length})</h3>
                    ${lecs.length ? lecs.map(l => renderTeacherLectureItem(l)).join('') : '<p class="text-sm text-mute">Нет лекций</p>'}
                </div>
                <div>
                    <h3 class="text-sm font-bold uppercase tracking-wider text-mute mb-2"><i class="fas fa-tasks mr-1"></i>Активности (${acts.length})</h3>
                    ${acts.length ? acts.map(a => renderTeacherActivityItem(a)).join('') : '<p class="text-sm text-mute">Нет активностей</p>'}
                </div>
            </div>`;
    }).filter(Boolean).join('');

    c.innerHTML = groupsHtml || '<div class="cyber-card p-8 text-center"><p class="text-mute">Материалов пока нет. Создайте первую лекцию или активность!</p></div>';
}

function renderTeacherLectureItem(l) {
    const isVisible = Number(l.is_visible) === 1;
    const fIcon = l.file_name ? getFileIcon(l.file_name) : { icon: 'fa-file-alt', color: 'text-mute' };
    return `
        <div class="flex items-center gap-3 py-2 px-3 rounded-lg ${!isVisible ? 'bg-sand-100 opacity-60' : 'bg-sand-50'} border border-sand-200 mb-2">
            <i class="fas ${fIcon.icon} ${fIcon.color}"></i>
            <div class="flex-1 min-w-0">
                <div class="font-medium text-sm text-ink truncate">${escapeHtml(l.title)}</div>
                <div class="text-xs text-mute">${Number(l.course)}.${Number(l.semester)}${!isVisible ? ' · <span class="text-blush-500">скрыто</span>' : ''}</div>
            </div>
            <button onclick="toggleLectureVisibility(${l.id}, ${isVisible ? 0 : 1})" class="w-8 h-8 rounded-lg hover:bg-white flex items-center justify-center transition" title="${isVisible ? 'Скрыть' : 'Показать'}">
                <i class="fas fa-${isVisible ? 'eye' : 'eye-slash'} text-mute"></i>
            </button>
            <button onclick="openEditLectureModal(${l.id})" class="w-8 h-8 rounded-lg hover:bg-white flex items-center justify-center transition" title="Редактировать">
                <i class="fas fa-edit text-peach-500"></i>
            </button>
            <button onclick="deleteLecture(${l.id})" class="w-8 h-8 rounded-lg hover:bg-white flex items-center justify-center transition" title="Удалить">
                <i class="fas fa-trash text-blush-400"></i>
            </button>
        </div>`;
}

function renderTeacherActivityItem(a) {
    const isVisible = Number(a.is_visible) === 1;
    const deleted = Number(a.is_deleted) === 1;
    const cfg = TYPE_CONFIG[a.type] || TYPE_CONFIG.custom;
    return `
        <div class="flex items-center gap-3 py-2 px-3 rounded-lg ${(!isVisible || deleted) ? 'bg-sand-100 opacity-60' : 'bg-sand-50'} border border-sand-200 mb-2">
            <i class="fas ${cfg.icon} ${cfg.text}"></i>
            <div class="flex-1 min-w-0">
                <div class="font-medium text-sm text-ink truncate">${escapeHtml(a.title)}${deleted ? ' <span class="text-blush-500 text-xs">(удалено)</span>' : ''}</div>
                <div class="text-xs text-mute">${cfg.label} · ${a.xp || 10} XP${!isVisible ? ' · <span class="text-blush-500">скрыто</span>' : ''}</div>
            </div>
            <button onclick="toggleActivityVisibility(${a.id}, ${isVisible ? 0 : 1})" class="w-8 h-8 rounded-lg hover:bg-white flex items-center justify-center transition" title="${isVisible ? 'Скрыть' : 'Показать'}">
                <i class="fas fa-${isVisible ? 'eye' : 'eye-slash'} text-mute"></i>
            </button>
            <button onclick="openEditActivityModal(${a.id})" class="w-8 h-8 rounded-lg hover:bg-white flex items-center justify-center transition" title="Редактировать">
                <i class="fas fa-edit text-peach-500"></i>
            </button>
            <button onclick="deleteActivity(${a.id})" class="w-8 h-8 rounded-lg hover:bg-white flex items-center justify-center transition" title="Удалить">
                <i class="fas fa-trash text-blush-400"></i>
            </button>
        </div>`;
}

async function toggleLectureVisibility(id, newVal) {
    const { ok } = await api(`/api/teacher/lectures/${id}/visibility`, { method: 'PATCH', body: JSON.stringify({ is_visible: newVal }) });
    if (ok) loadTeacherMaterials();
    else alert('Не удалось изменить видимость');
}

async function toggleActivityVisibility(id, newVal) {
    const { ok } = await api(`/api/teacher/activities/${id}/visibility`, { method: 'PATCH', body: JSON.stringify({ is_visible: newVal }) });
    if (ok) loadTeacherMaterials();
    else alert('Не удалось изменить видимость');
}

async function deleteLecture(id) {
    if (!confirm('Удалить лекцию?')) return;
    await api(`/api/teacher/lectures/${id}`, { method: 'DELETE' });
    loadTeacherMaterials();
}

async function deleteActivity(id) {
    if (!confirm('Скрыть/удалить активность? Опыт студентов сохранится.')) return;
    await api(`/api/teacher/activities/${id}`, { method: 'DELETE' });
    loadTeacherMaterials();
}

// ============ МОДАЛКИ РЕДАКТИРОВАНИЯ ============
function openEditLectureModal(id) {
    const lec = _allLectures.find(l => Number(l.id) === Number(id));
    if (!lec) return;
    document.getElementById('editLectureModal')?.remove();
    const modal = document.createElement('div');
    modal.id = 'editLectureModal';
    modal.innerHTML = `
        <div class="fixed inset-0 z-[100] bg-ink/60 backdrop-blur-sm flex items-center justify-center p-4" onclick="if(event.target===this) this.remove()">
            <div class="bg-white rounded-2xl w-full max-w-lg p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
                <h2 class="text-xl font-bold mb-4">Редактировать лекцию</h2>
                <form id="editLectureForm" class="space-y-3">
                    <div class="grid grid-cols-2 gap-2">
                        <select id="editLecCourse" class="w-full px-3 py-2 border rounded-lg outline-none text-base" required onchange="updateTeacherSemesterOptions('editLec')">
                            <option value="3">3 курс</option><option value="4">4 курс</option>
                        </select>
                        <select id="editLecSemester" class="w-full px-3 py-2 border rounded-lg outline-none text-base" required>
                            <option value="1">1 сем</option><option value="2">2 сем</option>
                        </select>
                    </div>
                    <input type="text" id="editLecTitle" class="w-full px-3 py-2 border rounded-lg outline-none text-base" required />
                    <div class="space-y-1">
                        <label class="text-base text-mute">PDF из папки:</label>
                        <select id="editLecFileName" class="w-full px-3 py-2 border rounded-lg outline-none text-base">
                            <option value="">-- Без файла --</option>
                        </select>
                    </div>
                    <textarea id="editLecContent" class="w-full px-3 py-2 border rounded-lg outline-none text-base" rows="4" placeholder="Текст"></textarea>
                    <div class="flex gap-2 pt-2">
                        <button type="button" onclick="document.getElementById('editLectureModal').remove()" class="flex-1 py-2 bg-sand-100 rounded-lg hover:bg-sand-200">Отмена</button>
                        <button type="submit" class="flex-1 py-2 bg-peach-500 text-white rounded-lg hover:bg-peach-600">Сохранить</button>
                    </div>
                </form>
            </div>
        </div>`;
    document.body.appendChild(modal);
    document.getElementById('editLecCourse').value = String(lec.course);
    updateTeacherSemesterOptions('editLec');
    document.getElementById('editLecSemester').value = String(lec.semester);
    document.getElementById('editLecTitle').value = lec.title;
    document.getElementById('editLecContent').value = lec.content || '';
    loadLectureFilesForSelect('editLecFileName', lec.file_name || '');
    document.getElementById('editLectureForm').addEventListener('submit', (e) => handleEditLecture(e, id));
}

function openEditActivityModal(id) {
    const act = _allActivities.find(a => Number(a.id) === Number(id));
    if (!act) return;
    document.getElementById('editActivityModal')?.remove();
    _editTempQuestions = act.questions ? act.questions.map(q => ({
        text: q.question_text || q.text,
        options: q.options,
        correct: q.correct_option !== undefined ? q.correct_option : q.correct
    })) : [];

    const modal = document.createElement('div');
    modal.id = 'editActivityModal';
    modal.innerHTML = `
        <div class="fixed inset-0 z-[100] bg-ink/60 backdrop-blur-sm flex items-center justify-center p-4" onclick="if(event.target===this) this.remove()">
            <div class="bg-white rounded-2xl w-full max-w-lg p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
                <h2 class="text-xl font-bold mb-4">Редактировать активность</h2>
                <form id="editActivityForm" class="space-y-3">
                    <div class="grid grid-cols-2 gap-2">
                        <select id="editActCourse" class="w-full px-3 py-2 border rounded-lg outline-none text-base" required onchange="updateTeacherSemesterOptions('editAct')">
                            <option value="3">3 курс</option><option value="4">4 курс</option>
                        </select>
                        <select id="editActSemester" class="w-full px-3 py-2 border rounded-lg outline-none text-base" required>
                            <option value="1">1 сем</option><option value="2">2 сем</option>
                        </select>
                    </div>
                    <select id="editActType" class="w-full px-3 py-2 border rounded-lg outline-none text-base" required onchange="handleEditActTypeChange()">
                        <option value="custom">Задача</option>
                        <option value="cipher">Шифр</option>
                        <option value="quiz">Квиз</option>
                        <option value="test">Тест</option>
                        <option value="game">Своя игра</option>
                    </select>
                    <input type="text" id="editActTitle" class="w-full px-3 py-2 border rounded-lg outline-none text-base" required />
                    <textarea id="editActDesc" class="w-full px-3 py-2 border rounded-lg outline-none text-base" rows="3"></textarea>

                    ${act.file_name ? `<div class="text-sm text-mute">Текущий файл: <span class="font-medium">${escapeHtml(act.file_name)}</span></div>` : ''}

                    <div class="space-y-1">
                        <div class="flex justify-between items-center">
                            <label class="text-base text-mute">Новый файл из папки tasks:</label>
                            <button type="button" onclick="loadTaskFilesForSelect('editActServerFileName', '')" class="text-xs text-peach-600 hover:underline"><i class="fas fa-sync-alt"></i></button>
                        </div>
                        <select id="editActServerFileName" class="w-full px-3 py-2 border rounded-lg outline-none text-base">
                            <option value="">-- Не менять --</option>
                        </select>
                    </div>

                    <div class="border-2 border-dashed border-sand-300 rounded-lg p-3 text-center hover:bg-sand-50 transition cursor-pointer relative">
                        <input type="file" id="editActFile" class="absolute inset-0 w-full h-full opacity-0 cursor-pointer" onchange="handleEditActFileSelect(this)" />
                        <i class="fas fa-cloud-upload-alt text-xl text-mute mb-1"></i>
                        <div class="text-xs text-mute" id="editActFileNameDisplay">${act.file_name ? 'Заменить файл с компьютера' : 'Прикрепить файл'}</div>
                    </div>

                    <div id="editQuizTimeLimitContainer" class="hidden">
                        <label class="text-base text-mute">Время на квиз (секунд):</label>
                        <input type="number" id="editActTimeLimit" class="w-full px-3 py-2 border rounded-lg outline-none text-base" value="${act.time_limit || 300}" min="30" max="3600" />
                    </div>

                    <div id="editActQuestionsContainer" class="hidden space-y-4 border-t border-sand-200 pt-3">
                        <div class="flex justify-between items-center">
                            <label class="text-base font-bold text-ink">Вопросы:</label>
                            <button type="button" onclick="addEditActQuestion()" class="text-xs bg-lav-100 text-lav-700 px-2 py-1 rounded hover:bg-lav-200 transition"><i class="fas fa-plus"></i> Добавить</button>
                        </div>
                        <div id="editActQuestionsList" class="space-y-3"></div>
                    </div>

                    <div class="flex items-center gap-2">
                        <label class="text-base text-mute whitespace-nowrap">XP:</label>
                        <input type="number" id="editActXp" class="w-full px-3 py-2 border rounded-lg outline-none text-base" value="${act.xp || 10}" min="1" max="100" required />
                    </div>
                    <div class="flex gap-2 pt-2">
                        <button type="button" onclick="document.getElementById('editActivityModal').remove()" class="flex-1 py-2 bg-sand-100 rounded-lg hover:bg-sand-200">Отмена</button>
                        <button type="submit" class="flex-1 py-2 bg-peach-500 text-white rounded-lg hover:bg-peach-600">Сохранить</button>
                    </div>
                </form>
            </div>
        </div>`;
    document.body.appendChild(modal);

    document.getElementById('editActCourse').value = String(act.course);
    updateTeacherSemesterOptions('editAct');
    document.getElementById('editActSemester').value = String(act.semester);
    document.getElementById('editActType').value = act.type;
    document.getElementById('editActTitle').value = act.title;
    document.getElementById('editActDesc').value = act.description || '';
    _editActFileData = null; _editActFileName = null; _editActFileType = null;

    handleEditActTypeChange();
    renderEditQuestionsList();
    loadTaskFilesForSelect('editActServerFileName', '');
    document.getElementById('editActivityForm').addEventListener('submit', (e) => handleEditActivity(e, id));
}

function handleEditActTypeChange() {
    const type = document.getElementById('editActType')?.value;
    document.getElementById('editActQuestionsContainer')?.classList.toggle('hidden', !(type === 'test' || type === 'quiz'));
    document.getElementById('editQuizTimeLimitContainer')?.classList.toggle('hidden', type !== 'quiz');
}

function addEditActQuestion() {
    _editTempQuestions.push({ text: '', options: ['', '', ''], correct: 0 });
    renderEditQuestionsList();
}
function removeEditActQuestion(index) {
    _editTempQuestions.splice(index, 1);
    renderEditQuestionsList();
}
function updateEditActQuestion(index, field, value) {
    if (field === 'text') _editTempQuestions[index].text = value;
    if (field === 'opt0') _editTempQuestions[index].options[0] = value;
    if (field === 'opt1') _editTempQuestions[index].options[1] = value;
    if (field === 'opt2') _editTempQuestions[index].options[2] = value;
    if (field === 'correct') _editTempQuestions[index].correct = Number(value);
}
function renderEditQuestionsList() {
    const list = document.getElementById('editActQuestionsList');
    if (!list) return;
    list.innerHTML = _editTempQuestions.map((q, i) => `
        <div class="bg-sand-50 p-3 rounded-lg border border-sand-200 relative">
            <button type="button" onclick="removeEditActQuestion(${i})" class="absolute top-2 right-2 text-blush-400 hover:text-blush-600"><i class="fas fa-times"></i></button>
            <input type="text" value="${escapeHtml(q.text)}" oninput="updateEditActQuestion(${i}, 'text', this.value)" class="w-full px-2 py-2 mb-2 border rounded outline-none text-base" placeholder="Текст вопроса" required />
            <div class="grid grid-cols-1 gap-2">
                ${[0, 1, 2].map(idx => `
                    <div class="flex items-center gap-2">
                        <input type="radio" name="edit_correct_${i}" value="${idx}" ${q.correct === idx ? 'checked' : ''} onchange="updateEditActQuestion(${i}, 'correct', ${idx})" class="w-4 h-4" />
                        <input type="text" value="${escapeHtml(q.options[idx])}" oninput="updateEditActQuestion(${i}, 'opt${idx}', this.value)" class="flex-1 px-2 py-2 border rounded outline-none text-base" placeholder="Вариант ${idx + 1}" required />
                    </div>
                `).join('')}
            </div>
        </div>
    `).join('');
}

async function loadLectureFilesForSelect(selectId, currentValue) {
    const { ok, data } = await api('/api/teacher/lectures/files');
    const select = document.getElementById(selectId);
    if (!select || !ok) return;
    select.innerHTML = '<option value="">-- Без файла --</option>' +
        data.map(f => `<option value="${escapeHtml(f)}" ${f === currentValue ? 'selected' : ''}>${escapeHtml(f)}</option>`).join('');
}

async function loadTaskFilesForSelect(selectId, currentValue) {
    const { ok, data } = await api('/api/teacher/tasks/files');
    const select = document.getElementById(selectId);
    if (!select || !ok) return;
    select.innerHTML = '<option value="">-- Не использовать --</option>' +
        data.map(f => `<option value="${escapeHtml(f)}" ${f === currentValue ? 'selected' : ''}>${escapeHtml(f)}</option>`).join('');
}

function handleEditActFileSelect(input) {
    const file = input.files[0];
    const display = document.getElementById('editActFileNameDisplay');
    if (!file) {
        _editActFileData = null; _editActFileName = null; _editActFileType = null;
        return;
    }
    if (file.size > 10 * 1024 * 1024) { alert('Файл слишком большой (макс. 10 МБ)'); input.value = ''; return; }
    const reader = new FileReader();
    reader.onload = function(e) {
        _editActFileData = e.target.result.split(',')[1];
        _editActFileName = file.name;
        _editActFileType = file.type || 'application/octet-stream';
        const icon = getFileIcon(file.name);
        if (display) display.innerHTML = `<span class="text-peach-600 font-medium"><i class="fas ${icon.icon} mr-1"></i>${escapeHtml(file.name)}</span>`;
    };
    reader.readAsDataURL(file);
}

async function handleEditLecture(e, id) {
    e.preventDefault();
    const course = Number(document.getElementById('editLecCourse').value);
    const semester = Number(document.getElementById('editLecSemester').value);
    const title = document.getElementById('editLecTitle').value.trim();
    const content = document.getElementById('editLecContent').value.trim();
    const fileName = document.getElementById('editLecFileName').value;

    if (!title) { alert('Введите название'); return; }
    if (!content && !fileName) { alert('Добавьте текст или выберите PDF'); return; }

    const { ok, data } = await api(`/api/teacher/lectures/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ course, semester, title, content, fileName })
    });
    if (!ok) { alert(data.message || 'Ошибка'); return; }
    document.getElementById('editLectureModal').remove();
    loadTeacherMaterials();
}

async function handleEditActivity(e, id) {
    e.preventDefault();
    const course = Number(document.getElementById('editActCourse').value);
    const semester = Number(document.getElementById('editActSemester').value);
    const type = document.getElementById('editActType').value;
    const title = document.getElementById('editActTitle').value.trim();
    const description = document.getElementById('editActDesc').value.trim();
    const xp = Number(document.getElementById('editActXp').value) || 10;
    const serverFileName = document.getElementById('editActServerFileName').value;
    const time_limit = type === 'quiz' ? (Number(document.getElementById('editActTimeLimit').value) || 300) : null;

    if (!title) { alert('Введите название'); return; }

    const body = { course, semester, type, title, description, xp, time_limit };
    if (serverFileName) {
        body.serverFileName = serverFileName;
    } else if (_editActFileData) {
        body.fileData = _editActFileData;
        body.fileName = _editActFileName;
        body.fileType = _editActFileType;
    }
    if (type === 'test' || type === 'quiz') {
        body.questions = _editTempQuestions;
    }

    const { ok, data } = await api(`/api/teacher/activities/${id}`, { method: 'PUT', body: JSON.stringify(body) });
    if (!ok) { alert(data.message || 'Ошибка'); return; }
    document.getElementById('editActivityModal').remove();
    _editActFileData = null; _editActFileName = null; _editActFileType = null;
    loadTeacherMaterials();
}

// ============ ПРОВЕРКА РАБОТ (ПРЕПОДАВАТЕЛЬ) ============
function renderTeacherSubmissions() {
    return `
        <div class="w-full px-4 lg:px-6 xl:px-8 2xl:px-10 py-8 fade-in">
            <div class="flex items-center gap-3 mb-6">
                <button onclick="navigate('teacher')" class="w-9 h-9 rounded-xl bg-sand-100 hover:bg-sand-200 flex items-center justify-center transition"><i class="fas fa-arrow-left text-ink"></i></button>
                <h1 class="text-3xl font-bold text-ink">Проверка работ</h1>
            </div>
            <div id="submissionsList" class="space-y-4"><p class="text-mute">Загрузка...</p></div>
        </div>`;
}

async function loadTeacherSubmissions() {
    const { ok, data } = await api('/api/teacher/submissions');
    const c = document.getElementById('submissionsList');
    if (!c) return;
    if (!ok || !data.submissions || !data.submissions.length) {
        c.innerHTML = '<div class="cyber-card p-8 text-center"><p class="text-mute">Работ пока нет</p></div>';
        return;
    }
    c.innerHTML = data.submissions.map(s => `
        <div class="cyber-card p-4 flex flex-col gap-3">
            <div class="flex justify-between items-start flex-wrap gap-2">
                <div>
                    <div class="font-bold text-ink text-lg">${escapeHtml(s.username)}</div>
                    <div class="text-sm text-mute">${escapeHtml(s.title)} · ${s.course}.${s.semester}</div>
                    <div class="text-xs text-mute">Сдано: ${escapeHtml(formatDate(s.completed_at))}</div>
                </div>
                <div class="flex items-center gap-2">
                    ${s.checked
                        ? `<span class="text-xs bg-lav-100 text-lav-700 px-3 py-1.5 rounded-full">Проверено</span>`
                        : `<button onclick="checkSubmission(${s.student_id}, ${s.activity_id})" class="px-3 py-1.5 bg-peach-500 text-white text-sm rounded-lg hover:bg-peach-600">Отметить проверенным</button>`}
                </div>
            </div>
            ${s.photos && s.photos.length
                ? `<div class="flex flex-wrap gap-2">${s.photos.map(p => `<img src="data:image/jpeg;base64,${p.photo_data}" class="w-24 h-24 object-cover rounded-lg border border-sand-200 cursor-pointer" onclick="window.open(this.src, '_blank')" />`).join('')}</div>`
                : '<div class="text-sm text-mute">Фото не прикреплены</div>'}
        </div>
    `).join('');
}

async function checkSubmission(studentId, activityId) {
    const { ok } = await api('/api/teacher/completions/check', {
        method: 'PATCH',
        body: JSON.stringify({ studentId, activityId })
    });
    if (ok) loadTeacherSubmissions();
}

// ============ ОБРАБОТЧИКИ ФОРМ ============
async function handleLogin(e) {
    e.preventDefault();
    const username = document.getElementById('loginUsername').value.trim();
    const password = document.getElementById('loginPassword').value;
    const { ok, data } = await api('/api/login', { method: 'POST', body: JSON.stringify({ username, password, role: state.loginRole }) });
    if (ok) {
        state.isAuthenticated = true; state.role = state.loginRole;
        state.currentUser = data.username; state.userId = data.userId;
        if (state.role === 'student') {
            state.userMeta = { course: data.course, semester: data.semester, group: data.group };
            navigate('materials');
        } else navigate('teacher');
    } else {
        const err = document.getElementById('loginError');
        err.textContent = data.message || 'Ошибка'; err.classList.remove('hidden');
    }
}

function updateSemesterOptions() {
    const course = document.getElementById('registerCourse')?.value;
    const sem = document.getElementById('registerSemester'); if (!sem) return;
    if (course === '3') sem.innerHTML = '<option value="1">1 семестр</option><option value="2">2 семестр</option>';
    else if (course === '4') sem.innerHTML = '<option value="1">1 семестр</option>';
    else sem.innerHTML = '<option value="">Сначала курс</option>';
}

async function handleRegister(e) {
    e.preventDefault();
    const username = document.getElementById('registerUsername').value.trim();
    const password = document.getElementById('registerPassword').value;
    const confirmPwd = document.getElementById('registerConfirmPassword').value;
    const course = document.getElementById('registerCourse').value;
    const semester = document.getElementById('registerSemester').value;
    const err = document.getElementById('registerError');
    if (password !== confirmPwd) { err.textContent = 'Пароли не совпадают'; err.classList.remove('hidden'); return; }
    if (!course || !semester) { err.textContent = 'Выберите курс и семестр'; err.classList.remove('hidden'); return; }
    const { ok, data } = await api('/api/register', { method: 'POST', body: JSON.stringify({ username, password, course: Number(course), semester: Number(semester) }) });
    if (ok) { alert('Готово! Войдите.'); navigate('login'); }
    else { err.textContent = data.message || 'Ошибка'; err.classList.remove('hidden'); }
}

async function handleChangePassword(e) {
    e.preventDefault();
    const currentPassword = document.getElementById('currentPassword').value;
    const newPassword = document.getElementById('newPassword').value;
    const err = document.getElementById('changePassError'), succ = document.getElementById('changePassSuccess');
    err.classList.add('hidden'); succ.classList.add('hidden');
    const { ok, data } = await api('/api/profile/change-password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) });
    if (ok) { succ.textContent = 'Пароль изменён'; succ.classList.remove('hidden'); e.target.reset(); }
    else { err.textContent = data.message || 'Ошибка'; err.classList.remove('hidden'); }
}

async function handleTeacherPasswordChange(e) {
    e.preventDefault();
    const currentPassword = document.getElementById('teacherCurrentPassword').value;
    const newPassword = document.getElementById('teacherNewPassword').value;
    const err = document.getElementById('teacherPassError'), succ = document.getElementById('teacherPassSuccess');
    err.classList.add('hidden'); succ.classList.add('hidden');
    const { ok, data } = await api('/api/teacher/change-password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) });
    if (ok) { succ.textContent = 'Пароль изменён'; succ.classList.remove('hidden'); e.target.reset(); }
    else { err.textContent = data.message || 'Ошибка'; err.classList.remove('hidden'); }
}

async function handleAddLecture(e) {
    e.preventDefault();
    const groups = Array.from(document.querySelectorAll('.lec-group-cb:checked')).map(cb => cb.value);
    const title = document.getElementById('lecTitle').value.trim();
    const content = document.getElementById('lecContent').value.trim();
    const fileName = document.getElementById('lecFileName').value;

    if (!groups.length) { alert('Выберите хотя бы одну группу'); return; }
    if (!title) { alert('Введите название'); return; }
    if (!content && !fileName) { alert('Добавьте текст или выберите PDF'); return; }

    const { ok, data } = await api('/api/teacher/lectures', {
        method: 'POST',
        body: JSON.stringify({ groups, title, content, fileName })
    });
    if (!ok) { alert(data.message || 'Ошибка'); return; }

    e.target.reset();
    loadLectureFilesForSelect('lecFileName', '');
    loadTeacherMaterials();
}

async function handleAddActivity(e) {
    e.preventDefault();
    const groups = Array.from(document.querySelectorAll('.act-group-cb:checked')).map(cb => cb.value);
    const type = document.getElementById('actType').value;
    const title = document.getElementById('actTitle').value.trim();
    const description = document.getElementById('actDesc').value.trim();
    const xp = Number(document.getElementById('actXp').value) || 10;
    const serverFileName = document.getElementById('actServerFileName').value;
    const time_limit = type === 'quiz' ? (Number(document.getElementById('actTimeLimit')?.value) || 300) : null;

    if (!groups.length) { alert('Выберите хотя бы одну группу'); return; }
    if (!title) { alert('Введите название'); return; }

    const body = { groups, type, title, description, xp, time_limit };
    if (serverFileName) {
        body.serverFileName = serverFileName;
    } else {
        body.fileData = _selectedFileData;
        body.fileName = _selectedFileName;
        body.fileType = _selectedFileType;
    }
    if (type === 'test' || type === 'quiz') {
        if (!_tempQuestions.length) { alert('Добавьте хотя бы один вопрос'); return; }
        body.questions = _tempQuestions;
    }

    const { ok, data } = await api('/api/teacher/activities', { method: 'POST', body: JSON.stringify(body) });
    if (!ok) { alert(data.message || 'Ошибка'); return; }

    e.target.reset();
    _selectedFileData = null; _selectedFileName = null; _selectedFileType = null;
    _tempQuestions = [];
    const fileDisplay = document.getElementById('fileNameDisplay');
    if (fileDisplay) fileDisplay.textContent = 'Прикрепить файл с компьютера';
    handleActTypeChange();
    renderQuestionsList();
    loadTeacherMaterials();
}

function handleFileSelect(input) {
    const file = input.files[0];
    const display = document.getElementById('fileNameDisplay');
    if (!file) {
        _selectedFileData = null; _selectedFileName = null; _selectedFileType = null;
        if (display) display.textContent = 'Прикрепить файл с компьютера';
        return;
    }
    if (file.size > 10 * 1024 * 1024) { alert('Файл слишком большой (макс. 10 МБ)'); input.value = ''; return; }
    const reader = new FileReader();
    reader.onload = function(e) {
        _selectedFileData = e.target.result.split(',')[1];
        _selectedFileName = file.name;
        _selectedFileType = file.type || 'application/octet-stream';
        const icon = getFileIcon(file.name);
        if (display) display.innerHTML = `<span class="text-peach-600 font-medium"><i class="fas ${icon.icon} mr-1"></i>${escapeHtml(file.name)}</span>`;
    };
    reader.readAsDataURL(file);
}

function switchLoginRole(role) { state.loginRole = role; renderApp(); }

function logout() {
    fetch('/api/logout', { method: 'POST' });
    state = {
        currentPage: 'login', studentFilterGroup: 'all', loginRole: 'student',
        isAuthenticated: false, role: null, currentUser: null, userId: null, userMeta: null,
        experience: 0, activityId: null, activityFilter: 'all'
    };
    _allActivities = [];
    _allLectures = [];
    _selectedFileData = null; _selectedFileName = null; _selectedFileType = null;
    _editActFileData = null; _editActFileName = null; _editActFileType = null;
    _tempQuestions = []; _editTempQuestions = [];
    if (quizTimerInterval) { clearInterval(quizTimerInterval); quizTimerInterval = null; }
    closeLectureModal();
    navigate('login');
}

// ============ НАВИГАЦИЯ ============
function navigate(page, opts = {}) {
    if (state.isAuthenticated) {
        if (state.role === 'student' && !['profile', 'materials', 'activity', 'leaderboard'].includes(page)) page = 'materials';
        if (state.role === 'teacher' && !['teacher', 'teacher-students', 'teacher-materials', 'teacher-submissions'].includes(page)) page = 'teacher';
    } else {
        if (!['login', 'register'].includes(page)) page = 'login';
    }
    if (page === 'activity') state.activityId = opts.id;
    window.history.pushState({ page, id: opts.id }, '', `#${page}${opts.id ? '/' + opts.id : ''}`);
    state.currentPage = page;
    renderApp();
}

function renderApp() {
    const app = document.getElementById('app');
    let content = '';
    switch (state.currentPage) {
        case 'login': content = renderLoginPage(); break;
        case 'register': content = renderRegisterPage(); break;
        case 'profile': content = renderProfilePage(); break;
        case 'materials': content = renderMaterialsPage(); break;
        case 'activity': content = renderActivityPage(); break;
        case 'leaderboard': content = renderLeaderboardPage(); break;
        case 'teacher': content = renderTeacherHome(); break;
        case 'teacher-students': content = renderTeacherStudents(); break;
        case 'teacher-materials': content = renderTeacherMaterials(); break;
        case 'teacher-submissions': content = renderTeacherSubmissions(); break;
        default: content = renderLoginPage();
    }
    app.innerHTML = renderHeader() + content;

    if (document.getElementById('loginForm')) document.getElementById('loginForm').addEventListener('submit', handleLogin);
    if (document.getElementById('registerForm')) {
        document.getElementById('registerForm').addEventListener('submit', handleRegister);
        document.getElementById('registerCourse').addEventListener('change', updateSemesterOptions);
    }
    if (document.getElementById('changePasswordForm')) document.getElementById('changePasswordForm').addEventListener('submit', handleChangePassword);
    if (document.getElementById('teacherPasswordForm')) document.getElementById('teacherPasswordForm').addEventListener('submit', handleTeacherPasswordChange);
    if (document.getElementById('addLectureForm')) document.getElementById('addLectureForm').addEventListener('submit', handleAddLecture);
    if (document.getElementById('addActivityForm')) document.getElementById('addActivityForm').addEventListener('submit', handleAddActivity);

    if (state.currentPage === 'teacher' && state.isAuthenticated) {
        loadTeacherHomeStats();
    }
    if (state.currentPage === 'teacher-students' && state.isAuthenticated) {
        loadStats();
        loadStudents();
    }
    if (state.currentPage === 'teacher-materials' && state.isAuthenticated) {
        _tempQuestions = [];
        renderQuestionsList();
        loadTeacherMaterials();
        loadLectureFilesForSelect('lecFileName', '');
        loadTaskFilesForSelect('actServerFileName', '');
        handleActTypeChange();
    }
    if (state.currentPage === 'teacher-submissions' && state.isAuthenticated) {
        loadTeacherSubmissions();
    }
    if (state.currentPage === 'materials') loadMaterials();
    if (state.currentPage === 'activity') loadActivity();
    if (state.currentPage === 'leaderboard') loadLeaderboard();
}

async function checkAuth() {
    try {
        let r = await fetch('/api/profile');
        if (r.ok) {
            const data = await r.json();
            state.role = 'student'; state.currentUser = data.username; state.userId = data.id;
            state.userMeta = { course: data.course, semester: data.semester, group: data.group_label };
            state.experience = Number(data.experience) || 0;
            return true;
        }
        r = await fetch('/api/teacher/profile');
        if (r.ok) { const d = await r.json(); state.role = 'teacher'; state.currentUser = d.username; state.userId = d.id; return true; }
    } catch (e) {}
    return false;
}

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        closeLectureModal();
        document.getElementById('editLectureModal')?.remove();
        document.getElementById('editActivityModal')?.remove();
    }
});

window.onload = async function () {
    const isAuth = await checkAuth();
    window.onpopstate = (e) => {
        if (e.state) {
            state.currentPage = e.state.page;
            if (e.state.id) state.activityId = e.state.id;
            renderApp();
        }
    };
    if (isAuth) navigate(state.role === 'teacher' ? 'teacher' : 'materials');
    else navigate('login');
};