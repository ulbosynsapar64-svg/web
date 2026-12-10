const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { all, get, run, insertRow } = require('./database');

// Ескі SQLite файлдарына аутентификация бағандарын қосу (миграция).
const ready = (async () => {
    const cols = await all('PRAGMA table_info(users)');
    const names = new Set(cols.map((c) => c.name));
    if (!names.has('passwordHash')) await run('ALTER TABLE users ADD COLUMN passwordHash TEXT');
    if (!names.has('accessRole')) {
        await run("ALTER TABLE users ADD COLUMN accessRole TEXT NOT NULL DEFAULT 'user' CHECK (accessRole IN ('admin','user'))");
        // Алдыңғы нұсқадағы apiRole бағанынан рөлдерді көшіру
        if (names.has('apiRole')) await run("UPDATE users SET accessRole = 'admin' WHERE apiRole = 'admin'");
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

// ADMIN_EMAIL + ADMIN_PASSWORD берілсе, бірінші admin аккаунтын автоматты жасайды (deployment үшін ыңғайлы).
async function ensureAdmin() {
    await ready;
    const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
    if (!ADMIN_EMAIL || !ADMIN_PASSWORD) return;
    const email = ADMIN_EMAIL.trim().toLowerCase();
    const existing = await get('SELECT id FROM users WHERE email = ?', [email]);
    const passwordHash = await hashPassword(ADMIN_PASSWORD);
    if (existing) {
        await run("UPDATE users SET accessRole = 'admin', passwordHash = ? WHERE id = ?", [passwordHash, existing.id]);
    } else {
        const id = await insertRow('users', { name: 'Administrator', email, role: 'employer' });
        await run("UPDATE users SET accessRole = 'admin', passwordHash = ? WHERE id = ?", [passwordHash, id]);
    }
    console.log(`Admin аккаунты дайын: ${email}`);
}

module.exports = { ready, hashPassword, verifyPassword, ensureAdmin };
