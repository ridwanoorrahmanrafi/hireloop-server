const express = require('express');
const router = express.Router();
const { ObjectId } = require('mongodb');
const { getDb } = require('../config/db');
const verifyToken = require('../middlewares/verifyToken');
const verifyAdmin = require('../middlewares/verifyAdmin');

// GET /api/users (Private - Admin gets all users)
router.get('/', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const { role, search } = req.query;
    const query = {};

    if (role && role !== 'All' && role !== 'all') {
      query.role = role.toLowerCase();
    }

    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      query.$or = [{ name: regex }, { email: regex }];
    }

    const db = getDb();
    const users = await db
      .collection('users')
      .find(query, { projection: { password: 0 } })
      .sort({ createdAt: -1 })
      .toArray();

    return res.send({ users });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to fetch users list.', error: error.message });
  }
});

// PATCH /api/users/role/:id (Private - Admin changes user role: Customer, Owner, Admin)
router.patch('/role/:id', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body;

    if (!['customer', 'owner', 'admin'].includes((role || '').toLowerCase())) {
      return res.status(400).send({ message: 'Invalid role. Must be customer, owner, or admin.' });
    }

    if (!ObjectId.isValid(id)) {
      return res.status(400).send({ message: 'Invalid user ID format.' });
    }

    const db = getDb();
    const result = await db.collection('users').findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: { role: role.toLowerCase(), roleUpdatedAt: new Date() } },
      { returnDocument: 'after', projection: { password: 0 } }
    );

    return res.send({
      message: `User role updated to ${role}.`,
      user: result.value || result,
    });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to update user role.', error: error.message });
  }
});

// DELETE /api/users/:id (Private - Admin deletes user)
router.delete('/:id', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(400).send({ message: 'Invalid user ID.' });
    }

    const db = getDb();
    await db.collection('users').deleteOne({ _id: new ObjectId(id) });
    return res.send({ message: 'User deleted successfully.' });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to delete user.', error: error.message });
  }
});

module.exports = router;
