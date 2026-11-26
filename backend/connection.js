const mongoose = require('mongoose');
const connectDB = async () => {
    try {
        await mongoose.connect(process.env.MONGO_URI, {
            serverSelectionTimeoutMS: 12000,
        });
        console.log('MongoDB connected...');
    } catch (err) {
        console.error(`MongoDB connection failed (${err.name}). Check MONGO_URI and the Atlas IP access list.`);
        process.exit(1);
    }
};

module.exports = {connectDB}
