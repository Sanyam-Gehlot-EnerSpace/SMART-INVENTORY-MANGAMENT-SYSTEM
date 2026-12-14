# Staff App (`staff-app/`) — Audit Report (Pass 1)

**Date:** 2026-12-14  
**Auditor:** Pass 1 static + test + build audit (no code changes made).  
**Missing Reference Doc:** `docs/FEATURES_and_WORKFLOW.md` is not present in `docs/`, so `FEATURES §5.*` could not be cross-checked directly from disk.

## Checks Run During Pass 1

| Check | Command | Result |
|---|---|---|
| Static analysis | `flutter analyze` | Passed (`No issues found!`) |
| Unit & widget tests | `flutter test` | Passed (`29` tests, mocked HTTP/repositories + in-memory Drift DB) |
| Release Android build | `flutter build apk --release --dart-define-from-file=env.json` | Passed (`build/app/outputs/flutter-apk/app-release.apk`, `80.0MB`) |
| Debug APK device launch | `adb install` + `am start` on `V2141` (`1398881816001K0`) | Launched against Prism mock (`pid 13533`); full manual E2E against real backend not yet run |
| Repo cleanliness | `grep` for `TODO`/`FIXME`/`Inter`/placeholders | No `TODO`, no `Inter` font, zero callers of placeholder widgets (`feature_placeholder_sheet.dart` & `tab_placeholder_screen.dart` unused) |

---

## Audit Matrix

### A. Screens (`03_STAFF_APP_SANYAM.md`)

| ID | Item | Status | Evidence (file, test) | Severity |
|---|---|---|---|---|
| S-01 | Login (`identifier + password` only) | DONE | `lib/features/auth/presentation/login_screen.dart`; `test/widget_test.dart`, `test/features/auth/auth_controller_test.dart` | — |
| S-02 | Change password (forced when `mustChangePassword`) | PARTIAL | `lib/features/auth/presentation/change_password_screen.dart`, `lib/core/router/app_router.dart`; tested in `auth_controller_test.dart`, no widget test for `ChangePasswordScreen` UI or sign-out escape hatch | P3 |
| S-03 | Location select (incl. empty assigned locations) | PARTIAL | `lib/features/auth/presentation/location_select_screen.dart`; state tested in `auth_controller_test.dart`, no dedicated widget test for `LocationSelectScreen` | P3 |
| S-04 | Shell & floating bottom pill bar (`Home, Tasks, Scan, Inventory, Profile`) | DONE | `lib/shared/widgets/app_shell.dart` (`64×64` raised Scan); `test/widget_test.dart` | — |
| S-05 | Home (`/tasks/my`, quick actions, alerts, requests, no fake numbers) | DONE | `lib/features/home/presentation/home_screen.dart`; `test/features/s2_screens_test.dart` | — |
| S-06 | Tasks tab (`/tasks/my`, transfer/request routing) | PARTIAL | `lib/features/tasks/presentation/tasks_screen.dart`; wired in `app_router.dart`, no dedicated widget test for `TasksScreen` | P3 |
| S-07 | Scan (camera permission pre-prompt, torch, manual entry, dedup, 404 -> New Item Request) | DONE | `lib/features/scan/presentation/scan_screen.dart`, `scan_deduplicator.dart`, `camera_permission_service.dart`; `test/features/scan/scan_deduplicator_test.dart`, `test/features/s2_screens_test.dart` (live camera plugin untested in headless tests) | — |
| S-08 | Inventory list & ItemSheet (search, health/category filters, new `StockLevel` fields, Locations/Movements/Info) | DONE | `lib/features/items/presentation/inventory_screen.dart`, `item_sheet.dart`; `test/features/s2_screens_test.dart` | — |
| S-09 | Receive manual (`/stock/in`, 10 s undo, `Idempotency-Key`, draft) | DONE | `lib/features/stock_in/presentation/receive_screen.dart`; `test/features/s3_flows_test.dart`, `test/features/s5_offline_and_accessibility_test.dart` | — |
| S-10 | Issue (`/stock/out`, purpose, reason, `INSUFFICIENT_STOCK` + retry) | DONE | `lib/features/stock_out/presentation/issue_screen.dart`; `test/features/s3_flows_test.dart` | — |
| S-11 | Transfer send (`/transfers`) | PARTIAL | `lib/features/transfer/presentation/transfer_send_screen.dart`: uses assigned `authState.locations` instead of `GET /locations?purpose=destination` (breaks single-location staff, see R1); no widget test; no line-remove button | P1 |
| S-12 | Transfer receive (`/transfers/{id}/receive`) & Transfers list | PARTIAL | `transfer_receive_screen.dart` (`s3_flows_test.dart` DONE), `transfers_screen.dart` (no widget test, no `direction=in\|out` filter) | P3 |
| S-13 | Bin move (`/stock/bin-moves`) | DONE | `lib/features/transfer/presentation/bin_move_screen.dart`; `test/features/s3_flows_test.dart` | — |
| S-14 | Requests (`DAMAGE`, `EXPIRED`, `ADJUSTMENT`, `WRITE_OFF`, `NEW_ITEM`) + photo upload | PARTIAL | `lib/features/requests/presentation/request_form_screen.dart`: sends `-_qty` for `DAMAGE`/`EXPIRED`/`WRITE_OFF` instead of positive qty (violates R2); resubmit fails to restore `itemId`; `_pendingIdempotencyKey` not cleared on form edit after error (violates R10) | P1 |
| S-15 | My requests (resubmit, cancel) & Activity (`/stock/movements`) | DONE | `my_requests_screen.dart`, `activity_screen.dart`; `test/features/s4_screens_test.dart` | — |
| S-16 | Alerts (`/notifications`, mark read) | DONE | `alerts_screen.dart`, `alerts_repository.dart`; `test/features/s4_screens_test.dart` | — |
| S-17 | Profile & Settings (Theme, Glove Mode, Haptics, Switch Location, Sign Out) | DONE | `profile_shell_screen.dart`, `settings_controller.dart`; `test/features/s4_screens_test.dart`, `test/features/s5_offline_and_accessibility_test.dart` | — |

### B. Contract & Clarified Rules (`06` §1, `openapi.yaml`)

| ID | Item | Status | Evidence (file, test) | Severity |
|---|---|---|---|---|
| R-01 | `GET /locations?purpose=destination` for transfer destinations | MISSING | `transfer_send_screen.dart:125` reads `authState.locations` (`GET /locations` without `?purpose=destination`). Note: `openapi.yaml` also lacks `?purpose` on `/locations` (coordinate contract update with Repo Lead). | P1 |
| R-02 | `Request.qtyDelta` positive for `DAMAGE`/`EXPIRED`/`WRITE_OFF`, signed for `ADJUSTMENT`, omitted for `NEW_ITEM` | PARTIAL | `request_form_screen.dart:256-258` sends `-_qty` for `DAMAGE`/`EXPIRED`/`WRITE_OFF` (wrong sign). `ADJUSTMENT` signed & `NEW_ITEM` `null` are correct. | P1 |
| R-03 | `RequestFormScreen` resubmit (`SENT_BACK`) restores full request (`itemId`, `qtyDelta`, `newItem`) | PARTIAL | `request_form_screen.dart:158-179` restores `type`, `reasonCode`, `note`, `photoUrls`, `qtyDelta`, `newItem`, but omits `existing.itemId`, causing `itemId: null` on resubmit of stock requests unless user re-looks up SKU. | P1 |
| R-04 | `POST /uploads` URL handling (R7: absolute `PUBLIC_URL`, no auth needed on GET) | DONE | `requests_repository.dart`, `inventory_screen.dart:326` (`Uri.parse(ApiConfig.baseUrl).resolve(imageUrl!)` handles both absolute and relative URLs) | — |
| R-05 | `mustChangePassword` blocks non-auth endpoints (R8) | DONE | `auth_controller.dart:54-60, 99-105`, `dio_client.dart:109-115`; `dio_client_test.dart`, `auth_controller_test.dart` | — |
| R-06 | Mobile refresh & logout send `{refreshToken}` + `X-Client: mobile` (R9) | DONE | `dio_client.dart:158-167`, `auth_repository.dart:89-99`; `dio_client_test.dart` | — |
| R-07 | Same `Idempotency-Key` with different body returns 409 (R10) & double-tap protection | PARTIAL | `UndoSendService.retryLastFailed` reuses same key (`undo_send_service_test.dart`), **but** (a) `request_form_screen.dart:271` keeps `_pendingIdempotencyKey` even if user edits fields after an error, and (b) `ReceiveScreen`/`IssueScreen`/`BinMoveScreen`/`TransferSendScreen`/`TransferReceiveScreen` do not disable Confirm while `undoSendService.hasPending` is true (double-tap schedules a second POST). | P2 |
| R-08 | Models match `docs/api/openapi.yaml` | DONE | `user.dart`, `location.dart`, `master_data.dart`, `item.dart`, `stock_level.dart`, `movement.dart`, `task_item.dart`, `app_notification.dart`, `inventory_request.dart`, `transfer.dart`; `dio_client_test.dart`, `items_models_test.dart` | — |

### C. Behaviour, Security, Build & Accessibility (`03` & `06` §4)

| ID | Item | Status | Evidence (file, test) | Severity |
|---|---|---|---|---|
| B-01 | API client: `X-Client: mobile`, queued single 401 refresh, expired session -> `/login` | DONE | `lib/core/network/dio_client.dart`; `test/core/dio_client_test.dart` (4 tests) | — |
| B-02 | 10 s undo toast holds POST, cancels on Undo, flushes on background | DONE | `lib/core/network/undo_send_service.dart`; `test/core/undo_send_service_test.dart` | — |
| B-03 | Offline: Drift cache readable, form drafts kept, banner shown, submit blocked | DONE | `app_database.dart`, `stock_cache_repository.dart`, `draft_repository.dart`, `connectivity_provider.dart`; `test/features/s5_offline_and_accessibility_test.dart` | — |
| B-04 | Camera denied, permanently denied, unknown barcode, expired session, no assigned location | PARTIAL | Handled in `scan_screen.dart`, `dio_client.dart`, `location_select_screen.dart`; `scan_screen` prompt + 404 tested (`s2_screens_test.dart`), `permanentlyDenied` UI & empty `LocationSelectScreen` UI lack dedicated widget tests | P3 |
| B-05 | Release Android build + `INTERNET` permission in main manifest + debug-only cleartext | DONE | `android/app/src/main/AndroidManifest.xml` (`INTERNET`, `CAMERA`), `src/debug/AndroidManifest.xml` (`usesCleartextTraffic="true"`), `flutter build apk --release` succeeded (`80.0MB`) | — |
| B-06 | Bundled fonts (`PlusJakartaSans`, `JetBrainsMono`), light/dark theme, 48 dp targets, 200% scale, semantics | DONE | `assets/fonts/*.ttf`, `pubspec.yaml`, `app_theme.dart`, `app_text.dart`; `test/widget_test.dart`, `test/features/s5_offline_and_accessibility_test.dart` | — |
| B-07 | Unused placeholder files left in `lib/shared/widgets/` | PARTIAL | `feature_placeholder_sheet.dart` and `tab_placeholder_screen.dart` have zero callers and should be removed in Pass 2 | P3 |
| B-08 | `git status` clean & only `staff-app/` touched | PARTIAL | Working tree currently has uncommitted S2–S5 files under `staff-app/`, `docs/api/openapi.yaml`, `docs/team/00_PROJECT_SETUP_AND_CONTRACT.md`, and untracked `docs.zip` (clean up / commit per repo rules before completion) | P3 |
| B-09 | Physical phone E2E (`Login → Scan → Receive → Issue → Transfer → Request`) against **real backend** | UNTESTED | Not yet run: real backend server is not running locally yet (`V2141` phone only launched against Prism mock). Requires running `backend/` + PostgreSQL with seed data (`00` §8). | P2 |

---

## Summary of Findings to Fix in Pass 2

- **P1 (3 items):**
  1. **R2 (`request_form_screen.dart`)**: Send positive `_qty` (not `-_qty`) for `DAMAGE`, `EXPIRED`, and `WRITE_OFF` requests.
  2. **R1 (`transfer_repository.dart` / `transfer_send_screen.dart`)**: Fetch transfer destinations from `GET /locations?purpose=destination` instead of `authState.locations` (plus align `openapi.yaml` if needed).
  3. **R3 (`request_form_screen.dart`)**: Preserve `existing.itemId` (and fetch/show item summary) when resubmitting a `SENT_BACK` request.
- **P2 (2 items):**
  1. **R10 (`request_form_screen.dart`)**: Clear `_pendingIdempotencyKey` whenever request fields change so an edited retry never reuses an old `Idempotency-Key` with a different body.
  2. **Double-tap guard (`receive_screen.dart`, `issue_screen.dart`, `bin_move_screen.dart`, `transfer_send_screen.dart`, `transfer_receive_screen.dart`)**: Disable confirm button while `undoSendService.hasPending` (or `isSending`) is true.
- **P3 (4 items):**
  1. Remove unused `feature_placeholder_sheet.dart` and `tab_placeholder_screen.dart`.
  2. Add logout action on `ChangePasswordScreen`, remove-line button on `TransferSendScreen`, and `direction` filter on `TransfersScreen`.
  3. Add widget tests for `TransferSendScreen`, `TasksScreen`, `ChangePasswordScreen`, and `LocationSelectScreen` empty state.
  4. Resolve `git status` cleanliness before marking complete.

## Untested Items (and Why)

1. **Physical phone E2E against real backend (`B-09`)**: No live `backend/` + PostgreSQL instance is running in this workspace yet; only Prism mock was running.
2. **Live hardware camera barcode scan (`S-07`)**: `MobileScanner` camera stream cannot run in headless `flutter test`; tested via `ScanDeduplicator` unit tests and manual entry widget tests.
3. **Real `ImagePicker` gallery/camera intent (`S-14`)**: Tested via mocked `PhotoPickerService`.
4. **Screens without dedicated widget tests (`S-02`, `S-03`, `S-06`, `S-11`, `S-12`)**: Covered by static analysis and repository/state unit tests, pending Pass 2 widget tests.
