const { getDb } = require('../config/db');

// Renter / Customer can access renter-specific routes
const verifyRenter = async (req, res, next) => {
  try {
    const email = req.user?.email;
    if (!email) {
      return res.status(401).send({ message: 'Unauthorized access. Email not found in token.' });
    }

    const db = getDb();
    const user = await db.collection('users').findOne({ email: email.toLowerCase() });

    if (!user) {
      return res.status(404).send({ message: 'User not found in system.' });
    }

    // Customer/Renter, Owner or Admin can act as renter
    const role = (user.role || '').toLowerCase();
    if (role === 'customer' || role === 'renter' || role === 'owner' || role === 'admin') {
      req.userProfile = user;
      return next();
    }

    return res.status(403).send({ message: 'Forbidden access. Customer / Renter permission required.' });
  } catch (error) {
    return res.status(500).send({ message: 'Internal server error in role verification.', error: error.message });
  }
};

module.exports = verifyRenter;
