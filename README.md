# 📦 Package Desk

A package management system for apartment societies, hostels, offices and coworking spaces.
Reception logs every incoming parcel, residents are notified instantly, and pickup is verified with a one-time code or QR, so there is never confusion about who collected what.

## Problem

Deliveries arrive when recipients are unavailable. Packages pile up at reception, people forget them, and when something goes missing nobody can say who collected it.

## Features

**Core**
- Reception records incoming packages (courier, location, high-value flag)
- Resident notified by **email + SMS** with a pickup code and QR
- **6-digit code + QR** pickup verification
- Package status lifecycle and full history timeline
- Pending-pickup dashboard (oldest first, filterable)

**What makes it different**
- **Automatic reminders** (24h / 48h / 72h) via a Redis-backed BullMQ queue; they cancel themselves once the package is collected, and the last one escalates the package as `OVERDUE`
- **QR-based pickup** with camera scanning for staff
- **Package aging analytics**: average pickup time, aging buckets, per-courier and per-staff stats, 14-day trend (MongoDB aggregation pipelines)
- **Multiple reception staff** with role-based access and an **immutable audit log** (who, what, when, IP)
- **Risk flagging**: high-value packages, repeated wrong codes, third-party pickups, high-value third-party pickups, overdue packages, each with a severity score

## Tech stack

| Layer | Tech |
|---|---|
| Backend | Node.js, Express |
| Database | MongoDB (Mongoose) |
| Queue / cache | Redis + BullMQ |
| Auth | JWT, bcrypt, role-based access (admin / staff / resident) |
| Notifications | Nodemailer (email, Ethereal test inbox by default) + pluggable SMS adapter (mock by default) |
| QR | `qrcode` (generation), `html5-qrcode` (camera scanning) |
| Frontend | React 18, Vite, React Router |

## Architecture

```
React (Vite)  ──/api──▶  Express API ──▶ MongoDB   (users, packages, audit logs, notifications)
                              │
                              ├──▶ Notification service ──▶ Email (SMTP/Ethereal) + SMS adapter
                              │
                              └──▶ BullMQ queue (Redis) ──▶ Reminder worker ──▶ Notification service
```

Package lifecycle: `RECEIVED → NOTIFIED → COLLECTED` (or `RETURNED`).

## Security design

- Pickup codes are stored only as an **HMAC-SHA256 hash**, compared in constant time
- In production the code goes **only to the resident**, so staff cannot hand over a parcel without the recipient
- Residents can regenerate the code; each regeneration **invalidates the old one**
- 3 wrong codes raise a risk flag; 5 **lock** the package until the resident issues a new code
- Atomic pickup claim: two simultaneous requests cannot both collect the same package
- Audit log model blocks updates and deletes; login attempts are rate limited
- Residents can only ever read their own packages

## Getting started

**Prerequisites:** Node.js 18+, MongoDB, Redis (on Windows use Memurai or Docker).

```bash
# 1. Backend
npm install
cp .env.example .env        # then set JWT_SECRET and CODE_SECRET
npm run seed                # demo users
npm run seed:demo           # optional: 3 weeks of realistic data for the charts
npm run dev                 # http://localhost:5000

# 2. Frontend (new terminal)
cd client
npm install
npm run dev                 # http://localhost:5173
```

**Demo accounts**

| Role | Email | Password |
|---|---|---|
| Admin | admin@demo.com | admin123 |
| Staff | staff1@demo.com | staff123 |
| Resident | aarav@demo.com | resident123 |

**Tests:** with the server running, `npm run smoke` (core flow) and `npm run smoke2` (reminders, risk, analytics, audit).

**Try reminders quickly:** set `REMINDER_DELAYS_MINUTES=1,2,3` in `.env`, record a package, and watch the server log.

## API overview

| Method | Endpoint | Role | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | public | Resident sign-up |
| POST | `/api/auth/login` | public | Login (JWT) |
| POST | `/api/auth/staff` | admin | Create staff / admin |
| GET | `/api/users/residents?search=` | staff, admin | Find a resident |
| GET | `/api/users/staff` | admin | List team |
| PATCH | `/api/users/:id/active` | admin | Enable / disable account |
| POST | `/api/packages` | staff, admin | Record package + notify + schedule reminders |
| GET | `/api/packages` | all | List (residents see only their own) |
| GET | `/api/packages/pending` | staff, admin | Pending dashboard with aging summary |
| GET | `/api/packages/:id` | all | Package detail |
| GET | `/api/packages/:id/history` | all | Timeline (+ audit trail for staff/admin) |
| POST | `/api/packages/:id/pickup-qr` | resident | Generate pickup QR + fresh code |
| POST | `/api/packages/verify-pickup` | staff, admin | Verify by `{trackingId, code}` or `{qrPayload}` |
| GET | `/api/risk/flagged` | staff, admin | High-risk packages with severity |
| GET | `/api/analytics/overview` | staff, admin | Aging, pickup time, courier, flags, trend (+ per-staff for admin) |
| GET | `/api/audit-logs` | admin | Filterable audit trail |
| GET | `/api/notifications/mine` | all | User's notification inbox |

## Project structure

```
src/
  config/        env, MongoDB, Redis
  models/        User, Package, AuditLog, Notification
  middleware/    auth + roles, error handling
  controllers/   auth, package, user, analytics, risk, audit, notification
  routes/
  services/      notification, qr, code (hashing), audit, risk
  jobs/          reminder queue + worker (BullMQ)
scripts/         seed, seed-demo, smoke tests
client/          React frontend
```

## Possible extensions

Real SMS via Twilio, WhatsApp notifications, packages returned-to-sender workflow, photo of package at intake, multi-building support, Docker Compose deployment.
