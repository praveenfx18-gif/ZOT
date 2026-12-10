ZOT – Maintenance & Support Manual

Project: Zonal Operations Tracker
Current Release: v1.0.0
Platform: GitHub Pages + Supabase

---

1. Purpose

This manual provides guidelines for maintaining, monitoring, and supporting the Zonal Operations Tracker (ZOT).

The objective is to keep the application reliable, secure, and available to authorized users.

2. System Components

Frontend

- "index.html" – Application structure
- "style.css" – User interface styling
- "script.js" – Application functionality
- "manifest.json" – PWA configuration
- "service-worker.js" – Offline caching, if this is the actual project filename

Backend

- Supabase Database
- Supabase Authentication
- Supabase Storage
- Row Level Security (RLS)

Hosting

- GitHub Repository
- GitHub Pages

Note: Update filenames above if the actual project uses different names.

3. Routine Maintenance

Perform these checks when maintaining the application:

- Review application availability.
- Check Supabase database health and usage.
- Monitor Supabase Storage usage.
- Review authentication-related issues.
- Check GitHub Pages deployment status.
- Review application errors and reported incidents.

4. Database Maintenance

- Preserve master data such as users, zones, and campuses.
- Do not delete operational records without authorization.
- Take a database backup before major changes.
- Review database access policies before modifying RLS.
- Verify that users can access only the records permitted by their roles.

5. Storage Maintenance

- Monitor storage usage.
- Review uploaded files when storage issues are reported.
- Do not delete profile photos or other required files during operational cleanup.
- Confirm that a backup exists before bulk file deletion.

6. Security Maintenance

- Keep Supabase credentials and service-role keys private.
- Never expose service-role keys in frontend JavaScript.
- Maintain appropriate RLS policies.
- Review role-based access for Super Admin, Zonal, Assistant Zonal, and Staff.
- Do not share user passwords.

7. Backup and Recovery

Before a major update:

1. Take a database backup.
2. Preserve required Storage files.
3. Record the current application version.
4. Confirm that recovery copies are accessible.

After recovery, verify the affected application functions and access permissions.

8. Release Management

Use Semantic Versioning:

- PATCH: Bug fixes – "v1.0.1"
- MINOR: New features – "v1.1.0"
- MAJOR: Breaking changes – "v2.0.0"

For each release:

1. Update the application version.
2. Update "CHANGELOG.md".
3. Follow "RELEASE_CHECKLIST.md".
4. Create a GitHub release with the matching version tag.

9. Incident Management

When an issue occurs:

1. Record the date and time.
2. Describe the issue.
3. Identify the affected module.
4. Record the steps taken to resolve it.
5. Update "MAINTENANCE_LOG.md".

Use "INCIDENT_REPORT_TEMPLATE.md" to document incidents.

10. Support Guidelines

When a user reports a problem, collect:

- User role
- Affected module
- Error message
- Approximate time of occurrence
- Steps that caused the issue

Do not request passwords, OTPs, or private authentication credentials.

11. Documentation Management

Maintain these project documents:

- "CHANGELOG.md"
- "MAINTENANCE_LOG.md"
- "INCIDENT_REPORT_TEMPLATE.md"
- "RELEASE_CHECKLIST.md"
- "PROJECT_STRUCTURE.md"
- "MAINTENANCE_SUPPORT_MANUAL.md"

12. Current Release

ZOT Version: v1.0.0
Release Type: Initial Stable Release

---

Zonal Operations Tracker (ZOT)
Centralized Operations Management
Secure Management Platform