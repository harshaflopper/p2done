const express = require('express');
const router = express.Router();
const { getExams, createExam, renameExam, activateExam } = require('../controllers/examController');
const { protect, admin } = require('../middleware/authMiddleware');

router.get('/', protect, getExams);
router.post('/', protect, admin, createExam);
router.patch('/:id', protect, admin, renameExam);
router.post('/:id/activate', protect, admin, activateExam);

module.exports = router;
