require('dotenv').config();
const express = require('express');
const swaggerUi = require('swagger-ui-express');
const session = require('express-session');
const { matchedData, query } = require('express-validator');
const { run, all, get, mustFind, insertRow, updateRow, deleteRow, VAC, APP } = require('./database');
const H = require('./helpers');
const openapi = require('./docs/openapi');
const { ensureAdmin } = require('./auth-utils');
const { protectWrites } = require('./middleware/auth');
const { HttpError, asyncHandler, validate, notFound, errorHandler } = H;

const app = express();
app.set('trust proxy', 1); // Render/Railway proxy артында дұрыс req.ip алу үшін
const PORT = process.env.PORT || 3000;
const form = (req) => matchedData(req, { locations: ['body'] });


const MSG = {
    created: '✅ Сәтті сақталды', updated: '✅ Өзгерістер сақталды', deleted: '🗑️ Жазба өшірілді',
    status: '🔄 Өтініш статусы өзгертілді', applied: '📩 Өтініш жіберілді',
};
const TYPE_LABEL = { 'full-time': 'Толық жұмыс күні', 'part-time': 'Жарты күн', remote: 'Қашықтан', internship: 'Тағылымдама' };
const STATUS_CLASS = { 'Қаралуда': 'warning text-dark', 'Қабылданды': 'success', 'Бас тартылды': 'danger' };

app.use((req, res, next) => {
    res.locals.msg = MSG[req.query.msg] || null;
    res.locals.fmt = (n) => (n === null || n === undefined || n === '' ? '—' : Number(n).toLocaleString('ru-RU'));
    res.locals.TYPE_LABEL = TYPE_LABEL;
    res.locals.TYPES = H.TYPES;
    res.locals.STATUSES = H.STATUSES;
    res.locals.STATUS_CLASS = STATUS_CLASS;
    res.locals.active = '';
    next();
});
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.set('view engine', 'ejs');

app.use((req, res, next) => {
    const t = Date.now();
    res.on('finish', () => console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - t}ms`));
    next();
});

// ---------- Сессия және кіру тексерісі ----------
app.use(session({
    secret: process.env.SESSION_SECRET || 'jobspace-dev-secret',
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', maxAge: 8 * 60 * 60 * 1000 },
}));
app.use((req, res, next) => {
    res.locals.user = req.session.user || null;
    const open = ['/login', '/register', '/logout'];
    // REST API (JWT), Swagger және health — сессиясыз ашық; қорғау JWT middleware-інде
    const apiPrefixes = ['/api/', '/auth/', '/api-docs'];
    if (req.session.user || apiPrefixes.some((p) => req.path.startsWith(p)) || open.includes(req.path)) return next();
    res.redirect('/login');
});
app.use(require('./routes/auth'));

// ---------- Swagger / OpenAPI құжаттамасы ----------
app.get('/api-docs.json', (req, res) => res.json(openapi));
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openapi, {
    customSiteTitle: 'JobSpace API құжаттамасы',
    swaggerOptions: { persistAuthorization: true },
}));

// ---------- JWT аутентификациясы: /auth/* (ескі /api/* атаулары үйлесімділік үшін сақталды) ----------
const authApi = require('./routes/auth-api');
app.use('/auth', authApi);
app.use('/api', authApi);
app.use('/api', require('./routes/api-auth'));

// ---------- REST API (JSON/XML) ----------
app.use('/api/v1/lab7', protectWrites, require('./routes/lab7')); // жазу тек admin
app.use('/api/v1/lab8', require('./routes/lab8'));
app.use('/api/v1', require('./routes/external'));
app.use('/api/v1', require('./routes/api'));

// ---------- Көмекшілер ----------
// :id бар барлық беттік маршрутта id-ді тексереміз (Express 4 және 5 үшін)
app.param('id', (req, res, next, value) => {
    if (!/^[1-9]\d*$/.test(value)) return next(new HttpError(404, `Бет табылмады (id="${value}" жарамсыз)`));
    req.params.id = Number(value);
    next();
});
const companiesList = () => all('SELECT id, name FROM companies ORDER BY name');
const safeBack = (b) => (/^\/(applications|vacancies\/\d+)$/.test(b) ? b : '/applications');
async function userFor(name, email, role, phone, city) {
    const u = await get('SELECT id FROM users WHERE email = ?', [email]);
    if (u) return u.id;
    return insertRow('users', { name, email, role, phone, city });
}


app.get('/', asyncHandler(async (req, res) => {
    const stats = await get(`SELECT (SELECT COUNT(*) FROM vacancies) AS vacancies, (SELECT COUNT(*) FROM companies) AS companies,
        (SELECT COUNT(*) FROM resumes) AS resumes, (SELECT COUNT(*) FROM applications) AS applications`);
    res.render('index', { stats, latest: await all(`${VAC} ORDER BY v.id DESC LIMIT 6`) });
}));

// ---------- 2. Вакансиялар ----------
app.get('/vacancies', H.vacancyFilterRules, validate, asyncHandler(async (req, res) => {
    const { clause, params } = H.vacancyFilter(req.query);
    res.render('vacancies', {
        vacancies: await all(`${VAC}${clause} ORDER BY v.id DESC`, params),
        companies: await companiesList(),
        f: req.query,
    });
}));

const blankVacancy = { title: '', description: '', salary: '', city: '', employmentType: 'full-time', experienceRequired: 0, category: '', status: 'open', companyId: '' };

app.get('/vacancies/new', asyncHandler(async (req, res) => {
    res.render('vacancy_form', {
        v: { ...blankVacancy, companyId: req.query.companyId || '' },
        companies: await companiesList(), action: '/vacancies', heading: '📢 Жаңа вакансия жариялау',
    });
}));

app.post('/vacancies', H.vacancyRules, validate, asyncHandler(async (req, res) => {
    const id = await insertRow('vacancies', form(req));
    res.redirect(`/vacancies/${id}?msg=created`);
}));

app.get('/vacancies/:id', asyncHandler(async (req, res) => {
    const v = await get(`${VAC} WHERE v.id = ?`, [req.params.id]);
    if (!v) throw new HttpError(404, `Вакансия табылмады (id=${req.params.id})`);
    const resumes = await all('SELECT r.id, r.position, r.experienceYears, u.name FROM resumes r JOIN users u ON u.id = r.userId ORDER BY r.id DESC');
    const applications = await all(`${APP} WHERE a.vacancyId = ? ORDER BY a.id DESC`, [v.id]);
    res.render('vacancy', { v, resumes, applications });
}));

app.get('/vacancies/:id/edit', asyncHandler(async (req, res) => {
    const v = await mustFind('vacancies', req.params.id, 'Вакансия');
    res.render('vacancy_form', { v, companies: await companiesList(), action: `/vacancies/${v.id}/edit`, heading: '✏️ Вакансияны өңдеу' });
}));

app.post('/vacancies/:id/edit', H.vacancyRules, validate, asyncHandler(async (req, res) => {
    await mustFind('vacancies', req.params.id, 'Вакансия');
    await updateRow('vacancies', req.params.id, form(req));
    res.redirect(`/vacancies/${req.params.id}?msg=updated`);
}));

app.post('/vacancies/:id/delete', asyncHandler(async (req, res) => {
    await mustFind('vacancies', req.params.id, 'Вакансия');
    await deleteRow('vacancies', req.params.id);
    res.redirect('/vacancies?msg=deleted');
}));

// ---------- 3. Компаниялар ----------
app.get('/companies', asyncHandler(async (req, res) => {
    const companies = await all(`SELECT c.*, u.name AS ownerName,
        (SELECT COUNT(*) FROM vacancies v WHERE v.companyId = c.id) AS vacancyCount
        FROM companies c JOIN users u ON u.id = c.userId ORDER BY c.id DESC`);
    res.render('companies', { companies });
}));

const companyPageRules = [...H.companyBase, H.str('ownerName', 2, 100), H.email('ownerEmail'), H.optStr('ownerPhone', 20)];
app.post('/companies', companyPageRules, validate, asyncHandler(async (req, res) => {
    const d = form(req);
    d.userId = await userFor(d.ownerName, d.ownerEmail, 'employer', d.ownerPhone, d.city);
    await insertRow('companies', d);
    res.redirect('/companies?msg=created');
}));

app.post('/companies/:id/delete', asyncHandler(async (req, res) => {
    await mustFind('companies', req.params.id, 'Компания');
    await deleteRow('companies', req.params.id);
    res.redirect('/companies?msg=deleted');
}));

// ---------- 4. Резюме ----------
app.get('/resumes', asyncHandler(async (req, res) => {
    const resumes = await all(`SELECT r.*, u.name AS ownerName, u.email AS ownerEmail
        FROM resumes r JOIN users u ON u.id = r.userId ORDER BY r.id DESC`);
    res.render('resumes', { resumes });
}));

const resumePageRules = [...H.resumeBase, H.str('fullName', 2, 100), H.email('email'), H.optStr('phone', 20)];
app.post('/resumes', resumePageRules, validate, asyncHandler(async (req, res) => {
    const d = form(req);
    d.userId = await userFor(d.fullName, d.email, 'jobseeker', d.phone, d.city);
    await insertRow('resumes', d);
    res.redirect('/resumes?msg=created');
}));

app.post('/resumes/:id/delete', asyncHandler(async (req, res) => {
    await mustFind('resumes', req.params.id, 'Резюме');
    await deleteRow('resumes', req.params.id);
    res.redirect('/resumes?msg=deleted');
}));

// ---------- 5. Өтініштер ----------
app.get('/applications', [query('status').optional({ values: 'falsy' }).isIn(H.STATUSES).withMessage('Қате статус')], validate,
    asyncHandler(async (req, res) => {
        const st = req.query.status;
        const applications = await all(`${APP}${st ? ' WHERE a.status = ?' : ''} ORDER BY a.id DESC`, st ? [st] : []);
        const counts = await all('SELECT status, COUNT(*) AS n FROM applications GROUP BY status');
        const countOf = Object.fromEntries(counts.map((c) => [c.status, c.n]));
        res.render('applications', { applications, st: st || '', countOf, total: counts.reduce((s, c) => s + c.n, 0) });
    }));

app.post('/applications', H.applicationRules, validate, asyncHandler(async (req, res) => {
    const d = form(req);
    await insertRow('applications', d);
    res.redirect(`/vacancies/${d.vacancyId}?msg=applied`);
}));

app.post('/applications/:id/status', H.statusRules, validate, asyncHandler(async (req, res) => {
    await mustFind('applications', req.params.id, 'Өтініш');
    await run('UPDATE applications SET status = ? WHERE id = ?', [form(req).status, req.params.id]);
    res.redirect(`${safeBack(req.body?.back)}?msg=status`);
}));

app.post('/applications/:id/delete', asyncHandler(async (req, res) => {
    await mustFind('applications', req.params.id, 'Өтініш');
    await deleteRow('applications', req.params.id);
    res.redirect(`${safeBack(req.body?.back)}?msg=deleted`);
}));

app.use(notFound);
app.use(errorHandler);

module.exports = app;

if (require.main === module) {
    ensureAdmin()
        .catch((e) => console.error('Admin аккаунтын дайындау қатесі:', e.message))
        .finally(() => app.listen(PORT, () => console.log(`Сервер жұмыс істеуде: http://localhost:${PORT}  |  Swagger: /api-docs`)));
}
