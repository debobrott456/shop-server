const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const { col } = require('../utils/db');
const { toId } = require('../utils/id');

// POST /api/payments/create-intent
const createPaymentIntent = async (req, res, next) => {
  try {
    const { orderId } = req.body;
    const id = toId(orderId);
    if (!id) return res.status(400).json({ message: 'Invalid order id' });

    const order = await col('orders').findOne({ _id: id });
    if (!order) return res.status(404).json({ message: 'Order not found' });

    if (order.customer.toString() !== req.user._id.toString())
      return res.status(403).json({ message: 'Access denied' });

    if (order.status !== 'pending')
      return res.status(400).json({ message: 'Order is not in pending state' });

    const paymentIntent = order.stripePaymentIntentId
      ? await stripe.paymentIntents.retrieve(order.stripePaymentIntentId)
      : await stripe.paymentIntents.create(
          {
            amount: Math.round(order.total * 100),
            currency: 'usd',
            metadata: { orderId: order._id.toString(), customerId: req.user._id.toString() },
          },
          { idempotencyKey: `order-payment-${order._id.toString()}` }
        );

    if (paymentIntent.status === 'canceled')
      return res.status(400).json({ message: 'Payment intent was canceled. Please create a new order.' });

    if (!order.stripePaymentIntentId) {
      await col('orders').updateOne(
        { _id: id },
        { $set: { stripePaymentIntentId: paymentIntent.id, updatedAt: new Date() } }
      );
    }

    res.json({ clientSecret: paymentIntent.client_secret });
  } catch (err) { next(err); }
};

// POST /api/payments/webhook
const handleWebhook = async (req, res, next) => {
  const sig = req.headers['stripe-signature'];
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    return res.status(400).json({ message: `Webhook error: ${err.message}` });
  }

  if (event.type === 'payment_intent.succeeded') {
    const intent = event.data.object;
    const order = await col('orders').findOne({ stripePaymentIntentId: intent.id });
    if (order && order.status === 'pending') {
      for (const item of order.items) {
        await col('products').updateOne({ _id: item.product }, { $inc: { stock: -item.quantity } });
      }
      await col('orders').updateOne(
        { _id: order._id },
        { $set: { status: 'paid', stripeStatus: 'succeeded', paidAt: new Date(), updatedAt: new Date() } }
      );
    }
  }

  if (event.type === 'payment_intent.payment_failed') {
    const intent = event.data.object;
    await col('orders').updateOne(
      { stripePaymentIntentId: intent.id },
      { $set: { stripeStatus: 'failed', updatedAt: new Date() } }
    );
  }

  res.json({ received: true });
};

// POST /api/payments/confirm/:orderId  (server-side fallback)
const confirmPayment = async (req, res, next) => {
  try {
    const id = toId(req.params.orderId);
    if (!id) return res.status(400).json({ message: 'Invalid order id' });

    const order = await col('orders').findOne({ _id: id });
    if (!order) return res.status(404).json({ message: 'Order not found' });

    if (order.customer.toString() !== req.user._id.toString())
      return res.status(403).json({ message: 'Access denied' });

    if (!order.stripePaymentIntentId)
      return res.status(400).json({ message: 'No payment intent on this order' });

    const intent = await stripe.paymentIntents.retrieve(order.stripePaymentIntentId);
    if (intent.status !== 'succeeded')
      return res.status(400).json({ message: `Payment not succeeded (status: ${intent.status})` });

    if (order.status === 'pending') {
      for (const item of order.items) {
        await col('products').updateOne({ _id: item.product }, { $inc: { stock: -item.quantity } });
      }
      await col('orders').updateOne(
        { _id: id },
        { $set: { status: 'paid', stripeStatus: 'succeeded', paidAt: new Date(), updatedAt: new Date() } }
      );
    }

    const updated = await col('orders').findOne({ _id: id });
    res.json({ order: updated });
  } catch (err) { next(err); }
};

module.exports = { createPaymentIntent, handleWebhook, confirmPayment };
