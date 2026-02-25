const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../database/db');
const { authenticateToken } = require('../middleware/auth');
const { auditLog } = require('../middleware/audit');

// POST /api/auth/login - User login
router.post('/login', auditLog('LOGIN', 'users'), async (req, res) => {
    try {
        const { email, password } = req.body;
        
        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password required' });
        }
        
        // Get user with trust info
        const result = await db.query(`
            SELECT u.*, t.name as trust_name, t.code as trust_code
            FROM users u
            INNER JOIN trusts t ON u.trust_id = t.id
            WHERE u.email = $1 AND u.is_active = true
        `, [email.toLowerCase()]);
        
        if (result.rows.length === 0) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        
        const user = result.rows[0];
        
        // Verify password
        const validPassword = await bcrypt.compare(password, user.password_hash);
        
        if (!validPassword) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        
        // Generate JWT token (expires in 24 hours)
        const token = jwt.sign(
            { userId: user.id, trustId: user.trust_id, role: user.role },
            process.env.JWT_SECRET,
            { expiresIn: '24h' }
        );
        
        // Get user's ward access if not director/admin
        let wardAccess = [];
        if (user.role !== 'director' && user.role !== 'admin') {
            const accessResult = await db.query(`
                SELECT w.id, w.name, w.specialty
                FROM wards w
                INNER JOIN user_ward_access uwa ON w.id = uwa.ward_id
                WHERE uwa.user_id = $1
            `, [user.id]);
            wardAccess = accessResult.rows;
        }
        
        // Return user data and token
        res.json({
            token,
            user: {
                id: user.id,
                email: user.email,
                name: user.name,
                role: user.role,
                trust: {
                    id: user.trust_id,
                    name: user.trust_name,
                    code: user.trust_code
                },
                wardAccess: wardAccess,
                permissions: {
                    viewAllWards: ['director', 'admin'].includes(user.role),
                    viewAnalytics: ['director', 'admin', 'matron'].includes(user.role),
                    manageStaff: ['director', 'admin'].includes(user.role)
                }
            }
        });
        
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/auth/me - Get current user info
router.get('/me', authenticateToken, async (req, res) => {
    try {
        // Get full user info with trust
        const result = await db.query(`
            SELECT u.*, t.name as trust_name, t.code as trust_code
            FROM users u
            INNER JOIN trusts t ON u.trust_id = t.id
            WHERE u.id = $1
        `, [req.user.id]);
        
        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'User not found' });
        }
        
        const user = result.rows[0];
        
        // Get ward access
        let wardAccess = [];
        if (user.role !== 'director' && user.role !== 'admin') {
            const accessResult = await db.query(`
                SELECT w.id, w.name, w.specialty
                FROM wards w
                INNER JOIN user_ward_access uwa ON w.id = uwa.ward_id
                WHERE uwa.user_id = $1
            `, [user.id]);
            wardAccess = accessResult.rows;
        }
        
        res.json({
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            trust: {
                id: user.trust_id,
                name: user.trust_name,
                code: user.trust_code
            },
            wardAccess: wardAccess,
            permissions: {
                viewAllWards: ['director', 'admin'].includes(user.role),
                viewAnalytics: ['director', 'admin', 'matron'].includes(user.role),
                manageStaff: ['director', 'admin'].includes(user.role)
            }
        });
        
    } catch (error) {
        console.error('Get user error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// POST /api/auth/logout - Logout (client-side token removal, but log it)
router.post('/logout', authenticateToken, auditLog('LOGOUT', 'users'), async (req, res) => {
    // In a JWT system, logout is handled client-side by removing the token
    // This endpoint is mainly for audit logging
    res.json({ message: 'Logged out successfully' });
});

module.exports = router;
