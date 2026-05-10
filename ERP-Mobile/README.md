# Maxpine ERP - Mobile & Web Application

A cross-platform ERP application built with React Native (Expo) that connects to the same database as Maxpine CRM.

## Features

- ✅ **Inventory Management**: View and manage real estate inventories from the CRM database
- ✅ **Dashboard**: Overview of key metrics and activities
- 🚧 **Leads Management**: Coming Soon
- 🚧 **Task Management**: Coming Soon
- 🚧 **Site Visits**: Coming Soon

## Prerequisites

- Node.js (v16 or higher)
- npm or yarn
- Expo CLI (`npm install -g expo-cli`)
- iOS Simulator (for Mac) or Android Emulator

## Setup Instructions

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Create a `.env` file in the root directory and add your Supabase credentials:

```env
EXPO_PUBLIC_SUPABASE_URL=your_supabase_url_here
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key_here
```

**Important**: Use the **same Supabase project** as your Maxpine CRM to ensure data synchronization.

#### How to get Supabase credentials:

1. Go to your Supabase project dashboard
2. Navigate to **Settings** → **API**
3. Copy the **Project URL** (for `EXPO_PUBLIC_SUPABASE_URL`)
4. Copy the **anon/public key** (for `EXPO_PUBLIC_SUPABASE_ANON_KEY`)

### 3. Run the Application

#### For Web:
```bash
npm run web
```

#### For iOS (Mac only):
```bash
npm run ios
```

#### For Android:
```bash
npm run android
```

#### Using Expo Go:
```bash
npm start
```
Then scan the QR code with the Expo Go app on your mobile device.

## Project Structure

```
Maxpine_ERP/
├── src/
│   ├── components/       # Reusable UI components
│   ├── config/          # Configuration files (Supabase)
│   ├── constants/       # Theme and constants
│   ├── hooks/           # Custom React hooks
│   ├── screens/         # Application screens
│   ├── services/        # API and business logic
│   └── types/           # TypeScript type definitions
├── assets/              # Images and static assets
├── App.tsx             # Main application entry
└── package.json        # Dependencies
```

## Database Connection

This ERP app uses the **same database** as Maxpine CRM. The database schema includes:

- **users**: User profiles and authentication
- **projects**: Real estate projects/inventories
- **blocks**: Project blocks/sections
- **plots**: Individual units/plots
- **leads**: Customer leads (coming soon)
- **tasks**: Task management (coming soon)

## Features in Detail

### Inventory Management

- View all projects/inventories from your organization
- See detailed project information including:
  - Project name and description
  - Location and address
  - Total number of plots
  - Block information
  - Status distribution (Available, Sold, Hold, Registry)
- Mobile and web responsive design

### Dashboard

- Quick overview of key metrics
- Recent activities
- Navigation to all features

## Authentication

The app uses the same authentication system as the CRM:

- Email/password login
- Session management with AsyncStorage
- Role-based access (Administrator, Organization, Manager, Agent)

## Coming Soon

- 📊 Advanced analytics and reporting
- 📱 Push notifications
- 🔍 Advanced filtering and search
- 📝 Lead management
- ✅ Task tracking
- 📅 Site visit scheduling
- 💬 In-app messaging

## Troubleshooting

### "Unable to resolve module" errors

```bash
npm install
npx expo start --clear
```

### Supabase connection issues

1. Verify your `.env` file has correct credentials
2. Check if the Supabase URL is accessible
3. Ensure the anon key matches your project

### Metro bundler issues

```bash
npx expo start --clear
# or
rm -rf node_modules
npm install
npx expo start
```

## Support

For issues or questions, please contact the Maxpine development team.

## License

Proprietary - Maxpine Technologies
