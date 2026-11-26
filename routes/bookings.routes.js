const express = require('express');
const router = express.Router();
const { ObjectId } = require('mongodb');
const { getDb } = require('../config/db');
const verifyToken = require('../middlewares/verifyToken');
const verifyRenter = require('../middlewares/verifyRenter');
const verifyOwner = require('../middlewares/verifyOwner');
const verifyAdmin = require('../middlewares/verifyAdmin');

// POST /api/bookings (Private - Renter initiates booking)
router.post('/', verifyToken, verifyRenter, async (req, res) => {
  try {
    const {
      equipmentId,
      equipmentName,
      equipmentImage,
      category,
      rentalPrice,
      rentalType,
      ownerEmail,
      ownerName,
      startDate,
      endDate,
      requiredQuantity,
      contactNumber,
      deliveryAddress,
      additionalNotes,
    } = req.body;

    if (!equipmentId || !startDate || !endDate || !requiredQuantity || !contactNumber || !deliveryAddress) {
      return res.status(400).send({ message: 'Missing required booking details.' });
    }

    const db = getDb();

    // Verify equipment exists and has available quantity
    let equipment = null;
    if (ObjectId.isValid(equipmentId)) {
      equipment = await db.collection('equipment').findOne({ _id: new ObjectId(equipmentId) });
    }

    const available = equipment ? equipment.availableQuantity : 10;
    const qty = parseInt(requiredQuantity);
    if (qty > available) {
      return res.status(400).send({
        message: `Requested quantity (${qty}) exceeds available stock (${available}).`,
      });
    }

    // Calculate duration in days
    const start = new Date(startDate);
    const end = new Date(endDate);
    const diffTime = Math.abs(end - start);
    let diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    if (diffDays <= 0) diffDays = 1;

    // Calculate total amount
    const pricePerUnit = Number(rentalPrice) || (equipment ? equipment.rentalPrice : 50);
    const totalAmount = diffDays * pricePerUnit * qty;

    const newBooking = {
      equipmentId: equipmentId.toString(),
      equipmentName: equipmentName || equipment?.name || 'Equipment',
      equipmentImage: equipmentImage || equipment?.image || '',
      category: category || equipment?.category || 'General',
      rentalPrice: pricePerUnit,
      rentalType: rentalType || equipment?.rentalType || 'Daily',
      ownerEmail: (ownerEmail || equipment?.ownerEmail || '').toLowerCase(),
      ownerName: ownerName || equipment?.ownerName || 'Owner',
      customerEmail: req.user.email.toLowerCase(),
      customerName: req.user.name || 'Customer',
      contactNumber,
      deliveryAddress,
      additionalNotes: additionalNotes || '',
      startDate: new Date(startDate),
      endDate: new Date(endDate),
      rentalDuration: `${diffDays} day(s)`,
      requiredQuantity: qty,
      totalAmount,
      paymentStatus: 'unpaid',
      bookingStatus: 'pending',
      createdAt: new Date(),
    };

    const result = await db.collection('bookings').insertOne(newBooking);
    newBooking._id = result.insertedId;

    return res.status(201).send({
      message: 'Booking initiated successfully. Please proceed to payment.',
      booking: newBooking,
    });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to create booking.', error: error.message });
  }
});

// GET /api/bookings/my (Private - Customer's My Rentals table)
router.get('/my', verifyToken, verifyRenter, async (req, res) => {
  try {
    const db = getDb();
    const email = req.user.email.toLowerCase();
    const bookings = await db
      .collection('bookings')
      .find({ customerEmail: email })
      .sort({ createdAt: -1 })
      .toArray();

    return res.send({ bookings });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to fetch customer rentals.', error: error.message });
  }
});

// GET /api/bookings/owner (Private - Owner's Equipment Rental table)
router.get('/owner', verifyToken, verifyOwner, async (req, res) => {
  try {
    const db = getDb();
    const email = req.user.email.toLowerCase();
    const bookings = await db
      .collection('bookings')
      .find({ ownerEmail: email })
      .sort({ createdAt: -1 })
      .toArray();

    return res.send({ bookings });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to fetch owner equipment rentals.', error: error.message });
  }
});

// GET /api/bookings/admin/all (Private - Admin's All Rentals table)
router.get('/admin/all', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const db = getDb();
    const bookings = await db
      .collection('bookings')
      .find({})
      .sort({ createdAt: -1 })
      .toArray();

    return res.send({ bookings });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to fetch all rentals for admin.', error: error.message });
  }
});

// GET /api/bookings/:id (Private - Get booking details)
router.get('/:id', verifyToken, async (req, res) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(400).send({ message: 'Invalid booking ID.' });
    }

    const db = getDb();
    const booking = await db.collection('bookings').findOne({ _id: new ObjectId(id) });
    if (!booking) {
      return res.status(404).send({ message: 'Booking not found.' });
    }

    return res.send({ booking });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to fetch booking.', error: error.message });
  }
});

// PATCH /api/bookings/status/:id (Private - Update booking status)
router.patch('/status/:id', verifyToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { bookingStatus } = req.body; // 'confirmed', 'completed', 'cancelled'

    if (!ObjectId.isValid(id)) {
      return res.status(400).send({ message: 'Invalid booking ID.' });
    }

    const db = getDb();
    const result = await db.collection('bookings').findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: { bookingStatus, updatedAt: new Date() } },
      { returnDocument: 'after' }
    );

    return res.send({
      message: `Booking status updated to ${bookingStatus}.`,
      booking: result.value || result,
    });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to update booking status.', error: error.message });
  }
});

module.exports = router;
