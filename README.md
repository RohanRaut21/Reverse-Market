# ReverseMarket - Quality-Aware Reverse Marketplace (QARM)

ReverseMarket is a buyer-driven reverse marketplace platform where buyers post detailed requirements with **Mandatory** and **Preferred** specifications, and sellers compete by submitting structured bids evaluated through an automated multi-attribute quality scoring algorithm.

---

## 🚀 Quick Start Guide (Clone & Run)

### 📋 Prerequisites

Before running the project, make sure you have installed:

- **Node.js**: `v18.x`, `v20.x`, or higher ([Download Node.js](https://nodejs.org/))
- **npm**: `v9.x` or higher
- **Git**: Installed and available in PATH

---

### 1️⃣ Clone the Repository

```bash
git clone https://github.com/RohanRaut21/Reverse-Market.git
cd Reverse-Market
```

---

### 2️⃣ Configure Environment Variables

Create a `.env` file inside the `server/` directory.

**Windows PowerShell:**
```powershell
Copy-Item server/.env.example server/.env
```

**macOS / Linux:**
```bash
cp server/.env.example server/.env
```

Configure the following environment variables in `server/.env`:

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_secure_jwt_secret
NODE_ENV=development

# Google OAuth Credentials
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
CLIENT_REDIRECT_URL=http://localhost:5173

# SerpApi Real-time Amazon Product Scraping
SERPAPI_API_KEY=your_serpapi_api_key

# Cloudinary Storage for Request Image Attachments
CLOUDINARY_URL=your_cloudinary_url
```

**Security Note:**
- Never upload your `.env` file to GitHub.
- Keep all API keys, database credentials, and secrets private.
- Use `.env.example` with placeholder values for sharing configuration requirements.
- Ensure `.env` is included in `.gitignore`.

---

### 3️⃣ Install Dependencies

#### Option A: One-Command Installation (Recommended)

From the root directory, run:

```bash
npm run install-all
```

#### Option B: Manual Installation

```bash
# Root dependencies
npm install

# Backend dependencies
cd server
npm install
cd ..

# Frontend dependencies
cd client
npm install
cd ..
```

---

### 4️⃣ Run the Application

#### Method A: Concurrent Dev Server (Single Command)

From the project root:

```bash
npm run dev
```

#### Method B: Separate Terminals (Recommended for Development & Logging)

**Terminal 1: Start Backend API**

```bash
cd server
npm run dev
```

Backend runs on `http://localhost:5000` and connects to MongoDB Atlas.

**Terminal 2: Start Frontend Application**

```bash
cd client
npm run dev
```

Frontend runs on `http://localhost:5173` with live hot-reloading.

---

### 5️⃣ Access the Application

- **Frontend Web App**: http://localhost:5173
- **Backend API Health Check**: http://localhost:5000

---

## 🛠️ Architecture & Features

### 1. Quality-Aware Reverse Marketplace (QARM Engine)

- **Buyer Hard Constraints (Mandatory Specs):** Must-have conditions (e.g., `Brand New`, `Original GST Bill`, `1-Year Warranty`).
- **Bonus Perks (Preferred Specs):** Value-adds (e.g., `Same-Day Dispatch`, `Free Shipping`).
- **Dynamic Quality Score:**

  \[
  Score = \left(\frac{Satisfied\ Mandatory}{Total\ Mandatory}\times70\%\right) +
  \left(\frac{Included\ Preferred}{Total\ Preferred}\times30\%\right)
  \]

- **Multi-Attribute Evaluation:** Sort bids by **Price**, **Quality Match Score**, or **Fastest Delivery**.

### 2. Dual Console Separation & Isolation

- **Buyer Console:** Post requests, review seller proposals in "Received Bids", track active orders in "My Orders", and monitor escrow payouts in "Payments".
- **Seller Console:** Browse active requests from other buyers, submit structured compliance bids, and manage won contracts.
- **Strict Anti-Self-Bidding Guard:** Buyers cannot view their own requests in the seller feed or bid on their own postings.

---

## 🔧 Troubleshooting Common Errors

### 1. `EADDRINUSE: address already in use :::5000`

A background process is already holding port 5000.

**Windows (PowerShell):**

```powershell
Get-NetTCPConnection -LocalPort 5000 | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
```

**macOS / Linux:**

```bash
lsof -ti:5000 | xargs kill -9
```

### 2. `'concurrently' is not recognized`

Run `npm install` in the project root folder before running `npm run dev`.

### 3. Production Build Test

To test the production build:

```bash
npm run build-client --prefix client
```
