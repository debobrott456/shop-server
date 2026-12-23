const { col } = require('../utils/db');
const { toId } = require('../utils/id');

// POST /api/reviews
const createReview = async (req, res, next) => {
  try {
    const { productId, rating, comment } = req.body;
    const pid = toId(productId);
    if (!pid) return res.status(400).json({ message: 'Invalid product id' });

    // Must have a completed order containing this product
    const order = await col('orders').findOne({
      customer: req.user._id,
      'items.product': pid,
      status: { $in: ['completed', 'delivered'] },
    });
    if (!order) return res.status(403).json({ message: 'You can only review products you have purchased and received' });

    const existing = await col('reviews').findOne({ product: pid, customer: req.user._id });
    if (existing) return res.status(409).json({ message: 'You have already reviewed this product' });

    const result = await col('reviews').insertOne({
      product: pid,
      customer: req.user._id,
      rating: Number(rating),
      comment,
      createdAt: new Date(),
    });

    // Recalculate average rating on the product
    await recalcRating(pid);

    const review = await col('reviews').findOne({ _id: result.insertedId });
    const customer = await col('users').findOne({ _id: req.user._id }, { projection: { name: 1, avatar: 1 } });
    res.status(201).json({ review: { ...review, customer } });
  } catch (err) { next(err); }
};

// GET /api/reviews/:productId
const getProductReviews = async (req, res, next) => {
  try {
    const pid = toId(req.params.productId);
    if (!pid) return res.status(400).json({ message: 'Invalid product id' });

    const reviews = await col('reviews').find({ product: pid }).sort({ createdAt: -1 }).toArray();

    const custIds = reviews.map(r => r.customer);
    const customers = await col('users').find({ _id: { $in: custIds } }, { projection: { name: 1, avatar: 1 } }).toArray();
    const custMap = Object.fromEntries(customers.map(c => [c._id.toString(), c]));
    const result = reviews.map(r => ({ ...r, customer: custMap[r.customer.toString()] || r.customer }));

    res.json({ reviews: result });
  } catch (err) { next(err); }
};

// DELETE /api/reviews/:id
const deleteReview = async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    if (!id) return res.status(400).json({ message: 'Invalid review id' });

    const review = await col('reviews').findOne({ _id: id });
    if (!review) return res.status(404).json({ message: 'Review not found' });

    if (req.user.role === 'customer' && review.customer.toString() !== req.user._id.toString())
      return res.status(403).json({ message: 'Not authorised' });

    await col('reviews').deleteOne({ _id: id });
    await recalcRating(review.product);
    res.json({ message: 'Review deleted' });
  } catch (err) { next(err); }
};

async function recalcRating(productId) {
  const result = await col('reviews').aggregate([
    { $match: { product: productId } },
    { $group: { _id: '$product', avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]).toArray();

  if (result.length > 0) {
    await col('products').updateOne({ _id: productId }, {
      $set: { averageRating: Math.round(result[0].avg * 10) / 10, reviewCount: result[0].count },
    });
  } else {
    await col('products').updateOne({ _id: productId }, { $set: { averageRating: 0, reviewCount: 0 } });
  }
}

module.exports = { createReview, getProductReviews, deleteReview };
