const jwt = require('jsonwebtoken');

const signToken = (payload) =>
  jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });

const verifyToken = (token) => jwt.verify(token, process.env.JWT_SECRET);

/**
 * Token storage decision:
 * The JWT is stored in an httpOnly cookie so JavaScript cannot read it,
 * which eliminates the most common XSS-based token theft vector.
 * The cookie is Secure only in production (HTTPS) and uses SameSite=Lax
 * in development (same machine, different ports) so the browser sends it
 * on cross-port requests from localhost:3000 → localhost:5000.
 * In production we use SameSite=None + Secure for cross-origin deployments
 * (e.g. Vercel frontend → Render backend).
 */
const isProduction = process.env.NODE_ENV === 'production';

const sendTokenCookie = (res, token) => {
  res.cookie('token', token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  });
};

const clearTokenCookie = (res) => {
  res.clearCookie('token', {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'none' : 'lax',
  });
};

module.exports = { signToken, verifyToken, sendTokenCookie, clearTokenCookie };
