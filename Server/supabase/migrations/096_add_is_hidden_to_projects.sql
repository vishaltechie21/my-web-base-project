-- Migration to add is_hidden column to projects table
ALTER TABLE projects ADD COLUMN is_hidden BOOLEAN DEFAULT FALSE;
