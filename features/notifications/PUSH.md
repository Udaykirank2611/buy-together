# Dealationship phone notifications

The mobile inbox uses Supabase Realtime on every build. An installed app can also
receive notifications through the Expo Push Service when its native credentials
are configured. The Lovable editor preview does not display system notifications.

## Native build settings

- Keep the Android package and iOS bundle ID set to `app.dealationship.p5s7rb`.
- Use the Expo project UUID belonging to this app. The app reads the native
  EAS configuration or `extra.eas.projectId`. If the builder does not supply
  either, provide the same UUID as `EXPO_PUBLIC_EAS_PROJECT_ID` at build time.
  The Lovable project ID and the app slug are different identifiers.
- For Android, connect Firebase Cloud Messaging v1 to that Expo project.
  Supply the Firebase Android **client** file as `android.googleServicesFile`,
  a file path in `GOOGLE_SERVICES_JSON`, or `expo/google-services.json` at
  build time. Store the FCM v1 service account key only in Expo credentials.
- For iPhone, enable Push Notifications for the app identifier, use a matching
  provisioning profile and configure the Apple Push Notification service key
  in Expo credentials. Keep private keys out of the repository and app bundle.
- The server uses the standard Expo push endpoint. If enhanced Expo push
  security is enabled on the project, the sending function will also require
  a server-side authorization token before delivery can succeed.
- Install a new signed build after native configuration changes. No app store
  submission is needed for a properly signed test build.

See [Lovable mobile apps](https://docs.lovable.dev/features/mobile-apps),
[Expo push setup](https://docs.expo.dev/push-notifications/push-notifications-setup/)
and [Android credentials](https://docs.expo.dev/push-notifications/fcm-credentials/).

## Verify a build

1. Sign in on a phone, open the bell, and enable phone alerts. If the control
   is missing, check for an Expo project UUID and use a native build. If alerts
   are disabled in the phone settings, use Settings to allow them.
2. Join a test split and send the app to the background. Have the owner change
   the split. The first successful phone registration schedules the Supabase
   delivery worker to run every 15 seconds.
3. Tap the alert. The app looks up the notice under the current account and
   opens the relevant screen. The payload contains a generic message and the
   notice ID. It excludes private messages, names and locations.
4. Verify the foreground inbox and sign out. The registration is removed
   on sign-out and when the Supabase session is deleted.

## Backend

The SQL in `db/` was applied to the connected project. Run the rollback
test in `tests/` only in a separate test project with an active test session
and no registered devices. It stubs the external transport and exercises
registration, delivery, retries, receipts, removal and permissions.

Only unread notices are sent. The private worker checks the account, session
and notification preference again before delivery. It handles up to 100
tickets per batch and checks receipts after 15 minutes. Expired registrations
are pruned and Expo's DeviceNotRegistered response removes a stale token.
Use aggregate queue counts and cron job results for diagnosis. Never print
tokens or include them in client logs.
