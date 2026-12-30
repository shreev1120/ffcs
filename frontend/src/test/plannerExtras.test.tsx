import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  LEGACY_STORAGE_KEY,
  createTimetable,
  loadPlannerWorkspace,
  getCourseTheoryAffinity,
  isViewModeAllowed,
  detectCourseClash,
  getAutoPairedSlot,
  getSlotFilterFamily,
  encodeSharedTimetables,
  decodeSharedTimetables,
  type PlannedCourse,
} from "@/lib/plannerStorage";
import { SharedImportBanner } from "@/components/planner/SharedImportBanner";

const sampleMorningCourse: PlannedCourse = {
  id: "c1",
  courseCode: "ISWE206L",
  courseTitle: "Web Technologies",
  category: "Discipline Core",
  categoryShort: "DC",
  courseType: "Theory",
  slot: "A1+TA1",
  faculty: "Dr. Arunkumar A",
  venue: "SJT-201",
  credits: 3,
};

const sampleEveningCourse: PlannedCourse = {
  id: "c2",
  courseCode: "ISWE204L",
  courseTitle: "Operating Systems",
  category: "Discipline Core",
  categoryShort: "DC",
  courseType: "Theory",
  slot: "B2+TB2",
  faculty: "Dr. Priya S",
  venue: "TT-412",
  credits: 3,
};

describe("Planner Extras Utilities", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("migrates legacy single-timetable storage seamlessly", () => {
    localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify([sampleMorningCourse]));
    const ws = loadPlannerWorkspace();
    expect(ws.timetables).toHaveLength(1);
    expect(ws.timetables[0].name).toBe("Timetable 1");
    expect(ws.timetables[0].courses).toHaveLength(1);
    expect(ws.timetables[0].courses[0].courseCode).toBe("ISWE206L");
  });

  it("detects theory/lab mode affinity and blocks incompatible modes", () => {
    expect(getCourseTheoryAffinity("A1+TA1")).toBe("morning");
    expect(getCourseTheoryAffinity("L37+L38")).toBe("morning"); // afternoon lab pairs with morning theory
    expect(getCourseTheoryAffinity("B2+TB2")).toBe("evening");
    expect(getCourseTheoryAffinity("L1+L2")).toBe("evening"); // morning lab pairs with evening theory

    expect(isViewModeAllowed([sampleMorningCourse], "morning").allowed).toBe(true);
    expect(isViewModeAllowed([sampleMorningCourse], "evening").allowed).toBe(false);
    expect(isViewModeAllowed([sampleEveningCourse], "morning").allowed).toBe(false);
    expect(isViewModeAllowed([sampleMorningCourse, sampleEveningCourse], "all").allowed).toBe(true);
  });

  it("reports exact clashing slot names", () => {
    const clash = detectCourseClash("A1+TA1", [sampleMorningCourse]);
    expect(clash).not.toBeNull();
    expect(clash?.course.courseCode).toBe("ISWE206L");
    expect(clash?.clashingSlots).toEqual(["A1", "TA1"]);

    expect(detectCourseClash("B1+TB1", [sampleMorningCourse])).toBeNull();
    expect(detectCourseClash("A1+TA1", [sampleMorningCourse], "c1")).toBeNull();
  });

  it("auto-pairs 3-cr, 4-cr theory and 2-hr lab slots accurately", () => {
    expect(getAutoPairedSlot("A1", "theory", 3)).toBe("A1+TA1");
    expect(getAutoPairedSlot("C1", "theory", 4)).toBe("C1+TC1+TCC1");
    expect(getAutoPairedSlot("B1", "theory", 4)).toBeNull(); // no TBB1 in morning matrix
    expect(getAutoPairedSlot("B2", "theory", 4)).toBe("B2+TB2+TBB2");
    expect(getAutoPairedSlot("L38", "lab")).toBe("L37+L38");
  });

  it("maps slots to canonical filter families", () => {
    expect(getSlotFilterFamily("A1")).toBe("A");
    expect(getSlotFilterFamily("TA2")).toBe("A");
    expect(getSlotFilterFamily("TCC1")).toBe("TCC");
    expect(getSlotFilterFamily("L19")).toBe("LAB");
  });

  it("round-trips shared timetables through URL-safe encoding", () => {
    const tt = createTimetable("Plan A", [sampleMorningCourse], "morning");
    const encoded = encodeSharedTimetables([tt]);
    const decoded = decodeSharedTimetables(encoded);

    expect(decoded).not.toBeNull();
    expect(decoded).toHaveLength(1);
    expect(decoded![0].name).toBe("Plan A");
    expect(decoded![0].viewMode).toBe("morning");
    expect(decoded![0].courses[0].courseCode).toBe("ISWE206L");
    expect(decoded![0].courses[0].slot).toBe("A1+TA1");
  });

  it("renders SharedImportBanner and triggers import/dismiss callbacks", () => {
    const tt = createTimetable("Shared Plan", [sampleMorningCourse], "morning");
    let imported = false;
    let dismissed = false;

    render(
      <SharedImportBanner
        sharedTimetables={[tt]}
        onImport={() => {
          imported = true;
        }}
        onDismiss={() => {
          dismissed = true;
        }}
      />
    );

    expect(screen.getByText(/Shared Plan/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Import to my planner/i }));
    expect(imported).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /Dismiss shared timetable banner/i }));
    expect(dismissed).toBe(true);
  });
});
