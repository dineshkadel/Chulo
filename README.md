# Chulo — Food Delivery & Restaurant Discovery Platform

Chulo is a full-stack food delivery and restaurant discovery platform built with **Go (Chi + GORM + PostgreSQL)** and **React + TypeScript + Vite + Tailwind CSS**.

---

## Business Model

Chulo operates as a **four-sided marketplace** connecting **Customers**, **Partner Restaurants**, **Delivery Riders**, and **Platform Admins**:

* **Customers:** Discover nearby restaurants, get personalized TF-IDF + Cosine Similarity recommendations, save favorites, place orders with live map-based delivery fee calculation, pay online via **eSewa** or **Cash on Delivery (COD)** after restaurant acceptance, and track deliveries in real time.
* **Partner Restaurants:** Register and undergo admin verification (`is_active`), manage menus and categories, accept/reject incoming orders within a 10-minute SLA, and advance kitchen prep stages.
* **Delivery Riders:** Customers can apply as riders using their existing account (submitting vehicle, license, citizenship, and photo documents), get verified by an admin, toggle **Online / Offline** availability, claim `READY` orders, and complete deliveries within a 100m drop-off radius.
* **Platform Revenue:** Distance-based delivery fees, restaurant order commissions, and digital payment processing via eSewa.

---

## End-to-End System Workflow

### 1. Discovery, Favorites & Recommendations
* **Personalized Recommendations (`GET /api/v1/recommendations`):** Uses **Content-Based Filtering (TF-IDF + Cosine Similarity)** over restaurant cuisines, dietary tags, descriptions, price tiers, and menu items, weighted by:
  * Past orders
  * Favorited restaurants (`favorite_restaurants`)
  * Explicit user interactions (`user_interactions`: `click`, `order`, `rating`, `dismiss`)
* **Favorites (`GET/POST /api/v1/favorites`):** Customers can heart/unheart any restaurant card and view their wishlist at `/favorites`.

### 2. Cart, Map Pin & Order Placement
* **Multi-Restaurant Cart:** Items in `CartDrawer` are grouped by restaurant; each restaurant is checked out as a separate order.
* **Live Delivery Fee:** Customers pin their delivery location on a Leaflet map (alongside the restaurant pin) to calculate the delivery fee.
* **Order Creation (`POST /api/v1/orders`):** Places the order with status `PLACED` and redirects the customer to `/orders`.

### 3. Restaurant Acceptance, 10-Min Auto-Reject & Payment
* **10-Minute Acceptance Window:** Restaurants have 10 minutes to accept (`PLACED` → `ACCEPTED`) or reject (`PLACED` → `REJECTED`). A background worker sweeps every minute and auto-rejects unaccepted orders older than 10 minutes.
* **Post-Acceptance Payment:** Once `ACCEPTED`, the customer chooses:
  * **eSewa (`POST /api/v1/payments/esewa/initiate`):** Redirects to eSewa's signed HTML form flow and verifies via HMAC-SHA256 callback (`POST /api/v1/payments/esewa/verify`).
  * **Cash on Delivery (`POST /api/v1/payments/cod`):** Marked `COMPLETED` automatically when the rider marks the order `DELIVERED`.

### 4. Kitchen & Delivery Rider Flow
1. **Kitchen Prep:** Restaurant advances the order: `ACCEPTED` → `PREPARING` → `READY`.
2. **Rider Claim (`READY` → `ASSIGNED`):** Approved online riders see unassigned `READY` orders in `/delivery/dashboard` and click **Claim Delivery**.
3. **Pickup & Live Tracking (`ASSIGNED` → `PICKED_UP` → `DELIVERED`):**
   * Customer `/orders` modal shows a live animated rider marker along the route.
   * Rider dashboard simulates movement toward the customer and unlocks **Mark Delivered** once within **100m** of the drop-off pin.

### 5. Admin Management (`/admin`)
* **Restaurants & Riders:** Approve/activate, add, edit, suspend, or delete restaurants and delivery riders.
* **Master Orders:** View full order reports (accepted-to-delivery timeline, rider details, and payment totals) or override/cancel orders.
* **Menu & Categories:** Manage global food categories and restaurant menu items via modals.
* **Reviews:** Moderate customer reviews and toggle public visibility.

---

## Tech Stack

* **Backend:** Go, Chi Router, GORM, PostgreSQL, JWT Auth, HMAC-SHA256 (eSewa)
* **Frontend:** React, TypeScript, Vite, Tailwind CSS v4, Leaflet, Lucide Icons

---

## Getting Started

### Backend
```powershell
cd d:\Chulo\backend
go run ./server
```

### Seed Sample Dataset (Optional)
```powershell
cd d:\Chulo\backend
go run ./cmd/seed_dataset
```

### Frontend
```powershell
cd d:\Chulo\frontend
npm install
npm run dev
```
