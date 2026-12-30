import {
  MASTER_THEORY_SLOTS,
  MASTER_LAB_SLOTS,
  parseSlotList,
  checkSlotClash,
  doTwoSessionsClash,
  getSlotSessions,
} from "./slotMapping";

export type TheoryViewMode = "morning" | "evening" | "all";

export type WeekDay = "Monday" | "Tuesday" | "Wednesday" | "Thursday" | "Friday";

export const WEEK_DAYS: WeekDay[] = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
];

export const MAX_PLANNER_CREDITS = 27.5;
export const LEGACY_STORAGE_KEY = "vtop_ffcs_manual_planner_courses_v1";
export const WORKSPACE_STORAGE_KEY = "vtop_ffcs_planner_workspaces_v2";

export interface PlannedCourse {
  id: string;
  courseCode: string;
  courseTitle: string;
  category:
    | "Foundation Core"
    | "Discipline-linked Engineering Sciences"
    | "Discipline Core"
    | "Discipline Elective"
    | "Other";
  categoryShort: "FC" | "DLES" | "DC" | "DE" | "Other";
  courseType: "Theory" | "Lab" | "Embedded" | "Soft Skill" | "Project" | "Basket";
  slot: string; // e.g. "A1+TA1" or "L31+L32"
  faculty: string;
  venue: string;
  credits: number;
}

export interface PlannerTimetable {
  id: string;
  name: string;
  viewMode: TheoryViewMode;
  courses: PlannedCourse[];
  updatedAt: number;
}

export interface PlannerWorkspaceState {
  activeTimetableId: string;
  timetables: PlannerTimetable[];
}

export interface SlotCellDef {
  theory: string;
  lab: string;
}

export const MORNING_SLOT_CELLS: Record<WeekDay, SlotCellDef[]> = {
  Monday: [
    { theory: "A1", lab: "L1" },
    { theory: "F1", lab: "L2" },
    { theory: "D1", lab: "L3" },
    { theory: "TB1", lab: "L4" },
    { theory: "TG1", lab: "L5" },
    { theory: "", lab: "L6" },
  ],
  Tuesday: [
    { theory: "B1", lab: "L7" },
    { theory: "G1", lab: "L8" },
    { theory: "E1", lab: "L9" },
    { theory: "TC1", lab: "L10" },
    { theory: "TAA1", lab: "L11" },
    { theory: "", lab: "L12" },
  ],
  Wednesday: [
    { theory: "C1", lab: "L13" },
    { theory: "A1", lab: "L14" },
    { theory: "F1", lab: "L15" },
    { theory: "TD1", lab: "L16" },
    { theory: "Extramural", lab: "" },
    { theory: "", lab: "" },
  ],
  Thursday: [
    { theory: "D1", lab: "L19" },
    { theory: "B1", lab: "L20" },
    { theory: "G1", lab: "L21" },
    { theory: "TE1", lab: "L22" },
    { theory: "TCC1", lab: "L23" },
    { theory: "", lab: "L24" },
  ],
  Friday: [
    { theory: "E1", lab: "L25" },
    { theory: "C1", lab: "L26" },
    { theory: "TA1", lab: "L27" },
    { theory: "TF1", lab: "L28" },
    { theory: "TDD1", lab: "L29" },
    { theory: "", lab: "L30" },
  ],
};

export const EVENING_SLOT_CELLS: Record<WeekDay, SlotCellDef[]> = {
  Monday: [
    { theory: "A2", lab: "L31" },
    { theory: "F2", lab: "L32" },
    { theory: "D2", lab: "L33" },
    { theory: "TB2", lab: "L34" },
    { theory: "TG2", lab: "L35" },
    { theory: "", lab: "L36" },
  ],
  Tuesday: [
    { theory: "B2", lab: "L37" },
    { theory: "G2", lab: "L38" },
    { theory: "E2", lab: "L39" },
    { theory: "TC2", lab: "L40" },
    { theory: "TAA2", lab: "L41" },
    { theory: "", lab: "L42" },
  ],
  Wednesday: [
    { theory: "C2", lab: "L43" },
    { theory: "A2", lab: "L44" },
    { theory: "F2", lab: "L45" },
    { theory: "TD2", lab: "L46" },
    { theory: "TBB2", lab: "L47" },
    { theory: "", lab: "L48" },
  ],
  Thursday: [
    { theory: "D2", lab: "L49" },
    { theory: "B2", lab: "L50" },
    { theory: "G2", lab: "L51" },
    { theory: "TE2", lab: "L52" },
    { theory: "TCC2", lab: "L53" },
    { theory: "", lab: "L54" },
  ],
  Friday: [
    { theory: "E2", lab: "L55" },
    { theory: "C2", lab: "L56" },
    { theory: "TA2", lab: "L57" },
    { theory: "TF2", lab: "L58" },
    { theory: "TDD2", lab: "L59" },
    { theory: "", lab: "L60" },
  ],
};

export function createTimetable(
  name: string,
  courses: PlannedCourse[] = [],
  viewMode: TheoryViewMode = "all"
): PlannerTimetable {
  return {
    id: `tt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    viewMode,
    courses,
    updatedAt: Date.now(),
  };
}

export function loadPlannerWorkspace(): PlannerWorkspaceState {
  try {
    const saved = localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<PlannerWorkspaceState>;
      if (Array.isArray(parsed.timetables) && parsed.timetables.length > 0) {
        const sanitized = parsed.timetables.map((tt, idx) => ({
          id: typeof tt.id === "string" && tt.id ? tt.id : `tt-${idx + 1}`,
          name: typeof tt.name === "string" && tt.name ? tt.name : `Timetable ${idx + 1}`,
          viewMode:
            tt.viewMode === "morning" || tt.viewMode === "evening" || tt.viewMode === "all"
              ? tt.viewMode
              : "all",
          courses: Array.isArray(tt.courses) ? tt.courses : [],
          updatedAt: typeof tt.updatedAt === "number" ? tt.updatedAt : Date.now(),
        }));
        const activeId = sanitized.some((t) => t.id === parsed.activeTimetableId)
          ? (parsed.activeTimetableId as string)
          : sanitized[0].id;
        return { activeTimetableId: activeId, timetables: sanitized };
      }
    }

    // Backward-compatible migration from legacy single-timetable storage
    const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacy) {
      const legacyCourses = JSON.parse(legacy);
      if (Array.isArray(legacyCourses)) {
        const first = createTimetable("Timetable 1", legacyCourses, "all");
        return { activeTimetableId: first.id, timetables: [first] };
      }
    }
  } catch {
    // ignore storage/parse failures
  }

  const initial = createTimetable("Timetable 1", [], "all");
  return { activeTimetableId: initial.id, timetables: [initial] };
}

export function savePlannerWorkspace(state: PlannerWorkspaceState): void {
  try {
    localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(state));
    // Also mirror the active timetable to legacy key for any older readers
    const active = state.timetables.find((t) => t.id === state.activeTimetableId);
    if (active) {
      localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(active.courses));
    }
  } catch {
    // ignore quota errors
  }
}

export function getTotalCredits(courses: PlannedCourse[]): number {
  return courses.reduce((sum, c) => sum + (Number(c.credits) || 0), 0);
}

/**
 * Determine which theory-time modes are compatible with the course's slots.
 * - Morning theory (*1) and afternoon labs (L31..L60) belong to "morning" mode.
 * - Evening theory (*2) and morning labs (L1..L30) belong to "evening" mode.
 */
export function getCourseTheoryAffinity(
  slotStr: string
): "morning" | "evening" | "both" | "unknown" {
  const pieces = parseSlotList(slotStr);
  let hasMorningMode = false;
  let hasEveningMode = false;

  for (const p of pieces) {
    if (MASTER_THEORY_SLOTS[p]) {
      if (MASTER_THEORY_SLOTS[p].batch === "Morning") hasMorningMode = true;
      if (MASTER_THEORY_SLOTS[p].batch === "Evening") hasEveningMode = true;
    } else if (MASTER_LAB_SLOTS[p]) {
      // Morning theory students take afternoon labs (L31..L60) and vice-versa
      if (MASTER_LAB_SLOTS[p].batch === "Evening") hasMorningMode = true;
      if (MASTER_LAB_SLOTS[p].batch === "Morning") hasEveningMode = true;
    }
  }

  if (hasMorningMode && hasEveningMode) return "both";
  if (hasMorningMode) return "morning";
  if (hasEveningMode) return "evening";
  return "unknown";
}

export function isViewModeAllowed(
  courses: PlannedCourse[],
  mode: TheoryViewMode
): { allowed: boolean; reason?: string } {
  if (mode === "all") return { allowed: true };

  for (const c of courses) {
    const affinity = getCourseTheoryAffinity(c.slot);
    if (mode === "morning" && (affinity === "evening" || affinity === "both")) {
      return {
        allowed: false,
        reason: `${c.courseCode} (${c.slot}) uses evening theory / morning lab slots`,
      };
    }
    if (mode === "evening" && (affinity === "morning" || affinity === "both")) {
      return {
        allowed: false,
        reason: `${c.courseCode} (${c.slot}) uses morning theory / afternoon lab slots`,
      };
    }
  }

  return { allowed: true };
}

export interface SlotClashDetail {
  course: PlannedCourse;
  clashingSlots: string[];
}

export function detectCourseClash(
  candidateSlot: string,
  existingCourses: PlannedCourse[],
  excludeCourseId?: string | null
): SlotClashDetail | null {
  const candidatePieces = parseSlotList(candidateSlot);
  if (candidatePieces.length === 0) return null;

  for (const existing of existingCourses) {
    if (excludeCourseId && existing.id === excludeCourseId) continue;
    if (!checkSlotClash(candidateSlot, existing.slot)) continue;

    const existingSessions = parseSlotList(existing.slot).flatMap((p) => getSlotSessions(p));
    const clashingSlots = candidatePieces.filter((piece) => {
      const pieceSessions = getSlotSessions(piece);
      return pieceSessions.some((ps) =>
        existingSessions.some((es) => doTwoSessionsClash(ps, es))
      );
    });

    return {
      course: existing,
      clashingSlots: clashingSlots.length > 0 ? clashingSlots : candidatePieces,
    };
  }

  return null;
}

/**
 * Returns the canonical slot family for filtering (e.g. "A1" -> "A", "TA1" -> "A", "L12" -> "LAB").
 */
export function getSlotFilterFamily(slotCode: string): string {
  const s = slotCode.trim().toUpperCase();
  if (/^L\d+$/.test(s)) return "LAB";
  if (/^T[A-G]{2}[12]$/.test(s)) return s.slice(0, 3); // TAA, TBB, TCC, TDD
  if (/^T[A-G][12]$/.test(s)) return s.slice(1, 2); // TA1 -> A
  if (/^[A-G][12]$/.test(s)) return s.slice(0, 1); // A1 -> A
  return s;
}

/**
 * Auto-pair a clicked slot into its standard 3-cr, 4-cr, or 2-hour lab combo.
 */
export function getAutoPairedSlot(
  rawSlot: string,
  mode: "theory" | "lab",
  theoryCredits: 3 | 4 = 3
): string | null {
  const s = rawSlot.trim().toUpperCase();
  if (!s) return null;

  if (mode === "lab") {
    const match = /^L(\d+)$/.exec(s);
    if (!match) return null;
    const num = parseInt(match[1], 10);
    if (num < 1 || num > 60) return null;
    const partner = num % 2 === 1 ? num + 1 : num - 1;
    const low = Math.min(num, partner);
    const high = Math.max(num, partner);
    return `L${low}+L${high}`;
  }

  // Handle single/double/triple theory slots
  let baseLetter = "";
  let suffix = "";
  const direct = /^([A-G])([12])$/.exec(s);
  const tSingle = /^T([A-G])([12])$/.exec(s);
  const tDouble = /^T([A-G])\1([12])$/.exec(s);

  if (direct) {
    baseLetter = direct[1];
    suffix = direct[2];
  } else if (tSingle) {
    baseLetter = tSingle[1];
    suffix = tSingle[2];
  } else if (tDouble) {
    baseLetter = tDouble[1];
    suffix = tDouble[2];
  } else {
    return null;
  }

  const main = `${baseLetter}${suffix}`;
  const tut = `T${baseLetter}${suffix}`;
  const extra = `T${baseLetter}${baseLetter}${suffix}`;

  if (theoryCredits === 4) {
    // Only return a 4-credit combo when the extra slot actually exists in VIT's matrix
    if (!MASTER_THEORY_SLOTS[extra]) return null;
    return `${main}+${tut}+${extra}`;
  }

  const parts = [main];
  if (MASTER_THEORY_SLOTS[tut]) parts.push(tut);
  return parts.join("+");
}

/**
 * URL-safe base64 encoding for static GitHub Pages share links.
 */
function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + "=".repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeSharedTimetables(timetables: PlannerTimetable[]): string {
  const payload = {
    v: 1,
    b: "24MIS",
    t: timetables.map((tt) => ({
      n: tt.name.slice(0, 40),
      m: tt.viewMode,
      c: tt.courses.map((c) => [
        c.courseCode,
        c.courseTitle,
        c.categoryShort,
        c.courseType,
        c.slot,
        c.faculty,
        c.venue,
        Number(c.credits) || 0,
      ]),
    })),
  };
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  return bytesToBase64Url(bytes);
}

const CAT_FULL_MAP: Record<string, PlannedCourse["category"]> = {
  FC: "Foundation Core",
  DLES: "Discipline-linked Engineering Sciences",
  DC: "Discipline Core",
  DE: "Discipline Elective",
  Other: "Other",
};

export function decodeSharedTimetables(encoded: string): PlannerTimetable[] | null {
  try {
    if (!encoded || encoded.length > 24000) return null;
    const bytes = base64UrlToBytes(encoded);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json);
    if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.t)) return null;

    const result: PlannerTimetable[] = [];
    for (const item of parsed.t) {
      if (!item || !Array.isArray(item.c)) continue;
      const viewMode: TheoryViewMode =
        item.m === "morning" || item.m === "evening" || item.m === "all" ? item.m : "all";
      const courses: PlannedCourse[] = item.c
        .filter((row: unknown) => Array.isArray(row) && row.length >= 8)
        .map((row: unknown[], idx: number) => {
          const catShort =
            row[2] === "FC" ||
            row[2] === "DLES" ||
            row[2] === "DC" ||
            row[2] === "DE" ||
            row[2] === "Other"
              ? row[2]
              : "Other";
          const courseType =
            row[3] === "Theory" ||
            row[3] === "Lab" ||
            row[3] === "Embedded" ||
            row[3] === "Soft Skill" ||
            row[3] === "Project" ||
            row[3] === "Basket"
              ? row[3]
              : "Theory";
          return {
            id: `shared-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
            courseCode: String(row[0] || "").slice(0, 20),
            courseTitle: String(row[1] || "").slice(0, 120),
            category: CAT_FULL_MAP[catShort] || "Other",
            categoryShort: catShort,
            courseType,
            slot: String(row[4] || "").slice(0, 40),
            faculty: String(row[5] || "Faculty").slice(0, 80),
            venue: String(row[6] || "TBD").slice(0, 30),
            credits: Number(row[7]) || 0,
          };
        });

      result.push(
        createTimetable(
          String(item.n || `Shared ${result.length + 1}`).slice(0, 40),
          courses,
          viewMode
        )
      );
    }

    return result.length > 0 ? result : null;
  } catch {
    return null;
  }
}

export function buildShareUrl(timetables: PlannerTimetable[]): string {
  const encoded = encodeSharedTimetables(timetables);
  const { origin, pathname } = window.location;
  return `${origin}${pathname}#/planner?share=${encoded}`;
}
