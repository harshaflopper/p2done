const express = require('express');
const router = express.Router();
const { getExams, createExam, renameExam, setReportTitle, setRoomList, unlockExam, lockExam, deleteExam, setLeaves, setDeptRules, setFacultyRequests } = require('../controllers/examController');
const { protect, admin } = require('../middleware/authMiddleware');

router.get('/', protect, getExams);
router.post('/', protect, admin, createExam);
router.patch('/:id', protect, admin, renameExam);
router.put('/:id/report-title', protect, admin, setReportTitle);
router.put('/:id/rooms', protect, admin, setRoomList);
router.post('/:id/unlock', protect, admin, unlockExam);
router.post('/:id/lock', protect, admin, lockExam);
router.delete('/:id', protect, admin, deleteExam);
router.put('/:id/leaves', protect, admin, setLeaves);
router.put('/:id/dept-rules', protect, admin, setDeptRules);
router.put('/:id/requests', protect, admin, setFacultyRequests);

module.exports = router;
