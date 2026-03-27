import express from "express";
import { appendRow, getTodayDate, readSheet } from "../utils/excelDb.js";

const router = express.Router();

router.get("/today", (req, res) => {
  const rows = readSheet("CheckIns");
  const today = getTodayDate();
  const latest = rows.filter((item) => item.date === today).slice(-1)[0] || null;
  res.json(latest);
});

router.get("/history", (req, res) => {
  const rows = readSheet("CheckIns");
  res.json(rows);
});

router.post("/", (req, res) => {
  const {
    date,
    height,
    weight,
    steps,
    caloriesConsumed,
    protein,
    waterIntake,
    sleepHours,
    dietFollowed,
    workoutCompleted,
    mood,
    notes,
  } = req.body;

  const payload = {
    id: `${Date.now()}`,
    date: date || getTodayDate(),
    height: Number(height || 0),
    weight: Number(weight || 0),
    steps: Number(steps || 0),
    caloriesConsumed: Number(caloriesConsumed || 0),
    protein: Number(protein || 0),
    waterIntake: Number(waterIntake || 0),
    sleepHours: Number(sleepHours || 0),
    dietFollowed: Boolean(dietFollowed),
    workoutCompleted: Boolean(workoutCompleted),
    mood: mood || "Okay",
    notes: notes || "",
  };

  const saved = appendRow("CheckIns", payload);
  res.status(201).json(saved);
});

export default router;