.headers on
.mode box

.print '\nQuery 1: Multi-table JOIN + ORDER BY'
SELECT u.email, p.course_category, p.cgpa, s.name AS scheme_name,
       s.provider_type, s.amount_max, a.stage
FROM applications a
JOIN users u    ON a.user_id   = u.user_id
JOIN profiles p ON u.user_id   = p.user_id
JOIN schemes s  ON a.scheme_id = s.scheme_id
ORDER BY p.cgpa DESC, a.saved_on DESC;

.print '\nQuery 2: Aggregates + GROUP BY + HAVING'
SELECT s.scheme_id, s.name, COUNT(a.app_id) AS total_tracked,
       ROUND(AVG(p.cgpa), 2) AS avg_student_cgpa, MAX(s.amount_max) AS max_award_inr
FROM schemes s
JOIN applications a ON s.scheme_id = a.scheme_id
JOIN profiles p     ON a.user_id   = p.user_id
GROUP BY s.scheme_id, s.name
HAVING COUNT(a.app_id) >= 2
ORDER BY total_tracked DESC, avg_student_cgpa DESC;

.print '\nQuery 3: Nested subqueries'
SELECT u.email, p.course_name, p.cgpa, p.institution_state
FROM users u
JOIN profiles p ON u.user_id = p.user_id
WHERE p.cgpa > (SELECT AVG(cgpa) FROM profiles)
  AND u.user_id IN (
      SELECT a.user_id FROM applications a
      JOIN schemes s ON a.scheme_id = s.scheme_id
      WHERE s.provider_type = 'central'
  )
ORDER BY p.cgpa DESC;

.print '\nQuery 4: View v_student_readiness'
DROP VIEW IF EXISTS v_student_readiness;
CREATE VIEW v_student_readiness AS
SELECT u.user_id, u.email, p.course_category, p.cgpa,
       (d.income_certificate + d.caste_certificate + d.disability_certificate +
        d.domicile_certificate + d.bank_aadhaar_seeded + d.class12_marksheet +
        d.fee_receipt) AS docs_ready_count,
       COUNT(a.app_id) AS tracked_schemes
FROM users u
JOIN profiles p          ON u.user_id    = p.user_id
JOIN profile_documents d ON p.profile_id = d.profile_id
LEFT JOIN applications a ON u.user_id    = a.user_id
GROUP BY u.user_id, u.email, p.course_category, p.cgpa, docs_ready_count;

SELECT email, course_category, cgpa, docs_ready_count, tracked_schemes
FROM v_student_readiness ORDER BY docs_ready_count DESC, tracked_schemes DESC;

.print '\nQuery 5: LEFT JOIN + conditional aggregation'
SELECT s.scheme_id, s.provider_type, COUNT(n.notif_id) AS total_notifs,
       SUM(CASE WHEN n.sent_at IS NOT NULL AND n.skipped = 0 THEN 1 ELSE 0 END) AS delivered,
       SUM(CASE WHEN n.skipped = 1 THEN 1 ELSE 0 END) AS skipped,
       SUM(CASE WHEN n.notif_id IS NOT NULL AND n.sent_at IS NULL THEN 1 ELSE 0 END) AS pending
FROM schemes s
LEFT JOIN notifications n ON s.scheme_id = n.scheme_id
WHERE s.status = 'active'
GROUP BY s.scheme_id, s.provider_type
ORDER BY total_notifs DESC, s.scheme_id ASC;

.print '\nQuery 6: Trigger fires when a student saves a scheme'
.print 'Notifications before the insert:'
SELECT COUNT(*) AS notifications_before FROM notifications;
INSERT INTO applications (app_id, user_id, scheme_id, stage, saved_on, notes)
VALUES ('6afd465fafa2aaa2cbeffba8','6af72ab1c2d4e5f601a2b3c5','ssp-karnataka','saved','2026-11-30 10:15:00','Check income limit');
.print 'Notification created by the trigger:'
SELECT notif_id, user_id, scheme_id, kind, days_before, send_at, skipped
FROM notifications ORDER BY notif_id DESC LIMIT 1;
