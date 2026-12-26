# EventVote mobile

Native iOS and Android client built with Expo, React Native and TypeScript. It uses the existing EventVote Supabase project. The web client is not modified.

## Local setup

1. Install Node.js LTS.
2. Copy .env.example to .env in this directory.
3. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY.
4. Run npm install.
5. Run npx expo install --fix to align native package versions with the installed Expo SDK.
6. Run npx expo start and scan the QR code with Expo Go.

Only the Supabase publishable key belongs in the mobile client. Never add a service-role or secret key.

## Current milestone

Native app shell, email/password authentication, event list and event creation are scaffolded. Chat, polls, invitations and event detail screens are next.
