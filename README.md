# 💧 Rewa Routes - delivery app

**Rewa Routes** is an offline-first Android React Native application designed to manage daily water camper delivery operations efficiently. Built with **Expo**, **SQLite**, and **NativeWind**.

## 📱 Features

### 👥 Customer Management
- **Add Customers**: Store details like Name, Mobile, Address, Frequency, and Default Quantity.
- **Contacts Integration**: Option to save new customers directly to your device's phonebook.
- **Soft Delete**: Remove customers from the active view without losing historical data.
- **Profile View**: View detailed customer information and delivery history.

### 🚚 Delivery Dashboard
- **Daily Workflow**: View a list of all customers for the current day.
- **Status Indicators**:
  - ⏳ **Pending**: Not yet delivered.
  - ✅ **Delivered**: Delivery recorded for today.
- **One-Tap Delivery**: Quickly mark a delivery as complete.
- **Date Navigation**: Easily switch between "Today", "Yesterday", or any past date using the navigation arrows.
- **Search**: Filter customers by name or mobile number.
- **Optimized Performance**: Uses `@shopify/flash-list` for smooth scrolling even with large lists.

### 📊 Analytics & History
- **Monthly Stats**: View total deliveries and total quantity for the current month per customer.
- **History Log**: Chronological list of all past deliveries.

## 🛠️ Tech Stack

| Component | Technology |
|-----------|------------|
| **Framework** | Expo (React Native) |
| **Language** | TypeScript |
| **State Management** | Redux Toolkit |
| **Database** | Expo SQLite (Local, Offline-first) |
| **Styling** | NativeWind (Tailwind CSS) |
| **Navigation** | Expo Router |
| **Lists** | FlashList (Shopify) |
| **Date Handling** | Day.js |

## 🚀 Getting Started

### Prerequisites
- Node.js installed.
- Expo Go app on your Android device (or Android Emulator).

### Installation

1. **Clone the repository** (if applicable) or navigate to the project folder.
2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Start the development server**:
   ```bash
   npx expo start
   ```

4. **Run on Android**:
   - Scan the QR code with the **Expo Go** app on your Android phone.
   - OR press `a` in the terminal to run on a connected emulator.

## 📂 Project Structure

- **app/**: Expo Router screens and layouts.
- **src/components/**: Reusable UI components (Input, Button, CustomerCard).
- **src/services/**: Business logic and Database interactions (db, customer, delivery).
- **src/store/**: Redux slices and store configuration.
- **src/constants/**: Theme tokens and configuration.
