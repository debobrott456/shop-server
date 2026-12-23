const bcrypt = require('bcryptjs');
const { col } = require('../utils/db');
const { toId } = require('../utils/id');
const { signToken, sendTokenCookie, clearTokenCookie } = require('../utils/jwt');

function safeUser(u) {
  if (!u) return null;
  const { password, ...rest } = u;
  return { ...rest, id: rest._id };
}

// POST /api/auth/register
const register = async (req, res, next) => {
  try {
    const { name, email, password, role } = req.body;
    const users = col('users');

    const existing = await users.findOne({ email: email.toLowerCase() });
    if (existing) return res.status(409).json({ message: 'Email already registered' });

    const allowedRoles = ['customer', 'seller'];
    const assignedRole = allowedRoles.includes(role) ? role : 'customer';

    const hash = await bcrypt.hash(password, 12);
    const result = await users.insertOne({
      name,
      email: email.toLowerCase(),
      password: hash,
      role: assignedRole,
      isBlocked: false,
      avatar: '',
      googleId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const user = await users.findOne({ _id: result.insertedId });
    const token = signToken({ id: user._id.toString(), role: user.role });
    sendTokenCookie(res, token);

    res.status(201).json({ user: safeUser(user) });
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/login
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const users = col('users');

    const user = await users.findOne({ email: email.toLowerCase() });
    if (!user || !user.password)
      return res.status(401).json({ message: 'Invalid email or password' });

    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.status(401).json({ message: 'Invalid email or password' });

    if (user.isBlocked) return res.status(403).json({ message: 'Your account has been blocked' });

    const token = signToken({ id: user._id.toString(), role: user.role });
    sendTokenCookie(res, token);

    res.json({ user: safeUser(user) });
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/google
const googleLogin = async (req, res, next) => {
  try {
    const { googleId, email, name, avatar, role } = req.body;
    if (!googleId || !email) return res.status(400).json({ message: 'Missing Google credentials' });

    const users = col('users');
    let user = await users.findOne({ $or: [{ googleId }, { email: email.toLowerCase() }] });

    if (!user) {
      const allowedRoles = ['customer', 'seller'];
      const assignedRole = allowedRoles.includes(role) ? role : 'customer';
      const result = await users.insertOne({
        name, email: email.toLowerCase(), googleId, avatar: avatar || '',
        role: assignedRole, isBlocked: false, password: null,
        createdAt: new Date(), updatedAt: new Date(),
      });
      user = await users.findOne({ _id: result.insertedId });
    } else if (!user.googleId) {
      await users.updateOne({ _id: user._id }, { $set: { googleId, avatar: avatar || user.avatar, updatedAt: new Date() } });
      user = await users.findOne({ _id: user._id });
    }

    if (user.isBlocked) return res.status(403).json({ message: 'Your account has been blocked' });

    const token = signToken({ id: user._id.toString(), role: user.role });
    sendTokenCookie(res, token);
    res.json({ user: safeUser(user) });
  } catch (err) {
    next(err);
  }
};

// POST /api/auth/logout
const logout = (_req, res) => {
  clearTokenCookie(res);
  res.json({ message: 'Logged out successfully' });
};

// GET /api/auth/me
const getMe = async (req, res, next) => {
  try {
    const user = await col('users').findOne({ _id: req.user._id });
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({ user: safeUser(user) });
  } catch (err) {
    next(err);
  }
};

module.exports = { register, login, googleLogin, logout, getMe };
