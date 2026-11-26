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
const contactRoutes = require('./routes/contact.routes');

const app = express();
const PORT = process.env.PORT || 5000;

// CORS configuration (supports local dev, Vercel, and Netlify deployments)
const allowedOrigins = [
  'http://localhost:3000',
  'http://localhost:3001',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:3001',
  process.env.CLIENT_URL,
].filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (
        allowedOrigins.includes(origin) ||
        origin.endsWith('.vercel.app') ||
        origin.endsWith('.netlify.app')
      ) {
        return callback(null, true);
      }
      return callback(null, true);
    },
    credentials: true,
  })
);

// Stripe webhook requires raw body for signature verification before JSON parsing
app.use('/api/payments/webhook', express.raw({ type: 'application/json' }));

app.use(express.json());

// API Health Check & Welcome Route (always reachable even before DB check)
app.get('/', async (req, res) => {
  let dbConnected = false;
  let dbError = null;
  try {
    await connectDB();
    dbConnected = true;
  } catch (e) {
    dbError = e.message;
  }
  res.send({
    status: 'online',
    service: 'HireLoop (Equipment Rental Platform) API Server',
    version: '1.0.0',
    dbConnected,
    ...(dbError ? { dbError } : {}),
    timestamp: new Date(),
  });
});

app.get('/api/health', async (req, res) => {
  let dbConnected = false;
  let dbError = null;
  try {
    await connectDB();
    dbConnected = true;
  } catch (e) {
    dbError = e.message;
  }
  res.send({ status: 'ok', dbConnected, ...(dbError ? { dbError } : {}), uptime: process.uptime() });
});

// Lazy DB initialization middleware for API data routes
let isSeeded = false;
app.use('/api', async (req, res, next) => {
  try {
    await connectDB();
    if (!isSeeded) {
      isSeeded = true;
      seedData().catch((err) => console.warn('Seed check notice:', err.message));
    }
    return next();
  } catch (err) {
    console.error('Database connection middleware error:', err.message);
    return res.status(503).send({
      success: false,
      message: 'Database connection unavailable. Please verify MONGODB_URI and Atlas Network Access (0.0.0.0/0).',
      reason: err.message,
    });
  }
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
app.use('/api/contact', contactRoutes);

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

// Start standalone HTTP server when executed directly (local, Render, Railway)
async function startServer() {
  try {
    await connectDB();
    console.log('📦 Database initialized.');

    await seedData();
    isSeeded = true;

    initBookingCron();

    app.listen(PORT, () => {
      console.log(`🚀 HireLoop Server running smoothly on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error.message);
    app.listen(PORT, () => {
      console.log(`⚠️ HireLoop Server started on http://localhost:${PORT} with pending DB connection.`);
    });
  }
}

if (require.main === module) {
  startServer();
}

module.exports = app;
