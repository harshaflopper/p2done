const express = require('express');
const router = express.Router();
const {
    getFaculty,
    addFaculty,
    updateFaculty,
    deleteFaculty,
    toggleStatus,
    setDepartmentStatus,
    deleteDepartmentFaculty,
    getDepartments,
    importDepartmentFaculty,
    addAdjustment,
    removeAdjustment
} = require('../controllers/facultyController');
const { protect, admin } = require('../middleware/authMiddleware');

router.get('/', protect, getFaculty);
router.get('/departments', protect, getDepartments);
router.post('/', protect, admin, addFaculty);
router.post('/import', protect, admin, importDepartmentFaculty);
// Department-wide routes must come before '/:id' so 'department' is not read as an id
router.patch('/department/status', protect, admin, setDepartmentStatus);
router.delete('/department', protect, admin, deleteDepartmentFaculty);
router.put('/:id', protect, admin, updateFaculty);
router.post('/:id/adjustments', protect, admin, addAdjustment);
router.delete('/:id/adjustments/:adjId', protect, admin, removeAdjustment);
router.delete('/:id', protect, admin, deleteFaculty);
router.patch('/:id/toggle', protect, admin, toggleStatus);

module.exports = router;
