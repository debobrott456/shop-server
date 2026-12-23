const { verifyToken } = require('../utils/jwt');
const { col } = require('../utils/db');
const { toId } = require('../utils/id');

const verifyJWT = async (req, res, next) => {
  try {
    const token = req.cookies?.token;
    if (!token) return res.status(401).json({ message: 'Not authenticated' });

    const decoded = verifyToken(token);
    const user = await col('users').findOne({ _id: toId(decoded.id) });
    if (!user) return res.status(401).json({ message: 'User not found' });
    if (user.isBlocked) return res.status(403).json({ message: 'Your account has been blocked' });

    req.user = user;
    next();
  } catch {
    res.status(401).json({ message: 'Invalid or expired token' });
  }
};

const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ message: 'Not authenticated' });
  if (!roles.includes(req.user.role))
    return res.status(403).json({ message: 'Access denied: insufficient role' });
  next();
};

const verifyAdmin   = [verifyJWT, requireRole('admin')];
const verifySeller  = [verifyJWT, requireRole('seller', 'admin')];
const verifyCustomer = [verifyJWT, requireRole('customer', 'admin')];

module.exports = { verifyJWT, requireRole, verifyAdmin, verifySeller, verifyCustomer };
