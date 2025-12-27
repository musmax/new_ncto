-- Script to add 'loginToken' to the tokens table ENUM type
-- Run this SQL command in your MySQL database

ALTER TABLE tokens 
MODIFY COLUMN type ENUM('refresh', 'resetPassword', 'verifyEmail', 'loginToken') NOT NULL;

