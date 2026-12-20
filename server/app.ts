import express from "express";
import dns from "dns";
import authRoutes from "./routes/authRoutes.js";
import courseRoutes from "./routes/courseRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import developerRoutes from "./routes/developerRoutes.js";
import instructorRoutes from "./routes/instructorRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import learningRoutes from "./routes/learningRoutes.js";
import { certificatePreview, coursePreview } from "./controllers/sharePreviewController.js";
import { errorHandler } from "./middlewares/errorHandler.js";

// Prefer IPv4 for local container stability
dns.setDefaultResultOrder && dns.setDefaultResultOrder("ipv4first");

const app = express();

app.use(express.json());

// Main Modular Routes Registration
app.use("/api/auth", authRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/developer", developerRoutes);
app.use("/api", courseRoutes); // maps /api/enroll, /api/ratings, etc.
app.use("/api", instructorRoutes); // maps /api/instructors, /api/instructors/:id, etc.
app.use("/api", dashboardRoutes); // start pages, progress, announcements, drafts
app.use("/api", learningRoutes); // cohorts, attendance, submissions, gradebook, certificates
// Link previews for shared certificates (crawlers only; everyone else falls through)
app.get(["/certificates/:code", "/api/share/certificates/:code"], certificatePreview);
// And for shared course pages
app.get("/courses/:id", coursePreview);

// Global Error Handler Middleware
app.use(errorHandler);

export default app;
