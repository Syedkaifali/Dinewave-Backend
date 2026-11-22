/**
 * Prefer JSON for XHR/fetch; redirect document navigations hitting /api/* to the portal.
 */

function prefersBrowserHtml(req) {
  const accept = req.get('Accept') || '';
  if (accept.includes('application/json')) return false;
  return accept.includes('text/html');
}

function isApiPath(req) {
  const u = req.originalUrl || req.url || '';
  return u.split('?')[0].startsWith('/api/');
}

function redirectOrJson(req, res, status, jsonBody, redirectUrl) {
  if (isApiPath(req) && prefersBrowserHtml(req)) {
    return res.redirect(302, redirectUrl);
  }
  return res.status(status).json(jsonBody);
}

function unauthorized(req, res, message) {
  return redirectOrJson(req, res, 401, { error: message || 'Unauthorized. Please log in.' }, '/portal');
}

function paymentRequired(req, res, message) {
  return redirectOrJson(
    req,
    res,
    402,
    { error: message || 'Payment required.', needsPayment: true },
    '/portal?payment=required'
  );
}

function forbidden(req, res, message) {
  return redirectOrJson(req, res, 403, { error: message || 'Forbidden.' }, '/portal');
}

module.exports = {
  prefersBrowserHtml,
  isApiPath,
  unauthorized,
  paymentRequired,
  forbidden
};
