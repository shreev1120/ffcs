import { Share2, Download, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type PlannerTimetable, getTotalCredits } from "@/lib/plannerStorage";

interface SharedImportBannerProps {
  sharedTimetables: PlannerTimetable[];
  onImport: () => void;
  onDismiss: () => void;
}

export const SharedImportBanner = ({
  sharedTimetables,
  onImport,
  onDismiss,
}: SharedImportBannerProps) => {
  if (sharedTimetables.length === 0) return null;

  return (
    <div className="mb-4 rounded-lg border border-blue-300 dark:border-blue-800 bg-blue-50/90 dark:bg-blue-950/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
      <div className="flex items-start gap-2.5">
        <Share2 className="w-4 h-4 text-[#2455a3] dark:text-blue-400 shrink-0 mt-0.5" />
        <div className="text-xs">
          <p className="font-bold text-slate-900 dark:text-slate-100">
            Shared timetable{sharedTimetables.length === 1 ? "" : "s"} ready to import ({sharedTimetables.length})
          </p>
          <p className="text-slate-600 dark:text-slate-300 mt-0.5">
            {sharedTimetables
              .map(
                (t) =>
                  `${t.name} (${t.courses.length} course${t.courses.length === 1 ? "" : "s"}, ${getTotalCredits(t.courses).toFixed(1)} cr)`
              )
              .join(" • ")}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <Button
          size="sm"
          onClick={onImport}
          className="h-8 text-xs font-bold bg-[#2455a3] hover:bg-[#1b4b8a] text-white gap-1.5"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Import to my planner</span>
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={onDismiss}
          className="h-8 w-8 p-0 text-slate-500 hover:text-slate-900 dark:hover:text-white"
          aria-label="Dismiss shared timetable banner"
        >
          <X className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
};
