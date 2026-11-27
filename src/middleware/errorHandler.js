export function errorHandler(err, req, res, next) {
  console.error('Error:', err);

  if (err.statusCode === 400 || err.statusCode === 422) {
    return res.status(err.statusCode || 400).json({
      success: false,
      error: err.message,
      errors: err.errors || undefined
    });
  }

  if (err.statusCode === 404) {
    return res.status(404).json({
      success: false,
      error: err.message
    });
  }

  if (err.statusCode === 409) {
    return res.status(409).json({
      success: false,
      error: err.message
    });
  }

  if (err.name === 'SyntaxError' && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      success: false,
      error: 'Invalid JSON payload'
    });
  }

  return res.status(500).json({
    success: false,
    error: 'Internal server error'
  });
}

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: `Route ${req.method} ${req.path} not found`
  });
}