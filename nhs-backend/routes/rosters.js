const express = require('express');
const router = express.Router();
const db = require('../database/db');
const { authenticateToken, canAccessWard } = require('../middleware/auth');
const { parse } = require('csv-parse/sync');
const { stringify } = require('csv-stringify/sync');

// GET /api/rosters - Get rosters (filtered by ward access and date range)
router.get('/', authenticateToken, async (req, res) => {
    try {
        const { startDate, endDate, wardId } = req.query;
        
        let query;
        let params = [];
        
        // Base query with date filtering
        if (req.user.role === 'director' || req.user.role === 'admin') {
            // Directors see all wards in their trust
            query = `
                SELECT r.*, w.name as ward_name, w.specialty
                FROM rosters r
                INNER JOIN wards w ON r.ward_id = w.id
                WHERE w.trust_id = $1
            `;
            params.push(req.user.trust_id);
        } else {
            // Other roles only see their authorized wards
            query = `
                SELECT r.*, w.name as ward_name, w.specialty
                FROM rosters r
                INNER JOIN wards w ON r.ward_id = w.id
                INNER JOIN user_ward_access uwa ON w.id = uwa.ward_id
                WHERE uwa.user_id = $1 AND w.trust_id = $2
            `;
            params.push(req.user.id, req.user.trust_id);
        }
        
        // Add optional filters
        if (wardId) {
            params.push(wardId);
            query += ` AND r.ward_id = $${params.length}`;
        }
        
        if (startDate) {
            params.push(startDate);
            query += ` AND r.date >= $${params.length}`;
        }
        
        if (endDate) {
            params.push(endDate);
            query += ` AND r.date <= $${params.length}`;
        }
        
        query += ' ORDER BY r.date DESC, w.name, r.shift';
        
        const result = await db.query(query, params);
        res.json(result.rows);
        
    } catch (error) {
        console.error('Get rosters error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/rosters/export - Export rosters to CSV
router.get('/export', authenticateToken, async (req, res) => {
    try {
        const { startDate, endDate, wardId } = req.query;
        
        // Get rosters (reuse logic from GET /)
        let query;
        let params = [];
        
        if (req.user.role === 'director' || req.user.role === 'admin') {
            query = `
                SELECT 
                    w.name as ward,
                    w.specialty,
                    r.staff_name,
                    r.date,
                    r.shift,
                    r.role
                FROM rosters r
                INNER JOIN wards w ON r.ward_id = w.id
                WHERE w.trust_id = $1
            `;
            params.push(req.user.trust_id);
        } else {
            query = `
                SELECT 
                    w.name as ward,
                    w.specialty,
                    r.staff_name,
                    r.date,
                    r.shift,
                    r.role
                FROM rosters r
                INNER JOIN wards w ON r.ward_id = w.id
                INNER JOIN user_ward_access uwa ON w.id = uwa.ward_id
                WHERE uwa.user_id = $1 AND w.trust_id = $2
            `;
            params.push(req.user.id, req.user.trust_id);
        }
        
        if (wardId) {
            params.push(wardId);
            query += ` AND r.ward_id = $${params.length}`;
        }
        
        if (startDate) {
            params.push(startDate);
            query += ` AND r.date >= $${params.length}`;
        }
        
        if (endDate) {
            params.push(endDate);
            query += ` AND r.date <= $${params.length}`;
        }
        
        query += ' ORDER BY r.date, w.name, r.shift';
        
        const result = await db.query(query, params);
        
        // Convert to CSV
        const csv = stringify(result.rows, {
            header: true,
            columns: ['ward', 'specialty', 'staff_name', 'date', 'shift', 'role']
        });
        
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename="rosters_${new Date().toISOString().split('T')[0]}.csv"`);
        res.send(csv);
        
    } catch (error) {
        console.error('Export rosters error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// POST /api/rosters/import - Import rosters from CSV
router.post('/import', authenticateToken, canAccessWard, async (req, res) => {
    try {
        const { csvData, wardId } = req.body;
        
        if (!csvData || !wardId) {
            return res.status(400).json({ error: 'CSV data and ward ID required' });
        }
        
        // Verify ward exists and user has access
        const wardResult = await db.query(
            'SELECT id, name FROM wards WHERE id = $1 AND trust_id = $2',
            [wardId, req.user.trust_id]
        );
        
        if (wardResult.rows.length === 0) {
            return res.status(404).json({ error: 'Ward not found' });
        }
        
        // Parse CSV
        const records = parse(csvData, {
            columns: true,
            skip_empty_lines: true
        });
        
        // Validate and insert records
        const inserted = [];
        const errors = [];
        
        for (const record of records) {
            try {
                const { staff_name, date, shift, role } = record;
                
                if (!staff_name || !date || !shift || !role) {
                    errors.push({ record, error: 'Missing required fields' });
                    continue;
                }
                
                const result = await db.query(`
                    INSERT INTO rosters (ward_id, staff_name, date, shift, role)
                    VALUES ($1, $2, $3, $4, $5)
                    RETURNING id
                `, [wardId, staff_name, date, shift, role]);
                
                inserted.push(result.rows[0]);
                
            } catch (error) {
                errors.push({ record, error: error.message });
            }
        }
        
        res.json({
            success: true,
            imported: inserted.length,
            errors: errors.length,
            details: {
                inserted,
                errors
            }
        });
        
    } catch (error) {
        console.error('Import rosters error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

module.exports = router;
