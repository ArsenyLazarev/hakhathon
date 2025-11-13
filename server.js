const express = require('express');
const bodyParser = require('body-parser');
const path = require('path');
const fs = require('fs');
const os = require('os');

const app = express();
const PORT = 3000;

// Функция для получения IP
function getLocalIP() {
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
        for (const interface of interfaces[name]) {
            if (interface.family === 'IPv4' && !interface.internal) {
                return interface.address;
            }
        }
    }
    return 'localhost';
}

app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static('public'));

app.use((req, res, next) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    next();
});

// Загрузка пользователей
function loadUsers() {
    try {
        const data = fs.readFileSync('users.json', 'utf8');
        return JSON.parse(data);
    } catch (error) {
        return [];
    }
}

// Загрузка расписания дежурств
function loadSchedule() {
    try {
        const data = fs.readFileSync('schedule.json', 'utf8');
        return JSON.parse(data);
    } catch (error) {
        return [];
    }
}

// Загрузка чек-листов
function loadChecklists() {
    try {
        const data = fs.readFileSync('checklists.json', 'utf8');
        return JSON.parse(data);
    } catch (error) {
        return {};
    }
}

// Сохранение результатов проверки
function saveInspectionResult(result) {
    try {
        const results = loadInspectionResults();
        results.push(result);
        fs.writeFileSync('inspection_results.json', JSON.stringify(results, null, 2));
        return true;
    } catch (error) {
        console.error('Ошибка сохранения:', error);
        return false;
    }
}

// Загрузка результатов проверок
function loadInspectionResults() {
    try {
        const data = fs.readFileSync('inspection_results.json', 'utf8');
        return JSON.parse(data);
    } catch (error) {
        return [];
    }
}

// Получение сегодняшней даты в формате YYYY-MM-DD
function getToday() {
    return "2025-11-12";
}

// Получение дат текущей недели (пн-вс)
function getCurrentWeekDates() {
    return [
        "2025-11-10", "2025-11-11", "2025-11-12",
        "2025-11-13", "2025-11-14", "2025-11-15", "2025-11-16"
    ];
}

// Главная страница (вход)
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'), {
        headers: { 'Content-Type': 'text/html; charset=utf-8' }
    });
});

// Страница расписания (для checker)
app.get('/schedule', (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'schedule.html'), {
        headers: { 'Content-Type': 'text/html; charset=utf-8' }
    });
});

// Страница админ-панели
app.get('/admin', (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'admin.html'), {
        headers: { 'Content-Type': 'text/html; charset=utf-8' }
    });
});

// Страница чек-листа
app.get('/checklist', (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'checklist.html'), {
        headers: { 'Content-Type': 'text/html; charset=utf-8' }
    });
});

// Страница итоговой оценки
app.get('/final-score', (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'final-score.html'), {
        headers: { 'Content-Type': 'text/html; charset=utf-8' }
    });
});

// API для аутентификации
app.post('/auth', (req, res) => {
    const { firstName, lastName, password } = req.body;

    if (!firstName || !lastName || !password) {
        return res.status(400).json({
            success: false,
            message: 'Все поля обязательны'
        });
    }

    const users = loadUsers();
    const user = users.find(u =>
        u.firstName.toLowerCase() === firstName.toLowerCase() &&
        u.lastName.toLowerCase() === lastName.toLowerCase() &&
        u.password === password
    );

    if (user) {
        res.json({
            success: true,
            message: 'Успешный вход!',
            user: {
                firstName: user.firstName,
                lastName: user.lastName,
                role: user.role || 'checker' // По умолчанию checker
            }
        });
    } else {
        res.status(401).json({
            success: false,
            message: 'Неверные данные'
        });
    }
});

// API для получения расписания
app.post('/api/schedule', (req, res) => {
    const { firstName, lastName } = req.body;

    if (!firstName || !lastName) {
        return res.status(400).json({
            success: false,
            message: 'Имя и фамилия обязательны'
        });
    }

    const schedule = loadSchedule();
    const today = getToday();
    const currentWeekDates = getCurrentWeekDates();

    const allUserDuties = schedule.filter(duty =>
        duty.firstName.toLowerCase() === firstName.toLowerCase() &&
        duty.lastName.toLowerCase() === lastName.toLowerCase()
    );

    const currentWeekDuties = allUserDuties.filter(duty =>
        currentWeekDates.includes(duty.date)
    );

    const todayDuty = allUserDuties.find(duty => duty.date === today);

    res.json({
        success: true,
        today: today,
        currentWeekDates: currentWeekDates,
        hasDutiesThisWeek: currentWeekDuties.length > 0,
        duties: currentWeekDuties,
        hasDutyToday: !!todayDuty,
        todayDuty: todayDuty
    });
});

// API для получения всех чек-листов
app.get('/api/checklists', (req, res) => {
    const checklists = loadChecklists();

    console.log('📋 Запрос всех чек-листов');
    console.log('📋 Доступные блоки:', Object.keys(checklists));

    res.json({
        success: true,
        checklists: checklists
    });
});

// API для получения всех результатов проверок (для админа)
app.get('/api/inspections', (req, res) => {
    const results = loadInspectionResults();

    res.json({
        success: true,
        inspections: results
    });
});

// API для сохранения результатов проверки
app.post('/api/inspection', (req, res) => {
    const { user, location, blocks, finalScore, finalComment } = req.body;

    if (!user || !location || !blocks) {
        return res.status(400).json({
            success: false,
            message: 'Не все данные предоставлены'
        });
    }

    const result = {
        id: Date.now(),
        timestamp: new Date().toISOString(),
        user: user,
        location: location,
        blocks: blocks,
        finalScore: finalScore,
        finalComment: finalComment
    };

    if (saveInspectionResult(result)) {
        res.json({
            success: true,
            message: 'Результаты проверки сохранены'
        });
    } else {
        res.status(500).json({
            success: false,
            message: 'Ошибка сохранения результатов'
        });
    }
});

// Запускаем на всех интерфейсах
app.listen(PORT, '0.0.0.0', () => {
    const localIP = getLocalIP();
    console.log('='.repeat(50));
    console.log('🚀 Сервер запущен!');
    console.log(`📍 Локальный доступ: http://localhost:${PORT}`);
    console.log(`📱 Доступ с телефона: http://${localIP}:${PORT}`);
    console.log('='.repeat(50));
    console.log('📋 Тестовые данные:');
    console.log('   Иван Иванов / password123 → Checker → Расписание');
    console.log('   Сергей Сергеев / 123456 → Admin → Админ-панель');
    console.log('='.repeat(50));
});
app.get('/api/users', (req, res) => {
    const users = loadUsers();
    res.json({
        success: true,
        users: users.map(user => ({
            firstName: user.firstName,
            lastName: user.lastName,
            role: user.role || 'checker'
        }))
    });
});
// API для получения всех результатов проверок (для админ-панели)
app.get('/api/inspections', (req, res) => {
    const results = loadInspectionResults();

    res.json({
        success: true,
        inspections: results
    });
});

// API для получения чек-листов (для редактора)
app.get('/api/checklists', (req, res) => {
    const checklists = loadChecklists();

    res.json({
        success: true,
        checklists: checklists
    });
});

// API для обновления чек-листа (заглушка)
app.post('/api/checklist/:block', (req, res) => {
    const block = req.params.block;
    const updatedChecklist = req.body;

    // Здесь будет логика сохранения измененного чек-листа
    console.log(`Обновление чек-листа для блока ${block}:`, updatedChecklist);

    res.json({
        success: true,
        message: `Чек-лист для блока ${block} обновлен`
    });
});