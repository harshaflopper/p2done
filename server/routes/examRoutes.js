const express = require('express');
const router = express.Router();
const { getExams, createExam, renameExam, unlockExam, lockExam, deleteExam } = require('../controllers/examController');
const { protect, admin } = require('../middleware/authMiddleware');

router.get('/', protect, getExams);
router.post('/', protect, admin, createExam);
router.patch('/:id', protect, admin, renameExam);
router.post('/:id/unlock', protect, admin, unlockExam);
router.post('/:id/lock', protect, admin, lockExam);
router.delete('/:id', protect, admin, deleteExam);

module.exports = router;
