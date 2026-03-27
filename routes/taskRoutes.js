import express from "express";
import {
  appendRow,
  generateId,
  getTodayDate,
  readSheet,
  updateRow,
  writeSheet,
} from "../utils/excelDb.js";

const router = express.Router();

const isWorkoutCategory = (category) =>
  category === "Upper Body" || category === "Lower Body";

router.get("/", (req, res) => {
  const date = req.query.date || getTodayDate();
  const rows = readSheet("Tasks");
  const filtered = rows.filter((item) => item.date === date);
  res.json(filtered);
});

router.post("/", (req, res) => {
  const {
    date,
    boardCategory,
    subCategory,
    title,
    sets,
    reps,
    weight,
    status,
    notes,
  } = req.body;

  const workoutBased = isWorkoutCategory(boardCategory);

  const payload = {
    id: generateId(),
    date: date || getTodayDate(),
    boardCategory,
    subCategory,
    title,
    sets: workoutBased ? Number(sets || 0) : 0,
    reps: workoutBased ? Number(reps || 0) : 0,
    weight: workoutBased ? Number(weight || 0) : 0,
    status: status || "todo",
    notes: notes || "",
  };

  const saved = appendRow("Tasks", payload);
  res.status(201).json(saved);
});

router.patch("/:id", (req, res) => {
  const updated = updateRow("Tasks", req.params.id, (row) => {
    const merged = { ...row, ...req.body };
    const workoutBased = isWorkoutCategory(merged.boardCategory);

    return {
      ...merged,
      sets: workoutBased ? Number(merged.sets || 0) : 0,
      reps: workoutBased ? Number(merged.reps || 0) : 0,
      weight: workoutBased ? Number(merged.weight || 0) : 0,
    };
  });

  if (!updated) {
    return res.status(404).json({ message: "Task not found" });
  }

  res.json(updated);
});

router.delete("/:id", (req, res) => {
  const rows = readSheet("Tasks");
  const filtered = rows.filter(
    (item) => String(item.id) !== String(req.params.id)
  );
  writeSheet("Tasks", filtered);
  res.json({ message: "Task deleted" });
});

export default router;