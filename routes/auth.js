const express = require('express');
const { body, validationResult, matchedData } = require('express-validator');
const { all, get, run, insertRow, deleteRow } = require('../database');
const H = require('../helpers');
const { asyncHandler } = H;
const { ready, hashPassword, verifyPassword } = require('../auth-utils');

const router = express.Router();
const opt = { values: 'falsy' };
const whenEmployer = () => body('role').equals('employer');

// ---------- Қате пароль енгізуді шектеу: 1 минутта 5 қате -> 429 ----------
const fails = new Map();
const recentFails = (ip) => {
    const now = Date.now();
    const arr = (fails.get(ip) || []).filter((t) => now - t < 60 * 1000);
    fails.set(ip, arr);
    return arr;
};
const addFail = (ip) => recentFails(ip).push(Date.now());

// ---------- Валидация ----------
const loginRules = [
    H.email(),
    body('password').notEmpty().withMessage('Парольді енгізіңіз'),
];
const registerRules = [
    H.str('name', 2, 100),
    H.email(),
    body('role').isIn(['employer', 'jobseeker']).withMessage('Рөлді таңдаңыз: компания немесе клиент'),
    H.optStr('phone', 20),
    H.optStr('city', 60),
    body('password').isLength({ min: 6, max: 72 }).withMessage('Пароль: 6–72 таңба болуы керек'),
    body('password2').custom((v, { req }) => v === req.body.password).withMessage('Парольдер сәйкес емес'),
    body('companyName').if(whenEmployer()).trim().isLength({ min: 2, max: 100 })
        .withMessage('Компания атауы: 2–100 таңба болуы керек'),
    body('companyDescription').if(whenEmployer()).trim().isLength({ min: 1, max: 1000 })
        .withMessage('Компания сипаттамасы: 1–1000 таңба болуы керек'),
    body('industry').optional(opt).trim().isLength({ max: 60 }).withMessage('Сала: ең көбі 60 таңба'),
    body('website').optional(opt).trim().isURL().withMessage('Сайт: дұрыс URL болуы керек (мысалы https://company.kz)'),
];

// ---------- Архив (email жасырылған) ----------
const maskEmail = (e) => {
    const [name, domain] = String(e).split('@');
    return `${name.slice(0, 2)}***@${domain}`;
};

async function renderAuth(req, res, extra = {}) {
    await ready;
    const rows = await all(
        `SELECT u.id, u.name, u.email, u.role, u.city, u.createdAt, c.name AS companyName
         FROM users u LEFT JOIN companies c ON c.userId = u.id
         ORDER BY u.id DESC LIMIT 50`);
    const counts = await get(
        `SELECT COUNT(*) AS total,
                COALESCE(SUM(role = 'employer'), 0) AS employers,
                COALESCE(SUM(role = 'jobseeker'), 0) AS jobseekers
         FROM users`);
    res.status(extra.status || 200).render('login', {
        tab: extra.tab || 'login',
        errors: extra.errors || [],
        values: extra.values || { role: 'jobseeker' },
        notice: extra.notice || '',
        accounts: rows.map((r) => ({ ...r, email: maskEmail(r.email) })),
        counts,
        okId: Number(req.query.ok) || 0,
    });
}

// ---------- Маршруттар ----------
router.get('/login', asyncHandler(async (req, res) => {
    if (req.session.user) return res.redirect('/');
    const notice = req.query.ok ? 'Тіркелу сәтті аяқталды! Енді email мен парольді енгізіп кіріңіз.' : '';
    await renderAuth(req, res, { notice });
}));

router.post('/login', loginRules, asyncHandler(async (req, res) => {
    await ready;
    const values = { email: (req.body && req.body.email) || '' };
    if (recentFails(req.ip).length >= 5) {
        return renderAuth(req, res, { status: 429, values, errors: ['Тым көп қате әрекет. 1 минуттан кейін қайталаңыз'] });
    }
    const result = validationResult(req);
    if (!result.isEmpty()) {
        return renderAuth(req, res, { status: 400, values, errors: result.array().map((e) => e.msg) });
    }

    const { email, password } = matchedData(req, { locations: ['body'] });
    const user = await get('SELECT * FROM users WHERE email = ?', [email]);
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
        addFail(req.ip);
        return renderAuth(req, res, { status: 401, values, errors: ['Email немесе пароль қате'] });
    }

    await new Promise((ok, no) => req.session.regenerate((e) => (e ? no(e) : ok())));
    req.session.user = { id: user.id, name: user.name, email: user.email, role: user.role };
    await new Promise((ok, no) => req.session.save((e) => (e ? no(e) : ok())));
    res.redirect('/');
}));

router.post('/register', registerRules, asyncHandler(async (req, res) => {
    await ready;
    const values = { ...(req.body || {}), password: '', password2: '' };
    const result = validationResult(req);
    if (!result.isEmpty()) {
        return renderAuth(req, res, { status: 400, tab: 'register', values, errors: result.array().map((e) => e.msg) });
    }

    const d = matchedData(req, { locations: ['body'] });
    const exists = await get('SELECT id FROM users WHERE email = ?', [d.email]);
    if (exists) {
        return renderAuth(req, res, { status: 409, tab: 'register', values, errors: ['Бұл email бұрыннан тіркелген'] });
    }

    const userId = await insertRow('users', { name: d.name, email: d.email, role: d.role, phone: d.phone, city: d.city });
    await run('UPDATE users SET passwordHash = ? WHERE id = ?', [await hashPassword(d.password), userId]);

    if (d.role === 'employer') {
        try {
            await insertRow('companies', {
                name: d.companyName,
                description: d.companyDescription,
                industry: d.industry,
                city: d.city,
                website: d.website,
                userId,
            });
        } catch (e) {
            await deleteRow('users', userId); // компания жазылмаса, аккаунтты да қалдырмаймыз
            throw e;
        }
    }
    res.redirect(`/login?ok=${userId}`);
}));

router.get('/logout', (req, res) => {
    req.session.destroy(() => res.redirect('/login'));
});

module.exports = router;
