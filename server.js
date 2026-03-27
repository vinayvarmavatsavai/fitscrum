import express from "express";
import cors from "cors";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import checkinRoutes from "./routes/checkinRoutes.js";
import taskRoutes from "./routes/taskRoutes.js";
import chatRoutes from "./routes/chatRoutes.js";
import { ensureWorkbook } from "./utils/excelDb.js";

const app = express();
const PORT = process.env.PORT || 5000;

ensureWorkbook();

app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
  res.json({ message: "FitScrum backend is running" });
});

app.get("/health", (req, res) => {
  res.status(200).json({ ok: true });
});

app.use("/api/dashboard", dashboardRoutes);
app.use("/api/checkins", checkinRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/chat", chatRoutes);

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${PORT}`);
});