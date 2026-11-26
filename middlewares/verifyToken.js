const jwt = require('jsonwebtoken');

const verifyToken = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).send({ message: 'Unauthorized access. No token provided.' });
  }

  const token = authHeader.split(' ')[1];
  jwt.verify(token, process.env.JWT_SECRET || 'hireloop_secure_jwt_secret_key_production_2026', (err, decoded) => {
    if (err) {
      return res.status(401).send({ message: 'Unauthorized access. Invalid or expired token.' });
    }
    req.user = decoded;
    next();
  });
};

module.exports = verifyToken;
