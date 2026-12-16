const express = require('express');
const router = express.Router();
const pool = require('../config/database');
const { verifyToken, checkRole } = require('../middleware/auth');

const teacherLookupClause = 'teacher_id = $1 OR CAST(id AS TEXT) = $1 OR CAST(user_id AS TEXT) = $1';

const buildClassPayload = (teacher) => {
  const assignedStandard = teacher.assigned_standard ? Number(teacher.assigned_standard) : null;
  const assignedClass = teacher.assigned_class || '';

  return {
    teacher_id: teacher.teacher_id,
    assigned_standard: assignedStandard,
    assigned_class: assignedClass,
    assigned_academic_year: teacher.assigned_academic_year || null,
    class_name: assignedStandard && assignedClass ? `Standard ${assignedStandard} ${assignedClass}` : null,
  };
};

// ==========================================
// GET ALL TEACHERS
// ==========================================
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM teachers ORDER BY created_at DESC'
    );
    res.json({ success: true, teachers: result.rows });
  } catch (error) {
    console.error('Error fetching teachers:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ==========================================
// GET TEACHER CLASS ASSIGNMENT
// ==========================================
router.get('/:id/classes', verifyToken, checkRole('admin', 'teacher'), async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      `SELECT id, teacher_id, user_id, assigned_standard, assigned_class, assigned_academic_year
       FROM teachers
       WHERE ${teacherLookupClause}`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Teacher not found' });
    }

    const teacher = result.rows[0];

    if (req.user.role === 'teacher' && teacher.user_id !== req.user.id) {
      return res.status(403).json({ success: false, error: 'You can only access your own class assignment' });
    }

    return res.json({
      success: true,
      class_assignment: buildClassPayload(teacher),
    });
  } catch (error) {
    console.error('Error fetching teacher class assignment:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

// ==========================================
// ASSIGN / UPDATE TEACHER CLASS
// ==========================================
router.put('/:id/classes', verifyToken, checkRole('admin', 'teacher'), async (req, res) => {
  try {
    const { id } = req.params;
    const {
      assigned_standard,
      assigned_class,
      assigned_academic_year,
    } = req.body;

    if (!assigned_standard) {
      return res.status(400).json({ success: false, error: 'Assigned standard is required' });
    }

    const teacherResult = await pool.query(
      `SELECT id, teacher_id, user_id
       FROM teachers
       WHERE ${teacherLookupClause}`,
      [id]
    );

    if (teacherResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Teacher not found' });
    }

    const teacher = teacherResult.rows[0];

    if (req.user.role === 'teacher' && teacher.user_id !== req.user.id) {
      return res.status(403).json({ success: false, error: 'You can only update your own class assignment' });
    }

    const finalStandard = Number(assigned_standard);
    const finalClass = (assigned_class || 'A').trim().toUpperCase();
    const finalAcademicYear = assigned_academic_year || null;

    const result = await pool.query(
      `UPDATE teachers
       SET assigned_standard = $1,
           assigned_class = $2,
           assigned_academic_year = COALESCE($3, assigned_academic_year),
           updated_at = NOW()
       WHERE id = $4
       RETURNING id, teacher_id, assigned_standard, assigned_class, assigned_academic_year`,
      [finalStandard, finalClass, finalAcademicYear, teacher.id]
    );

    return res.json({
      success: true,
      class_assignment: buildClassPayload(result.rows[0]),
      message: `Class Standard ${finalStandard} ${finalClass} saved successfully`,
    });
  } catch (error) {
    console.error('Error updating teacher class assignment:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

// ==========================================
// GET TEACHER STUDENTS BY ASSIGNED CLASS
// ==========================================
router.get('/:id/students', verifyToken, checkRole('admin', 'teacher'), async (req, res) => {
  try {
    const { id } = req.params;
    const teacherResult = await pool.query(
      `SELECT id, teacher_id, user_id, assigned_standard, assigned_class, assigned_academic_year
       FROM teachers
       WHERE ${teacherLookupClause}`,
      [id]
    );

    if (teacherResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Teacher not found' });
    }

    const teacher = teacherResult.rows[0];

    if (req.user.role === 'teacher' && teacher.user_id !== req.user.id) {
      return res.status(403).json({ success: false, error: 'You can only access your own class students' });
    }

    if (!teacher.assigned_standard || !teacher.assigned_class) {
      return res.json({
        success: true,
        class_assignment: buildClassPayload(teacher),
        students: [],
      });
    }

    const studentResult = await pool.query(
      `SELECT *
       FROM students
       WHERE current_standard = $1
         AND current_class = $2
         AND enrollment_status = 'Active'
       ORDER BY last_name ASC, first_name ASC`,
      [teacher.assigned_standard, teacher.assigned_class]
    );

    return res.json({
      success: true,
      class_assignment: buildClassPayload(teacher),
      students: studentResult.rows,
    });
  } catch (error) {
    console.error('Error fetching teacher students:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

// ==========================================
// LINK AN EXISTING TEACHER LOGIN
// ==========================================
router.get('/linkable-accounts', verifyToken, checkRole('admin'), async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT u.id, u.username, u.email, u.first_name, u.last_name
       FROM users u
       WHERE u.role = 'teacher'
         AND NOT EXISTS (
           SELECT 1 FROM teachers t WHERE t.user_id = u.id
         )
       ORDER BY u.last_name, u.first_name, u.id`
    );
    return res.json({ success: true, accounts: result.rows });
  } catch (error) {
    console.error('Error fetching unlinked teacher accounts:', error);
    return res.status(500).json({ success: false, error: 'Failed to load teacher accounts.' });
  }
});

router.put('/:id/link-account', verifyToken, checkRole('admin'), async (req, res) => {
  const userId = Number(req.body?.user_id);
  const replaceExisting = req.body?.replace_existing === true;
  if (!Number.isSafeInteger(userId) || userId < 1) {
    return res.status(400).json({ success: false, error: 'Choose a valid teacher login account.' });
  }

  try {
    const teacherResult = await pool.query(
      `SELECT id, teacher_id, user_id
       FROM teachers
       WHERE teacher_id = $1 OR CAST(id AS TEXT) = $1`,
      [req.params.id]
    );
    if (teacherResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Teacher profile not found.' });
    }

    const teacher = teacherResult.rows[0];
    if (teacher.user_id && !replaceExisting) {
      return res.status(409).json({ success: false, error: 'This teacher profile already has a linked login.' });
    }
    if (teacher.user_id && Number(teacher.user_id) === userId) {
      return res.status(409).json({ success: false, error: 'This login is already linked to this teacher profile.' });
    }

    const accountResult = await pool.query(
      `SELECT id, username, email, first_name, last_name
       FROM users
       WHERE id = $1 AND role = 'teacher'`,
      [userId]
    );
    if (accountResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Teacher login account not found.' });
    }

    const linkedResult = await pool.query(
      'SELECT id FROM teachers WHERE user_id = $1 AND id <> $2 LIMIT 1',
      [userId, teacher.id]
    );
    if (linkedResult.rows.length > 0) {
      return res.status(409).json({ success: false, error: 'This login is already linked to another teacher profile.' });
    }

    const result = await pool.query(
      `UPDATE teachers
       SET user_id = $1, updated_at = NOW()
       WHERE id = $2
         AND (user_id IS NULL OR ($3::boolean AND user_id = $4))
       RETURNING id, teacher_id, user_id, first_name, last_name, email`,
      [userId, teacher.id, replaceExisting, teacher.user_id]
    );
    if (result.rows.length === 0) {
      return res.status(409).json({ success: false, error: 'The teacher profile changed. Refresh and try again.' });
    }

    return res.json({
      success: true,
      teacher: result.rows[0],
      account: accountResult.rows[0],
      message: 'Teacher login linked successfully.',
    });
  } catch (error) {
    console.error('Error linking teacher login:', error);
    return res.status(500).json({ success: false, error: 'Failed to link teacher login.' });
  }
});

// ==========================================
// GET TEACHER BY ID
// ==========================================
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      'SELECT * FROM teachers WHERE id = $1 OR teacher_id = $1',
      [id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Teacher not found' });
    }
    
    res.json({ success: true, teacher: result.rows[0] });
  } catch (error) {
    console.error('Error fetching teacher:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ==========================================
// CREATE TEACHER
// ==========================================
router.post('/', async (req, res) => {
  try {
    const {
      teacher_id,
      first_name,
      last_name,
      email,
      phone,
      specialization,
      qualification,
      salary,
      assigned_standard,
      assigned_class,
      assigned_academic_year,
    } = req.body;
    
    const result = await pool.query(
      `INSERT INTO teachers (
        teacher_id, first_name, last_name, email, phone, specialization, qualification, salary,
        assigned_standard, assigned_class, assigned_academic_year
      )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING *`,
      [
        teacher_id,
        first_name,
        last_name,
        email,
        phone,
        specialization,
        qualification,
        salary || 0,
        assigned_standard || null,
        assigned_class || null,
        assigned_academic_year || null,
      ]
    );
    
    res.status(201).json({ success: true, teacher: result.rows[0] });
  } catch (error) {
    console.error('Error creating teacher:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ==========================================
// UPDATE TEACHER
// ==========================================
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      first_name,
      last_name,
      email,
      phone,
      specialization,
      qualification,
      salary,
      is_active,
      assigned_standard,
      assigned_class,
      assigned_academic_year,
    } = req.body;
    
    const result = await pool.query(
      `UPDATE teachers 
       SET first_name = COALESCE($1, first_name),
           last_name = COALESCE($2, last_name),
           email = COALESCE($3, email),
           phone = COALESCE($4, phone),
           specialization = COALESCE($5, specialization),
           qualification = COALESCE($6, qualification),
           salary = COALESCE($7, salary),
           is_active = COALESCE($8, is_active),
           assigned_standard = COALESCE($9, assigned_standard),
           assigned_class = COALESCE($10, assigned_class),
           assigned_academic_year = COALESCE($11, assigned_academic_year),
           updated_at = NOW()
       WHERE teacher_id = $12 OR id = $12
       RETURNING *`,
      [
        first_name,
        last_name,
        email,
        phone,
        specialization,
        qualification,
        salary,
        is_active,
        assigned_standard,
        assigned_class,
        assigned_academic_year,
        id,
      ]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Teacher not found' });
    }
    
    res.json({ success: true, teacher: result.rows[0] });
  } catch (error) {
    console.error('Error updating teacher:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ==========================================
// DELETE TEACHER
// ==========================================
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    const result = await pool.query(
      'DELETE FROM teachers WHERE teacher_id = $1 OR id = $1 RETURNING *',
      [id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Teacher not found' });
    }
    
    res.json({ success: true, message: 'Teacher deleted successfully' });
  } catch (error) {
    console.error('Error deleting teacher:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;