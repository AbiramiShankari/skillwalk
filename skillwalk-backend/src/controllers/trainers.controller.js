const { v4: uuidv4 } = require('uuid');
const { z } = require('zod');
const { query, queryOne } = require('../config/database');
const AppError = require('../utils/errors');
const { ok, created, paginated, parseJsonField } = require('../utils/response');
const { recordAuditLog } = require('../middleware/auth');

function formatTrainer(row) {
  if (!row) return null;
  return {
    ...row,
    is_active: Boolean(row.is_active),
    expertise: parseJsonField(row.expertise, []),
  };
}

async function listPublicTrainers(req, res, next) {
  try {
    const rows = await query(
      'SELECT * FROM trainers WHERE deleted_at IS NULL AND is_active = 1 ORDER BY created_at DESC'
    );
    return paginated(res, rows.map(formatTrainer), { page: 1, per_page: rows.length || 20, total: rows.length });
  } catch (err) {
    next(err);
  }
}

async function adminListTrainers(req, res, next) {
  try {
    const rows = await query('SELECT * FROM trainers WHERE deleted_at IS NULL ORDER BY created_at DESC');
    return paginated(res, rows.map(formatTrainer), { page: 1, per_page: rows.length || 20, total: rows.length });
  } catch (err) {
    next(err);
  }
}

const trainerSchema = z.object({
  full_name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().nullable().optional(),
  headline: z.string().min(2),
  bio: z.string().min(2),
  photo_url: z.string().nullable().optional(),
  expertise: z.array(z.string()).default([]),
  years_experience: z.coerce.number().min(0).default(0),
  availability_status: z.enum(['available', 'partially_available', 'unavailable']).default('available'),
  availability_notes: z.string().nullable().optional(),
  linkedin_url: z.string().nullable().optional(),
  is_active: z.boolean().default(true),
});

async function adminCreateTrainer(req, res, next) {
  try {
    const data = trainerSchema.parse(req.body);
    const id = uuidv4();
    await query(
      `INSERT INTO trainers (
        id, full_name, email, phone, headline, bio, photo_url, expertise,
        years_experience, availability_status, availability_notes, linkedin_url, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, data.full_name, data.email.toLowerCase(), data.phone || null, data.headline, data.bio,
        data.photo_url || null, JSON.stringify(data.expertise), data.years_experience,
        data.availability_status, data.availability_notes || null, data.linkedin_url || null, data.is_active ? 1 : 0,
      ]
    );
    const row = await queryOne('SELECT * FROM trainers WHERE id = ?', [id]);
    await recordAuditLog({
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      action: 'trainer.create',
      entityType: 'trainer',
      entityId: id,
      req,
    });
    return created(res, formatTrainer(row));
  } catch (err) {
    next(err);
  }
}

async function adminUpdateTrainer(req, res, next) {
  try {
    const data = trainerSchema.parse(req.body);
    await query(
      `UPDATE trainers SET
        full_name = ?, email = ?, phone = ?, headline = ?, bio = ?, photo_url = ?,
        expertise = ?, years_experience = ?, availability_status = ?, availability_notes = ?,
        linkedin_url = ?, is_active = ?
       WHERE id = ? AND deleted_at IS NULL`,
      [
        data.full_name, data.email.toLowerCase(), data.phone || null, data.headline, data.bio, data.photo_url || null,
        JSON.stringify(data.expertise), data.years_experience, data.availability_status, data.availability_notes || null,
        data.linkedin_url || null, data.is_active ? 1 : 0, req.params.id,
      ]
    );
    const row = await queryOne('SELECT * FROM trainers WHERE id = ?', [req.params.id]);
    if (!row) throw AppError.notFound('Trainer not found');
    await recordAuditLog({
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      action: 'trainer.update',
      entityType: 'trainer',
      entityId: req.params.id,
      req,
    });
    return ok(res, formatTrainer(row));
  } catch (err) {
    next(err);
  }
}

async function adminDeleteTrainer(req, res, next) {
  try {
    await query('UPDATE trainers SET deleted_at = NOW(3) WHERE id = ?', [req.params.id]);
    await recordAuditLog({
      actorId: req.admin.id,
      actorEmail: req.admin.email,
      action: 'trainer.delete',
      entityType: 'trainer',
      entityId: req.params.id,
      req,
    });
    return ok(res, { deleted: true });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listPublicTrainers,
  adminListTrainers,
  adminCreateTrainer,
  adminUpdateTrainer,
  adminDeleteTrainer,
};
