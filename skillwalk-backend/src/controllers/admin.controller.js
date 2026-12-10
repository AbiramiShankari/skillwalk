const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { z } = require('zod');
const { query, queryOne, withTransaction } = require('../config/database');
const AppError = require('../utils/errors');
const { ok, created, paginated, parseJsonField } = require('../utils/response');
const { recordAuditLog } = require('../middleware/auth');

async function adminListUsers(req, res, next) {
  try {
    const rows = await query(
      `SELECT u.id, u.full_name, u.email, u.role_id, u.is_active, u.last_login_at, u.created_at,
              r.code AS role_code, r.name AS role_name
       FROM admin_users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.deleted_at IS NULL
       ORDER BY u.created_at DESC`
    );
    return ok(res, rows.map((r) => ({ ...r, is_active: Boolean(r.is_active) })));
  } catch (err) {
    next(err);
  }
}

async function adminCreateUser(req, res, next) {
  try {
    const { full_name, email, password, role_id } = z.object({
      full_name: z.string().min(2),
      email: z.string().email(),
      password: z.string().min(10),
      role_id: z.string().min(1),
    }).parse(req.body);

    const id = uuidv4();
    const hash = await bcrypt.hash(password, 12);
    await query(
      'INSERT INTO admin_users (id, role_id, full_name, email, password_hash, is_active) VALUES (?, ?, ?, ?, ?, 1)',
      [id, role_id, full_name, email.toLowerCase(), hash]
    );
    const row = await queryOne(
      'SELECT id, full_name, email, role_id, is_active, created_at FROM admin_users WHERE id = ?',
      [id]
    );
    await recordAuditLog({
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      action: 'admin_user.create',
      entityType: 'admin_user',
      entityId: id,
      req,
    });
    return created(res, { ...row, is_active: Boolean(row.is_active) });
  } catch (err) {
    next(err);
  }
}

async function adminUpdateUser(req, res, next) {
  try {
    const { full_name, role_id, is_active } = req.body;
    await query(
      `UPDATE admin_users SET
        full_name = COALESCE(?, full_name),
        role_id = COALESCE(?, role_id),
        is_active = COALESCE(?, is_active)
       WHERE id = ? AND deleted_at IS NULL`,
      [full_name ?? null, role_id ?? null, is_active !== undefined ? (is_active ? 1 : 0) : null, req.params.id]
    );
    const row = await queryOne(
      'SELECT id, full_name, email, role_id, is_active, created_at FROM admin_users WHERE id = ?',
      [req.params.id]
    );
    if (!row) throw AppError.notFound('User not found');
    await recordAuditLog({
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      action: 'admin_user.update',
      entityType: 'admin_user',
      entityId: req.params.id,
      req,
    });
    return ok(res, { ...row, is_active: Boolean(row.is_active) });
  } catch (err) {
    next(err);
  }
}

async function adminListRoles(req, res, next) {
  try {
    const roles = await query('SELECT * FROM roles ORDER BY name ASC');
    const result = [];
    for (const r of roles) {
      r.is_system = Boolean(r.is_system);
      const perms = await query(
        'SELECT p.* FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id WHERE rp.role_id = ?',
        [r.id]
      );
      result.push({
        role: r,
        permissions: perms,
      });
    }
    return ok(res, result);
  } catch (err) {
    next(err);
  }
}

async function adminUpdateRolePermissions(req, res, next) {
  try {
    const { permission_ids = [] } = req.body;
    await withTransaction(async (conn) => {
      await conn.execute('DELETE FROM role_permissions WHERE role_id = ?', [req.params.id]);
      for (const pId of permission_ids) {
        await conn.execute(
          'INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)',
          [req.params.id, pId]
        );
      }
    });
    await recordAuditLog({
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      action: 'role.update_permissions',
      entityType: 'role',
      entityId: req.params.id,
      req,
    });
    return ok(res, { updated: true });
  } catch (err) {
    next(err);
  }
}

async function adminListPermissions(req, res, next) {
  try {
    const rows = await query('SELECT * FROM permissions ORDER BY module ASC, code ASC');
    return ok(res, rows);
  } catch (err) {
    next(err);
  }
}

async function adminListSettings(req, res, next) {
  try {
    const rows = await query('SELECT * FROM application_settings ORDER BY setting_key ASC');
    return ok(res, rows.map((r) => ({ ...r, setting_value: parseJsonField(r.setting_value, {}) })));
  } catch (err) {
    next(err);
  }
}

async function adminUpdateSetting(req, res, next) {
  try {
    const { setting_value } = req.body;
    await query(
      'UPDATE application_settings SET setting_value = ?, updated_by = ? WHERE setting_key = ?',
      [JSON.stringify(setting_value), req.admin.id, req.params.key]
    );
    const row = await queryOne('SELECT * FROM application_settings WHERE setting_key = ?', [req.params.key]);
    if (!row) throw AppError.notFound('Setting not found');
    await recordAuditLog({
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      action: 'settings.update',
      entityType: 'application_setting',
      entityId: row.id,
      details: { key: req.params.key },
      req,
    });
    return ok(res, { ...row, setting_value: parseJsonField(row.setting_value, {}) });
  } catch (err) {
    next(err);
  }
}

async function adminListAuditLogs(req, res, next) {
  try {
    const rows = await query('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100');
    return paginated(res, rows.map((r) => ({ ...r, details: parseJsonField(r.details, {}) })), { page: 1, per_page: 100, total: rows.length });
  } catch (err) {
    next(err);
  }
}

async function adminRecordBackupVerification(req, res, next) {
  try {
    const now = new Date().toISOString();
    await recordAuditLog({
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      action: 'backup.verify',
      entityType: 'system',
      details: { verified_at: now },
      req,
    });
    return ok(res, { verified_at: now, status: 'ok' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  adminListUsers,
  adminCreateUser,
  adminUpdateUser,
  adminListRoles,
  adminUpdateRolePermissions,
  adminListPermissions,
  adminListSettings,
  adminUpdateSetting,
  adminListAuditLogs,
  adminRecordBackupVerification,
};
