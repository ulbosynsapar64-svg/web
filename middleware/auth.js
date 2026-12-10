const jwt = require('jsonwebtoken');
const { get } = require('../database');
const { HttpError, asyncHandler } = require('../helpers');
const { JWT_SECRET, JWT_EXPIRES_IN } = require('../config');

// Токен қалыптастыру: sub = пайдаланушы id, role = admin | user
function signToken(user) {
    return jwt.sign({ role: user.accessRole }, JWT_SECRET, {
        algorithm: 'HS256',
        subject: String(user.id),
        expiresIn: JWT_EXPIRES_IN,
    });
}

// 401: токен жоқ / жарамсыз / мерзімі өткен
const authenticate = asyncHandler(async (req, res, next) => {
    const match = /^Bearer\s+(.+)$/i.exec(req.get('authorization') || '');
    if (!match) throw new HttpError(401, 'Authorization: Bearer <token> тақырыбы қажет');

    let claims;
    try {
        claims = jwt.verify(match[1], JWT_SECRET, { algorithms: ['HS256'] });
    } catch (e) {
        throw new HttpError(401, e.name === 'TokenExpiredError' ? 'Токен мерзімі өткен' : 'JWT жарамсыз');
    }

    // Рөл токеннен емес, дерекқордан алынады: рөл өзгерсе, ескі токен күшін жояды.
    const user = await get('SELECT id, name, email, role, accessRole FROM users WHERE id = ?', [Number(claims.sub)]);
    if (!user || user.accessRole !== claims.role) throw new HttpError(401, 'Токен пайдаланушысы жарамсыз');
    req.user = user;
    next();
});

// 403: рөл рұқсат етілгендер тізімінде жоқ
const authorize = (...roles) => (req, res, next) => {
    if (!req.user || !roles.includes(req.user.accessRole)) {
        return next(new HttpError(403, `Қолжетімділік жоқ: қажетті рөл — ${roles.join(' / ')}`));
    }
    next();
};

const isAdmin = (user) => user && user.accessRole === 'admin';

// Оқу үшін ашық, жазу үшін тек admin (лабораториялық /lab7 маршруттары үшін)
const protectWrites = (req, res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD') return next();
    authenticate(req, res, (err) => (err ? next(err) : authorize('admin')(req, res, next)));
};

module.exports = { signToken, authenticate, authorize, isAdmin, protectWrites };
