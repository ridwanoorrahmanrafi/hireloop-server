const express = require('express');
const router = express.Router();
const { getDb } = require('../config/db');
const verifyToken = require('../middlewares/verifyToken');

// Default initial reviews to ensure at least 4 reviews are always shown on Home Page
const defaultReviews = [
  {
    customerName: 'Sarah Jenkins',
    customerImage: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=150&q=80',
    rating: 5,
    role: 'Event Producer',
    equipmentName: 'Yamaha DZR15 Line Array Sound & Stage Package',
    comment: 'Rented stage lighting and audio gear for our annual corporate expo. Equipment arrived tested, labeled, and in pristine shape. Saved us thousands compared to buying!',
    createdAt: new Date('2026-11-10'),
  },
  {
    customerName: 'Marcus Vance',
    customerImage: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80',
    rating: 5,
    role: 'Civil Site Engineer',
    equipmentName: 'Caterpillar 320D Hydraulic Excavator',
    comment: 'The CAT Excavator ran flawlessly across our 3-week trenching project. Clear rental terms, straightforward deposit process, and fast pickup turnaround.',
    createdAt: new Date('2026-11-12'),
  },
  {
    customerName: 'Elena Rostova',
    customerImage: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80',
    rating: 5,
    role: 'Cinematographer',
    equipmentName: 'Sony FX6 Full-Frame Cinema Camera Kit',
    comment: 'HireLoop is our go-to cinema equipment marketplace. We secured Sony cinema cameras and prime lenses in hours. Highly recommended for creative studios.',
    createdAt: new Date('2026-11-15'),
  },
  {
    customerName: 'David K. Miller',
    customerImage: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=150&q=80',
    rating: 4,
    role: 'Farm Operations Lead',
    equipmentName: 'John Deere 5075E 4WD Utility Tractor',
    comment: 'Great selection of agricultural machinery. We rented a John Deere utility tractor for harvest season with no hassle. Support was responsive and transparent.',
    createdAt: new Date('2026-11-18'),
  },
];

// GET /api/reviews (Public - Supports optional ?equipmentId= filter)
router.get('/', async (req, res) => {
  try {
    const { equipmentId } = req.query;
    const db = getDb();

    if (equipmentId) {
      const itemReviews = await db
        .collection('reviews')
        .find({ equipmentId: equipmentId.toString() })
        .sort({ createdAt: -1 })
        .toArray();
      return res.send({ reviews: itemReviews });
    }

    const reviews = await db.collection('reviews').find({}).sort({ createdAt: -1 }).toArray();

    if (reviews.length === 0) {
      await db.collection('reviews').insertMany(defaultReviews);
      return res.send({ reviews: defaultReviews });
    }

    return res.send({ reviews });
  } catch (error) {
    return res.send({ reviews: req.query?.equipmentId ? [] : defaultReviews });
  }
});

// POST /api/reviews (Private - Submit a review for rented equipment)
router.post('/', verifyToken, async (req, res) => {
  try {
    const { rating, comment, equipmentName, equipmentId } = req.body;
    if (!comment || !rating) {
      return res.status(400).send({ message: 'Rating and comment are required.' });
    }

    const newReview = {
      customerName: req.user.name || 'Verified Renter',
      customerEmail: req.user.email.toLowerCase(),
      customerImage:
        req.userProfile?.image ||
        'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80',
      rating: Math.min(5, Math.max(1, Number(rating))),
      role: 'Verified Renter',
      comment: comment.trim(),
      equipmentId: equipmentId ? equipmentId.toString() : undefined,
      equipmentName: equipmentName || 'Rental Gear',
      createdAt: new Date(),
    };

    const db = getDb();
    const result = await db.collection('reviews').insertOne(newReview);
    newReview._id = result.insertedId;

    return res.status(201).send({ message: 'Review submitted successfully!', review: newReview });
  } catch (error) {
    return res.status(500).send({ message: 'Failed to submit review.', error: error.message });
  }
});

module.exports = router;
