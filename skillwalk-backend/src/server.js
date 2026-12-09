const app = require('./app');
const env = require('./config/env');
const { pool } = require('./config/database');

async function start() {
  try {
    await pool.query('SELECT 1');
    console.log(`Connected to MySQL (${env.db.host}:${env.db.port}/${env.db.name})`);
  } catch (err) {
    console.error('Failed to connect to MySQL:', err.message);
    console.error('Please ensure MySQL 8.4 is running and DB_PASSWORD in .env is configured.');
    process.exit(1);
  }

  app.listen(env.port, env.host, () => {
    console.log(`Skillwalk Express API listening on http://${env.host}:${env.port}`);
  });
}

start();
