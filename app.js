// ============ СОСТОЯНИЕ ============
let state = {
    currentPage: 'login',
    isAuthenticated: false, 
    currentUser: null, 
    userId: null
};

// ============ ВСПОМОГАТЕЛЬНЫЕ ============
function escapeHtml(str) { 
    if (!str) return ''; 
    return String(str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); 
}

// ============ API АВТОРИЗАЦИИ ============
async function register(username, password) {
    try {
        const response = await fetch('/api/register', { 
            method: 'POST', 
            headers: { 'Content-Type': 'application/json' }, 
            body: JSON.stringify({ username, password }) 
        });
        const data = await response.json(); 
        return { success: response.ok, data, error: !response.ok ? data.message : null };
    } catch (error) { 
        return { success: false, error: 'Ошибка сети' }; 
    }
}

async function login(username, password) {
    try {
        const response = await fetch('/api/login', { 
            method: 'POST', 
            headers: { 'Content-Type': 'application/json' }, 
            body: JSON.stringify({ username, password }) 
        });
        const data = await response.json(); 
        return { success: response.ok, data, error: !response.ok ? data.message : null };
    } catch (error) { 
        return { success: false, error: 'Ошибка сети' }; 
    }
}

// ============ РЕНДЕРИНГ СТРАНИЦ ============

// Шапка сайта (показывается только авторизованным)
function renderHeader() {
    if (!state.isAuthenticated) return '';
    return `
        <header class="sticky top-0 z-50 bg-sand-50/90 backdrop-blur-md border-b border-sand-300">
            <div class="w-full px-4 xl:px-6 2xl:px-8 py-3">
                <div class="flex items-center justify-between gap-4">
                    <button onclick="navigate('profile')" class="flex items-center gap-2 group">
                        <div class="w-9 h-9 rounded-lg bg-peach-400 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                            <i class="fas fa-shield-alt text-white text-sm"></i>
                        </div>
                        <span class="font-extrabold text-ink hidden sm:block">Новый<span class="text-peach-500">Сайт</span></span>
                    </button>
                    <div class="flex items-center gap-3">
                        <button onclick="navigate('profile')" class="w-10 h-10 rounded-full flex items-center justify-center text-peach-600 bg-peach-50 hover:bg-peach-100 hover:scale-105 transition-all shadow-sm border border-peach-200" title="Личный кабинет">
                            <i class="fas fa-user text-lg"></i>
                        </button>
                        <button onclick="logout()" class="px-3 py-2 text-sm font-medium text-blush-500 hover:bg-blush-50 rounded-lg transition" title="Выйти">
                            <i class="fas fa-sign-out-alt"></i>
                        </button>
                    </div>
                </div>
            </div>
        </header>
    `;
}

// Страница входа
function renderLoginPage() {
    return `
        <div class="min-h-screen flex items-center justify-center p-4">
            <div class="relative w-full max-w-md z-10 fade-in">
                <div class="cyber-card p-8">
                    <div class="text-center mb-8">
                        <div class="inline-flex items-center justify-center w-16 h-16 bg-peach-100 rounded-2xl mb-4 mx-auto"><i class="fas fa-shield-alt text-peach-500 text-2xl"></i></div>
                        <h1 class="text-2xl font-bold mb-2 text-ink">Вход в систему</h1>
                        <p class="text-mute text-sm">Доступ к личному кабинету</p>
                    </div>
                    <form id="loginForm" class="space-y-5">
                        <div id="loginError" class="hidden bg-blush-50 border border-blush-200 text-blush-500 p-3 rounded-lg text-sm"></div>
                        <div class="space-y-2">
                            <label class="block text-sm font-medium text-ink">Имя пользователя</label>
                            <div class="relative">
                                <input type="text" id="loginUsername" class="w-full px-4 py-3 pl-10 bg-white border border-sand-300 rounded-lg focus:border-peach-400 focus:ring-2 focus:ring-peach-200 outline-none transition text-ink placeholder-mute" placeholder="username" autocomplete="username" required />
                                <i class="fas fa-user absolute left-3 top-3.5 text-mute"></i>
                            </div>
                        </div>
                        <div class="space-y-2">
                            <label class="block text-sm font-medium text-ink">Пароль</label>
                            <div class="relative">
                                <input type="password" id="loginPassword" class="w-full px-4 py-3 pl-10 bg-white border border-sand-300 rounded-lg focus:border-peach-400 focus:ring-2 focus:ring-peach-200 outline-none transition text-ink placeholder-mute" placeholder="••••••••" autocomplete="current-password" required />
                                <i class="fas fa-lock absolute left-3 top-3.5 text-mute"></i>
                            </div>
                        </div>
                        <button type="submit" class="w-full py-3 neon-button flex items-center justify-center space-x-2"><i class="fas fa-sign-in-alt"></i><span>Войти</span></button>
                        <div class="text-center pt-4 border-t border-sand-200">
                            <p class="text-mute text-sm">Нет аккаунта? <a href="#" onclick="navigate('register')" class="text-peach-600 font-medium hover:text-peach-700 transition-colors">Зарегистрируйтесь</a></p>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    `;
}

// Страница регистрации (БЕЗ EMAIL)
function renderRegisterPage() {
    return `
        <div class="min-h-screen flex items-center justify-center p-4">
            <div class="relative w-full max-w-md z-10 fade-in">
                <div class="cyber-card p-8">
                    <div class="text-center mb-8">
                        <div class="inline-flex items-center justify-center w-16 h-16 bg-mint-100 rounded-2xl mb-4 mx-auto"><i class="fas fa-user-plus text-mint-600 text-2xl"></i></div>
                        <h1 class="text-2xl font-bold mb-2 text-ink">Регистрация</h1>
                        <p class="text-mute text-sm">Создание аккаунта</p>
                    </div>
                    <form id="registerForm" class="space-y-5">
                        <div id="registerError" class="hidden bg-blush-50 border border-blush-200 text-blush-500 p-3 rounded-lg text-sm"></div>
                        <div class="space-y-2">
                            <label class="block text-sm font-medium text-ink">Имя пользователя</label>
                            <div class="relative">
                                <input type="text" id="registerUsername" class="w-full px-4 py-3 pl-10 bg-white border border-sand-300 rounded-lg focus:border-mint-400 focus:ring-2 focus:ring-mint-200 outline-none transition text-ink placeholder-mute" placeholder="username" autocomplete="username" required />
                                <i class="fas fa-user-tag absolute left-3 top-3.5 text-mute"></i>
                            </div>
                        </div>
                        <div class="space-y-2">
                            <label class="block text-sm font-medium text-ink">Пароль</label>
                            <div class="relative">
                                <input type="password" id="registerPassword" class="w-full px-4 py-3 pl-10 bg-white border border-sand-300 rounded-lg focus:border-mint-400 focus:ring-2 focus:ring-mint-200 outline-none transition text-ink placeholder-mute" placeholder="минимум 6 символов" autocomplete="new-password" required />
                                <i class="fas fa-lock absolute left-3 top-3.5 text-mute"></i>
                            </div>
                        </div>
                        <div class="space-y-2">
                            <label class="block text-sm font-medium text-ink">Подтверждение пароля</label>
                            <div class="relative">
                                <input type="password" id="registerConfirmPassword" class="w-full px-4 py-3 pl-10 bg-white border border-sand-300 rounded-lg focus:border-mint-400 focus:ring-2 focus:ring-mint-200 outline-none transition text-ink placeholder-mute" placeholder="повторите пароль" autocomplete="new-password" required />
                                <i class="fas fa-redo absolute left-3 top-3.5 text-mute"></i>
                            </div>
                        </div>
                        <button type="submit" class="w-full py-3 btn-primary flex items-center justify-center space-x-2"><i class="fas fa-user-plus"></i><span>Создать аккаунт</span></button>
                        <div class="text-center pt-4 border-t border-sand-200">
                            <p class="text-mute text-sm">Уже есть аккаунт? <a href="#" onclick="navigate('login')" class="text-peach-600 font-medium hover:text-peach-700 transition-colors">Войдите</a></p>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    `;
}

// Личный кабинет (Только данные и смена пароля)
function renderProfilePage() {
    return `
        <div class="w-full px-4 xl:px-6 2xl:px-8 py-8 fade-in flex justify-center">
            <div class="w-full max-w-4xl">
                <div class="mb-10 text-center">
                    <h1 class="text-3xl font-bold mb-2 text-ink">Личный кабинет</h1>
                    <p class="text-mute">Управление вашим аккаунтом</p>
                </div>
                
                <div class="grid md:grid-cols-2 gap-6 mb-8">
                    <!-- Информация об аккаунте -->
                    <div class="cyber-card p-6 flex flex-col">
                        <div class="flex items-center mb-6 flex-wrap gap-4">
                            <div class="w-16 h-16 rounded-2xl bg-peach-100 flex items-center justify-center"><i class="fas fa-user text-peach-600 text-2xl"></i></div>
                            <div class="flex-1 min-w-0">
                                <h2 class="text-xl font-bold text-ink">${escapeHtml(state.currentUser || 'Пользователь')}</h2>
                                <p class="text-mute text-sm">Зарегистрированный пользователь</p>
                            </div>
                        </div>
                        <div class="bg-sand-50 rounded-lg p-4 border border-sand-200 mt-auto">
                            <h3 class="font-semibold text-ink mb-2">Данные профиля</h3>
                            <div class="space-y-1 text-sm text-mute">
                                <p>Логин: <span class="font-bold text-ink">${escapeHtml(state.currentUser)}</span></p>
                                <p>ID аккаунта: <span class="font-bold text-ink">${state.userId}</span></p>
                            </div>
                        </div>
                    </div>

                    <!-- Блок смены пароля -->
                    <div class="cyber-card p-6">
                        <h3 class="text-lg font-bold text-ink mb-4"><i class="fas fa-key text-peach-500 mr-2"></i>Смена пароля</h3>
                        <form id="changePasswordForm" class="space-y-4">
                            <div id="changePassError" class="hidden bg-blush-50 border border-blush-200 text-blush-500 p-3 rounded-lg text-sm"></div>
                            <div id="changePassSuccess" class="hidden bg-mint-50 border border-mint-200 text-mint-600 p-3 rounded-lg text-sm"></div>
                            
                            <div class="space-y-1">
                                <label class="block text-sm font-medium text-ink">Текущий пароль</label>
                                <input type="password" id="currentPassword" class="w-full px-4 py-2 bg-white border border-sand-300 rounded-lg focus:border-peach-400 outline-none transition text-ink" autocomplete="current-password" required />
                            </div>
                            <div class="space-y-1">
                                <label class="block text-sm font-medium text-ink">Новый пароль</label>
                                <input type="password" id="newPassword" class="w-full px-4 py-2 bg-white border border-sand-300 rounded-lg focus:border-peach-400 outline-none transition text-ink" autocomplete="new-password" required />
                            </div>
                            <button type="submit" class="w-full py-2 bg-peach-400 text-white rounded-lg hover:bg-peach-500 transition-colors font-medium">Обновить пароль</button>
                        </form>
                    </div>
                </div>
            </div>
        </div>
    `;
}

// ============ ЛОГИКА ============

async function handleLogin(e) {
    e.preventDefault();
    const identifier = document.getElementById('loginUsername').value.trim();
    const result = await login(identifier, document.getElementById('loginPassword').value);
    const errorDiv = document.getElementById('loginError');
    
    if (result.success) {
        state.isAuthenticated = true; 
        state.currentUser = result.data.username; 
        state.userId = result.data.userId;
        navigate('profile');
    } else {
        errorDiv.textContent = result.error || 'Ошибка входа'; 
        errorDiv.classList.remove('hidden');
    }
}

async function handleRegister(e) {
    e.preventDefault();
    const username = document.getElementById('registerUsername').value.trim();
    const password = document.getElementById('registerPassword').value;
    const confirmPassword = document.getElementById('registerConfirmPassword').value;
    const errorDiv = document.getElementById('registerError');

    errorDiv.classList.add('hidden');

    if (password !== confirmPassword) {
        errorDiv.textContent = 'Пароли не совпадают';
        errorDiv.classList.remove('hidden');
        return;
    }
    if (password.length < 6) {
        errorDiv.textContent = 'Пароль должен содержать минимум 6 символов';
        errorDiv.classList.remove('hidden');
        return;
    }

    const result = await register(username, password);
    if (result.success) { 
        alert('Регистрация успешна! Теперь войдите в систему.'); 
        navigate('login'); 
    } else { 
        errorDiv.textContent = result.error || 'Ошибка регистрации'; 
        errorDiv.classList.remove('hidden'); 
    }
}

async function handleChangePassword(e) {
    e.preventDefault();
    const currentPassword = document.getElementById('currentPassword').value;
    const newPassword = document.getElementById('newPassword').value;
    const errorDiv = document.getElementById('changePassError');
    const successDiv = document.getElementById('changePassSuccess');

    errorDiv.classList.add('hidden');
    successDiv.classList.add('hidden');

    try {
        const response = await fetch('/api/profile/change-password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ currentPassword, newPassword })
        });
        const data = await response.json();

        if (response.ok) {
            successDiv.textContent = data.message || 'Пароль успешно изменен';
            successDiv.classList.remove('hidden');
            document.getElementById('changePasswordForm').reset();
        } else {
            errorDiv.textContent = data.message || 'Ошибка смены пароля';
            errorDiv.classList.remove('hidden');
        }
    } catch (err) {
        errorDiv.textContent = 'Ошибка сети';
        errorDiv.classList.remove('hidden');
    }
}

function logout() {
    fetch('/api/logout', { method: 'POST' }).catch(() => {});
    state.isAuthenticated = false; 
    state.currentUser = null; 
    state.userId = null; 
    navigate('login');
}

// ============ НАВИГАЦИЯ ============
function navigate(page) {
    if (!state.isAuthenticated && !['login', 'register'].includes(page)) { 
        page = 'login'; 
    }
    
    const url = `#${page}`;
    window.history.pushState({ page }, '', url);
    state.currentPage = page;
    renderApp();
}

// ============ РЕНДЕР ============
function renderApp() {
    const app = document.getElementById('app');
    let pageContent = '';
    
    switch (state.currentPage) {
        case 'login': pageContent = renderLoginPage(); break;
        case 'register': pageContent = renderRegisterPage(); break;
        case 'profile': pageContent = renderProfilePage(); break;
        default: pageContent = renderLoginPage();
    }
    
    app.innerHTML = renderHeader() + pageContent;

    // Привязка обработчиков форм
    const loginForm = document.getElementById('loginForm');
    if (loginForm) loginForm.addEventListener('submit', handleLogin);

    const registerForm = document.getElementById('registerForm');
    if (registerForm) registerForm.addEventListener('submit', handleRegister);

    const passForm = document.getElementById('changePasswordForm');
    if (passForm) passForm.addEventListener('submit', handleChangePassword);
}

// ============ ПРОВЕРКА СЕССИИ И СТАРТ ============
async function checkAuth() {
    try {
        const res = await fetch('/api/profile');
        if (res.ok) {
            const data = await res.json();
            state.isAuthenticated = true;
            state.currentUser = data.username;
            state.userId = data.id;
            return true;
        }
    } catch (e) { 
        console.log('Нет активной сессии'); 
    }
    return false;
}

window.onload = async function() {
    const isAuth = await checkAuth();

    window.onpopstate = function(event) {
        if (event.state) {
            state.currentPage = event.state.page;
            if (!state.isAuthenticated && !['login', 'register'].includes(state.currentPage)) { 
                state.currentPage = 'login'; 
            }
            renderApp();
        }
    };

    if (isAuth) {
        navigate('profile');
    } else {
        navigate('login');
    }
};