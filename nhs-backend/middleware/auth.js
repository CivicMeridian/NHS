const jwt = require('jsonwebtoken');
const db = require('../database/db');

// Verify JWT token and attach user to request
const authenticateToken = async (req, res, next) => {
    try {
        const authHeader = req.headers['authorization'];
        const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN
        
        if (!token) {
            return res.status(401).json({ error: 'Access token required' });
        }
        
        // Verify token
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        
        // Get user from database
        const result = await db.query(
            'SELECT id, trust_id, email, name, role, is_active FROM users WHERE id = $1',
            [decoded.userId]
        );
        
        if (result.rows.length === 0) {
            return res.status(401).json({ error: 'User not found' });
        }
        
        const user = result.rows[0];
        
        if (!user.is_active) {
            return res.status(401).json({ error: 'User account is disabled' });
        }
        
        // Attach user to request
        req.user = user;
        next();
        
    } catch (error) {
        if (error.name === 'JsonWebTokenError') {
            return res.status(401).json({ error: 'Invalid token' });
        }
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({ error: 'Token expired' });
        }
        console.error('Authentication error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

// Check if user has specific role
const requireRole = (...allowedRoles) => {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ error: 'Authentication required' });
        }
        
        if (!allowedRoles.includes(req.user.role)) {
            return res.status(403).json({ 
                error: 'Insufficient permissions',
                required: allowedRoles,
                current: req.user.role
            });
        }
        
        next();
    };
};

// Check if user can access specific ward
const canAccessWard = async (req, res, next) => {
    try {
        const wardId = req.params.wardId || req.body.wardId;
        
        if (!wardId) {
            return res.status(400).json({ error: 'Ward ID required' });
        }
        
        // Directors can access all wards in their trust
        if (req.user.role === 'director' || req.user.role === 'admin') {
            // Verify ward belongs to user's trust
            const result = await db.query(
                'SELECT id FROM wards WHERE id = $1 AND trust_id = $2',
                [wardId, req.user.trust_id]
            );
            
            if (result.rows.length === 0) {
                return res.status(404).json({ error: 'Ward not found' });
            }
            
            return next();
        }
        
        // Other roles need explicit ward access
        const result = await db.query(`
            SELECT w.id 
            FROM wards w
            INNER JOIN user_ward_access uwa ON w.id = uwa.ward_id
            WHERE w.id = $1 AND uwa.user_id = $2 AND w.trust_id = $3
        `, [wardId, req.user.id, req.user.trust_id]);
        
        if (result.rows.length === 0) {
            return res.status(403).json({ error: 'Access denied to this ward' });
        }
        
        next();
        
    } catch (error) {
        console.error('Ward access check error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
};

module.exports = {
    authenticateToken,
    requireRole,
    canAccessWard
};
