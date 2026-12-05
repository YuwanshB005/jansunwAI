// Vercel Function entry point: the whole Express app as one Node.js function.
// Vercel injects environment variables, so no .env file is read here; the app
// connects to MongoDB lazily on the first request (see connection.js).
module.exports = require("../app");
