const express = require('express');
const router = express.Router();
const { ObjectId } = require('mongodb');
const { getDb } = require('../config/db');
const verifyToken = require('../middlewares/verifyToken');
const verifyRenter = require('../middlewares/verifyRenter');
const { sendBookingNotificationEmail } = require('../utils/email');

let stripeInstance = null;
if (process.env.STRIPE_SECRET_KEY && !process.env.STRIPE_SECRET_KEY.includes('placeholder')) {
  try {
    stripeInstance = require('stripe')(process.env.STRIPE_SECRET_KEY);
  } catch (e) {
    console.warn('⚠️ Stripe initialization failed, running in simulation mode:', e.message);
  }
}

/**
 * Shared idempotent fulfillment helper used by both /confirm and /webhook.
 * Safely marks booking as paid, decrements stock once, logs payment receipt, and notifies renter + owner.
 */
async function fulfillBookingPayment({ db, booking, transactionId, stripeSessionId }) {
  if (!booking) return null;
  if (booking.paymentStatus === 'paid') {
    return { alreadyPaid: true, booking };
  }

  const bookingId = booking._id.toString();

  // Atomically claim unpaid booking so concurrent /confirm + /webhook never double-decrement stock
  const updatedResult = await db.collection('bookings').findOneAndUpdate(
    { _id: booking._id, paymentStatus: { $ne: 'paid' } },
    {
      $set: {
        paymentStatus: 'paid',
        bookingStatus: 'confirmed',
        transactionId,
        ...(stripeSessionId ? { stripeSessionId } : {}),
        paidAt: new Date(),
      },
    },
    { returnDocument: 'after' }
  );

  const updatedBooking = updatedResult?.value || updatedResult;
  if (!updatedBooking) {
    const fresh = await db.collection('bookings').findOne({ _id: booking._id });
    return { alreadyPaid: true, booking: fresh };
  }

  // Decrement Equipment Available Quantity
  if (booking.equipmentId && ObjectId.isValid(booking.equipmentId)) {
    await db.collection('equipment').updateOne(
      { _id: new ObjectId(booking.equipmentId) },
      { $inc: { availableQuantity: -Math.abs(booking.requiredQuantity || 1) } }
    );
  }

  // Record in Payments Collection
  const paymentRecord = {
    bookingId,
    equipmentId: booking.equipmentId,
    equipmentName: booking.equipmentName,
    customerEmail: booking.customerEmail,
    customerName: booking.customerName,
    ownerEmail: booking.ownerEmail,
    transactionId,
    amount: booking.totalAmount,
    currency: 'USD',
    paymentMethod: 'stripe',
    status: 'succeeded',
    createdAt: new Date(),
  };

  await db.collection('payments').insertOne(paymentRecord);

  // Send Automated Email Notifications
  await sendBookingNotificationEmail({ booking: updatedBooking, payment: paymentRecord });

  return { alreadyPaid: false, booking: updatedBooking, payment: paymentRecord };
}

// POST /api/payments/create-checkout-session
router.post('/create-checkout-session', verifyToken, verifyRenter, async (req, res) => {
  try {
    const { bookingId, successUrl, cancelUrl } = req.body;

    if (!bookingId || !ObjectId.isValid(bookingId)) {
      return res.status(400).send({ message: 'Valid booking ID is required.' });
    }

    const db = getDb();
    const booking = await db.collection('bookings').findOne({ _id: new ObjectId(bookingId) });
    if (!booking) {
      return res.status(404).send({ message: 'Booking not found.' });
    }

    const userEmail = req.user.email.toLowerCase();
    const userRole = (req.user.role || '').toLowerCase();
    if (userRole !== 'admin' && booking.customerEmail !== userEmail) {
      return res.status(403).send({ message: 'Forbidden. You can only pay for your own booking.' });
    }

    if (booking.paymentStatus === 'paid') {
      return res.status(400).send({ message: 'This booking has already been paid.' });
    }

    const amountInCents = Math.max(50, Math.round(Number(booking.totalAmount) * 100));
    const clientBase = process.env.CLIENT_URL || 'http://localhost:3001';

    // Ensure session_id={CHECKOUT_SESSION_ID} is always attached to success_url
    let finalSuccessUrl = `${clientBase}/payment/success?session_id={CHECKOUT_SESSION_ID}&booking_id=${bookingId}`;
    if (successUrl) {
      finalSuccessUrl = successUrl.includes('session_id=')
        ? successUrl
        : `${successUrl}${successUrl.includes('?') ? '&' : '?'}session_id={CHECKOUT_SESSION_ID}`;
    }

    const finalCancelUrl =
      cancelUrl || `${clientBase}/equipment/${booking.equipmentId}?cancelled=true`;

    if (stripeInstance) {
      const session = await stripeInstance.checkout.sessions.create({
        payment_method_types: ['card'],
        line_items: [
          {
            price_data: {
              currency: 'usd',
              product_data: {
                name: booking.equipmentName,
                description: `Rental Duration: ${booking.rentalDuration} | Quantity: ${booking.requiredQuantity}`,
                images: booking.equipmentImage ? [booking.equipmentImage] : [],
              },
              unit_amount: amountInCents,
            },
            quantity: 1,
          },
        ],
        mode: 'payment',
        customer_email: booking.customerEmail,
        client_reference_id: bookingId.toString(),
        metadata: {
          bookingId: bookingId.toString(),
          equipmentId: booking.equipmentId || '',
          ownerEmail: booking.ownerEmail || '',
        },
        success_url: finalSuccessUrl,
        cancel_url: finalCancelUrl,
      });

      await db.collection('bookings').updateOne(
        { _id: new ObjectId(bookingId) },
        { $set: { stripeSessionId: session.id } }
      );

      return res.send({ url: session.url, sessionId: session.id });
    }

    // Fallback simulation mode if Stripe secret key is not set
    const simulatedSessionId = `sim_cs_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    const redirectUrl = finalSuccessUrl.replace('{CHECKOUT_SESSION_ID}', simulatedSessionId);

    await db.collection('bookings').updateOne(
      { _id: new ObjectId(bookingId) },
      { $set: { stripeSessionId: simulatedSessionId } }
    );

    return res.send({ url: redirectUrl, sessionId: simulatedSessionId, simulated: true });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to create Stripe checkout session.', error: error.message });
  }
});

// POST /api/payments/confirm (Verify Stripe Checkout session & fulfill booking)
router.post('/confirm', verifyToken, verifyRenter, async (req, res) => {
  try {
    const { bookingId, sessionId } = req.body;

    if (!bookingId || !ObjectId.isValid(bookingId)) {
      return res.status(400).send({ message: 'Valid booking ID is required.' });
    }

    const db = getDb();
    const booking = await db.collection('bookings').findOne({ _id: new ObjectId(bookingId) });
    if (!booking) {
      return res.status(404).send({ message: 'Booking not found.' });
    }

    if (booking.paymentStatus === 'paid') {
      return res.send({ message: 'Payment already confirmed.', booking });
    }

    let verifiedTransactionId = sessionId || booking.stripeSessionId || `txn_${Date.now()}`;
    let verifiedSessionId = sessionId || booking.stripeSessionId;

    // Verify directly with Stripe API when live/test Stripe secret key is active
    if (stripeInstance) {
      const targetSessionId = sessionId || booking.stripeSessionId;
      if (!targetSessionId || targetSessionId.startsWith('sim_')) {
        return res.status(400).send({ message: 'Missing valid Stripe Checkout session ID.' });
      }

      const session = await stripeInstance.checkout.sessions.retrieve(targetSessionId);
      if (session.payment_status !== 'paid') {
        return res.status(402).send({
          message: `Stripe payment not completed yet (status: ${session.payment_status}).`,
        });
      }

      if (session.client_reference_id && session.client_reference_id !== bookingId.toString()) {
        return res.status(403).send({ message: 'Stripe session does not match booking.' });
      }

      verifiedSessionId = session.id;
      verifiedTransactionId =
        typeof session.payment_intent === 'string' ? session.payment_intent : session.id;
    }

    const result = await fulfillBookingPayment({
      db,
      booking,
      transactionId: verifiedTransactionId,
      stripeSessionId: verifiedSessionId,
    });

    return res.send({
      message: result?.alreadyPaid ? 'Payment already confirmed.' : 'Payment confirmed successfully!',
      booking: result?.booking,
      payment: result?.payment,
    });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to confirm payment.', error: error.message });
  }
});

// POST /api/payments/webhook (Stripe Webhook listener for checkout.session.completed)
router.post('/webhook', async (req, res) => {
  try {
    if (!stripeInstance) {
      return res.status(200).send({ received: true, mode: 'simulation' });
    }

    let event;
    const sig = req.headers['stripe-signature'];
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

    if (webhookSecret && sig) {
      event = stripeInstance.webhooks.constructEvent(req.body, sig, webhookSecret);
    } else {
      const rawText = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : JSON.stringify(req.body);
      event = JSON.parse(rawText);
    }

    if (event.type === 'checkout.session.completed') {
      const session = event.data.object;
      const bookingId = session.client_reference_id || session.metadata?.bookingId;

      if (bookingId && ObjectId.isValid(bookingId) && session.payment_status === 'paid') {
        const db = getDb();
        const booking = await db.collection('bookings').findOne({ _id: new ObjectId(bookingId) });
        if (booking) {
          await fulfillBookingPayment({
            db,
            booking,
            transactionId:
              typeof session.payment_intent === 'string' ? session.payment_intent : session.id,
            stripeSessionId: session.id,
          });
        }
      }
    }

    return res.status(200).send({ received: true });
  } catch (error) {
    console.error('Stripe webhook error:', error.message);
    return res.status(400).send(`Webhook Error: ${error.message}`);
  }
});

// GET /api/payments/history (Private - Authenticated user's payment receipts)
router.get('/history', verifyToken, async (req, res) => {
  try {
    const db = getDb();
    const email = req.user.email.toLowerCase();
    const role = (req.user.role || '').toLowerCase();

    const filter =
      role === 'admin'
        ? {}
        : role === 'owner'
        ? { ownerEmail: email }
        : { customerEmail: email };

    const payments = await db
      .collection('payments')
      .find(filter)
      .sort({ createdAt: -1 })
      .toArray();

    return res.send({ payments });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to fetch payment history.', error: error.message });
  }
});

module.exports = router;
