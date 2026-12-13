-- TPRM thin sync storage. Run once in your MySQL database (e.g. via phpMyAdmin).
-- The payload column holds the opaque, checksummed workspace backup envelope.

CREATE TABLE IF NOT EXISTS tprm_sync (
  user_email    VARCHAR(320)  NOT NULL,
  workspace_key VARCHAR(64)   NOT NULL,
  payload       MEDIUMBLOB    NOT NULL,
  checksum      CHAR(64)      NOT NULL,
  bytes         INT UNSIGNED  NOT NULL,
  updated_at    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_email, workspace_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Reporting extracts: privacy-bounded projections the client opts to publish.
-- Power the read-only integration API (data.php) and the deadline digest cron.

CREATE TABLE IF NOT EXISTS tprm_extracts (
  user_email    VARCHAR(320)  NOT NULL,
  workspace_key VARCHAR(64)   NOT NULL,
  payload       MEDIUMBLOB    NOT NULL,
  bytes         INT UNSIGNED  NOT NULL,
  updated_at    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_email, workspace_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Evidence file storage, content-addressed by SHA-256. Files are blobs in
-- MySQL, never written to the filesystem, never executable.

CREATE TABLE IF NOT EXISTS tprm_files (
  user_email  VARCHAR(320)  NOT NULL,
  sha256      CHAR(64)      NOT NULL,
  file_name   VARCHAR(255)  NOT NULL,
  content     MEDIUMBLOB    NOT NULL,
  bytes       INT UNSIGNED  NOT NULL,
  uploaded_at TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_email, sha256)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
