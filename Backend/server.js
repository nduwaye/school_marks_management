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
// LOGIN 
app.post('/login', (req, res) => {
  const { email, name, role } = req.body;

  let table, idField;

if (role === 'admin') {
    table = 'Admins';
    idField = 'AdminID';
} 
else if (role === 'teacher') {
    table = 'Teachers';
    idField = 'TeacherID';
} 
else if (role === 'student') {
    table = 'Students';
    idField = 'StudentID';
}
else if (role === 'dod') {
    table = 'DODs';
    idField = 'DODID';
}
else {
    return res.status(400).json({ message: 'Invalid role' });
}
  db.query(
    `SELECT * FROM ${table} WHERE Email=? AND Name=?`,
    [email, name],
    (err, results) => {
      if (err) return res.status(500).json({ message: err.message });
      if (results.length === 0)
        return res.status(401).json({ message: 'Invalid credentials' });

      const token = jwt.sign(
        { id: results[0][idField], role },
        SECRET_KEY,
        { expiresIn: '1h' }
      );

      res.json({ token });
    }
  );
});

//TOKEN VERIFY 
function verifyToken(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ message: 'No token' });

  const token = authHeader.split(' ')[1];

  jwt.verify(token, SECRET_KEY, (err, decoded) => {
    if (err) return res.status(403).json({ message: 'Invalid token' });

    req.user = decoded;
    next();
  });
}

// ADMIN VERIFY 
function verifyAdmin(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ message: 'No token' });

  const token = authHeader.split(' ')[1];

  jwt.verify(token, SECRET_KEY, (err, decoded) => {
    if (err) return res.status(403).json({ message: 'Invalid token' });
    if (decoded.role !== 'admin')
      return res.status(403).json({ message: 'Admins only' });

    req.adminID = decoded.id;
    next();
  });
}

// ADD TEACHER
app.post('/admin/add-teacher', verifyAdmin, (req, res) => {
  const { name, email } = req.body;

  db.query(
    "INSERT INTO Teachers (Name, Email) VALUES (?,?)",
    [name, email],
    (err) => {
      if (err) return res.status(500).json({ message: err.message });
      res.json({ message: 'Teacher added' });
    }
  );
});

// ADD STUDENT
app.post('/admin/add-student', verifyAdmin, (req, res) => {
  const { name, email } = req.body;

  db.query(
    "INSERT INTO Students (Name, Email) VALUES (?,?)",
    [name, email],
    (err) => {
      if (err) return res.status(500).json({ message: err.message });
      res.json({ message: 'Student added' });
    }
  );
});

// ADD COURSE
app.post('/admin/add-course', verifyAdmin, (req, res) => {
  const { courseName } = req.body;

  db.query(
    "INSERT INTO Courses (CourseName) VALUES (?)",
    [courseName],
    (err) => {
      if (err) return res.status(500).json({ message: err.message });
      res.json({ message: 'Course added' });
    }
  );
});

// ASSIGN COURSE TO TEACHER
app.post('/admin/assign-course', verifyAdmin, (req, res) => {
  const { teacherID, courseID } = req.body;

  db.query(
    "INSERT INTO TeacherCourses (TeacherID, CourseID) VALUES (?,?)",
    [teacherID, courseID],
    (err) => {
      if (err) return res.status(500).json({ message: err.message });
      res.json({ message: 'Course assigned to teacher' });
    }
  );
});
//ADDING DOD
// ADD DOD
app.post('/admin/add-dod', verifyAdmin, (req, res) => {

  const { name, email } = req.body;

  if(!name || !email)
    return res.status(400).json({message:'All fields required'});

  db.query(
    "INSERT INTO DODs (Name, Email) VALUES (?,?)",
    [name, email],
    (err)=>{
      if(err) return res.status(500).json({message:err.message});
      res.json({message:'DOD added successfully'});
    }
  );

});
//TEACHER ADD MARK 
app.post('/marks', verifyToken, (req, res) => {
  if (req.user.role !== 'teacher')
    return res.status(403).json({ message: 'Only teachers allowed' });

  const { studentID, score } = req.body;

  db.query(
    'SELECT CourseID FROM TeacherCourses WHERE TeacherID=?',
    [req.user.id],
    (err, result) => {
      const courseID = result[0].CourseID;

      db.query(
        'INSERT INTO Marks (StudentID, TeacherID, CourseID, Score) VALUES (?,?,?,?)',
        [studentID, req.user.id, courseID, score],
        (err) => {
          if (err) return res.status(500).json({ message: err.message });
          res.json({ message: 'Mark added' });
        }
      );
    }
  );
});

//VIEW MARKS 
app.get('/marks', verifyToken, (req, res) => {

  if (req.user.role === 'student') {
    db.query(
      `SELECT Score, Courses.CourseName, Teachers.Name AS TeacherName
       FROM Marks
       JOIN Courses ON Marks.CourseID = Courses.CourseID
       JOIN Teachers ON Marks.TeacherID = Teachers.TeacherID
       WHERE Marks.StudentID=?`,
      [req.user.id],
      (err, results) => res.json(results)
    );
  }

  if (req.user.role === 'teacher') {
    db.query(
      `SELECT Students.Name, Score
       FROM Marks
       JOIN Students ON Marks.StudentID = Students.StudentID
       WHERE Marks.TeacherID=?`,
      [req.user.id],
      (err, results) => res.json(results)
    );
  }
});

// OTHERS 

app.get('/courses', (req, res) => {
  db.query('SELECT * FROM Courses', (err, results) => res.json(results));
});

app.get('/students', verifyToken, (req, res) => {
  if (req.user.role !== 'teacher')
    return res.status(403).json({ message: 'Forbidden' });

  db.query('SELECT StudentID, Name FROM Students',
    (err, results) => res.json(results)
  );
});
//student attendence
app.post('/attendance/student', verifyToken, (req,res)=>{

 if(req.user.role !== 'dod')
   return res.status(403).json({message:'Only DOD allowed'});

 const {studentID, status} = req.body;

 db.query(
   "INSERT INTO StudentAttendance (StudentID, Date, Status) VALUES (?, CURDATE(), ?)",
   [studentID, status],
   (err)=>{
      if(err) return res.status(500).json({message:err.message});
      res.json({message:'Attendance recorded'});
   }
 );

});
//teacher attendence
app.post('/attendance/teacher', verifyToken, (req,res)=>{

 if(req.user.role !== 'dod')
   return res.status(403).json({message:'Only DOD allowed'});

 const {teacherID, status} = req.body;

 db.query(
   "INSERT INTO TeacherAttendance (TeacherID, Date, Status) VALUES (?, CURDATE(), ?)",
   [teacherID, status],
   (err)=>{
      if(err) return res.status(500).json({message:err.message});
      res.json({message:'Attendance recorded'});
   }
 );

});
//,,,,,,,,,,,,,,,,,,
app.get('/dod/students', verifyToken, (req,res)=>{

 if(req.user.role !== 'dod')
   return res.status(403).json({message:'Only DOD allowed'});

 db.query("SELECT StudentID, Name FROM Students",
 (err,results)=>{
    if(err) return res.status(500).json({message:err.message});
    res.json(results);
 });

});
//...................
app.get('/dod/teachers', verifyToken, (req,res)=>{

 if(req.user.role !== 'dod')
   return res.status(403).json({message:'Only DOD allowed'});

 db.query("SELECT TeacherID, Name FROM Teachers",
 (err,results)=>{
    if(err) return res.status(500).json({message:err.message});
    res.json(results);
 });
//VIEW STUDENTSATTENDENCE
app.get('/attendance/students', verifyToken,(req,res)=>{

db.query(`
SELECT Students.Name, StudentAttendance.Date, StudentAttendance.Status
FROM StudentAttendance
JOIN Students ON Students.StudentID = StudentAttendance.StudentID
ORDER BY Date DESC
`,(err,results)=>{
if(err) return res.status(500).json({message:err.message})
res.json(results)
})

})
});
//VIEW TEACHERATTENDENCE
app.get('/attendance/teachers', verifyToken,(req,res)=>{

db.query(`
SELECT Teachers.Name, TeacherAttendance.Date, TeacherAttendance.Status
FROM TeacherAttendance
JOIN Teachers ON Teachers.TeacherID = TeacherAttendance.TeacherID
ORDER BY Date DESC
`,(err,results)=>{
if(err) return res.status(500).json({message:err.message})
res.json(results)
})

})
// START 
app.listen(3000, () =>
  console.log("Server running on http://localhost:3000")
);