# Smart Inventory Management System
## Complete Workflow: Admin and Staff

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Roles and Permission Matrix](#2-roles-and-permission-matrix)
3. [Master Workflow (End to End)](#3-master-workflow-end-to-end)
4. [Admin Workflows](#4-admin-workflows)
5. [Staff Workflows](#5-staff-workflows)
6. [Admin and Staff Handoff Workflows](#6-admin-and-staff-handoff-workflows)
7. [Smart (AI) Features in the Workflow](#7-smart-ai-features-in-the-workflow)
8. [Notifications and Alerts](#8-notifications-and-alerts)
9. [Status Definitions](#9-status-definitions)
10. [Business Rules and Validations](#10-business-rules-and-validations)
11. [Exceptions and Edge Cases](#11-exceptions-and-edge-cases)
12. [Reports Schedule](#12-reports-schedule)
13. [Security and Audit](#13-security-and-audit)
14. [Screen List by Role](#14-screen-list-by-role)
15. [Technical Notes](#15-technical-notes)
16. [Build Phases](#16-build-phases)

---

## 1. System Overview

A web dashboard and mobile app for tracking stock across one or many locations, with two roles:

| | Admin | Staff (User) |
|---|---|---|
| **Purpose** | Owns, configures and controls the system | Performs daily inventory work |
| **Typical person** | Owner, inventory or warehouse manager | Storekeeper, picker, receiving clerk, counter |
| **Main device** | Web dashboard plus mobile | Mobile app (barcode scanning) |
| **Sees costs and profit** | Yes | No (can be enabled per user) |
| **Can approve** | Yes | No |
| **Can change settings** | Yes | No |

**Design principle:** Staff do the work and raise requests; Admin approves, controls and analyses. Every action is logged.

---

## 2. Roles and Permission Matrix

| Feature / Module | Admin | Staff |
|---|---|---|
| Dashboard | Full business KPIs | Personal tasks and stock summary |
| Login with 2FA | Yes (mandatory recommended) | Optional |
| User management | Create, edit, deactivate, delete | No |
| Per-user permission toggles | Yes | No |
| Company, tax, currency settings | Yes | No |
| Locations, racks, bins | Create and edit | View only |
| Categories, brands, units | Create and edit | View only |
| Items (add, edit, delete, archive) | Yes | View; add only if permitted |
| Bulk import and export | Yes | No (or limited export) |
| Barcode and label generation | Yes | Print labels if permitted |
| View stock levels | All locations | Assigned locations |
| View cost price, margin, valuation | Yes | No (toggleable) |
| Stock in (receiving) | Yes | Yes |
| Stock out (issue) | Yes | Yes |
| Transfers | Create and approve | Create; large ones need approval |
| Stock adjustment | Direct, with reason | Request only |
| Damage, wastage, write-off | Direct or approve | Request only |
| Void or reverse a transaction | Yes | No |
| Cycle counts | Create, assign, approve | Perform and submit |
| Suppliers and customers | Full control | View only |
| Purchase orders | Create, approve, send | View; receive against PO |
| Sales orders and invoices | Create and approve | Pick, pack and dispatch |
| Returns | Approve and process | Receive and record |
| Reports and analytics | All | Limited (own activity, stock list) |
| AI forecasts and insights | Full | Alerts only |
| Audit logs | Full | No |
| Notifications rules | Configure | Receive |

---

## 3. Master Workflow (End to End)

```mermaid
flowchart TD
    A[Admin: Setup company, locations, items, opening stock] --> B[Admin: Create staff and assign locations]
    B --> C[Staff: Daily work - receive, issue, transfer, count, pick]
    C --> D{Needs approval?}
    D -- No --> E[Stock ledger updates instantly]
    D -- Yes --> F[Request sent to Admin]
    F --> G{Admin decision}
    G -- Approve --> E
    G -- Reject --> H[Staff notified with reason]
    G -- Send back --> C
    E --> I[System checks reorder levels, expiry, anomalies]
    I --> J{Alert raised?}
    J -- Low stock --> K[Suggested PO to Admin]
    K --> L[Admin approves and sends PO to supplier]
    L --> M[Supplier delivers]
    M --> N[Staff receives goods against PO]
    N --> O[Admin verifies GRN and cost]
    O --> E
    J -- Anomaly or expiry --> P[Admin investigates or acts]
    J -- None --> Q[Admin reviews dashboard and reports]
    P --> Q
    Q --> R[Admin optimizes: reorder levels, permissions, suppliers]
    R --> C
```

**Text summary of the loop**

```
Setup -> Staff work -> Approvals -> Ledger update -> Alerts -> Reorder -> Receive -> Verify -> Reports -> Improve -> Repeat
```

---

## 4. Admin Workflows

### 4.1 Initial Setup (One Time)

| Step | Action | Details |
|---|---|---|
| 1 | Register and log in | Create the owner account; enable two-factor authentication |
| 2 | Company profile | Name, logo, address, GST/VAT number, currency, time zone, financial year |
| 3 | Tax settings | Tax rates, inclusive or exclusive pricing, HSN/SAC codes if needed |
| 4 | Locations | Create warehouses and stores; add racks, shelves and bins; set capacity |
| 5 | Categories, brands, units | Unit of measure with conversions (box = 12 pieces, and so on) |
| 6 | Add items | Manually, or bulk import by Excel/CSV: SKU, name, category, unit, barcode, images, variants, batch/serial/expiry rules |
| 7 | Generate barcodes | Auto-generate SKU, barcode or QR codes; print labels |
| 8 | Opening stock | Enter opening quantity per item per location (with batch and expiry if tracked) |
| 9 | Reorder rules | Minimum, maximum and reorder level per item per location; preferred supplier; lead time |
| 10 | Suppliers and customers | Contacts, payment terms, lead times, tax IDs |
| 11 | Approval rules | Example: adjustments above a set value, transfers above a set quantity, all write-offs need Admin approval |
| 12 | Staff accounts | Create staff, assign locations, set permissions (see 4.2) |
| 13 | Notifications | Choose alert types and channels (push, email, SMS, WhatsApp) |
| 14 | Integrations (optional) | Accounting software, e-commerce, shipping, payment gateway |

```mermaid
flowchart LR
    A[Company profile] --> B[Taxes and currency]
    B --> C[Locations and bins]
    C --> D[Categories and units]
    D --> E[Items and barcodes]
    E --> F[Opening stock]
    F --> G[Reorder rules]
    G --> H[Suppliers]
    H --> I[Approval rules]
    I --> J[Create staff]
    J --> K[Go live]
```

### 4.2 User (Staff) Management

**Create a staff account**
1. Open Users, then Add User.
2. Enter name, phone and email, and generate a temporary password.
3. Assign one or more locations (the staff member sees only these).
4. Set permission toggles:
   - View cost price (default: off)
   - Add or edit items (default: off)
   - Create transfers (default: on)
   - Export data (default: off)
   - Approve small adjustments up to a limit (default: off)
5. Save. The staff member receives login details and must change the password at first login.

**Ongoing management**
- Edit permissions or locations at any time.
- Reset password, force logout, or block a device.
- Deactivate an account when staff leave (history is preserved; deletion is not allowed once the user has transactions).
- Review each user's activity, login history and error or rejection rate.
- Temporarily delegate approval rights during leave (optional).

### 4.3 Master Data Management

| Data | Admin actions |
|---|---|
| **Items** | Add, edit, duplicate, archive, delete (only if no transactions); set variants, kits and bundles; set batch, serial and expiry rules; attach images and documents |
| **Categories and brands** | Create, rename, merge, reorder |
| **Units** | Define base unit and conversions |
| **Locations** | Add warehouse, store, rack, shelf, bin; set capacity; mark as quarantine or damage location |
| **Suppliers** | Add, edit, rate, set terms and price lists |
| **Customers** | Add, edit, set price list and credit limit |
| **Bulk operations** | Import or export via CSV/Excel; bulk price update; bulk reorder-level update; import validation report |
| **Labels** | Generate and print barcode, QR and shelf labels |

### 4.4 Daily Admin Routine

1. Open the dashboard and review:
   - Total stock value and today's movements
   - Low-stock and out-of-stock items
   - Near-expiry and expired items
   - Pending approvals
   - Overdue purchase orders and expected deliveries
   - Anomaly alerts
   - Staff activity summary
2. Process pending approval requests (see 4.5).
3. Approve suggested purchase orders (see 4.6).
4. Review count variances and corrections (see 4.8).
5. Check anomaly alerts and take action (see 4.7).
6. Review the day's movements and exceptions before closing.

### 4.5 Approval Workflow (Staff Requests)

Types of requests: stock adjustment, damage, wastage, write-off, large transfer, new-item request, return acceptance, quantity mismatch on receiving.

```mermaid
sequenceDiagram
    participant S as Staff
    participant Sys as System
    participant A as Admin
    S->>Sys: Submit request (item, qty, reason, photo)
    Sys->>A: Notification (push and in-app)
    A->>Sys: Open request, review details and history
    alt Approve
        A->>Sys: Approve
        Sys->>Sys: Post to stock ledger (requester and approver recorded)
        Sys->>S: Notify: approved
    else Reject
        A->>Sys: Reject with comment
        Sys->>S: Notify: rejected with reason
    else Send back
        A->>Sys: Request more information
        Sys->>S: Notify: needs correction
        S->>Sys: Resubmit
    end
```

**What Admin reviews on each request**
- Item, location, batch, current system quantity
- Requested change and value impact
- Reason code and notes
- Photo evidence
- Requester's recent request history and rejection rate
- Similar past adjustments for the same item

**Admin actions:** Approve, Approve with changed quantity, Reject (comment required), Send back for correction, Escalate to audit (flag for count).

**Bulk approval:** Select several low-risk requests and approve together.

### 4.6 Purchasing and Reorder Workflow

```mermaid
flowchart TD
    A[Stock falls below reorder level] --> B[System alerts Admin]
    B --> C[System suggests PO: quantity, supplier, expected date]
    C --> D{Admin review}
    D -- Edit --> C
    D -- Approve --> E[PO created and sent by email, WhatsApp or PDF]
    D -- Reject --> Z[Alert snoozed or reorder level adjusted]
    E --> F[Supplier confirms]
    F --> G[Goods arrive]
    G --> H[Staff receives against PO and scans]
    H --> I{Quantity and quality match?}
    I -- Yes --> J[GRN posted, stock updated]
    I -- Partial or damaged --> K[Admin alerted]
    K --> L{Admin decision}
    L -- Accept --> J
    L -- Shortage claim --> M[Claim raised with supplier]
    L -- Return goods --> N[Purchase return created]
    J --> O[Admin matches supplier invoice and cost]
    O --> P[Valuation and landed cost updated]
```

**Admin purchasing features**
- Create PO manually or from a suggestion; purchase requisition approval if enabled
- Compare supplier prices and request quotes (RFQ)
- Partial deliveries and backorder tracking
- Landed cost allocation (freight, duty, handling) across items
- Purchase returns and debit notes
- Supplier scorecard: on-time delivery, quality, price variance
- Supplier portal (optional): PO confirmation, shipping notice, invoice upload

### 4.7 Stock Control and Loss Prevention

| Admin task | How it works |
|---|---|
| **Direct adjustment** | Admin selects item, location, quantity and reason code; ledger updates and is logged |
| **Write-off** | Damaged, expired or lost items are moved out of stock with a reason and optional photo |
| **Void or reverse** | Admin reverses a wrong transaction; the original remains in the log with a reversal entry |
| **Anomaly alerts** | System flags repeated adjustments by one user, high-value losses, unusual night activity, frequent negative corrections |
| **Investigate** | Open the audit log and staff activity report; compare against counts |
| **Act** | Restrict the user's permissions, schedule a surprise count, or escalate |
| **Quarantine** | Move suspect or recalled stock to a quarantine location so it cannot be issued |

### 4.8 Cycle Count and Physical Audit

```mermaid
flowchart TD
    A[Admin creates count task] --> B[Choose scope: location, category, ABC class or random sample]
    B --> C[Assign to staff and set due date]
    C --> D[Staff counts by scanning - blind count]
    D --> E[Staff submits counts]
    E --> F[System calculates variance]
    F --> G{Variance within tolerance?}
    G -- Yes --> H[Auto-accepted, Admin sees summary]
    G -- No --> I[Admin reviews item by item]
    I --> J{Decision}
    J -- Recount --> C
    J -- Approve --> K[Adjustment posts to ledger]
    J -- Investigate --> L[Audit log check]
    H --> M[Count report saved]
    K --> M
```

**Admin options:** schedule recurring counts (high-value items more often), full stock audit, surprise count, set variance tolerance (quantity and value), view count history and accuracy percentage per location and per staff.

### 4.9 Transfer Management

1. Admin creates a transfer, or approves one created by staff when it exceeds the set limit.
2. Stock moves to **In-Transit** status from the source location.
3. The receiving location confirms by scan.
4. Admin is alerted if the received quantity differs or if the transfer is delayed beyond the allowed time.
5. Admin resolves the mismatch: accept, adjust, or investigate.

### 4.10 Sales, Dispatch and Returns (If Used)

**Sales**
1. Admin creates or approves a sales order; stock is reserved (available quantity drops, on-hand stays).
2. System checks availability (available-to-promise) and handles backorders and partial fulfilment.
3. A pick list is generated and assigned to staff.
4. Staff picks, packs and dispatches by scan.
5. Admin generates the invoice, records delivery and proof of delivery, and tracks payment status.

**Returns**
1. Customer return is recorded by staff (item, quantity, condition, photo).
2. Admin approves the return and chooses: restock, send to damage location, or scrap.
3. Credit note is issued; stock and finance update accordingly.

**Returns to supplier:** Admin creates a purchase return, staff dispatches, debit note is generated.

### 4.11 Costing, Valuation and Finance

- Choose a valuation method: FIFO, weighted average or standard cost
- View inventory value by item, category and location
- COGS, gross margin and profit by item, customer or period
- Landed cost allocation
- Tax reports (GST/VAT) and multi-currency conversion
- Export to accounting software (Tally, QuickBooks, Zoho Books, Xero) or by file
- Cost fields are visible to Admin only unless a staff permission is granted

### 4.12 Reports and Analytics

| Frequency | Reports Admin reviews |
|---|---|
| **Daily** | Dashboard, stock movements, pending approvals, low-stock list, expiry list, staff activity |
| **Weekly** | Fast and slow movers, supplier delivery performance, adjustment and write-off summary, count accuracy |
| **Monthly** | Valuation, COGS, margin, shrinkage and damage, dead stock, ABC analysis, inventory turnover, purchase and sales analysis |
| **On demand** | Stock ledger by item, batch and serial trace, audit trail, custom report builder |

All reports support filters, saved views, scheduled email delivery, and export to PDF, Excel and CSV.

### 4.13 System Settings and Security

- Company, tax, currency and numbering (PO, GRN, invoice formats)
- Approval thresholds and tolerance limits
- Reason codes for adjustments, damages and returns
- Notification rules and channels
- Role permissions and per-user overrides
- Security: two-factor authentication, password policy, session timeout, device blocking, IP restriction (optional)
- Backup and restore, data retention policy
- Integrations and API keys
- Audit log access and export

---

## 5. Staff Workflows

### 5.1 Login and Home Screen

1. Log in with username and password (and OTP if enabled); first-time users set a new password.
2. Select the working location if assigned to more than one.
3. Home screen shows:
   - Today's tasks: receiving, picking, transfers, counts
   - Quick actions: Scan, Receive, Issue, Transfer, Count, Request
   - Alerts for their location (low stock, near-expiry)
   - Status of their submitted requests

### 5.2 Search and Stock Lookup

1. Tap Scan (camera or Bluetooth scanner) or type name, SKU or barcode.
2. The item screen shows: photo, SKU, available quantity, reserved quantity, location and bin, batch and expiry, and stock in other assigned locations.
3. Cost, margin and supplier pricing are hidden (unless permitted).
4. From the item screen, the staff member can start Stock In, Stock Out, Transfer, Report Damage or Request Adjustment.

### 5.3 Receiving Goods (Stock In)

```mermaid
flowchart TD
    A[Open Receive] --> B{Against a PO?}
    B -- Yes --> C[Select or scan PO]
    B -- No --> D[Manual receiving - Admin notified]
    C --> E[Scan each item]
    D --> E
    E --> F[Enter received quantity]
    F --> G[Enter batch, serial and expiry if required]
    G --> H[Mark condition: good or damaged]
    H --> I[Add photo if damaged or short]
    I --> J{Quantity matches PO?}
    J -- Yes --> K[Submit - stock updates]
    J -- No --> L[Submit with discrepancy - Admin alerted]
    K --> M[System suggests putaway bin]
    L --> M
    M --> N[Staff puts away and scans bin]
```

**Details**
- Over-receiving beyond the PO tolerance is blocked or sent for Admin approval.
- Damaged items are received into the damage or quarantine location, not available stock.
- Putaway suggestion uses bin capacity, item type and pick frequency.
- Print labels for new batches if needed.

### 5.4 Issuing Stock (Stock Out)

1. Open Issue and select the purpose: sales order, internal use, sample, or other (reason code required).
2. Scan the item and enter the quantity; the system checks available stock.
3. For batch-tracked items, the system suggests the batch (FEFO: first-expiry-first-out, or FIFO).
4. Confirm. Stock reduces immediately.
5. If the quantity exceeds available stock, the app blocks the action (negative stock is not allowed by default).

### 5.5 Picking, Packing and Dispatch

```mermaid
flowchart LR
    A[Receive pick list] --> B[Follow optimized pick path]
    B --> C[Scan item at bin]
    C --> D[Confirm quantity]
    D --> E{All lines picked?}
    E -- No --> B
    E -- Yes --> F[Pack and scan package]
    F --> G[Print or attach packing slip]
    G --> H[Dispatch and mark handed over]
```

- Short picks (stock not found) are reported on the spot; the system updates availability and alerts Admin.
- Dispatch records carrier, tracking number and proof of delivery if available.

### 5.6 Transfers Between Locations or Bins

**Sending side**
1. Open Transfer, choose source and destination.
2. Scan items and enter quantity.
3. If over the set limit, the transfer goes to Admin for approval first.
4. Submit. Stock is marked **In-Transit**.

**Receiving side**
1. Open Incoming Transfers and scan the items.
2. Enter received quantity and confirm.
3. If it differs from the sent quantity, a mismatch is raised to Admin.

**Internal bin move:** Scan item, scan the new bin, confirm. Normally no approval is needed.

### 5.7 Damage, Wastage and Expiry Reporting

1. Scan the item and choose Report Damage or Expired.
2. Enter quantity, reason code and a photo.
3. Submit. The item is moved to the damage location and a request goes to Admin.
4. Status is tracked: Pending, Approved or Rejected.

### 5.8 Stock Adjustment Request

1. Scan the item and tap Request Adjustment.
2. Enter the correct quantity or the difference, choose a reason code, and add notes and a photo.
3. Submit. The system shows the value impact only to Admin.
4. Staff track the status. Approved changes post to the ledger; rejected ones show Admin's comment.

### 5.9 Cycle Count Task

1. Open Counts and select an assigned task.
2. The system quantity is hidden (blind count).
3. Go to each bin, scan the item and enter the counted quantity.
4. Add notes for unknown, damaged or mislocated items.
5. Submit. The system calculates variance; Admin reviews.
6. If Admin requests a recount, a new task appears.

### 5.10 Returns Handling

- **Customer return:** scan the item, enter quantity, condition and reason, add a photo, and submit. Admin decides restock or scrap.
- **Return to supplier:** receive the instruction from Admin, pick the items, scan and dispatch.

### 5.11 New Item Request (If Not Permitted to Add)

1. Open Request New Item.
2. Enter name, category, unit, barcode (if any), and a photo.
3. Submit. Admin reviews, completes the details and creates the item.

### 5.12 Offline Mode

- Core actions (scan, receive, issue, count) work without internet.
- Data is stored securely on the device and synced automatically when the connection returns.
- Conflicts (for example, stock changed by another user) are flagged for the staff member or Admin to resolve.
- A sync status indicator shows pending and failed items.

### 5.13 My Activity and Notifications

- View personal history: transactions, requests and counts.
- Notifications: assigned tasks, approval results, low stock at their location, near-expiry items, count due dates.
- Staff cannot edit or delete submitted transactions; corrections go through a request.

---

## 6. Admin and Staff Handoff Workflows

### 6.1 Receiving and Verification

```mermaid
sequenceDiagram
    participant Su as Supplier
    participant St as Staff
    participant Sys as System
    participant A as Admin
    Su->>St: Delivers goods
    St->>Sys: Scan PO and items, enter quantities and condition
    alt Matches PO
        Sys->>Sys: Post GRN, update stock
    else Discrepancy
        Sys->>A: Alert with quantities and photos
        A->>Sys: Accept, claim or return
    end
    A->>Sys: Match supplier invoice and verify cost
    Sys->>Sys: Update valuation and landed cost
```

### 6.2 Adjustment

```
Staff finds a difference -> Submits request with reason and photo -> Admin reviews
-> Approve -> Ledger updates, both users recorded -> Staff notified
-> Reject -> Staff notified with comment
```

### 6.3 Cycle Count

```
Admin creates task -> Staff counts blind -> System calculates variance
-> Within tolerance: auto-accept -> Outside tolerance: Admin reviews
-> Recount or approve -> Ledger updates -> Count report saved
```

### 6.4 Transfer

```
Staff creates transfer -> (Large: Admin approves) -> In-Transit
-> Receiving staff scans -> Match: complete -> Mismatch: Admin alert and resolution
```

### 6.5 Sales Fulfilment

```
Admin creates sales order -> Stock reserved -> Pick list to Staff
-> Staff picks, packs, dispatches -> Admin invoices and tracks delivery
-> Return? Staff records -> Admin approves restock or scrap
```

### 6.6 Low-Stock Reorder

```
System detects low stock -> Alerts Admin -> Suggests PO -> Admin approves -> Supplier
-> Goods arrive -> Staff receives -> Admin verifies GRN and invoice
```

### 6.7 Responsibility Summary

| Process | Staff does | Admin does | System does |
|---|---|---|---|
| Receiving | Scan, count, enter batch and expiry | Verify GRN, cost and invoice | Update stock, suggest putaway |
| Issuing | Scan and issue | Review unusual issues | Block negative stock, suggest FEFO batch |
| Adjustment | Request with reason and photo | Approve or reject | Post to ledger, log both users |
| Transfer | Create, send, receive | Approve large ones, resolve mismatch | Track in-transit |
| Cycle count | Count blind and submit | Create, review, approve | Calculate variance |
| Purchasing | Receive goods | Approve PO, manage suppliers | Suggest PO, track delivery |
| Sales | Pick, pack, dispatch | Create order, invoice | Reserve stock, check availability |
| Returns | Record and receive | Decide restock or scrap | Update stock and credit note |
| Monitoring | Report issues | Review dashboards and alerts | Detect anomalies, send alerts |

---

## 7. Smart (AI) Features in the Workflow

| Feature | Where it appears | Who sees it |
|---|---|---|
| **Demand forecasting** | Predicts future demand from sales history, seasonality and trends | Admin |
| **Smart reorder points and safety stock** | Auto-calculated from lead time and demand variability | Admin |
| **Automated replenishment** | Suggested or auto-created POs | Admin approves |
| **ABC / XYZ analysis** | Classifies items by value and demand variability; drives count frequency | Admin |
| **Dead and slow-stock detection** | Flags items for discount, transfer or liquidation | Admin |
| **Anomaly detection** | Alerts on unusual adjustments, shrinkage, repeated corrections, odd-hour activity | Admin |
| **Expiry management (FEFO)** | Suggests earliest-expiry batch to issue; alerts before expiry | Admin and Staff |
| **Smart putaway and pick path** | Suggests best bin and the shortest picking route | Staff |
| **Stock balancing** | Recommends transfers from overstocked to understocked locations | Admin |
| **Markdown suggestions** | Recommends price cuts for aging stock | Admin |
| **Natural-language search** | Example: "Show items below reorder level in Warehouse 2" | Admin (staff: stock lookup only) |

---

## 8. Notifications and Alerts

| Alert | Admin | Staff | Channel |
|---|---|---|---|
| Low stock / out of stock | Yes | Own location only | Push, email |
| Overstock | Yes | No | Dashboard |
| Near-expiry and expired | Yes | Yes (pick priority) | Push |
| Pending approval request | Yes | No | Push, in-app |
| Request approved or rejected | No | Yes | Push |
| Task or count assigned | No | Yes | Push |
| Count variance above threshold | Yes | No | Push, email |
| Anomaly or unusual activity | Yes | No | Push, SMS |
| PO overdue / delivery delay | Yes | No | Email |
| Receiving discrepancy | Yes | No | Push |
| Transfer delayed or mismatched | Yes | Receiving staff | Push |
| New login from unknown device | Yes | Own account | Email, SMS |
| Backup status | Yes | No | Email |
| Sync failure (offline) | No | Yes | In-app |

Admin can configure rules per alert type (threshold, frequency, channel).

---

## 9. Status Definitions

**Stock states:** Available, Reserved, In-Transit, Damaged, Quarantined, Expired.

**Request status:** Draft, Pending, Approved, Rejected, Sent Back, Cancelled.

**Purchase order status:** Draft, Pending Approval, Approved, Sent, Partially Received, Received, Closed, Cancelled.

**Transfer status:** Draft, Pending Approval, In-Transit, Received, Mismatch, Cancelled.

**Cycle count status:** Scheduled, Assigned, In Progress, Submitted, Under Review, Recount Requested, Approved, Closed.

**Sales order status:** Draft, Confirmed (stock reserved), Picking, Packed, Dispatched, Delivered, Returned, Cancelled.

**User status:** Active, Inactive, Blocked, Locked (too many failed logins).

---

## 10. Business Rules and Validations

1. Negative stock is blocked by default (Admin can allow per location).
2. Every transaction records user, device, time and location.
3. Staff cannot edit or delete posted transactions; corrections go through reversal or an adjustment request.
4. Adjustments, write-offs and transfers above Admin-defined limits require approval.
5. The requester cannot approve their own request.
6. Batch and expiry are mandatory for items flagged as batch- or expiry-tracked; expired stock cannot be issued.
7. Serial-tracked items must be scanned individually and cannot be duplicated.
8. Receiving beyond the PO tolerance requires approval.
9. Items with transactions cannot be deleted, only archived.
10. Reason codes are mandatory for adjustments, damages and write-offs.
11. Photo evidence is mandatory above an Admin-set value.
12. Count tasks use blind counting; staff cannot see system quantity.
13. Cost and margin fields are masked in API responses for staff, not only hidden in the UI.
14. Staff can act only on their assigned locations.
15. Locked or deactivated users are logged out immediately.

---

## 11. Exceptions and Edge Cases

| Situation | Handling |
|---|---|
| Barcode not found | Staff can search manually or send a "new item request"; Admin is notified |
| Duplicate barcode | System blocks and shows the conflicting item |
| Received more than ordered | Blocked or sent to Admin for approval |
| Received less than ordered | Partial GRN; backorder remains open; Admin decides on claim |
| Damaged on arrival | Received into damage location; Admin raises claim or return |
| Short pick | Staff reports; availability updates; Admin alerted; backorder created |
| Transfer quantity mismatch | Admin resolves: accept, adjust or investigate |
| Offline conflict | Flagged on sync; resolved by staff or Admin |
| Wrong transaction posted | Admin voids or reverses; original stays in the log |
| Staff forgets to submit count | Task stays open; Admin is reminded; can reassign |
| Staff leaves company | Admin deactivates, forces logout, reassigns open tasks |
| Recalled or suspect batch | Admin quarantines the batch; it is blocked from issue |
| Device lost | Admin blocks the device and forces logout |
| Admin unavailable | Delegated approver covers (if configured) |

---

## 12. Reports Schedule

| Report | Frequency | Owner |
|---|---|---|
| Dashboard review | Daily | Admin |
| Stock movement and ledger | Daily / on demand | Admin |
| Low stock and reorder list | Daily | Admin |
| Expiry report | Daily or weekly | Admin |
| Staff activity and approvals | Weekly | Admin |
| Supplier performance | Weekly or monthly | Admin |
| Fast, slow and dead stock | Monthly | Admin |
| ABC analysis and turnover | Monthly | Admin |
| Valuation, COGS and margin | Monthly | Admin / Accountant |
| Shrinkage and damage | Monthly | Admin |
| Count accuracy | After each count | Admin |
| Audit trail | On demand | Admin |

Reports can be emailed automatically to the owner or accountant and exported to PDF, Excel and CSV.

---

## 13. Security and Audit

- Encryption in transit and at rest
- Two-factor authentication, password policy, session timeout
- Role and location-based access enforced on the server
- Device management and remote logout
- Full audit log: who, what, when, from where, old and new values
- Automatic backups and disaster recovery
- Data retention and export policies
- Protection against brute force and common web attacks

---

## 14. Screen List by Role

**Admin (web and mobile)**
1. Dashboard
2. Users and permissions
3. Items list, item detail, bulk import
4. Categories, brands, units
5. Locations and bins
6. Stock overview and ledger
7. Stock in, stock out, adjustments, transfers
8. Approvals inbox
9. Cycle counts and audits
10. Purchase orders, GRN, purchase returns
11. Suppliers and customers
12. Sales orders, invoices, returns
13. Valuation and costing
14. Reports and scheduler
15. AI insights and forecasts
16. Notifications and rules
17. Audit logs
18. Settings, security, integrations

**Staff (mobile)**
1. Login and location select
2. Home with tasks
3. Scan and search
4. Item detail
5. Receive goods
6. Issue stock
7. Pick and pack
8. Transfer (send and receive)
9. Report damage or expiry
10. Request adjustment
11. Cycle count
12. Returns
13. My requests and status
14. Notifications
15. My activity
16. Profile and sync status

---

## 15. Technical Notes

- **User table:** one `role` field (`admin` or `staff`) plus a `permissions` JSON column for per-user toggles.
- **Locations:** a `user_locations` table limits staff to specific warehouses.
- **Approvals:** a `status` field (`pending`, `approved`, `rejected`, `sent_back`) on adjustments, transfers and requests, with `requested_by`, `approved_by` and timestamps.
- **Stock ledger:** insert-only; corrections are reversal entries.
- **API:** permission checks on every endpoint; mask cost fields for staff.
- **Audit log:** a record for every create, update, delete and approval.
- **Offline:** local queue with idempotent sync and conflict flags.
- **Suggested stack:** React/Next.js (web), Flutter or React Native (mobile), Node.js/NestJS, Django or Laravel (backend), PostgreSQL with Redis, Python for forecasting, Docker on AWS/GCP/Azure.

---

## 16. Build Phases

| Phase | Scope |
|---|---|
| **1. MVP** | Two roles and login, item master, multi-location stock, stock in/out, transfers, barcode scanning, adjustment requests and approvals, low-stock alerts, basic reports |
| **2** | Purchase orders and GRN, batch/serial/expiry tracking, cycle counts, valuation, audit logs, offline mode |
| **3** | Sales orders and returns, forecasting, smart reorder, anomaly detection, accounting and e-commerce integrations |
| **4** | Supplier portal, RFID/IoT, advanced analytics, natural-language assistant |

---

*End of document.*
