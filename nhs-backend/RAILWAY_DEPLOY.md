# Quick Deploy to Railway.app (5 Minutes)

Railway is the easiest way to deploy this backend. Here's how:

## Step 1: Sign Up (1 minute)

1. Go to https://railway.app
2. Click "Start a New Project"
3. Sign up with GitHub (recommended) or email

## Step 2: Create Project (2 minutes)

1. Click "New Project"
2. Select "Provision PostgreSQL"
3. Wait 30 seconds for database to create
4. Click "New" again → "GitHub Repo" (or "Empty Service" if not using Git)

## Step 3: Configure (2 minutes)

### If using GitHub:
1. Connect your GitHub account
2. Select your repo
3. Railway auto-detects Node.js
4. Done! It will deploy automatically

### If deploying directly (no Git):
1. Select "Empty Service"
2. Click on the service → Settings
3. Under "Source" → select "Deploy from local directory"
4. Install Railway CLI: `npm install -g @railway/cli`
5. In your project folder: `railway login`
6. Then: `railway up`

## Step 4: Set Environment Variables

1. Click on your service (the one that's not PostgreSQL)
2. Go to "Variables" tab
3. Add these variables:

```
JWT_SECRET = (click "Generate" button)
NODE_ENV = production
PORT = 3000
FRONTEND_URL = https://your-frontend-url.com
```

4. Railway automatically adds DATABASE_URL for you!

## Step 5: Initialize Database

1. In Railway dashboard, click your service
2. Go to "Deployments" tab
3. Find the latest deployment
4. Click the three dots → "View Logs"
5. Once deployed, click "Settings" → scroll to "Deploy" section
6. Under "Custom Start Command" add: `npm run setup-db && npm run seed-db && npm start`
7. Or manually run via CLI:
   ```bash
   railway run npm run setup-db
   railway run npm run seed-db
   ```

## Step 6: Test It Works

1. Find your service URL in Railway dashboard (looks like: `https://nhs-backend-production.up.railway.app`)
2. Test health endpoint:
   ```bash
   curl https://your-url.railway.app/health
   ```
3. Test login:
   ```bash
   curl -X POST https://your-url.railway.app/api/auth/login \
     -H "Content-Type: application/json" \
     -d '{"email":"director@nhs.uk","password":"demo123"}'
   ```

## 🎉 You're Live!

Your API URL: `https://your-url.railway.app`

Update your frontend to use this URL instead of localhost:3000

## 💰 Cost

- **Free trial**: $5 credit (lasts ~1 month for small apps)
- **After trial**: ~$20-40/month depending on usage
- Railway shows estimated costs in dashboard

## 🛡️ Security Checklist

Before sharing with customers:

- [ ] JWT_SECRET is generated (not the example one)
- [ ] FRONTEND_URL is set to your actual frontend domain
- [ ] NODE_ENV is set to "production"
- [ ] Database backups are enabled (Railway → Database → Settings → Backups)
- [ ] You've tested all API endpoints work
- [ ] You've changed default passwords in seed data

## 🔧 Common Issues

### "Module not found" error
- Check your package.json is in the repo
- Railway needs to run `npm install`

### Database connection failed
- Railway auto-connects PostgreSQL
- Check DATABASE_URL is set in Variables tab
- Might need to wait 1-2 min after first deploy

### Deployment keeps failing
- Check logs: Deployments → click latest → View Logs
- Common issue: Missing .env variables
- Or: Node version mismatch (add "engines" to package.json)

## 📊 Monitor Your App

In Railway dashboard:
- **Metrics**: See CPU, RAM, bandwidth usage
- **Logs**: Real-time server logs
- **Deployments**: History of all deploys

## 🚀 Next Steps

1. Update your HTML frontend to call the Railway URL
2. Deploy your frontend (Vercel is easiest)
3. Update FRONTEND_URL in Railway to your Vercel URL
4. Test end-to-end
5. Show to NHS customers!

---

Need help? Railway has great docs: https://docs.railway.app
