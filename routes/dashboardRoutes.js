import express from "express";
import { readSheet } from "../utils/excelDb.js";

const router = express.Router();

function toNumber(value) {
  return Number(value || 0);
}

router.get("/summary", (req, res) => {
  const checkins = readSheet("CheckIns");
  const tasks = readSheet("Tasks");

  const last7 = checkins.slice(-7);
  const latest = checkins.slice(-1)[0] || null;

  const totalSteps = last7.reduce((sum, item) => sum + toNumber(item.steps), 0);
  const avgSteps = last7.length ? Math.round(totalSteps / last7.length) : 0;

  const dietDays = last7.filter(
    (item) => item.dietFollowed === true || item.dietFollowed === "true"
  ).length;

  const workoutDays = last7.filter(
    (item) =>
      item.workoutCompleted === true || item.workoutCompleted === "true"
  ).length;

  const doneTasks = tasks.filter((item) => item.status === "done").length;
  const inProgressTasks = tasks.filter(
    (item) => item.status === "in-progress"
  ).length;
  const todoTasks = tasks.filter((item) => item.status === "todo").length;

  const weight = latest ? toNumber(latest.weight) : 0;
  const caloriesConsumed = latest ? toNumber(latest.caloriesConsumed) : 0;
  const steps = latest ? toNumber(latest.steps) : 0;
  const workoutCompleted = latest
    ? latest.workoutCompleted === true || latest.workoutCompleted === "true"
    : false;

  const estimatedWorkoutCalories = workoutCompleted ? 250 : 0;
  const estimatedStepCalories = Math.round(steps * 0.04);
  const estimatedCaloriesBurned =
    estimatedWorkoutCalories + estimatedStepCalories;

  res.json({
    latest,
    metrics: {
      weight,
      caloriesConsumed,
      steps,
      avgSteps,
      estimatedCaloriesBurned,
      dietAdherence: last7.length
        ? Math.round((dietDays / last7.length) * 100)
        : 0,
      workoutConsistency: last7.length
        ? Math.round((workoutDays / last7.length) * 100)
        : 0,
      todoTasks,
      inProgressTasks,
      doneTasks,
    },
    trends: last7.map((item) => ({
      date: item.date,
      weight: toNumber(item.weight),
      steps: toNumber(item.steps),
      calories: toNumber(item.caloriesConsumed),
      protein: toNumber(item.protein),
    })),
  });
});

export default router;