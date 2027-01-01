-- Two companies that must never see each other, and the people the cases sign in as.
\set a '''a0000000-0000-4000-8000-000000000001'''
\set b '''b0000000-0000-4000-8000-000000000001'''
INSERT INTO users(id, name, email, role, permissions, features) VALUES
 (:a, 'Company A', 'a@test.example', 'organization', '{access_factory,manage_factory,access_leads,access_deals}', '{leads,deals,hrms,hrms_employees,hrms_attendance,hrms_leaves,hrms_documents,hrms_tasks,hrms_departments,hrms_payroll,hrms_assets,factory,hospital}'),
 (:b, 'Company B', 'b@test.example', 'organization', '{access_factory,manage_factory,access_leads,access_deals}', '{leads,deals,hrms,hrms_employees,hrms_attendance,hrms_leaves,hrms_documents,hrms_tasks,hrms_departments,hrms_payroll,hrms_assets,factory,hospital}');
INSERT INTO users(id, name, email, role, organization_id, parent_id, permissions, features, employee_id, date_of_joining, employment_status) VALUES
 ('a0000000-0000-4000-8000-000000000002', 'Hema HR', 'hr@test.example', 'hr', :a, :a, '{access_hrms,create_employees,view_employees,edit_employees,manage_attendance,manage_manual_attendance,working_shift,working_days,approve_leaves,manage_departments}', '{hrms,hrms_employees,hrms_attendance,hrms_leaves,hrms_tasks,hrms_departments}', 'A002', '2024-01-01', 'active'),
 ('a0000000-0000-4000-8000-000000000003', 'Wasim Worker', 'worker@test.example', 'other', :a, :a, '{}', '{personal_hrms}', 'A003', '2024-01-01', 'active'),
 ('a0000000-0000-4000-8000-000000000004', 'Vera Viewer', 'viewer@test.example', 'other', :a, :a, '{access_factory}', '{factory}', 'A004', '2024-01-01', 'active'),
 ('a0000000-0000-4000-8000-000000000005', 'Dr Dev', 'doctor@test.example', 'other', :a, :a, '{}', '{personal_hrms,hospital}', 'A005', '2024-01-01', 'active'),
 ('b0000000-0000-4000-8000-000000000003', 'Bina of B', 'bworker@test.example', 'other', :b, :b, '{}', '{personal_hrms}', 'B003', '2024-01-01', 'active');
INSERT INTO hms_doctors(id, organization_id, user_id, consultation_fee) VALUES ('a0000000-0000-4000-8000-0000000000d1', :a, 'a0000000-0000-4000-8000-000000000005', 500);
