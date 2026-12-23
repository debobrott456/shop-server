const { col } = require('../utils/db');
const { toId } = require('../utils/id');

// POST /api/orders
const createOrder = async (req, res, next) => {
  try {
    const { items, shippingAddress } = req.body;
    if (!items || !items.length) return res.status(400).json({ message: 'No items in order' });

    const orderItems = [];
    for (const item of items) {
      const pid = toId(item.product);
      if (!pid) return res.status(400).json({ message: `Invalid product id: ${item.product}` });

      const product = await col('products').findOne({ _id: pid, isActive: true });
      if (!product) return res.status(400).json({ message: `Product ${item.product} not available` });
      if (product.stock < item.quantity) return res.status(400).json({ message: `Insufficient stock for "${product.name}"` });

      orderItems.push({
        product: product._id,
        name: product.name,
        price: product.price,
        quantity: item.quantity,
        image: product.images?.[0] || '',
      });
    }

    const subtotal = orderItems.reduce((s, i) => s + i.price * i.quantity, 0);
    const tax   = Math.round(subtotal * 0.1 * 100) / 100;
    const total = Math.round((subtotal + tax) * 100) / 100;

    const result = await col('orders').insertOne({
      customer: req.user._id,
      items: orderItems,
      subtotal, tax, total,
      shippingAddress,
      status: 'pending',
      stripePaymentIntentId: null,
      stripeStatus: null,
      paidAt: null,
      approvedAt: null,
      completedAt: null,
      cancelledAt: null,
      cancelReason: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const order = await col('orders').findOne({ _id: result.insertedId });
    res.status(201).json({ order });
  } catch (err) { next(err); }
};

// GET /api/orders/my
const getMyOrders = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, status } = req.query;
    const filter = { customer: req.user._id };
    if (status) filter.status = status;

    const skip = (Number(page) - 1) * Number(limit);
    const [orders, total] = await Promise.all([
      col('orders').find(filter).sort({ createdAt: -1 }).skip(skip).limit(Number(limit)).toArray(),
      col('orders').countDocuments(filter),
    ]);
    res.json({ orders, pagination: { total, page: Number(page), totalPages: Math.ceil(total / Number(limit)) } });
  } catch (err) { next(err); }
};

// GET /api/orders/:id
const getOrder = async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    if (!id) return res.status(400).json({ message: 'Invalid order id' });

    const order = await col('orders').findOne({ _id: id });
    if (!order) return res.status(404).json({ message: 'Order not found' });

    if (req.user.role === 'customer' && order.customer.toString() !== req.user._id.toString())
      return res.status(403).json({ message: 'Access denied' });

    // Attach customer info
    const customer = await col('users').findOne({ _id: order.customer }, { projection: { name: 1, email: 1 } });
    res.json({ order: { ...order, customer } });
  } catch (err) { next(err); }
};

// PATCH /api/orders/:id/status
const updateOrderStatus = async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    if (!id) return res.status(400).json({ message: 'Invalid order id' });

    const { status, cancelReason } = req.body;
    const order = await col('orders').findOne({ _id: id });
    if (!order) return res.status(404).json({ message: 'Order not found' });

    const sellerTransitions = ['approved', 'shipped', 'completed', 'cancelled'];
    if (req.user.role === 'seller' && !sellerTransitions.includes(status))
      return res.status(403).json({ message: 'Sellers cannot set this status' });

    if (status === 'approved' && order.status !== 'paid')
      return res.status(400).json({ message: 'Cannot approve an unpaid order' });

    if (status === 'completed' && !['shipped', 'approved'].includes(order.status))
      return res.status(400).json({ message: 'Order must be shipped or approved before completing' });

    const update = { status, updatedAt: new Date() };
    if (status === 'approved')   update.approvedAt  = new Date();
    if (status === 'completed')  update.completedAt = new Date();
    if (status === 'cancelled') {
      update.cancelledAt = new Date();
      update.cancelReason = cancelReason || '';
      // Restock
      for (const item of order.items) {
        await col('products').updateOne({ _id: item.product }, { $inc: { stock: item.quantity } });
      }
    }

    await col('orders').updateOne({ _id: id }, { $set: update });
    const updated = await col('orders').findOne({ _id: id });
    res.json({ order: updated });
  } catch (err) { next(err); }
};

// GET /api/orders/seller/mine
const getSellerOrders = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, status } = req.query;

    const sellerProducts = await col('products').find({ seller: req.user._id }, { projection: { _id: 1 } }).toArray();
    const productIds = sellerProducts.map(p => p._id);

    const filter = { 'items.product': { $in: productIds } };
    if (status) filter.status = status;

    const skip = (Number(page) - 1) * Number(limit);
    const [orders, total] = await Promise.all([
      col('orders').find(filter).sort({ createdAt: -1 }).skip(skip).limit(Number(limit)).toArray(),
      col('orders').countDocuments(filter),
    ]);

    // Attach customer names
    const customerIds = [...new Set(orders.map(o => o.customer.toString()))];
    const customers = await col('users').find({ _id: { $in: customerIds.map(toId) } }, { projection: { name: 1, email: 1 } }).toArray();
    const custMap = Object.fromEntries(customers.map(c => [c._id.toString(), c]));

    const result = orders.map(o => ({ ...o, customer: custMap[o.customer.toString()] || o.customer }));
    res.json({ orders: result, pagination: { total, page: Number(page), totalPages: Math.ceil(total / Number(limit)) } });
  } catch (err) { next(err); }
};

module.exports = { createOrder, getMyOrders, getOrder, updateOrderStatus, getSellerOrders };
