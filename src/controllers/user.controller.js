const bcrypt = require('bcryptjs');
const { col } = require('../utils/db');

// GET /api/users/profile
const getProfile = async (req, res, next) => {
  try {
    const user = await col('users').findOne({ _id: req.user._id }, { projection: { password: 0 } });
    res.json({ user });
  } catch (err) { next(err); }
};

// PUT /api/users/profile
const updateProfile = async (req, res, next) => {
  try {
    const { name, avatar } = req.body;
    const update = { updatedAt: new Date() };
    if (name) update.name = name;
    if (avatar) update.avatar = avatar;

    await col('users').updateOne({ _id: req.user._id }, { $set: update });
    const user = await col('users').findOne({ _id: req.user._id }, { projection: { password: 0 } });
    res.json({ user });
  } catch (err) { next(err); }
};

// PUT /api/users/change-password
const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await col('users').findOne({ _id: req.user._id });

    if (!user.password) return res.status(400).json({ message: 'Google accounts cannot change password here' });

    const match = await bcrypt.compare(currentPassword, user.password);
    if (!match) return res.status(401).json({ message: 'Current password is incorrect' });

    const hash = await bcrypt.hash(newPassword, 12);
    await col('users').updateOne({ _id: req.user._id }, { $set: { password: hash, updatedAt: new Date() } });
    res.json({ message: 'Password updated successfully' });
  } catch (err) { next(err); }
};

module.exports = { getProfile, updateProfile, changePassword };
