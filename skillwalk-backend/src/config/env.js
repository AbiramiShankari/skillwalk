require('dotenv').config();

const env = {
  appEnv: process.env.APP_ENV || 'development',
  host: process.env.HOST || '0.0.0.0',
  port: parseInt(process.env.PORT || '8080', 10),

  db: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    name: process.env.DB_NAME || 'skillwalk_db',
    connectionLimit: parseInt(process.env.DB_CONNECTION_LIMIT || '20', 10),
  },

  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || 'dev-access-secret-change-me',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret-change-me',
    accessTtlMinutes: parseInt(process.env.JWT_ACCESS_TTL_MINUTES || '30', 10),
    refreshTtlDays: parseInt(process.env.JWT_REFRESH_TTL_DAYS || '7', 10),
  },

  cookie: {
    secure: process.env.COOKIE_SECURE === 'true',
    domain: process.env.COOKIE_DOMAIN || undefined,
  },

  cors: {
    allowedOrigins: (process.env.ALLOWED_ORIGINS || 'http://localhost:3000,http://127.0.0.1:3000')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  },

  frontendRevalidateUrl: process.env.FRONTEND_REVALIDATE_URL || 'http://localhost:3000/api/revalidate',
  frontendRevalidateSecret: process.env.FRONTEND_REVALIDATE_SECRET || '',

  uploadDir: process.env.UPLOAD_DIR || './uploads',
  maxUploadBytes: parseInt(process.env.MAX_UPLOAD_BYTES || '10485760', 10),

  bootstrapAdmin: {
    email: process.env.BOOTSTRAP_ADMIN_EMAIL || 'admin@skillwalk.com',
    password: process.env.BOOTSTRAP_ADMIN_PASSWORD || 'ChangeMe!Skillwalk2026',
    name: process.env.BOOTSTRAP_ADMIN_NAME || 'Skillwalk Super Admin',
  },
};

module.exports = env;
