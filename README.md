Zonal Operations Tracker (ZOT)

Centralized Operations Management
Real-Time Report Monitoring

Zonal Operations Tracker (ZOT) is a web-based application designed to support centralized operational reporting and monitoring across zones and campuses.

Key Features

- Centralized operational dashboard
- Zone and campus management
- Staff management
- Work report submission and monitoring
- Role-based access control
- Reports and data management
- Backup and maintenance documentation
- Progressive Web App (PWA) support

Technology Stack

Component| Technology
Frontend| HTML, CSS, JavaScript
Backend Services| Supabase
Database| Supabase Database
Authentication| Supabase Auth
File Storage| Supabase Storage
Security| Row Level Security (RLS)
Hosting| GitHub Pages

User Roles

1. Super Admin – Organization-level administration.
2. Zonal – Zone-level operational management.
3. Assistant Zonal – Authorized zone-level operational support.
4. Staff – Staff-level operations and report submission.

Access to data and features is controlled through application permissions and Supabase RLS policies.

Project Structure

The repository contains the frontend application, PWA configuration, and project documentation.

See "PROJECT_STRUCTURE.md" for the documented structure.

Documentation

- "CHANGELOG.md" – Version history
- "MAINTENANCE_LOG.md" – Maintenance records
- "INCIDENT_REPORT_TEMPLATE.md" – Incident documentation
- "RELEASE_CHECKLIST.md" – Release preparation
- "PROJECT_STRUCTURE.md" – Project structure
- "MAINTENANCE_SUPPORT_MANUAL.md" – Maintenance and support guidelines
  ## Screenshots

### Dashboard
![ZOT Dashboard](screenshots/dashboard.png)

### Staff Management
![Staff Management](screenshots/staff-management.png)

### Reports
![Reports](screenshots/reports.png)

### Campus Management
![Campus Management](screenshots/campus-management.png)
Hosting

The application is hosted using GitHub Pages, with Supabase providing backend services.

Current Version

v1.0.0 – Initial Stable Release

Security Notice

- Do not publish Supabase service-role keys.
- Keep credentials private.
- Enforce access permissions through RLS.
- Maintain backups before major changes.

---

Zonal Operations Tracker (ZOT)
Secure Management Platform
