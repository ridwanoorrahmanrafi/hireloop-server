const express = require('express');
const router = express.Router();
const { ObjectId } = require('mongodb');
const { getDb } = require('../config/db');
const verifyToken = require('../middlewares/verifyToken');
const verifyRenter = require('../middlewares/verifyRenter');
const verifyOwner = require('../middlewares/verifyOwner');
const verifyAdmin = require('../middlewares/verifyAdmin');
const { sendBookingNotificationEmail } = require('../utils/email');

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

    const start = new Date(startDate);
    const end = new Date(endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return res.status(400).send({ message: 'Invalid rental date format.' });
    }
    if (end < start) {
      return res.status(400).send({ message: 'Rental end date cannot be earlier than start date.' });
    }

    const db = getDb();

    // Verify equipment exists and has available quantity
    let equipment = null;
    if (ObjectId.isValid(equipmentId)) {
      equipment = await db.collection('equipment').findOne({ _id: new ObjectId(equipmentId) });
    }

    if (!equipment) {
      return res.status(404).send({ message: 'Selected equipment was not found.' });
    }

    const available = Number(equipment.availableQuantity) || 0;
    const qty = Math.max(1, parseInt(requiredQuantity, 10) || 1);
    if (qty > available) {
      return res.status(400).send({
        message: `Requested quantity (${qty}) exceeds available stock (${available}).`,
      });
    }

    // Calculate duration in days (inclusive of start date if same day -> min 1 day)
    const diffTime = end.getTime() - start.getTime();
    let diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    if (diffDays <= 0) diffDays = 1;

    // Billing periods matching Daily / Weekly / Monthly rate types
    const effectiveType = rentalType || equipment.rentalType || 'Daily';
    let billingUnits = diffDays;
    let durationLabel = `${diffDays} day(s)`;
    if (effectiveType === 'Weekly') {
      billingUnits = Math.max(1, Math.ceil(diffDays / 7));
      durationLabel = `${billingUnits} week(s) (${diffDays}d)`;
    } else if (effectiveType === 'Monthly') {
      billingUnits = Math.max(1, Math.ceil(diffDays / 30));
      durationLabel = `${billingUnits} month(s) (${diffDays}d)`;
    }

    const pricePerUnit = Number(equipment.rentalPrice) || Number(rentalPrice) || 50;
    const totalAmount = billingUnits * pricePerUnit * qty;

    const newBooking = {
      equipmentId: equipmentId.toString(),
      equipmentName: equipment.name || equipmentName || 'Equipment',
      equipmentImage: equipment.image || equipmentImage || '',
      category: equipment.category || category || 'General',
      rentalPrice: pricePerUnit,
      rentalType: effectiveType,
      ownerEmail: (equipment.ownerEmail || ownerEmail || '').toLowerCase(),
      ownerName: equipment.ownerName || ownerName || 'Owner',
      customerEmail: req.user.email.toLowerCase(),
      customerName: req.user.name || 'Customer',
      contactNumber,
      deliveryAddress,
      additionalNotes: additionalNotes || '',
      startDate: start,
      endDate: end,
      rentalDuration: durationLabel,
      requiredQuantity: qty,
      totalAmount,
      paymentStatus: 'unpaid',
      bookingStatus: 'pending',
      stockRestored: false,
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

    const userEmail = req.user.email.toLowerCase();
    const userRole = (req.user.role || '').toLowerCase();
    if (
      userRole !== 'admin' &&
      booking.customerEmail !== userEmail &&
      booking.ownerEmail !== userEmail
    ) {
      return res.status(403).send({ message: 'Forbidden. Access denied for this booking.' });
    }

    return res.send({ booking });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to fetch booking.', error: error.message });
  }
});

// PATCH /api/bookings/status/:id (Private - Owner/Admin updates booking status, Renter can cancel pending)
router.patch('/status/:id', verifyToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { bookingStatus } = req.body; // 'pending', 'confirmed', 'completed', 'cancelled'

    if (!['pending', 'confirmed', 'completed', 'cancelled'].includes(bookingStatus)) {
      return res.status(400).send({ message: 'Invalid booking status value.' });
    }

    if (!ObjectId.isValid(id)) {
      return res.status(400).send({ message: 'Invalid booking ID.' });
    }

    const db = getDb();
    const existing = await db.collection('bookings').findOne({ _id: new ObjectId(id) });
    if (!existing) {
      return res.status(404).send({ message: 'Booking not found.' });
    }

    const userEmail = req.user.email.toLowerCase();
    const userRole = (req.user.role || '').toLowerCase();
    const isAdmin = userRole === 'admin';
    const isOwner = existing.ownerEmail === userEmail;
    const isCustomerCancel =
      existing.customerEmail === userEmail &&
      bookingStatus === 'cancelled' &&
      existing.bookingStatus === 'pending';

    if (!isAdmin && !isOwner && !isCustomerCancel) {
      return res.status(403).send({ message: 'Forbidden. You do not have permission to update this booking status.' });
    }

    // Restore equipment stock once when a paid booking completes or cancels
    const shouldRestoreStock =
      ['completed', 'cancelled'].includes(bookingStatus) &&
      existing.paymentStatus === 'paid' &&
      !existing.stockRestored &&
      existing.equipmentId &&
      ObjectId.isValid(existing.equipmentId);

    const updateFields = {
      bookingStatus,
      updatedAt: new Date(),
    };
    if (bookingStatus === 'completed') updateFields.completedAt = new Date();
    if (shouldRestoreStock) updateFields.stockRestored = true;

    const result = await db.collection('bookings').findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: updateFields },
      { returnDocument: 'after' }
    );

    if (shouldRestoreStock) {
      await db.collection('equipment').updateOne(
        { _id: new ObjectId(existing.equipmentId) },
        { $inc: { availableQuantity: Math.abs(existing.requiredQuantity || 1) } }
      );
    }

    const updatedBooking = result?.value || result;

    if (bookingStatus === 'completed' && updatedBooking) {
      await sendBookingNotificationEmail({ booking: updatedBooking });
    }

    return res.send({
      message: `Booking status updated to ${bookingStatus}.`,
      booking: updatedBooking,
    });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to update booking status.', error: error.message });
  }
});

module.exports = router;
