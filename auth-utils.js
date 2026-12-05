const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { all, run } = require('./database');

// Ескі SQLite файлдарына аутентификация бағандарын қосу.
const ready = (async () => {
    const cols = await all('PRAGMA table_info(users)');
    const names = new Set(cols.map((c) => c.name));
    if (!names.has('passwordHash')) await run('ALTER TABLE users ADD COLUMN passwordHash TEXT');
    if (!names.has('apiRole')) {
        await run("ALTER TABLE users ADD COLUMN apiRole TEXT NOT NULL DEFAULT 'customer' CHECK (apiRole IN ('admin','customer'))");
    }
})();

const hashPassword = (password) => bcrypt.hash(password, 12);
async function verifyPassword(password, stored) {
    if (!stored) return false;
    if (stored.startsWith('$2')) return bcrypt.compare(password, stored);
    // Бұрынғы веб-нұсқада сақталған scrypt хэштерімен үйлесімділік.
    const [salt, hex] = stored.split(':');
    if (!salt || !hex || !/^[\da-f]+$/i.test(hex) || hex.length % 2) return false;
    const expected = Buffer.from(hex, 'hex');
    const actual = crypto.scryptSync(password, salt, expected.length);
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

module.exports = { ready, hashPassword, verifyPassword };
