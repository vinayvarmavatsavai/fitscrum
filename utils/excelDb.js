import fs from "fs";
import path from "path";
import xlsx from "xlsx";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataDir = path.join(__dirname, "..", "data");
const filePath = path.join(dataDir, "fitscrum.xlsx");

const sheetDefaults = {
  CheckIns: [],
  Tasks: [],
  ChatHistory: [],
};

function writeWorkbook(data) {
  const workbook = xlsx.utils.book_new();

  Object.keys(sheetDefaults).forEach((sheetName) => {
    const rows = data[sheetName] || [];
    const worksheet = xlsx.utils.json_to_sheet(rows);
    xlsx.utils.book_append_sheet(workbook, worksheet, sheetName);
  });

  xlsx.writeFile(workbook, filePath);
}

export function ensureWorkbook() {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  if (!fs.existsSync(filePath)) {
    writeWorkbook(sheetDefaults);
  }
}

function normalizeDate(value) {
  if (!value) return "";

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }

  if (typeof value === "number") {
    const parsed = xlsx.SSF.parse_date_code(value);
    if (parsed) {
      const year = parsed.y;
      const month = String(parsed.m).padStart(2, "0");
      const day = String(parsed.d).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }
  }

  if (typeof value === "string") {
    const trimmed = value.trim();

    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return trimmed;
    }

    const parsedDate = new Date(trimmed);
    if (!Number.isNaN(parsedDate.getTime())) {
      return parsedDate.toISOString().slice(0, 10);
    }

    return trimmed;
  }

  return String(value);
}

function normalizeBoolean(value) {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    return value.toLowerCase() === "true";
  }
  return Boolean(value);
}

function normalizeRow(sheetName, row) {
  const cleanedRow = { ...row };

  if ("date" in cleanedRow) {
    cleanedRow.date = normalizeDate(cleanedRow.date);
  }

  if (sheetName === "CheckIns") {
    cleanedRow.height = Number(cleanedRow.height || 0);
    cleanedRow.weight = Number(cleanedRow.weight || 0);
    cleanedRow.steps = Number(cleanedRow.steps || 0);
    cleanedRow.caloriesConsumed = Number(cleanedRow.caloriesConsumed || 0);
    cleanedRow.protein = Number(cleanedRow.protein || 0);
    cleanedRow.waterIntake = Number(cleanedRow.waterIntake || 0);
    cleanedRow.sleepHours = Number(cleanedRow.sleepHours || 0);
    cleanedRow.dietFollowed = normalizeBoolean(cleanedRow.dietFollowed);
    cleanedRow.workoutCompleted = normalizeBoolean(cleanedRow.workoutCompleted);
  }

  if (sheetName === "Tasks") {
    cleanedRow.sets = Number(cleanedRow.sets || 0);
    cleanedRow.reps = Number(cleanedRow.reps || 0);
    cleanedRow.weight = Number(cleanedRow.weight || 0);
  }

  return cleanedRow;
}

export function readSheet(sheetName) {
  ensureWorkbook();

  const workbook = xlsx.readFile(filePath, {
    cellDates: true,
  });

  const worksheet = workbook.Sheets[sheetName];
  if (!worksheet) return [];

  const rows = xlsx.utils.sheet_to_json(worksheet, {
    defval: "",
    raw: false,
  });

  return rows
    .filter((row) => Object.values(row).some((value) => value !== ""))
    .map((row) => normalizeRow(sheetName, row));
}

export function writeSheet(sheetName, rows) {
  ensureWorkbook();

  const workbook = xlsx.readFile(filePath);
  const worksheet = xlsx.utils.json_to_sheet(rows);
  workbook.Sheets[sheetName] = worksheet;

  if (!workbook.SheetNames.includes(sheetName)) {
    workbook.SheetNames.push(sheetName);
  }

  xlsx.writeFile(workbook, filePath);
}

export function appendRow(sheetName, row) {
  const rows = readSheet(sheetName);
  rows.push(row);
  writeSheet(sheetName, rows);
  return row;
}

export function updateRow(sheetName, id, updater) {
  const rows = readSheet(sheetName);

  const updatedRows = rows.map((row) => {
    if (String(row.id) === String(id)) {
      return updater(row);
    }
    return row;
  });

  writeSheet(sheetName, updatedRows);
  return updatedRows.find((row) => String(row.id) === String(id));
}

export function getTodayDate() {
  return new Date().toISOString().slice(0, 10);
}

export function generateId() {
  return `${Date.now()}_${Math.floor(Math.random() * 100000)}`;
}