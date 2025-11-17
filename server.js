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
// API для обновления чек-листа
app.put('/api/checklists/:blockId', (req, res) => {
    const { blockId } = req.params;
    const { title, sections } = req.body;

    try {
        const checklists = loadChecklists();

        if (!checklists[blockId]) {
            return res.status(404).json({
                success: false,
                message: 'Блок не найден'
            });
        }

        // Обновляем данные
        if (title) checklists[blockId].title = title;
        if (sections) checklists[blockId].sections = sections;

        // Сохраняем в файл
        fs.writeFileSync('checklists.json', JSON.stringify(checklists, null, 2));

        res.json({
            success: true,
            message: 'Чек-лист успешно обновлен'
        });
    } catch (error) {
        console.error('Ошибка обновления чек-листа:', error);
        res.status(500).json({
            success: false,
            message: 'Ошибка обновления чек-листа'
        });
    }
});

// API для добавления пункта в чек-лист
// API для добавления пункта в чек-лист
app.post('/api/checklists/:blockId/sections/:sectionIndex/items', (req, res) => {
    const { blockId, sectionIndex } = req.params;
    const { text } = req.body;

    try {
        const checklists = loadChecklists();
        const block = checklists[blockId];

        if (!block || !block.sections[sectionIndex]) {
            return res.status(404).json({
                success: false,
                message: 'Блок или секция не найдены'
            });
        }

        const section = block.sections[sectionIndex];

        // ИСПРАВЛЕННАЯ ЛОГИКА ГЕНЕРАЦИИ ID
        // Определяем префикс на основе блока
        let prefix;
        switch (blockId) {
            case 'A': prefix = 'A'; break;
            case 'B': prefix = 'B'; break;
            case 'C': prefix = 'C'; break;
            default: prefix = 'X'; // fallback
        }

        // Находим максимальный номер в текущей секции
        let maxNumber = 0;
        section.items.forEach(item => {
            const match = item.id.match(new RegExp(`^${prefix}(\\d+)`));
            if (match) {
                const num = parseInt(match[1]);
                if (num > maxNumber) maxNumber = num;
            }
        });

        const newItemId = `${prefix}${maxNumber + 1}`;

        section.items.push({
            id: newItemId,
            text: text
        });

        fs.writeFileSync('checklists.json', JSON.stringify(checklists, null, 2));

        res.json({
            success: true,
            message: 'Пункт добавлен',
            item: { id: newItemId, text: text }
        });
    } catch (error) {
        console.error('Ошибка добавления пункта:', error);
        res.status(500).json({
            success: false,
            message: 'Ошибка добавления пункта'
        });
    }
});
// API для удаления пункта из чек-листа
app.delete('/api/checklists/:blockId/sections/:sectionIndex/items/:itemIndex', (req, res) => {
    const { blockId, sectionIndex, itemIndex } = req.params;

    try {
        const checklists = loadChecklists();
        const block = checklists[blockId];

        if (!block || !block.sections[sectionIndex]) {
            return res.status(404).json({
                success: false,
                message: 'Блок или секция не найдены'
            });
        }

        const section = block.sections[sectionIndex];

        if (!section.items[itemIndex]) {
            return res.status(404).json({
                success: false,
                message: 'Пункт не найден'
            });
        }

        section.items.splice(itemIndex, 1);

        // ИСПРАВЛЕННАЯ ЛОГИКА ОБНОВЛЕНИЯ ID
        // Определяем префикс на основе блока
        let prefix;
        switch (blockId) {
            case 'A': prefix = 'A'; break;
            case 'B': prefix = 'B'; break;
            case 'C': prefix = 'C'; break;
            default: prefix = 'X';
        }

        // Обновляем ID оставшихся пунктов с правильным префиксом
        section.items.forEach((item, index) => {
            item.id = `${prefix}${index + 1}`;
        });

        fs.writeFileSync('checklists.json', JSON.stringify(checklists, null, 2));

        res.json({
            success: true,
            message: 'Пункт удален'
        });
    } catch (error) {
        console.error('Ошибка удаления пункта:', error);
        res.status(500).json({
            success: false,
            message: 'Ошибка удаления пункта'
        });
    }
});
/// API для получения статистики для графиков
app.get('/api/statistics', (req, res) => {
    try {
        const inspections = loadInspectionResults();
        console.log('📊 Всего проверок в системе:', inspections.length);

        // Если нет проверок - возвращаем пустые данные
        if (inspections.length === 0) {
            return res.json({
                success: true,
                statistics: {
                    topInspectors: [],
                    blockCleanliness: [
                        { block: 'A', cleanliness: 0, inspections: 0 },
                        { block: 'B', cleanliness: 0, inspections: 0 },
                        { block: 'C', cleanliness: 0, inspections: 0 }
                    ],
                    scoreTrend: [],
                    totalStats: {
                        totalInspections: 0,
                        avgScore: 0,
                        issuesFound: 0,
                        activeInspectors: 0
                    }
                }
            });
        }

        // 1. Топ проверяющих по количеству проверок
        const inspectorStats = {};
        inspections.forEach(inspection => {
            const inspectorName = `${inspection.user.firstName} ${inspection.user.lastName}`;
            if (!inspectorStats[inspectorName]) {
                inspectorStats[inspectorName] = {
                    count: 0,
                    totalScore: 0,
                    lastInspection: inspection.timestamp
                };
            }
            inspectorStats[inspectorName].count++;
            inspectorStats[inspectorName].totalScore += inspection.finalScore;
        });

        const topInspectors = Object.entries(inspectorStats)
            .map(([name, stats]) => ({
                name,
                inspections: stats.count,
                avgScore: Math.round((stats.totalScore / stats.count) * 10) / 10, // Округление до 1 знака
                lastInspection: stats.lastInspection
            }))
            .sort((a, b) => b.inspections - a.inspections);

        // 2. Статистика по блокам
        const blockStats = {
            'A': { totalItems: 0, passedItems: 0, inspections: 0 },
            'B': { totalItems: 0, passedItems: 0, inspections: 0 },
            'C': { totalItems: 0, passedItems: 0, inspections: 0 }
        };

        inspections.forEach(inspection => {
            Object.entries(inspection.blocks || {}).forEach(([blockName, items]) => {
                if (blockStats[blockName]) {
                    blockStats[blockName].inspections++;

                    Object.values(items).forEach(item => {
                        // Проверяем разные форматы данных
                        if (typeof item === 'object' && item !== null) {
                            blockStats[blockName].totalItems++;
                            if (item.answer === true) {
                                blockStats[blockName].passedItems++;
                            }
                        } else if (typeof item === 'boolean') {
                            // Старый формат: просто boolean
                            blockStats[blockName].totalItems++;
                            if (item === true) {
                                blockStats[blockName].passedItems++;
                            }
                        }
                    });
                }
            });
        });

        const blockCleanliness = Object.entries(blockStats).map(([blockName, stats]) => ({
            block: blockName,
            cleanliness: stats.totalItems > 0 ? Math.round((stats.passedItems / stats.totalItems) * 100) : 0,
            inspections: stats.inspections
        })).sort((a, b) => b.cleanliness - a.cleanliness);

        // 3. График изменения оценки по времени
        const scoreTrend = inspections
            .map(inspection => ({
                date: new Date(inspection.timestamp).toLocaleDateString('ru-RU'),
                score: inspection.finalScore,
                timestamp: new Date(inspection.timestamp).getTime()
            }))
            .sort((a, b) => a.timestamp - b.timestamp)
            .slice(-20); // Последние 20 проверок

        // 4. Подсчет проблем
        let totalIssues = 0;
        inspections.forEach(inspection => {
            if (inspection.issuesSummary) {
                totalIssues += inspection.issuesSummary.totalIssues || 0;
            } else {
                // Альтернативный подсчет проблем для старых данных
                Object.values(inspection.blocks || {}).forEach(items => {
                    Object.values(items).forEach(item => {
                        if (item === false || (typeof item === 'object' && item.answer === false)) {
                            totalIssues++;
                        }
                    });
                });
            }
        });

        // 5. Общая статистика
        const totalStats = {
            totalInspections: inspections.length,
            avgScore: inspections.length > 0 ?
                Math.round((inspections.reduce((sum, insp) => sum + insp.finalScore, 0) / inspections.length) * 10) / 10 : 0,
            issuesFound: totalIssues,
            activeInspectors: new Set(inspections.map(insp =>
                `${insp.user.firstName} ${insp.user.lastName}`)).size
        };

        console.log('📈 Статистика:', totalStats);

        res.json({
            success: true,
            statistics: {
                topInspectors,
                blockCleanliness,
                scoreTrend,
                totalStats
            }
        });
    } catch (error) {
        console.error('❌ Ошибка получения статистики:', error);
        res.status(500).json({
            success: false,
            message: 'Ошибка получения статистики: ' + error.message
        });
    }
});

// API для редактирования пункта чек-листа
app.put('/api/checklists/:blockId/sections/:sectionIndex/items/:itemIndex', (req, res) => {
    const { blockId, sectionIndex, itemIndex } = req.params;
    const { text } = req.body;

    try {
        const checklists = loadChecklists();
        const block = checklists[blockId];

        if (!block || !block.sections[sectionIndex]) {
            return res.status(404).json({
                success: false,
                message: 'Блок или секция не найдены'
            });
        }

        const section = block.sections[sectionIndex];

        if (!section.items[itemIndex]) {
            return res.status(404).json({
                success: false,
                message: 'Пункт не найден'
            });
        }

        section.items[itemIndex].text = text;
        fs.writeFileSync('checklists.json', JSON.stringify(checklists, null, 2));

        res.json({
            success: true,
            message: 'Пункт обновлен'
        });
    } catch (error) {
        console.error('Ошибка обновления пункта:', error);
        res.status(500).json({
            success: false,
            message: 'Ошибка обновления пункта'
        });
    }
});
const multer = require('multer');

// Настройка multer для загрузки файлов
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, 'photo-problems/');
    },
    filename: function (req, file, cb) {
        // Генерируем уникальное имя файла
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, 'problem-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({
    storage: storage,
    limits: {
        fileSize: 5 * 1024 * 1024 // 5MB лимит
    },
    fileFilter: function (req, file, cb) {
        // Проверяем что это изображение
        if (file.mimetype.startsWith('image/')) {
            cb(null, true);
        } else {
            cb(new Error('Можно загружать только изображения!'), false);
        }
    }
});

// Загрузка фотографии проблемы
app.post('/api/upload-problem-photo', upload.single('photo'), async (req, res) => {
    try {
        const { userId, blockId, itemId, comment, isCritical, inspectionId } = req.body;

        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: 'Файл не загружен'
            });
        }

        // Загружаем существующие отчеты о проблемах
        let problemReports = [];
        try {
            const data = fs.readFileSync('problem_reports.json', 'utf8');
            problemReports = JSON.parse(data);
        } catch (error) {
            // Файл не существует, создадим пустой массив
            problemReports = [];
        }

        // Создаем новый отчет о проблеме
        const problemReport = {
            id: problemReports.length + 1,
            photoId: problemReports.length + 1,
            fileName: req.file.filename,
            filePath: `/photo-problems/${req.file.filename}`,
            userId: userId,
            blockId: blockId,
            itemId: itemId,
            inspectionId: inspectionId,
            comment: comment || '',
            isCritical: isCritical === 'true',
            timestamp: new Date().toISOString(),
            status: 'active' // active, resolved
        };

        // Добавляем в массив и сохраняем
        problemReports.push(problemReport);
        fs.writeFileSync('problem_reports.json', JSON.stringify(problemReports, null, 2));

        res.json({
            success: true,
            message: 'Фотография проблемы сохранена',
            problemReport: problemReport
        });

    } catch (error) {
        console.error('❌ Ошибка загрузки фото:', error);
        res.status(500).json({
            success: false,
            message: 'Ошибка загрузки фотографии'
        });
    }
});

// Получение всех отчетов о проблемах
app.get('/api/problem-reports', (req, res) => {
    try {
        let problemReports = [];
        try {
            const data = fs.readFileSync('problem_reports.json', 'utf8');
            problemReports = JSON.parse(data);
        } catch (error) {
            problemReports = [];
        }

        res.json({
            success: true,
            problemReports: problemReports
        });
    } catch (error) {
        console.error('❌ Ошибка получения отчетов:', error);
        res.status(500).json({
            success: false,
            message: 'Ошибка получения отчетов о проблемах'
        });
    }
});

// Обслуживание статических файлов из папки photo-problems
app.use('/photo-problems', express.static('photo-problems'));

// API для обновления статуса проблемы (решена)
app.put('/api/problem-reports/:problemId/resolve', (req, res) => {
    const { problemId } = req.params;

    try {
        let problemReports = [];
        try {
            const data = fs.readFileSync('problem_reports.json', 'utf8');
            problemReports = JSON.parse(data);
        } catch (error) {
            problemReports = [];
        }

        const problemIndex = problemReports.findIndex(p => p.id == problemId);

        if (problemIndex === -1) {
            return res.status(404).json({
                success: false,
                message: 'Проблема не найдена'
            });
        }

        problemReports[problemIndex].status = 'resolved';
        problemReports[problemIndex].resolvedAt = new Date().toISOString();

        fs.writeFileSync('problem_reports.json', JSON.stringify(problemReports, null, 2));

        res.json({
            success: true,
            message: 'Проблема отмечена как решенная'
        });
    } catch (error) {
        console.error('Ошибка обновления проблемы:', error);
        res.status(500).json({
            success: false,
            message: 'Ошибка обновления статуса проблемы'
        });
    }
});

// API для открытия проблемы снова
app.put('/api/problem-reports/:problemId/reopen', (req, res) => {
    const { problemId } = req.params;

    try {
        let problemReports = [];
        try {
            const data = fs.readFileSync('problem_reports.json', 'utf8');
            problemReports = JSON.parse(data);
        } catch (error) {
            problemReports = [];
        }

        const problemIndex = problemReports.findIndex(p => p.id == problemId);

        if (problemIndex === -1) {
            return res.status(404).json({
                success: false,
                message: 'Проблема не найдена'
            });
        }

        problemReports[problemIndex].status = 'active';
        problemReports[problemIndex].reopenedAt = new Date().toISOString();

        fs.writeFileSync('problem_reports.json', JSON.stringify(problemReports, null, 2));

        res.json({
            success: true,
            message: 'Проблема открыта снова'
        });
    } catch (error) {
        console.error('Ошибка обновления проблемы:', error);
        res.status(500).json({
            success: false,
            message: 'Ошибка обновления статуса проблемы'
        });
    }
});

// API для удаления проблемы
app.delete('/api/problem-reports/:problemId', (req, res) => {
    const { problemId } = req.params;

    try {
        let problemReports = [];
        try {
            const data = fs.readFileSync('problem_reports.json', 'utf8');
            problemReports = JSON.parse(data);
        } catch (error) {
            problemReports = [];
        }

        const problemIndex = problemReports.findIndex(p => p.id == problemId);

        if (problemIndex === -1) {
            return res.status(404).json({
                success: false,
                message: 'Проблема не найдена'
            });
        }

        // Удаляем файл фото
        const problem = problemReports[problemIndex];
        try {
            if (fs.existsSync(`photo-problems/${problem.fileName}`)) {
                fs.unlinkSync(`photo-problems/${problem.fileName}`);
            }
        } catch (fileError) {
            console.error('Ошибка удаления файла:', fileError);
        }

        problemReports.splice(problemIndex, 1);

        fs.writeFileSync('problem_reports.json', JSON.stringify(problemReports, null, 2));

        res.json({
            success: true,
            message: 'Проблема удалена'
        });
    } catch (error) {
        console.error('Ошибка удаления проблемы:', error);
        res.status(500).json({
            success: false,
            message: 'Ошибка удаления проблемы'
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
    console.log('   Иван Иванов / password123 → Проверки → Может отменить');
    console.log('   Петр Петров / test123 → Проверки → Может получить новую проверку');
    console.log('   Сергей Сергеев / 123456 → Админ-панель');
    console.log('='.repeat(50));
    console.log('🆕 Новые функции:');
    console.log('   📸 Обработка фотографий и комментариев');
    console.log('   📊 Статистика проблем в проверках');
    console.log('='.repeat(50));
});