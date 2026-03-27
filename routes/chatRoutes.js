import express from "express";
import { appendRow, getTodayDate, readSheet } from "../utils/excelDb.js";

const router = express.Router();

function buildCoachReply(message, latest, tasks) {
  const weight = Number(latest?.weight || 0);
  const steps = Number(latest?.steps || 0);
  const protein = Number(latest?.protein || 0);
  const calories = Number(latest?.caloriesConsumed || 0);
  const sleep = Number(latest?.sleepHours || 0);
  const dietFollowed =
    latest?.dietFollowed === true || latest?.dietFollowed === "true";

  const upperCount = tasks.filter(
    (t) => t.boardCategory === "Upper Body" && t.status === "done"
  ).length;

  const lowerCount = tasks.filter(
    (t) => t.boardCategory === "Lower Body" && t.status === "done"
  ).length;

  const suggestions = [];

  if (protein > 0 && weight > 0 && protein < weight * 1.6) {
    suggestions.push(
      `Protein looks low for your current weight. Aim closer to ${Math.round(
        weight * 1.6
      )}g daily.`
    );
  }

  if (steps < 8000) {
    suggestions.push(
      "Your steps are on the lower side. Try increasing daily walking by 2000 to 3000 steps."
    );
  }

  if (sleep > 0 && sleep < 6) {
    suggestions.push(
      "Recovery looks weak due to low sleep. Keep tomorrow's workout moderate and sleep earlier tonight."
    );
  }

  if (!dietFollowed) {
    suggestions.push(
      "Diet adherence is off today. Keep the next meal simple: lean protein, rice or potatoes, and vegetables."
    );
  }

  if (upperCount > lowerCount + 1) {
    suggestions.push(
      "You are prioritizing upper body more than lower body. Add a proper lower-body movement tomorrow."
    );
  }

  if (calories > 2600) {
    suggestions.push(
      "Calories look slightly high for a fat-loss phase. Tighten portion control and reduce liquid or snack calories."
    );
  }

  const lowerMessage = String(message || "").toLowerCase();

  if (lowerMessage.includes("diet")) {
    suggestions.push(
      "For diet, prioritize protein in every meal, keep fiber high, and avoid unplanned snacks."
    );
  }

  if (lowerMessage.includes("workout")) {
    suggestions.push(
      "For training, keep one compound lift first, then add 2 to 3 focused accessory movements."
    );
  }

  if (lowerMessage.includes("tomorrow")) {
    suggestions.push(
      "Tomorrow can be a good day for a balanced session: one compound lift, 2 accessories, 8k+ steps, and high protein."
    );
  }

  if (!suggestions.length) {
    suggestions.push(
      "Your dashboard looks fairly balanced. Stay consistent with protein, sleep, and progressive overload."
    );
  }

  return suggestions.join(" ");
}

router.get("/history", (req, res) => {
  const rows = readSheet("ChatHistory");
  res.json(rows);
});

router.post("/suggest", (req, res) => {
  const { message } = req.body;
  const latest = readSheet("CheckIns").slice(-1)[0] || null;
  const today = getTodayDate();
  const todayTasks = readSheet("Tasks").filter((t) => t.date === today);

  const reply = buildCoachReply(message, latest, todayTasks);

  appendRow("ChatHistory", {
    id: `${Date.now()}_user`,
    role: "user",
    content: message,
    createdAt: new Date().toISOString(),
  });

  appendRow("ChatHistory", {
    id: `${Date.now()}_assistant`,
    role: "assistant",
    content: reply,
    createdAt: new Date().toISOString(),
  });

  res.json({ reply });
});

export default router;