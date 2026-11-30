# Spec: Manual test of teacher auto-approval (rejected case)

## Goal
Check on the live site that a teacher profile with missing info is NOT auto-approved and stays pending. No code changes.

## Included
- Supabase (project `scdoramzssnimcbsojml`), account `testaccount@example.com` (`users.id` 55428f80-c593-413b-a2c5-69bd9b3bbd40):
  - Set `users.role` to `teacher`.
  - Delete the old teacher row `teachers.id = 1` (approved, `is_test = true`) so it cannot trigger the `duplicate` rule.
- The user logs in as the test account and submits `/apply` with some info removed (for example a long intro under 100 characters, or no photo).
- Read-only check of the new `teachers` row: `status` stays `pending`, `is_test = false`.
- After the test, delete the new teacher row. The account stays `teacher` unless the user asks to revert it to `student`.

## Not included
- Testing the approved case (can be a second round).
- Changes to code, migrations, RLS, payments or emails.
- Any other teacher or user rows.

## Rules
- Only touch rows tied to `testaccount@example.com`. Look at each row before changing or deleting it.
- `is_test` stays `false` on the new row, as requested. While the row exists it could show on `/find` if approved; it should not be, in this case.
- Writes go through the Supabase connector. No migration files are added.
- If the row-1 delete fails on a foreign key, stop and report; do not cascade.
- Expected result reasons (from `lib/teacherAutoApprove.js`): `incomplete` or `short_intro`.

## Done when
- [ ] `users.role` for the test account is `teacher`.
- [ ] Old `teachers.id = 1` is gone.
- [ ] After the user's `/apply` submission, the new row has `status = 'pending'` and `is_test = false`.
- [ ] The cleanup delete of the new row is confirmed.
- [ ] `npm run build` passes (no code changed).
