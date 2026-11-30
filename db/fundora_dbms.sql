-- Fundora DBMS micro project: schema, sample data and analytical queries (SQLite)
PRAGMA foreign_keys = ON;

DROP VIEW IF EXISTS v_student_readiness;
DROP TRIGGER IF EXISTS trg_auto_deadline_notification;
DROP TABLE IF EXISTS match_results;
DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS applications;
DROP TABLE IF EXISTS profile_documents;
DROP TABLE IF EXISTS profiles;
DROP TABLE IF EXISTS scheme_states;
DROP TABLE IF EXISTS scheme_courses;
DROP TABLE IF EXISTS schemes;
DROP TABLE IF EXISTS users;

-- ---------- 3.1 DDL ----------
CREATE TABLE users (
    user_id         VARCHAR(24)  PRIMARY KEY,
    email           VARCHAR(120) NOT NULL UNIQUE,
    password_hash   VARCHAR(100),
    google_id       VARCHAR(40)  UNIQUE,
    verified        BOOLEAN      NOT NULL DEFAULT 0,
    consent_at      DATETIME     NOT NULL,
    deadline_emails BOOLEAN      NOT NULL DEFAULT 1,
    renewal_emails  BOOLEAN      NOT NULL DEFAULT 1
);

CREATE TABLE profiles (
    profile_id        VARCHAR(24)  PRIMARY KEY,
    user_id           VARCHAR(24)  NOT NULL UNIQUE,
    profile_version   INT          NOT NULL DEFAULT 1 CHECK (profile_version >= 1),
    education_level   VARCHAR(10)  NOT NULL CHECK (education_level IN ('UG','PG','Diploma')),
    course_category   VARCHAR(40)  NOT NULL,
    course_name       VARCHAR(80)  NOT NULL,
    year_of_study     INT          CHECK (year_of_study BETWEEN 1 AND 5),
    institution_state CHAR(2)      NOT NULL,
    cgpa              DECIMAL(4,2) CHECK (cgpa BETWEEN 0.0 AND 10.0),
    family_income_enc VARCHAR(255) NOT NULL,
    category_enc      VARCHAR(255) NOT NULL,
    gender            VARCHAR(10)  NOT NULL CHECK (gender IN ('female','male','other')),
    domicile_state    CHAR(2)      NOT NULL,
    date_of_birth     DATE         NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

CREATE TABLE profile_documents (
    profile_id             VARCHAR(24) PRIMARY KEY,
    income_certificate     BOOLEAN NOT NULL DEFAULT 0,
    caste_certificate      BOOLEAN NOT NULL DEFAULT 0,
    disability_certificate BOOLEAN NOT NULL DEFAULT 0,
    domicile_certificate   BOOLEAN NOT NULL DEFAULT 0,
    bank_aadhaar_seeded    BOOLEAN NOT NULL DEFAULT 0,
    class12_marksheet      BOOLEAN NOT NULL DEFAULT 0,
    fee_receipt            BOOLEAN NOT NULL DEFAULT 0,
    FOREIGN KEY (profile_id) REFERENCES profiles(profile_id) ON DELETE CASCADE
);

CREATE TABLE schemes (
    scheme_id      VARCHAR(60)  PRIMARY KEY,
    name           VARCHAR(150) NOT NULL,
    provider       VARCHAR(150) NOT NULL,
    provider_type  VARCHAR(20)  NOT NULL CHECK (provider_type IN ('central','state','private','institution')),
    aid_type       VARCHAR(20)  NOT NULL CHECK (aid_type IN ('scholarship','loan','fee_waiver','grant')),
    level          VARCHAR(10)  NOT NULL,
    amount_display VARCHAR(80),
    amount_max     INT          CHECK (amount_max >= 0),
    closes_on      DATE,
    mode           VARCHAR(20)  NOT NULL DEFAULT 'online',
    portal_name    VARCHAR(80),
    portal_url     VARCHAR(255),
    status         VARCHAR(10)  NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','closed')),
    data_version   INT          NOT NULL DEFAULT 1
);

CREATE TABLE scheme_courses (
    scheme_id   VARCHAR(60) NOT NULL,
    course_code VARCHAR(40) NOT NULL,
    PRIMARY KEY (scheme_id, course_code),
    FOREIGN KEY (scheme_id) REFERENCES schemes(scheme_id) ON DELETE CASCADE
);

CREATE TABLE scheme_states (
    scheme_id  VARCHAR(60) NOT NULL,
    state_code CHAR(2)     NOT NULL,
    PRIMARY KEY (scheme_id, state_code),
    FOREIGN KEY (scheme_id) REFERENCES schemes(scheme_id) ON DELETE CASCADE
);

CREATE TABLE applications (
    app_id     VARCHAR(24)  PRIMARY KEY,
    user_id    VARCHAR(24)  NOT NULL,
    scheme_id  VARCHAR(60)  NOT NULL,
    stage      VARCHAR(20)  NOT NULL CHECK (stage IN ('saved','applied','renewal_due')),
    saved_on   DATETIME     NOT NULL,
    applied_on DATETIME,
    notes      VARCHAR(500),
    UNIQUE (user_id, scheme_id),
    FOREIGN KEY (user_id)   REFERENCES users(user_id)     ON DELETE CASCADE,
    FOREIGN KEY (scheme_id) REFERENCES schemes(scheme_id) ON DELETE RESTRICT
);

CREATE TABLE notifications (
    notif_id    INTEGER     PRIMARY KEY AUTOINCREMENT,
    user_id     VARCHAR(24) NOT NULL,
    scheme_id   VARCHAR(60) NOT NULL,
    kind        VARCHAR(10) NOT NULL CHECK (kind IN ('deadline','renewal')),
    days_before INT         NOT NULL CHECK (days_before IN (1,7,30)),
    send_at     DATETIME    NOT NULL,
    sent_at     DATETIME,
    skipped     BOOLEAN     NOT NULL DEFAULT 0,
    UNIQUE (user_id, scheme_id, kind, days_before),
    FOREIGN KEY (user_id)   REFERENCES users(user_id)     ON DELETE CASCADE,
    FOREIGN KEY (scheme_id) REFERENCES schemes(scheme_id) ON DELETE CASCADE
);

CREATE TABLE match_results (
    user_id         VARCHAR(24) PRIMARY KEY,
    profile_version INT         NOT NULL,
    data_version    INT         NOT NULL,
    computed_for    DATE        NOT NULL,
    results_enc     TEXT        NOT NULL,
    computed_at     DATETIME    NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

-- ---------- 3.2 DML ----------
INSERT INTO users (user_id, email, password_hash, google_id, verified, consent_at) VALUES
('6af0bd34ea9cebaa259300c3','haripriyav937@gmail.com','$2b$12$...REDACTED','105142432364644229581',1,'2026-11-08 18:19:32'),
('6af5efd03a2b5b371668d063','haripriyavenkatesh23@gmail.com',NULL,'112436231809263914116',1,'2026-11-18 06:28:24'),
('6af72ab1c2d4e5f601a2b3c4','ananya.r@bmsce.ac.in','$2b$12$...REDACTED',NULL,1,'2026-11-10 09:14:05'),
('6af72ab1c2d4e5f601a2b3c5','rohan.k@bmsce.ac.in','$2b$12$...REDACTED',NULL,1,'2026-11-11 17:42:51'),
('6af72ab1c2d4e5f601a2b3c6','meera.s@bmsce.ac.in','$2b$12$...REDACTED',NULL,0,'2026-11-14 12:03:19');

INSERT INTO profiles (profile_id, user_id, profile_version, education_level, course_category, course_name,
                      year_of_study, institution_state, cgpa, family_income_enc, category_enc, gender,
                      domicile_state, date_of_birth) VALUES
('7b01a1','6af0bd34ea9cebaa259300c3',4,'UG','engineering','B.E. Computer Science and Engineering',2,'KA',9.45,'enc:Gq8...','enc:Lm2...','female','KA','2007-03-14'),
('7b01a2','6af5efd03a2b5b371668d063',3,'UG','engineering','B.E. Computer Science and Engineering',2,'KA',9.45,'enc:Hr4...','enc:Pz7...','female','KA','2007-06-02'),
('7b01a3','6af72ab1c2d4e5f601a2b3c4',2,'UG','engineering','B.E. Electronics and Communication',3,'KA',8.80,'enc:Ka1...','enc:Qw9...','female','KA','2006-01-21'),
('7b01a4','6af72ab1c2d4e5f601a2b3c5',2,'UG','computer-it','B.Sc. Computer Science',2,'KA',9.00,'enc:Tn5...','enc:Rb3...','male','KA','2007-09-30'),
('7b01a5','6af72ab1c2d4e5f601a2b3c6',1,'UG','pharmacy','B.Pharm',1,'KA',8.30,'enc:Vc6...','enc:Ys8...','female','KA','2008-02-11');

INSERT INTO profile_documents VALUES
('7b01a1',1,1,0,1,1,1,1),
('7b01a2',1,1,0,1,1,1,1),
('7b01a3',1,1,0,1,1,1,1),
('7b01a4',1,0,0,1,1,1,1),
('7b01a5',1,1,0,1,0,1,1);

INSERT INTO schemes (scheme_id, name, provider, provider_type, aid_type, level, amount_display, amount_max, closes_on, portal_name, portal_url) VALUES
('aicte-pragati','AICTE Pragati Scholarship for Girls','AICTE, Ministry of Education','central','scholarship','UG','Rs 50,000 / year',50000,'2026-12-05','NSP','https://scholarships.gov.in'),
('aicte-saksham','AICTE Saksham Scholarship for Students with Disabilities','AICTE, Ministry of Education','central','scholarship','UG','Up to Rs 50,000 / year',50000,NULL,'NSP','https://scholarships.gov.in'),
('post-matric-st','Post-Matric Scholarship for ST Students','Ministry of Tribal Affairs, Government of India','central','scholarship','UG','Course fees + Rs 300-1,200 / month',14400,NULL,'NSP','https://scholarships.gov.in'),
('ssp-karnataka','Karnataka State Post-Matric Scholarship (SSP)','Government of Karnataka','state','scholarship','UG','Up to Rs 25,000 / year',25000,'2026-12-15','SSP','https://ssp.postmatric.karnataka.gov.in');

INSERT INTO scheme_courses VALUES
('aicte-pragati','engineering'),('aicte-pragati','computer-it'),('aicte-pragati','pharmacy'),
('aicte-saksham','engineering'),('aicte-saksham','computer-it'),('aicte-saksham','pharmacy'),
('post-matric-st','engineering'),('post-matric-st','computer-it'),('post-matric-st','pharmacy'),
('ssp-karnataka','engineering'),('ssp-karnataka','computer-it'),('ssp-karnataka','pharmacy');

INSERT INTO scheme_states VALUES ('ssp-karnataka','KA');

INSERT INTO applications (app_id, user_id, scheme_id, stage, saved_on, applied_on, notes) VALUES
('6af60fa513ae4c122f2bc9f7','6af5efd03a2b5b371668d063','post-matric-st','saved','2026-11-12 19:12:37',NULL,'Verify ST cert'),
('6afd465fafa2aaa2cbeffba2','6af0bd34ea9cebaa259300c3','post-matric-st','saved','2026-11-18 06:31:58',NULL,'Docs ready'),
('6afd465fafa2aaa2cbeffba3','6af0bd34ea9cebaa259300c3','aicte-pragati','applied','2026-11-09 10:05:00','2026-11-20 11:30:00','Submitted on NSP'),
('6afd465fafa2aaa2cbeffba4','6af5efd03a2b5b371668d063','aicte-pragati','applied','2026-11-18 07:00:12','2026-11-25 16:45:00',NULL),
('6afd465fafa2aaa2cbeffba5','6af72ab1c2d4e5f601a2b3c4','aicte-pragati','saved','2026-11-10 09:30:44',NULL,'Need fee receipt'),
('6afd465fafa2aaa2cbeffba6','6af72ab1c2d4e5f601a2b3c4','ssp-karnataka','applied','2026-11-10 09:35:10','2026-11-22 10:10:00','Applied on SSP'),
('6afd465fafa2aaa2cbeffba7','6af72ab1c2d4e5f601a2b3c5','aicte-saksham','saved','2026-11-11 18:02:33',NULL,NULL);

INSERT INTO notifications (user_id, scheme_id, kind, days_before, send_at, sent_at, skipped) VALUES
('6af0bd34ea9cebaa259300c3','aicte-pragati','deadline',7,'2026-11-28 08:00:00','2026-11-28 08:00:04',0),
('6af5efd03a2b5b371668d063','aicte-pragati','deadline',7,'2026-11-28 08:00:00','2026-11-28 08:00:05',0),
('6af72ab1c2d4e5f601a2b3c4','aicte-pragati','deadline',7,'2026-11-28 08:00:00','2026-11-28 08:00:05',1),
('6af72ab1c2d4e5f601a2b3c4','ssp-karnataka','deadline',7,'2026-12-08 08:00:00',NULL,0);

-- ---------- 3.3 Trigger (created before the demo insert) ----------
CREATE TRIGGER trg_auto_deadline_notification
AFTER INSERT ON applications
WHEN NEW.stage = 'saved'
BEGIN
    INSERT OR IGNORE INTO notifications (user_id, scheme_id, kind, days_before, send_at, skipped)
    SELECT NEW.user_id, NEW.scheme_id, 'deadline', 7,
           datetime(s.closes_on, '-7 days', '+8 hours'), 0
    FROM schemes s
    WHERE s.scheme_id = NEW.scheme_id AND s.closes_on IS NOT NULL;
END;
