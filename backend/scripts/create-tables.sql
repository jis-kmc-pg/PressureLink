-- PressureLink Database Schema
-- MS-SQL Server 2019+

USE PRESS_LINK;
GO

-- Drop table if exists (for clean recreation)
IF OBJECT_ID('users', 'U') IS NOT NULL
    DROP TABLE users;
GO

-- Create users table (snake_case to match TypeORM entity mapping)
CREATE TABLE users (
    id INT IDENTITY(1,1) PRIMARY KEY,
    login_id NVARCHAR(50) NOT NULL UNIQUE,
    password_hash NVARCHAR(255) NOT NULL,
    name NVARCHAR(50) NOT NULL,
    phone NVARCHAR(20) NOT NULL,
    role NVARCHAR(20) NOT NULL DEFAULT 'FIELD' CHECK (role IN ('ADMIN', 'FIELD')),
    fcm_token NVARCHAR(500) NULL,
    is_active BIT NOT NULL DEFAULT 1,
    created_at DATETIME2 NOT NULL DEFAULT GETDATE(),
    updated_at DATETIME2 NOT NULL DEFAULT GETDATE()
);
GO

-- Create index on login_id for faster lookup
CREATE INDEX IX_users_login_id ON users(login_id);
GO

-- Create index on role for filtering
CREATE INDEX IX_users_role ON users(role);
GO

-- Insert default admin user (password: admin123)
-- Password hash generated with bcrypt (12 rounds)
INSERT INTO users (login_id, password_hash, name, phone, role, is_active, created_at, updated_at)
VALUES (
    'admin',
    '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewY5GyYIeWHvCy8i',
    N'관리자',
    '010-0000-0000',
    'ADMIN',
    1,
    GETDATE(),
    GETDATE()
);
GO

-- Insert test field user (password: field123)
INSERT INTO users (login_id, password_hash, name, phone, role, is_active, created_at, updated_at)
VALUES (
    'field01',
    '$2b$12$8I7GxqPz8vC6nYN9T.k0xO5rXQYxZqT4ViJXNTsL8FzN5h7rKqZ.C',
    N'현장직원',
    '010-1234-5678',
    'FIELD',
    1,
    GETDATE(),
    GETDATE()
);
GO

PRINT 'Users table created successfully!';
PRINT 'Default users:';
PRINT '  admin / admin123 (ADMIN)';
PRINT '  field01 / field123 (FIELD)';
GO
