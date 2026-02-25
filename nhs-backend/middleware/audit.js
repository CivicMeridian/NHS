const db = require('../database/db');

// Log all actions for compliance/audit trail
const auditLog = (action, tableName) => {
    return async (req, res, next) => {
        // Store original methods
        const originalJson = res.json;
        const originalSend = res.send;
        
        // Override res.json to log after successful response
        res.json = function(data) {
            if (res.statusCode >= 200 && res.statusCode < 300) {
                logAudit(req, action, tableName, data);
            }
            return originalJson.call(this, data);
        };
        
        res.send = function(data) {
            if (res.statusCode >= 200 && res.statusCode < 300) {
                logAudit(req, action, tableName, data);
            }
            return originalSend.call(this, data);
        };
        
        next();
    };
};

async function logAudit(req, action, tableName, data) {
    try {
        const userId = req.user ? req.user.id : null;
        const recordId = data && data.id ? data.id : null;
        const ipAddress = req.ip || req.connection.remoteAddress;
        
        await db.query(`
            INSERT INTO audit_log (user_id, action, table_name, record_id, changes, ip_address)
            VALUES ($1, $2, $3, $4, $5, $6)
        `, [
            userId,
            action,
            tableName,
            recordId,
            JSON.stringify({ body: req.body, params: req.params }),
            ipAddress
        ]);
    } catch (error) {
        // Don't fail the request if audit logging fails
        console.error('Audit log error:', error);
    }
}

module.exports = {
    auditLog
};
