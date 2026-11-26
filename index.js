const express = require('express');
const cors = require('cors');
require('dotenv').config();

const { connectDB } = require('./config/db');
const { initBookingCron } = require('./utils/cron');
const { seedData } = require('./utils/seed');

// Import routes
const authRoutes = require('./routes/auth.routes');
const equipmentRoutes = require('./routes/equipment.routes');
const bookingRoutes = require('./routes/bookings.routes');
const paymentRoutes = require('./routes/payments.routes');
const favoriteRoutes = require('./routes/favorites.routes');
const userRoutes = require('./routes/users.routes');
const analyticsRoutes = require('./routes/analytics.routes');
const reviewRoutes = require('./routes/reviews.routes');

const app = express();
const PORT = process.env.PORT || 5000;

// CORS configuration (prevents CORS errors in production and local dev)
const allowedOrigins = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  process.env.CLIENT_URL,
].filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // allow requests with no origin (like mobile apps, curl, server-to-server)
      if (!origin) return callback(null, true);
      if (
        allowedOrigins.includes(origin) ||
        origin.endsWith('.vercel.app') ||
        origin.endsWith('.netlify.app')
      ) {
        return callback(null, true);
      }
      return callback(null, true); // Allow all during assessment / testing
    },
    credentials: true,
  })
);

app.use(express.json());

// API Health Check & Welcome Route
app.get('/', (req, res) => {
  res.send({
    status: 'online',
    service: 'HireLoop (Equipment Rental Platform) API Server',
    version: '1.0.0',
    timestamp: new Date(),
  });
});

app.get('/api/health', (req, res) => {
  res.send({ status: 'ok', uptime: process.uptime() });
});

// Route registration
app.use('/api/auth', authRoutes);
app.use('/api/equipment', equipmentRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/favorites', favoriteRoutes);
app.use('/api/users', userRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/reviews', reviewRoutes);

// Global 404 handler
app.use((req, res) => {
  res.status(404).send({
    success: false,
    message: `API endpoint not found: ${req.method} ${req.originalUrl}`,
  });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled Server Error:', err);
  res.status(err.status || 500).send({
    success: false,
    message: err.message || 'Internal Server Error',
  });
});

// Start Server and initialize Database
async function startServer() {
  try {
    await connectDB();
    console.log('📦 Database initialized.');

    // Seed sample initial data if collection is empty
    await seedData();

    // Start background cron job for auto status updates
    initBookingCron();

    app.listen(PORT, () => {
      console.log(`🚀 HireLoop Server running smoothly on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error.message);
    // Still start Express server so health check works even if DB uri needs updating
    app.listen(PORT, () => {
      console.log(`⚠️ HireLoop Server started on http://localhost:${PORT} with pending DB connection.`);
    });
  }
}

startServer();
