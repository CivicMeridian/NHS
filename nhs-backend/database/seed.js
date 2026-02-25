const { pool } = require('./db');
const bcrypt = require('bcrypt');

async function seedDatabase() {
    const client = await pool.connect();
    
    try {
        await client.query('BEGIN');
        
        console.log('🌱 Seeding database with demo data...');
        
        // Clear existing data
        await client.query('TRUNCATE trusts, users, wards, user_ward_access, rosters, audit_log RESTART IDENTITY CASCADE');
        console.log('   Cleared existing data');
        
        // Create demo trusts
        const trustsResult = await client.query(`
            INSERT INTO trusts (name, code) VALUES
            ('Manchester University NHS Foundation Trust', 'MAN'),
            ('Guy''s and St Thomas'' NHS Foundation Trust', 'GST'),
            ('Imperial College Healthcare NHS Trust', 'IMP'),
            ('Cambridge University Hospitals NHS Foundation Trust', 'CAM')
            RETURNING id, name
        `);
        console.log('   ✅ Created 4 demo trusts');
        
        const manchesterId = trustsResult.rows[0].id;
        
        // Create demo users (password: demo123 for all)
        const passwordHash = await bcrypt.hash('demo123', 10);
        
        const usersResult = await client.query(`
            INSERT INTO users (trust_id, email, password_hash, name, role) VALUES
            ($1, 'director@nhs.uk', $2, 'Dr. Sarah Johnson', 'director'),
            ($1, 'matron@nhs.uk', $2, 'Jane Williams', 'matron'),
            ($1, 'ward.manager@nhs.uk', $2, 'Tom Roberts', 'ward-manager'),
            ($1, 'admin@nhs.uk', $2, 'System Administrator', 'admin')
            RETURNING id, email, role
        `, [manchesterId, passwordHash]);
        console.log('   ✅ Created 4 demo users:');
        usersResult.rows.forEach(user => {
            console.log(`      - ${user.email} (${user.role})`);
        });
        
        const directorId = usersResult.rows[0].id;
        const matronId = usersResult.rows[1].id;
        const wardManagerId = usersResult.rows[2].id;
        
        // Create wards for Manchester trust
        const wardsResult = await client.query(`
            INSERT INTO wards (trust_id, name, specialty, required_staff, beds) VALUES
            ($1, 'A&E', 'Emergency', 12, 40),
            ($1, 'ICU', 'Critical Care', 10, 20),
            ($1, 'Cardiology', 'Medical', 8, 30),
            ($1, 'Surgical Ward 1', 'Surgical', 8, 28),
            ($1, 'Surgical Ward 2', 'Surgical', 8, 28),
            ($1, 'Medical Ward 1', 'Medical', 7, 32),
            ($1, 'Medical Ward 2', 'Medical', 7, 32),
            ($1, 'Paediatrics', 'Medical', 9, 24),
            ($1, 'Maternity', 'Medical', 10, 30),
            ($1, 'Orthopaedics', 'Surgical', 7, 26),
            ($1, 'Neurology', 'Medical', 8, 28),
            ($1, 'Oncology', 'Medical', 8, 24)
            RETURNING id, name
        `, [manchesterId]);
        console.log('   ✅ Created 12 wards');
        
        const aeWardId = wardsResult.rows[0].id;
        const icuWardId = wardsResult.rows[1].id;
        const cardioWardId = wardsResult.rows[2].id;
        
        // Set up ward access permissions
        // Matron can see A&E, ICU, Cardiology
        await client.query(`
            INSERT INTO user_ward_access (user_id, ward_id) VALUES
            ($1, $2), ($1, $3), ($1, $4)
        `, [matronId, aeWardId, icuWardId, cardioWardId]);
        
        // Ward Manager can only see A&E
        await client.query(`
            INSERT INTO user_ward_access (user_id, ward_id) VALUES ($1, $2)
        `, [wardManagerId, aeWardId]);
        
        console.log('   ✅ Set up user ward access permissions');
        
        // Generate roster data for past 3 weeks
        const staffNames = [
            'Emma Wilson', 'James Brown', 'Sarah Davis', 'Michael Jones', 'Lisa Smith',
            'David Taylor', 'Rachel White', 'Tom Harris', 'Anna Martin', 'Chris Lee',
            'Sophie Clarke', 'Oliver Green', 'Charlotte Moore', 'Jack Robinson', 'Amelia Wright'
        ];
        
        const shifts = ['Early (6am-2pm)', 'Late (2pm-10pm)', 'Night (10pm-6am)'];
        const roles = ['Nurse', 'Healthcare Assistant', 'Staff Nurse', 'Senior Nurse'];
        
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - 21); // 3 weeks ago
        
        let rosterCount = 0;
        
        for (const ward of wardsResult.rows) {
            const wardIndex = wardsResult.rows.indexOf(ward);
            
            for (let day = 0; day < 21; day++) {
                const currentDate = new Date(startDate);
                currentDate.setDate(startDate.getDate() + day);
                const dateStr = currentDate.toISOString().split('T')[0];
                
                // Vary staffing - some wards chronically understaffed
                let staffCount;
                if (wardIndex % 4 === 0) {
                    // Every 4th ward is problematic
                    staffCount = Math.max(5, ward.required_staff - 4);
                } else if (day % 7 === 5 || day % 7 === 6) {
                    // Weekends are harder
                    staffCount = Math.max(4, ward.required_staff - Math.floor(Math.random() * 3));
                } else {
                    staffCount = ward.required_staff - Math.floor(Math.random() * 2) + Math.floor(Math.random() * 2);
                }
                
                staffCount = Math.max(staffCount, 3);
                
                for (let i = 0; i < staffCount; i++) {
                    const staffName = staffNames[Math.floor(Math.random() * staffNames.length)];
                    const shift = shifts[Math.floor(Math.random() * shifts.length)];
                    const role = roles[Math.floor(Math.random() * roles.length)];
                    
                    await client.query(`
                        INSERT INTO rosters (ward_id, staff_name, date, shift, role)
                        VALUES ($1, $2, $3, $4, $5)
                    `, [ward.id, staffName, dateStr, shift, role]);
                    
                    rosterCount++;
                }
            }
        }
        
        console.log(`   ✅ Created ${rosterCount} roster entries (21 days × 12 wards)`);
        
        await client.query('COMMIT');
        
        console.log('\n🎉 Database seeded successfully!');
        console.log('\n📝 Demo Accounts:');
        console.log('   Email: director@nhs.uk      | Password: demo123 | Role: Director');
        console.log('   Email: matron@nhs.uk        | Password: demo123 | Role: Matron');
        console.log('   Email: ward.manager@nhs.uk  | Password: demo123 | Role: Ward Manager');
        console.log('   Email: admin@nhs.uk         | Password: demo123 | Role: Admin');
        console.log('\n🏥 Trust: Manchester University NHS Foundation Trust');
        console.log('   12 wards, 21 days of roster data\n');
        
        process.exit(0);
        
    } catch (error) {
        await client.query('ROLLBACK');
        console.error('❌ Error seeding database:', error);
        process.exit(1);
    } finally {
        client.release();
    }
}

seedDatabase();
