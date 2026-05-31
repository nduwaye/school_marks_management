const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const jwt = require('jsonwebtoken');
const db = require('./database');
const path = require('path');

const app = express();
app.use(cors());
app.use(bodyParser.json());

const SECRET_KEY = "mysecretkey";

// SERVE FRONTEND 
app.use(express.static(path.join(__dirname, '../frontend')));
app.get('/', (req, res) =>
  res.sendFile(path.join(__dirname, '../frontend/index.html'))
);

// ─────────────────────────────────────────
// LOGIN
// ─────────────────────────────────────────
app.post('/login', (req, res) => {
  const { email, name, role } = req.body;

  let table, idField;
  if      (role === 'admin')   { table = 'Admins';   idField = 'AdminID';   }
  else if (role === 'teacher') { table = 'Teachers'; idField = 'TeacherID'; }
  else if (role === 'student') { table = 'Students'; idField = 'StudentID'; }
  else if (role === 'dod')     { table = 'DODs';     idField = 'DODID';     }
  else return res.status(400).json({ message: 'Invalid role' });

  db.query(
    `SELECT * FROM ${table} WHERE Email=? AND Name=?`,
    [email, name],
    (err, results) => {
      if (err) return res.status(500).json({ message: err.message });
      if (results.length === 0)
        return res.status(401).json({ message: 'Invalid credentials' });

      const user = results[0];

      // Put Level inside the token so server always knows the teacher/student class
      const payload = { id: user[idField], role };
      if (role === 'teacher' && user.Level) payload.level = user.Level;
      if (role === 'student' && user.Level) payload.level = user.Level;

      const token = jwt.sign(payload, SECRET_KEY, { expiresIn: '1h' });

      // Also return level & name to frontend so it can display them
      res.json({
        token,
        level: user.Level || null,
        name:  user.Name
      });
    }
  );
});

// ─────────────────────────────────────────
// MIDDLEWARE
// ─────────────────────────────────────────
function verifyToken(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth) return res.status(401).json({ message: 'No token' });
  jwt.verify(auth.split(' ')[1], SECRET_KEY, (err, decoded) => {
    if (err) return res.status(403).json({ message: 'Invalid token' });
    req.user = decoded;
    next();
  });
}

function verifyAdmin(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth) return res.status(401).json({ message: 'No token' });
  jwt.verify(auth.split(' ')[1], SECRET_KEY, (err, decoded) => {
    if (err) return res.status(403).json({ message: 'Invalid token' });
    if (decoded.role !== 'admin') return res.status(403).json({ message: 'Admins only' });
    req.adminID = decoded.id;
    next();
  });
}

// ─────────────────────────────────────────
// ADMIN — ADD TEACHER  (now with Level)
// ─────────────────────────────────────────
app.post('/admin/add-teacher', verifyAdmin, (req, res) => {
  const { name, email, level } = req.body;
  if (!name || !email || !level)
    return res.status(400).json({ message: 'Name, Email and Level/Class are all required' });

  db.query(
    "INSERT INTO Teachers (Name, Email, Level) VALUES (?,?,?)",
    [name, email, level],
    (err) => {
      if (err) return res.status(500).json({ message: err.message });
      res.json({ message: `Teacher added to class ${level}` });
    }
  );
});

// ─────────────────────────────────────────
// ADMIN — ADD STUDENT  (now with Level)
// ─────────────────────────────────────────
app.post('/admin/add-student', verifyAdmin, (req, res) => {
  const { name, email, level } = req.body;
  if (!name || !email || !level)
    return res.status(400).json({ message: 'Name, Email and Level/Class are all required' });

  db.query(
    "INSERT INTO Students (Name, Email, Level) VALUES (?,?,?)",
    [name, email, level],
    (err) => {
      if (err) return res.status(500).json({ message: err.message });
      res.json({ message: `Student added to class ${level}` });
    }
  );
});

// ADMIN — ADD COURSE
app.post('/admin/add-course', verifyAdmin, (req, res) => {
  const { courseName } = req.body;
  db.query("INSERT INTO Courses (CourseName) VALUES (?)", [courseName], (err) => {
    if (err) return res.status(500).json({ message: err.message });
    res.json({ message: 'Course added' });
  });
});

// ADMIN — ASSIGN COURSE TO TEACHER (with Level)
app.post('/admin/assign-course', verifyAdmin, (req, res) => {
  const { teacherID, courseID, level } = req.body;
  if (!teacherID || !courseID || !level)
    return res.status(400).json({ message: 'TeacherID, CourseID and Level are all required' });
  db.query(
    "INSERT INTO TeacherCourses (TeacherID, CourseID, Level) VALUES (?,?,?)",
    [teacherID, courseID, level],
    (err) => {
      if (err) return res.status(500).json({ message: err.message });
      res.json({ message: `Course assigned to teacher for class ${level}` });
    }
  );
});

// ADMIN — ADD DOD
app.post('/admin/add-dod', verifyAdmin, (req, res) => {
  const { name, email } = req.body;
  if (!name || !email) return res.status(400).json({ message: 'All fields required' });
  db.query("INSERT INTO DODs (Name, Email) VALUES (?,?)", [name, email], (err) => {
    if (err) return res.status(500).json({ message: err.message });
    res.json({ message: 'DOD added successfully' });
  });
});

// ─────────────────────────────────────────
// ADMIN — LIST ALL TEACHERS
// ─────────────────────────────────────────
app.get('/admin/teachers', verifyAdmin, (req, res) => {
  db.query(
    'SELECT TeacherID, Name, Email, Level FROM Teachers ORDER BY Level, Name',
    (err, rows) => {
      if (err) return res.status(500).json({ message: err.message });
      res.json(rows);
    }
  );
});

// ADMIN — LIST ALL STUDENTS
app.get('/admin/students', verifyAdmin, (req, res) => {
  db.query(
    'SELECT StudentID, Name, Email, Level FROM Students ORDER BY Level, Name',
    (err, rows) => {
      if (err) return res.status(500).json({ message: err.message });
      res.json(rows);
    }
  );
});

// ADMIN — EDIT TEACHER
app.put('/admin/teacher/:id', verifyAdmin, (req, res) => {
  const { name, email, level } = req.body;
  if (!name || !email || !level)
    return res.status(400).json({ message: 'Name, Email and Level are required' });
  db.query(
    'UPDATE Teachers SET Name=?, Email=?, Level=? WHERE TeacherID=?',
    [name, email, level, req.params.id],
    (err, result) => {
      if (err) return res.status(500).json({ message: err.message });
      if (result.affectedRows === 0) return res.status(404).json({ message: 'Teacher not found' });
      res.json({ message: 'Teacher updated ✅' });
    }
  );
});

// ADMIN — EDIT STUDENT
app.put('/admin/student/:id', verifyAdmin, (req, res) => {
  const { name, email, level } = req.body;
  if (!name || !email || !level)
    return res.status(400).json({ message: 'Name, Email and Level are required' });
  db.query(
    'UPDATE Students SET Name=?, Email=?, Level=? WHERE StudentID=?',
    [name, email, level, req.params.id],
    (err, result) => {
      if (err) return res.status(500).json({ message: err.message });
      if (result.affectedRows === 0) return res.status(404).json({ message: 'Student not found' });
      res.json({ message: 'Student updated ✅' });
    }
  );
});

// ADMIN — DELETE TEACHER (also removes TeacherCourses + Marks)
app.delete('/admin/teacher/:id', verifyAdmin, (req, res) => {
  const id = req.params.id;
  db.query('DELETE FROM TeacherCourses WHERE TeacherID=?', [id], (err) => {
    if (err) return res.status(500).json({ message: err.message });
    db.query('DELETE FROM Marks WHERE TeacherID=?', [id], (err) => {
      if (err) return res.status(500).json({ message: err.message });
      db.query('DELETE FROM Teachers WHERE TeacherID=?', [id], (err, result) => {
        if (err) return res.status(500).json({ message: err.message });
        if (result.affectedRows === 0) return res.status(404).json({ message: 'Teacher not found' });
        res.json({ message: 'Teacher deleted successfully ✅' });
      });
    });
  });
});

// ADMIN — DELETE STUDENT (also removes Marks + ConductMarks + Attendance)
app.delete('/admin/student/:id', verifyAdmin, (req, res) => {
  const id = req.params.id;
  db.query('DELETE FROM Marks WHERE StudentID=?', [id], (err) => {
    if (err) return res.status(500).json({ message: err.message });
    db.query('DELETE FROM ConductMarks WHERE StudentID=?', [id], (err) => {
      if (err) return res.status(500).json({ message: err.message });
      db.query('DELETE FROM StudentAttendance WHERE StudentID=?', [id], (err) => {
        if (err) return res.status(500).json({ message: err.message });
        db.query('DELETE FROM Students WHERE StudentID=?', [id], (err, result) => {
          if (err) return res.status(500).json({ message: err.message });
          if (result.affectedRows === 0) return res.status(404).json({ message: 'Student not found' });
          res.json({ message: 'Student deleted successfully ✅' });
        });
      });
    });
  });
});


// ─────────────────────────────────────────
// TEACHER — GET MY COURSES & CLASSES
// Returns all (course, level) pairs assigned to this teacher
// ─────────────────────────────────────────
app.get('/teacher/my-context', verifyToken, (req, res) => {
  if (req.user.role !== 'teacher')
    return res.status(403).json({ message: 'Forbidden' });

  db.query(
    `SELECT tc.CourseID, tc.Level, c.CourseName
     FROM TeacherCourses tc
     JOIN Courses c ON tc.CourseID = c.CourseID
     WHERE tc.TeacherID = ?`,
    [req.user.id],
    (err, results) => {
      if (err) return res.status(500).json({ message: err.message });
      res.json(results);
    }
  );
});

// TEACHER — GET STUDENTS (filtered by level param)
app.get('/students', verifyToken, (req, res) => {
  if (req.user.role !== 'teacher')
    return res.status(403).json({ message: 'Forbidden' });

  const level = req.query.level || req.user.level;
  if (!level)
    return res.status(400).json({ message: 'No class specified. Contact admin.' });

  db.query(
    'SELECT StudentID, Name, Level FROM Students WHERE Level = ?',
    [level],
    (err, results) => {
      if (err) return res.status(500).json({ message: err.message });
      res.json(results);
    }
  );
});


// ─────────────────────────────────────────
// TEACHER — ADD MARK (multi-course / multi-class)
// ─────────────────────────────────────────
app.post('/marks', verifyToken, (req, res) => {
  if (req.user.role !== 'teacher')
    return res.status(403).json({ message: 'Only teachers allowed' });

  const { studentID, score, term, courseID } = req.body;

  const validTerms = [1, 2, 3];
  if (!term || !validTerms.includes(parseInt(term)))
    return res.status(400).json({ message: 'Please select a valid term (1, 2, or 3)' });
  if (!courseID)
    return res.status(400).json({ message: 'Please select a course' });

  // Verify this teacher is actually assigned to this course
  db.query(
    'SELECT CourseID, Level FROM TeacherCourses WHERE TeacherID = ? AND CourseID = ?',
    [req.user.id, courseID],
    (err, tcRows) => {
      if (err) return res.status(500).json({ message: err.message });
      if (!tcRows.length)
        return res.status(403).json({ message: 'This course is not assigned to you' });

      // Verify student exists and belongs to one of teacher's classes for this course
      db.query(
        'SELECT StudentID, Level FROM Students WHERE StudentID = ?',
        [studentID],
        (err, stuResult) => {
          if (err) return res.status(500).json({ message: err.message });
          if (!stuResult.length) return res.status(404).json({ message: 'Student not found' });

          const studentLevel = stuResult[0].Level;
          // Check teacher has this course assigned for this student's level
          const matchedRow = tcRows.find(r => r.Level === studentLevel);
          if (!matchedRow)
            return res.status(403).json({ message: `This student (class ${studentLevel}) is not in your assigned class for this course` });

          db.query(
            'INSERT INTO Marks (StudentID, TeacherID, CourseID, Score, Term) VALUES (?,?,?,?,?)',
            [studentID, req.user.id, courseID, score, parseInt(term)],
            (err) => {
              if (err) return res.status(500).json({ message: err.message });
              res.json({ message: 'Mark saved successfully ✅' });
            }
          );
        }
      );
    }
  );
});

// ─────────────────────────────────────────
// VIEW MARKS
// ─────────────────────────────────────────
app.get('/marks', verifyToken, (req, res) => {
  if (req.user.role === 'student') {
    const term = req.query.term ? parseInt(req.query.term) : null;
    const query = term
      ? `SELECT Score, Marks.Term, Courses.CourseName, Teachers.Name AS TeacherName, Students.Level
         FROM Marks
         JOIN Courses  ON Marks.CourseID  = Courses.CourseID
         JOIN Teachers ON Marks.TeacherID = Teachers.TeacherID
         JOIN Students ON Marks.StudentID = Students.StudentID
         WHERE Marks.StudentID = ? AND Marks.Term = ?`
      : `SELECT Score, Marks.Term, Courses.CourseName, Teachers.Name AS TeacherName, Students.Level
         FROM Marks
         JOIN Courses  ON Marks.CourseID  = Courses.CourseID
         JOIN Teachers ON Marks.TeacherID = Teachers.TeacherID
         JOIN Students ON Marks.StudentID = Students.StudentID
         WHERE Marks.StudentID = ?`;
    const params = term ? [req.user.id, term] : [req.user.id];
    db.query(query, params, (err, results) => {
      if (err) return res.status(500).json({ message: err.message });
      res.json(results);
    });
  }

  if (req.user.role === 'teacher') {
    const term = req.query.term ? parseInt(req.query.term) : null;
    const query = term
      ? `SELECT Marks.MarkID, Students.Name, Students.Level, Score, Marks.Term, Courses.CourseName
         FROM Marks
         JOIN Students ON Marks.StudentID = Students.StudentID
         JOIN Courses  ON Marks.CourseID  = Courses.CourseID
         WHERE Marks.TeacherID = ? AND Marks.Term = ?`
      : `SELECT Marks.MarkID, Students.Name, Students.Level, Score, Marks.Term, Courses.CourseName
         FROM Marks
         JOIN Students ON Marks.StudentID = Students.StudentID
         JOIN Courses  ON Marks.CourseID  = Courses.CourseID
         WHERE Marks.TeacherID = ?`;
    const params = term ? [req.user.id, term] : [req.user.id];
    db.query(query, params, (err, results) => {
      if (err) return res.status(500).json({ message: err.message });
      res.json(results);
    });
  }
});

// COURSES
app.get('/courses', (req, res) => {
  db.query('SELECT * FROM Courses', (err, results) => res.json(results));
});

// ─────────────────────────────────────────
// ATTENDANCE
// ─────────────────────────────────────────
app.post('/attendance/student', verifyToken, (req, res) => {
  if (req.user.role !== 'dod') return res.status(403).json({ message: 'Only DOD allowed' });
  const { studentID, status } = req.body;
  db.query(
    "INSERT INTO StudentAttendance (StudentID, Date, Status) VALUES (?, CURDATE(), ?)",
    [studentID, status],
    (err) => {
      if (err) return res.status(500).json({ message: err.message });
      res.json({ message: 'Attendance recorded' });
    }
  );
});

app.post('/attendance/teacher', verifyToken, (req, res) => {
  if (req.user.role !== 'dod') return res.status(403).json({ message: 'Only DOD allowed' });
  const { teacherID, status } = req.body;
  db.query(
    "INSERT INTO TeacherAttendance (TeacherID, Date, Status) VALUES (?, CURDATE(), ?)",
    [teacherID, status],
    (err) => {
      if (err) return res.status(500).json({ message: err.message });
      res.json({ message: 'Attendance recorded' });
    }
  );
});

app.get('/dod/students', verifyToken, (req, res) => {
  if (req.user.role !== 'dod') return res.status(403).json({ message: 'Only DOD allowed' });
  const { level } = req.query;
  const query = level
    ? 'SELECT StudentID, Name, Level FROM Students WHERE Level = ? ORDER BY Name'
    : 'SELECT StudentID, Name, Level FROM Students ORDER BY Level, Name';
  const params = level ? [level] : [];
  db.query(query, params, (err, results) => {
    if (err) return res.status(500).json({ message: err.message });
    res.json(results);
  });
});

app.get('/dod/teachers', verifyToken, (req, res) => {
  if (req.user.role !== 'dod') return res.status(403).json({ message: 'Only DOD allowed' });
  db.query("SELECT TeacherID, Name, Level FROM Teachers", (err, results) => {
    if (err) return res.status(500).json({ message: err.message });
    res.json(results);
  });
});

app.get('/attendance/students', verifyToken, (req, res) => {
  db.query(`
    SELECT sa.AttendanceID, Students.Name, Students.Level, sa.Date, sa.Status
    FROM StudentAttendance sa
    JOIN Students ON Students.StudentID = sa.StudentID
    ORDER BY Date DESC
  `, (err, results) => {
    if (err) return res.status(500).json({ message: err.message });
    res.json(results);
  });
});

// DOD — CHECK today's attendance count for a class
app.get('/attendance/students/today', verifyToken, (req, res) => {
  if (req.user.role !== 'dod') return res.status(403).json({ message: 'DOD only' });
  const { level } = req.query;
  if (!level) return res.status(400).json({ message: 'Level required' });
  db.query(
    `SELECT COUNT(*) AS count
     FROM StudentAttendance sa
     JOIN Students s ON s.StudentID = sa.StudentID
     WHERE s.Level = ? AND DATE(sa.Date) = CURDATE()`,
    [level],
    (err, rows) => {
      if (err) return res.status(500).json({ message: err.message });
      res.json({ count: rows[0].count });
    }
  );
});

// DOD — DELETE all of today's attendance for a class
app.delete('/attendance/students/today', verifyToken, (req, res) => {
  if (req.user.role !== 'dod') return res.status(403).json({ message: 'DOD only' });
  const { level } = req.query;
  if (!level) return res.status(400).json({ message: 'Level required' });
  db.query(
    `DELETE sa FROM StudentAttendance sa
     JOIN Students s ON s.StudentID = sa.StudentID
     WHERE s.Level = ? AND DATE(sa.Date) = CURDATE()`,
    [level],
    (err, result) => {
      if (err) return res.status(500).json({ message: err.message });
      res.json({ message: `Deleted ${result.affectedRows} record(s) for Class ${level} ✅` });
    }
  );
});

// DOD — EDIT student attendance
app.put('/attendance/student/:id', verifyToken, (req, res) => {
  if (req.user.role !== 'dod') return res.status(403).json({ message: 'DOD only' });
  const { status } = req.body;
  if (!['Present','Absent','Late'].includes(status))
    return res.status(400).json({ message: 'Invalid status' });
  db.query(
    'UPDATE StudentAttendance SET Status=? WHERE AttendanceID=?',
    [status, req.params.id],
    (err, result) => {
      if (err) return res.status(500).json({ message: err.message });
      if (!result.affectedRows) return res.status(404).json({ message: 'Record not found' });
      res.json({ message: 'Attendance updated ✅' });
    }
  );
});

// DOD — DELETE student attendance
app.delete('/attendance/student/:id', verifyToken, (req, res) => {
  if (req.user.role !== 'dod') return res.status(403).json({ message: 'DOD only' });
  db.query(
    'DELETE FROM StudentAttendance WHERE AttendanceID=?',
    [req.params.id],
    (err, result) => {
      if (err) return res.status(500).json({ message: err.message });
      if (!result.affectedRows) return res.status(404).json({ message: 'Record not found' });
      res.json({ message: 'Attendance deleted ✅' });
    }
  );
});

app.get('/attendance/teachers', verifyToken, (req, res) => {
  db.query(`
    SELECT ta.AttendanceID, Teachers.Name, ta.Date, ta.Status
    FROM TeacherAttendance ta
    JOIN Teachers ON Teachers.TeacherID = ta.TeacherID
    ORDER BY Date DESC
  `, (err, results) => {
    if (err) return res.status(500).json({ message: err.message });
    res.json(results);
  });
});

// DOD — EDIT teacher attendance
app.put('/attendance/teacher/:id', verifyToken, (req, res) => {
  if (req.user.role !== 'dod') return res.status(403).json({ message: 'DOD only' });
  const { status } = req.body;
  if (!['Present','Absent','Late'].includes(status))
    return res.status(400).json({ message: 'Invalid status' });
  db.query(
    'UPDATE TeacherAttendance SET Status=? WHERE AttendanceID=?',
    [status, req.params.id],
    (err, result) => {
      if (err) return res.status(500).json({ message: err.message });
      if (!result.affectedRows) return res.status(404).json({ message: 'Record not found' });
      res.json({ message: 'Attendance updated ✅' });
    }
  );
});

// DOD — DELETE teacher attendance
app.delete('/attendance/teacher/:id', verifyToken, (req, res) => {
  if (req.user.role !== 'dod') return res.status(403).json({ message: 'DOD only' });
  db.query(
    'DELETE FROM TeacherAttendance WHERE AttendanceID=?',
    [req.params.id],
    (err, result) => {
      if (err) return res.status(500).json({ message: err.message });
      if (!result.affectedRows) return res.status(404).json({ message: 'Record not found' });
      res.json({ message: 'Attendance deleted ✅' });
    }
  );
});

// ─────────────────────────────────────────
// TEACHER — EDIT MARK
// ─────────────────────────────────────────
app.put('/marks/:id', verifyToken, (req, res) => {
  if (req.user.role !== 'teacher')
    return res.status(403).json({ message: 'Only teachers allowed' });

  const markID   = req.params.id;
  const { score, term } = req.body;

  if (score === undefined || score < 0 || score > 100)
    return res.status(400).json({ message: 'Score must be between 0 and 100' });

  const validTerms = [1, 2, 3];
  if (!term || !validTerms.includes(parseInt(term)))
    return res.status(400).json({ message: 'Please select a valid term (1, 2, or 3)' });

  // Security: only update marks that belong to THIS teacher
  db.query(
    'SELECT TeacherID FROM Marks WHERE MarkID = ?',
    [markID],
    (err, results) => {
      if (err)  return res.status(500).json({ message: err.message });
      if (!results.length) return res.status(404).json({ message: 'Mark not found' });
      if (results[0].TeacherID !== req.user.id)
        return res.status(403).json({ message: 'You can only edit your own marks' });

      db.query(
        'UPDATE Marks SET Score = ?, Term = ? WHERE MarkID = ?',
        [parseFloat(score), parseInt(term), markID],
        (err) => {
          if (err) return res.status(500).json({ message: err.message });
          res.json({ message: 'Mark updated successfully ✅' });
        }
      );
    }
  );
});

// ─────────────────────────────────────────
// STUDENT — GET OWN CONDUCT MARKS
// ─────────────────────────────────────────
app.get('/student/conduct', verifyToken, (req, res) => {
  if (req.user.role !== 'student')
    return res.status(403).json({ message: 'Students only' });

  db.query(
    `SELECT Term, Score, Note
     FROM ConductMarks
     WHERE StudentID = ?
     ORDER BY Term`,
    [req.user.id],
    (err, results) => {
      if (err) return res.status(500).json({ message: err.message });
      // compute totals
      const t1  = results.find(r => r.Term === 1) || null;
      const t2  = results.find(r => r.Term === 2) || null;
      const t3  = results.find(r => r.Term === 3) || null;
      const total = (t1 ? parseFloat(t1.Score) : 0)
                  + (t2 ? parseFloat(t2.Score) : 0)
                  + (t3 ? parseFloat(t3.Score) : 0);
      res.json({
        terms: results,
        t1: t1 ? parseFloat(t1.Score) : null,
        t2: t2 ? parseFloat(t2.Score) : null,
        t3: t3 ? parseFloat(t3.Score) : null,
        total:    parseFloat(total.toFixed(1)),
        maxTotal: 120,
        maxPerTerm: 40
      });
    }
  );
});


// Returns student's rank among all students in same class+term
// ─────────────────────────────────────────
app.get('/student/rank', verifyToken, (req, res) => {
  if (req.user.role !== 'student')
    return res.status(403).json({ message: 'Students only' });

  const term = req.query.term ? parseInt(req.query.term) : null;

  // Step 1: get this student's level
  db.query(
    'SELECT Level FROM Students WHERE StudentID = ?',
    [req.user.id],
    (err, stuRows) => {
      if (err)  return res.status(500).json({ message: err.message });
      if (!stuRows.length) return res.status(404).json({ message: 'Student not found' });

      const level = stuRows[0].Level;
      if (!level) return res.json({ rank: null, total: null, average: null, classAverage: null });

      // Step 2: get average score per student in the same class
      const termFilter = term ? 'AND m.Term = ?' : '';
      const params = term ? [level, term] : [level];

      db.query(
        `SELECT m.StudentID,
                AVG(m.Score) AS avg_score,
                SUM(m.Score) AS total_score,
                COUNT(m.Score) AS num_subjects
         FROM Marks m
         JOIN Students s ON m.StudentID = s.StudentID
         WHERE s.Level = ? ${termFilter}
         GROUP BY m.StudentID
         ORDER BY avg_score DESC`,
        params,
        (err, rows) => {
          if (err) return res.status(500).json({ message: err.message });
          if (!rows.length) return res.json({ rank: null, total: 0, myAverage: null, classAverage: null });

          const myRow  = rows.find(r => r.StudentID === req.user.id);
          const rank   = rows.findIndex(r => r.StudentID === req.user.id) + 1;
          const total  = rows.length;
          const classAvg = rows.reduce((s, r) => s + parseFloat(r.avg_score), 0) / rows.length;

          res.json({
            rank:         myRow ? rank : null,
            total,
            myAverage:    myRow ? parseFloat(parseFloat(myRow.avg_score).toFixed(1)) : null,
            myTotal:      myRow ? parseInt(myRow.total_score) : null,
            numSubjects:  myRow ? parseInt(myRow.num_subjects) : null,
            classAverage: parseFloat(classAvg.toFixed(1)),
            level
          });
        }
      );
    }
  );
});

// ─────────────────────────────────────────
// ADMIN — GET STUDENTS BY CLASS
// ─────────────────────────────────────────
app.get('/admin/students-by-class', verifyAdmin, (req, res) => {
  const { level } = req.query;
  if (!level) return res.status(400).json({ message: 'Level required' });
  db.query(
    'SELECT StudentID, Name, Level FROM Students WHERE Level = ? ORDER BY Name',
    [level],
    (err, results) => {
      if (err) return res.status(500).json({ message: err.message });
      res.json(results);
    }
  );
});

// ─────────────────────────────────────────
// ADMIN — RECORD STUDENT ATTENDANCE
// ─────────────────────────────────────────
app.post('/admin/attendance/student', verifyAdmin, (req, res) => {
  const { studentID, status } = req.body;
  if (!studentID || !status) return res.status(400).json({ message: 'studentID and status required' });
  db.query(
    "INSERT INTO StudentAttendance (StudentID, Date, Status) VALUES (?, CURDATE(), ?)",
    [studentID, status],
    (err) => {
      if (err) return res.status(500).json({ message: err.message });
      res.json({ message: 'Attendance recorded ✅' });
    }
  );
});

// ADMIN — GET STUDENT ATTENDANCE (optional filter by level)
app.get('/admin/attendance/students', verifyAdmin, (req, res) => {
  const { level } = req.query;
  const query = level
    ? `SELECT s.Name, s.Level, sa.Date, sa.Status
       FROM StudentAttendance sa JOIN Students s ON s.StudentID = sa.StudentID
       WHERE s.Level = ? ORDER BY sa.Date DESC`
    : `SELECT s.Name, s.Level, sa.Date, sa.Status
       FROM StudentAttendance sa JOIN Students s ON s.StudentID = sa.StudentID
       ORDER BY sa.Date DESC`;
  const params = level ? [level] : [];
  db.query(query, params, (err, results) => {
    if (err) return res.status(500).json({ message: err.message });
    res.json(results);
  });
});

// ─────────────────────────────────────────
// DOD — CONDUCT / BEHAVIOUR MARKS
// Max 40 per term (3 terms = 120 total for full year)
// ─────────────────────────────────────────

// Table needed:
// CREATE TABLE ConductMarks (
//   ConductID INT AUTO_INCREMENT PRIMARY KEY,
//   StudentID INT NOT NULL,
//   DodID INT NOT NULL,
//   Score DECIMAL(5,2) NOT NULL,
//   Term TINYINT NOT NULL,
//   Note VARCHAR(255) DEFAULT '',
//   CreatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
// );

app.post('/dod/conduct-mark', verifyToken, (req, res) => {
  if (req.user.role !== 'dod') return res.status(403).json({ message: 'DOD only' });

  const { studentID, score, term, note } = req.body;

  if (!studentID || score === undefined || !term)
    return res.status(400).json({ message: 'studentID, score and term are required' });
  if (![1, 2, 3].includes(parseInt(term)))
    return res.status(400).json({ message: 'Term must be 1, 2, or 3' });
  if (parseFloat(score) < 0 || parseFloat(score) > 40)
    return res.status(400).json({ message: 'Conduct score must be between 0 and 40 per term' });

  // Check if this student already has a conduct mark for this term — update if so
  db.query(
    'SELECT ConductID FROM ConductMarks WHERE StudentID = ? AND Term = ?',
    [studentID, parseInt(term)],
    (err, existing) => {
      if (err) return res.status(500).json({ message: err.message });

      if (existing.length > 0) {
        // UPDATE existing
        db.query(
          'UPDATE ConductMarks SET Score=?, DodID=?, Note=? WHERE StudentID=? AND Term=?',
          [parseFloat(score), req.user.id, note || '', studentID, parseInt(term)],
          (err) => {
            if (err) return res.status(500).json({ message: err.message });
            res.json({ message: `Conduct mark updated for Term ${term} ✅` });
          }
        );
      } else {
        // INSERT new
        db.query(
          'INSERT INTO ConductMarks (StudentID, DodID, Score, Term, Note) VALUES (?,?,?,?,?)',
          [studentID, req.user.id, parseFloat(score), parseInt(term), note || ''],
          (err) => {
            if (err) return res.status(500).json({ message: err.message });
            res.json({ message: `Conduct mark saved for Term ${term} ✅` });
          }
        );
      }
    }
  );
});

// DOD — GET CONDUCT MARKS (all students or by studentID)
app.get('/dod/conduct-marks', verifyToken, (req, res) => {
  if (req.user.role !== 'dod' && req.user.role !== 'student' && req.user.role !== 'admin')
    return res.status(403).json({ message: 'Access denied' });

  const studentID = req.query.studentID || (req.user.role === 'student' ? req.user.id : null);

  const query = studentID
    ? `SELECT cm.ConductID, s.Name AS StudentName, s.Level, cm.Score, cm.Term, cm.Note, cm.CreatedAt
       FROM ConductMarks cm JOIN Students s ON cm.StudentID = s.StudentID
       WHERE cm.StudentID = ? ORDER BY cm.Term`
    : `SELECT cm.ConductID, s.Name AS StudentName, s.Level, cm.Score, cm.Term, cm.Note, cm.CreatedAt
       FROM ConductMarks cm JOIN Students s ON cm.StudentID = s.StudentID
       ORDER BY s.Level, s.Name, cm.Term`;

  const params = studentID ? [studentID] : [];
  db.query(query, params, (err, results) => {
    if (err) return res.status(500).json({ message: err.message });

    // Add computed full-year total per student
    res.json(results);
  });
});

// DOD — GET ALL STUDENTS (with level filter)
app.get('/dod/students-by-class', verifyToken, (req, res) => {
  if (req.user.role !== 'dod') return res.status(403).json({ message: 'DOD only' });
  const { level } = req.query;
  const query = level
    ? 'SELECT StudentID, Name, Level FROM Students WHERE Level = ? ORDER BY Name'
    : 'SELECT StudentID, Name, Level FROM Students ORDER BY Level, Name';
  const params = level ? [level] : [];
  db.query(query, params, (err, results) => {
    if (err) return res.status(500).json({ message: err.message });
    res.json(results);
  });
});

// START
app.listen(3000, () => console.log("Server running on http://localhost:3000"));