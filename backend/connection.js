const mongoose = require('mongoose');

let pending = null;

// Connects once and reuses the connection. Safe to await on every request,
// which serverless functions (Vercel) need because instances start cold.
function ensureConnected() {
    if (mongoose.connection.readyState === 1) return Promise.resolve();
    if (!pending) {
        pending = mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 12000 })
            .then(() => console.log('MongoDB connected...'))
            .catch((error) => {
                pending = null;
                error.databaseUnavailable = true;
                throw error;
            });
    }
    return pending;
}

// Local server: give up (the launcher restarts the backend) if Atlas is unreachable.
async function connectDB() {
    try {
        await ensureConnected();
    } catch (err) {
        console.error(`MongoDB connection failed (${err.name}). Check MONGO_URI and the Atlas IP access list.`);
        process.exit(1);
    }
}

module.exports = { connectDB, ensureConnected };
