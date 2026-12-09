function ok(res, data, meta = undefined, status = 200) {
  const body = { success: true, data };
  if (meta !== undefined) {
    body.meta = meta;
  }
  return res.status(status).json(body);
}

function created(res, data) {
  return ok(res, data, undefined, 201);
}

function paginated(res, items, { page = 1, per_page = 20, total = items.length } = {}) {
  return res.status(200).json({
    success: true,
    data: {
      items,
      pagination: {
        page,
        per_page,
        total,
        total_pages: Math.ceil(total / per_page) || 1,
      },
    },
  });
}

function parseJsonField(val, fallback = []) {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'string') {
    try {
      return JSON.parse(val);
    } catch {
      return fallback;
    }
  }
  return val;
}

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

module.exports = {
  ok,
  created,
  paginated,
  parseJsonField,
  slugify,
};
