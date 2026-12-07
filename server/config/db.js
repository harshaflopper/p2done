const mongoose = require('mongoose');

// MONGODB_DB_NAME is optional: when set, the same cluster is used with that
// database instead of the one in MONGODB_URI (for example a test copy)
const connectDB = async () => {
    try {
        const options = process.env.MONGODB_DB_NAME ? { dbName: process.env.MONGODB_DB_NAME } : {};
        await mongoose.connect(process.env.MONGODB_URI, options);
        console.log('MongoDB connected');
    } catch (err) {
        console.error('MongoDB connection error:', err.message);
        process.exit(1);
    }
};

module.exports = connectDB;
