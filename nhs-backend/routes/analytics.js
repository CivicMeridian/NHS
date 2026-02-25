const express = require('express');
const router = express.Router();
const db = require('../database/db');
const { authenticateToken, requireRole } = require('../middleware/auth');

// GET /api/analytics/overview - Trust-wide overview
router.get('/overview', authenticateToken, async (req, res) => {
    try {
        // Get accessible wards
        let wardQuery;
        let wardParams;
        
        if (req.user.role === 'director' || req.user.role === 'admin') {
            wardQuery = 'SELECT id, name, specialty, required_staff, beds FROM wards WHERE trust_id = $1';
            wardParams = [req.user.trust_id];
        } else {
            wardQuery = `
                SELECT w.id, w.name, w.specialty, w.required_staff, w.beds
                FROM wards w
                INNER JOIN user_ward_access uwa ON w.id = uwa.ward_id
                WHERE uwa.user_id = $1 AND w.trust_id = $2
            `;
            wardParams = [req.user.id, req.user.trust_id];
        }
        
        const wardsResult = await db.query(wardQuery, wardParams);
        const wards = wardsResult.rows;
        
        if (wards.length === 0) {
            return res.json({
                totalWards: 0,
                totalBeds: 0,
                avgStaffing: 0,
                criticalWards: 0,
                understaffedDays: 0,
                estimatedAgencyCost: 0
            });
        }
        
        const wardIds = wards.map(w => w.id);
        
        // Get staffing stats for last 21 days
        const statsResult = await db.query(`
            SELECT 
                ward_id,
                date,
                COUNT(*) as staff_count
            FROM rosters
            WHERE ward_id = ANY($1) AND date >= CURRENT_DATE - INTERVAL '21 days'
            GROUP BY ward_id, date
        `, [wardIds]);
        
        // Calculate metrics per ward
        const wardMetrics = wards.map(ward => {
            const wardStats = statsResult.rows.filter(s => s.ward_id === ward.id);
            const understaffedDays = wardStats.filter(s => s.staff_count < ward.required_staff).length;
            const totalStaff = wardStats.reduce((sum, s) => sum + parseInt(s.staff_count), 0);
            const avgStaffing = wardStats.length > 0 ? totalStaff / wardStats.length : 0;
            
            return {
                wardId: ward.id,
                wardName: ward.name,
                specialty: ward.specialty,
                requiredStaff: ward.required_staff,
                avgStaffing: parseFloat(avgStaffing.toFixed(1)),
                understaffedDays: understaffedDays,
                isCritical: understaffedDays > 10
            };
        });
        
        // Trust-wide totals
        const totalBeds = wards.reduce((sum, w) => sum + w.beds, 0);
        const totalAvgStaff = wardMetrics.reduce((sum, w) => sum + w.avgStaffing, 0);
        const totalUnderstaffed = wardMetrics.reduce((sum, w) => sum + w.understaffedDays, 0);
        const criticalWards = wardMetrics.filter(w => w.isCritical).length;
        
        // Estimated agency cost (£400 per understaffed shift)
        const estimatedAgencyCost = totalUnderstaffed * 400;
        
        res.json({
            totalWards: wards.length,
            totalBeds: totalBeds,
            avgStaffing: parseFloat((totalAvgStaff / wards.length).toFixed(1)),
            criticalWards: criticalWards,
            understaffedDays: totalUnderstaffed,
            estimatedAgencyCost: estimatedAgencyCost,
            wardMetrics: wardMetrics
        });
        
    } catch (error) {
        console.error('Analytics overview error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/analytics/trends - Staffing trends over time
router.get('/trends', authenticateToken, async (req, res) => {
    try {
        const { days = 14 } = req.query;
        
        // Get accessible ward IDs
        let wardIds;
        if (req.user.role === 'director' || req.user.role === 'admin') {
            const result = await db.query('SELECT id FROM wards WHERE trust_id = $1', [req.user.trust_id]);
            wardIds = result.rows.map(w => w.id);
        } else {
            const result = await db.query(`
                SELECT w.id
                FROM wards w
                INNER JOIN user_ward_access uwa ON w.id = uwa.ward_id
                WHERE uwa.user_id = $1
            `, [req.user.id]);
            wardIds = result.rows.map(w => w.id);
        }
        
        if (wardIds.length === 0) {
            return res.json([]);
        }
        
        // Get daily staffing counts
        const result = await db.query(`
            SELECT 
                date,
                COUNT(*) as total_staff,
                COUNT(DISTINCT ward_id) as wards_with_staff
            FROM rosters
            WHERE ward_id = ANY($1) 
                AND date >= CURRENT_DATE - INTERVAL '${parseInt(days)} days'
                AND date <= CURRENT_DATE
            GROUP BY date
            ORDER BY date ASC
        `, [wardIds]);
        
        res.json(result.rows);
        
    } catch (error) {
        console.error('Analytics trends error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/analytics/specialty-breakdown - Understaffing by specialty
router.get('/specialty-breakdown', authenticateToken, async (req, res) => {
    try {
        // Get wards with staffing data
        let query;
        let params;
        
        if (req.user.role === 'director' || req.user.role === 'admin') {
            query = `
                SELECT 
                    w.specialty,
                    w.id as ward_id,
                    w.name as ward_name,
                    w.required_staff,
                    COUNT(r.id) as total_shifts,
                    COUNT(DISTINCT r.date) as days_with_data
                FROM wards w
                LEFT JOIN rosters r ON w.id = r.ward_id 
                    AND r.date >= CURRENT_DATE - INTERVAL '21 days'
                WHERE w.trust_id = $1
                GROUP BY w.id, w.specialty, w.name, w.required_staff
            `;
            params = [req.user.trust_id];
        } else {
            query = `
                SELECT 
                    w.specialty,
                    w.id as ward_id,
                    w.name as ward_name,
                    w.required_staff,
                    COUNT(r.id) as total_shifts,
                    COUNT(DISTINCT r.date) as days_with_data
                FROM wards w
                INNER JOIN user_ward_access uwa ON w.id = uwa.ward_id
                LEFT JOIN rosters r ON w.id = r.ward_id 
                    AND r.date >= CURRENT_DATE - INTERVAL '21 days'
                WHERE uwa.user_id = $1 AND w.trust_id = $2
                GROUP BY w.id, w.specialty, w.name, w.required_staff
            `;
            params = [req.user.id, req.user.trust_id];
        }
        
        const result = await db.query(query, params);
        
        // Group by specialty
        const specialties = {};
        
        result.rows.forEach(row => {
            if (!specialties[row.specialty]) {
                specialties[row.specialty] = {
                    specialty: row.specialty,
                    totalWards: 0,
                    understaffedWards: 0,
                    wards: []
                };
            }
            
            const avgStaffPerDay = row.days_with_data > 0 
                ? row.total_shifts / row.days_with_data 
                : 0;
            
            const isUnderstaffed = avgStaffPerDay < row.required_staff;
            
            specialties[row.specialty].totalWards++;
            if (isUnderstaffed) {
                specialties[row.specialty].understaffedWards++;
            }
            
            specialties[row.specialty].wards.push({
                id: row.ward_id,
                name: row.ward_name,
                avgStaffing: parseFloat(avgStaffPerDay.toFixed(1)),
                required: row.required_staff,
                isUnderstaffed
            });
        });
        
        res.json(Object.values(specialties));
        
    } catch (error) {
        console.error('Specialty breakdown error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/analytics/alerts - Critical alerts across trust
router.get('/alerts', authenticateToken, async (req, res) => {
    try {
        // Get wards with critical understaffing (>10 days in last 3 weeks)
        let query;
        let params;
        
        if (req.user.role === 'director' || req.user.role === 'admin') {
            query = `
                SELECT 
                    w.id,
                    w.name,
                    w.specialty,
                    w.required_staff,
                    w.beds,
                    COUNT(DISTINCT r.date) as days_with_data,
                    COUNT(r.id) as total_staff
                FROM wards w
                LEFT JOIN rosters r ON w.id = r.ward_id 
                    AND r.date >= CURRENT_DATE - INTERVAL '21 days'
                WHERE w.trust_id = $1
                GROUP BY w.id, w.name, w.specialty, w.required_staff, w.beds
            `;
            params = [req.user.trust_id];
        } else {
            query = `
                SELECT 
                    w.id,
                    w.name,
                    w.specialty,
                    w.required_staff,
                    w.beds,
                    COUNT(DISTINCT r.date) as days_with_data,
                    COUNT(r.id) as total_staff
                FROM wards w
                INNER JOIN user_ward_access uwa ON w.id = uwa.ward_id
                LEFT JOIN rosters r ON w.id = r.ward_id 
                    AND r.date >= CURRENT_DATE - INTERVAL '21 days'
                WHERE uwa.user_id = $1 AND w.trust_id = $2
                GROUP BY w.id, w.name, w.specialty, w.required_staff, w.beds
            `;
            params = [req.user.id, req.user.trust_id];
        }
        
        const result = await db.query(query, params);
        
        // Calculate understaffing for each ward
        const alerts = [];
        
        for (const ward of result.rows) {
            // Get day-by-day staffing
            const dailyQuery = `
                SELECT date, COUNT(*) as staff_count
                FROM rosters
                WHERE ward_id = $1 AND date >= CURRENT_DATE - INTERVAL '21 days'
                GROUP BY date
            `;
            const dailyResult = await db.query(dailyQuery, [ward.id]);
            
            const understaffedDays = dailyResult.rows.filter(
                day => day.staff_count < ward.required_staff
            ).length;
            
            const avgStaffing = ward.days_with_data > 0 
                ? (ward.total_staff / ward.days_with_data).toFixed(1) 
                : 0;
            
            if (understaffedDays > 5) { // Alert threshold
                alerts.push({
                    wardId: ward.id,
                    wardName: ward.name,
                    specialty: ward.specialty,
                    understaffedDays: understaffedDays,
                    avgStaffing: parseFloat(avgStaffing),
                    requiredStaff: ward.required_staff,
                    beds: ward.beds,
                    severity: understaffedDays > 10 ? 'critical' : 'warning'
                });
            }
        }
        
        // Sort by severity
        alerts.sort((a, b) => b.understaffedDays - a.understaffedDays);
        
        res.json(alerts);
        
    } catch (error) {
        console.error('Analytics alerts error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

module.exports = router;
