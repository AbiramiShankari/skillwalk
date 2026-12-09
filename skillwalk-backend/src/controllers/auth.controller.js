const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const { z } = require('zod');
const env = require('../config/env');
const { query, queryOne } = require('../config/database');
const AppError = require('../utils/errors');
const { ok } = require('../utils/response');
const {
  hashToken,
  generateAccessToken,
  generateRefreshToken,
  setAuthCookies,
  clearAuthCookies,
  recordAuditLog,
} = require('../middleware/auth');

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

async function login(req, res, next) {
  try {
    const { email, password } = loginSchema.parse(req.body);
    const user = await queryOne(
      `SELECT u.*, r.code AS role_code, r.name AS role_name
       FROM admin_users u
       JOIN roles r ON r.id = u.role_id
       WHERE LOWER(u.email) = ? AND u.deleted_at IS NULL`,
      [email.toLowerCase()]
    );

    if (!user || !user.is_active) {
      throw AppError.unauthorized('Invalid email or password');
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      throw AppError.unauthorized('Invalid email or password');
    }

    const permRows = await query(
      `SELECT p.code FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id WHERE rp.role_id = ?`,
      [user.role_id]
    );
    const permissions = permRows.map((p) => p.code);

    const accessToken = generateAccessToken(user);
    const jti = uuidv4();
    const refreshToken = generateRefreshToken(user, jti);
    const expiresAt = new Date(Date.now() + env.jwt.refreshTtlDays * 24 * 60 * 60 * 1000);

    await query(
      `INSERT INTO refresh_tokens (id, admin_user_id, token_hash, expires_at, ip_address, user_agent)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [jti, user.id, hashToken(refreshToken), expiresAt, req.ip || null, req.headers['user-agent'] || null]
    );

    await query('UPDATE admin_users SET last_login_at = NOW(3) WHERE id = ?', [user.id]);

    setAuthCookies(res, accessToken, refreshToken);

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: 'auth.login',
      entityType: 'admin_user',
      entityId: user.id,
      req,
    });

    return ok(res, {
      user: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        role_code: user.role_code,
        role_name: user.role_name,
        permissions,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function refreshSession(req, res, next) {
  try {
    const token = req.cookies && req.cookies.skillwalk_refresh;
    if (!token) {
      throw AppError.unauthorized('Refresh token missing');
    }

    let payload;
    try {
      payload = jwt.verify(token, env.jwt.refreshSecret);
    } catch {
      throw AppError.unauthorized('Invalid or expired refresh token');
    }

    const tokenHash = hashToken(token);
    const stored = await queryOne(
      'SELECT * FROM refresh_tokens WHERE token_hash = ? AND revoked_at IS NULL AND expires_at > NOW(3)',
      [tokenHash]
    );
    if (!stored) {
      throw AppError.unauthorized('Refresh token revoked or expired');
    }

    const user = await queryOne(
      `SELECT u.*, r.code AS role_code, r.name AS role_name
       FROM admin_users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.id = ? AND u.deleted_at IS NULL AND u.is_active = 1`,
      [payload.sub]
    );
    if (!user) {
      throw AppError.unauthorized('Account inactive');
    }

    await query('UPDATE refresh_tokens SET revoked_at = NOW(3) WHERE id = ?', [stored.id]);

    const newAccess = generateAccessToken(user);
    const newJti = uuidv4();
    const newRefresh = generateRefreshToken(user, newJti);
    const expiresAt = new Date(Date.now() + env.jwt.refreshTtlDays * 24 * 60 * 60 * 1000);

    await query(
      `INSERT INTO refresh_tokens (id, admin_user_id, token_hash, expires_at, ip_address, user_agent)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [newJti, user.id, hashToken(newRefresh), expiresAt, req.ip || null, req.headers['user-agent'] || null]
    );

    setAuthCookies(res, newAccess, newRefresh);
    return ok(res, { refreshed: true });
  } catch (err) {
    next(err);
  }
}

async function logout(req, res, next) {
  try {
    const token = req.cookies && req.cookies.skillwalk_refresh;
    if (token) {
      await query('UPDATE refresh_tokens SET revoked_at = NOW(3) WHERE token_hash = ?', [
        hashToken(token),
      ]);
    }
    clearAuthCookies(res);
    return ok(res, { logged_out: true });
  } catch (err) {
    next(err);
  }
}

async function me(req, res) {
  return ok(res, { user: req.admin });
}

const changePasswordSchema = z.object({
  current_password: z.string().min(1),
  new_password: z.string().min(10),
});

async function changePassword(req, res, next) {
  try {
    const { current_password, new_password } = changePasswordSchema.parse(req.body);
    const user = await queryOne('SELECT * FROM admin_users WHERE id = ?', [req.admin.id]);
    const valid = await bcrypt.compare(current_password, user.password_hash);
    if (!valid) {
      throw AppError.badRequest('Current password is incorrect');
    }
    const newHash = await bcrypt.hash(new_password, 12);
    await query('UPDATE admin_users SET password_hash = ? WHERE id = ?', [newHash, req.admin.id]);
    await recordAuditLog({
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      action: 'auth.change_password',
      entityType: 'admin_user',
      entityId: req.admin.id,
      req,
    });
    return ok(res, { changed: true });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  login,
  refreshSession,
  logout,
  me,
  changePassword,
};
