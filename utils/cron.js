const cron = require('node-cron');
const { getDb } = require('../config/db');

// Automated Booking Status Update (node-cron) - Optional requirement #3
// Automatically update booking status to 'completed' when rental end date has passed
function initBookingCron() {
  console.log('⏰ Initializing automated booking status cron job...');

  // Run every 10 minutes: '*/10 * * * *'
  cron.schedule('*/10 * * * *', async () => {
    try {
      const db = getDb();
      const now = new Date();

      const result = await db.collection('bookings').updateMany(
        {
          bookingStatus: 'confirmed',
          endDate: { $lt: now }
        },
        {
          $set: {
            bookingStatus: 'completed',
            completedAt: now,
            autoUpdatedByCron: true,
          }
        }
      );

      if (result.modifiedCount > 0) {
        console.log(`[Cron Job] Automatically marked ${result.modifiedCount} overdue booking(s) as completed.`);
      }
    } catch (error) {
      console.error('[Cron Job Error] Failed to update overdue bookings:', error.message);
    }
  });
}

module.exports = { initBookingCron };
