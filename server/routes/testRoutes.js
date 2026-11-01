const express = require('express');
const router = express.Router();
const {
    getTestAllotment,
    saveTestAllotment,
    confirmTestAllotment,
    resetTestAllotment
} = require('../controllers/testAllotmentController');
const { protect } = require('../middleware/authMiddleware');
const { testOnly } = require('../middleware/testAuthMiddleware');

router.get('/allotment', protect, testOnly, getTestAllotment);
router.put('/allotment', protect, testOnly, saveTestAllotment);
router.post('/allotment/confirm', protect, testOnly, confirmTestAllotment);
router.delete('/allotment', protect, testOnly, resetTestAllotment);

module.exports = router;
