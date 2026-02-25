# NHS Roster Management System - Backend API

Complete backend for the NHS Trust Roster Management system with authentication, multi-ward support, and role-based permissions.

## 📋 Features

- ✅ **JWT Authentication** - Secure login with token-based auth
- ✅ **Role-Based Permissions** - Director, Matron, Ward Manager, Admin roles
- ✅ **Multi-Trust Support** - Separate data per NHS trust
- ✅ **Ward Access Control** - Granular permissions per ward
- ✅ **Roster Management** - CSV import/export, date filtering
- ✅ **Analytics & Reporting** - Trust-wide statistics, trends, alerts
- ✅ **Audit Logging** - Full compliance tracking (GDPR/DSPT ready)
- ✅ **Rate Limiting** - API abuse protection
- ✅ **PostgreSQL Database** - Production-grade data storage

## 🗂️ Project Structure

```
nhs-backend/
├── server.js              # Main application entry point
├── package.json           # Dependencies
├── .env.example           # Environment variables template
├── routes/
│   ├── auth.js           # Login, logout, user info
│   ├── wards.js          # Ward management
│   ├── rosters.js        # Staff scheduling
│   └── analytics.js      # Trust-wide analytics
├── middleware/
│   ├── auth.js           # JWT verification, permissions
│   └── audit.js          # Compliance logging
├── database/
│   ├── db.js             # PostgreSQL connection pool
│   ├── schema.sql        # Database structure
│   ├── setup.js          # Initialize database
│   └── seed.js           # Demo data generator
└── README.md             # This file
```

## 🚀 Quick Start

### Prerequisites

- Node.js 18+ installed
- PostgreSQL 14+ installed (or use a hosted service)
- Basic command line knowledge

### 1. Install Dependencies

```bash
cd nhs-backend
npm install
```

### 2. Set Up Environment Variables

```bash
# Copy the example file
cp .env.example .env

# Edit .env with your values
nano .env
```

Required values:
```
DATABASE_URL=postgresql://username:password@localhost:5432/nhs_roster
JWT_SECRET=your-super-secret-key-change-this
PORT=3000
NODE_ENV=development
FRONTEND_URL=http://localhost:8080
```

### 3. Create Database

```bash
# Create PostgreSQL database
createdb nhs_roster

# Or using psql:
psql -U postgres
CREATE DATABASE nhs_roster;
\q
```

### 4. Initialize Database Schema

```bash
npm run setup-db
```

This creates all tables: trusts, users, wards, rosters, user_ward_access, audit_log

### 5. Load Demo Data

```bash
npm run seed-db
```

This creates:
- 4 demo trusts (Manchester, Guy's & St Thomas', Imperial, Cambridge)
- 4 demo users (director, matron, ward-manager, admin)
- 12 wards for Manchester trust
- 21 days of roster data

### 6. Start the Server

```bash
# Development mode (auto-restart on changes)
npm run dev

# Production mode
npm start
```

Server will start on http://localhost:3000

## 🔑 Demo Accounts

All passwords: `demo123`

| Email | Role | Access |
|-------|------|--------|
| director@nhs.uk | Director | All wards, all analytics |
| matron@nhs.uk | Matron | A&E, ICU, Cardiology only |
| ward.manager@nhs.uk | Ward Manager | A&E only, no analytics |
| admin@nhs.uk | Admin | Full system access |

## 📡 API Endpoints

### Authentication

#### POST /api/auth/login
Login and get JWT token

```json
{
  "email": "director@nhs.uk",
  "password": "demo123"
}
```

Response:
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": 1,
    "email": "director@nhs.uk",
    "name": "Dr. Sarah Johnson",
    "role": "director",
    "trust": {
      "id": 1,
      "name": "Manchester University NHS Foundation Trust"
    },
    "permissions": {
      "viewAllWards": true,
      "viewAnalytics": true,
      "manageStaff": true
    }
  }
}
```

#### GET /api/auth/me
Get current user info (requires auth token)

Headers:
```
Authorization: Bearer YOUR_TOKEN_HERE
```

#### POST /api/auth/logout
Logout (requires auth token)

### Wards

#### GET /api/wards
Get all wards user has access to

#### GET /api/wards/:wardId
Get specific ward details

#### GET /api/wards/:wardId/summary
Get ward with staffing statistics

Response:
```json
{
  "ward": {
    "id": 1,
    "name": "A&E",
    "specialty": "Emergency",
    "required_staff": 12,
    "beds": 40
  },
  "stats": {
    "understaffedDays": 8,
    "avgStaffing": 9.5,
    "daysAnalyzed": 21
  }
}
```

### Rosters

#### GET /api/rosters
Get roster data with optional filters

Query params:
- `startDate` - Filter by start date (YYYY-MM-DD)
- `endDate` - Filter by end date (YYYY-MM-DD)
- `wardId` - Filter by specific ward

#### GET /api/rosters/export
Export rosters to CSV

#### POST /api/rosters/import
Import rosters from CSV

```json
{
  "wardId": 1,
  "csvData": "staff_name,date,shift,role\nEmma Wilson,2026-02-14,Early,Nurse"
}
```

### Analytics

#### GET /api/analytics/overview
Trust-wide overview statistics

Response:
```json
{
  "totalWards": 12,
  "totalBeds": 336,
  "avgStaffing": 8.2,
  "criticalWards": 3,
  "understaffedDays": 45,
  "estimatedAgencyCost": 18000,
  "wardMetrics": [...]
}
```

#### GET /api/analytics/trends
Staffing trends over time

Query params:
- `days` - Number of days to analyze (default: 14)

#### GET /api/analytics/specialty-breakdown
Understaffing grouped by specialty

#### GET /api/analytics/alerts
Critical alerts requiring attention

## 🌐 Deployment Options

### Option 1: Railway.app (Easiest)

1. Sign up at railway.app
2. Create new project → "Deploy from GitHub"
3. Connect your repo
4. Add PostgreSQL database
5. Railway auto-detects Node.js and deploys
6. Set environment variables in Railway dashboard
7. Run seed command: `railway run npm run seed-db`

**Cost:** ~£20-40/month with database

### Option 2: Render (Simple)

1. Sign up at render.com
2. New → Web Service → Connect repo
3. Build command: `npm install`
4. Start command: `npm start`
5. Add PostgreSQL database (separate service)
6. Set environment variables
7. Deploy!

**Cost:** Free tier available (spins down after 15 min), or £7/month + database

### Option 3: AWS Free Tier (Learning)

See separate AWS deployment guide in `docs/AWS_DEPLOYMENT.md`

**Cost:** Free for 12 months (within limits)

### Option 4: Digital Ocean (Production)

1. Create Droplet (Ubuntu 22.04)
2. SSH into server
3. Install Node.js, PostgreSQL, PM2
4. Clone repo, install dependencies
5. Set up nginx reverse proxy
6. Configure SSL with Let's Encrypt
7. Run with PM2 for auto-restart

**Cost:** £24/month (4GB RAM droplet) + £15/month (managed database)

## 🔒 Security Best Practices

### Before Going to Production:

1. **Change JWT_SECRET** - Generate strong random key:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

2. **Use HTTPS** - Always use SSL certificates in production

3. **Set NODE_ENV=production** - Hides error stack traces

4. **Enable database SSL** - Set `?ssl=true` in DATABASE_URL

5. **Review CORS settings** - Only allow your frontend domain

6. **Set up monitoring** - Use services like Sentry, LogRocket

7. **Regular backups** - Enable automated database backups

8. **Rate limiting** - Already configured, adjust as needed

9. **Audit logs** - Review audit_log table regularly

10. **Update dependencies** - Run `npm audit` regularly

## 🗄️ Database Management

### Backup Database

```bash
pg_dump nhs_roster > backup_$(date +%Y%m%d).sql
```

### Restore Database

```bash
psql nhs_roster < backup_20260214.sql
```

### Reset Database (WARNING: Deletes all data)

```bash
# Drop and recreate
dropdb nhs_roster
createdb nhs_roster

# Reinitialize
npm run setup-db
npm run seed-db
```

### View Audit Logs

```sql
SELECT 
    u.email,
    a.action,
    a.table_name,
    a.created_at
FROM audit_log a
LEFT JOIN users u ON a.user_id = u.id
ORDER BY a.created_at DESC
LIMIT 100;
```

## 🧪 Testing

### Test with cURL

```bash
# Login
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"director@nhs.uk","password":"demo123"}'

# Get wards (replace TOKEN with actual token from login)
curl http://localhost:3000/api/wards \
  -H "Authorization: Bearer TOKEN"

# Get analytics
curl http://localhost:3000/api/analytics/overview \
  -H "Authorization: Bearer TOKEN"
```

### Test with Postman

1. Import endpoints from root `/` endpoint
2. Set up environment variable for token
3. Test all endpoints

## 📊 Monitoring

### Check Server Health

```bash
curl http://localhost:3000/health
```

Response:
```json
{
  "status": "ok",
  "timestamp": "2026-02-14T10:30:00.000Z",
  "environment": "development"
}
```

### View Logs

```bash
# If using PM2
pm2 logs nhs-backend

# If running directly
npm start
```

## 🐛 Troubleshooting

### Database connection errors

```
Error: connect ECONNREFUSED 127.0.0.1:5432
```

**Fix:** 
- Check PostgreSQL is running: `pg_isready`
- Verify DATABASE_URL in .env
- Check PostgreSQL logs: `tail -f /var/log/postgresql/postgresql-14-main.log`

### JWT errors

```
Error: Invalid token
```

**Fix:**
- Check JWT_SECRET matches between requests
- Token might be expired (24h default)
- Login again to get new token

### Permission denied errors

```
Error: Access denied to this ward
```

**Fix:**
- Check user's role and ward access in database
- Directors/admins should have access to all wards
- Other roles need entries in `user_ward_access` table

### Port already in use

```
Error: listen EADDRINUSE: address already in use :::3000
```

**Fix:**
```bash
# Find process using port 3000
lsof -i :3000

# Kill it
kill -9 <PID>

# Or use different port
PORT=3001 npm start
```

## 📝 Adding a New Trust

```sql
-- Insert trust
INSERT INTO trusts (name, code) VALUES ('Sheffield Teaching Hospitals NHS FT', 'STH');

-- Create admin user for that trust
INSERT INTO users (trust_id, email, password_hash, name, role) 
VALUES (
    (SELECT id FROM trusts WHERE code = 'STH'),
    'admin@sheffield.nhs.uk',
    '$2b$10$...', -- Use bcrypt to hash password
    'Admin User',
    'admin'
);

-- Add wards, rosters, etc.
```

## 📚 Further Documentation

- API Reference: See inline comments in route files
- Database Schema: See `database/schema.sql`
- Security: See `SECURITY.md` (coming soon)
- Contributing: See `CONTRIBUTING.md` (coming soon)

## 🤝 Support

For issues or questions:
1. Check troubleshooting section above
2. Review code comments in relevant files
3. Check PostgreSQL logs for database issues
4. Enable debug logging: `DEBUG=* npm start`

## 📄 License

MIT License - See LICENSE file

## ✅ Next Steps

After getting this running:

1. **Connect Frontend** - Modify your HTML dashboard to call these APIs
2. **Test with Real Data** - Import actual roster CSV from NHS trust
3. **Deploy** - Choose deployment option and go live
4. **Monitor** - Set up error tracking and monitoring
5. **Iterate** - Gather feedback and improve

---

Built for NHS Trusts with ❤️
