const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { Pool } = require('pg');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3001;


const pool = new Pool({
    user: process.env.DB_USER || 'postgres',
    host: process.env.DB_HOST || 'localhost',
    database: process.env.DB_NAME || 'rice_blast_detection',
    password: process.env.DB_PASSWORD || '1229',
    port: process.env.DB_PORT || 5432,
});



pool.connect((err, client, release) => {
    if (err) {
        console.error('Error connecting to PostgreSQL:', err);
    } else {
        console.log('Connected to PostgreSQL database');
        release();
    }
});

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static('uploads'));

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadDir = 'uploads/';
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const allowedTypes = /jpeg|jpg|png|webp/;
        const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);
        
        if (mimetype && extname) {
            return cb(null, true);
        } else {
            cb(new Error('Only image files are allowed'));
        }
    }
});

app.use((err, req, res, next) => {
    if (err instanceof multer.MulterError) {
        return res.status(400).json({ error: 'File upload error: ' + err.message });
    } else if (err) {
        return res.status(400).json({ error: err.message });
    }
    next();
});

app.get('/api/sample-images', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM sample_images ORDER BY type');
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch sample images' });
    }
});

app.post('/api/analyze', upload.single('image'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No image uploaded' });
        }

        const imageUrl = `/uploads/${req.file.filename}`;
        
        const analysisResult = simulateAnalysis(req.file.filename);
        
        const query = `
            INSERT INTO detection_history (image_url, detection_type, confidence, symptoms)
            VALUES ($1, $2, $3, $4)
            RETURNING *`;
        
        const values = [
            imageUrl,
            analysisResult.detectionType,
            analysisResult.confidence,
            JSON.stringify(analysisResult.symptoms)
        ];
        
        const dbResult = await pool.query(query, values);
        
        await updateStatistics(analysisResult.detectionType, analysisResult.confidence);
        
        res.json({
            success: true,
            result: {
                ...analysisResult,
                imageUrl: imageUrl,
                id: dbResult.rows[0].id,
                createdAt: dbResult.rows[0].created_at
            }
        });
        
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Analysis failed' });
    }
});

app.get('/api/detection-history', async (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 10;
        const query = `
            SELECT * FROM detection_history 
            ORDER BY created_at DESC 
            LIMIT $1`;
        
        const result = await pool.query(query, [limit]);
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch detection history' });
    }
});

app.get('/api/statistics', async (req, res) => {
    try {

        const statsQuery = `
            SELECT 
                COUNT(*) as total_detections,
                SUM(CASE WHEN detection_type = 'healthy' THEN 1 ELSE 0 END) as healthy_count,
                SUM(CASE WHEN detection_type != 'healthy' THEN 1 ELSE 0 END) as infected_count,
                ROUND(AVG(confidence)::numeric, 2) as avg_confidence
            FROM detection_history`;
        
        const statsResult = await pool.query(statsQuery);
        
        const distributionQuery = `
            SELECT 
                CASE 
                    WHEN confidence < 65 THEN '<65%'
                    WHEN confidence BETWEEN 65 AND 74 THEN '65-74%'
                    WHEN confidence BETWEEN 75 AND 84 THEN '75-84%'
                    WHEN confidence BETWEEN 85 AND 94 THEN '85-94%'
                    ELSE '95%+'
                END as confidence_range,
                COUNT(*) as count
            FROM detection_history
            GROUP BY confidence_range
            ORDER BY confidence_range`;
        
        const distributionResult = await pool.query(distributionQuery);
        
        res.json({
            stats: statsResult.rows[0],
            distribution: distributionResult.rows
        });
        
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to fetch statistics' });
    }
});

app.delete('/api/detection-history/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const query = 'DELETE FROM detection_history WHERE id = $1';
        await pool.query(query, [id]);
        res.json({ success: true });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Failed to delete record' });
    }
});

function simulateAnalysis(filename) {
    const random = Math.random();
    let detectionType, confidence, symptoms;
    
    if (random < 0.4) {
        detectionType = 'healthy';
        confidence = Math.floor(85 + Math.random() * 15);
        symptoms = [
            "Green, uniform color",
            "No visible spots or lesions",
            "Smooth leaf surface",
            "Normal leaf shape"
        ];
    } else if (random < 0.7) {
        detectionType = 'mild';
        confidence = Math.floor(70 + Math.random() * 20);
        symptoms = [
            "Small, round to elliptical spots",
            "Gray-green lesions with dark borders",
            "Lesions less than 1cm in diameter",
            "Slight yellowing around spots"
        ];
    } else {
        detectionType = 'severe';
        confidence = Math.floor(80 + Math.random() * 20);
        symptoms = [
            "Large, diamond-shaped lesions",
            "Gray centers with reddish-brown borders",
            "Lesions coalescing into larger dead areas",
            "Severe yellowing and wilting",
            "White fungal growth under humid conditions"
        ];
    }
    
    return {
        detectionType,
        confidence,
        symptoms,
        filename
    };
}

async function updateStatistics(detectionType, confidence) {
    try {
        const query = `
            INSERT INTO detection_stats (id, total_detections, healthy_count, infected_count, avg_confidence)
            VALUES (1, 1, $1, $2, $3)
            ON CONFLICT (id) DO UPDATE SET
                total_detections = detection_stats.total_detections + 1,
                healthy_count = detection_stats.healthy_count + $1,
                infected_count = detection_stats.infected_count + $2,
                avg_confidence = (detection_stats.avg_confidence * detection_stats.total_detections + $3) / (detection_stats.total_detections + 1),
                last_updated = CURRENT_TIMESTAMP`;
        
        const healthyIncrement = detectionType === 'healthy' ? 1 : 0;
        const infectedIncrement = detectionType !== 'healthy' ? 1 : 0;
        
        await pool.query(query, [healthyIncrement, infectedIncrement, confidence]);
    } catch (err) {
        console.error('Error updating statistics:', err);
    }
}


app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`API available at http://localhost:${PORT}`);
});