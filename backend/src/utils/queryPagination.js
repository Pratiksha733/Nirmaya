export function parsePagination(query = {}, defaultLimit = 10) {
  const page = query.page === undefined ? 1 : Number(query.page);
  const limit = query.limit === undefined ? defaultLimit : Number(query.limit);

  if (!Number.isInteger(page) || page < 1) {
    const error = new Error('page must be a positive whole number.');
    error.statusCode = 400;
    throw error;
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    const error = new Error('limit must be a whole number between 1 and 100.');
    error.statusCode = 400;
    throw error;
  }

  return { page, limit, skip: (page - 1) * limit };
}

export function formatPagination(total, page, limit) {
  return {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  };
}

export function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
