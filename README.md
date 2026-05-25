# UMT Shop

UMT Shop is a mobile **C2C campus marketplace** built for Universiti Malaysia Terengganu (UMT) students.  
It is designed as a Software Engineering final year project with complete buyer, seller, and admin workflows.

## Project Purpose

UMT Shop solves common campus trading problems:

- Unverified users and scam risk in public chat groups.
- Manual cash/bank transfer flow without transaction protection.
- No centralized order, delivery, dispute, and refund tracking.

The system provides a verified and structured marketplace flow for student-to-student commerce.

## Tech Stack

- **Frontend:** React Native (Expo SDK 54), Expo Router, TypeScript
- **Styling:** NativeWind + custom UI components
- **Backend/Data:** Firebase (Authentication + Realtime Database)
- **Media Upload:** Cloudinary
- **Payments:** ToyyibPay (checkout and status handling)
- **Notifications:** Expo Notifications / FCM
- **Utilities:** PDF/CSV export, image picker, maps/deep link integrations

## Core Functional Modules

### 1) Authentication & Roles
- Campus email based registration/login flow.
- Forgot password / reset password flow.
- Role-aware routing:
  - Normal users go to marketplace tabs.
  - Admin users are redirected to admin dashboard.

### 2) Marketplace (Buyer/Seller)
- Product listing with images, title, description, condition, price, stock/quantity.
- Product detail page with seller profile block, gallery, and actions.
- Search with recent searches and filtering.
- Wishlist and cart with validation (stock, ownership, availability).
- Add product / edit product / delete product.

### 3) Checkout & Payments
- Cart-based and direct purchase flows.
- ToyyibPay bill creation and payment status handling.
- Payment state lifecycle:
  - pending -> paid -> packed/shipped -> delivered -> escrow release/refund
- Cancel payment flow with reason.

### 4) Orders, Shipping, and Tracking
- Buyer order list with statuses and action buttons.
- Seller sales/tracking management.
- Courier + tracking number flow.
- Shipping address management and postal/zone validation behavior.

### 5) Chat, Support, and Disputes
- Buyer-seller real-time messaging.
- Product inquiry in chat context.
- Offer negotiation flow in chat.
- Customer support thread.
- Refund/dispute case flow with status tracking and history.

### 6) Wallet & Withdrawals
- Seller wallet balance tracking.
- Withdrawal request flow.
- Admin approval/rejection flow for withdrawals.
- Withdrawal history and evidence handling.

### 7) Admin Console
- Admin dashboard with operational sections:
  - Users / Products / Orders / Disputes / Withdrawals / Notifications / Sales
- Order oversight and escrow actions.
- Product moderation actions.
- Dispute resolution actions and audit trail behavior.
- Broadcast notifications and monitoring views.

### 8) Notifications
- In-app notification center with category-based organization.
- Read/unread handling.
- Chat notifications and system notices.

## Functional Requirements (High-Level)

1. Users can browse listings without login, but protected actions require authentication.
2. Sellers cannot buy their own products.
3. Add-to-cart and checkout must respect stock availability.
4. Duplicate or invalid transactions must be prevented with status checks.
5. Payment status must not be marked paid until payment confirmation is valid.
6. Order lifecycle status must follow a controlled transition sequence.
7. Dispute and support cases must be traceable and closeable with state history.
8. Admin actions must update the relevant module state safely.
9. Seller balance/withdrawal logic must be consistent with released escrow.
10. UI should be responsive for iOS and Android safe areas and keyboard behavior.

## Run Locally

```bash
npm install
npm run start
```

Then open:
- iOS (Expo Go): press `i`
- Android (Expo Go/dev build): press `a`
- Web: `npm run web`

## Build/Deploy Notes

- Cursor static export helper:
  - `npm run build:web:cursor`
- Mobile production builds are handled with EAS (`eas build`).
- Keep secrets out of git; store runtime keys in environment or secure config.

## Repository Structure (Main)

- `app/` -> Expo Router screens and navigation
- `components/` -> reusable UI components
- `providers/` -> app state providers (auth/theme/etc.)
- `lib/` -> service integrations and utilities
- `assets/` -> images/icons/fonts
- `scripts/` -> build helper scripts

## Project Status

This repository is the active development codebase for the UMT Shop thesis project and is continuously iterated for feature completion, testing, and deployment readiness.
