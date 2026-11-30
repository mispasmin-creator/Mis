import React, { useState, useEffect, useMemo } from "react";
import {
  Building2,
  Users,
  Target,
  Clock,
  TrendingUp,
  Search,
  ChevronDown,
  ChevronUp,
  Award,
  Loader2,
  Filter,
  Briefcase,
  Layers,
  Sparkles,
  Calendar,
} from "lucide-react";
import { getDisplayableImageUrl } from "../../utils/imageUtils";
import { useAuth } from "../../contexts/AuthContext";
import Avatar from "../../components/common/Avatar";
import StatsCard from "../../components/dashboard/StatsCard";
import DepartmentWorkloadChart from "../../components/charts/DepartmentWorkloadChart";
import DepartmentScoreChart from "../../components/charts/DepartmentScoreChart";
import DoughnutChart from "../../components/charts/DoughnutChart";
import StaffDetailModal from "./components/StaffDetailModal";
import CategoryTabs from "../../components/CategoryTabs";
import { categorizeByBasis, CATEGORY_KEYS } from "../../utils/categorize";
import DepartmentTopPerformerComparison from "./components/DepartmentTopPerformerComparison";
import OverallTopPerformersReport from "./components/OverallTopPerformersReport";
import { fetchMultipleSheets } from "../../services/sheetService";
import { getDepartmentRankingEmployees } from "../../utils/reportAccess";

const PALETTE = [
  "#6366f1", "#10b981", "#f59e0b", "#ef4444", "#06b6d4",
  "#8b5cf6", "#ec4899", "#84cc16", "#f97316", "#0ea5e9",
];

const FIRM_COLORS = [
  { border: "border-indigo-200", bg: "bg-indigo-50/60", text: "text-indigo-700", ring: "ring-indigo-300", dot: "#6366f1" },
  { border: "border-blue-200", bg: "bg-blue-50/60", text: "text-blue-700", ring: "ring-blue-300", dot: "#3b82f6" },
  { border: "border-cyan-200", bg: "bg-cyan-50/60", text: "text-cyan-700", ring: "ring-cyan-300", dot: "#06b6d4" },
  { border: "border-violet-200", bg: "bg-violet-50/60", text: "text-violet-700", ring: "ring-violet-300", dot: "#8b5cf6" },
  { border: "border-purple-200", bg: "bg-purple-50/60", text: "text-purple-700", ring: "ring-purple-300", dot: "#a855f7" },
  { border: "border-slate-200", bg: "bg-slate-50/60", text: "text-slate-700", ring: "ring-slate-300", dot: "#64748b" },
];

const INCENTIVE_COLORS = [
  { border: "border-emerald-200", bg: "bg-emerald-50/60", text: "text-emerald-700", ring: "ring-emerald-300", dot: "#10b981" },
  { border: "border-amber-200", bg: "bg-amber-50/60", text: "text-amber-700", ring: "ring-amber-300", dot: "#f59e0b" },
  { border: "border-rose-200", bg: "bg-rose-50/60", text: "text-rose-700", ring: "ring-rose-300", dot: "#f43f5e" },
  { border: "border-teal-200", bg: "bg-teal-50/60", text: "text-teal-700", ring: "ring-teal-300", dot: "#14b8a6" },
  { border: "border-sky-200", bg: "bg-sky-50/60", text: "text-sky-700", ring: "ring-sky-300", dot: "#0284c7" },
  { border: "border-orange-200", bg: "bg-orange-50/60", text: "text-orange-700", ring: "ring-orange-300", dot: "#ea580c" },
];

const normalizeDate = (d) => {
  if (!d) return "";
  const str = String(d).trim();
  if (!str) return "";

  const monthMap = {
    jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
    jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12",
  };

  const customMatch = str.match(/^(\d{1,2})[-/ ]([a-zA-Z]{3,})[-/ ](\d{4})$/);
  if (customMatch) {
    const dd = customMatch[1].padStart(2, "0");
    const monStr = customMatch[2].substring(0, 3).toLowerCase();
    const mm = monthMap[monStr] || "01";
    const yyyy = customMatch[3];
    return `${yyyy}-${mm}-${dd}`;
  }

  const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const yyyy = isoMatch[1];
    const mm = isoMatch[2].padStart(2, "0");
    const dd = isoMatch[3].padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }

  const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const dd = dmyMatch[1].padStart(2, "0");
    const mm = dmyMatch[2].padStart(2, "0");
    const yyyy = dmyMatch[3];
    return `${yyyy}-${mm}-${dd}`;
  }

  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    const yyyy = parsed.getFullYear();
    const mm = String(parsed.getMonth() + 1).padStart(2, "0");
    const dd = String(parsed.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }

  return str.toLowerCase();
};

const findInMap = (map, name) => {
  if (!name || !map) return "";
  const norm = String(name).trim().toLowerCase();
  if (map[norm]) return map[norm];

  const nameParts = norm.split(/\s+/).filter(Boolean);
  for (const [k, v] of Object.entries(map)) {
    if (!k || !v) continue;
    const mapKey = k.toLowerCase().trim();
    if (mapKey === norm || norm.includes(mapKey) || mapKey.includes(norm)) {
      return v;
    }
    if (nameParts.length > 0 && (mapKey === nameParts[0] || mapKey.startsWith(nameParts[0]))) {
      return v;
    }
  }
  return "";
};

const DepartmentDashboard = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [rawLiveRows, setRawLiveRows] = useState([]);
  const [rawHistoryRows, setRawHistoryRows] = useState([]);
  const [selectedWeekKey, setSelectedWeekKey] = useState("");
  const [departmentScores, setDepartmentScores] = useState([]);
  const [historyRecords, setHistoryRecords] = useState([]);
  const [masterMaps, setMasterMaps] = useState({
    departmentMap: {},
    imageMap: {},
    designationMap: {},
    firmMap: {},
    incentiveMap: {},
    phoneMap: {},
    reportedByMap: {},
    onTimeMap: {},
  });

  const [selectedDepartment, setSelectedDepartment] = useState("");
  const [selectedDesignation, setSelectedDesignation] = useState("");
  const [selectedFirm, setSelectedFirm] = useState("");
  const [selectedIncentiveCategory, setSelectedIncentiveCategory] = useState("");
  const [selectedCategory, setSelectedCategory] = useState(CATEGORY_KEYS.MIS);
  const [performanceFilter, setPerformanceFilter] = useState("all");
  const [searchName, setSearchName] = useState("");
  const [sortConfig, setSortConfig] = useState({ key: "completionPct", dir: "desc" });
  const [selectedStaff, setSelectedStaff] = useState(null);

  // Lock body scroll while the staff detail modal is open
  useEffect(() => {
    document.body.style.overflow = selectedStaff ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [selectedStaff]);

  useEffect(() => {
    // `silent` skips the loading spinner — used for the background revalidate
    // below so a stale cache doesn't visibly flash before fresh data lands.
    const fetchData = async (forceRefresh = false, silent = false) => {
      try {
        if (!silent) setLoading(true);
        const sheets = await fetchMultipleSheets([
          'For Records',
          'Master',
          'Department Score Graph',
          'Data',
          'Records'
        ], { forceRefresh });

        const result = sheets['For Records'] || { success: false, data: [] };
        const masterResult = sheets['Master'] || { success: false, data: [] };
        const deptScoreResult = sheets['Department Score Graph'] || { success: false, data: [] };
        const dataResult = sheets['Data'] || { success: false, data: [] };
        const historyResult = sheets['Records'] || { success: false, data: [] };

        if (deptScoreResult.success && Array.isArray(deptScoreResult.data)) {
          const parsedDeptScores = deptScoreResult.data
            .slice(1)
            .filter((row) => row[0])
            .map((row) => ({
              name: row[0],
              workNotDonePct: parseFloat(row[1]) || 0,
              notDoneOnTimePct: parseFloat(row[2]) || 0,
              pendingWorks: parseInt(row[3]) || 0,
            }));
          setDepartmentScores(parsedDeptScores);
        }

        // Build image, designation, department, phone, reportedBy, firm, and incentive maps
        const designationMap = {};
        const departmentMap = {};
        const imageMap = {};
        const phoneMap = {};
        const reportedByMap = {};
        const firmMap = {};
        const incentiveMap = {};
        const onTimeMap = {};

        // Extract Incentive Category and Firm Name from Data sheet
        if (dataResult.success && Array.isArray(dataResult.data)) {
          const headerRow = dataResult.data[0] || [];
          let incentiveColIdx = headerRow.findIndex((h) => h && String(h).trim().toLowerCase() === "incentive category");
          if (incentiveColIdx === -1) incentiveColIdx = 21;
          let firmColIdx = headerRow.findIndex((h) => h && String(h).trim().toLowerCase() === "firm name");
          if (firmColIdx === -1) firmColIdx = 22;

          // Column K (index 10) = Target, Column U (index 20) = Actual On Time, per task row.
          // A person has one row per FMS/task, each with its own target size, so a
          // plain average of each row's "% Work Not Done On Time" (Column N) over-
          // weights small tasks. Instead we sum Target and Actual On Time across all
          // of a person's rows and derive one target-weighted on-time % from the
          // totals — this is what the sheet's own Column N formula does per row
          // ((Actual On Time - Target) / Target * 100), just aggregated correctly.
          const onTimeAcc = {};

          dataResult.data.slice(1).forEach((row) => {
            const pName = row[4] ? String(row[4]).trim().toLowerCase() : "";
            const cat = row[incentiveColIdx] ? String(row[incentiveColIdx]).trim() : "";
            const firm = row[firmColIdx] ? String(row[firmColIdx]).trim() : "";
            if (pName && cat && !incentiveMap[pName]) {
              incentiveMap[pName] = cat;
            }
            if (pName && firm && !firmMap[pName]) {
              firmMap[pName] = firm;
            }

            if (pName) {
              const targetVal = parseFloat(String(row[10]).replace(/,/g, "")) || 0;
              const actualOnTimeVal = parseFloat(String(row[20]).replace(/,/g, "")) || 0;
              if (!onTimeAcc[pName]) onTimeAcc[pName] = { sumTarget: 0, sumActualOnTime: 0 };
              onTimeAcc[pName].sumTarget += targetVal;
              onTimeAcc[pName].sumActualOnTime += actualOnTimeVal;
            }
          });

          Object.keys(onTimeAcc).forEach((pName) => {
            const { sumTarget, sumActualOnTime } = onTimeAcc[pName];
            const pct = sumTarget > 0 ? (sumActualOnTime / sumTarget) * 100 : 0;
            // Clamp for display sanity; a data anomaly could push Actual On Time
            // above Target and produce >100%.
            onTimeMap[pName] = Math.min(100, Math.max(0, pct));
          });
        }

        // Master sheet mappings
        if (masterResult.success && Array.isArray(masterResult.data)) {
          const masterHeader = masterResult.data[0] || [];
          let masterIncentiveIdx = masterHeader.findIndex((h) => h && String(h).trim().toLowerCase() === "incentive category");
          if (masterIncentiveIdx === -1) masterIncentiveIdx = 10;
          let masterFirmIdx = masterHeader.findIndex((h) => h && String(h).trim().toLowerCase() === "firm name");
          if (masterFirmIdx === -1) masterFirmIdx = 8;

          masterResult.data.slice(1).forEach((row) => {
            const name = row[0] ? String(row[0]).trim().toLowerCase() : "";
            const department = row[2] ? String(row[2]).trim() : "";
            const designation = row[3] ? String(row[3]).trim() : "";
            const imageUrl = row[4];
            const phone = row[1] ? String(row[1]).trim() : "";
            const reportedBy = row[9] ? String(row[9]).trim().toLowerCase() : "";
            const firmName = row[masterFirmIdx] ? String(row[masterFirmIdx]).trim() : "";
            const masterIncentive = row[masterIncentiveIdx] ? String(row[masterIncentiveIdx]).trim() : "";

            if (name) {
              if (imageUrl) imageMap[name] = imageUrl;
              if (designation) designationMap[name] = designation;
              if (department) departmentMap[name] = department;
              if (phone) phoneMap[name] = phone;
              if (reportedBy) reportedByMap[name] = reportedBy;
              if (firmName && !firmMap[name]) firmMap[name] = firmName;
              if (masterIncentive && !incentiveMap[name]) {
                incentiveMap[name] = masterIncentive;
              }
            }
          });
        }

        setMasterMaps({
          departmentMap,
          imageMap,
          designationMap,
          firmMap,
          incentiveMap,
          phoneMap,
          reportedByMap,
          onTimeMap,
        });

        // Store live rows (sheet=For Records)
        let liveRows = [];
        if (result.success && Array.isArray(result.data) && result.data.length > 2) {
          liveRows = result.data.slice(2).filter((row) => row[2] && String(row[2]).trim() !== "");
          setRawLiveRows(liveRows);
        }

        // Store history rows (sheet=Records)
        let histRows = [];
        if (historyResult.success && Array.isArray(historyResult.data) && historyResult.data.length > 1) {
          histRows = historyResult.data.slice(1).filter((row) => row[2] && String(row[2]).trim() !== "");
          setRawHistoryRows(histRows);

          const parsedHistory = histRows.map((row, idx) => ({
            id: `hist-${idx}`,
            dateStart: row[0] || "",
            dateEnd: row[1] || "",
            name: row[2] || "",
            target: parseFloat(String(row[3]).replace(/,/g, '')) || 0,
            actualWorkDone: parseFloat(String(row[4]).replace(/,/g, '')) || 0,
            totalWorkDone: parseFloat(String(row[7]).replace(/,/g, '')) || 0,
            weekPending: parseFloat(String(row[8]).replace(/,/g, '')) || 0,
            allPendingTillDate: parseFloat(String(row[9]).replace(/,/g, '')) || 0,
          }));
          setHistoryRecords(parsedHistory);
        }

        // Default week selection: always prefer the live "For Records" sheet
        // when it has data. "Records" is a periodic archive/backup of "For
        // Records" and can fall behind — e.g. a person added to the live
        // sheet after the last archive run won't be in "Records" yet for
        // that same week, understating headcount/totals if it were shown by
        // default (previously this defaulted to "Records" on Sun/Mon, which
        // caused exactly that mismatch). "Records" stays picklable from the
        // week dropdown for anyone who wants a past closed week.
        // Uses the functional setState form (prev => prev || ...) so the
        // background silent revalidate below never clobbers a week the user
        // has since picked from the dropdown — the default is only applied
        // once, while selectedWeekKey is still empty.
        if (liveRows.length > 0) {
          setSelectedWeekKey((prev) => prev || "live");
        } else if (histRows.length > 0) {
          const uniqueDates = [...new Set(histRows.map((r) => r[0]))].filter(Boolean);
          uniqueDates.sort((a, b) => normalizeDate(b).localeCompare(normalizeDate(a)));
          setSelectedWeekKey((prev) => prev || uniqueDates[0] || "");
        }
      } catch (error) {
        console.error("Error fetching department dashboard data:", error);
      } finally {
        if (!silent) setLoading(false);
      }
    };

    // 1. Instant paint from cache (or network if cache is empty/expired).
    fetchData(false, false);

    // 2. Silent background revalidate: the sheet cache lives for 5 minutes
    // (see sheetService.js), so anyone editing the sheet just before this
    // page was opened would otherwise show up as "missing" until the cache
    // naturally expires. Bypassing the cache here shortly after mount keeps
    // the view accurate without a visible reload or a manual refresh button
    // (this page doesn't have one).
    const revalidateTimer = setTimeout(() => {
      fetchData(true, true);
    }, 1200);

    // Keep polling silently every 5 minutes for as long as this page stays
    // open, so a new employee added to the sheet shows up here without the
    // user needing to reload the tab.
    const pollInterval = setInterval(() => {
      fetchData(true, true);
    }, 5 * 60 * 1000);

    return () => {
      clearTimeout(revalidateTimer);
      clearInterval(pollInterval);
    };
  }, [user]);

  // Available weeks list from both Live (For Records) and Historical (Records)
  const availableWeeks = useMemo(() => {
    const list = [];
    const seen = new Set();

    // 1. Live week option from For Records
    if (rawLiveRows && rawLiveRows.length > 0) {
      const firstRow = rawLiveRows.find((r) => r[0] && r[2]);
      if (firstRow) {
        const dStart = String(firstRow[0] || "").trim();
        const dEnd = String(firstRow[1] || "").trim();
        const label = dEnd ? `${dStart} to ${dEnd}` : dStart;
        list.push({
          key: "live",
          dateStart: dStart,
          dateEnd: dEnd,
          label: label,
          isLive: true,
          sortKey: normalizeDate(dStart),
        });
        seen.add(normalizeDate(dStart));
      }
    }

    // 2. Historical weeks from Records
    if (rawHistoryRows && rawHistoryRows.length > 0) {
      const weekMap = new Map();
      rawHistoryRows.forEach((r) => {
        const dStart = String(r[0] || "").trim();
        const dEnd = String(r[1] || "").trim();
        if (!dStart || !r[2]) return;
        const norm = normalizeDate(dStart);
        if (!weekMap.has(dStart)) {
          weekMap.set(dStart, {
            key: dStart,
            dateStart: dStart,
            dateEnd: dEnd,
            label: dEnd ? `${dStart} to ${dEnd}` : dStart,
            isLive: false,
            sortKey: norm,
          });
        } else {
          const existing = weekMap.get(dStart);
          if (!existing.dateEnd && dEnd) {
            existing.dateEnd = dEnd;
            existing.label = `${dStart} to ${dEnd}`;
          }
        }
      });

      const sortedHistory = Array.from(weekMap.values()).sort((a, b) =>
        b.sortKey.localeCompare(a.sortKey)
      );

      sortedHistory.forEach((item) => {
        list.push(item);
      });
    }

    return list;
  }, [rawLiveRows, rawHistoryRows]);

  // Compute active employees dynamically according to selected week
  const allWeekEmployees = useMemo(() => {
    let activeRows = [];

    if (selectedWeekKey === "live" || (!selectedWeekKey && rawLiveRows.length > 0)) {
      activeRows = rawLiveRows;
    } else if (selectedWeekKey && rawHistoryRows.length > 0) {
      const normSelected = normalizeDate(selectedWeekKey);
      activeRows = rawHistoryRows.filter((r) => normalizeDate(r[0]) === normSelected);
      // Fallback if no matching by normalizeDate
      if (activeRows.length === 0) {
        activeRows = rawHistoryRows.filter((r) => String(r[0]).trim() === String(selectedWeekKey).trim());
      }

      // "Records" is a periodic archive/backup of "For Records" and can fall
      // behind — someone added to the live sheet after the last archive run
      // won't be in "Records" yet for that same week. If the picked
      // historical week is actually the same calendar week the live sheet is
      // currently showing (both can appear as separate, identical-looking
      // dropdown options), patch in anyone present in "For Records" but
      // missing here, so the two options don't silently disagree.
      if (rawLiveRows.length > 0) {
        const liveWeekStart = String(rawLiveRows[0]?.[0] || "").trim();
        if (liveWeekStart && normalizeDate(liveWeekStart) === normSelected) {
          const namesInActiveRows = new Set(
            activeRows.map((r) => (r[2] ? String(r[2]).trim().toLowerCase() : "")).filter(Boolean)
          );
          const missingLiveRows = rawLiveRows.filter((r) => {
            const n = r[2] ? String(r[2]).trim().toLowerCase() : "";
            return n && !namesInActiveRows.has(n);
          });
          if (missingLiveRows.length > 0) {
            activeRows = [...activeRows, ...missingLiveRows];
          }
        }
      }
    }

    // Fallback if empty
    if (!activeRows || activeRows.length === 0) {
      activeRows = rawLiveRows.length > 0 ? rawLiveRows : rawHistoryRows;
    }

    if (!activeRows || activeRows.length === 0) return [];

    return activeRows
      .filter((row) => row[2] && String(row[2]).trim() !== "")
      .map((row, index) => {
        const empName = row[2] ? String(row[2]).trim() : "Unknown";
        const normalizedName = empName.toLowerCase();
        const rawImageUrl = findInMap(masterMaps.imageMap, normalizedName);
        const finalImageUrl = rawImageUrl ? getDisplayableImageUrl(rawImageUrl) : null;

        // Incentive Category / Department / Firm always come from the Master
        // (and Data sheet as fallback) name-based maps, never from a fixed
        // column index on the weekly row. "For Records" and "Records" use
        // different column layouts, and index 10/11/21/22 land on different
        // fields in each (e.g. "For Records" has next-cycle Start/End Date at
        // 10/11, not category/department) — reading them directly as a
        // shortcut silently mis-categorized every live-week employee as
        // "Other" and showed a date string as their department.
        const resolvedIncentive = findInMap(masterMaps.incentiveMap, normalizedName) || "";
        const resolvedFirm = findInMap(masterMaps.firmMap, normalizedName) || "";
        const resolvedDept = findInMap(masterMaps.departmentMap, normalizedName) || "";
        const resolvedDesig = findInMap(masterMaps.designationMap, normalizedName) || "";
        const resolvedPhone = findInMap(masterMaps.phoneMap, normalizedName) || "";
        // Data sheet Columns K (Target) & U (Actual On Time): target-weighted % of
        // tasks completed on time, across all of this person's task rows.
        const onTimePct = masterMaps.onTimeMap?.[normalizedName] ?? 0;

        return {
          id: `dept-emp-${index}`,
          dateStart: row[0] || "",
          dateEnd: row[1] || "",
          name: empName,
          designation: resolvedDesig,
          department: resolvedDept,
          firm: resolvedFirm,
          incentiveCategory: resolvedIncentive,
          phone: resolvedPhone,
          image: finalImageUrl,
          target: parseFloat(String(row[3]).replace(/,/g, '')) || 0,
          actualWorkDone: parseFloat(String(row[4]).replace(/,/g, '')) || 0,
          workNotDone: row[5] || "0%",
          workNotDoneOnTime: row[6] || "0%",
          totalWorkDone: parseFloat(String(row[7]).replace(/,/g, '')) || 0,
          weekPending: parseFloat(String(row[8]).replace(/,/g, '')) || 0,
          allPendingTillDate: parseFloat(String(row[9]).replace(/,/g, '')) || 0,
          onTimePct,
        };
      });

  }, [selectedWeekKey, rawLiveRows, rawHistoryRows, masterMaps]);

  // Keep personal tables and totals restricted independently of peer rankings.
  const employees = useMemo(() => {
    const isAdmin = user && (user.role === "admin" || user.role === "superadmin");
    const isHod = user && user.role === "hod";
    const lowerName = (user?.name || "").toLowerCase().trim();
    const lowerId = (user?.id || "").toLowerCase().trim();

    return isAdmin
      ? allWeekEmployees
      : isHod
      ? allWeekEmployees.filter((emp) => {
          const empLowerName = emp.name.toLowerCase().trim();
          const empManager = masterMaps.reportedByMap[empLowerName] || "";
          return empLowerName === lowerName || empManager === lowerName || empManager === lowerId;
        })
      : allWeekEmployees.filter((emp) => emp.name.toLowerCase().trim() === lowerName);
  }, [allWeekEmployees, masterMaps, user]);

  // Category counts across all employees
  const categoryCounts = useMemo(() => {
    const counts = {
      [CATEGORY_KEYS.MIS]: 0,
      [CATEGORY_KEYS.NON_MIS]: 0,
      [CATEGORY_KEYS.OTHER]: 0,
    };
    employees.forEach((emp) => {
      if (!emp.incentiveCategory) return;
      const cat = categorizeByBasis(emp.incentiveCategory);
      if (counts[cat] !== undefined) {
        counts[cat]++;
      } else {
        counts[CATEGORY_KEYS.OTHER]++;
      }
    });
    return counts;
  }, [employees]);

  // Filter employees by the selected Category tab
  const categoryFilteredEmployees = useMemo(() => {
    return employees.filter((emp) => {
      if (!emp.incentiveCategory) return false;
      const cat = categorizeByBasis(emp.incentiveCategory);
      return cat === selectedCategory;
    });
  }, [employees, selectedCategory]);

  const rankingEmployees = useMemo(
    () => getDepartmentRankingEmployees(allWeekEmployees, employees, user, {
      category: selectedCategory,
      department: selectedDepartment,
      firm: selectedFirm,
      incentiveCategory: selectedIncentiveCategory,
    }).map((emp) => {
          const completionPct =
            emp.target > 0 ? Math.round((emp.actualWorkDone / emp.target) * 100) : emp.actualWorkDone > 0 ? 100 : 0;
          return { ...emp, completionPct };
        }),
    [allWeekEmployees, employees, user, selectedCategory, selectedDepartment, selectedFirm, selectedIncentiveCategory]
  );

  const rankingHistoryRecords = useMemo(() => {
    const enriched = historyRecords.map((record) => ({
      ...record,
      department: findInMap(masterMaps.departmentMap, record.name),
      firm: findInMap(masterMaps.firmMap, record.name),
      incentiveCategory: findInMap(masterMaps.incentiveMap, record.name),
    }));
    return getDepartmentRankingEmployees(enriched, employees, user, {
      category: selectedCategory,
      department: selectedDepartment,
      firm: selectedFirm,
      incentiveCategory: selectedIncentiveCategory,
    });
  }, [historyRecords, masterMaps, employees, user, selectedCategory, selectedDepartment, selectedFirm, selectedIncentiveCategory]);

  const employeesWithStats = useMemo(
    () =>
      categoryFilteredEmployees.map((emp) => {
        const completionPct =
          emp.target > 0 ? Math.round((emp.actualWorkDone / emp.target) * 100) : emp.actualWorkDone > 0 ? 100 : 0;
        return { ...emp, completionPct };
      }),
    [categoryFilteredEmployees]
  );

  const uniqueDesignations = useMemo(
    () => [...new Set(employeesWithStats.map((e) => e.designation).filter(Boolean))].sort(),
    [employeesWithStats]
  );

  const uniqueFirms = useMemo(
    () => [...new Set(employeesWithStats.map((e) => e.firm).filter(Boolean))].sort(),
    [employeesWithStats]
  );

  const uniqueIncentiveCategories = useMemo(
    () => [...new Set(employeesWithStats.map((e) => e.incentiveCategory).filter(Boolean))].sort(),
    [employeesWithStats]
  );

  // Firm-wise Aggregation
  const firmAgg = useMemo(() => {
    const byFirm = {};
    employeesWithStats.forEach((emp) => {
      const f = emp.firm || "Unassigned";
      if (!byFirm[f]) {
        byFirm[f] = { firm: f, staffCount: 0, target: 0, actual: 0, pending: 0, employees: [] };
      }
      byFirm[f].staffCount += 1;
      byFirm[f].target += emp.target;
      byFirm[f].actual += emp.actualWorkDone;
      byFirm[f].pending += emp.allPendingTillDate;
      byFirm[f].employees.push(emp);
    });

    return Object.values(byFirm)
      .map((f) => {
        const completionPct = f.target > 0 ? Math.round((f.actual / f.target) * 100) : f.actual > 0 ? 100 : 0;
        return { ...f, completionPct };
      })
      .sort((a, b) => b.staffCount - a.staffCount);
  }, [employeesWithStats]);

  // Incentive Category-wise Aggregation
  const incentiveAgg = useMemo(() => {
    const byIncentive = {};
    employeesWithStats.forEach((emp) => {
      const inc = emp.incentiveCategory || "Unassigned";
      if (!byIncentive[inc]) {
        byIncentive[inc] = { category: inc, staffCount: 0, target: 0, actual: 0, pending: 0, employees: [] };
      }
      byIncentive[inc].staffCount += 1;
      byIncentive[inc].target += emp.target;
      byIncentive[inc].actual += emp.actualWorkDone;
      byIncentive[inc].pending += emp.allPendingTillDate;
      byIncentive[inc].employees.push(emp);
    });

    return Object.values(byIncentive)
      .map((inc) => {
        const completionPct = inc.target > 0 ? Math.round((inc.actual / inc.target) * 100) : inc.actual > 0 ? 100 : 0;
        return { ...inc, completionPct };
      })
      .sort((a, b) => b.staffCount - a.staffCount);
  }, [employeesWithStats]);

  // Scope to selected Firm and Incentive Category
  const scopedEmployees = useMemo(() => {
    return employeesWithStats.filter((emp) => {
      const matchesFirm = selectedFirm === "" || emp.firm === selectedFirm;
      const matchesIncentive = selectedIncentiveCategory === "" || emp.incentiveCategory === selectedIncentiveCategory;
      return matchesFirm && matchesIncentive;
    });
  }, [employeesWithStats, selectedFirm, selectedIncentiveCategory]);

  // Department Aggregation
  const departmentAgg = useMemo(() => {
    const byDept = {};
    scopedEmployees.forEach((emp) => {
      const dept = emp.department || "Unassigned";
      if (!byDept[dept]) {
        byDept[dept] = { department: dept, staffCount: 0, target: 0, actual: 0, pending: 0, employees: [] };
      }
      byDept[dept].staffCount += 1;
      byDept[dept].target += emp.target;
      byDept[dept].actual += emp.actualWorkDone;
      byDept[dept].pending += emp.allPendingTillDate;
      byDept[dept].employees.push(emp);
    });

    return Object.values(byDept)
      .map((d) => {
        const completionPct = d.target > 0 ? Math.round((d.actual / d.target) * 100) : d.actual > 0 ? 100 : 0;
        const topPerformer = rankingEmployees.filter((emp) => emp.department === d.department).sort((a, b) => {
          const aDone100 = (a.completionPct || 0) >= 100;
          const bDone100 = (b.completionPct || 0) >= 100;
          if (aDone100 !== bDone100) return aDone100 ? -1 : 1;
          if (aDone100 && bDone100) {
            if ((b.onTimePct || 0) !== (a.onTimePct || 0)) return (b.onTimePct || 0) - (a.onTimePct || 0);
            if ((a.allPendingTillDate || 0) !== (b.allPendingTillDate || 0)) return (a.allPendingTillDate || 0) - (b.allPendingTillDate || 0);
            return (b.actualWorkDone || 0) - (a.actualWorkDone || 0);
          }
          if ((b.completionPct || 0) !== (a.completionPct || 0)) return (b.completionPct || 0) - (a.completionPct || 0);
          if ((b.onTimePct || 0) !== (a.onTimePct || 0)) return (b.onTimePct || 0) - (a.onTimePct || 0);
          if ((a.allPendingTillDate || 0) !== (b.allPendingTillDate || 0)) return (a.allPendingTillDate || 0) - (b.allPendingTillDate || 0);
          return (b.actualWorkDone || 0) - (a.actualWorkDone || 0);
        })[0];
        return { ...d, completionPct, topPerformer };
      })
      .sort((a, b) => b.staffCount - a.staffCount);
  }, [scopedEmployees, rankingEmployees]);

  const overallStats = useMemo(() => {
    const totalStaff = scopedEmployees.length;
    const totalTarget = scopedEmployees.reduce((s, e) => s + e.target, 0);
    const totalActual = scopedEmployees.reduce((s, e) => s + e.actualWorkDone, 0);
    const totalPending = scopedEmployees.reduce((s, e) => s + e.allPendingTillDate, 0);
    const completionPct = totalTarget > 0 ? Math.round((totalActual / totalTarget) * 100) : 0;
    return {
      totalDepartments: departmentAgg.length,
      totalFirms: firmAgg.length,
      totalIncentiveCategories: incentiveAgg.length,
      totalStaff,
      totalTarget,
      totalActual,
      completionPct,
      totalPending,
    };
  }, [scopedEmployees, departmentAgg, firmAgg, incentiveAgg]);

  const departmentWorkloadLabels = useMemo(() => departmentAgg.map((d) => d.department), [departmentAgg]);
  const departmentWorkloadTarget = useMemo(() => departmentAgg.map((d) => d.target), [departmentAgg]);
  const departmentWorkloadActual = useMemo(() => departmentAgg.map((d) => d.actual), [departmentAgg]);
  const departmentStaffCounts = useMemo(() => departmentAgg.map((d) => d.staffCount), [departmentAgg]);

  const departmentScoresLabels = useMemo(() => departmentScores.map((d) => d.name), [departmentScores]);
  const departmentScoresPending = useMemo(() => departmentScores.map((d) => d.pendingWorks), [departmentScores]);
  const departmentScoresNotDone = useMemo(() => departmentScores.map((d) => d.workNotDonePct), [departmentScores]);
  const departmentScoresNotDoneOnTime = useMemo(
    () => departmentScores.map((d) => d.notDoneOnTimePct),
    [departmentScores]
  );

  const filteredStaff = useMemo(() => {
    let list = employeesWithStats.filter((emp) => {
      const matchesFirm = !selectedFirm || emp.firm === selectedFirm;
      const matchesIncentive = !selectedIncentiveCategory || emp.incentiveCategory === selectedIncentiveCategory;
      const matchesDept = !selectedDepartment || emp.department === selectedDepartment;
      const matchesDesignation = !selectedDesignation || emp.designation === selectedDesignation;
      const matchesName = !searchName || emp.name.toLowerCase().includes(searchName.toLowerCase());
      const matchesPerformance =
        performanceFilter === "best"
          ? emp.completionPct >= 100
          : performanceFilter === "average"
          ? emp.completionPct >= 80 && emp.completionPct < 100
          : performanceFilter === "attention"
          ? emp.completionPct < 80
          : performanceFilter === "pending"
          ? emp.allPendingTillDate > 0
          : true;
      return matchesFirm && matchesIncentive && matchesDept && matchesDesignation && matchesName && matchesPerformance;
    });

    const { key, dir } = sortConfig;
    list = [...list].sort((a, b) => {
      let av = a[key];
      let bv = b[key];
      if (typeof av === "string") {
        return dir === "asc" ? av.localeCompare(bv) : bv.localeCompare(av);
      }
      return dir === "asc" ? av - bv : bv - av;
    });

    return list;
  }, [
    employeesWithStats,
    selectedFirm,
    selectedIncentiveCategory,
    selectedDepartment,
    selectedDesignation,
    searchName,
    performanceFilter,
    sortConfig,
  ]);

  const hasActiveFilters =
    selectedDepartment ||
    selectedDesignation ||
    selectedFirm ||
    selectedIncentiveCategory ||
    searchName ||
    performanceFilter !== "all";

  const clearFilters = () => {
    setSelectedDepartment("");
    setSelectedDesignation("");
    setSelectedFirm("");
    setSelectedIncentiveCategory("");
    setSearchName("");
    setPerformanceFilter("all");
  };

  const handleSort = (key) => {
    setSortConfig((prev) =>
      prev.key === key ? { key, dir: prev.dir === "asc" ? "desc" : "asc" } : { key, dir: "desc" }
    );
  };

  const SortIcon = ({ column }) => {
    if (sortConfig.key !== column) return null;
    return sortConfig.dir === "asc" ? (
      <ChevronUp className="inline w-3 h-3 ml-0.5" />
    ) : (
      <ChevronDown className="inline w-3 h-3 ml-0.5" />
    );
  };

  const pillColor = (pct) =>
    pct >= 100 ? "bg-green-100 text-green-800" : pct >= 80 ? "bg-yellow-100 text-yellow-800" : "bg-red-100 text-red-800";

  const pendingPillColor = (val) =>
    val === 0 ? "bg-green-100 text-green-800" : val <= 3 ? "bg-yellow-100 text-yellow-800" : "bg-red-100 text-red-800";

  const activeWeekInfo = useMemo(() => {
    const currentOption = availableWeeks.find((w) => w.key === selectedWeekKey);
    if (currentOption) {
      return {
        isLive: currentOption.isLive,
        label: currentOption.label,
        type: currentOption.isLive ? "Live Active Week" : "Week Record",
      };
    }
    const firstWithDate = employees.find((e) => e.dateStart);
    if (firstWithDate && firstWithDate.dateStart) {
      return {
        isLive: false,
        label: firstWithDate.dateEnd ? `${firstWithDate.dateStart} to ${firstWithDate.dateEnd}` : firstWithDate.dateStart,
        type: "Week Record",
      };
    }
    return {
      isLive: false,
      label: "",
      type: "Week Record",
    };
  }, [availableWeeks, selectedWeekKey, employees]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-3 space-y-5 md:space-y-6 md:p-4 lg:p-6">
      {/* Header */}
      <div className="flex flex-col gap-3 justify-between items-start lg:flex-row lg:items-center">
        <div>
          <h1 className="text-xl font-bold text-gray-900 md:text-2xl flex items-center gap-2">
            <Building2 className="w-6 h-6 text-indigo-600" />
            Department Dashboard
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">Department-wise, firm-wise &amp; category-wise performance overview</p>
        </div>

        {/* Date Selector Dropdown */}
        <div className="flex items-center gap-3 flex-wrap">
          {availableWeeks.length > 0 && (
            <div className="flex items-center gap-2.5 bg-white border border-indigo-200 hover:border-indigo-400 rounded-xl px-3.5 py-1.5 shadow-xs transition-all">
              <Calendar className="w-4 h-4 text-indigo-600 flex-shrink-0" />
              <div className="flex flex-col">
                <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 leading-none">
                  Select Week / Date
                </span>
                <select
                  value={selectedWeekKey}
                  onChange={(e) => setSelectedWeekKey(e.target.value)}
                  className="text-xs sm:text-sm font-semibold text-gray-800 bg-transparent border-none outline-none cursor-pointer focus:ring-0 pr-4 py-0.5"
                >
                  {availableWeeks.map((w) => (
                    <option key={w.key} value={w.key}>
                      {w.isLive ? `🔴 ${w.label} (Live)` : `📅 ${w.label}`}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {activeWeekInfo.label && (
            <div
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border ${
                activeWeekInfo.isLive
                  ? "bg-rose-50 border-rose-200 text-rose-800"
                  : "bg-indigo-50 border-indigo-200 text-indigo-900"
              } shadow-2xs`}
            >
              <span className={`w-2 h-2 rounded-full ${activeWeekInfo.isLive ? "bg-rose-500 animate-pulse" : "bg-indigo-600"}`} />
              <span className="font-bold uppercase tracking-wider text-[11px]">{activeWeekInfo.type}:</span>
              <span className="font-bold">{activeWeekInfo.label}</span>
            </div>
          )}
        </div>
      </div>

      {/* Category Tabs */}
      <CategoryTabs
        activeCategory={selectedCategory}
        onSelectCategory={setSelectedCategory}
        counts={categoryCounts}
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatsCard title="Departments" value={overallStats.totalDepartments} icon={Building2} color="purple" />
        <StatsCard title="Total Staff" value={overallStats.totalStaff} icon={Users} color="blue" />
        <StatsCard title="Overall Completion" value={`${overallStats.completionPct}%`} icon={TrendingUp} color="green" />
        <StatsCard title="Total Pending" value={overallStats.totalPending} icon={Clock} color="amber" />
      </div>

      {/* Overall Top Performers Leaderboard Report */}
      <OverallTopPerformersReport
        employees={rankingEmployees}
        selectedWeekLabel={activeWeekInfo.label}
        isLiveWeek={activeWeekInfo.isLive}
        onSelectStaff={(staff) => setSelectedStaff(staff)}
      />

      {/* 1. Firm-wise Boxes Section */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 md:p-5">
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <Briefcase className="w-5 h-5 text-indigo-600" />
            <h3 className="text-base font-bold text-gray-900">Firm-wise Overview</h3>
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
              Total: {firmAgg.length} Firms • {firmAgg.reduce((s, f) => s + f.staffCount, 0)} Staff
            </span>
            {activeWeekInfo.label && (
              <span className="text-xs font-medium px-2 py-0.5 rounded bg-gray-100 text-gray-600 border border-gray-200">
                Week: {activeWeekInfo.label}
              </span>
            )}
          </div>
          {selectedFirm && (
            <button
              onClick={() => setSelectedFirm("")}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 rounded-md transition-colors"
            >
              Clear Firm Filter ({selectedFirm})
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {firmAgg.map((f, idx) => {
            const isActive = selectedFirm === f.firm;
            const theme = FIRM_COLORS[idx % FIRM_COLORS.length];
            return (
              <button
                key={f.firm}
                onClick={() => setSelectedFirm(isActive ? "" : f.firm)}
                className={`text-left p-3.5 rounded-xl border transition-all flex flex-col justify-between ${
                  isActive
                    ? "border-indigo-600 ring-2 ring-indigo-300 bg-indigo-50/40 shadow-md"
                    : "border-gray-200 bg-white hover:border-indigo-300 hover:shadow-sm"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                      style={{ backgroundColor: theme.dot }}
                    />
                    <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-100 flex items-center gap-1">
                      <Users className="w-3 h-3" /> {f.staffCount}
                    </span>
                  </div>
                  <h4 className="font-bold text-gray-900 text-sm truncate mb-2" title={f.firm}>
                    {f.firm}
                  </h4>

                  <div className="flex justify-between text-[11px] text-gray-500 mb-1">
                    <span>Completion</span>
                    <span className="font-bold text-gray-800">{f.completionPct}%</span>
                  </div>
                  <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden mb-2.5">
                    <div
                      className={`h-full rounded-full ${
                        f.completionPct >= 100 ? "bg-green-500" : f.completionPct >= 80 ? "bg-amber-500" : "bg-red-500"
                      }`}
                      style={{ width: `${Math.min(100, f.completionPct)}%` }}
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-[11px]">
                  <span className="text-gray-500 font-medium" title="Target / Actual">
                    {f.target}/{f.actual}
                  </span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${pendingPillColor(f.pending)}`}>
                    {f.pending} pend.
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Incentive Category-wise Boxes Section */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 md:p-5">
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <Sparkles className="w-5 h-5 text-emerald-600" />
            <h3 className="text-base font-bold text-gray-900">Incentive Category-wise Overview</h3>
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              Total: {incentiveAgg.length} Categories • {incentiveAgg.reduce((s, inc) => s + inc.staffCount, 0)} Staff
            </span>
            {activeWeekInfo.label && (
              <span className="text-xs font-medium px-2 py-0.5 rounded bg-gray-100 text-gray-600 border border-gray-200">
                Week: {activeWeekInfo.label}
              </span>
            )}
          </div>
          {selectedIncentiveCategory && (
            <button
              onClick={() => setSelectedIncentiveCategory("")}
              className="text-xs font-semibold text-emerald-600 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 rounded-md transition-colors"
            >
              Clear Category Filter ({selectedIncentiveCategory})
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {incentiveAgg.map((inc, idx) => {
            const isActive = selectedIncentiveCategory === inc.category;
            const theme = INCENTIVE_COLORS[idx % INCENTIVE_COLORS.length];
            return (
              <button
                key={inc.category}
                onClick={() => setSelectedIncentiveCategory(isActive ? "" : inc.category)}
                className={`text-left p-3.5 rounded-xl border transition-all flex flex-col justify-between ${
                  isActive
                    ? "border-emerald-600 ring-2 ring-emerald-300 bg-emerald-50/40 shadow-md"
                    : "border-gray-200 bg-white hover:border-emerald-300 hover:shadow-sm"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                      style={{ backgroundColor: theme.dot }}
                    />
                    <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100 flex items-center gap-1">
                      <Users className="w-3 h-3" /> {inc.staffCount}
                    </span>
                  </div>
                  <h4 className="font-bold text-gray-900 text-sm truncate mb-2" title={inc.category}>
                    {inc.category}
                  </h4>

                  <div className="flex justify-between text-[11px] text-gray-500 mb-1">
                    <span>Completion</span>
                    <span className="font-bold text-gray-800">{inc.completionPct}%</span>
                  </div>
                  <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden mb-2.5">
                    <div
                      className={`h-full rounded-full ${
                        inc.completionPct >= 100 ? "bg-green-500" : inc.completionPct >= 80 ? "bg-amber-500" : "bg-red-500"
                      }`}
                      style={{ width: `${Math.min(100, inc.completionPct)}%` }}
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-[11px]">
                  <span className="text-gray-500 font-medium" title="Target / Actual">
                    {inc.target}/{inc.actual}
                  </span>
                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${pendingPillColor(inc.pending)}`}>
                    {inc.pending} pend.
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Department Cards */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 md:p-5">
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <Building2 className="w-5 h-5 text-purple-600" />
            <h3 className="text-base font-bold text-gray-900">Departments Overview</h3>
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
              Total: {departmentAgg.length} Depts • {departmentAgg.reduce((s, d) => s + d.staffCount, 0)} Staff
            </span>
            {activeWeekInfo.label && (
              <span className="text-xs font-medium px-2 py-0.5 rounded bg-gray-100 text-gray-600 border border-gray-200">
                Week: {activeWeekInfo.label}
              </span>
            )}
          </div>
          {selectedDepartment && (
            <button
              onClick={() => setSelectedDepartment("")}
              className="text-xs font-semibold text-purple-600 hover:text-purple-800 bg-purple-50 hover:bg-purple-100 px-2.5 py-1 rounded-md transition-colors"
            >
              Clear Dept Filter ({selectedDepartment})
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {departmentAgg.map((dept, idx) => {
            const isActive = selectedDepartment === dept.department;
            return (
              <button
                key={dept.department}
                onClick={() => setSelectedDepartment(isActive ? "" : dept.department)}
                className={`text-left p-4 rounded-xl border bg-white shadow-sm hover:shadow-md transition-all ${
                  isActive ? "border-indigo-500 ring-2 ring-indigo-200" : "border-gray-200"
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                    style={{ backgroundColor: PALETTE[idx % PALETTE.length] }}
                  />
                  <span className="text-xs font-medium text-gray-500 flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" /> {dept.staffCount}
                  </span>
                </div>
                <h4 className="font-bold text-gray-900 text-sm mb-2 truncate" title={dept.department}>
                  {dept.department}
                </h4>

                <div className="flex justify-between text-xs text-gray-500 mb-1">
                  <span>Completion</span>
                  <span className="font-semibold text-gray-700">{dept.completionPct}%</span>
                </div>
                <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden mb-3">
                  <div
                    className={`h-full rounded-full ${
                      dept.completionPct >= 100 ? "bg-green-500" : dept.completionPct >= 80 ? "bg-amber-500" : "bg-red-500"
                    }`}
                    style={{ width: `${Math.min(100, dept.completionPct)}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="text-gray-500 flex items-center gap-1">
                    <Target className="w-3.5 h-3.5" /> {dept.target}/{dept.actual}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full font-semibold ${pendingPillColor(dept.pending)}`}>
                    {dept.pending} pending
                  </span>
                </div>

                {dept.topPerformer && (
                  <div className="mt-3 pt-2 border-t border-gray-100 flex items-center justify-between gap-1 text-xs text-gray-500 truncate" title={`Top Performer: ${dept.topPerformer.name} (${dept.topPerformer.actualWorkDone} tasks done, ${dept.topPerformer.completionPct}%)`}>
                    <div className="flex items-center gap-1.5 truncate">
                      <Award className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />
                      <span className="truncate font-medium text-gray-700">Top: {dept.topPerformer.name}</span>
                    </div>
                    <span className="text-[11px] font-bold text-green-700 bg-green-50 px-1.5 py-0.5 rounded border border-green-100 flex-shrink-0">
                      {dept.topPerformer.actualWorkDone} Done
                    </span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Weekly Top Performer Comparison (Department-wise: Last Week vs Current Week) */}
      <DepartmentTopPerformerComparison
        currentEmployees={rankingEmployees}
        historyRecords={rankingHistoryRecords}
        departmentMap={masterMaps.departmentMap}
        imageMap={masterMaps.imageMap}
        designationMap={masterMaps.designationMap}
        firmMap={masterMaps.firmMap}
        onSelectStaff={(staff) => setSelectedStaff(staff)}
      />

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 shadow-sm p-4 h-96 flex flex-col overflow-hidden max-w-full">
          <h3 className="text-sm font-semibold text-gray-700 mb-2 flex-shrink-0">Target vs Actual — by Department</h3>
          <div className="flex-1 min-h-0 min-w-0">
            {departmentWorkloadLabels.length > 0 ? (
              <DepartmentWorkloadChart
                labels={departmentWorkloadLabels}
                targetData={departmentWorkloadTarget}
                actualData={departmentWorkloadActual}
              />
            ) : (
              <p className="text-sm text-gray-400 text-center mt-10">No data available</p>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 h-96 flex flex-col overflow-hidden max-w-full">
          <h3 className="text-sm font-semibold text-gray-700 mb-2 flex-shrink-0">Staff Distribution</h3>
          <div className="flex-1 min-h-0 flex items-center justify-center">
            {departmentWorkloadLabels.length > 0 ? (
              <DoughnutChart
                labels={departmentWorkloadLabels}
                data={departmentStaffCounts}
                colors={departmentWorkloadLabels.map((_, i) => PALETTE[i % PALETTE.length])}
              />
            ) : (
              <p className="text-sm text-gray-400 text-center">No data available</p>
            )}
          </div>
        </div>
      </div>

      {departmentScoresLabels.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 h-[520px] flex flex-col overflow-hidden max-w-full">
          <h3 className="text-sm font-semibold text-gray-700 mb-2 flex-shrink-0">Department Score — Pending vs Not-Done %</h3>
          <div className="flex-1 min-h-0 min-w-0">
            <DepartmentScoreChart
              labels={departmentScoresLabels}
              pendingData={departmentScoresPending}
              notDoneData={departmentScoresNotDone}
              notDoneOnTimeData={departmentScoresNotDoneOnTime}
            />
          </div>
        </div>
      )}

      {/* Filters Panel */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 md:p-6">
        <div className="flex flex-col gap-3 justify-between items-start mb-4 sm:flex-row sm:items-center">
          <h3 className="flex gap-2 items-center text-base font-semibold text-gray-900">
            <Filter className="w-4 h-4" />
            Filters
          </h3>
          {hasActiveFilters && (
            <button
              onClick={clearFilters}
              className="px-4 py-2 w-full text-sm font-medium text-gray-600 rounded-md border border-gray-300 transition-colors hover:text-gray-800 hover:bg-gray-50 sm:w-auto"
            >
              Clear All
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-7">
          <select
            value={selectedWeekKey}
            onChange={(e) => setSelectedWeekKey(e.target.value)}
            className="px-3 py-2 text-sm border-2 border-indigo-200 bg-indigo-50/50 text-indigo-900 font-medium rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            {availableWeeks.map((w) => (
              <option key={w.key} value={w.key}>
                {w.isLive ? `🔴 ${w.label} (Live)` : `📅 ${w.label}`}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={searchName}
              onChange={(e) => setSearchName(e.target.value)}
              placeholder="Search staff..."
              className="pl-8 pr-3 py-2 text-sm border border-gray-300 rounded-md w-full focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <select
            value={selectedDepartment}
            onChange={(e) => setSelectedDepartment(e.target.value)}
            className="px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">All Departments</option>
            {departmentAgg.map((d) => (
              <option key={d.department} value={d.department}>
                {d.department}
              </option>
            ))}
          </select>

          <select
            value={selectedDesignation}
            onChange={(e) => setSelectedDesignation(e.target.value)}
            className="px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">All Designations</option>
            {uniqueDesignations.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            value={selectedFirm}
            onChange={(e) => setSelectedFirm(e.target.value)}
            className="px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">All Firms</option>
            {uniqueFirms.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>

          <select
            value={selectedIncentiveCategory}
            onChange={(e) => setSelectedIncentiveCategory(e.target.value)}
            className="px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">All Incentive Categories</option>
            {uniqueIncentiveCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={performanceFilter}
            onChange={(e) => setPerformanceFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="all">All Performance</option>
            <option value="best">Best Performers (&ge;100%)</option>
            <option value="average">Average (80&ndash;99%)</option>
            <option value="attention">Needs Attention (&lt;80%)</option>
            <option value="pending">Has Pending Tasks</option>
          </select>
        </div>
      </div>

      {/* Staff Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
        <div className="flex flex-col gap-3 justify-between items-start mb-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-base font-semibold text-gray-900">Staff Performance</h3>
            {activeWeekInfo.label && (
              <span className="text-xs font-medium px-2 py-0.5 rounded bg-gray-100 text-gray-600 border border-gray-200">
                Week: {activeWeekInfo.label}
              </span>
            )}
          </div>
          <span className="flex gap-2 items-center px-3 py-1.5 text-xs text-gray-500 bg-gray-50 rounded-md font-medium">
            {filteredStaff.length} staff found
          </span>
        </div>

        {/* Desktop table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-3 py-3 text-xs font-medium tracking-wider text-left text-gray-500 uppercase">Staff</th>
                <th className="px-3 py-3 text-xs font-medium tracking-wider text-left text-gray-500 uppercase">Department</th>
                <th className="px-3 py-3 text-xs font-medium tracking-wider text-left text-gray-500 uppercase">Firm</th>
                <th className="px-3 py-3 text-xs font-medium tracking-wider text-left text-gray-500 uppercase">Incentive Category</th>
                <th
                  className="px-3 py-3 text-xs font-medium tracking-wider text-center text-gray-500 uppercase cursor-pointer select-none"
                  onClick={() => handleSort("target")}
                >
                  Target <SortIcon column="target" />
                </th>
                <th
                  className="px-3 py-3 text-xs font-medium tracking-wider text-center text-gray-500 uppercase cursor-pointer select-none"
                  onClick={() => handleSort("actualWorkDone")}
                >
                  Actual <SortIcon column="actualWorkDone" />
                </th>
                <th
                  className="px-3 py-3 text-xs font-medium tracking-wider text-center text-gray-500 uppercase cursor-pointer select-none"
                  onClick={() => handleSort("completionPct")}
                >
                  Completion <SortIcon column="completionPct" />
                </th>
                <th
                  className="px-3 py-3 text-xs font-medium tracking-wider text-center text-gray-500 uppercase cursor-pointer select-none"
                  onClick={() => handleSort("allPendingTillDate")}
                >
                  Pending <SortIcon column="allPendingTillDate" />
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {filteredStaff.length > 0 ? (
                filteredStaff.map((emp) => (
                  <tr
                    key={emp.id}
                    className="hover:bg-gray-50 cursor-pointer"
                    onClick={() => setSelectedStaff(emp)}
                  >
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <Avatar src={emp.image} name={emp.name} className="w-8 h-8 rounded-full text-xs flex-shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-gray-900 truncate">{emp.name}</p>
                          <p className="text-xs text-gray-500 truncate">{emp.designation}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-sm text-gray-700 whitespace-nowrap">{emp.department}</td>
                    <td className="px-3 py-2.5 text-sm text-gray-700 whitespace-nowrap">
                      {emp.firm ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-800">
                          {emp.firm}
                        </span>
                      ) : (
                        "-"
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-sm whitespace-nowrap">
                      {emp.incentiveCategory ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
                          {emp.incentiveCategory}
                        </span>
                      ) : (
                        "-"
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-sm text-center text-gray-900">{emp.target}</td>
                    <td className="px-3 py-2.5 text-sm text-center text-gray-900">{emp.actualWorkDone}</td>
                    <td className="px-3 py-2.5 text-center">
                      <span className={`inline-flex items-center justify-center px-2.5 py-1 rounded-full text-xs font-semibold ${pillColor(emp.completionPct)}`}>
                        {emp.completionPct}%
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <span className={`inline-flex items-center justify-center px-2.5 py-1 rounded-full text-xs font-semibold ${pendingPillColor(emp.allPendingTillDate)}`}>
                        {emp.allPendingTillDate}
                      </span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="8" className="px-4 py-8 text-center text-gray-500">
                    No staff found for the selected filters
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile cards */}
        <div className="md:hidden space-y-3">
          {filteredStaff.length > 0 ? (
            filteredStaff.map((emp) => (
              <div
                key={emp.id}
                onClick={() => setSelectedStaff(emp)}
                className="p-3 bg-white border border-gray-200 rounded-lg active:bg-gray-50"
              >
                <div className="flex items-center gap-2.5 mb-2">
                  <Avatar src={emp.image} name={emp.name} className="w-9 h-9 rounded-full text-xs flex-shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-gray-900 truncate">{emp.name}</p>
                    <div className="flex items-center gap-1.5 flex-wrap text-xs text-gray-500 mt-0.5">
                      <span>{emp.department}</span>
                      {emp.firm && <span className="text-indigo-600 font-medium">• {emp.firm}</span>}
                      {emp.incentiveCategory && (
                        <span className="px-1.5 py-0.2 rounded bg-blue-50 text-blue-700 text-[10px] border border-blue-200">
                          {emp.incentiveCategory}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-1 text-center">
                  <div>
                    <div className="text-xs text-gray-500 mb-1">TGT</div>
                    <span className="text-sm font-semibold text-indigo-600">{emp.target}</span>
                  </div>
                  <div>
                    <div className="text-xs text-gray-500 mb-1">ACT</div>
                    <span className="text-sm font-semibold text-gray-800">{emp.actualWorkDone}</span>
                  </div>
                  <div>
                    <div className="text-xs text-gray-500 mb-1">COMP</div>
                    <span className={`text-sm font-semibold ${emp.completionPct >= 100 ? "text-green-600" : emp.completionPct >= 80 ? "text-amber-600" : "text-red-600"}`}>
                      {emp.completionPct}%
                    </span>
                  </div>
                  <div>
                    <div className="text-xs text-gray-500 mb-1">PEN</div>
                    <span className={`text-sm font-semibold ${emp.allPendingTillDate === 0 ? "text-green-600" : emp.allPendingTillDate <= 3 ? "text-amber-600" : "text-red-600"}`}>
                      {emp.allPendingTillDate}
                    </span>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="p-8 text-center text-gray-500 text-sm">No staff found for the selected filters</div>
          )}
        </div>
      </div>

      <StaffDetailModal employee={selectedStaff} onClose={() => setSelectedStaff(null)} />
    </div>
  );
};

export default DepartmentDashboard;
