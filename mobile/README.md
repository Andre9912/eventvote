# EventVote mobile

Native iOS/Android client built with Expo, React Native and TypeScript. It reuses the existing EventVote Supabase backend and does not change the production web app or database.

## Included in this branch

- Email/password sign-up and sign-in with persistent Supabase session
- Event list, active/archive filter, event creation
- Event details screen with overview, participant list, chat and polls
- Send chat messages
- Create a single-choice poll and vote / unvote
- Expo EAS build profiles for development, preview and production

## Supabase configuration

The app uses the existing public Supabase URL and publishable key. Set these environment variables for the Expo build:

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

Only the public publishable key is allowed in the mobile client. Never put a service-role key or database password in app code or build variables.

## Build and test

This project has not yet been compiled or tested on a device. Before the first build, align Expo dependencies with the SDK using `npx expo install --fix`, then run TypeScript checks and an Expo preview build.

For a phone-only workflow, use a browser-based cloud development environment connected to this repository, or configure Expo EAS cloud builds. A native iOS App Store release still requires Apple Developer account and App Store Connect setup.

## Known gaps

- Event plan editing and invite-link creation/acceptance are not yet in the native client.
- Chat currently loads recent messages on screen open / after sending; realtime subscriptions and reactions are next.
- Polls support creating a single-choice poll and voting; closing polls, advanced settings and result visibility controls are not yet implemented.
- Push notifications, profile editing, deep links, offline behavior and App Store submission are not implemented.
