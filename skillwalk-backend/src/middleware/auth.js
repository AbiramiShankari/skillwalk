const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const env = require('../config/env');
const { query, queryOne } = require('../config/database');
const AppError = require('../utils/errors');

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function generateAccessToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role_code: user.role_code,
    },
    env.jwt.accessSecret,
    { expiresIn: `${env.jwt.accessTtlMinutes}m` }
  );
}

function generateRefreshToken(user, jti) {
  return jwt.sign(
    {
      sub: user.id,
      jti,
    },
    env.jwt.refreshSecret,
    { expiresIn: `${env.jwt.refreshTtlDays}d` }
  );
}

function setAuthCookies(res, accessToken, refreshToken) {
  const baseOpts = {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.cookie.secure,
    path: '/',
    ...(env.cookie.domain ? { domain: env.cookie.domain } : {}),
  };

  res.cookie('skillwalk_access', accessToken, {
    ...baseOpts,
    maxAge: env.jwt.accessTtlMinutes * 60 * 1000,
  });

  res.cookie('skillwalk_refresh', refreshToken, {
    ...baseOpts,
    maxAge: env.jwt.refreshTtlDays * 24 * 60 * 60 * 1000,
  });

  const csrfToken = crypto.randomBytes(24).toString('hex');
  res.cookie('skillwalk_csrf', csrfToken, {
    httpOnly: false,
    sameSite: 'lax',
    secure: env.cookie.secure,
    path: '/',
    maxAge: env.jwt.refreshTtlDays * 24 * 60 * 60 * 1000,
    ...(env.cookie.domain ? { domain: env.cookie.domain } : {}),
  });
}

function clearAuthCookies(res) {
  const baseOpts = {
    path: '/',
    ...(env.cookie.domain ? { domain: env.cookie.domain } : {}),
  };
  res.clearCookie('skillwalk_access', baseOpts);
  res.clearCookie('skillwalk_refresh', baseOpts);
  res.clearCookie('skillwalk_csrf', baseOpts);
}

async function authenticateAdmin(req, res, next) {
  try {
    let token = null;
    let usedCookie = false;

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (req.cookies && req.cookies.skillwalk_access) {
      token = req.cookies.skillwalk_access;
      usedCookie = true;
    }

    if (!token) {
      return next(AppError.unauthorized('Authentication required'));
    }

    if (
      usedCookie &&
      ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())
    ) {
      const csrfCookie = req.cookies.skillwalk_csrf;
      const csrfHeader = req.headers['x-csrf-token'];
      if (csrfCookie && csrfCookie !== csrfHeader) {
        return next(AppError.forbidden('Invalid or missing CSRF token'));
      }
    }

    let payload;
    try {
      payload = jwt.verify(token, env.jwt.accessSecret);
    } catch {
      return next(AppError.unauthorized('Invalid or expired access token'));
    }

    const user = await queryOne(
      `SELECT u.id, u.full_name, u.email, u.role_id, u.is_active, r.code AS role_code, r.name AS role_name
       FROM admin_users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.id = ? AND u.deleted_at IS NULL`,
      [payload.sub]
    );

    if (!user || !user.is_active) {
      return next(AppError.unauthorized('Account is inactive or not found'));
    }

    const permRows = await query(
      `SELECT p.code
       FROM role_permissions rp
       JOIN permissions p ON p.id = rp.permission_id
       WHERE rp.role_id = ?`,
      [user.role_id]
    );

    req.admin = {
      id: user.id,
      full_name: user.full_name,
      email: user.email,
      role_id: user.role_id,
      role_code: user.role_code,
      role_name: user.role_name,
      permissions: permRows.map((p) => p.code),
    };

    next();
  } catch (err) {
    next(err);
  }
}

function requirePermission(permissionCode) {
  return (req, res, next) => {
    if (!req.admin) {
      return next(AppError.unauthorized('Authentication required'));
    }
    if (
      req.admin.role_code === 'super_admin' ||
      req.admin.permissions.includes(permissionCode)
    ) {
      return next();
    }
    return next(AppError.forbidden(`Missing permission: ${permissionCode}`));
  };
}

async function recordAuditLog({
  actorId = null,
  actorEmail = null,
  action,
  entityType,
  entityId = null,
  details = {},
  req = null,
}) {
  try {
    const ip = req ? req.ip || req.headers['x-forwarded-for'] || null : null;
    const ua = req ? req.headers['user-agent'] || null : null;
    await query(
      `INSERT INTO audit_logs (id, actor_id, actor_email, action, entity_type, entity_id, details, ip_address, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        uuidv4(),
        actorId,
        actorEmail,
        action,
        entityType,
        entityId,
        JSON.stringify(details),
        ip ? String(ip).slice(0, 64) : null,
        ua ? String(ua) : null,
      ]
    );
  } catch (err) {
    console.error('[AuditLog Error]', err.message);
  }
}

async function triggerFrontendRevalidation(tags = []) {
  if (!env.frontendRevalidateUrl || !env.frontendRevalidateSecret) return;
  try {
    await fetch(env.frontendRevalidateUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-revalidate-secret': env.frontendRevalidateSecret,
      },
      body: JSON.stringify({ tags }),
    });
  } catch {
    // Non-blocking revalidation
  }
}

module.exports = {
  hashToken,
  generateAccessToken,
  generateRefreshToken,
  setAuthCookies,
  clearAuthCookies,
  authenticateAdmin,
  requirePermission,
  recordAuditLog,
  triggerFrontendRevalidation,
};
