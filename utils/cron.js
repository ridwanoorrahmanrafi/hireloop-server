const cron = require('node-cron');
const { ObjectId } = require('mongodb');
const { getDb } = require('../config/db');
const { sendBookingNotificationEmail } = require('./email');

// Automated Booking Status Update (node-cron) - Optional requirement #3
// Automatically update booking status to 'completed' when rental end date has passed and restore stock
function initBookingCron() {
  console.log('⏰ Initializing automated booking status cron job...');

  // Run every 10 minutes: '*/10 * * * *'
  cron.schedule('*/10 * * * *', async () => {
    try {
      const db = getDb();
      const now = new Date();

      const overdueBookings = await db
        .collection('bookings')
        .find({
          bookingStatus: 'confirmed',
          endDate: { $lt: now },
        })
        .toArray();

      if (overdueBookings.length === 0) return;

      for (const booking of overdueBookings) {
        const shouldRestore =
          booking.paymentStatus === 'paid' &&
          !booking.stockRestored &&
          booking.equipmentId &&
          ObjectId.isValid(booking.equipmentId);

        await db.collection('bookings').updateOne(
          { _id: booking._id },
          {
            $set: {
              bookingStatus: 'completed',
              completedAt: now,
              autoUpdatedByCron: true,
              ...(shouldRestore ? { stockRestored: true } : {}),
            },
          }
        );

        if (shouldRestore) {
          await db.collection('equipment').updateOne(
            { _id: new ObjectId(booking.equipmentId) },
            { $inc: { availableQuantity: Math.abs(booking.requiredQuantity || 1) } }
          );
        }

        await sendBookingNotificationEmail({ booking });
      }

      console.log(`[Cron Job] Automatically completed ${overdueBookings.length} overdue booking(s).`);
    } catch (error) {
      console.error('[Cron Job Error] Failed to update overdue bookings:', error.message);
    }
  });
}

module.exports = { initBookingCron };
