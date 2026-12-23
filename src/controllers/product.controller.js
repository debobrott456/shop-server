const { col } = require('../utils/db');
const { toId, ObjectId } = require('../utils/id');

// GET /api/products
const getProducts = async (req, res, next) => {
  try {
    const { search, category, minPrice, maxPrice, sort = 'createdAt', order = 'desc', page = 1, limit = 12 } = req.query;

    const filter = { isActive: true };
    if (search) filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
      { category: { $regex: search, $options: 'i' } },
    ];
    if (category) filter.category = category;
    if (minPrice || maxPrice) {
      filter.price = {};
      if (minPrice) filter.price.$gte = Number(minPrice);
      if (maxPrice) filter.price.$lte = Number(maxPrice);
    }

    const allowedSorts = ['price', 'createdAt', 'averageRating', 'name'];
    const sortField = allowedSorts.includes(sort) ? sort : 'createdAt';
    const sortDir = order === 'asc' ? 1 : -1;

    const skip = (Number(page) - 1) * Number(limit);
    const products = col('products');

    const [docs, total] = await Promise.all([
      products.find(filter).sort({ [sortField]: sortDir }).skip(skip).limit(Number(limit)).toArray(),
      products.countDocuments(filter),
    ]);

    // Attach seller name
    const sellerIds = [...new Set(docs.map(p => p.seller?.toString()).filter(Boolean))];
    const sellers = await col('users').find({ _id: { $in: sellerIds.map(toId) } }, { projection: { name: 1 } }).toArray();
    const sellerMap = Object.fromEntries(sellers.map(s => [s._id.toString(), s.name]));

    const result = docs.map(p => ({ ...p, seller: { _id: p.seller, name: sellerMap[p.seller?.toString()] || '' } }));

    res.json({ products: result, pagination: { total, page: Number(page), limit: Number(limit), totalPages: Math.ceil(total / Number(limit)) } });
  } catch (err) { next(err); }
};

// GET /api/products/:id
const getProduct = async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    if (!id) return res.status(400).json({ message: 'Invalid product id' });

    const product = await col('products').findOne({ _id: id, isActive: true });
    if (!product) return res.status(404).json({ message: 'Product not found' });

    const seller = await col('users').findOne({ _id: product.seller }, { projection: { name: 1, email: 1 } });
    res.json({ product: { ...product, seller } });
  } catch (err) { next(err); }
};

// POST /api/products
const createProduct = async (req, res, next) => {
  try {
    const { name, description, price, category, stock, images } = req.body;
    const result = await col('products').insertOne({
      seller: req.user._id,
      name, description,
      price: Number(price),
      category,
      stock: Number(stock),
      images: images || [],
      isActive: true,
      averageRating: 0,
      reviewCount: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const product = await col('products').findOne({ _id: result.insertedId });
    res.status(201).json({ product });
  } catch (err) { next(err); }
};

// PUT /api/products/:id
const updateProduct = async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    if (!id) return res.status(400).json({ message: 'Invalid product id' });

    const product = await col('products').findOne({ _id: id });
    if (!product) return res.status(404).json({ message: 'Product not found' });

    if (req.user.role === 'seller' && product.seller.toString() !== req.user._id.toString())
      return res.status(403).json({ message: 'Not authorised to edit this product' });

    const fields = ['name', 'description', 'price', 'category', 'stock', 'images', 'isActive'];
    const update = { updatedAt: new Date() };
    fields.forEach(f => { if (req.body[f] !== undefined) update[f] = req.body[f]; });
    if (update.price !== undefined) update.price = Number(update.price);
    if (update.stock !== undefined) update.stock = Number(update.stock);

    await col('products').updateOne({ _id: id }, { $set: update });
    const updated = await col('products').findOne({ _id: id });
    res.json({ product: updated });
  } catch (err) { next(err); }
};

// DELETE /api/products/:id  (soft delete)
const deleteProduct = async (req, res, next) => {
  try {
    const id = toId(req.params.id);
    if (!id) return res.status(400).json({ message: 'Invalid product id' });

    const product = await col('products').findOne({ _id: id });
    if (!product) return res.status(404).json({ message: 'Product not found' });

    if (req.user.role === 'seller' && product.seller.toString() !== req.user._id.toString())
      return res.status(403).json({ message: 'Not authorised' });

    await col('products').updateOne({ _id: id }, { $set: { isActive: false, updatedAt: new Date() } });
    res.json({ message: 'Product deleted' });
  } catch (err) { next(err); }
};

// GET /api/products/seller/mine
const getSellerProducts = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, search, category } = req.query;
    const filter = { seller: req.user._id };
    if (search) filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
    ];
    if (category) filter.category = category;

    const skip = (Number(page) - 1) * Number(limit);
    const [products, total] = await Promise.all([
      col('products').find(filter).sort({ createdAt: -1 }).skip(skip).limit(Number(limit)).toArray(),
      col('products').countDocuments(filter),
    ]);
    res.json({ products, pagination: { total, page: Number(page), limit: Number(limit), totalPages: Math.ceil(total / Number(limit)) } });
  } catch (err) { next(err); }
};

module.exports = { getProducts, getProduct, createProduct, updateProduct, deleteProduct, getSellerProducts };
