---
name: Classroom connection decisions
description: Separate child consent, safe disconnects and homework import semantics
---

Use separate per-child school-account authorizations for Classroom, not the
parent's Gmail/Calendar token or guardian role.

**Why:** The requested family use case is homework assigned in each child's
Google Classroom. The API authorizes the student, teacher or administrator;
guardian email summaries do not grant coursework access.

**How to apply:** Keep read-only Classroom consent and child mapping separate
from parent integrations. School policies remain authoritative.

Disconnect Classroom by removing its local credentials without automatically
revoking the account-wide Google app grant.

**Why:** Google revocation for an OAuth client/account can invalidate other
Sakina integrations using that same account. A child connection must not
silently break a separate Calendar/Gmail connection.

**How to apply:** Explain the distinction in the confirmation UI. Preserve
imported snapshots and leave explicit account-wide revocation to the user.

Retain undated and previously imported coursework rather than inventing
deadlines or deleting historical homework when it is absent from a later read.

**Why:** Classroom work can have no deadline and active-course visibility can
change without the child completing the assignment.

**How to apply:** Represent no deadline explicitly; show the provider's state,
keep manual work independent, and let users remove disconnected snapshots.
