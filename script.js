
// =====================================
// THE TEAL SPOTLIGHT PUBLISHING SYSTEM
// IMAGES + PDF + OPTIONAL TEXT
// =====================================

const API_URL = "https://teal-spotlight.onrender.com/api/articles";

const publishForm = document.getElementById("publish-form");
const imageInput = document.getElementById("image");
const pdfInput = document.getElementById("pdf");

const imagePreview = document.getElementById("image-preview");
const pdfPreview = document.getElementById("pdf-preview");
const publishMessage = document.getElementById("publish-message");

let selectedImages = [];

// =====================================
// IMAGE SELECTION AND PREVIEW
// =====================================

if (imageInput) {
    imageInput.multiple = true;
    imageInput.accept = "image/jpeg,image/png,image/webp,image/gif";

    imageInput.addEventListener("change", function () {
        selectedImages = Array.from(this.files || []);

        imagePreview.innerHTML = "";
        publishMessage.textContent = "";

        const invalidFile = selectedImages.find(
            file => !file.type.startsWith("image/")
        );

        if (invalidFile) {
            selectedImages = [];
            this.value = "";

            publishMessage.textContent = "Please select valid image files.";
            return;
        }

        selectedImages.forEach(file => {
            const reader = new FileReader();

            reader.onload = function (event) {
                const img = document.createElement("img");

                img.src = event.target.result;
                img.alt = file.name;

                img.style.width = "120px";
                img.style.height = "150px";
                img.style.objectFit = "contain";
                img.style.margin = "8px";
                img.style.borderRadius = "6px";

                imagePreview.appendChild(img);
            };

            reader.readAsDataURL(file);
        });

        if (selectedImages.length) {
            publishMessage.textContent =
                `${selectedImages.length} image(s) selected.`;
        }
    });
}

// =====================================
// PDF SELECTION AND PREVIEW
// =====================================

if (pdfInput) {
    pdfInput.accept = "application/pdf";

    pdfInput.addEventListener("change", function () {
        pdfPreview.innerHTML = "";

        const file = this.files[0];

        if (!file) return;

        if (file.type !== "application/pdf") {
            this.value = "";
            publishMessage.textContent = "Please select a PDF document.";
            return;
        }

        const info = document.createElement("p");

        info.textContent = `PDF selected: ${file.name}`;
        pdfPreview.appendChild(info);

        publishMessage.textContent = "PDF document selected.";
    });
}

// =====================================
// CONVERT FILE TO BASE64
// =====================================

function convertFileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => resolve(reader.result);

        reader.onerror = () => {
            reject(new Error(`Could not read ${file.name}`));
        };

        reader.readAsDataURL(file);
    });
}

// =====================================
// PUBLISH CONTENT
// =====================================

if (publishForm) {
    publishForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const author = document.getElementById("author")?.value.trim() || "";
        const title = document.getElementById("title")?.value.trim() || "";
        const subtitle = document.getElementById("subtitle")?.value.trim() || "";
        const content = document.getElementById("content")?.value.trim() || "";

        const pdfFile = pdfInput?.files[0] || null;

        const hasText = Boolean(
            author || title || subtitle || content
        );

        const hasFiles = Boolean(
            selectedImages.length || pdfFile
        );

        if (!hasText && !hasFiles) {
            publishMessage.textContent =
                "Please enter at least one detail or upload a file.";
            return;
        }

        const submitButton =
            publishForm.querySelector(".submit-button");

        if (submitButton) {
            submitButton.disabled = true;
            submitButton.textContent = "Publishing...";
        }

        publishMessage.textContent = "Publishing your content...";

        try {
            const imageData = await Promise.all(
                selectedImages.map(convertFileToBase64)
            );

            const pdfData = pdfFile
                ? await convertFileToBase64(pdfFile)
                : "";

            const response = await fetch(API_URL, {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    author,
                    title,
                    subtitle,
                    content,
                    images: imageData,
                    pdf: pdfData
                })
            });

            const responseText = await response.text();

            let result = {};

            try {
                result = responseText
                    ? JSON.parse(responseText)
                    : {};
            } catch {
                throw new Error(
                    `Invalid server response (HTTP ${response.status}).`
                );
            }

            if (!response.ok) {
                throw new Error(
                    result.error || "Publishing failed."
                );
            }

            publishMessage.textContent =
                "Published successfully!";

            publishForm.reset();
            selectedImages = [];

            if (imagePreview) imagePreview.innerHTML = "";
            if (pdfPreview) pdfPreview.innerHTML = "";

            if (typeof displayArticles === "function") {
                await displayArticles();
            }

            if (typeof displayPublisherArticles === "function") {
                await displayPublisherArticles();
            }

        } catch (error) {
            console.error("PUBLISH ERROR:", error);

            publishMessage.textContent = error.message;

        } finally {
            if (submitButton) {
                submitButton.disabled = false;
                submitButton.textContent = "PUBLISH";
            }
        }
    });
}

// =====================================
// HOMEPAGE: DISPLAY ALL PUBLICATIONS
// =====================================

async function displayArticles() {
    const container = document.getElementById("news-container");

    if (!container) return;

    container.innerHTML = "<p>Loading publications...</p>";

    try {
        const response = await fetch(API_URL);

        if (!response.ok) {
            throw new Error("Could not load publications.");
        }

        const articles = await response.json();

        container.innerHTML = "";

        if (!articles.length) {
            container.textContent = "No publications available yet.";
            return;
        }

        articles.forEach(article => {
            const card = document.createElement("article");
            card.className = "news-card";

            // IMAGES
            const images = Array.isArray(article.images)
                ? article.images
                : article.image
                    ? [article.image]
                    : [];

            images.forEach(imageUrl => {
                if (!imageUrl) return;

                const img = document.createElement("img");
                img.src = imageUrl;
                img.alt = article.title || "Newspaper publication";
                img.loading = "lazy";
                img.className = "published-image";

                card.appendChild(img);
            });

            // PUBLISHER NAME
            if (article.author) {
                const author = document.createElement("p");
                author.className = "published-author";
                author.textContent = "By: " + article.author;
                card.appendChild(author);
            }

            // HEADLINE
            if (article.title) {
                const title = document.createElement("h2");
                title.className = "published-title";
                title.textContent = article.title;
                card.appendChild(title);
            }

            // SUBTITLE
            if (article.subtitle) {
                const subtitle = document.createElement("h3");
                subtitle.className = "published-subtitle";
                subtitle.textContent = article.subtitle;
                card.appendChild(subtitle);
            }

            // ARTICLE CONTENT
            if (article.content) {
                const content = document.createElement("p");
                content.className = "published-content";
                content.textContent = article.content;
                card.appendChild(content);
            }

            // PDF DOCUMENT
            const pdfUrl = article.pdf || article.pdf_url;

            if (pdfUrl) {
                const pdfLink = document.createElement("a");
                pdfLink.href = pdfUrl;
                pdfLink.target = "_blank";
                pdfLink.rel = "noopener noreferrer";
                pdfLink.textContent = "VIEW / OPEN PDF";
                pdfLink.className = "published-pdf";

                card.appendChild(pdfLink);
            }

            // PUBLICATION DATE
            if (article.publishedAt) {
                const date = document.createElement("small");

                date.textContent = new Date(
                    article.publishedAt
                ).toLocaleDateString();

                card.appendChild(date);
            }

            container.appendChild(card);
        });

    } catch (error) {
        console.error("DISPLAY ERROR:", error);
        container.textContent = "Unable to load publications. Please try again.";
    }
}

// =====================================
// LOAD PUBLICATIONS WHEN HOMEPAGE OPENS
// =====================================

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", displayArticles);
} else {
    displayArticles();
}
