# HireLoop (RentalHub) Server API

## 📋 Project Purpose
HireLoop Backend is a high-performance RESTful API powering the Equipment Rental Platform. It connects equipment owners and renters with secure multi-role access control, equipment catalog management with dynamic server-side filtering, automated booking lifecycles, Stripe checkout session management, and comprehensive platform analytics.

## 🚀 Live API URL
- Production URL: https://hireloop-server-xi-black.vercel.app
- Live Client URL: https://hireloop-client-brown.vercel.app
- Server Repository: https://github.com/ridwanoorrahmanrafi/hireloop-server
- Client Repository: https://github.com/ridwanoorrahmanrafi/hireloop-client
- Local URL: `http://localhost:5000`

## 🔑 Key Features
1. **JWT & Multi-Role Authentication (RBAC):**
   - Customer (Renter), Equipment Owner, and Platform Admin permissions.
   - Dedicated middlewares: `verifyToken`, `verifyRenter`, `verifyOwner`, `verifyAdmin`.
2. **Dynamic Equipment Catalog & Aggregations:**
   - Server-side search by title, location, and brand.
   - Dynamic multi-criteria filters (Category, Rental Type, Price range, In-stock availability).
   - Server-side sorting (Price low-to-high, high-to-low, newest).
   - MongoDB pagination.
   - Featured equipment aggregation limited to top 6 approved items.
3. **Stripe Payment Gateway Integration:**
   - Server-side Stripe checkout session creation.
   - Automated booking record and payment transaction logging in `payments` collection.
4. **Interactive Multi-Dashboard Analytics:**
   - **Admin Analytics:** Aggregated metrics for total users, equipment, bookings, approval queues, total revenue, and monthly booking statistics.
   - **Owner Analytics:** Real-time metrics for listed equipment, completed rentals, total earnings, and monthly financial breakdowns.
5. **Automated Cron Jobs (`node-cron`):**
   - Background worker automatically updates booking status from `confirmed` to `completed` once the rental end date elapses.

## 📦 NPM Packages Used
- `express` (v5): Web framework for routing and middleware.
- `mongodb` (v7): Native MongoDB official driver for flexible document operations.
- `jsonwebtoken`: Secure stateless user session and role authorization.
- `bcryptjs`: Password hashing and cryptographic verification.
- `stripe`: Payment intent and checkout session management.
- `cors`: Cross-Origin Resource Sharing control across production and preview domains.
- `dotenv`: Zero-leak environment variable configuration.
- `node-cron`: Scheduled task automation.
- `nodemon`: Hot-reloading development server.

## ⚙️ Environment Variables
Create a `.env` file in the `server` root:
```env
PORT=5000
MONGODB_URI=mongodb+srv://<username>:<password>@cluster0.mongodb.net/hireloop?retryWrites=true&w=majority
DB_NAME=hireloop
JWT_SECRET=your_jwt_secret_key
STRIPE_SECRET_KEY=sk_test_...
CLIENT_URL=http://localhost:3000
```

## 🛠️ Run Locally
```bash
npm install
npm run dev
```
