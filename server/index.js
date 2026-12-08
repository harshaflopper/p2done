const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));
app.use(cors());

// Database Connection
// Faculty are no longer auto-imported on startup; run scripts/seedUsers.js or
// utils/autoSeed.js by hand if a fresh database ever needs data.
const connectDB = require('./config/db');
connectDB();

// Routes
app.get('/', (req, res) => {
    res.send('Faculty Exam Allotment API is running');
});

// Keep-alive: a Vercel schedule calls this daily so the free MongoDB Atlas
// cluster always sees activity and is never paused for inactivity
app.get('/api/health', async (req, res) => {
    try {
        // On a Vercel cold start the connection may still be opening
        if (mongoose.connection.readyState !== 1) {
            await mongoose.connection.asPromise();
        }
        await mongoose.connection.db.collection('heartbeats').updateOne(
            { _id: 'keepalive' },
            { $set: { lastPing: new Date() } },
            { upsert: true }
        );
        res.json({ ok: true, time: new Date().toISOString() });
    } catch (err) {
        console.error('Health check failed:', err.message);
        res.status(500).json({ ok: false });
    }
});

// Import Routes
const facultyRoutes = require('./routes/facultyRoutes');
const allocationRoutes = require('./routes/allocationRoutes');
const authRoutes = require('./routes/authRoutes');
const chatRoutes = require('./routes/chatRoutes');
const smsRoutes = require('./routes/smsRoutes');
const examRoutes = require('./routes/examRoutes');
const yearRoutes = require('./routes/yearRoutes');

app.use('/api/faculty', facultyRoutes);
app.use('/api/allocations', allocationRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/sms', smsRoutes);
app.use('/api/exams', examRoutes);
app.use('/api/years', yearRoutes);

// On Vercel the platform serves the exported app; locally we listen on PORT
if (!process.env.VERCEL) {
    app.listen(PORT, () => {
        console.log(`Server running on port ${PORT} - VENDEL.CC SMS GATEWAY ACTIVE`);
    });
}

module.exports = app;