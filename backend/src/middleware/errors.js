export function notFound(req, res) {
  res.status(404).json({ error: 'Not found' });
}

// Express recognises error handlers by their four arguments, so `next`
// must stay in the signature even though it is unused.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  const status = err.status ?? 500;
  if (status >= 500) {
    console.error(err);
  }
  res.status(status).json({
    error: status >= 500 ? 'Internal server error' : err.message,
  });
}
