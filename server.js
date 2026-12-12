
 // =====================================
 // CORS CONFIGURATION
 // =====================================

const allowedOrigins = [
    "https://the-teal-spotlight1.onrender.com",
    "https://godwin09126.github.io",
    "http://localhost:5500",
    "http://127.0.0.1:5500"
];

app.use((req, res, next) => {
    const origin = req.headers.origin;

    const isLocalServer =
        origin && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);

    if (allowedOrigins.includes(origin) || isLocalServer) {
        res.header("Access-Control-Allow-Origin", origin);
    }

    res.header("Vary", "Origin");
    res.header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    res.header("Access-Control-Allow-Headers", "Content-Type, Authorization");

    if (req.method === "OPTIONS") {
        return res.sendStatus(204);
    }

    next();
});
