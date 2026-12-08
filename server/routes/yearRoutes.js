const express = require('express');
const router = express.Router();
const { getYears, createYear, getYearSummary } = require('../controllers/examController');
const { protect, admin } = require('../middleware/authMiddleware');

router.get('/', protect, getYears);
router.post('/', protect, admin, createYear);
router.get('/:label/summary', protect, getYearSummary);

module.exports = router;
