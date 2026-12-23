require('dotenv').config();
const bcrypt = require('bcryptjs');
const { MongoClient } = require('mongodb');

const PRODUCTS = [
  { name: 'Wireless Headphones', description: 'Premium over-ear headphones with 30h battery and active noise cancellation.', price: 79.99, category: 'electronics', stock: 50, images: ['https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600'] },
  { name: 'Running Shoes', description: 'Lightweight trail running shoes with cushioned sole.', price: 54.99, category: 'sports', stock: 30, images: ['https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=600'] },
  { name: 'Ceramic Coffee Mug', description: 'Hand-thrown ceramic mug, 12 oz, dishwasher safe.', price: 18.99, category: 'home', stock: 100, images: ['https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?w=600'] },
  { name: 'JavaScript: The Good Parts', description: "Douglas Crockford's classic guide to the best features of JS.", price: 24.99, category: 'books', stock: 20, images: ['https://images.unsplash.com/photo-1512820790803-83ca734da794?w=600'] },
  { name: 'Linen T-Shirt', description: 'Breathable linen tee, available in natural tones, unisex cut.', price: 32.00, category: 'clothing', stock: 60, images: ['https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=600'] },
  { name: 'Yoga Mat', description: 'Non-slip 6mm thick mat, eco-friendly TPE, includes carry strap.', price: 39.99, category: 'sports', stock: 45, images: ['https://images.unsplash.com/photo-1575052814086-f385e2e2ad1b?w=600'] },
  { name: 'Portable Bluetooth Speaker', description: 'IP67 waterproof speaker, 20h playtime, 360-degree sound.', price: 49.99, category: 'electronics', stock: 35, images: ['https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?w=600'] },
  { name: 'Artisan Honey 500g', description: 'Raw wildflower honey sourced from local beekeepers.', price: 12.50, category: 'food', stock: 80, images: ['https://images.unsplash.com/photo-1587049352846-4a222e784d38?w=600'] },
];

async function upsertUser(users, { name, email, password, role }) {
  const hash = await bcrypt.hash(password, 12);
  const existing = await users.findOne({ email });
  if (existing) {
    await users.updateOne({ email }, { $set: { name, role, password: hash, updatedAt: new Date() } });
    return users.findOne({ email });
  }
  const result = await users.insertOne({
    name, email, password: hash, role,
    isBlocked: false, avatar: '', googleId: null,
    createdAt: new Date(), updatedAt: new Date(),
  });
  return users.findOne({ _id: result.insertedId });
}

async function seed() {
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  const db = client.db();
  console.log('Connected to MongoDB');

  // Ensure indexes
  await db.collection('users').createIndex({ email: 1 }, { unique: true });
  await db.collection('reviews').createIndex({ product: 1, customer: 1 }, { unique: true });

  const users    = db.collection('users');
  const products = db.collection('products');

  await upsertUser(users, { name: 'Admin User',    email: 'admin@shophive.com',    password: 'password123', role: 'admin' });
  const seller = await upsertUser(users, { name: 'Demo Seller',   email: 'seller@shophive.com',   password: 'password123', role: 'seller' });
  await upsertUser(users, { name: 'Demo Customer', email: 'customer@shophive.com', password: 'password123', role: 'customer' });

  for (const p of PRODUCTS) {
    const exists = await products.findOne({ name: p.name, seller: seller._id });
    if (!exists) {
      await products.insertOne({
        ...p,
        seller: seller._id,
        isActive: true,
        averageRating: 0,
        reviewCount: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }
  }

  console.log('Seed complete!');
  console.log('Admin:    admin@shophive.com / password123');
  console.log('Seller:   seller@shophive.com / password123');
  console.log('Customer: customer@shophive.com / password123');
  await client.close();
  process.exit(0);
}

seed().catch(err => { console.error(err); process.exit(1); });
