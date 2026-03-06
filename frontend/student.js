// File: student.js

// Global variables
let marksData = [];
let studentName = '';

// Check authentication on page load
document.addEventListener('DOMContentLoaded', () => {
    checkAuth();
    loadStudentInfo();
    loadMarks();
    setupEventListeners();
});

// Check if user is authenticated
function checkAuth() {
    const token = localStorage.getItem('token');
    const role = localStorage.getItem('role');
    
    if (!token || role !== 'student') {
        showToast('Please login to continue', 'error');
        setTimeout(() => {
            window.location.href = 'index.html';
        }, 1500);
        return false;
    }
    return true;
}

// Load student information from localStorage
function loadStudentInfo() {
    const name = localStorage.getItem('userName') || 'Student';
    studentName = name;
    
    // Update all instances of student name
    document.getElementById('studentNameDisplay').textContent = name.split(' ')[0];
    document.getElementById('studentNameWelcome').textContent = name.split(' ')[0];
}

// Load marks from server
async function loadMarks() {
    if (!checkAuth()) return;
    
    const token = localStorage.getItem('token');
    const marksList = document.getElementById('marksList');
    
    try {
        const res = await fetch('/marks', {
            headers: {
                'Authorization': 'Bearer ' + token
            }
        });
        
        if (res.status === 401 || res.status === 403) {
            showToast('Session expired. Please login again.', 'error');
            localStorage.removeItem('token');
            localStorage.removeItem('role');
            setTimeout(() => window.location.href = 'index.html', 1500);
            return;
        }
        
        marksData = await res.json();
        
        if (!marksData || marksData.length === 0) {
            showEmptyState(marksList);
        } else {
            updateStatistics(marksData);
            renderMarks(marksData);
        }
        
    } catch (error) {
        console.error('Error loading marks:', error);
        showToast('Failed to load marks. Please try again.', 'error');
        marksList.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-exclamation-circle"></i>
                <p>Error loading marks. Please refresh the page.</p>
                <button onclick="loadMarks()" class="retry-btn">
                    <i class="fas fa-redo"></i> Retry
                </button>
            </div>
        `;
    }
}

// Show empty state when no marks
function showEmptyState(container) {
    container.innerHTML = `
        <div class="empty-state">
            <i class="fas fa-clipboard-list"></i>
            <p>No marks found yet</p>
            <p class="empty-subtitle">Your marks will appear here once teachers add them</p>
        </div>
    `;
}

// Update statistics cards
function updateStatistics(marks) {
    const totalCourses = marks.length;
    const averageScore = marks.reduce((acc, m) => acc + m.Score, 0) / totalCourses;
    const highestScore = Math.max(...marks.map(m => m.Score));
    const passedCourses = marks.filter(m => m.Score >= 50).length;
    
    // Animate counting
    animateValue('totalCourses', 0, totalCourses, 1000);
    animateValue('averageScore', 0, averageScore.toFixed(1), 1000, '%');
    animateValue('highestScore', 0, highestScore, 1000, '%');
    animateValue('passedCourses', 0, passedCourses, 1000);
}

// Animate number counting
function animateValue(elementId, start, end, duration, suffix = '') {
    const element = document.getElementById(elementId);
    const range = end - start;
    const increment = range / (duration / 10);
    let current = start;
    
    const timer = setInterval(() => {
        current += increment;
        if (current >= end) {
            current = end;
            clearInterval(timer);
        }
        element.textContent = current.toFixed(0) + suffix;
    }, 10);
}

// Render marks list
function renderMarks(marks) {
    const container = document.getElementById('marksList');
    container.innerHTML = '';
    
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

// Get grade based on score
function getGrade(score) {
    if (score >= 90) return 'A';
    if (score >= 80) return 'B';
    if (score >= 70) return 'C';
    if (score >= 60) return 'D';
    if (score >= 50) return 'E';
    return 'F';
}

// Get grade class for styling
function getGradeClass(score) {
    if (score >= 90) return 'grade-a';
    if (score >= 80) return 'grade-b';
    if (score >= 70) return 'grade-c';
    if (score >= 60) return 'grade-d';
    if (score >= 50) return 'grade-e';
    return 'grade-f';
}

// Setup event listeners
function setupEventListeners() {
    // Search functionality
    document.getElementById('searchMarks').addEventListener('input', (e) => {
        const searchTerm = e.target.value.toLowerCase();
        const filtered = marksData.filter(mark => 
            mark.CourseName.toLowerCase().includes(searchTerm) ||
            mark.TeacherName.toLowerCase().includes(searchTerm)
        );
        renderMarks(filtered);
    });
    
    // Sort functionality
    document.getElementById('sortMarks').addEventListener('change', (e) => {
        const sortBy = e.target.value;
        let sorted = [...marksData];
        
        switch(sortBy) {
            case 'course':
                sorted.sort((a, b) => a.CourseName.localeCompare(b.CourseName));
                break;
            case 'score-desc':
                sorted.sort((a, b) => b.Score - a.Score);
                break;
            case 'score-asc':
                sorted.sort((a, b) => a.Score - b.Score);
                break;
        }
        
        renderMarks(sorted);
    });
}

// Show toast notification
function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    const icon = type === 'success' ? 'check-circle' : 
                 type === 'error' ? 'exclamation-circle' : 'exclamation-triangle';
    
    toast.innerHTML = `
        <i class="fas fa-${icon}"></i>
        <span class="toast-message">${message}</span>
        <div class="toast-progress"></div>
    `;
    
    container.appendChild(toast);
    
    // Remove toast after animation
    setTimeout(() => {
        toast.style.animation = 'slideOut 0.3s ease';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// Logout function
function logout() {
    showToast('Logging out...', 'success');
    
    setTimeout(() => {
        localStorage.removeItem('token');
        localStorage.removeItem('role');
        localStorage.removeItem('userName');
        localStorage.removeItem('userEmail');
        window.location.href = 'index.html';
    }, 1000);
}

// Add retry button style
const style = document.createElement('style');
style.textContent = `
    .retry-btn {
        margin-top: 1rem;
        padding: 0.75rem 2rem;
        background: linear-gradient(135deg, var(--primary-500), var(--primary-700));
        color: white;
        border: none;
        border-radius: var(--radius-lg);
        font-weight: 600;
        cursor: pointer;
        transition: var(--transition-base);
        display: inline-flex;
        align-items: center;
        gap: 0.5rem;
    }
    
    .retry-btn:hover {
        transform: translateY(-2px);
        box-shadow: var(--shadow-lg);
    }
    
    .empty-subtitle {
        color: var(--gray-400);
        font-size: 0.95rem;
        margin-top: 0.5rem;
    }
    
    @keyframes slideOut {
        from {
            opacity: 1;
            transform: translateX(0);
        }
        to {
            opacity: 0;
            transform: translateX(30px);
        }
    }
`;
document.head.appendChild(style);