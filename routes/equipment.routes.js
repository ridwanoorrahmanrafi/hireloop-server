const express = require('express');
const router = express.Router();
const { ObjectId } = require('mongodb');
const { getDb } = require('../config/db');
const verifyToken = require('../middlewares/verifyToken');
const verifyOwner = require('../middlewares/verifyOwner');
const verifyAdmin = require('../middlewares/verifyAdmin');

// GET /api/equipment (Public - Challenge 1: Server-side search, filter, sort, pagination)
router.get('/', async (req, res) => {
  try {
    const {
      search,
      category,
      rentalType,
      availability,
      minPrice,
      maxPrice,
      sortBy,
      page = 1,
      limit = 9,
    } = req.query;

    const query = { status: 'approved' };

    // Search by equipment name or location
    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      query.$or = [{ name: regex }, { location: regex }, { brand: regex }];
    }

    // Filter by Category
    if (category && category !== 'All' && category !== 'all') {
      query.category = category;
    }

    // Filter by Rental Type (Daily, Weekly, Monthly)
    if (rentalType && rentalType !== 'All' && rentalType !== 'all') {
      query.rentalType = rentalType;
    }

    // Filter by Availability
    if (availability === 'available' || availability === 'in-stock') {
      query.availableQuantity = { $gt: 0 };
    } else if (availability === 'unavailable') {
      query.availableQuantity = { $lte: 0 };
    }

    // Filter by Price Range
    if (minPrice || maxPrice) {
      query.rentalPrice = {};
      if (minPrice && !isNaN(Number(minPrice))) {
        query.rentalPrice.$gte = Number(minPrice);
      }
      if (maxPrice && !isNaN(Number(maxPrice))) {
        query.rentalPrice.$lte = Number(maxPrice);
      }
    }

    // Sorting
    let sortOptions = { createdAt: -1 }; // default newest
    if (sortBy === 'price-low') {
      sortOptions = { rentalPrice: 1 };
    } else if (sortBy === 'price-high') {
      sortOptions = { rentalPrice: -1 };
    } else if (sortBy === 'newest') {
      sortOptions = { createdAt: -1 };
    }

    const pageNum = Math.max(1, parseInt(page));
    const limitNum = Math.max(1, parseInt(limit));
    const skip = (pageNum - 1) * limitNum;

    const db = getDb();
    const total = await db.collection('equipment').countDocuments(query);
    const equipment = await db
      .collection('equipment')
      .find(query)
      .sort(sortOptions)
      .skip(skip)
      .limit(limitNum)
      .toArray();

    return res.send({
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
      limit: limitNum,
      equipment,
    });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to fetch equipment.', error: error.message });
  }
});

// GET /api/equipment/featured (Public - 6 approved items using MongoDB limit)
router.get('/featured', async (req, res) => {
  try {
    const db = getDb();
    const featured = await db
      .collection('equipment')
      .find({ status: 'approved' })
      .sort({ createdAt: -1 })
      .limit(6)
      .toArray();

    return res.send({ equipment: featured });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to fetch featured equipment.', error: error.message });
  }
});

// GET /api/equipment/owner/my (Private - Owner)
router.get('/owner/my', verifyToken, verifyOwner, async (req, res) => {
  try {
    const db = getDb();
    const email = req.user.email.toLowerCase();
    const equipment = await db
      .collection('equipment')
      .find({ ownerEmail: email })
      .sort({ createdAt: -1 })
      .toArray();

    return res.send({ equipment });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to fetch owner equipment.', error: error.message });
  }
});

// GET /api/equipment/admin/all (Private - Admin)
router.get('/admin/all', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const { status, search } = req.query;
    const query = {};
    if (status && status !== 'all') {
      query.status = status;
    }
    if (search && search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      query.$or = [{ name: regex }, { ownerEmail: regex }, { category: regex }];
    }

    const db = getDb();
    const equipment = await db
      .collection('equipment')
      .find(query)
      .sort({ createdAt: -1 })
      .toArray();

    return res.send({ equipment });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to fetch admin equipment list.', error: error.message });
  }
});

// GET /api/equipment/:id (Public / Private details)
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(400).send({ message: 'Invalid equipment ID format.' });
    }

    const db = getDb();
    const item = await db.collection('equipment').findOne({ _id: new ObjectId(id) });
    if (!item) {
      return res.status(404).send({ message: 'Equipment not found.' });
    }

    return res.send({ equipment: item });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to fetch equipment details.', error: error.message });
  }
});

// POST /api/equipment (Private - Owner adds new equipment)
router.post('/', verifyToken, verifyOwner, async (req, res) => {
  try {
    const {
      name,
      description,
      category,
      rentalPrice,
      rentalType,
      location,
      availableQuantity,
      condition,
      brand,
      model,
      image,
      images,
      rentalTerms,
    } = req.body;

    if (!name || !category || !rentalPrice || !rentalType || !location) {
      return res.status(400).send({ message: 'Please provide all mandatory equipment fields.' });
    }

    const newEquipment = {
      name,
      description: description || '',
      category,
      rentalPrice: Number(rentalPrice),
      rentalType, // 'Daily', 'Weekly', 'Monthly'
      location,
      availableQuantity: Number(availableQuantity) || 1,
      condition: condition || 'Good',
      brand: brand || '',
      model: model || '',
      image: image || (images && images[0]) || 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=600&q=80',
      images: images || (image ? [image] : []),
      rentalTerms: rentalTerms || 'Standard equipment handling policy applies.',
      status: 'pending', // Default pending for admin approval
      ownerEmail: req.user.email.toLowerCase(),
      ownerName: req.user.name || 'Equipment Owner',
      ownerImage: req.userProfile?.image || '',
      createdAt: new Date(),
    };

    const db = getDb();
    const result = await db.collection('equipment').insertOne(newEquipment);
    newEquipment._id = result.insertedId;

    return res.status(201).send({
      message: 'Equipment listed successfully and is pending approval.',
      equipment: newEquipment,
    });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to create equipment listing.', error: error.message });
  }
});

// PATCH /api/equipment/:id (Private - Owner/Admin updates equipment)
router.patch('/:id', verifyToken, verifyOwner, async (req, res) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(400).send({ message: 'Invalid equipment ID format.' });
    }

    const db = getDb();
    const item = await db.collection('equipment').findOne({ _id: new ObjectId(id) });
    if (!item) {
      return res.status(404).send({ message: 'Equipment not found.' });
    }

    // If not admin, verify ownership
    const isAdmin = (req.user?.role || req.userProfile?.role || '').toLowerCase() === 'admin';
    if (!isAdmin && item.ownerEmail !== req.user.email.toLowerCase()) {
      return res.status(403).send({ message: 'Forbidden. You can only edit your own equipment.' });
    }

    const updateFields = { ...req.body };
    delete updateFields._id;
    delete updateFields.ownerEmail; // Keep owner intact
    if (updateFields.rentalPrice) updateFields.rentalPrice = Number(updateFields.rentalPrice);
    if (updateFields.availableQuantity !== undefined) {
      updateFields.availableQuantity = Number(updateFields.availableQuantity);
    }
    updateFields.updatedAt = new Date();

    const result = await db.collection('equipment').findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: updateFields },
      { returnDocument: 'after' }
    );

    return res.send({
      message: 'Equipment updated successfully!',
      equipment: result.value || result,
    });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to update equipment.', error: error.message });
  }
});

// PATCH /api/equipment/admin/status/:id (Private - Admin Approve/Reject)
router.patch('/admin/status/:id', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body; // 'approved' or 'rejected'

    if (!['approved', 'rejected', 'pending'].includes(status)) {
      return res.status(400).send({ message: 'Invalid status. Must be approved, rejected, or pending.' });
    }

    const db = getDb();
    const result = await db.collection('equipment').findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: { status, reviewedAt: new Date() } },
      { returnDocument: 'after' }
    );

    return res.send({
      message: `Equipment status updated to ${status}!`,
      equipment: result.value || result,
    });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to update status.', error: error.message });
  }
});

// DELETE /api/equipment/:id (Private - Owner / Admin Deletes Equipment)
router.delete('/:id', verifyToken, verifyOwner, async (req, res) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(400).send({ message: 'Invalid equipment ID format.' });
    }

    const db = getDb();
    const item = await db.collection('equipment').findOne({ _id: new ObjectId(id) });
    if (!item) {
      return res.status(404).send({ message: 'Equipment not found.' });
    }

    const isAdmin = (req.user.role || '').toLowerCase() === 'admin';
    if (!isAdmin && item.ownerEmail !== req.user.email.toLowerCase()) {
      return res.status(403).send({ message: 'Forbidden. You can only delete your own equipment.' });
    }

    await db.collection('equipment').deleteOne({ _id: new ObjectId(id) });
    return res.send({ message: 'Equipment deleted successfully.' });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to delete equipment.', error: error.message });
  }
});

module.exports = router;
