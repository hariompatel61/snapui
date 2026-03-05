require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const bugReportRouter = require('./routes/bugReport');
const billingRouter = require('./routes/billing');
const authRouter = require('./routes/auth');
const screenshotsRouter = require('./routes/screenshots');

const app = express();
const PORT = process.env.PORT || 3001;

// ─── Security Middleware ──────────────────────────────────────────────────────
app.use(helmet({
    crossOriginEmbedderPolicy: false,
    contentSecurityPolicy: false,
}));

app.use(cors({
    origin: [
        process.env.FRONTEND_URL,
        process.env.EXTENSION_ORIGIN,
        /^chrome-extension:\/\//,
        'http://localhost:3000',
        'http://localhost:3001',
    ],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
}));

// ─── Body Parsing ─────────────────────────────────────────────────────────────
app.use(express.json({ limit: '10mb' })); // Screenshots can be a few MB
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ─── Rate Limiting ────────────────────────────────────────────────────────────
const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again later.' }
});

const aiLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 10,
    message: { error: 'AI rate limit reached. Max 10 requests per minute.' }
});

app.use('/api', apiLimiter);
app.use('/api/bug-report', aiLimiter);

// ─── Routes ───────────────────────────────────────────────────────────────────
app.use('/api/auth', authRouter);
app.use('/api/bug-report', bugReportRouter);
app.use('/api/billing', billingRouter);
app.use('/api/screenshots', screenshotsRouter);

// ─── Health Check ─────────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
    res.json({
        status: 'ok',
        version: '1.0.0',
        service: 'SnapUI API',
        timestamp: new Date().toISOString()
    });
});

// ─── Root ─────────────────────────────────────────────────────────────────────
app.get('/', (req, res) => {
    res.json({
        service: 'SnapUI Backend API',
        version: '1.0.0',
        endpoints: [
            'GET  /health',
            'POST /api/bug-report',
            'POST /api/billing/create-order',
            'POST /api/billing/webhook',
            'GET  /api/auth/me',
            'POST /api/screenshots/save',
            'GET  /api/screenshots',
        ]
    });
});

// ─── 404 Handler ──────────────────────────────────────────────────────────────
app.use((req, res) => {
    res.status(404).json({ error: 'Endpoint not found' });
});

// ─── Error Handler ────────────────────────────────────────────────────────────
app.use((err, req, res, next) => {
    console.error('SnapUI Error:', err);
    res.status(err.status || 500).json({
        error: err.message || 'Internal server error',
        code: err.code || 'INTERNAL_ERROR'
    });
});

// ─── Start Server ─────────────────────────────────────────────────────────────
app.listen(PORT, () => {
    console.log(`🚀 SnapUI API running on http://localhost:${PORT}`);
    console.log(`   Environment: ${process.env.NODE_ENV || 'development'}`);
});

module.exports = app;
