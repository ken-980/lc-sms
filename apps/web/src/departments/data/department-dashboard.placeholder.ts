import type {
  ActivityChartPoint,
  ApprovalQueueRow,
  DepartmentKpiMetric,
  RequisitionRow,
  StaffAttentionItem,
  TopRequesterRow,
} from "../types/department-dashboard.types";
import { REQUISITION_STATUS } from "../types/department-dashboard.types";

/* -------------------------------------------------------------------------- */
/* STAFF PLACEHOLDER DATA                                                     */
/* -------------------------------------------------------------------------- */

export const STAFF_KPIS: DepartmentKpiMetric[] = [
  {
    id: "staff-drafts",
    label: "Drafts",
    description: "Unsubmitted requisitions saved as drafts",
    value: 2,
    iconKey: "draft",
    to: "/department/requisitions?status=DRAFT",
    secondaryNote: "1 saved 3d ago",
    sparkline: [4, 3, 3, 2, 2, 2],
  },
  {
    id: "staff-pending",
    label: "Pending Approval",
    description: "Awaiting Department Head sign-off",
    value: 3,
    iconKey: "pending",
    to: "/department/requisitions?status=PENDING_APPROVAL",
    trend: { value: "1", direction: "up", tone: "neutral" },
    secondaryNote: "Avg wait 1.2d",
    sparkline: [1, 2, 2, 3, 2, 3],
  },
  {
    id: "staff-approved",
    label: "Approved",
    description: "Approved by Head, waiting for Stores issue",
    value: 4,
    iconKey: "approved",
    to: "/department/requisitions?status=APPROVED",
    trend: { value: "25%", direction: "up", tone: "positive" },
    secondaryNote: "Queued at Stores",
    sparkline: [1, 2, 2, 3, 3, 4],
  },
  {
    id: "staff-issued",
    label: "Issued",
    description: "Completed requisitions collected this month",
    value: 14,
    iconKey: "issued",
    to: "/department/requisitions?status=ISSUED",
    trend: { value: "18%", direction: "up", tone: "positive" },
    secondaryNote: "+3 this week",
    sparkline: [5, 7, 9, 10, 12, 14],
  },
  {
    id: "staff-rejected",
    label: "Rejected",
    description: "Returned requisitions needing correction",
    value: 2,
    iconKey: "rejected",
    to: "/department/requisitions?status=REJECTED",
    emphasized: true,
    trend: { value: "2", direction: "up", tone: "negative" },
    secondaryNote: "Needs correction",
    sparkline: [0, 1, 1, 2, 1, 2],
  },
];

export const STAFF_ATTENTION_ITEMS: StaffAttentionItem[] = [
  {
    id: "att-1",
    reference: "REQ-2026-0412",
    title: "Surveyor Field Tablets & Protective Cases",
    kind: "REJECTED",
    note: "Missing project site code in justification — attach regional allocation memo.",
    updatedAt: "2 hours ago",
    to: "/department/requisitions/att-1",
  },
  {
    id: "att-2",
    reference: "REQ-2026-0398",
    title: "A3 Plotter Ink Cartridges (Full Set)",
    kind: "REJECTED",
    note: "Requested quantity (6 sets) exceeds quarterly unit quota. Reduce to 2 sets.",
    updatedAt: "Yesterday",
    to: "/department/requisitions/att-2",
  },
  {
    id: "att-3",
    reference: "DFT-2026-0084",
    title: "Archival Deed Jackets & Binding Twine",
    kind: "DRAFT",
    note: "Unsubmitted draft with 4 line items ready for review and submission.",
    updatedAt: "3 days ago",
    to: "/department/requisitions/att-3",
  },
];

export const STAFF_RECENT_REQUISITIONS: RequisitionRow[] = [
  {
    id: "req-101",
    reference: "REQ-2026-0421",
    summary: "A4 Bond Paper (80gsm) & Archival Box Files",
    itemCount: 5,
    date: "05 Dec 2026",
    status: REQUISITION_STATUS.PENDING_APPROVAL,
  },
  {
    id: "req-102",
    reference: "REQ-2026-0412",
    summary: "Surveyor Field Tablets & Protective Cases",
    itemCount: 2,
    date: "04 Dec 2026",
    status: REQUISITION_STATUS.REJECTED,
  },
  {
    id: "req-103",
    reference: "REQ-2026-0405",
    summary: "HP 85A Black Toner & Heavy-Duty Staplers",
    itemCount: 4,
    date: "02 Dec 2026",
    status: REQUISITION_STATUS.APPROVED,
  },
  {
    id: "req-104",
    reference: "REQ-2026-0389",
    summary: "Land Title Security Seals & Stamp Pads",
    itemCount: 3,
    date: "28 Nov 2026",
    status: REQUISITION_STATUS.ISSUED,
  },
  {
    id: "req-105",
    reference: "DFT-2026-0084",
    summary: "Archival Deed Jackets & Binding Twine",
    itemCount: 4,
    date: "27 Nov 2026",
    status: REQUISITION_STATUS.DRAFT,
  },
];

export const STAFF_ACTIVITY_POINTS: ActivityChartPoint[] = [
  { label: "Jul", count: 4 },
  { label: "Aug", count: 6 },
  { label: "Sep", count: 5 },
  { label: "Oct", count: 8 },
  { label: "Nov", count: 11, isHighlighted: true },
  { label: "Dec", count: 7 },
];

export const STAFF_ACTIVITY_AVERAGE = 7;

/* -------------------------------------------------------------------------- */
/* DEPARTMENT HEAD PLACEHOLDER DATA                                           */
/* -------------------------------------------------------------------------- */

export const HEAD_APPROVAL_KPIS: DepartmentKpiMetric[] = [
  {
    id: "head-awaiting",
    label: "Awaiting My Approval",
    description: "Staff requisitions queued for your sign-off",
    value: 7,
    iconKey: "awaiting-approval",
    to: "/department/requisitions/approvals",
    emphasized: true,
    trend: { value: "3", direction: "up", tone: "negative" },
    secondaryNote: "Oldest: 4 days",
    sparkline: [2, 3, 4, 3, 5, 7],
  },
  {
    id: "head-approved-month",
    label: "Approved This Month",
    description: "Department requests forwarded to Stores",
    value: 38,
    iconKey: "approved",
    to: "/department/requisitions/approvals?status=APPROVED",
    trend: { value: "14%", direction: "up", tone: "positive" },
    secondaryNote: "+9 this week",
    sparkline: [12, 16, 19, 24, 31, 38],
  },
  {
    id: "head-rejected-month",
    label: "Rejected This Month",
    description: "Returned to staff for correction",
    value: 4,
    iconKey: "rejected",
    to: "/department/requisitions/approvals?status=REJECTED",
    trend: { value: "20%", direction: "down", tone: "positive" },
    secondaryNote: "9.5% return rate",
    sparkline: [7, 6, 6, 5, 4, 4],
  },
  {
    id: "head-avg-time",
    label: "Average Approval Time",
    description: "Mean turnaround from submission to decision",
    value: "1.4 days",
    iconKey: "avg-time",
    to: "/department/requisitions/approvals",
    trend: { value: "0.4d", direction: "down", tone: "positive" },
    secondaryNote: "Target: < 2.0 days",
    sparkline: [2.1, 1.9, 1.8, 1.6, 1.5, 1.4],
  },
];

/**
 * Head's own requisitions skip department approval and go straight to Stores
 * for issuance or rejection.
 */
export const HEAD_PERSONAL_KPIS: DepartmentKpiMetric[] = [
  {
    id: "head-my-drafts",
    label: "My Drafts",
    description: "Your unsubmitted draft requisitions",
    value: 1,
    iconKey: "draft",
    to: "/department/requisitions?status=DRAFT",
    secondaryNote: "Saved yesterday",
  },
  {
    id: "head-my-pending",
    label: "My Pending",
    description: "Sent directly to Stores, awaiting issuance",
    value: 2,
    iconKey: "pending",
    to: "/department/requisitions?status=APPROVED",
    secondaryNote: "At Stores queue",
  },
  {
    id: "head-my-issued",
    label: "My Issued",
    description: "Your requisitions issued by Stores this month",
    value: 6,
    iconKey: "issued",
    to: "/department/requisitions?status=ISSUED",
    trend: { value: "2", direction: "up", tone: "positive" },
    secondaryNote: "This month",
  },
  {
    id: "head-my-rejected",
    label: "My Rejected",
    description: "Your requisitions rejected by Stores",
    value: 0,
    iconKey: "rejected",
    to: "/department/requisitions?status=REJECTED",
    secondaryNote: "All clear",
  },
];

/** Oldest first (`ageHours` descending) */
export const HEAD_APPROVAL_QUEUE: ApprovalQueueRow[] = [
  {
    id: "apr-1",
    reference: "REQ-2026-0394",
    requester: {
      name: "Kofi Boateng",
      roleTitle: "Senior Lands Officer",
    },
    summary: "Garmin Handheld GPS Units & Boundary Beacons",
    itemCount: 6,
    submittedDate: "02 Dec 2026",
    ageLabel: "4 days ago",
    ageHours: 96,
    to: "/department/requisitions/approvals?review=apr-1",
  },
  {
    id: "apr-2",
    reference: "REQ-2026-0401",
    requester: {
      name: "Abena Osei",
      roleTitle: "Valuation Officer",
    },
    summary: "HP LaserJet Toner & Archival Deed Folders",
    itemCount: 8,
    submittedDate: "03 Dec 2026",
    ageLabel: "3 days ago",
    ageHours: 72,
    to: "/department/requisitions/approvals?review=apr-2",
  },
  {
    id: "apr-3",
    reference: "REQ-2026-0410",
    requester: {
      name: "Kwame Mensah",
      roleTitle: "Principal Surveyor",
    },
    summary: "A1 Tracing Rolls & Technical Drafting Pens",
    itemCount: 4,
    submittedDate: "04 Dec 2026",
    ageLabel: "2 days ago",
    ageHours: 48,
    to: "/department/requisitions/approvals?review=apr-3",
  },
  {
    id: "apr-4",
    reference: "REQ-2026-0418",
    requester: {
      name: "Efua Darko",
      roleTitle: "Records Assistant",
    },
    summary: "A4 Bond Paper & Heavy-Duty Staplers",
    itemCount: 3,
    submittedDate: "05 Dec 2026",
    ageLabel: "18 hours ago",
    ageHours: 18,
    to: "/department/requisitions/approvals?review=apr-4",
  },
  {
    id: "apr-5",
    reference: "REQ-2026-0422",
    requester: {
      name: "Yaw Asante",
      roleTitle: "GIS Technician",
    },
    summary: "External Backup Drives & USB Hubs",
    itemCount: 2,
    submittedDate: "06 Dec 2026",
    ageLabel: "4 hours ago",
    ageHours: 4,
    to: "/department/requisitions/approvals?review=apr-5",
  },
];

export const HEAD_DEPT_ACTIVITY_POINTS: ActivityChartPoint[] = [
  { label: "Wk 1", count: 9 },
  { label: "Wk 2", count: 14 },
  { label: "Wk 3", count: 11 },
  { label: "Wk 4", count: 19, isHighlighted: true },
  { label: "Wk 5", count: 13 },
  { label: "Wk 6", count: 16 },
];

export const HEAD_DEPT_ACTIVITY_AVERAGE = 14;

export const HEAD_TOP_REQUESTERS: TopRequesterRow[] = [
  {
    id: "tr-1",
    name: "Kwame Mensah",
    roleTitle: "Principal Surveyor",
    requisitionCount: 11,
    issuedCount: 9,
  },
  {
    id: "tr-2",
    name: "Abena Osei",
roleTitle: "Valuation Officer",
requisitionCount: 9,
issuedCount: 8,
},
{
id: "tr-3",
name: "Kofi Boateng",
roleTitle: "Senior Lands Officer",
requisitionCount: 7,
issuedCount: 5,
},
{
id: "tr-4",
name: "Efua Darko",
roleTitle: "Records Assistant",
requisitionCount: 6,
issuedCount: 6,
},
];
export const HEAD_RECENT_OWN_REQUISITIONS: RequisitionRow[] = [
{
id: "hreq-1",
reference: "REQ-2026-0416",
summary: "Executive Stationery & Presentation Binders",
itemCount: 5,
date: "04 Dec 2026",
status: REQUISITION_STATUS.APPROVED,
},
{
id: "hreq-2",
reference: "REQ-2026-0381",
summary: "Departmental Printer Drum & Maintenance Kit",
itemCount: 2,
date: "26 Nov 2026",
status: REQUISITION_STATUS.ISSUED,
},
{
id: "hreq-3",
reference: "DFT-2026-0091",
summary: "Quarterly Field Inspection Consumables",
itemCount: 7,
date: "24 Nov 2026",
status: REQUISITION_STATUS.DRAFT,
},
];