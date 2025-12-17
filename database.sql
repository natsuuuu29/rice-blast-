-- Create database
CREATE DATABASE rice_blast_detection;

-- Connect to the database
\c rice_blast_detection;

-- Users table (optional for future features)
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Detection history table
CREATE TABLE IF NOT EXISTS detection_history (
    id SERIAL PRIMARY KEY,
    image_url TEXT NOT NULL,
    detection_type VARCHAR(20) NOT NULL,
    confidence DECIMAL(5,2) NOT NULL CHECK (confidence >= 0 AND confidence <= 100),
    symptoms JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Sample images table
CREATE TABLE IF NOT EXISTS sample_images (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    image_url TEXT NOT NULL,
    type VARCHAR(20) NOT NULL,
    description TEXT,
    uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Statistics table for caching
CREATE TABLE IF NOT EXISTS detection_stats (
    id INTEGER PRIMARY KEY DEFAULT 1,
    total_detections INTEGER DEFAULT 0,
    healthy_count INTEGER DEFAULT 0,
    infected_count INTEGER DEFAULT 0,
    avg_confidence DECIMAL(5,2) DEFAULT 0,
    last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Insert sample data
INSERT INTO sample_images (name, image_url, type, description) VALUES
('Healthy Leaf 1', 'image/dataset-card.jpg', 'healthy', 'Healthy rice leaf sample'),
('Mild Infection 1', 'image/images (2).jpg', 'mild', 'Rice leaf with mild blast infection'),
('Severe Infection 1', 'image/image 3.jpg', 'severe', 'Rice leaf with severe blast infection')
ON CONFLICT DO NOTHING;

-- Insert initial stats record
INSERT INTO detection_stats (id) VALUES (1) ON CONFLICT DO NOTHING;

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_detection_history_created ON detection_history(created_at);
CREATE INDEX IF NOT EXISTS idx_detection_history_type ON detection_history(detection_type);