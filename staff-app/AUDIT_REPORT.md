# Staff App (`staff-app/`) — Audit Report (Pass 1 & Pass 2)

**Date:** 2026-12-14  
**Auditor:** Pass 1 audit (`8fb5c2b`) + Pass 2 fixes & tests (`f9e3913`, `bbed00b`, `339f3bf`, `6c61407`, and Pass 2 final P3 commit).  
**Reference Cross-Check:** `docs/team/FEATURES and WORKFLOW.md` (§5 Staff Workflows) cross-checked against `staff-app/` and `docs/team/03_STAFF_APP_SANYAM.md`.

## Checks Run (Pass 2 Final — After All Code Edits)

| Check | Command | Result |
|---|---|---|
| Static analysis | `flutter analyze` | Passed (`No issues found!`) |
| Unit & widget tests | `flutter test` | Passed (`40` tests, mocked HTTP/repositories + in-memory Drift DB) |
| Release Android build | `flutter build apk --release --dart-define-from-file=env.json` | Passed (`build/app/outputs/flutter-apk/app-release.apk`, `80.0MB`) |
| Debug APK device launch (Pass 1) | `adb install` + `am start` on `V2141` (`1398881816001K0`) | Launched against Prism mock in Pass 1; full manual E2E against real backend not yet run |
| Repo cleanliness | `git status -s staff-app` | Clean inside `staff-app/` once committed |

---

## `FEATURES and WORKFLOW.md` §5 Cross-Check (`§5.1–§5.13`)

| Section | Workflow | Phase 1 Status in `staff-app/` | Notes / Phase 2 Scope |
|---|---|---|---|
| §5.1 | Login, first-time password change, location select (>1), Home (tasks, quick actions, alerts, requests) | DONE | OTP login & Cycle Count quick action are Phase 2 |
| §5.2 | Search & Stock Lookup, Item sheet (photo, SKU, available/reserved/damaged/in-transit, locations & bins, cost hidden without `viewCost`, actions) | DONE | Pass 2 added `item.imageUrl`, explicit `permissions.viewCost` guard in `_InfoTab`, and `Stock In`/`Stock Out` shortcuts alongside `Move`/`Adjust`/`Report`; batch/expiry details are Phase 2 |
| §5.3 | Receiving Goods (Stock In) — manual receiving, qty, bin, submit | DONE | PO receiving, batch/serial/expiry, quarantine bin, putaway suggestions, and label printing are Phase 2 |
| §5.4 | Issuing Stock (Stock Out) — purpose (`SALE`, `INTERNAL`, `SAMPLE`, `OTHER` + required reason code), negative stock blocked | DONE | FEFO/FIFO batch suggestion is Phase 2 |
| §5.5 | Picking, Packing & Dispatch | DEFERRED (Phase 2) | Excluded per `03_STAFF_APP_SANYAM.md` Phase 1 boundary |
| §5.6 | Transfers (send to `purpose=destination`, receive with mismatchqty, internal bin move) | DONE | Over-limit approval threshold messaging is handled server-side |
| §5.7 | Damage, Wastage & Expiry Reporting (`DAMAGE`, `EXPIRED`, `WRITE_OFF` + qty, reason code, photo upload, status tracking) | DONE | R2 positive `qtyDelta` fixed in Pass 2 |
| §5.8 | Stock Adjustment Request (`ADJUSTMENT` signed delta, reason code, note, photo, value impact hidden from staff, admin comment visible) | DONE | `directAdjust` supported when permitted within `approvalLimitQty` |
| §5.9 | Cycle Count Task | DEFERRED (Phase 2) | Excluded per `03_STAFF_APP_SANYAM.md` Phase 1 boundary |
| §5.10 | Returns Handling | DEFERRED (Phase 2) | Excluded per `03_STAFF_APP_SANYAM.md` Phase 1 boundary |
| §5.11 | New Item Request (`NEW_ITEM` name, category, unit, optional barcode, photo) | DONE | Verified against contract |
| §5.12 | Offline Mode (cached catalog/lookup, form drafts, offline banner, blocked submit) | DONE | Background auto-sync queue & conflict resolution are Phase 2 |
| §5.13 | My Activity & Notifications (`/stock/movements`, My Requests cancel/resubmit, `/notifications`) | DONE | Immutable ledger; corrections go through Requests |

---

## Audit Matrix

### A. Screens (`03_STAFF_APP_SANYAM.md`)

| ID | Item | Status | Evidence (file, test) | Severity |
|---|---|---|---|---|
| S-01 | Login (`identifier + password` only) | DONE | `lib/features/auth/presentation/login_screen.dart`; `test/widget_test.dart`, `test/features/auth/auth_controller_test.dart` | — |
| S-02 | Change password (forced when `mustChangePassword`) | DONE | `lib/features/auth/presentation/change_password_screen.dart` (AppBar Sign Out escape hatch), `lib/core/router/app_router.dart`; `test/features/auth/auth_controller_test.dart`, `test/features/auth/auth_screens_test.dart` | — |
| S-03 | Location select (incl. empty assigned locations) | DONE | `lib/features/auth/presentation/location_select_screen.dart`; `test/features/auth/auth_controller_test.dart`, `test/features/auth/auth_screens_test.dart` | — |
| S-04 | Shell & floating bottom pill bar (`Home, Tasks, Scan, Inventory, Profile`) | DONE | `lib/shared/widgets/app_shell.dart` (`64×64` raised Scan); `test/widget_test.dart` | — |
| S-05 | Home (`/tasks/my`, quick actions, alerts, requests, no fake numbers) | DONE | `lib/features/home/presentation/home_screen.dart`; `test/features/s2_screens_test.dart` | — |
| S-06 | Tasks tab (`/tasks/my`, transfer/request routing) | DONE | `lib/features/tasks/presentation/tasks_screen.dart`; `test/features/s2_screens_test.dart` | — |
| S-07 | Scan (camera permission pre-prompt, torch, manual entry, dedup, 404 -> New Item Request) | DONE | `lib/features/scan/presentation/scan_screen.dart`, `scan_deduplicator.dart`, `camera_permission_service.dart`; `test/features/scan/scan_deduplicator_test.dart`, `test/features/s2_screens_test.dart` (live camera stream untested in headless tests) | — |
| S-08 | Inventory list & ItemSheet (search, health/category filters, photo, `viewCost` guard, Locations/Movements/Info, `Stock In`/`Stock Out`/`Move`/`Adjust`/`Report` actions) | DONE | `lib/features/items/presentation/inventory_screen.dart`, `item_sheet.dart`; `test/features/s2_screens_test.dart` | — |
| S-09 | Receive manual (`/stock/in`, 10 s undo, `Idempotency-Key`, draft) | DONE | `lib/features/stock_in/presentation/receive_screen.dart`; `test/features/s3_flows_test.dart`, `test/features/s5_offline_and_accessibility_test.dart` | — |
| S-10 | Issue (`/stock/out`, purpose, reason, `INSUFFICIENT_STOCK` + retry) | DONE | `lib/features/stock_out/presentation/issue_screen.dart`; `test/features/s3_flows_test.dart` | — |
| S-11 | Transfer send (`/transfers`) | DONE | `lib/features/transfer/presentation/transfer_send_screen.dart` (`GET /locations?purpose=destination`, remove-line button, double-tap & idempotency guard); `test/features/s3_flows_test.dart` | — |
| S-12 | Transfer receive (`/transfers/{id}/receive`) & Transfers list | DONE | `transfer_receive_screen.dart`, `transfers_screen.dart` (`All`/`Incoming`/`Outgoing` `direction` filter chips); `test/features/s3_flows_test.dart` | — |
| S-13 | Bin move (`/stock/bin-moves`) | DONE | `lib/features/transfer/presentation/bin_move_screen.dart`; `test/features/s3_flows_test.dart` | — |
| S-14 | Requests (`DAMAGE`, `EXPIRED`, `ADJUSTMENT`, `WRITE_OFF`, `NEW_ITEM`) + photo upload | DONE | `lib/features/requests/presentation/request_form_screen.dart`; `test/features/s4_screens_test.dart` | — |
| S-15 | My requests (resubmit, cancel) & Activity (`/stock/movements`) | DONE | `my_requests_screen.dart`, `activity_screen.dart`; `test/features/s4_screens_test.dart` | — |
| S-16 | Alerts (`/notifications`, mark read) | DONE | `alerts_screen.dart`, `alerts_repository.dart`; `test/features/s4_screens_test.dart` | — |
| S-17 | Profile & Settings (Theme, Glove Mode, Haptics, Switch Location, Sign Out) | DONE | `profile_shell_screen.dart`, `settings_controller.dart`; `test/features/s4_screens_test.dart`, `test/features/s5_offline_and_accessibility_test.dart` | — |

### B. Contract & Clarified Rules (`06` §1, `openapi.yaml`)

| ID | Item | Status | Evidence (file, test) | Severity |
|---|---|---|---|---|
| R-01 | `GET /locations?purpose=destination` for transfer destinations | DONE | Contract updated in `decdefc`; `transfer_repository.dart`, `transfer_send_screen.dart` via `destinationLocationsProvider`; `test/features/s3_flows_test.dart` | — |
| R-02 | `Request.qtyDelta` positive for `DAMAGE`/`EXPIRED`/`WRITE_OFF`, signed for `ADJUSTMENT`, omitted for `NEW_ITEM` | DONE | `request_form_screen.dart`; verified in `test/features/s4_screens_test.dart` | — |
| R-03 | `RequestFormScreen` resubmit (`SENT_BACK`) restores full request (`itemId`, `qtyDelta`, `newItem`) | DONE | `request_form_screen.dart` stores `_existingItemId` and loads `itemsRepository.getItem(id)`; verified in `test/features/s4_screens_test.dart` | — |
| R-04 | `POST /uploads` URL handling (R7: absolute `PUBLIC_URL`, no auth needed on GET) | DONE | `requests_repository.dart`, `inventory_screen.dart`, `item_sheet.dart` (`Uri.parse(ApiConfig.baseUrl).resolve(...)` handles both absolute and relative URLs) | — |
| R-05 | `mustChangePassword` blocks non-auth endpoints (R8) | DONE | `auth_controller.dart`, `dio_client.dart`; `dio_client_test.dart`, `auth_controller_test.dart` | — |
| R-06 | Mobile refresh & logout send `{refreshToken}` + `X-Client: mobile` (R9) | DONE | `dio_client.dart`, `auth_repository.dart`; `dio_client_test.dart` | — |
| R-07 | Idempotency-Key: new key only after server rejection + form change; timeout/no-response retries same body + key; double-tap guard | DONE | `api_exception.dart` (`isServerRejection`/`isNoResponse`), `undo_send_service.dart` (`resolveKey`/`hasNoResponseFailureFor`), `request_form_screen.dart`, `my_requests_screen.dart`, and all 5 stock/transfer screens; tested in `undo_send_service_test.dart`, `s3_flows_test.dart`, `s4_screens_test.dart` | — |
| R-08 | Models match `docs/api/openapi.yaml` | DONE | `user.dart`, `location.dart`, `master_data.dart`, `item.dart`, `stock_level.dart`, `movement.dart`, `task_item.dart`, `app_notification.dart`, `inventory_request.dart`, `transfer.dart`; `dio_client_test.dart`, `items_models_test.dart` | — |

### C. Behaviour, Security, Build & Accessibility (`03` & `06` §4)

| ID | Item | Status | Evidence (file, test) | Severity |
|---|---|---|---|---|
| B-01 | API client: `X-Client: mobile`, queued single 401 refresh, expired session -> `/login` | DONE | `lib/core/network/dio_client.dart`; `test/core/dio_client_test.dart` (4 tests) | — |
| B-02 | 10 s undo toast holds POST, cancels on Undo, flushes on background | DONE | `lib/core/network/undo_send_service.dart`; `test/core/undo_send_service_test.dart` (3 tests) | — |
| B-03 | Offline: Drift cache readable, form drafts kept, banner shown, submit blocked | DONE | `app_database.dart`, `stock_cache_repository.dart`, `draft_repository.dart`, `connectivity_provider.dart`; `test/features/s5_offline_and_accessibility_test.dart` | — |
| B-04 | Camera denied, permanently denied, unknown barcode, expired session, no assigned location | DONE | Handled in `scan_screen.dart`, `dio_client.dart`, `location_select_screen.dart`; tested in `s2_screens_test.dart` (incl. `permanentlyDenied`) and `auth_screens_test.dart` | — |
| B-05 | Release Android build + `INTERNET` permission in main manifest + debug-only cleartext | DONE | `android/app/src/main/AndroidManifest.xml` (`INTERNET`, `CAMERA`), `src/debug/AndroidManifest.xml` (`usesCleartextTraffic="true"`), `flutter build apk --release --dart-define-from-file=env.json` succeeded (`80.0MB` after Pass 2 edits) | — |
| B-06 | Bundled fonts (`PlusJakartaSans`, `JetBrainsMono`), light/dark theme, 48 dp targets, 200% scale, semantics | DONE | `assets/fonts/*.ttf`, `pubspec.yaml`, `app_theme.dart`, `app_text.dart`; `test/widget_test.dart`, `test/features/s5_offline_and_accessibility_test.dart` | — |
| B-07 | Unused placeholder files left in `lib/shared/widgets/` | DONE | Deleted `feature_placeholder_sheet.dart` and `tab_placeholder_screen.dart` and removed exports from `widgets.dart` | — |
| B-08 | `git status` clean inside `staff-app/` & only `staff-app/` touched in Pass 2 | DONE | Pass 2 commits touch only `staff-app/` (`docs/` untracked files left untouched) | — |
| B-09 | Physical phone E2E (`Login → Scan → Receive → Issue → Transfer → Request`) against **real backend** | UNTESTED | Not yet run: real backend server + PostgreSQL seed instance is not running locally yet (`V2141` phone only launched against Prism mock in Pass 1). | P2 |

---

## Remaining Untested Items (and Why)

1. **Physical phone E2E against real backend (`B-09`)**: No live `backend/` + PostgreSQL instance is running in this workspace yet.
2. **Live hardware camera barcode scan (`S-07`)**: `MobileScanner` camera stream cannot run in headless `flutter test`; tested via `ScanDeduplicator` unit tests and `ScanScreen` manual lookup + permission state widget tests.
3. **Real `ImagePicker` gallery/camera intent (`S-14`)**: Tested via mocked `PhotoPickerService`.
