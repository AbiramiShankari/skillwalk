-- Migration: Add offering_type to courses
USE skillwalk_db;

ALTER TABLE courses
  ADD COLUMN offering_type ENUM('workshop', 'course', 'cohort', 'webinar') NOT NULL DEFAULT 'course'
  AFTER category_id;

CREATE INDEX idx_courses_offering_type ON courses (offering_type);
