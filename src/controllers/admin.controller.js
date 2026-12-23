const { col, getDB } = require('../utils/db');
const { toId } = require('../utils/id');

// GET /api/admin/stats
const getStats = async (_req, res, next) => {
  try {
    const db = getDB();

    const [totalUsers, totalSellers, totalCustomers, totalProducts, totalOrders, paidOrders] = await Promise.all([
      db.collection('users').countDocuments(),
      db.collection('users').countDocuments({ role: 'seller' }),
      db.collection('users').countDocuments({ role: 'customer' }),
      db.collection('products').countDocuments({ isActive: true }),
      db.collection('orders').countDocuments(),
      db.collection('orders').countDocuments({ status: { $in: ['paid', 'approved', 'shipped', 'completed'] } }),
    ]);

    const revenueResult = await db.collection('orders').aggregate([
      { $match: { status: { $in: ['paid', 'approved', 'shipped', 'completed'] } } },
      { $group: { _id: null, total: { $sum: '$total' } } },
    ]).toArray();

    const recentOrders = await db.collection('orders').find().sort({ createdAt: -1 }).limit(5).toArray();

    // Attach customer names to recent orders
    const custIds = recentOrders.map(o => o.customer);
    const customers = await db.collection('users').find({ _id: { $in: custIds } }, { projection: { name: 1, email: 1 } }).toArray();
    const custMap = Object.fromEntries(customers.map(c => [c._id.toString(), c]));
    const recentWithCustomer = recentOrders.map(o => ({ ...o, customer: custMap[o.customer.toString()] || o.customer }));

    // Monthly revenue (last 6 months)
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
    const monthlyRevenue = await db.collection('orders').aggregate([
      { $match: { status: { $in: ['paid', 'approved', 'shipped', 'completed'] }, createdAt: { $gte: sixMonthsAgo } } },
      { $group: { _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } }, revenue: { $sum: '$total' }, count: { $sum: 1 } } },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]).toArray();

    res.json({
      stats: { totalUsers, totalSellers, totalCustomers, totalProducts, totalOrders, paidOrders, totalRevenue: revenueResult[0]?.total || 0 },
      monthlyRevenue,
      recentOrders: recentWithCustomer,
    });
  } catch (err) { next(err); }
};

// GET /api/admin/users
const getUsers = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, search, role } = req.query;
    const filter = {};
    if (search) filter.$or = [{ name: { $regex: search, $options: 'i' } }, { email: { $regex: search, $options: 'i' } }];
    if (role) filter.role = role;

    const skip = (Number(page) - 1) * Number(limit);
    const [users, total] = await Promise.all([
      col('users').find(filter, { projection: { password: 0 } }).sort({ createdAt: -1 }).skip(skip).limit(Number(limit)).toArray(),
      col('users').countDocuments(filter),
    ]);
    res.json({ users, pagination: { total, page: Number(page), totalPages: Math.ceil(total / Number(limit)) } });
  } catch (err) { next(err); }
};

// PATCH /api/admin/users/:id/role
const changeUserRole = async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    if (!id) return res.status(400).json({ message: 'Invalid user id' });

    const { role } = req.body;
    if (!['customer', 'seller', 'admin'].includes(role))
      return res.status(400).json({ message: 'Invalid role' });

    await col('users').updateOne({ _id: id }, { $set: { role, updatedAt: new Date() } });
    const user = await col('users').findOne({ _id: id }, { projection: { password: 0 } });
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({ user });
  } catch (err) { next(err); }
};

// PATCH /api/admin/users/:id/block
const toggleBlockUser = async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    if (!id) return res.status(400).json({ message: 'Invalid user id' });

    const user = await col('users').findOne({ _id: id });
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (user.role === 'admin') return res.status(400).json({ message: 'Cannot block an admin' });

    await col('users').updateOne({ _id: id }, { $set: { isBlocked: !user.isBlocked, updatedAt: new Date() } });
    const updated = await col('users').findOne({ _id: id }, { projection: { password: 0 } });
    res.json({ user: updated });
  } catch (err) { next(err); }
};

// GET /api/admin/orders
const getAllOrders = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, status } = req.query;
    const filter = {};
    if (status) filter.status = status;

    const skip = (Number(page) - 1) * Number(limit);
    const [orders, total] = await Promise.all([
      col('orders').find(filter).sort({ createdAt: -1 }).skip(skip).limit(Number(limit)).toArray(),
      col('orders').countDocuments(filter),
    ]);

    const custIds = orders.map(o => o.customer);
    const customers = await col('users').find({ _id: { $in: custIds } }, { projection: { name: 1, email: 1 } }).toArray();
    const custMap = Object.fromEntries(customers.map(c => [c._id.toString(), c]));
    const result = orders.map(o => ({ ...o, customer: custMap[o.customer.toString()] || o.customer }));

    res.json({ orders: result, pagination: { total, page: Number(page), totalPages: Math.ceil(total / Number(limit)) } });
  } catch (err) { next(err); }
};

// GET /api/admin/products
const getAllProducts = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, search } = req.query;
    const filter = {};
    if (search) filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
    ];

    const skip = (Number(page) - 1) * Number(limit);
    const [products, total] = await Promise.all([
      col('products').find(filter).sort({ createdAt: -1 }).skip(skip).limit(Number(limit)).toArray(),
      col('products').countDocuments(filter),
    ]);

    const sellerIds = [...new Set(products.map(p => p.seller?.toString()).filter(Boolean))];
    const sellers = await col('users').find({ _id: { $in: sellerIds.map(toId) } }, { projection: { name: 1 } }).toArray();
    const sellerMap = Object.fromEntries(sellers.map(s => [s._id.toString(), s]));
    const result = products.map(p => ({ ...p, seller: sellerMap[p.seller?.toString()] || p.seller }));

    res.json({ products: result, pagination: { total, page: Number(page), totalPages: Math.ceil(total / Number(limit)) } });
  } catch (err) { next(err); }
};

module.exports = { getStats, getUsers, changeUserRole, toggleBlockUser, getAllOrders, getAllProducts };
