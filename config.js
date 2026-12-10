const crypto = require('crypto');

const isProduction = process.env.NODE_ENV === 'production';

// JWT қолтаңбасына арналған құпия кілт.
// Production-да міндетті түрде Environment Variable арқылы берілуі тиіс.
let JWT_SECRET = process.env.JWT_SECRET || process.env.SESSION_SECRET;
if (!JWT_SECRET) {
    if (isProduction) {
        throw new Error('JWT_SECRET орта айнымалысы орнатылмаған (production режимінде міндетті)');
    }
    JWT_SECRET = crypto.randomBytes(32).toString('hex');
    console.warn('⚠️  JWT_SECRET берілмеген: уақытша кездейсоқ кілт жасалды (сервер қайта қосылса, токендер жарамсыз болады).');
}

module.exports = {
    isProduction,
    JWT_SECRET,
    JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '1h',
    ROLES: ['admin', 'user'],
};
