const express = require('express');
const router = express.Router();
const { ObjectId } = require('mongodb');
const { getDb } = require('../config/db');
const verifyToken = require('../middlewares/verifyToken');
const verifyRenter = require('../middlewares/verifyRenter');

// GET /api/favorites (Private - Get customer's favorite equipment)
router.get('/', verifyToken, verifyRenter, async (req, res) => {
  try {
    const db = getDb();
    const email = req.user.email.toLowerCase();
    const favorites = await db
      .collection('favorites')
      .find({ userEmail: email })
      .sort({ createdAt: -1 })
      .toArray();

    return res.send({ favorites });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to fetch favorites.', error: error.message });
  }
});

// GET /api/favorites/check/:equipmentId (Private - Check if equipment is favorited)
router.get('/check/:equipmentId', verifyToken, async (req, res) => {
  try {
    const { equipmentId } = req.params;
    const db = getDb();
    const email = req.user.email.toLowerCase();
    const item = await db.collection('favorites').findOne({
      userEmail: email,
      equipmentId: equipmentId.toString(),
    });

    return res.send({ isFavorite: !!item });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to check favorite status.', error: error.message });
  }
});

// POST /api/favorites (Private - Add to favorites)
router.post('/', verifyToken, verifyRenter, async (req, res) => {
  try {
    const { equipmentId } = req.body;
    if (!equipmentId) {
      return res.status(400).send({ message: 'Equipment ID is required.' });
    }

    const db = getDb();
    const email = req.user.email.toLowerCase();

    // Check if already favorited
    const existing = await db.collection('favorites').findOne({
      userEmail: email,
      equipmentId: equipmentId.toString(),
    });

    if (existing) {
      return res.send({ message: 'Item is already in favorites.', favorite: existing });
    }

    // Lookup equipment details
    let equipment = null;
    if (ObjectId.isValid(equipmentId)) {
      equipment = await db.collection('equipment').findOne({ _id: new ObjectId(equipmentId) });
    }

    const newFavorite = {
      userEmail: email,
      equipmentId: equipmentId.toString(),
      equipmentName: equipment ? equipment.name : req.body.equipmentName || 'Equipment',
      equipmentImage: equipment ? equipment.image : req.body.equipmentImage || '',
      category: equipment ? equipment.category : req.body.category || 'General',
      rentalPrice: equipment ? equipment.rentalPrice : req.body.rentalPrice || 0,
      rentalType: equipment ? equipment.rentalType : req.body.rentalType || 'Daily',
      location: equipment ? equipment.location : req.body.location || '',
      createdAt: new Date(),
    };

    const result = await db.collection('favorites').insertOne(newFavorite);
    newFavorite._id = result.insertedId;

    return res.status(201).send({
      message: 'Added to favorites successfully!',
      favorite: newFavorite,
    });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to add to favorites.', error: error.message });
  }
});

// DELETE /api/favorites/:equipmentId (Private - Remove from favorites)
router.delete('/:equipmentId', verifyToken, verifyRenter, async (req, res) => {
  try {
    const { equipmentId } = req.params;
    const db = getDb();
    const email = req.user.email.toLowerCase();

    const result = await db.collection('favorites').deleteOne({
      userEmail: email,
      equipmentId: equipmentId.toString(),
    });

    if (result.deletedCount === 0) {
      return res.status(404).send({ message: 'Item not found in favorites.' });
    }

    return res.send({ message: 'Removed from favorites successfully.' });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to remove favorite.', error: error.message });
  }
});

module.exports = router;
