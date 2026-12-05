const path = require("node:path");
require("dotenv").config({ path: [path.join(__dirname, "..", ".env.local"), path.join(__dirname, ".env")] });
const { connectDB } = require("./connection");
const app = require("./app");

const PORT = process.env.PORT || 5050;
const HOST = process.env.HOST || "127.0.0.1";

connectDB();
app.listen(PORT, HOST, () => console.log(`Server listening on http://${HOST}:${PORT}`));
