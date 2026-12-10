const express = require('express');
const { matchedData } = require('express-validator');
const { get, run, insertRow } = require('../database');
const H = require('../helpers');
const { HttpError, asyncHandler, validate } = H;
const requireJwt = require('../middleware/auth').authenticate;

const router = express.Router();

// ---------- 503 Service Unavailable: техникалық жұмыстар режимі ----------
// Қосу: MAINTENANCE=1 node server.js
router.use((req, res, next) => {
    if (process.env.MAINTENANCE === '1') {
        return next(new HttpError(503, 'Сервер техникалық жұмыстарға байланысты уақытша қолжетімсіз'));
    }
    next();
});

// Қорғалған әрекеттер Bearer JWT токенін requireJwt middleware-імен тексереді.
const requireAuth = requireJwt;

// ---------- 403 Forbidden: рөл сәйкес емес ----------
const requireRole = (role) => (req, res, next) => {
    if (req.user.role !== role) {
        return next(new HttpError(403, `Бұл әрекет тек "${role}" рөліне рұқсат етілген`));
    }
    next();
};

// ---------- 429 Too Many Requests: жиілікті шектеу ----------
const hits = new Map();
const rateLimit = (max, windowMs) => (req, res, next) => {
    const key = String(req.user ? req.user.id : req.ip);
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= max) {
        const wait = Math.ceil((windowMs - (now - recent[0])) / 1000);
        res.set('Retry-After', String(wait));
        return next(new HttpError(429, `Сұраныс тым жиі. ${wait} секундтан кейін қайталаңыз`));
    }
    recent.push(now);
    hits.set(key, recent);
    next();
};

// ---------- Қателер кестесі (есеп үшін ыңғайлы) ----------
router.get('/errors', (req, res) => {
    res.json([
        { code: 400, name: 'Bad Request', when: 'Валидация қатесі, мысалы salary теріс сан' },
        { code: 401, name: 'Unauthorized', when: 'Authorization тақырыбында JWT жоқ немесе қате' },
        { code: 403, name: 'Forbidden', when: 'Рөл сәйкес емес / басқа адамның деректері' },
        { code: 404, name: 'Not Found', when: 'Вакансия, резюме немесе өтініш табылмады' },
        { code: 409, name: 'Conflict', when: 'Қайталанған өтініш немесе вакансия жабық' },
        { code: 422, name: 'Unprocessable Content', when: 'Резюме тәжірибесі вакансия талабынан аз' },
        { code: 429, name: 'Too Many Requests', when: 'Минутына 3-тен көп өтініш жіберу' },
        { code: 500, name: 'Internal Server Error', when: 'GET /api/v1/lab8/crash' },
        { code: 503, name: 'Service Unavailable', when: 'MAINTENANCE=1 немесе дерекқор істемей тұр (/health)' },
    ]);
});

// ---------- 503: сервер мен ДҚ күйін тексеру ----------
router.get('/health', asyncHandler(async (req, res) => {
    try {
        await get('SELECT 1 AS ok');
        res.json({ status: 'ok', db: 'connected' });
    } catch (e) {
        throw new HttpError(503, 'Деректер қоры қолжетімсіз');
    }
}));

// ---------- 500: әдейі қате (тест үшін) ----------
router.get('/crash', () => {
    throw new Error('Күтпеген қате');
});

// ---------- Вакансия жариялау: 400 + 401 + 403 + 404 ----------
router.post('/vacancies', requireAuth, requireRole('employer'), H.vacancyRules, validate,
    asyncHandler(async (req, res) => {
        const d = matchedData(req, { locations: ['body'] });
        const company = await get('SELECT * FROM companies WHERE id = ?', [d.companyId]);
        if (!company) throw new HttpError(404, `Компания табылмады (id=${d.companyId})`);
        if (company.userId !== req.user.id) {
            throw new HttpError(403, 'Тек өз компанияңыздың атынан вакансия жариялай аласыз');
        }
        const id = await insertRow('vacancies', d);
        res.status(201).json({ id, ...d });
    }));

// ---------- Өтініш жіберу: 400, 401, 403, 404, 409, 422, 429 ----------
router.post('/applications', requireAuth, requireRole('jobseeker'), rateLimitApply(), H.applicationRules, validate,
    asyncHandler(async (req, res) => {
        const d = matchedData(req, { locations: ['body'] });

        const vacancy = await get('SELECT * FROM vacancies WHERE id = ?', [d.vacancyId]);
        if (!vacancy) throw new HttpError(404, `Вакансия табылмады (id=${d.vacancyId})`);
        const resume = await get('SELECT * FROM resumes WHERE id = ?', [d.resumeId]);
        if (!resume) throw new HttpError(404, `Резюме табылмады (id=${d.resumeId})`);

        if (resume.userId !== req.user.id) {
            throw new HttpError(403, 'Тек өз резюмеңізбен өтініш жібере аласыз');
        }
        if (vacancy.status !== 'open') {
            throw new HttpError(409, 'Бұл вакансия жабық — өтініш қабылданбайды');
        }
        if (resume.experienceYears < vacancy.experienceRequired) {
            throw new HttpError(422, `Жұмыс тәжірибесі жеткіліксіз: талап ${vacancy.experienceRequired} жыл, сізде ${resume.experienceYears} жыл`);
        }
        // Қайталанған өтініш: UNIQUE шектеуі SQLITE_CONSTRAINT -> 409 болып қайтады
        const id = await insertRow('applications', d);
        res.status(201).json({ id, ...d, status: 'Қаралуда' });
    }));

function rateLimitApply() {
    return rateLimit(3, 60 * 1000); // минутына 3 өтініш
}

// ---------- Өтініш статусын өзгерту: 400, 401, 403, 404 ----------
router.patch('/applications/:id/status', requireAuth, requireRole('employer'), H.statusRules, validate,
    asyncHandler(async (req, res) => {
        const row = await get(`SELECT a.id, c.userId AS ownerId FROM applications a
            JOIN vacancies v ON v.id = a.vacancyId
            JOIN companies c ON c.id = v.companyId WHERE a.id = ?`, [req.params.id]);
        if (!row) throw new HttpError(404, `Өтініш табылмады (id=${req.params.id})`);
        if (row.ownerId !== req.user.id) {
            throw new HttpError(403, 'Бұл өтініш сіздің компанияңыздың вакансиясына жатпайды');
        }
        const { status } = matchedData(req, { locations: ['body'] });
        await run('UPDATE applications SET status = ? WHERE id = ?', [status, row.id]);
        res.json({ id: row.id, status });
    }));

module.exports = router;
