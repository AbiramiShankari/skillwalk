const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const env = require('../config/env');
const { query, queryOne } = require('../config/database');
const AppError = require('../utils/errors');
const { ok, created } = require('../utils/response');

function detectAllowedMime(buffer, fileName) {
  const ext = (fileName.split('.').pop() || '').toLowerCase();
  if (
    ext === 'png' &&
    buffer.length >= 8 &&
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47
  ) {
    return { mime: 'image/png', ext: 'png' };
  }
  if (
    (ext === 'jpg' || ext === 'jpeg') &&
    buffer.length >= 3 &&
    buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
  ) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  if (
    ext === 'webp' &&
    buffer.length >= 12 &&
    buffer.slice(0, 4).toString('ascii') === 'RIFF' &&
    buffer.slice(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }
  if (ext === 'pdf' && buffer.slice(0, 5).toString('ascii') === '%PDF-') {
    return { mime: 'application/pdf', ext: 'pdf' };
  }
  if (
    ext === 'docx' &&
    buffer.length >= 4 &&
    buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04
  ) {
    return {
      mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ext: 'docx',
    };
  }
  return null;
}

async function uploadFile(req, res, next) {
  try {
    if (!req.file) {
      throw AppError.badRequest('No file uploaded');
    }
    const rawFolder = (req.body && req.body.folder) || 'general';
    const folder = rawFolder.replace(/[^a-zA-Z0-9_-]/g, '') || 'general';
    const detected = detectAllowedMime(req.file.buffer, req.file.originalname);
    if (!detected) {
      throw AppError.badRequest('Unsupported or invalid file type. Allowed: PNG, JPG, WEBP, PDF, DOCX');
    }

    const id = uuidv4();
    const storedName = `${id}.${detected.ext}`;
    const targetDir = path.resolve(env.uploadDir, folder);
    fs.mkdirSync(targetDir, { recursive: true });
    fs.writeFileSync(path.join(targetDir, storedName), req.file.buffer);

    const fileUrl = `/api/v1/uploads/${id}/file`;
    await query(
      `INSERT INTO media_files (id, original_name, stored_name, mime_type, size_bytes, file_url, folder, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, req.file.originalname, storedName, detected.mime, req.file.size, fileUrl, folder, req.admin.id]
    );

    const row = await queryOne('SELECT * FROM media_files WHERE id = ?', [id]);
    return created(res, row);
  } catch (err) {
    next(err);
  }
}

async function listMediaFiles(req, res, next) {
  try {
    const rows = await query('SELECT * FROM media_files WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 100');
    return ok(res, rows);
  } catch (err) {
    next(err);
  }
}

async function serveUploadedFile(req, res, next) {
  try {
    const file = await queryOne('SELECT * FROM media_files WHERE id = ? AND deleted_at IS NULL', [
      req.params.id,
    ]);
    if (!file) throw AppError.notFound('File not found');
    const fullPath = path.resolve(env.uploadDir, file.folder, file.stored_name);
    if (!fs.existsSync(fullPath)) throw AppError.notFound('File missing from disk');
    res.setHeader('Content-Type', file.mime_type);
    res.setHeader('Content-Disposition', `inline; filename="${file.original_name}"`);
    return res.sendFile(fullPath);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  uploadFile,
  listMediaFiles,
  serveUploadedFile,
};
