// Operator-only recovery: docker compose exec -T backend node reset-admin.js NEW_PASSWORD
const crypto = require('crypto');
const mysql = require('mysql2/promise');

async function main() {
  const password = process.argv[2] || '';
  if (password.length < 8 || password.length > 64) {
    console.error('New admin password must be 8-64 characters.');
    process.exit(2);
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 32).toString('hex');
  const connection = await mysql.createConnection({
    host: process.env.DC_MYSQL_HOST,
    port: Number(process.env.DC_MYSQL_PORT || 3306),
    user: process.env.DC_MYSQL_USERNAME,
    password: process.env.DC_MYSQL_PASSWORD,
    database: process.env.DC_MYSQL_DATABASE,
  });
  try {
    const [rows] = await connection.query('SELECT id FROM desk_admin ORDER BY id LIMIT 1');
    if (!rows.length) throw new Error('Administrator has not been initialized yet. Start the stack once first.');
    await connection.query(
      'UPDATE desk_admin SET password_hash = ?, must_change_password = 1, updated_at = NOW() WHERE id = ?',
      [`${salt}:${hash}`, rows[0].id]
    );
    await connection.query('UPDATE dc_admin_session SET revoked = 1');
    console.log('Administrator password updated. The new password must be changed again after login.');
  } finally {
    await connection.end();
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
