import { useState, useEffect } from "react";
import { Share2, Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  type PlannerTimetable,
  buildShareUrl,
  getTotalCredits,
} from "@/lib/plannerStorage";
import { useToast } from "@/hooks/use-toast";

interface ShareTimetablesPopoverProps {
  timetables: PlannerTimetable[];
  activeTimetableId: string;
}

export const ShareTimetablesPopover = ({
  timetables,
  activeTimetableId,
}: ShareTimetablesPopoverProps) => {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([activeTimetableId]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setSelectedIds([activeTimetableId]);
      setCopied(false);
    }
  }, [open, activeTimetableId]);

  const allSelected =
    timetables.length > 0 && selectedIds.length === timetables.length;

  const toggleAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(timetables.map((t) => t.id));
    }
  };

  const toggleOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleCopyLink = async () => {
    const chosen = timetables.filter((t) => selectedIds.includes(t.id));
    if (chosen.length === 0) return;

    const url = buildShareUrl(chosen);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const input = document.createElement("textarea");
        input.value = url;
        input.style.position = "fixed";
        input.style.opacity = "0";
        document.body.appendChild(input);
        input.select();
        document.execCommand("copy");
        document.body.removeChild(input);
      }
      setCopied(true);
      toast({
        title: "Link copied",
        description: `Share link copied for ${chosen.length} timetable${chosen.length === 1 ? "" : "s"}.`,
      });
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast({
        title: "Copy failed",
        description: "Could not copy to clipboard. Try again.",
        variant: "destructive",
      });
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-8 text-xs border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 gap-1.5"
        >
          <Share2 className="w-3.5 h-3.5" />
          <span>Share</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-72 p-4 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 shadow-lg"
      >
        <div className="space-y-3">
          <div>
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Share with a friend
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Choose which timetables to bundle into a shareable link.
            </p>
          </div>

          <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
              <Checkbox
                checked={allSelected}
                onCheckedChange={toggleAll}
                aria-label="Select all timetables"
              />
              <span>Select all</span>
            </label>
            <span className="text-[10px] font-mono text-slate-400">
              {selectedIds.length}/{timetables.length}
            </span>
          </div>

          <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
            {timetables.map((tt) => {
              const checked = selectedIds.includes(tt.id);
              const credits = getTotalCredits(tt.courses);
              return (
                <label
                  key={tt.id}
                  className="flex items-center justify-between gap-2 p-1.5 rounded hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Checkbox
                      checked={checked}
                      onCheckedChange={() => toggleOne(tt.id)}
                    />
                    <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {tt.name}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                    {tt.courses.length}c · {credits.toFixed(1)}cr
                  </span>
                </label>
              );
            })}
          </div>

          <Button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={handleCopyLink}
            className="w-full h-8 text-xs font-bold bg-[#2455a3] hover:bg-[#1b4b8a] text-white gap-1.5"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Link copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy link</span>
              </>
            )}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
};
