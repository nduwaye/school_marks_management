// File: student.js - Updated with Level/Class support

let marksData = [];
let studentName = '';
let studentLevel = '';

document.addEventListener('DOMContentLoaded', () => {
    checkAuth();
    loadStudentInfo();
    loadMarks();
    setupEventListeners();
});

function checkAuth() {
    const token = localStorage.getItem('token');
    const role = localStorage.getItem('role');
    if (!token || role !== 'student') {
        showToast('Please login to continue', 'error');
        setTimeout(() => { window.location.href = 'index.html'; }, 1500);
        return false;
    }
    return true;
}

function parseJwt(token) {
    try {
        const base64Url = token.split('.')[1];
        const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
        const jsonPayload = decodeURIComponent(atob(base64).split('').map(c =>
            '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)
        ).join(''));
        return JSON.parse(jsonPayload);
    } catch(e) { return null; }
}

function loadStudentInfo() {
    const name = localStorage.getItem('userName') || 'Student';
    studentName = name;
    
    const token = localStorage.getItem('token');
    const decoded = parseJwt(token);
    studentLevel = (decoded && decoded.level) ? decoded.level : 
                   (localStorage.getItem('userLevel') || '');

    document.getElementById('studentNameDisplay').textContent = name.split(' ')[0];
    document.getElementById('studentNameWelcome').textContent = name.split(' ')[0];

    if (studentLevel) {
        document.getElementById('classDisplay').textContent = 'Class ' + studentLevel;
        document.getElementById('studentLevelWelcome').textContent = studentLevel;
        document.getElementById('myClass').textContent = studentLevel;
    } else {
        document.getElementById('classDisplay').textContent = 'No class';
        document.getElementById('studentLevelWelcome').textContent = 'N/A';
        document.getElementById('myClass').textContent = 'N/A';
    }
}

async function loadMarks(term = '') {
    if (!checkAuth()) return;
    const token = localStorage.getItem('token');
    const marksList = document.getElementById('marksList');
    marksList.innerHTML = `<div class="loading-state"><div class="spinner"></div><p>Loading your marks...</p></div>`;
    try {
        const url = term ? `/marks?term=${term}` : '/marks';
        const res = await fetch(url, { headers: { 'Authorization': 'Bearer ' + token } });
        if (res.status === 401 || res.status === 403) {
            showToast('Session expired. Please login again.', 'error');
            localStorage.clear();
            setTimeout(() => window.location.href = 'index.html', 1500);
            return;
        }
        marksData = await res.json();
        if (!marksData || marksData.length === 0) {
            showEmptyState(marksList);
            // Reset stats
            ['totalCourses','averageScore','highestScore','passedCourses'].forEach(id => {
                const el = document.getElementById(id);
                if (el) el.textContent = id.includes('Score') ? '0%' : '0';
            });
        } else {
            updateStatistics(marksData);
            renderMarks(marksData);
        }
    } catch (error) {
        showToast('Failed to load marks. Please try again.', 'error');
        marksList.innerHTML = `<div class="empty-state"><i class="fas fa-exclamation-circle"></i><p>Error loading marks.</p><button onclick="loadMarks()" class="retry-btn"><i class="fas fa-redo"></i> Retry</button></div>`;
    }
}

function showEmptyState(container) {
    container.innerHTML = `<div class="empty-state"><i class="fas fa-clipboard-list"></i><p>No marks found yet</p><p class="empty-subtitle">Your marks will appear here once teachers add them</p></div>`;
}

function updateStatistics(marks) {
    const totalCourses = marks.length;
    const averageScore = marks.reduce((acc, m) => acc + m.Score, 0) / totalCourses;
    const highestScore = Math.max(...marks.map(m => m.Score));
    const passedCourses = marks.filter(m => m.Score >= 50).length;
    
    animateValue('totalCourses', 0, totalCourses, 1000);
    animateValue('averageScore', 0, parseFloat(averageScore.toFixed(1)), 1000, '%');
    animateValue('highestScore', 0, highestScore, 1000, '%');
    animateValue('passedCourses', 0, passedCourses, 1000);

    if (!studentLevel && marks[0] && marks[0].Level) {
        studentLevel = marks[0].Level;
        document.getElementById('classDisplay').textContent = 'Class ' + studentLevel;
        document.getElementById('studentLevelWelcome').textContent = studentLevel;
        document.getElementById('myClass').textContent = studentLevel;
    }
}

function animateValue(elementId, start, end, duration, suffix = '') {
    const element = document.getElementById(elementId);
    if (!element) return;
    const range = end - start;
    const increment = range / (duration / 10);
    let current = start;
    const timer = setInterval(() => {
        current += increment;
        if (current >= end) { current = end; clearInterval(timer); }
        element.textContent = parseFloat(current).toFixed(0) + suffix;
    }, 10);
}

function renderMarks(marks) {
    const container = document.getElementById('marksList');
    container.innerHTML = '';
    const termLabels = { 1: '📘 Term 1', 2: '📗 Term 2', 3: '📙 Term 3' };
    marks.forEach((mark, index) => {
        const grade = getGrade(mark.Score);
        const gradeClass = getGradeClass(mark.Score);
        const markItem = document.createElement('div');
        markItem.className = `mark-item ${gradeClass}`;
        markItem.style.animationDelay = `${index * 0.1}s`;
        markItem.innerHTML = `
            <div class="mark-info">
                <div class="course-name">
                    <i class="fas fa-book" style="color: var(--primary-500); margin-right: 0.5rem;"></i>
                    ${mark.CourseName}
                </div>
                <div class="teacher-name">
                    <i class="fas fa-chalkboard-teacher"></i>
                    ${mark.TeacherName}
                    &nbsp;·&nbsp;
                    <span style="
                        background: #e0f2fe;
                        color: #0369a1;
                        border-radius: 10px;
                        padding: 2px 10px;
                        font-size: 12px;
                        font-weight: 600;
                    ">${termLabels[mark.Term] || 'Term ' + mark.Term}</span>
                </div>
            </div>
            <div class="mark-score">
                <span class="score-value">${mark.Score}%</span>
                <span class="grade-badge">Grade ${grade}</span>
            </div>
        `;
        container.appendChild(markItem);
    });
}

function getGrade(score) {
    if (score >= 90) return 'A';
    if (score >= 80) return 'B';
    if (score >= 70) return 'C';
    if (score >= 60) return 'D';
    if (score >= 50) return 'E';
    return 'F';
}

function getGradeClass(score) {
    if (score >= 90) return 'grade-a';
    if (score >= 80) return 'grade-b';
    if (score >= 70) return 'grade-c';
    if (score >= 60) return 'grade-d';
    if (score >= 50) return 'grade-e';
    return 'grade-f';
}

function setupEventListeners() {
    document.getElementById('searchMarks').addEventListener('input', (e) => {
        const searchTerm = e.target.value.toLowerCase();
        const filtered = marksData.filter(mark => 
            mark.CourseName.toLowerCase().includes(searchTerm) ||
            mark.TeacherName.toLowerCase().includes(searchTerm)
        );
        renderMarks(filtered);
    });
    document.getElementById('sortMarks').addEventListener('change', (e) => {
        let sorted = [...marksData];
        switch(e.target.value) {
            case 'course': sorted.sort((a, b) => a.CourseName.localeCompare(b.CourseName)); break;
            case 'score-desc': sorted.sort((a, b) => b.Score - a.Score); break;
            case 'score-asc': sorted.sort((a, b) => a.Score - b.Score); break;
        }
        renderMarks(sorted);
    });
    const termFilter = document.getElementById('termFilter');
    if (termFilter) {
        termFilter.addEventListener('change', (e) => {
            loadMarks(e.target.value);
        });
    }
}

function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    const icon = type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : 'exclamation-triangle';
    toast.innerHTML = `<i class="fas fa-${icon}"></i><span class="toast-message">${message}</span><div class="toast-progress"></div>`;
    container.appendChild(toast);
    setTimeout(() => { toast.style.animation = 'slideOut 0.3s ease'; setTimeout(() => toast.remove(), 300); }, 3000);
}

function logout() {
    showToast('Logging out...', 'success');
    setTimeout(() => {
        localStorage.removeItem('token');
        localStorage.removeItem('role');
        localStorage.removeItem('userName');
        localStorage.removeItem('userEmail');
        localStorage.removeItem('userLevel');
        window.location.href = 'index.html';
    }, 1000);
}

const style = document.createElement('style');
style.textContent = `
    .retry-btn { margin-top:1rem; padding:.75rem 2rem; background:linear-gradient(135deg,var(--primary-500),var(--primary-700)); color:white; border:none; border-radius:var(--radius-lg); font-weight:600; cursor:pointer; display:inline-flex; align-items:center; gap:.5rem; }
    .retry-btn:hover { transform:translateY(-2px); }
    .empty-subtitle { color:var(--gray-400); font-size:.95rem; margin-top:.5rem; }
    @keyframes slideOut { from { opacity:1; transform:translateX(0); } to { opacity:0; transform:translateX(30px); } }
`;
document.head.appendChild(style);