import { useState, useEffect, useMemo, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import SEO from "@/components/common/SEO";
import { useToast } from "@/hooks/use-toast";
import html2canvas from "html2canvas";
import {
  CalendarDays,
  Plus,
  Trash2,
  Edit2,
  Download,
  RotateCcw,
  AlertTriangle,
  AlertCircle,
  Award,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Copy,
  LayoutGrid,
  ListFilter,
  ArrowUp,
  CheckCircle2,
  Eye,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { CURRICULUM_COURSES, type CurriculumCourse } from "@/data/curriculumCourses";
import {
  parseSlotList,
  COMMON_THEORY_SLOTS,
  COMMON_LAB_SLOTS,
} from "@/lib/slotMapping";
import {
  WEEK_DAYS,
  MORNING_SLOT_CELLS,
  EVENING_SLOT_CELLS,
  MAX_PLANNER_CREDITS,
  type WeekDay,
  type TheoryViewMode,
  type PlannedCourse,
  type PlannerTimetable,
  type PlannerWorkspaceState,
  createTimetable,
  loadPlannerWorkspace,
  savePlannerWorkspace,
  getTotalCredits,
  isViewModeAllowed,
  detectCourseClash,
  getSlotFilterFamily,
  getAutoPairedSlot,
  decodeSharedTimetables,
  getCourseTheoryAffinity,
} from "@/lib/plannerStorage";
import {
  MiniWeekPreview,
  VisualSlotPicker,
} from "@/components/planner/MiniWeekPreview";
import { ShareTimetablesPopover } from "@/components/planner/ShareTimetablesPopover";
import { SharedImportBanner } from "@/components/planner/SharedImportBanner";
import type { ParsedCourse } from "@/lib/clientExcelParser";
import { cn } from "@/lib/utils";

export type { PlannedCourse };

const THEORY_HOURS = [
  "08:00 AM - 08:50 AM",
  "08:55 AM - 09:45 AM",
  "09:50 AM - 10:40 AM",
  "10:45 AM - 11:35 AM",
  "11:40 AM - 12:30 PM",
  "-",
  "02:00 PM - 02:50 PM",
  "02:55 PM - 03:45 PM",
  "03:50 PM - 04:40 PM",
  "04:45 PM - 05:35 PM",
  "05:40 PM - 06:30 PM",
  "-",
];

const LAB_HOURS = [
  "08:00 AM - 08:50 AM",
  "08:50 AM - 09:40 AM",
  "09:50 AM - 10:40 AM",
  "10:40 AM - 11:30 AM",
  "11:40 AM - 12:30 PM",
  "12:30 PM - 01:20 PM",
  "02:00 PM - 02:50 PM",
  "02:50 PM - 03:40 PM",
  "03:50 PM - 04:40 PM",
  "04:40 PM - 05:30 PM",
  "05:40 PM - 06:30 PM",
  "06:30 PM - 07:20 PM",
];

const COURSE_COLOR_SCHEMES = [
  {
    bg: "bg-blue-100 dark:bg-blue-950/80 border-blue-400 text-blue-950 dark:text-blue-100",
    badge: "bg-blue-600 text-white",
  },
  {
    bg: "bg-emerald-100 dark:bg-emerald-950/80 border-emerald-400 text-emerald-950 dark:text-emerald-100",
    badge: "bg-emerald-600 text-white",
  },
  {
    bg: "bg-amber-100 dark:bg-amber-950/80 border-amber-400 text-amber-950 dark:text-amber-100",
    badge: "bg-amber-600 text-white",
  },
  {
    bg: "bg-purple-100 dark:bg-purple-950/80 border-purple-400 text-purple-950 dark:text-purple-100",
    badge: "bg-purple-600 text-white",
  },
  {
    bg: "bg-rose-100 dark:bg-rose-950/80 border-rose-400 text-rose-950 dark:text-rose-100",
    badge: "bg-rose-600 text-white",
  },
  {
    bg: "bg-indigo-100 dark:bg-indigo-950/80 border-indigo-400 text-indigo-950 dark:text-indigo-100",
    badge: "bg-indigo-600 text-white",
  },
  {
    bg: "bg-teal-100 dark:bg-teal-950/80 border-teal-400 text-teal-950 dark:text-teal-100",
    badge: "bg-teal-600 text-white",
  },
  {
    bg: "bg-orange-100 dark:bg-orange-950/80 border-orange-400 text-orange-950 dark:text-orange-100",
    badge: "bg-orange-600 text-white",
  },
];

function getCourseColor(courseCode: string) {
  let hash = 0;
  for (let i = 0; i < courseCode.length; i++) {
    hash = (hash << 5) - hash + courseCode.charCodeAt(i);
    hash |= 0;
  }
  return COURSE_COLOR_SCHEMES[Math.abs(hash) % COURSE_COLOR_SCHEMES.length];
}

const SLOT_FILTER_OPTIONS = [
  { value: "ALL", label: "Any slot" },
  { value: "A", label: "A slot" },
  { value: "B", label: "B slot" },
  { value: "C", label: "C slot" },
  { value: "D", label: "D slot" },
  { value: "E", label: "E slot" },
  { value: "F", label: "F slot" },
  { value: "G", label: "G slot" },
  { value: "TAA", label: "TAA slot" },
  { value: "TBB", label: "TBB slot" },
  { value: "TCC", label: "TCC slot" },
  { value: "TDD", label: "TDD slot" },
  { value: "LAB", label: "Lab only" },
];

type CourseTypeFilter = "all" | "with_lab" | "theory_only";

const Planner = () => {
  const { toast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const tableRef = useRef<HTMLDivElement>(null);
  const gridAnchorRef = useRef<HTMLDivElement>(null);
  const coursesSectionRef = useRef<HTMLDivElement>(null);

  // Multi-timetable workspace state (migrates legacy single timetable automatically)
  const [workspace, setWorkspace] = useState<PlannerWorkspaceState>(() =>
    loadPlannerWorkspace()
  );
  const [showLargePreviews, setShowLargePreviews] = useState(false);
  const [showStickyMiniWeek, setShowStickyMiniWeek] = useState(false);
  const [sharedToImport, setSharedToImport] = useState<PlannerTimetable[]>([]);

  // Uploaded Excel offerings from sessionStorage (optional enhancement for faculty picker!)
  const uploadedOfferings = useMemo<ParsedCourse[]>(() => {
    try {
      const cached = sessionStorage.getItem("vtop_ffcs_uploaded_courses");
      if (cached) {
        const parsed = JSON.parse(cached);
        return Array.isArray(parsed) ? parsed : [];
      }
    } catch {
      // ignore
    }
    return [];
  }, []);

  const offeringsByCourseCode = useMemo(() => {
    const map = new Map<string, ParsedCourse[]>();
    uploadedOfferings.forEach((off) => {
      const key = (off.courseCode || "").trim().toUpperCase();
      if (!key) return;
      const list = map.get(key) || [];
      list.push(off);
      map.set(key, list);
    });
    return map;
  }, [uploadedOfferings]);

  // Detect shared timetables from URL query param (?share=...)
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const shareParam = params.get("share");
    if (!shareParam) return;
    const decoded = decodeSharedTimetables(shareParam);
    if (decoded && decoded.length > 0) {
      setSharedToImport(decoded);
    } else {
      toast({
        title: "Invalid share link",
        description: "Could not read timetable data from the share URL.",
        variant: "destructive",
      });
      navigate("/planner", { replace: true });
    }
  }, [location.search, navigate, toast]);

  // Persist workspace to localStorage
  useEffect(() => {
    savePlannerWorkspace(workspace);
  }, [workspace]);

  // Observe main timetable grid to reveal sticky mini-week bar when scrolled past it
  useEffect(() => {
    const el = gridAnchorRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowStickyMiniWeek(!entry.isIntersecting && entry.boundingClientRect.top < 0);
      },
      { threshold: 0.05, rootMargin: "-64px 0px 0px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Active timetable helpers
  const activeIndex = useMemo(() => {
    const idx = workspace.timetables.findIndex(
      (t) => t.id === workspace.activeTimetableId
    );
    return idx >= 0 ? idx : 0;
  }, [workspace]);

  const activeTimetable = workspace.timetables[activeIndex] || workspace.timetables[0];
  const courses = activeTimetable?.courses || [];
  const viewMode: TheoryViewMode = activeTimetable?.viewMode || "all";

  const updateActiveTimetable = (
    updater: (tt: PlannerTimetable) => PlannerTimetable
  ) => {
    setWorkspace((prev) => ({
      ...prev,
      timetables: prev.timetables.map((tt) =>
        tt.id === prev.activeTimetableId
          ? { ...updater(tt), updatedAt: Date.now() }
          : tt
      ),
    }));
  };

  const setCoursesForActive = (
    updater: (prev: PlannedCourse[]) => PlannedCourse[]
  ) => {
    updateActiveTimetable((tt) => ({ ...tt, courses: updater(tt.courses) }));
  };

  // Multi-timetable management actions
  const emptyTimetableCount = useMemo(
    () => workspace.timetables.filter((t) => t.courses.length === 0).length,
    [workspace.timetables]
  );

  const handleCreateTimetable = () => {
    if (emptyTimetableCount >= 2) {
      toast({
        title: "Limit reached",
        description: "Add courses to one of your empty timetables before creating another.",
      });
      return;
    }
    const nextNum = workspace.timetables.length + 1;
    const newTt = createTimetable(`Timetable ${nextNum}`, [], viewMode);
    setWorkspace((prev) => ({
      activeTimetableId: newTt.id,
      timetables: [...prev.timetables, newTt],
    }));
    toast({ title: "New timetable created", description: `Switched to ${newTt.name}.` });
  };

  const handleDuplicateTimetable = () => {
    const copyName = `${activeTimetable.name} (Copy)`.slice(0, 40);
    const clonedCourses = activeTimetable.courses.map((c) => ({
      ...c,
      id: `planned-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    }));
    const dup = createTimetable(copyName, clonedCourses, activeTimetable.viewMode);
    setWorkspace((prev) => ({
      activeTimetableId: dup.id,
      timetables: [...prev.timetables, dup],
    }));
    toast({ title: "Timetable duplicated", description: `Created ${dup.name}.` });
  };

  const handleDeleteActiveTimetable = () => {
    if (workspace.timetables.length <= 1) return;
    const deletedName = activeTimetable.name;
    setWorkspace((prev) => {
      const remaining = prev.timetables.filter((t) => t.id !== prev.activeTimetableId);
      const nextIdx = Math.min(activeIndex, remaining.length - 1);
      return {
        activeTimetableId: remaining[nextIdx].id,
        timetables: remaining,
      };
    });
    toast({ title: "Timetable deleted", description: `Removed ${deletedName}.` });
  };

  const handleImportShared = () => {
    if (sharedToImport.length === 0) return;
    setWorkspace((prev) => ({
      activeTimetableId: sharedToImport[0].id,
      timetables: [...prev.timetables, ...sharedToImport],
    }));
    toast({
      title: "Shared timetables imported",
      description: `Added ${sharedToImport.length} timetable${sharedToImport.length === 1 ? "" : "s"} to your workspace.`,
    });
    setSharedToImport([]);
    navigate("/planner", { replace: true });
  };

  const handleDismissShared = () => {
    setSharedToImport([]);
    navigate("/planner", { replace: true });
  };

  // Theory time mode checks
  const morningAllowed = useMemo(() => isViewModeAllowed(courses, "morning"), [courses]);
  const eveningAllowed = useMemo(() => isViewModeAllowed(courses, "evening"), [courses]);

  const handleViewModeChange = (nextMode: TheoryViewMode) => {
    const check = isViewModeAllowed(courses, nextMode);
    if (!check.allowed) {
      toast({
        title: "Incompatible courses selected",
        description: check.reason || "Switch or remove conflicting courses first.",
        variant: "destructive",
      });
      return;
    }
    updateActiveTimetable((tt) => ({ ...tt, viewMode: nextMode }));
  };

  // Inline courses catalog filters
  const [catalogCategory, setCatalogCategory] = useState<"ALL" | "FC" | "DLES" | "DC" | "DE">("ALL");
  const [catalogType, setCatalogType] = useState<CourseTypeFilter>("all");
  const [catalogSlotFilter, setCatalogSlotFilter] = useState<string>("ALL");
  const [catalogSlotRawLabel, setCatalogSlotRawLabel] = useState<string>("");
  const [catalogSearch, setCatalogSearch] = useState<string>("");

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [selectedCurriculumCode, setSelectedCurriculumCode] = useState<string>("");
  const [customCode, setCustomCode] = useState<string>("");
  const [customTitle, setCustomTitle] = useState<string>("");
  const [customCategory, setCustomCategory] =
    useState<PlannedCourse["category"]>("Discipline Core");
  const [customType, setCustomType] = useState<PlannedCourse["courseType"]>("Theory");
  const [slot, setSlot] = useState<string>("");
  const [faculty, setFaculty] = useState<string>("");
  const [venue, setVenue] = useState<string>("");
  const [credits, setCredits] = useState<number>(3.0);
  const [pickMode, setPickMode] = useState<"theory" | "lab">("theory");
  const [theoryCredits, setTheoryCredits] = useState<3 | 4>(3);
  const [previewOfferingSlot, setPreviewOfferingSlot] = useState<string>("");
  const [categoryFilter, setCategoryFilter] = useState<"ALL" | "FC" | "DLES" | "DC" | "DE">("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [clearAllOpen, setClearAllOpen] = useState(false);
  const [deleteTtOpen, setDeleteTtOpen] = useState(false);

  // Total credits calculation
  const totalCredits = useMemo(() => getTotalCredits(courses), [courses]);
  const creditPercent = Math.min(100, (totalCredits / MAX_PLANNER_CREDITS) * 100);
  const isOverCreditLimit = totalCredits > MAX_PLANNER_CREDITS;
  const isIdealCreditRange = totalCredits >= 18 && totalCredits <= MAX_PLANNER_CREDITS;

  // Breakdown by category
  const categoryCredits = useMemo(() => {
    const acc: Record<string, number> = { FC: 0, DLES: 0, DC: 0, DE: 0, Other: 0 };
    courses.forEach((c) => {
      const cat = c.categoryShort || "Other";
      acc[cat] = (acc[cat] || 0) + (Number(c.credits) || 0);
    });
    return acc;
  }, [courses]);

  // Slot to course mapping lookup
  const slotToCourseMap = useMemo(() => {
    const map = new Map<string, PlannedCourse>();
    courses.forEach((c) => {
      parseSlotList(c.slot).forEach((p) => map.set(p.toUpperCase(), c));
    });
    return map;
  }, [courses]);

  // Active course map by uppercase code
  const courseByCodeMap = useMemo(() => {
    const map = new Map<string, PlannedCourse>();
    courses.forEach((c) => map.set(c.courseCode.toUpperCase(), c));
    return map;
  }, [courses]);

  // Filtered curriculum list for modal selection
  const filteredCurriculum = useMemo(() => {
    return CURRICULUM_COURSES.filter((c) => {
      const matchesCat = categoryFilter === "ALL" || c.categoryShort === categoryFilter;
      const matchesQuery =
        !searchQuery.trim() ||
        c.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.title.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCat && matchesQuery;
    });
  }, [categoryFilter, searchQuery]);

  // Filtered curriculum courses for inline catalog below the timetable
  const catalogCourses = useMemo(() => {
    return CURRICULUM_COURSES.filter((c) => {
      if (catalogCategory !== "ALL" && c.categoryShort !== catalogCategory) return false;
      if (catalogType === "with_lab" && c.courseType !== "Lab" && c.courseType !== "Embedded") {
        return false;
      }
      if (
        catalogType === "theory_only" &&
        (c.courseType === "Lab" || c.courseType === "Embedded")
      ) {
        return false;
      }
      if (catalogSearch.trim()) {
        const q = catalogSearch.toLowerCase();
        if (
          !c.code.toLowerCase().includes(q) &&
          !c.title.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      if (catalogSlotFilter !== "ALL") {
        // If user uploaded Excel offerings, match exact available slot families!
        const offerings = offeringsByCourseCode.get(c.code.toUpperCase());
        if (offerings && offerings.length > 0) {
          const matchesSlot = offerings.some((off) =>
            parseSlotList(off.slot).some(
              (tok) => getSlotFilterFamily(tok) === catalogSlotFilter
            )
          );
          if (!matchesSlot) return false;
        } else if (catalogSlotFilter === "LAB") {
          if (c.courseType !== "Lab" && c.courseType !== "Embedded") return false;
        }
      }
      return true;
    });
  }, [
    catalogCategory,
    catalogType,
    catalogSearch,
    catalogSlotFilter,
    offeringsByCourseCode,
  ]);

  // Clash check for modal slot input
  const clashDetail = useMemo(
    () => detectCourseClash(slot, courses, editingCourseId),
    [slot, courses, editingCourseId]
  );

  // Active Excel offerings for the selected course inside the modal
  const activeModalOfferings = useMemo(() => {
    const code = (
      selectedCurriculumCode && selectedCurriculumCode !== "CUSTOM"
        ? selectedCurriculumCode
        : customCode
    )
      .trim()
      .toUpperCase();
    if (!code) return [];
    return offeringsByCourseCode.get(code) || [];
  }, [selectedCurriculumCode, customCode, offeringsByCourseCode]);

  // Open modal directly from slot cell (used by direct button or empty cell helper)
  const openDirectSlotModal = (slotLabel: string, isLab: boolean) => {
    setEditingCourseId(null);
    const defaultSlot =
      getAutoPairedSlot(slotLabel, isLab ? "lab" : "theory", 3) ||
      slotLabel.toUpperCase();

    setSlot(defaultSlot);
    setPickMode(isLab ? "lab" : "theory");
    setTheoryCredits(3);
    setPreviewOfferingSlot("");
    setSelectedCurriculumCode("");
    setCustomCode("");
    setCustomTitle("");
    setFaculty("");
    setVenue("");
    setCredits(isLab ? 1.0 : 3.0);
    setCustomType(isLab ? "Lab" : "Theory");
    setIsModalOpen(true);
  };

  // Click empty cell -> filter inline Courses list by that slot family + offer quick assign
  const handleEmptyCellClick = (slotLabel: string, isLab: boolean) => {
    const family = getSlotFilterFamily(slotLabel);
    setCatalogSlotFilter(family);
    setCatalogSlotRawLabel(slotLabel.toUpperCase());
    toast({
      title: `Filtered to ${family === "LAB" ? "Lab" : `${family} slot`}`,
      description: `Showing courses for ${slotLabel.toUpperCase()}. Click "Assign directly" to add any course here.`,
    });
    if (coursesSectionRef.current) {
      coursesSectionRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  // Open modal for manual "Add Course"
  const handleAddNewCourse = () => {
    setEditingCourseId(null);
    setSelectedCurriculumCode("");
    setCustomCode("");
    setCustomTitle("");
    setSlot(
      catalogSlotRawLabel
        ? getAutoPairedSlot(
            catalogSlotRawLabel,
            catalogSlotRawLabel.startsWith("L") ? "lab" : "theory",
            3
          ) || catalogSlotRawLabel
        : viewMode === "evening"
        ? "A2+TA2"
        : "A1+TA1"
    );
    setPickMode(catalogSlotRawLabel.startsWith("L") ? "lab" : "theory");
    setTheoryCredits(3);
    setPreviewOfferingSlot("");
    setFaculty("");
    setVenue("");
    setCredits(3.0);
    setCustomType("Theory");
    setIsModalOpen(true);
  };

  // Open modal from clicking an inline catalog course card
  const handleCatalogCourseClick = (course: CurriculumCourse) => {
    const existing = courseByCodeMap.get(course.code.toUpperCase());
    if (existing) {
      handleEditCourse(existing);
      return;
    }

    setEditingCourseId(null);
    setSelectedCurriculumCode(course.code);
    setCustomCode(course.code);
    setCustomTitle(course.title);
    setCustomCategory(course.category);
    setCustomType(course.courseType);
    setCredits(course.credits);
    setPreviewOfferingSlot("");
    const isLab = course.courseType === "Lab";
    setPickMode(isLab ? "lab" : "theory");
    setTheoryCredits(course.credits >= 4 && !isLab ? 4 : 3);

    if (catalogSlotRawLabel) {
      const paired = getAutoPairedSlot(
        catalogSlotRawLabel,
        isLab ? "lab" : "theory",
        course.credits >= 4 && !isLab ? 4 : 3
      );
      setSlot(paired || catalogSlotRawLabel);
    } else if (isLab) {
      setSlot(viewMode === "evening" ? "L1+L2" : "L31+L32");
    } else {
      setSlot(viewMode === "evening" ? "A2+TA2" : "A1+TA1");
    }

    setFaculty("");
    setVenue("");
    setIsModalOpen(true);
  };

  // Edit existing course
  const handleEditCourse = (course: PlannedCourse) => {
    setEditingCourseId(course.id);
    const inCurriculum = CURRICULUM_COURSES.find((c) => c.code === course.courseCode);
    if (inCurriculum) {
      setSelectedCurriculumCode(inCurriculum.code);
    } else {
      setSelectedCurriculumCode("CUSTOM");
      setCustomCode(course.courseCode);
      setCustomTitle(course.courseTitle);
      setCustomCategory(course.category);
    }
    setSlot(course.slot);
    setFaculty(course.faculty);
    setVenue(course.venue);
    setCredits(course.credits);
    setCustomType(course.courseType);
    const isLab = course.courseType === "Lab" || course.slot.toUpperCase().startsWith("L");
    setPickMode(isLab ? "lab" : "theory");
    setTheoryCredits(course.credits >= 4 && !isLab ? 4 : 3);
    setPreviewOfferingSlot("");
    setIsModalOpen(true);
  };

  // Handle Curriculum dropdown change
  const handleCurriculumSelect = (code: string) => {
    setSelectedCurriculumCode(code);
    setPreviewOfferingSlot("");
    if (code === "CUSTOM") {
      setCustomCode("");
      setCustomTitle("");
      setCredits(3.0);
      return;
    }
    const found = CURRICULUM_COURSES.find((c) => c.code === code);
    if (found) {
      setCustomCode(found.code);
      setCustomTitle(found.title);
      setCustomCategory(found.category);
      setCustomType(found.courseType);
      setCredits(found.credits);
      const isLab = found.courseType === "Lab";
      setPickMode(isLab ? "lab" : "theory");
      setTheoryCredits(found.credits >= 4 && !isLab ? 4 : 3);

      if (isLab && !slot.toUpperCase().startsWith("L")) {
        setSlot(viewMode === "evening" ? "L1+L2" : "L31+L32");
      } else if (!isLab && slot.toUpperCase().startsWith("L")) {
        setSlot(viewMode === "evening" ? "A2+TA2" : "A1+TA1");
      }
    }
  };

  // Apply an Excel faculty offering directly
  const handleSelectOffering = (off: ParsedCourse) => {
    setSlot((off.slot || "").toUpperCase());
    setFaculty(off.faculty || "Faculty");
    setVenue(off.venue || "TBD");
    if (off.credits) setCredits(Number(off.credits));
    setPreviewOfferingSlot("");
  };

  // Save Course
  const handleSaveCourse = () => {
    if (!slot.trim()) {
      toast({
        title: "Slot Required",
        description: "Please specify or select a slot for this course.",
        variant: "destructive",
      });
      return;
    }

    let code = customCode.trim().toUpperCase();
    let title = customTitle.trim();
    let cat = customCategory;
    let catShort: PlannedCourse["categoryShort"] = "DC";
    let type = customType;

    if (selectedCurriculumCode && selectedCurriculumCode !== "CUSTOM") {
      const cur = CURRICULUM_COURSES.find((c) => c.code === selectedCurriculumCode);
      if (cur) {
        code = cur.code;
        title = cur.title;
        cat = cur.category;
        catShort = cur.categoryShort;
        type = cur.courseType;
      }
    } else {
      if (!code) {
        toast({
          title: "Course Code Required",
          description: "Please enter a valid course code.",
          variant: "destructive",
        });
        return;
      }
      if (cat === "Foundation Core") catShort = "FC";
      else if (cat === "Discipline-linked Engineering Sciences") catShort = "DLES";
      else if (cat === "Discipline Core") catShort = "DC";
      else if (cat === "Discipline Elective") catShort = "DE";
      else catShort = "Other";
    }

    if (clashDetail) {
      toast({
        title: "Slot Clash Detected",
        description: `${clashDetail.clashingSlots.join(", ")} taken by ${clashDetail.course.courseCode} (${clashDetail.course.slot}).`,
        variant: "destructive",
      });
      return;
    }

    const newCourse: PlannedCourse = {
      id:
        editingCourseId ||
        `planned-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      courseCode: code,
      courseTitle: title || code,
      category: cat,
      categoryShort: catShort,
      courseType: type,
      slot: slot.trim().toUpperCase(),
      faculty: faculty.trim() || "Faculty",
      venue: venue.trim() || "TBD",
      credits: Number(credits) || 3.0,
    };

    if (editingCourseId) {
      setCoursesForActive((prev) =>
        prev.map((c) => (c.id === editingCourseId ? newCourse : c))
      );
      toast({
        title: "Course Updated",
        description: `${newCourse.courseCode} updated in ${activeTimetable.name}.`,
      });
    } else {
      setCoursesForActive((prev) => [...prev, newCourse]);
      toast({
        title: "Course Added",
        description: `${newCourse.courseCode} (${newCourse.slot}) added to ${activeTimetable.name}.`,
      });
    }

    setIsModalOpen(false);
  };

  // Remove Course
  const handleDeleteCourse = (id: string) => {
    const toDelete = courses.find((c) => c.id === id);
    setCoursesForActive((prev) => prev.filter((c) => c.id !== id));
    toast({
      title: "Course Removed",
      description: `${toDelete?.courseCode || "Course"} cleared from ${activeTimetable.name}.`,
    });
  };

  // Download timetable as PNG
  const handleDownloadImage = async () => {
    if (!tableRef.current) return;
    try {
      const canvas = await html2canvas(tableRef.current, {
        scale: 2,
        backgroundColor: "#0f172a",
        useCORS: true,
      });
      const dataUrl = canvas.toDataURL("image/png");
      const link = document.createElement("a");
      link.download = `VIT_FFCS_${activeTimetable.name.replace(/\s+/g, "_")}_${Date.now()}.png`;
      link.href = dataUrl;
      link.style.display = "none";
      document.body.appendChild(link);
      link.click();
      setTimeout(() => {
        if (document.body.contains(link)) {
          document.body.removeChild(link);
        }
      }, 1500);
      toast({
        title: "Image Downloaded",
        description: "Timetable grid saved as high-res PNG.",
      });
    } catch {
      toast({
        title: "Export Failed",
        description: "Could not generate screenshot.",
        variant: "destructive",
      });
    }
  };

  // Render an individual slot cell based on active TheoryViewMode
  const renderCell = (
    day: WeekDay,
    theorySlot: string,
    labSlot: string,
    half: "morning" | "evening",
    keyIdx: number
  ) => {
    // Decide which slot(s) are visible in this column based on viewMode
    const showTheory =
      viewMode === "all" ||
      (viewMode === "morning" && half === "morning") ||
      (viewMode === "evening" && half === "evening");
    const showLab =
      viewMode === "all" ||
      (viewMode === "morning" && half === "evening") ||
      (viewMode === "evening" && half === "morning");

    const visibleTheory = showTheory ? theorySlot : "";
    const visibleLab = showLab ? labSlot : "";

    if (visibleTheory === "Extramural") {
      return (
        <td
          key={`cell-${day}-${half}-${keyIdx}`}
          className="border border-slate-300 dark:border-slate-800 p-1.5 text-center bg-slate-100/60 dark:bg-slate-900/40 text-[10px] font-bold text-slate-400"
        >
          Extramural
        </td>
      );
    }

    if (!visibleTheory && !visibleLab) {
      return (
        <td
          key={`cell-${day}-${half}-${keyIdx}`}
          className="border border-slate-300 dark:border-slate-800 p-1.5 text-center bg-slate-50 dark:bg-slate-950/20 text-[10px] text-slate-300 dark:text-slate-700"
        >
          —
        </td>
      );
    }

    const occupiedTheory = visibleTheory
      ? slotToCourseMap.get(visibleTheory.toUpperCase())
      : null;
    const occupiedLab = visibleLab
      ? slotToCourseMap.get(visibleLab.toUpperCase())
      : null;
    const occupied = occupiedTheory || occupiedLab;

    if (occupied) {
      const theme = getCourseColor(occupied.courseCode);
      const isLab = occupied === occupiedLab && !occupiedTheory;
      return (
        <td
          key={`cell-${day}-${half}-${keyIdx}`}
          onClick={() => handleEditCourse(occupied)}
          title={`Click to edit ${occupied.courseCode} (${occupied.slot})`}
          className={`border border-slate-300 dark:border-slate-800 p-1.5 cursor-pointer transition-all hover:scale-[1.02] shadow-sm ${theme.bg}`}
        >
          <div className="flex flex-col justify-between h-full min-h-[58px]">
            <div className="flex items-center justify-between gap-1">
              <span className={`text-[9px] font-black px-1 py-0.5 rounded ${theme.badge}`}>
                {isLab ? visibleLab : visibleTheory}
              </span>
              <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400 truncate max-w-[50px]">
                {occupied.venue || "-"}
              </span>
            </div>
            <div
              className="font-bold text-[11px] leading-tight mt-1 truncate"
              title={occupied.courseCode}
            >
              {occupied.courseCode}
            </div>
            <div
              className="text-[9px] text-slate-600 dark:text-slate-300 truncate"
              title={occupied.faculty}
            >
              {occupied.faculty}
            </div>
          </div>
        </td>
      );
    }

    const label = [visibleTheory, visibleLab].filter(Boolean).join(" / ");
    const targetSlot = visibleTheory || visibleLab;
    const isLabOnly = !visibleTheory && Boolean(visibleLab);
    const isFiltered =
      catalogSlotFilter !== "ALL" &&
      getSlotFilterFamily(targetSlot) === catalogSlotFilter;

    return (
      <td
        key={`cell-${day}-${half}-${keyIdx}`}
        onClick={() => handleEmptyCellClick(targetSlot, isLabOnly)}
        title={`Filter courses in ${label} (click again below to assign directly)`}
        className={cn(
          "border border-slate-300 dark:border-slate-800 p-1.5 cursor-pointer transition-colors text-center group",
          isFiltered
            ? "bg-blue-100/80 dark:bg-blue-950/60 ring-1 ring-inset ring-[#2455a3]"
            : "bg-white dark:bg-slate-900 hover:bg-blue-50/80 dark:hover:bg-blue-950/40"
        )}
      >
        <div className="flex flex-col items-center justify-center min-h-[58px] gap-0.5">
          <span
            className={cn(
              "text-[11px] font-bold",
              isFiltered
                ? "text-[#2455a3] dark:text-blue-300"
                : "text-slate-700 dark:text-slate-300 group-hover:text-[#2455a3] dark:group-hover:text-blue-400"
            )}
          >
            {label}
          </span>
          <span className="text-[9px] text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity">
            Filter slot
          </span>
        </div>
      </td>
    );
  };

  return (
    <DashboardLayout>
      <SEO
        title="Interactive FFCS Slot Planner"
        description="Build, compare, and share clash-free VIT FFCS timetables with live slot filtering, credit tracking, and visual slot picking."
      />

      {/* Sticky Mini-Week Bar when scrolled below the main timetable grid */}
      {showStickyMiniWeek && (
        <div className="sticky top-[57px] z-30 -mx-1 mb-3 px-4 py-2 bg-white/95 dark:bg-slate-900/95 backdrop-blur border border-slate-300 dark:border-slate-700 rounded-md shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="shrink-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#2455a3] dark:text-blue-400">
                {activeTimetable.name}
              </div>
              <div className="text-xs font-extrabold tabular-nums text-slate-900 dark:text-slate-100">
                {totalCredits.toFixed(1)} / {MAX_PLANNER_CREDITS} cr
              </div>
            </div>
            <div className="hidden md:block w-64">
              <MiniWeekPreview
                courses={courses}
                viewMode={viewMode}
                compact
              />
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              gridAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
            }
            className="h-7 text-xs border-slate-300 dark:border-slate-700 gap-1.5 shrink-0"
          >
            <ArrowUp className="w-3.5 h-3.5" />
            <span>Back to full timetable</span>
          </Button>
        </div>
      )}

      {/* Shared timetable import banner (?share=...) */}
      <SharedImportBanner
        sharedTimetables={sharedToImport}
        onImport={handleImportShared}
        onDismiss={handleDismissShared}
      />

      {/* Header Banner + Live Credit Progress */}
      <div className="mb-4 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-card p-5 border-l-4 border-l-[#2455a3]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="text-[10px] font-black px-2 py-0.5 rounded bg-amber-400 text-slate-950 uppercase tracking-wider">
                24 MIS Batch
              </span>
              <span className="text-[11px] font-bold text-[#2455a3] dark:text-blue-400 uppercase tracking-wider">
                Interactive Grid Planner
              </span>
              <span className="text-slate-300 dark:text-slate-700">•</span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Winter Semester 2026-27
              </span>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 leading-tight">
              FFCS Timetable Slot Planner
            </h1>
            <p className="text-slate-600 dark:text-slate-400 mt-1 text-xs leading-relaxed max-w-2xl">
              Compare multiple clash-free timetables side by side, switch between Morning/Evening/All slot views, click empty slots to filter courses, and share your schedule with friends.
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={handleAddNewCourse}
              className="bg-[#2455a3] hover:bg-[#1b4b8a] text-white font-bold text-xs h-9 rounded flex items-center gap-1.5 shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Course</span>
            </Button>

            <Button
              variant="outline"
              onClick={handleDownloadImage}
              className="border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs h-9 rounded flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export PNG</span>
            </Button>

            <AlertDialog open={clearAllOpen} onOpenChange={setClearAllOpen}>
              <AlertDialogTrigger asChild>
                <Button
                  variant="outline"
                  className="border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs h-9 rounded flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100">
                <AlertDialogHeader>
                  <AlertDialogTitle>Clear {activeTimetable.name}?</AlertDialogTitle>
                  <AlertDialogDescription className="text-xs text-slate-600 dark:text-slate-400">
                    Your {courses.length} picked course{courses.length === 1 ? "" : "s"} and faculty in {activeTimetable.name} will be removed. Other timetables won&apos;t be affected.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className="text-xs">Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => {
                      setCoursesForActive(() => []);
                      toast({
                        title: "Timetable reset",
                        description: `Cleared all courses in ${activeTimetable.name}.`,
                      });
                    }}
                    className="bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs"
                  >
                    Reset
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>

        {/* Credit Progress Bar + Category Stats */}
        <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <Award
                className={cn(
                  "w-4 h-4 shrink-0",
                  isOverCreditLimit
                    ? "text-rose-600 dark:text-rose-400"
                    : isIdealCreditRange
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-[#2455a3] dark:text-blue-400"
                )}
              />
              <span className="font-bold text-slate-700 dark:text-slate-200">
                Credit load:
              </span>
              <span
                className={cn(
                  "font-extrabold tabular-nums text-sm",
                  isOverCreditLimit
                    ? "text-rose-600 dark:text-rose-400"
                    : isIdealCreditRange
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-[#2455a3] dark:text-blue-300"
                )}
              >
                {totalCredits.toFixed(1)} / {MAX_PLANNER_CREDITS} cr
              </span>
              {isOverCreditLimit && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">
                  Over limit
                </span>
              )}
              {isIdealCreditRange && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                  Valid range
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
              <span className="text-slate-500 dark:text-slate-400">
                {courses.length} subject{courses.length === 1 ? "" : "s"}
              </span>
              <span className="text-blue-700 dark:text-blue-300">FC: {categoryCredits.FC} cr</span>
              <span className="text-purple-700 dark:text-purple-300">DC: {categoryCredits.DC} cr</span>
              <span className="text-amber-700 dark:text-amber-300">DE: {categoryCredits.DE} cr</span>
              <span className="text-emerald-700 dark:text-emerald-300">DLES: {categoryCredits.DLES} cr</span>
            </div>
          </div>

          {/* Horizontal progress track */}
          <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-300",
                isOverCreditLimit
                  ? "bg-rose-500"
                  : isIdealCreditRange
                  ? "bg-emerald-500"
                  : "bg-[#2455a3]"
              )}
              style={{ width: `${creditPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Multi-Timetable Switcher ("Your timetables") */}
      <div className="mb-4 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-card p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Your timetables
            </span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
              {workspace.timetables.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Prev / Next */}
            <Button
              variant="outline"
              size="sm"
              disabled={activeIndex <= 0}
              onClick={() =>
                setWorkspace((prev) => ({
                  ...prev,
                  activeTimetableId: prev.timetables[Math.max(0, activeIndex - 1)].id,
                }))
              }
              title="Previous timetable"
              className="h-8 w-8 p-0 border-slate-300 dark:border-slate-700"
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={activeIndex >= workspace.timetables.length - 1}
              onClick={() =>
                setWorkspace((prev) => ({
                  ...prev,
                  activeTimetableId:
                    prev.timetables[
                      Math.min(prev.timetables.length - 1, activeIndex + 1)
                    ].id,
                }))
              }
              title="Next timetable"
              className="h-8 w-8 p-0 border-slate-300 dark:border-slate-700"
            >
              <ChevronRight className="w-4 h-4" />
            </Button>

            {/* Small vs Large preview toggle */}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowLargePreviews((v) => !v)}
              title="Show timetables small or large"
              className="h-8 text-xs border-slate-300 dark:border-slate-700 gap-1.5"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {showLargePreviews ? "Compact" : "Previews"}
              </span>
            </Button>

            {/* New empty timetable */}
            <Button
              variant="outline"
              size="sm"
              onClick={handleCreateTimetable}
              disabled={emptyTimetableCount >= 2}
              title={
                emptyTimetableCount >= 2
                  ? "Fill an empty timetable before creating another"
                  : "New empty timetable"
              }
              className="h-8 text-xs border-slate-300 dark:border-slate-700 gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New</span>
            </Button>

            {/* Duplicate */}
            <Button
              variant="outline"
              size="sm"
              onClick={handleDuplicateTimetable}
              title="Duplicate this timetable"
              className="h-8 w-8 p-0 border-slate-300 dark:border-slate-700"
            >
              <Copy className="w-3.5 h-3.5" />
            </Button>

            {/* Delete */}
            <AlertDialog open={deleteTtOpen} onOpenChange={setDeleteTtOpen}>
              <AlertDialogTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={workspace.timetables.length <= 1}
                  title="Delete this timetable"
                  className="h-8 w-8 p-0 border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100">
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete {activeTimetable.name}?</AlertDialogTitle>
                  <AlertDialogDescription className="text-xs text-slate-600 dark:text-slate-400">
                    Its picked courses and faculty will be removed. This can&apos;t be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className="text-xs">Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={handleDeleteActiveTimetable}
                    className="bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs"
                  >
                    Delete
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>

            {/* Share popover */}
            <ShareTimetablesPopover
              timetables={workspace.timetables}
              activeTimetableId={activeTimetable.id}
            />
          </div>
        </div>

        {/* Tabs or Large Visual Preview Cards */}
        {showLargePreviews ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {workspace.timetables.map((tt) => {
              const isActive = tt.id === activeTimetable.id;
              const cr = getTotalCredits(tt.courses);
              return (
                <button
                  key={tt.id}
                  type="button"
                  onClick={() =>
                    setWorkspace((prev) => ({ ...prev, activeTimetableId: tt.id }))
                  }
                  className={cn(
                    "text-left p-2.5 rounded-lg border transition-all space-y-2",
                    isActive
                      ? "border-[#2455a3] bg-blue-50/70 dark:bg-blue-950/30 ring-1 ring-[#2455a3]"
                      : "border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 hover:border-slate-400 dark:hover:border-slate-600"
                  )}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
                      {tt.name}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                      {tt.courses.length}c · {cr.toFixed(1)}cr
                    </span>
                  </div>
                  <MiniWeekPreview
                    courses={tt.courses}
                    viewMode={tt.viewMode}
                    compact
                  />
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            {workspace.timetables.map((tt) => {
              const isActive = tt.id === activeTimetable.id;
              return (
                <button
                  key={tt.id}
                  type="button"
                  onClick={() =>
                    setWorkspace((prev) => ({ ...prev, activeTimetableId: tt.id }))
                  }
                  className={cn(
                    "shrink-0 px-3 py-1.5 rounded-full text-xs font-bold transition-colors border flex items-center gap-1.5",
                    isActive
                      ? "bg-[#2455a3] text-white border-[#1b4b8a] shadow-sm"
                      : "bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  )}
                >
                  <span>{tt.name}</span>
                  <span
                    className={cn(
                      "text-[10px] font-mono px-1.5 py-0.5 rounded-full",
                      isActive
                        ? "bg-white/20 text-white"
                        : "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                    )}
                  >
                    {tt.courses.length}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Main Interactive Slot Matrix Table */}
      <div
        ref={gridAnchorRef}
        id="planner-timetable-grid"
        className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-card p-4 mb-6 overflow-hidden scroll-mt-20"
      >
        {/* Title + Theory Time Segmented Toggle */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-[#2455a3] dark:text-blue-400" />
            <h2 className="font-bold text-xs uppercase tracking-wider text-slate-900 dark:text-slate-100">
              {activeTimetable.name} — VIT Weekly Slot Matrix
            </h2>
          </div>

          <div
            role="group"
            aria-label="Theory time"
            className="grid grid-cols-3 rounded-md border border-slate-300 dark:border-slate-700 overflow-hidden bg-slate-50 dark:bg-slate-950"
          >
            {(
              [
                {
                  key: "morning" as TheoryViewMode,
                  label: "Morning theory",
                  allowed: morningAllowed.allowed,
                  reason: morningAllowed.reason,
                },
                {
                  key: "evening" as TheoryViewMode,
                  label: "Evening theory",
                  allowed: eveningAllowed.allowed,
                  reason: eveningAllowed.reason,
                },
                {
                  key: "all" as TheoryViewMode,
                  label: "All slots",
                  allowed: true,
                  reason: undefined,
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                disabled={!opt.allowed}
                title={opt.allowed ? `Show ${opt.label}` : opt.reason}
                onClick={() => handleViewModeChange(opt.key)}
                className={cn(
                  "px-3 py-1.5 text-[11px] font-bold transition-colors border-r last:border-r-0 border-slate-300 dark:border-slate-700 whitespace-nowrap",
                  viewMode === opt.key
                    ? "bg-[#2455a3] text-white"
                    : opt.allowed
                    ? "text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
                    : "text-slate-400 dark:text-slate-600 cursor-not-allowed bg-slate-100 dark:bg-slate-900"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div ref={tableRef} className="overflow-x-auto select-none">
          <table className="w-full border-collapse border border-slate-300 dark:border-slate-800 text-xs min-w-[1080px]">
            <thead>
              {/* Row 1: Primary header (Theory hours or Morning Lab hours) */}
              <tr className="bg-[#2455a3] text-white">
                <th className="border border-slate-300 dark:border-slate-700 p-2 text-center font-bold w-16 uppercase text-[10px]">
                  {viewMode === "evening" ? "LAB / HRS" : "THEORY"}
                </th>
                {(viewMode === "evening"
                  ? LAB_HOURS.slice(0, 6)
                  : THEORY_HOURS.slice(0, 6)
                ).map((h, i) => (
                  <th
                    key={`h-m-${i}`}
                    className="border border-slate-300 dark:border-slate-700 p-1.5 text-center font-semibold text-[10px] tabular-nums"
                  >
                    {h}
                  </th>
                ))}
                <th
                  className="border border-slate-300 dark:border-slate-700 p-2 text-center font-bold w-12 bg-[#d4ac0d] text-slate-950"
                  rowSpan={viewMode === "all" ? 2 : 1}
                >
                  L<br />U<br />N<br />C<br />H
                </th>
                {(viewMode === "morning"
                  ? LAB_HOURS.slice(6, 12)
                  : THEORY_HOURS.slice(6, 12)
                ).map((h, i) => (
                  <th
                    key={`h-e-${i}`}
                    className="border border-slate-300 dark:border-slate-700 p-1.5 text-center font-semibold text-[10px] tabular-nums"
                  >
                    {h}
                  </th>
                ))}
              </tr>

              {/* Row 2: Secondary lab header in "All slots" mode */}
              {viewMode === "all" && (
                <tr className="bg-[#1b4b8a] text-white">
                  <th className="border border-slate-300 dark:border-slate-700 p-2 text-center font-bold w-16 uppercase text-[10px]">
                    LAB HOURS
                  </th>
                  {LAB_HOURS.slice(0, 6).map((lh, i) => (
                    <th
                      key={`lh-${i}`}
                      className="border border-slate-300 dark:border-slate-700 p-1.5 text-center font-medium text-[10px] tabular-nums"
                    >
                      {lh}
                    </th>
                  ))}
                  {LAB_HOURS.slice(6, 12).map((lh, i) => (
                    <th
                      key={`lh-eve-${i}`}
                      className="border border-slate-300 dark:border-slate-700 p-1.5 text-center font-medium text-[10px] tabular-nums"
                    >
                      {lh}
                    </th>
                  ))}
                </tr>
              )}
            </thead>

            <tbody>
              {WEEK_DAYS.map((day) => {
                const morningSlots = MORNING_SLOT_CELLS[day];
                const eveningSlots = EVENING_SLOT_CELLS[day];
                return (
                  <tr
                    key={day}
                    className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30"
                  >
                    <td className="border border-slate-300 dark:border-slate-800 p-2 text-center font-bold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs">
                      {day.slice(0, 3).toUpperCase()}
                    </td>
                    {morningSlots.map((s, idx) =>
                      renderCell(day, s.theory, s.lab, "morning", idx)
                    )}
                    <td className="border border-slate-300 dark:border-slate-800 p-1 text-center bg-amber-50 dark:bg-amber-950/20 text-amber-800 dark:text-amber-400 font-bold text-[10px]">
                      •
                    </td>
                    {eveningSlots.map((s, idx) =>
                      renderCell(day, s.theory, s.lab, "evening", idx)
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2.5 text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
          <span>
            Click an occupied cell to edit or remove it. Click an empty cell to filter the course list below to that slot.
          </span>
          {viewMode === "morning" && (
            <span className="font-semibold text-[#2455a3] dark:text-blue-400">
              Showing Morning theory (A1–TDD1) + Afternoon labs (L31–L60)
            </span>
          )}
          {viewMode === "evening" && (
            <span className="font-semibold text-[#2455a3] dark:text-blue-400">
              Showing Morning labs (L1–L30) + Evening theory (A2–TDD2)
            </span>
          )}
        </p>
      </div>

      {/* Inline Interactive Courses Catalog with Filters & Status Indicators */}
      <div
        ref={coursesSectionRef}
        className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-card p-5 mb-6 scroll-mt-24"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ListFilter className="w-4 h-4 text-[#2455a3] dark:text-blue-400" />
              <span>
                24 MIS Courses{" "}
                <span className="text-slate-500 dark:text-slate-400 font-semibold tabular-nums">
                  {courses.length} / {CURRICULUM_COURSES.length} selected
                </span>
              </span>
            </h2>
            {uploadedOfferings.length > 0 && (
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-0.5 font-medium">
                Live faculty offerings loaded from your uploaded Excel sheet ({uploadedOfferings.length} rows).
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Slot filter select */}
            <select
              aria-label="Filter by slot"
              value={catalogSlotFilter}
              onChange={(e) => {
                setCatalogSlotFilter(e.target.value);
                setCatalogSlotRawLabel("");
              }}
              className="h-8 px-2.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
            >
              {SLOT_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {/* Course type select */}
            <select
              aria-label="Filter by course type"
              value={catalogType}
              onChange={(e) => setCatalogType(e.target.value as CourseTypeFilter)}
              className="h-8 px-2.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
            >
              <option value="all">With or without lab</option>
              <option value="with_lab">Theory + lab / Lab</option>
              <option value="theory_only">Theory only</option>
            </select>

            {/* Search input */}
            <input
              type="text"
              placeholder="Search code or title..."
              value={catalogSearch}
              onChange={(e) => setCatalogSearch(e.target.value)}
              className="h-8 px-2.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 w-48 focus:outline-none focus:ring-1 focus:ring-[#2455a3]"
            />
          </div>
        </div>

        {/* Category Pills + Active Slot Filter Chip */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex flex-wrap gap-1.5">
            {[
              { key: "ALL", label: "All" },
              { key: "FC", label: "Foundation (FC)" },
              { key: "DLES", label: "Eng. Science (DLES)" },
              { key: "DC", label: "Core (DC)" },
              { key: "DE", label: "Elective (DE)" },
            ].map((cat) => (
              <button
                key={cat.key}
                type="button"
                onClick={() =>
                  setCatalogCategory(cat.key as "ALL" | "FC" | "DLES" | "DC" | "DE")
                }
                className={cn(
                  "px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors border",
                  catalogCategory === cat.key
                    ? "bg-[#2455a3] text-white border-[#1b4b8a]"
                    : "bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
                )}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {catalogSlotFilter !== "ALL" && (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-100 dark:bg-blue-950/60 text-[#2455a3] dark:text-blue-300 border border-blue-300 dark:border-blue-800">
                <span>
                  Courses in{" "}
                  {catalogSlotFilter === "LAB" ? "Lab" : `${catalogSlotFilter} slot`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCatalogSlotFilter("ALL");
                    setCatalogSlotRawLabel("");
                  }}
                  aria-label="Clear slot filter"
                  className="hover:text-slate-900 dark:hover:text-white"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>

              {catalogSlotRawLabel && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    openDirectSlotModal(
                      catalogSlotRawLabel,
                      catalogSlotRawLabel.startsWith("L")
                    )
                  }
                  className="h-7 text-[11px] border-[#2455a3] text-[#2455a3] dark:text-blue-400"
                >
                  + Assign directly to {catalogSlotRawLabel}
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Course Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 max-h-[420px] overflow-y-auto pr-1">
          {catalogCourses.map((course) => {
            const picked = courseByCodeMap.get(course.code.toUpperCase());
            const offerings = offeringsByCourseCode.get(course.code.toUpperCase()) || [];

            // Live clash/mode indicator when Excel offerings exist
            const availableCount = offerings.filter(
              (o) => !detectCourseClash(o.slot, courses, picked?.id)
            ).length;
            const hasModeMismatch =
              offerings.length > 0 &&
              viewMode !== "all" &&
              offerings.every((o) => {
                const aff = getCourseTheoryAffinity(o.slot);
                return (
                  (viewMode === "morning" && aff === "evening") ||
                  (viewMode === "evening" && aff === "morning")
                );
              });

            const isBlocked =
              !picked && offerings.length > 0 && (availableCount === 0 || hasModeMismatch);

            return (
              <button
                key={course.code}
                type="button"
                onClick={() => handleCatalogCourseClick(course)}
                className={cn(
                  "text-left p-3 rounded-lg border transition-all flex items-start gap-2.5 group",
                  picked
                    ? "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-400 dark:border-emerald-700"
                    : isBlocked
                    ? "bg-rose-50/40 dark:bg-rose-950/20 border-rose-300 dark:border-rose-800/80"
                    : "bg-slate-50/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 hover:border-[#2455a3] dark:hover:border-blue-500 hover:bg-blue-50/40 dark:hover:bg-blue-950/20"
                )}
              >
                {/* Status Circle */}
                <div className="mt-0.5 shrink-0">
                  {picked ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  ) : isBlocked ? (
                    <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                  ) : (
                    <div className="w-4 h-4 rounded-full border-2 border-slate-300 dark:border-slate-600 group-hover:border-[#2455a3] transition-colors" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug line-clamp-1">
                      {course.title}
                    </span>
                    <span className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                      {course.credits} cr
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 mt-1 text-[10px]">
                    <span className="font-mono font-bold text-[#2455a3] dark:text-blue-400">
                      {course.code}
                    </span>
                    <span className="text-slate-300 dark:text-slate-600">•</span>
                    <span className="font-semibold text-slate-500 dark:text-slate-400">
                      {course.categoryShort}
                    </span>
                    <span className="text-slate-300 dark:text-slate-600">•</span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {course.courseType}
                    </span>
                  </div>

                  <div className="mt-1 text-[10px] truncate">
                    {picked ? (
                      <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                        {picked.faculty} · {picked.slot}
                      </span>
                    ) : hasModeMismatch ? (
                      <span className="font-semibold text-rose-600 dark:text-rose-400">
                        {viewMode === "morning" ? "Morning" : "Evening"} mode not available
                      </span>
                    ) : offerings.length > 0 && availableCount === 0 ? (
                      <span className="font-semibold text-rose-600 dark:text-rose-400">
                        All {offerings.length} offerings clash with your grid
                      </span>
                    ) : offerings.length > 0 ? (
                      <span className="text-slate-500 dark:text-slate-400">
                        {availableCount} available offering{availableCount === 1 ? "" : "s"}
                      </span>
                    ) : (
                      <span className="text-slate-400 dark:text-slate-500">
                        Click to pick slot &amp; faculty
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {catalogCourses.length === 0 && (
          <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No curriculum courses match your filters.{" "}
            <button
              type="button"
              onClick={() => {
                setCatalogCategory("ALL");
                setCatalogType("all");
                setCatalogSlotFilter("ALL");
                setCatalogSlotRawLabel("");
                setCatalogSearch("");
              }}
              className="text-[#2455a3] dark:text-blue-400 font-bold hover:underline"
            >
              Show all
            </button>
          </div>
        )}
      </div>

      {/* Course Summary Table (below catalog) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded shadow-card p-5 mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-2 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#2455a3] dark:text-blue-400" />
              <span>
                Enrolled Courses in {activeTimetable.name} ({courses.length} Subjects)
              </span>
            </h2>
            <p className="text-slate-500 dark:text-slate-400 text-xs mt-0.5">
              Review all selected subjects, faculty assignments, slot allocations, and cumulative credits.
            </p>
          </div>

          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded border border-slate-200 dark:border-slate-700 tabular-nums">
            Total Credits:{" "}
            <span className="text-[#2455a3] dark:text-blue-400 text-sm font-extrabold">
              {totalCredits.toFixed(1)}
            </span>
          </span>
        </div>

        {courses.length === 0 ? (
          <div className="p-8 text-center border-2 border-dashed border-slate-200 dark:border-slate-800 rounded">
            <p className="text-slate-500 dark:text-slate-400 text-xs">
              No courses added yet. Click any course card above or click &ldquo;Add Course&rdquo; to plan your schedule.
            </p>
            <Button
              onClick={handleAddNewCourse}
              variant="outline"
              className="mt-3 text-xs h-8 rounded border-slate-300 dark:border-slate-700"
            >
              + Add First Course
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-b border-slate-300 dark:border-slate-700 font-bold">
                  <th className="p-2.5 w-10 text-center">#</th>
                  <th className="p-2.5">Course Code</th>
                  <th className="p-2.5">Course Title</th>
                  <th className="p-2.5">Category</th>
                  <th className="p-2.5">Type</th>
                  <th className="p-2.5">Slot</th>
                  <th className="p-2.5">Faculty</th>
                  <th className="p-2.5">Venue</th>
                  <th className="p-2.5 text-center">Credits</th>
                  <th className="p-2.5 text-center w-20">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {courses.map((c, idx) => (
                  <tr
                    key={c.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="p-2.5 text-center font-bold text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="p-2.5 font-mono font-bold text-[#2455a3] dark:text-blue-400">
                      {c.courseCode}
                    </td>
                    <td className="p-2.5 font-semibold text-slate-800 dark:text-slate-200">
                      {c.courseTitle}
                    </td>
                    <td className="p-2.5">
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                          c.categoryShort === "FC"
                            ? "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300"
                            : c.categoryShort === "DLES"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300"
                            : c.categoryShort === "DC"
                            ? "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300"
                            : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300"
                        }`}
                      >
                        {c.categoryShort}
                      </span>
                    </td>
                    <td className="p-2.5 text-slate-600 dark:text-slate-400">
                      {c.courseType}
                    </td>
                    <td className="p-2.5 font-bold font-mono text-slate-900 dark:text-slate-100">
                      {c.slot}
                    </td>
                    <td className="p-2.5 text-slate-700 dark:text-slate-300">
                      {c.faculty}
                    </td>
                    <td className="p-2.5 text-slate-600 dark:text-slate-400 font-mono">
                      {c.venue}
                    </td>
                    <td className="p-2.5 text-center font-extrabold text-[#2455a3] dark:text-blue-400 tabular-nums">
                      {Number(c.credits).toFixed(1)}
                    </td>
                    <td className="p-2.5 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleEditCourse(c)}
                          title="Edit Course"
                          className="p-1 rounded text-slate-500 hover:text-[#2455a3] hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCourse(c.id)}
                          title="Delete Course"
                          className="p-1 rounded text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 dark:bg-slate-800/60 font-bold border-t-2 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100">
                  <td
                    colSpan={8}
                    className="p-3 text-right uppercase text-[11px] tracking-wider"
                  >
                    Total Enrolled Credits:
                  </td>
                  <td className="p-3 text-center text-sm font-black text-[#2455a3] dark:text-blue-300 tabular-nums">
                    {totalCredits.toFixed(1)} Cr
                  </td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* Course Assignment Modal with Visual Slot Picker & Live Faculty Preview */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-3xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 text-slate-900 dark:text-slate-100 rounded-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center justify-between gap-2">
              <span>{editingCourseId ? "Edit Course in Slot" : "Assign Course to Slot"}</span>
              <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950 text-[#2455a3] dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                {slot || "Slot"}
              </span>
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 dark:text-slate-400">
              Pick a 24 MIS curriculum subject, click any free slot on the visual week picker (with 3 cr / 4 cr auto-pairing), or choose from uploaded Excel faculty offerings.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            {/* Step 1: Curriculum Course Selection */}
            <div>
              <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                Select Curriculum Subject <span className="text-rose-500">*</span>
              </label>

              <div className="flex flex-wrap gap-1.5 mb-2">
                {[
                  { key: "ALL", label: "All (100)" },
                  { key: "FC", label: "FC (28)" },
                  { key: "DC", label: "DC (29)" },
                  { key: "DE", label: "DE (38)" },
                  { key: "DLES", label: "DLES (5)" },
                ].map(({ key, label }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() =>
                      setCategoryFilter(key as "ALL" | "FC" | "DLES" | "DC" | "DE")
                    }
                    className={cn(
                      "px-2 py-0.5 rounded text-[10px] font-semibold transition-colors",
                      categoryFilter === key
                        ? "bg-[#2455a3] text-white"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200"
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <input
                type="text"
                placeholder="Search by course code or title (e.g. ISWE102L, Data Structures)..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-8 px-2.5 mb-2 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#2455a3]"
              />

              <select
                value={selectedCurriculumCode}
                onChange={(e) => handleCurriculumSelect(e.target.value)}
                className="w-full h-9 px-2.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#2455a3]"
              >
                <option value="">
                  -- Choose a course from curriculum ({filteredCurriculum.length} available) --
                </option>
                {filteredCurriculum.map((c) => (
                  <option key={c.code} value={c.code}>
                    [{c.categoryShort}] {c.code} - {c.title} ({c.credits} Cr, {c.courseType})
                  </option>
                ))}
                <option value="CUSTOM">-- Custom / Other Course --</option>
              </select>
            </div>

            {/* Custom Course Name / Code Inputs */}
            {selectedCurriculumCode === "CUSTOM" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Course Code <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. BCSE202L"
                    value={customCode}
                    onChange={(e) => setCustomCode(e.target.value)}
                    className="w-full h-8 px-2.5 text-xs uppercase rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Course Title
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Operating Systems"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    className="w-full h-8 px-2.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              </div>
            )}

            {/* Uploaded Excel Faculty Offerings Picker (with "show on week" preview!) */}
            {activeModalOfferings.length > 0 && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-3 space-y-2.5 bg-slate-50/50 dark:bg-slate-950/40">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Faculty · {activeModalOfferings.length} offerings from Excel
                  </span>
                  {previewOfferingSlot && (
                    <span className="text-[10px] font-mono text-[#2455a3] dark:text-blue-400">
                      Previewing {previewOfferingSlot}
                    </span>
                  )}
                </div>

                <MiniWeekPreview
                  courses={courses.filter((c) => c.id !== editingCourseId)}
                  viewMode={viewMode}
                  previewSlots={previewOfferingSlot || slot}
                  compact
                />

                <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                  {activeModalOfferings.map((off, idx) => {
                    const offClash = detectCourseClash(
                      off.slot,
                      courses,
                      editingCourseId
                    );
                    const isPickedHere =
                      slot.toUpperCase() === (off.slot || "").toUpperCase() &&
                      faculty === (off.faculty || "Faculty");

                    return (
                      <div
                        key={`${off.faculty}-${off.slot}-${idx}`}
                        className={cn(
                          "flex flex-wrap items-center justify-between gap-2 p-2 rounded border text-[11px]",
                          isPickedHere
                            ? "border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/30"
                            : offClash
                            ? "border-rose-200 dark:border-rose-900 bg-rose-50/40 dark:bg-rose-950/20"
                            : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        )}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                            {off.faculty || "TBA"}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                            <span>{off.slot}</span>
                            {off.venue && <span>· {off.venue}</span>}
                            {offClash ? (
                              <span className="text-rose-600 dark:text-rose-400 font-sans font-semibold">
                                Clashes with {offClash.course.courseCode}
                              </span>
                            ) : isPickedHere ? (
                              <span className="text-emerald-600 dark:text-emerald-400 font-sans font-semibold">
                                ✓ Selected
                              </span>
                            ) : (
                              <span className="text-emerald-600 dark:text-emerald-400 font-sans">
                                Available
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewOfferingSlot((prev) =>
                                prev === off.slot ? "" : off.slot
                              )
                            }
                            title="Show on week"
                            className={cn(
                              "px-2 py-1 rounded border text-[10px] font-semibold flex items-center gap-1",
                              previewOfferingSlot === off.slot
                                ? "bg-blue-100 dark:bg-blue-950 border-[#2455a3] text-[#2455a3] dark:text-blue-300"
                                : "border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                            )}
                          >
                            <Eye className="w-3 h-3" />
                            <span>Preview</span>
                          </button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={Boolean(offClash)}
                            onClick={() => handleSelectOffering(off)}
                            className="h-6 px-2.5 text-[10px] font-bold bg-[#2455a3] hover:bg-[#1b4b8a] text-white"
                          >
                            {isPickedHere ? "Selected" : "Select"}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Visual Interactive Slot Picker */}
            <VisualSlotPicker
              selectedSlot={slot}
              existingCourses={courses}
              editingCourseId={editingCourseId}
              pickMode={pickMode}
              onPickModeChange={setPickMode}
              theoryCredits={theoryCredits}
              onTheoryCreditsChange={setTheoryCredits}
              onSelectSlot={(newSlot) => {
                setSlot(newSlot);
                setPreviewOfferingSlot("");
              }}
              viewMode={viewMode}
            />

            {/* Manual Slot & Faculty Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  Slot <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. A1+TA1, C1+TC1+TCC1, L31+L32"
                  value={slot}
                  onChange={(e) => setSlot(e.target.value)}
                  className="w-full h-8 px-2.5 text-xs uppercase font-mono font-bold rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <div className="flex flex-wrap gap-1 mt-1.5">
                  <span className="text-[10px] text-slate-400">Quick:</span>
                  {(pickMode === "lab"
                    ? COMMON_LAB_SLOTS.slice(0, 5)
                    : COMMON_THEORY_SLOTS.slice(0, 6)
                  ).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSlot(s)}
                      className="px-1.5 py-0.5 rounded text-[10px] bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950 text-slate-700 dark:text-slate-300 font-mono"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  Faculty Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Dr. Priya Sharma"
                  value={faculty}
                  onChange={(e) => setFaculty(e.target.value)}
                  className="w-full h-8 px-2.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
            </div>

            {/* Venue & Credits Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  Venue / Classroom
                </label>
                <input
                  type="text"
                  placeholder="e.g. SJT-201, TT-412"
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  className="w-full h-8 px-2.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                  Credits <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="10"
                  value={credits}
                  onChange={(e) => setCredits(parseFloat(e.target.value) || 0)}
                  className="w-full h-8 px-2.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold"
                />
              </div>
            </div>

            {/* Exact Clash Warning */}
            {clashDetail && (
              <div className="p-3 rounded bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400 mt-0.5" />
                <div>
                  <p className="font-bold">Slot Clash Detected!</p>
                  <p className="text-[11px] mt-0.5">
                    <span className="font-mono font-bold">
                      {clashDetail.clashingSlots.join(", ")}
                    </span>{" "}
                    taken by{" "}
                    <span className="font-bold">
                      {clashDetail.course.courseCode} ({clashDetail.course.slot})
                    </span>
                    .
                  </p>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="flex flex-row items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div>
              {editingCourseId && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    handleDeleteCourse(editingCourseId);
                    setIsModalOpen(false);
                  }}
                  className="border-rose-300 text-rose-600 hover:bg-rose-50 text-xs h-8"
                >
                  <Trash2 className="w-3.5 h-3.5 mr-1" />
                  Delete Course
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setIsModalOpen(false)}
                className="text-xs h-8"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleSaveCourse}
                disabled={Boolean(clashDetail)}
                className="bg-[#2455a3] hover:bg-[#1b4b8a] text-white font-bold text-xs h-8 px-4"
              >
                {editingCourseId ? "Save Changes" : "Done"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
};

export default Planner;
