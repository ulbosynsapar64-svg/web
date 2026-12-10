const crypto = require('crypto');
const express = require('express');
const { body, matchedData } = require('express-validator');
const { get, run, insertRow, deleteRow } = require('../database');
const { ready, hashPassword, verifyPassword } = require('../auth-utils');
const { signToken, authenticate, authorize } = require('../middleware/auth');
const { JWT_EXPIRES_IN } = require('../config');
const H = require('../helpers');
const { HttpError, asyncHandler, validate } = H;

const router = express.Router();

// ---------- Brute-force қорғанысы: 1 минутта 10 сәтсіз кіру -> 429 ----------
const fails = new Map();
const recentFails = (ip) => {
    const now = Date.now();
    const arr = (fails.get(ip) || []).filter((t) => now - t < 60 * 1000);
    fails.set(ip, arr);
    return arr;
};

const registrationRules = [
    H.str('name', 2, 100),
    H.email(),
    body('password').isString().withMessage('Пароль мәтін болуы керек').bail()
        .isLength({ min: 8, max: 72 }).withMessage('Пароль: 8–72 таңба болуы керек').bail()
        .custom((v) => Buffer.byteLength(v, 'utf8') <= 72).withMessage('Пароль UTF-8 бойынша 72 байттан аспауы керек'),
    body('role').optional().isIn(['user', 'admin']).withMessage('role мәні user немесе admin болуы керек'),
    body('adminKey').optional().isString(),
];
const loginRules = [H.email(), body('password').notEmpty().withMessage('Парольді енгізіңіз')];
const roleRules = [body('role').isIn(['user', 'admin']).withMessage('role мәні user немесе admin болуы керек')];

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.accessRole });

// POST /auth/register
router.post('/register', registrationRules, validate, asyncHandler(async (req, res) => {
    await ready;
    const d = matchedData(req, { locations: ['body'] });
    const requestedRole = d.role || 'user';

    // Admin рөлін тек құпия әкімшілік кілтпен ғана алуға болады
    if (requestedRole === 'admin') {
        const configured = process.env.ADMIN_REGISTRATION_KEY;
        const supplied = Buffer.from(d.adminKey || '');
        const expected = Buffer.from(configured || '');
        if (!configured || supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) {
            throw new HttpError(403, 'Admin рөлін тек дұрыс adminKey арқылы тағайындауға болады');
        }
    }
    if (await get('SELECT id FROM users WHERE email = ?', [d.email])) throw new HttpError(409, 'Бұл email бұрыннан тіркелген');

    const passwordHash = await hashPassword(d.password); // bcrypt (12 раунд)
    const id = await insertRow('users', { name: d.name, email: d.email, role: 'jobseeker' });
    try {
        await run('UPDATE users SET passwordHash = ?, accessRole = ? WHERE id = ?', [passwordHash, requestedRole, id]);
    } catch (e) {
        await deleteRow('users', id);
        throw e;
    }
    res.status(201).json({ message: 'Тіркелу сәтті аяқталды', user: { id, name: d.name, email: d.email, role: requestedRole } });
}));

// POST /auth/login
router.post('/login', loginRules, validate, asyncHandler(async (req, res) => {
    await ready;
    if (recentFails(req.ip).length >= 10) throw new HttpError(429, 'Тым көп қате әрекет. 1 минуттан кейін қайталаңыз');
    const { email, password } = matchedData(req, { locations: ['body'] });
    const user = await get('SELECT id, name, email, passwordHash, accessRole FROM users WHERE email = ?', [email]);
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
        recentFails(req.ip).push(Date.now());
        throw new HttpError(401, 'Email немесе пароль қате');
    }
    res.json({ token: signToken(user), tokenType: 'Bearer', expiresIn: JWT_EXPIRES_IN, user: publicUser(user) });
}));

// GET /auth/me (және ескі /api/profile атауы)
router.get(['/me', '/profile'], authenticate, (req, res) => res.json({ user: publicUser(req.user) }));

// PATCH /auth/users/:id/role — рөл тағайындау (тек admin)
router.patch('/users/:id/role', authenticate, authorize('admin'), roleRules, validate, asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) throw new HttpError(400, 'id оң бүтін сан болуы керек');
    const target = await get('SELECT id, name, email, accessRole FROM users WHERE id = ?', [id]);
    if (!target) throw new HttpError(404, `Пайдаланушы табылмады (id=${id})`);
    if (target.id === req.user.id) throw new HttpError(409, 'Өз рөліңізді өзгерте алмайсыз');
    const { role } = matchedData(req, { locations: ['body'] });
    await run('UPDATE users SET accessRole = ? WHERE id = ?', [role, id]);
    res.json({ message: 'Рөл жаңартылды', user: publicUser({ ...target, accessRole: role }) });
}));

module.exports = router;
