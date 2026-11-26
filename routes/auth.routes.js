const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { ObjectId } = require('mongodb');
const { getDb } = require('../config/db');
const verifyToken = require('../middlewares/verifyToken');

const JWT_SECRET = process.env.JWT_SECRET || 'hireloop_secure_jwt_secret_key_production_2026';

// Helper to generate JWT token
const generateToken = (user) => {
  return jwt.sign(
    {
      id: user._id.toString(),
      email: user.email,
      role: user.role || 'customer',
      name: user.name,
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
};

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { name, email, password, image, role } = req.body;

    if (!name || !email || !password) {
      return res.status(400).send({ message: 'Name, email, and password are required.' });
    }

    // Password validation: at least 6 characters, uppercase and lowercase letter
    const hasMinLength = password.length >= 6;
    const hasUpperCase = /[A-Z]/.test(password);
    const hasLowerCase = /[a-z]/.test(password);

    if (!hasMinLength || !hasUpperCase || !hasLowerCase) {
      return res.status(400).send({
        message: 'Password must have at least 6 characters, one uppercase letter, and one lowercase letter.'
      });
    }

    const db = getDb();
    const existingUser = await db.collection('users').findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(409).send({ message: 'User with this email already exists.' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const safeRole = role === 'owner' ? 'owner' : 'customer';

    const newUser = {
      name,
      email: email.toLowerCase(),
      password: hashedPassword,
      image: image || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80',
      role: safeRole,
      phone: '',
      address: '',
      createdAt: new Date(),
    };

    const result = await db.collection('users').insertOne(newUser);
    newUser._id = result.insertedId;

    const token = generateToken(newUser);

    const userPayload = {
      _id: newUser._id,
      name: newUser.name,
      email: newUser.email,
      image: newUser.image,
      role: newUser.role,
      phone: newUser.phone,
      address: newUser.address,
      createdAt: newUser.createdAt,
    };

    return res.status(201).send({
      message: 'Registration successful!',
      token,
      user: userPayload,
    });
  } catch (error) {
    return res.status(500).send({ message: 'Registration failed.', error: error.message });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).send({ message: 'Email and password are required.' });
    }

    const db = getDb();
    const user = await db.collection('users').findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(401).send({ message: 'Invalid email or password.' });
    }

    if (!user.password) {
      return res.status(400).send({ message: 'Please log in using Google social login.' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).send({ message: 'Invalid email or password.' });
    }

    const token = generateToken(user);

    const userPayload = {
      _id: user._id,
      name: user.name,
      email: user.email,
      image: user.image,
      role: user.role || 'customer',
      phone: user.phone || '',
      address: user.address || '',
      createdAt: user.createdAt,
    };

    return res.send({
      message: 'Login successful!',
      token,
      user: userPayload,
    });
  } catch (error) {
    return res.status(500).send({ message: 'Login failed.', error: error.message });
  }
});

// POST /api/auth/google
router.post('/google', async (req, res) => {
  try {
    const { name, email, image } = req.body;
    if (!email) {
      return res.status(400).send({ message: 'Email is required for Google login.' });
    }

    const db = getDb();
    let user = await db.collection('users').findOne({ email: email.toLowerCase() });

    if (!user) {
      const newUser = {
        name: name || 'Google User',
        email: email.toLowerCase(),
        image: image || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80',
        role: 'customer', // Default Customer role as required
        phone: '',
        address: '',
        createdAt: new Date(),
      };
      const result = await db.collection('users').insertOne(newUser);
      newUser._id = result.insertedId;
      user = newUser;
    }

    const token = generateToken(user);

    const userPayload = {
      _id: user._id,
      name: user.name,
      email: user.email,
      image: user.image,
      role: user.role || 'customer',
      phone: user.phone || '',
      address: user.address || '',
      createdAt: user.createdAt,
    };

    return res.send({
      message: 'Google login successful!',
      token,
      user: userPayload,
    });
  } catch (error) {
    return res.status(500).send({ message: 'Google authentication failed.', error: error.message });
  }
});

// GET /api/auth/me
router.get('/me', verifyToken, async (req, res) => {
  try {
    const db = getDb();
    const user = await db.collection('users').findOne(
      { email: req.user.email.toLowerCase() },
      { projection: { password: 0 } }
    );
    if (!user) {
      return res.status(404).send({ message: 'User profile not found.' });
    }
    return res.send({ user });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to retrieve profile.', error: error.message });
  }
});

// PATCH /api/auth/profile
router.patch('/profile', verifyToken, async (req, res) => {
  try {
    const { name, phone, address, image } = req.body;
    const updateDoc = {};
    if (name) updateDoc.name = name;
    if (phone !== undefined) updateDoc.phone = phone;
    if (address !== undefined) updateDoc.address = address;
    if (image) updateDoc.image = image;
    updateDoc.updatedAt = new Date();

    const db = getDb();
    const result = await db.collection('users').findOneAndUpdate(
      { email: req.user.email.toLowerCase() },
      { $set: updateDoc },
      { returnDocument: 'after', projection: { password: 0 } }
    );

    return res.send({
      message: 'Profile updated successfully!',
      user: result.value || result,
    });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to update profile.', error: error.message });
  }
});

module.exports = router;
