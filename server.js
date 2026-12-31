const path = require("node:path");

process.env.PORT = process.env.PORT || "8080";
process.env.HOSTNAME = process.env.K_SERVICE ? "0.0.0.0" : "127.0.0.1";

console.log(`AccordLive starting on http://localhost:${process.env.PORT}`);
require(path.join(__dirname, ".next", "standalone", "server.js"));
