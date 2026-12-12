
require("dotenv").config();

const express = require("express");
const { createClient } = require("@supabase/supabase-js");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;

// =====================================
// CHECK SUPABASE CONNECTION
// =====================================

if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) {
    console.error("ERROR: Supabase credentials are missing.");
    process.exit(1);
}

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SECRET_KEY,
    {
        auth: {
            persistSession: false,
            autoRefreshToken: false
        }
    }
);

const BUCKET = "news-images";

const LIMITS = {
    image: 10 * 1024 * 1024,
    pdf: 25 * 1024 * 1024
};

// =====================================
// CORS CONFIGURATION
// =====================================

const allowedOrigins = [
    "https://gawebagency.github.io",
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

// =====================================
// MIDDLEWARE
// =====================================

app.use(express.json({ limit: "200mb" }));
app.use(express.static(__dirname));

// =====================================
// FORMAT PUBLICATION
// =====================================

function formatArticle(article) {
    const images = Array.isArray(article.image_urls)
        ? article.image_urls
        : article.image_url
            ? [article.image_url]
            : [];

    return {
        id: article.id,
        author: article.author || "",
        title: article.title || "",
        subtitle: article.subtitle || "",
        content: article.content || "",
        image: images[0] || "",
        images,
        pdf: article.pdf_url || "",
        publishedAt: article.created_at
    };
}

// =====================================
// GET PUBLICATIONS
// =====================================

app.get("/api/articles", async (req, res) => {
    try {
        const { data, error } = await supabase
            .from("articles")
            .select("*")
            .order("created_at", { ascending: false });

        if (error) throw error;

        res.json(data.map(formatArticle));

    } catch (error) {
        console.error("LOAD ERROR:", error);

        res.status(500).json({
            error: error.message || "Could not load publications."
        });
    }
});

// =====================================
// UPLOAD FILE TO SUPABASE
// =====================================

async function uploadFile(dataUrl, type, uploadedPaths) {
    if (!dataUrl) return null;

    if (typeof dataUrl !== "string") {
        throw new Error(`Invalid ${type} data.`);
    }

    const patterns = {
        image: /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/]+={0,2})$/,
        pdf: /^data:application\/pdf;base64,([A-Za-z0-9+/]+={0,2})$/
    };

    const match = dataUrl.match(patterns[type]);

    if (!match) {
        throw new Error(`Unsupported ${type} format.`);
    }

    const mimeType = type === "pdf"
        ? "application/pdf"
        : match[1];

    const base64 = type === "pdf"
        ? match[1]
        : match[2];

    const buffer = Buffer.from(base64, "base64");

    if (!buffer.length || buffer.length > LIMITS[type]) {
        throw new Error(
            `${type} file exceeds the ${LIMITS[type] / (1024 * 1024)}MB limit.`
        );
    }

    const extensions = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
        "image/gif": "gif",
        "application/pdf": "pdf"
    };

    const extension = extensions[mimeType];

    if (!extension) {
        throw new Error("Unsupported file extension.");
    }

    const path = `${crypto.randomUUID()}.${extension}`;

    const { error } = await supabase.storage
        .from(BUCKET)
        .upload(path, buffer, {
            contentType: mimeType,
            cacheControl: "31536000",
            upsert: false
        });

    if (error) {
        throw new Error(`${type} upload failed: ${error.message}`);
    }

    uploadedPaths.push(path);

    const { data } = supabase.storage
        .from(BUCKET)
        .getPublicUrl(path);

    return {
        url: data.publicUrl,
        path
    };
}

// =====================================
// PUBLISH CONTENT
// =====================================

app.post("/api/articles", async (req, res) => {
    const uploadedPaths = [];

    try {
        const {
            author = "",
            title = "",
            subtitle = "",
            content = "",
            images = [],
            pdf = ""
        } = req.body || {};

        const imageFiles = Array.isArray(images) ? images : [];

        const hasText = [
            author,
            title,
            subtitle,
            content
        ].some(
            value => typeof value === "string" && value.trim().length > 0
        );

        const hasFiles = imageFiles.length > 0 || Boolean(pdf);

        if (!hasText && !hasFiles) {
            return res.status(400).json({
                error: "Please enter at least one detail or upload a file."
            });
        }

        // UPLOAD IMAGES

        const imageResults = await Promise.all(
            imageFiles.map(file =>
                uploadFile(file, "image", uploadedPaths)
            )
        );

        const imageUrls = imageResults.map(file => file.url);
        const imagePaths = imageResults.map(file => file.path);

        // UPLOAD PDF

        const pdfResult = await uploadFile(
            pdf,
            "pdf",
            uploadedPaths
        );

        // SAVE PUBLICATION

        const { data, error } = await supabase
            .from("articles")
            .insert({
                author: String(author || "").trim(),
                title: String(title || "").trim(),
                subtitle: String(subtitle || "").trim(),
                content: String(content || "").trim(),

                image_url: imageUrls[0] || null,
                image_path: imagePaths[0] || null,
                image_urls: imageUrls,
                image_paths: imagePaths,

                pdf_url: pdfResult?.url || null,
                pdf_path: pdfResult?.path || null
            })
            .select()
            .single();

        if (error) {
            throw new Error("Database save failed: " + error.message);
        }

        console.log("PUBLICATION CREATED:", data.id);

        res.status(201).json({
            success: true,
            message: "Publication successful!",
            article: formatArticle(data)
        });

    } catch (error) {
        console.error("PUBLISH ERROR:", error);

        // CLEAN UP NEW FILES IF DATABASE SAVE FAILS

        if (uploadedPaths.length) {
            const { error: cleanupError } = await supabase.storage
                .from(BUCKET)
                .remove(uploadedPaths);

            if (cleanupError) {
                console.error("CLEANUP ERROR:", cleanupError);
            }
        }

        if (!res.headersSent) {
            res.status(500).json({
                error: error.message || "Could not publish content."
            });
        }
    }
});

// =====================================
// DELETE PUBLICATION
// =====================================

app.delete("/api/articles/:id", async (req, res) => {
    try {
        const { data: article, error: findError } = await supabase
            .from("articles")
            .select("*")
            .eq("id", req.params.id)
            .maybeSingle();

        if (findError) throw findError;

        if (!article) {
            return res.status(404).json({
                error: "Publication not found."
            });
        }

        const { error: deleteError } = await supabase
            .from("articles")
            .delete()
            .eq("id", req.params.id);

        if (deleteError) throw deleteError;

        // ALSO CLEAN UP FILES FROM OLDER PUBLICATIONS

        const paths = new Set([
            ...(article.image_paths || []),
            article.image_path,
            article.pdf_path,
            article.video_path
        ].filter(Boolean));

        if (paths.size) {
            const { error: storageError } = await supabase.storage
                .from(BUCKET)
                .remove([...paths]);

            if (storageError) {
                console.error("STORAGE DELETE ERROR:", storageError);
            }
        }

        res.json({
            success: true,
            message: "Publication deleted successfully."
        });

    } catch (error) {
        console.error("DELETE ERROR:", error);

        res.status(500).json({
            error: error.message || "Could not delete publication."
        });
    }
});

// =====================================
// UNKNOWN API ROUTES
// =====================================

app.use("/api", (req, res) => {
    res.status(404).json({
        error: "API route not found."
    });
});

// =====================================
// START SERVER
// =====================================

app.listen(PORT, "0.0.0.0", () => {
    console.log("--------------------------------");
    console.log("THE TEAL SPOTLIGHT");
    console.log(`Server running on port ${PORT}`);
    console.log("Images, PDFs and text enabled.");
    console.log("--------------------------------");
});
