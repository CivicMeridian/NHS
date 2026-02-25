const { pool } = require('./db');
const fs = require('fs');
const path = require('path');

async function setupDatabase() {
    try {
        console.log('🔧 Setting up database...');
        
        // Read and execute schema.sql
        const schemaPath = path.join(__dirname, 'schema.sql');
        const schema = fs.readFileSync(schemaPath, 'utf8');
        
        await pool.query(schema);
        
        console.log('✅ Database schema created successfully');
        console.log('📊 Tables created:');
        console.log('   - trusts');
        console.log('   - users');
        console.log('   - wards');
        console.log('   - user_ward_access');
        console.log('   - rosters');
        console.log('   - audit_log');
        
        process.exit(0);
    } catch (error) {
        console.error('❌ Error setting up database:', error);
        process.exit(1);
    }
}

setupDatabase();
