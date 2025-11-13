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

app.use(bodyParser.json({ limit: '50mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '50mb' }));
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

// Загрузка расписания проверок
function loadSchedule() {
    try {
        const data = fs.readFileSync('schedule.json', 'utf8');
        return JSON.parse(data);
    } catch (error) {
        return [];
    }
}

// Сохранение расписания проверок
function saveSchedule(schedule) {
    try {
        fs.writeFileSync('schedule.json', JSON.stringify(schedule, null, 2));
        return true;
    } catch (error) {
        console.error('Ошибка сохранения расписания:', error);
        return false;
    }
}

// Загрузка отмен проверок
function loadCancellations() {
    try {
        const data = fs.readFileSync('cancellations.json', 'utf8');
        return JSON.parse(data);
    } catch (error) {
        return [];
    }
}

// Сохранение отмен проверок
function saveCancellation(cancellation) {
    try {
        const cancellations = loadCancellations();
        cancellations.push(cancellation);
        fs.writeFileSync('cancellations.json', JSON.stringify(cancellations, null, 2));
        return true;
    } catch (error) {
        console.error('Ошибка сохранения отмены:', error);
        return false;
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

// Получение случайного проверяющего (кроме отменяющего и уже проверявших на неделе)
function getRandomInspector(excludingUser, currentWeekDates) {
    const users = loadUsers().filter(user => user.role === 'checker');
    const schedule = loadSchedule();

    // Получаем всех, кто уже проверял на этой неделе
    const inspectorsThisWeek = schedule
        .filter(inspection => currentWeekDates.includes(inspection.date))
        .map(inspection => `${inspection.firstName} ${inspection.lastName}`);

    // Доступные проверяющие (кроме отменяющего и уже проверявших)
    const availableInspectors = users.filter(user => {
        const fullName = `${user.firstName} ${user.lastName}`;
        const excludingFullName = `${excludingUser.firstName} ${excludingUser.lastName}`;

        return fullName !== excludingFullName &&
            !inspectorsThisWeek.includes(fullName);
    });

    if (availableInspectors.length === 0) {
        // Если нет доступных, берем любого кроме отменяющего
        const fallbackInspectors = users.filter(user =>
            `${user.firstName} ${user.lastName}` !== `${excludingUser.firstName} ${excludingUser.lastName}`
        );
        return fallbackInspectors.length > 0 ?
            fallbackInspectors[Math.floor(Math.random() * fallbackInspectors.length)] :
            null;
    }

    return availableInspectors[Math.floor(Math.random() * availableInspectors.length)];
}

// Перенос проверки другому проверяющему
function transferInspection(originalDate, originalUser, newInspector) {
    const schedule = loadSchedule();

    // Находим оригинальную проверку
    const inspectionIndex = schedule.findIndex(inspection =>
        inspection.date === originalDate &&
        inspection.firstName === originalUser.firstName &&
        inspection.lastName === originalUser.lastName
    );

    if (inspectionIndex === -1) {
        return false;
    }

    // Создаем новую проверку для нового проверяющего
    const originalInspection = schedule[inspectionIndex];
    const newInspection = {
        ...originalInspection,
        firstName: newInspector.firstName,
        lastName: newInspector.lastName
    };

    // Удаляем старую проверку и добавляем новую
    schedule.splice(inspectionIndex, 1);
    schedule.push(newInspection);

    return saveSchedule(schedule);
}

// НОВАЯ ФУНКЦИЯ: Расчет статистики проблем для фотографий и комментариев
function calculateIssuesSummary(blocks) {
    let totalIssues = 0;
    let criticalIssues = 0;
    let issuesWithPhotos = 0;
    let issuesWithComments = 0;

    if (!blocks) return { totalIssues, criticalIssues, issuesWithPhotos, issuesWithComments };

    Object.values(blocks).forEach(blockAnswers => {
        Object.values(blockAnswers).forEach(answer => {
            if (answer.issue && answer.answer === false) {
                totalIssues++;
                if (answer.issue.isCritical) criticalIssues++;
                if (answer.issue.photo) issuesWithPhotos++;
                if (answer.issue.comment && answer.issue.comment.trim() !== '') issuesWithComments++;
            }
        });
    });

    return {
        totalIssues,
        criticalIssues,
        issuesWithPhotos,
        issuesWithComments
    };
}

// Главная страница (вход)
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'), {
        headers: { 'Content-Type': 'text/html; charset=utf-8' }
    });
});

// ИСПРАВЛЕНЫ ПУТИ - теперь файлы из папки views

// Страница расписания проверок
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

// Страница приветствия
app.get('/welcome', (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'welcome.html'), {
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
                role: user.role || 'checker'
            }
        });
    } else {
        res.status(401).json({
            success: false,
            message: 'Неверные данные'
        });
    }
});

// API для получения расписания проверок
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
    const cancellations = loadCancellations();

    const allUserInspections = schedule.filter(inspection =>
        inspection.firstName.toLowerCase() === firstName.toLowerCase() &&
        inspection.lastName.toLowerCase() === lastName.toLowerCase()
    );

    const currentWeekInspections = allUserInspections.filter(inspection =>
        currentWeekDates.includes(inspection.date)
    );

    const todayInspection = allUserInspections.find(inspection => inspection.date === today);

    // Проверяем, есть ли отмены для пользователя
    const userCancellations = cancellations.filter(cancellation =>
        cancellation.user.firstName.toLowerCase() === firstName.toLowerCase() &&
        cancellation.user.lastName.toLowerCase() === lastName.toLowerCase() &&
        currentWeekDates.includes(cancellation.originalDate)
    );

    res.json({
        success: true,
        today: today,
        currentWeekDates: currentWeekDates,
        hasInspectionsThisWeek: currentWeekInspections.length > 0,
        inspections: currentWeekInspections,
        hasInspectionToday: !!todayInspection,
        todayInspection: todayInspection,
        cancellations: userCancellations
    });
});

// API для отмены проверки
app.post('/api/cancel-inspection', (req, res) => {
    const { user, inspectionDate, comment } = req.body;

    if (!user || !inspectionDate) {
        return res.status(400).json({
            success: false,
            message: 'Не все данные предоставлены'
        });
    }

    const currentWeekDates = getCurrentWeekDates();
    const newInspector = getRandomInspector(user, currentWeekDates);

    if (!newInspector) {
        return res.status(500).json({
            success: false,
            message: 'Не удалось найти замену для проверки'
        });
    }

    // Переносим проверку новому проверяющему
    const transferSuccess = transferInspection(inspectionDate, user, newInspector);

    if (!transferSuccess) {
        return res.status(500).json({
            success: false,
            message: 'Ошибка переноса проверки'
        });
    }

    const cancellation = {
        id: Date.now(),
        timestamp: new Date().toISOString(),
        user: user,
        originalDate: inspectionDate,
        comment: comment,
        newInspector: {
            firstName: newInspector.firstName,
            lastName: newInspector.lastName
        }
    };

    if (saveCancellation(cancellation)) {
        res.json({
            success: true,
            message: 'Проверка успешно отменена и перенесена',
            cancellation: cancellation
        });
    } else {
        res.status(500).json({
            success: false,
            message: 'Ошибка отмены проверки'
        });
    }
});

// API для получения всех чек-листов
app.get('/api/checklists', (req, res) => {
    const checklists = loadChecklists();

    res.json({
        success: true,
        checklists: checklists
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

// API для получения всех отмен проверок (для админ-панели)
app.get('/api/cancellations', (req, res) => {
    const cancellations = loadCancellations();

    res.json({
        success: true,
        cancellations: cancellations
    });
});

// API для получения текущего расписания (для админ-панели)
app.get('/api/full-schedule', (req, res) => {
    const schedule = loadSchedule();

    res.json({
        success: true,
        schedule: schedule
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
        finalScore: parseInt(finalScore),
        finalComment: finalComment,
        // НОВОЕ: Добавляем статистику по проблемам
        issuesSummary: calculateIssuesSummary(blocks)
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

// API для получения пользователей (для админ-панели)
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

// Запускаем на всех интерфейсах
app.listen(PORT, '0.0.0.0', () => {
    const localIP = getLocalIP();
    console.log('='.repeat(50));
    console.log('🚀 Сервер запущен!');
    console.log(`📍 Локальный доступ: http://localhost:${PORT}`);
    console.log(`📱 Доступ с телефона: http://${localIP}:${PORT}`);
    console.log('='.repeat(50));
    console.log('📋 Тестовые данные:');
    console.log('   Иван Иванов / password123 → Проверки → Может отменить');
    console.log('   Петр Петров / test123 → Проверки → Может получить новую проверку');
    console.log('   Сергей Сергеев / 123456 → Админ-панель');
    console.log('='.repeat(50));
    console.log('🆕 Новые функции:');
    console.log('   📸 Обработка фотографий и комментариев');
    console.log('   📊 Статистика проблем в проверках');
    console.log('='.repeat(50));
});