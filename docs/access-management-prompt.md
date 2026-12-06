# Prompt: access management and sign-in redesign for Mountech Academy

You are working on Mountech Academy, a training platform (React + Vite + Tailwind
frontend, Express + SQLite/Turso backend). Add simple, understandable access
management and redesign the sign-in page. Reuse what exists; add no new libraries.

## Access model

Keep it to three questions, each answered in one place:

1. **Who are you?** A verified email (password, Google or LinkedIn).
2. **What kind of user are you?** Exactly one role: `student`, `instructor` or `admin`.
3. **Which courses?** Students: courses they are enrolled in. Instructors: courses
   they are assigned to. Admins: all courses.

| Action | Student | Instructor | Admin |
|---|---|---|---|
| Browse the public catalog | yes | yes | yes |
| Open course materials, exams, live classes | enrolled courses | assigned and enrolled courses | all |
| Edit lessons, slides, exams, see the roster | no | assigned courses | all |
| Add users, change roles, enroll, assign, deactivate | no | no | yes |
| Approve payments, manage courses | no | no | yes |

Rules:

- Anyone who signs up or signs in for the first time is a **student**.
- Emails in `ADMIN_EMAILS` or `INSTRUCTOR_EMAILS` always get that role. The app
  shows these as "set by server settings" and does not let anyone change them.
- The server enforces every rule. Hiding a button is not access control.
- A role or status change takes effect on the user's next request.

## Admin: Users & Access screen

- List users with name, email, role, status (Active, Invited, Unverified, Deactivated) and courses.
  Search by name or email; filter by role.
- **Add user**: name, email, role and courses. Create the account without a password
  the admin knows, and email a link (valid 7 days) for the person to set their own.
  Setting it verifies the email. If the email cannot be sent, show the admin the link.
- **Edit user**: change role, courses, and active or deactivated.
  - Choosing courses for a student enrolls them (this also grants paid courses).
  - Choosing courses for an instructor assigns them, creating their instructor
    profile if needed. A course has at most 3 instructors.
  - Removing a student keeps their record if they have completed the course.
- A deactivated user cannot sign in or use an existing session.
- An admin cannot change their own role or deactivate themselves.

## Sign-in page

- Two columns on desktop, one on mobile. Brand panel: logo, the line
  "Elevating Intelligence. Empowering People.", and what students, instructors
  and admins can each do. Form panel: Sign in / Create account tabs.
- Say plainly that new accounts start as students.
- Keep email verification, forgot password, and the invite link ("Set your password").
- Show Google and LinkedIn only when they are configured.
- Plain language. No invented quotes, partner names or course counts.
- Labelled inputs, visible focus, keyboard usable.

## Done when

- Automated tests cover: default role, admin-only user management, invite and
  set-password, course enrollment and assignment, deactivation, self-protection.
- Type check, tests and production build pass.
- The sign-in page and Users & Access screen are checked in a browser at desktop
  and phone widths.
