# Online Coaching Implementation Progress

## Completed
- Inspected existing Prisma coaching models and enums.
- Added server-side coaching queries and Zod-validated actions.
- Added customer coaching plan, subscription payment, credit, session history, and booking UI.
- Added admin coaching overview, plan management, payment review, availability management, and session status UI.
- Added customer and admin navigation routes.
- Added secure scheduled subscription-expiration endpoint.
- Added admin notifications for coaching payment and booking events.
- Kept `prisma/schema.prisma` unchanged.

## Remaining
- Add customer-facing rescheduling UI using the existing reschedule action.
- Add renewal-specific UI copy while retaining the existing pending-subscription workflow.
- Add automated expiration/reminder scheduler configuration in the deployment platform.
- Run the deployment security upgrade for Next.js once the user has chosen upgrade scope.

## Known limitations
- The CoachingPlan schema has no duration field, so approved subscriptions use a 30-day cycle as a documented implementation convention.
- The schema has no payment rejection-reason field. Rejection reasons are stored as `REJECTED: ...` in `paymentReference` and shown in customer/admin UI.
- The schema has no plan-to-room relation or coaching-room source marker. Approval adds access to all published rooms, and existing/manual/membership room access is preserved. Coaching-only access cannot be revoked safely when a subscription expires because RoomAccess has no source-of-grant field.
- The schema has no dedicated payment or credit history model. History is represented by CoachingSubscription and CoachingSession records.

## Files added
- src/server/coaching-queries.ts
- src/server/coaching-actions.ts
- src/components/CoachingCustomerPage.tsx
- src/components/CoachingAdminPage.tsx
- src/app/app/coaching/page.tsx
- src/app/dashboard/coaching/page.tsx
- src/app/api/coaching/lifecycle/route.ts
- src/coaching.css

## Files modified
- src/components/AdminShell.tsx
- src/components/CustomerAppShell.tsx

## Verification
- Initial/final schema checksum: `21b557aeef1ac2ab8136d30a610fa5a9c679e3bdd419fa736b018d6359e47b41`
- `npx tsc --noEmit`: passed.
- `npx prisma validate`: passed; schema remains valid and unchanged.
- `npm run build`: application compiled, generated routes, and completed page collection; Next.js then exited because the installed Next.js version has a security advisory. Upgrade is required before deployment.
