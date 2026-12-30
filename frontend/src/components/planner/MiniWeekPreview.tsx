import { useMemo } from "react";
import {
  WEEK_DAYS,
  MORNING_SLOT_CELLS,
  EVENING_SLOT_CELLS,
  type PlannedCourse,
  type TheoryViewMode,
  getAutoPairedSlot,
  detectCourseClash,
} from "@/lib/plannerStorage";
import { parseSlotList, MASTER_THEORY_SLOTS } from "@/lib/slotMapping";
import { cn } from "@/lib/utils";

const MINI_PALETTE = [
  "bg-blue-500 dark:bg-blue-500",
  "bg-emerald-500 dark:bg-emerald-500",
  "bg-amber-500 dark:bg-amber-500",
  "bg-purple-500 dark:bg-purple-500",
  "bg-rose-500 dark:bg-rose-500",
  "bg-indigo-500 dark:bg-indigo-500",
  "bg-teal-500 dark:bg-teal-500",
  "bg-orange-500 dark:bg-orange-500",
];

function getCourseSolidColor(courseCode: string) {
  let hash = 0;
  for (let i = 0; i < courseCode.length; i++) {
    hash = (hash << 5) - hash + courseCode.charCodeAt(i);
    hash |= 0;
  }
  return MINI_PALETTE[Math.abs(hash) % MINI_PALETTE.length];
}

interface MiniWeekPreviewProps {
  courses: PlannedCourse[];
  viewMode?: TheoryViewMode;
  previewSlots?: string;
  compact?: boolean;
  className?: string;
}

/**
 * Compact 5-day color-coded week matrix used inside:
 * - Large timetable preview cards
 * - Sticky mini-week bar when scrolled below the main timetable
 * - Faculty offering / modal live slot preview
 */
export const MiniWeekPreview = ({
  courses,
  viewMode = "all",
  previewSlots = "",
  compact = false,
  className,
}: MiniWeekPreviewProps) => {
  const slotToCourse = useMemo(() => {
    const map = new Map<string, PlannedCourse>();
    courses.forEach((c) => {
      parseSlotList(c.slot).forEach((s) => map.set(s.toUpperCase(), c));
    });
    return map;
  }, [courses]);

  const previewSet = useMemo(() => {
    return new Set(parseSlotList(previewSlots).map((s) => s.toUpperCase()));
  }, [previewSlots]);

  return (
    <div className={cn("w-full select-none", className)}>
      <div className="space-y-0.5">
        {WEEK_DAYS.map((day) => {
          const morning = MORNING_SLOT_CELLS[day];
          const evening = EVENING_SLOT_CELLS[day];

          const cols = [
            ...morning.map((cell, idx) => ({
              key: `m-${idx}`,
              primary: viewMode === "evening" ? cell.lab : cell.theory,
              secondary: viewMode === "all" ? cell.lab : "",
              fallback: cell.lab,
            })),
            ...evening.map((cell, idx) => ({
              key: `e-${idx}`,
              primary: viewMode === "morning" ? cell.lab : cell.theory,
              secondary: viewMode === "all" ? cell.lab : "",
              fallback: cell.lab,
            })),
          ];

          return (
            <div key={day} className="flex items-center gap-1">
              <span
                className={cn(
                  "font-mono font-bold text-slate-400 dark:text-slate-500 shrink-0",
                  compact ? "text-[8px] w-5" : "text-[9px] w-7"
                )}
              >
                {day.slice(0, 3).toUpperCase()}
              </span>
              <div className="grid grid-cols-12 gap-[2px] flex-1">
                {cols.map((col, idx) => {
                  const pKey = col.primary && col.primary !== "Extramural" ? col.primary.toUpperCase() : "";
                  const sKey = col.secondary ? col.secondary.toUpperCase() : "";
                  const fKey = col.fallback ? col.fallback.toUpperCase() : "";

                  const occupied =
                    (pKey && slotToCourse.get(pKey)) ||
                    (sKey && slotToCourse.get(sKey)) ||
                    (viewMode === "all" && fKey && slotToCourse.get(fKey)) ||
                    null;

                  const isPreview =
                    (pKey && previewSet.has(pKey)) ||
                    (sKey && previewSet.has(sKey)) ||
                    (viewMode === "all" && fKey && previewSet.has(fKey));

                  const isLunchGap = idx === 6;

                  return (
                    <div
                      key={col.key}
                      title={
                        isPreview
                          ? `Preview: ${pKey || sKey || fKey}`
                          : occupied
                          ? `${occupied.courseCode} (${pKey || sKey || fKey})`
                          : pKey || sKey || fKey || "Free"
                      }
                      className={cn(
                        "rounded-[2px] transition-colors",
                        compact ? "h-2" : "h-3",
                        isLunchGap && "ml-1",
                        isPreview
                          ? "bg-[#2455a3] ring-1 ring-blue-300 dark:ring-blue-400"
                          : occupied
                          ? getCourseSolidColor(occupied.courseCode)
                          : "bg-slate-200/80 dark:bg-slate-800/90"
                      )}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface VisualSlotPickerProps {
  selectedSlot: string;
  existingCourses: PlannedCourse[];
  editingCourseId?: string | null;
  pickMode: "theory" | "lab";
  onPickModeChange: (mode: "theory" | "lab") => void;
  theoryCredits: 3 | 4;
  onTheoryCreditsChange: (cr: 3 | 4) => void;
  onSelectSlot: (slot: string) => void;
  viewMode: TheoryViewMode;
}

/**
 * Interactive visual slot picker inside the Course Assignment modal.
 * Highlights the currently selected combo in royal blue, greys out occupied/clashing
 * slots and slots that don't support the chosen 4-credit theory family.
 */
export const VisualSlotPicker = ({
  selectedSlot,
  existingCourses,
  editingCourseId,
  pickMode,
  onPickModeChange,
  theoryCredits,
  onTheoryCreditsChange,
  onSelectSlot,
  viewMode,
}: VisualSlotPickerProps) => {
  const selectedTokens = useMemo(
    () => new Set(parseSlotList(selectedSlot).map((s) => s.toUpperCase())),
    [selectedSlot]
  );

  const occupiedMap = useMemo(() => {
    const map = new Map<string, PlannedCourse>();
    existingCourses.forEach((c) => {
      if (editingCourseId && c.id === editingCourseId) return;
      parseSlotList(c.slot).forEach((s) => map.set(s.toUpperCase(), c));
    });
    return map;
  }, [existingCourses, editingCourseId]);

  const handleCellSelect = (rawSlot: string) => {
    if (!rawSlot || rawSlot === "Extramural") return;
    const paired = getAutoPairedSlot(rawSlot, pickMode, theoryCredits);
    if (!paired) return;
    onSelectSlot(paired);
  };

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-2.5">
      {/* Controls bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Pick on table:
          </span>
          <div className="inline-flex rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
            <button
              type="button"
              onClick={() => onPickModeChange("theory")}
              className={cn(
                "px-2 py-0.5 text-[10px] font-bold rounded transition-colors",
                pickMode === "theory"
                  ? "bg-[#2455a3] text-white"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              )}
            >
              Theory
            </button>
            <button
              type="button"
              onClick={() => onPickModeChange("lab")}
              className={cn(
                "px-2 py-0.5 text-[10px] font-bold rounded transition-colors",
                pickMode === "lab"
                  ? "bg-[#2455a3] text-white"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              )}
            >
              Lab
            </button>
          </div>
        </div>

        {pickMode === "theory" && (
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
              Auto-pair:
            </span>
            <div className="inline-flex rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
              <button
                type="button"
                onClick={() => onTheoryCreditsChange(3)}
                className={cn(
                  "px-2 py-0.5 text-[10px] font-bold rounded transition-colors",
                  theoryCredits === 3
                    ? "bg-emerald-600 text-white"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                )}
              >
                3 cr
              </button>
              <button
                type="button"
                onClick={() => onTheoryCreditsChange(4)}
                className={cn(
                  "px-2 py-0.5 text-[10px] font-bold rounded transition-colors",
                  theoryCredits === 4
                    ? "bg-emerald-600 text-white"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                )}
              >
                4 cr
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Mini clickable week grid */}
      <div className="overflow-x-auto">
        <div className="min-w-[540px] space-y-1">
          {WEEK_DAYS.map((day) => {
            const morning = MORNING_SLOT_CELLS[day];
            const evening = EVENING_SLOT_CELLS[day];
            const rowCells = [...morning, ...evening];

            return (
              <div key={day} className="flex items-center gap-1">
                <span className="w-8 shrink-0 text-[9px] font-bold text-slate-500 dark:text-slate-400 font-mono">
                  {day.slice(0, 3).toUpperCase()}
                </span>
                <div className="grid grid-cols-12 gap-1 flex-1">
                  {rowCells.map((cell, idx) => {
                    const isMorningHalf = idx < 6;
                    const label = pickMode === "lab" ? cell.lab : cell.theory;
                    const upper = label ? label.toUpperCase() : "";
                    const isValidSlot = Boolean(upper && upper !== "EXTRAMURAL");

                    // Respect active timetable's theory view mode hint (still allow in "all")
                    const hiddenByMode =
                      viewMode === "morning"
                        ? pickMode === "theory"
                          ? !isMorningHalf
                          : isMorningHalf
                        : viewMode === "evening"
                        ? pickMode === "theory"
                          ? isMorningHalf
                          : !isMorningHalf
                        : false;

                    const pairedCombo = isValidSlot
                      ? getAutoPairedSlot(upper, pickMode, theoryCredits)
                      : null;

                    const is4CrUnsupported =
                      isValidSlot &&
                      pickMode === "theory" &&
                      theoryCredits === 4 &&
                      !pairedCombo;

                    const clash = pairedCombo
                      ? detectCourseClash(pairedCombo, existingCourses, editingCourseId)
                      : null;

                    const occupiedHere = isValidSlot ? occupiedMap.get(upper) : undefined;
                    const isSelected = isValidSlot && selectedTokens.has(upper);

                    const disabled =
                      !isValidSlot ||
                      hiddenByMode ||
                      is4CrUnsupported ||
                      Boolean(clash) ||
                      Boolean(occupiedHere);

                    const titleText = !isValidSlot
                      ? "No slot"
                      : hiddenByMode
                      ? `Hidden in ${viewMode} theory mode`
                      : occupiedHere
                      ? `Taken by ${occupiedHere.courseCode}`
                      : clash
                      ? `Clashes with ${clash.course.courseCode} (${clash.clashingSlots.join(", ")})`
                      : is4CrUnsupported
                      ? `No 4-credit combo available for ${upper}`
                      : pairedCombo
                      ? `Select ${pairedCombo}`
                      : upper;

                    // Keep morning/evening visual separation
                    const isValidInMatrix =
                      !isValidSlot || pickMode === "lab" || Boolean(MASTER_THEORY_SLOTS[upper]);

                    return (
                      <button
                        key={`${day}-${idx}`}
                        type="button"
                        disabled={disabled || !isValidInMatrix}
                        onClick={() => handleCellSelect(upper)}
                        title={titleText}
                        className={cn(
                          "h-7 rounded text-[9px] font-mono font-bold transition-all border truncate px-0.5",
                          idx === 6 && "ml-1.5",
                          isSelected
                            ? "bg-[#2455a3] text-white border-[#1b4b8a] ring-1 ring-blue-300 shadow-sm"
                            : occupiedHere
                            ? "bg-rose-100/80 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800 cursor-not-allowed"
                            : disabled || !isValidInMatrix
                            ? "bg-slate-100/80 dark:bg-slate-900/50 text-slate-300 dark:text-slate-600 border-slate-200 dark:border-slate-800 cursor-not-allowed"
                            : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:border-[#2455a3] hover:text-[#2455a3]"
                        )}
                      >
                        {isValidSlot ? (occupiedHere ? "×" : upper) : "·"}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#2455a3] inline-block" /> Selected
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-rose-200 dark:bg-rose-900 border border-rose-400 inline-block" /> Occupied
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-slate-200 dark:bg-slate-800 inline-block" /> Unavailable / Clash
          </span>
        </div>
        {pickMode === "theory" && theoryCredits === 4 && (
          <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">
            Only slots with valid 4-cr combos (e.g. A1+TA1+TAA1, C1+TC1+TCC1) are enabled
          </span>
        )}
      </div>
    </div>
  );
};
