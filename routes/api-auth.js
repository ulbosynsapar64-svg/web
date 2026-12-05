const crypto = require('crypto');
const express = require('express');
const { body, validationResult, matchedData } = require('express-validator');
const { all, get, run, insertRow, updateRow, deleteRow, VAC } = require('../database');
const { ready, hashPassword, verifyPassword } = require('../auth-utils');
const H = require('../helpers');
const { HttpError, asyncHandler, validate } = H;

const router = express.Router();
const TOKEN_TTL_SECONDS = 60 * 60;
// JWT_SECRET орнатылса, токендер сервер қайта қосылғаннан кейін де жарамды болады.
const JWT_SECRET = process.env.JWT_SECRET || process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

function signToken(user) {
    const now = Math.floor(Date.now() / 1000);
    const head = encode({ alg: 'HS256', typ: 'JWT' });
    const payload = encode({ sub: String(user.id), role: user.apiRole, iat: now, exp: now + TOKEN_TTL_SECONDS });
    const content = `${head}.${payload}`;
    const signature = crypto.createHmac('sha256', JWT_SECRET).update(content).digest('base64url');
    return `${content}.${signature}`;
}

function verifyToken(token) {
    const parts = token.split('.');
    if (parts.length !== 3) throw new Error('JWT пішімі қате');
    const [head, payload, signature] = parts;
    const header = JSON.parse(Buffer.from(head, 'base64url').toString('utf8'));
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (header.alg !== 'HS256' || header.typ !== 'JWT') throw new Error('JWT алгоритмі қате');
    const expected = crypto.createHmac('sha256', JWT_SECRET).update(`${head}.${payload}`).digest();
    const received = Buffer.from(signature, 'base64url');
    if (received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) throw new Error('JWT қолтаңбасы қате');
    if (!claims.sub || !Number.isInteger(claims.exp) || claims.exp <= Math.floor(Date.now() / 1000)) throw new Error('JWT мерзімі өткен');
    return claims;
}

const requireAuth = asyncHandler(async (req, res, next) => {
    const match = /^Bearer\s+(.+)$/i.exec(req.get('authorization') || '');
    if (!match) throw new HttpError(401, 'Authorization: Bearer <token> тақырыбы қажет');
    let claims;
    try { claims = verifyToken(match[1]); }
    catch { throw new HttpError(401, 'JWT жарамсыз немесе мерзімі өткен'); }
    const user = await get('SELECT id, name, email, role, apiRole FROM users WHERE id = ?', [Number(claims.sub)]);
    if (!user || user.apiRole !== claims.role) throw new HttpError(401, 'Токен пайдаланушысы жарамсыз');
    req.user = user;
    next();
});

const requireAdmin = (req, res, next) => {
    if (req.user.apiRole !== 'admin') return next(new HttpError(403, 'Бұл әрекет тек admin рөліне рұқсат етілген'));
    next();
};

const registrationRules = [
    H.str('name', 2, 100),
    H.email(),
    body('password').isString().withMessage('Пароль мәтін болуы керек').bail()
        .isLength({ min: 8, max: 72 }).withMessage('Пароль: 8–72 таңба болуы керек').bail()
        .custom((value) => Buffer.byteLength(value, 'utf8') <= 72).withMessage('Пароль UTF-8 бойынша 72 байттан аспауы керек'),
    body('role').optional().isIn(['customer', 'admin']).withMessage('role мәні customer немесе admin болуы керек'),
    body('adminKey').optional().isString(),
];
const loginRules = [H.email(), body('password').notEmpty().withMessage('Парольді енгізіңіз')];

router.post('/register', registrationRules, validate, asyncHandler(async (req, res) => {
    await ready;
    const d = matchedData(req, { locations: ['body'] });
    const requestedRole = d.role || 'customer';
    if (requestedRole === 'admin') {
        const configuredKey = process.env.ADMIN_REGISTRATION_KEY;
        const supplied = Buffer.from(d.adminKey || '');
        const expected = Buffer.from(configuredKey || '');
        if (!configuredKey || supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) {
            throw new HttpError(403, 'Admin рөлін тек сенімді әкімшілік кілтпен тағайындауға болады');
        }
    }
    const existing = await get('SELECT id FROM users WHERE email = ?', [d.email]);
    if (existing) throw new HttpError(409, 'Бұл email бұрыннан тіркелген');

    const passwordHash = await hashPassword(d.password);
    const id = await insertRow('users', { name: d.name, email: d.email, role: 'jobseeker' });
    try {
        await run('UPDATE users SET passwordHash = ?, apiRole = ? WHERE id = ?', [passwordHash, requestedRole, id]);
    } catch (error) {
        await deleteRow('users', id);
        throw error;
    }
    res.status(201).json({ message: 'Тіркелу сәтті аяқталды', user: { id, name: d.name, email: d.email, role: requestedRole } });
}));

router.post('/login', loginRules, validate, asyncHandler(async (req, res) => {
    await ready;
    const { email, password } = matchedData(req, { locations: ['body'] });
    const user = await get('SELECT id, name, email, passwordHash, apiRole FROM users WHERE email = ?', [email]);
    if (!user || !(await verifyPassword(password, user.passwordHash))) throw new HttpError(401, 'Email немесе пароль қате');
    const token = signToken(user);
    res.json({ token, tokenType: 'Bearer', expiresIn: TOKEN_TTL_SECONDS, user: { id: user.id, name: user.name, email: user.email, role: user.apiRole } });
}));

router.get('/profile', requireAuth, (req, res) => {
    res.json({ user: { id: req.user.id, name: req.user.name, email: req.user.email, role: req.user.apiRole } });
});

// Оқу тапсырмасындағы жалпы resource осы job portal-да вакансияға сәйкес келеді.
router.get('/resource', asyncHandler(async (req, res) => res.json(await all(`${VAC} ORDER BY v.id DESC`))));
router.get('/resource/:id', asyncHandler(async (req, res) => {
    const row = await get(`${VAC} WHERE v.id = ?`, [req.params.id]);
    if (!row) throw new HttpError(404, `Вакансия табылмады (id=${req.params.id})`);
    res.json(row);
}));
router.post('/resource', requireAuth, requireAdmin, H.vacancyRules, validate, asyncHandler(async (req, res) => {
    const d = matchedData(req, { locations: ['body'] });
    const id = await insertRow('vacancies', d);
    res.status(201).json(await get(`${VAC} WHERE v.id = ?`, [id]));
}));
router.put('/resource/:id', requireAuth, requireAdmin, H.vacancyRules, validate, asyncHandler(async (req, res) => {
    const current = await get('SELECT id FROM vacancies WHERE id = ?', [req.params.id]);
    if (!current) throw new HttpError(404, `Вакансия табылмады (id=${req.params.id})`);
    await updateRow('vacancies', req.params.id, matchedData(req, { locations: ['body'] }));
    res.json(await get(`${VAC} WHERE v.id = ?`, [req.params.id]));
}));
router.delete('/resource/:id', requireAuth, requireAdmin, asyncHandler(async (req, res) => {
    const current = await get('SELECT id FROM vacancies WHERE id = ?', [req.params.id]);
    if (!current) throw new HttpError(404, `Вакансия табылмады (id=${req.params.id})`);
    await deleteRow('vacancies', req.params.id);
    res.status(204).end();
}));

router.requireJwt = requireAuth;
module.exports = router;
