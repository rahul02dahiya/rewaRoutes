# Rewa Routes - Technical Documentation

> **Role:** Technical Documentation for Android Expo React Native Water Delivery App.  
> **Target Audience:** Developers, Architects, and Maintainers.

---

## 1. Project Overview

**Rewa Routes** is an offline-first mobile application designed to streamline daily water camper (can) delivery operations. It addresses the need for a reliable, fast, and offline-capable system for delivery personnel who may operate in areas with poor internet connectivity.

### Key Problems Solved
*   **Manual Tracking:** Replaces paper/notebook automated tracking.
*   **Offline Access:** Ensures zero downtime during deliveries irrespective of network status.
*   **Duplicate Entries:** Prevents accidental double-marking of deliveries for the same day.
*   **Data Loss:** Local persistence ensures data is safe on the device.

### Philosophy
**local-first**: The source of truth is the SQLite database on the device. Cloud sync (if implemented) is secondary. This ensures the app feels instant and reliable.

---

## 2. Tech Stack

| Technology | Role | Justification |
| :--- | :--- | :--- |
| **Expo (SDK 54)** | Framework | Simplifies RN development, easier upgrades, better permission handling. |
| **React Native** | UI Library | Cross-platform (Android focus), native performance. |
| **TypeScript** | Language | Type safety, maintainability for scaling. |
| **Expo SQLite** | Database | Robust SQL engine for complex queries and reliable offline storage. |
| **NativeWind** | Styling | Tailwind CSS for React Native. Rapid UI development, consistent tokens. |
| **Expo Contacts** | Integration | Seamless integration with device phonebook to add customers easily. |
| **Redux Toolkit** | State | Centralized state management for predictable data flow. |
| **FlashList** | UI Performance | High-performance list rendering (recycles views) for long customer lists. |
| **Google Drive** | Cloud Backup | *Architectural Choice*: Simple JSON backup/restore mechanism (Future Implementation). |

---

## 3. Architecture Overview

 The app follows a **Service Layer Architecture** to separate business logic from UI components.

### High-Level Flow
1.  **UI Layer (Screens/Components)**: Interact with Redux Store or Services directly for reads.
2.  **State Management (Redux)**: Manages global state (Customer List, Daily Deliveries) to ensure UI consistency.
3.  **Service Layer**: Handles direct database interactions (`.ts` files).
4.  **Database Layer**: `expo-sqlite` interacting with the local `.db` file.

### Diagram
```mermaid
graph TD
    A[UI Components] -->|Dispatch Actions| B(Redux Store)
    B -->|Calls| C{Service Layer}
    A -->|Read Data| B
    C -->|SQL Queries| D[(SQLite DB)]
    D -->|Result Rows| C
    C -->|Data| B
```

---

## 4. Folder Structure

```text
rewaRoutes/
├── app/                  # Expo Router (Navigation & Screens)
│   ├── _layout.tsx       # Root layout (Redux Provider, Stack)
│   ├── index.tsx         # Dashboard Screen
│   ├── add-customer.tsx  # Add Customer Screen
│   └── customer/
│       └── [id].tsx      # Customer Detail Dynamic Route
├── src/
│   ├── components/       # Reusable UI Elements (Buttons, Cards)
│   ├── constants/        # Theme, Colors, Config
│   ├── services/         # Business Logic & DB Interaction
│   │   ├── db.ts               # DB Init & Schema
│   │   ├── customerService.ts  # Customer CRUD
│   │   ├── deliveryService.ts  # Delivery Logic
│   │   └── contactService.ts   # Device Contacts
│   └── store/            # Redux Toolkit Setup
│       ├── slices/       # Reducers & Actions
│       └── index.ts      # Store Configuration
├── assets/               # Images & Fonts
├── global.css            # Tailwind directives
└── README.md             # Quick Start Guide
```

---

## 5. Database Design

The app uses a relational SQLite database.

### Schema

#### `customers`
Stores customer profiles.
*   `id`: `INTEGER PRIMARY KEY AUTOINCREMENT`
*   `name`: `TEXT NOT NULL`
*   `mobile`: `TEXT NOT NULL`
*   `address`: `TEXT`
*   `frequency`: `TEXT DEFAULT 'Daily'`
*   `quantity`: `INTEGER DEFAULT 1` (Default delivery amount)
*   `is_active`: `INTEGER DEFAULT 1` (Soft Delete flag: 0=Deleted, 1=Active)
*   `created_at`: `TEXT`

#### `deliveries`
Stores transaction history.
*   `id`: `INTEGER PRIMARY KEY AUTOINCREMENT`
*   `customer_id`: `INTEGER` (FK -> customers.id)
*   `delivery_date`: `TEXT NOT NULL` (Format: YYYY-MM-DD)
*   `quantity`: `INTEGER NOT NULL`
*   `created_at`: `TEXT`

### Indexes
*   `idx_deliveries_customer_date`: On `(customer_id, delivery_date)` to ensure fast lookups for "Already Delivered?" checks and duplicate prevention.

---

## 6. Offline-First Strategy

1.  **Read Strategy**: All data is read locally from SQLite. The app never "fetches" from an API to display the dashboard.
2.  **Write Strategy**: Writes go directly to SQLite. Optimistic updates in Redux ensure the UI feels instant.
3.  **Consistency**: Redux state acts as a cache, but `services` always ensure DB persistence. On app launch, Redux is hydrated from SQLite.

---

## 7. Cloud Backup Strategy (Architecture)

*Note: This feature is architected but not yet fully implemented.*

**Design:** Google Drive API.
1.  **Backup**: Export `customers` and `deliveries` tables to a JSON file. Upload to a hidden app-folder in User's Google Drive.
2.  **Restore**: Download JSON, parse, and INSERT/UPDATE into local SQLite.
3.  **Security**: Uses scoped permissions (`drive.file`) so the app can only access files it created.

---

## 8. Key Features Documentation

### Add Customer
*   **Flow**: `app/add-customer.tsx` -> Validation -> `customerService.addCustomer` -> Redux Update -> Navigation Back.
*   **Validation**: Requires Name and Mobile. Mobile must be 10 digits.

### Delivery Marking
*   **Flow**: Dashboard -> specific date selected -> "Deliver" button.
*   **Constraint**: Checks `idx_deliveries_customer_date` to prevent 2 entries for the same customer on the same day.
*   **Optimistic UI**: Button turns green "Delivered" immediately while async DB write happens in background.

### Soft Delete
*   **Logic**: We never run `DELETE FROM customers`. We run `UPDATE customers SET is_active = 0`.
*   **View**: `customerService.getCustomers()` filters `WHERE is_active = 1`. This preserves delivery history for deleted customers.

---

## 9. Setup & Development Guide

### Prerequisites
*   Node.js (LTS)
*   Git
*   Android Studio (for Emulator) OR Android Device with "Expo Go".

### Installation
1.  Clone repo.
2.  `npm install`
3.  `npx expo start`
4.  Scan QR code with Android phone.

### Common Issues
*   **Windows & Scripts**: If `npm run` fails, stick to `npx` commands or generic shell commands.
*   **SQLite**: Only works on physical device or Simulator/Emulator. **Does not work in Web Browser**.

---

## 10. Performance & Optimization

1.  **FlashList**: Used instead of `FlatList`. Handles 1000+ rows smoothly by reusing identical components and minimizing React application logic on scroll.
2.  **DB Wal Mode**: Write-Ahead Logging is enabled (`PRAGMA journal_mode = WAL;`) for faster concurrent writes and reads.
3.  **Date Handling**: Indexing on `delivery_date` ensures the dashboard loads instantly even with years of history.

---

## 11. Future Enhancements

*   **Billing Generator**: Generate PDF invoices based on Monthly Stats (`totalQuantity * price`).
*   **WhatsApp Integration**: Send "Delivery Completed" message automatically.
*   **Cloud Sync**: Full real-time sync (potentially utilizing Supabase or Firebase) to replace manual Google Drive backup.

---

## 12. Contribution Guidelines

*   **Commits**: Use conventional commits (e.g., `feat: add soft delete`, `fix: delivery duplicate bug`).
*   **Naming**:
    *   Components: PascalCase (`CustomerCard.tsx`)
    *   Functions: camelCase (`getMonthlyStats`)
    *   Files: dash-case for routes (`add-customer.tsx`).
*   **Linting**: Run `npm run lint` before pushing.
