const express = require('express');
const router = express.Router();
const { getDb } = require('../config/db');
const verifyToken = require('../middlewares/verifyToken');
const verifyAdmin = require('../middlewares/verifyAdmin');

// POST /api/contact (Public - Submit contact inquiry to database)
router.post('/', async (req, res) => {
  try {
    const { name, email, subject, message } = req.body;
    if (!name || !email || !subject || !message) {
      return res.status(400).send({ message: 'All contact form fields are required.' });
    }

    const db = getDb();
    const inquiry = {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      subject: subject.trim(),
      message: message.trim(),
      status: 'new',
      createdAt: new Date(),
    };

    const result = await db.collection('inquiries').insertOne(inquiry);
    inquiry._id = result.insertedId;

    return res.status(201).send({
      message: 'Your inquiry has been received. Our operations team will respond shortly.',
      inquiry,
    });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to submit inquiry.', error: error.message });
  }
});

// GET /api/contact (Private - Admin views inquiries)
router.get('/', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const db = getDb();
    const inquiries = await db
      .collection('inquiries')
      .find({})
      .sort({ createdAt: -1 })
      .toArray();
    return res.send({ inquiries });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to fetch inquiries.', error: error.message });
  }
});

module.exports = router;
