const express = require('express');
const router = express.Router();
const db = require('../database/db');
const { authenticateToken, canAccessWard } = require('../middleware/auth');

// GET /api/wards - Get all wards for user's trust (filtered by permissions)
router.get('/', authenticateToken, async (req, res) => {
    try {
        let query;
        let params;
        
        // Directors and admins see all wards in their trust
        if (req.user.role === 'director' || req.user.role === 'admin') {
            query = `
                SELECT id, name, specialty, required_staff, beds, is_active, created_at
                FROM wards
                WHERE trust_id = $1 AND is_active = true
                ORDER BY name
            `;
            params = [req.user.trust_id];
        } else {
            // Other roles only see wards they have access to
            query = `
                SELECT w.id, w.name, w.specialty, w.required_staff, w.beds, w.is_active, w.created_at
                FROM wards w
                INNER JOIN user_ward_access uwa ON w.id = uwa.ward_id
                WHERE uwa.user_id = $1 AND w.trust_id = $2 AND w.is_active = true
                ORDER BY w.name
            `;
            params = [req.user.id, req.user.trust_id];
        }
        
        const result = await db.query(query, params);
        res.json(result.rows);
        
    } catch (error) {
        console.error('Get wards error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/wards/:wardId - Get specific ward details
router.get('/:wardId', authenticateToken, canAccessWard, async (req, res) => {
    try {
        const result = await db.query(`
            SELECT id, name, specialty, required_staff, beds, is_active, created_at, updated_at
            FROM wards
            WHERE id = $1 AND trust_id = $2
        `, [req.params.wardId, req.user.trust_id]);
        
        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Ward not found' });
        }
        
        res.json(result.rows[0]);
        
    } catch (error) {
        console.error('Get ward error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/wards/:wardId/summary - Get ward summary with staffing stats
router.get('/:wardId/summary', authenticateToken, canAccessWard, async (req, res) => {
    try {
        // Get ward info
        const wardResult = await db.query(`
            SELECT id, name, specialty, required_staff, beds
            FROM wards
            WHERE id = $1 AND trust_id = $2
        `, [req.params.wardId, req.user.trust_id]);
        
        if (wardResult.rows.length === 0) {
            return res.status(404).json({ error: 'Ward not found' });
        }
        
        const ward = wardResult.rows[0];
        
        // Get staffing stats for last 21 days
        const statsResult = await db.query(`
            SELECT 
                date,
                COUNT(*) as staff_count
            FROM rosters
            WHERE ward_id = $1 AND date >= CURRENT_DATE - INTERVAL '21 days'
            GROUP BY date
            ORDER BY date DESC
        `, [req.params.wardId]);
        
        // Calculate understaffed days
        const understaffedDays = statsResult.rows.filter(
            day => day.staff_count < ward.required_staff
        ).length;
        
        // Calculate average staffing
        const totalStaff = statsResult.rows.reduce((sum, day) => sum + parseInt(day.staff_count), 0);
        const avgStaffing = statsResult.rows.length > 0 
            ? (totalStaff / statsResult.rows.length).toFixed(1) 
            : 0;
        
        res.json({
            ward: ward,
            stats: {
                understaffedDays: understaffedDays,
                avgStaffing: parseFloat(avgStaffing),
                daysAnalyzed: statsResult.rows.length,
                dailyStats: statsResult.rows
            }
        });
        
    } catch (error) {
        console.error('Get ward summary error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

module.exports = router;
