import 'package:rawafed_crm/data/models.dart';

/// The rows the tests act on: enough of each record to render a screen and press its buttons.

AppSession testSession(String role) => AppSession(
      userId: 'user-1',
      email: 'owner@rawafed.test',
      tenantId: 'tenant-1',
      tenantRole: role,
    );

const Tenant testTenant = Tenant(
  id: 'tenant-1',
  name: 'شركة اختبار',
  businessType: 'real_estate',
  enabledModules: [
    'leads',
    'deals',
    'quotations',
    'invoices',
    'collections',
    'reports',
    'forecast',
    'projects',
    'units',
    'reservations',
    'brokers',
    'visits',
  ],
);

const Tenant tradingTenant = Tenant(
  id: 'tenant-2',
  name: 'شركة توريدات',
  businessType: 'trading',
  enabledModules: ['leads', 'deals', 'quotations', 'invoices', 'collections'],
);

const Lead testLead = Lead(
  id: 'lead-1',
  name: 'أحمد سامي',
  status: 'qualified',
  phone: '01000000000',
  whatsapp: '01000000000',
  email: 'ahmed@nile.test',
  companyName: 'شركة النيل',
  jobTitle: 'مدير مشتريات',
  city: 'cairo',
  source: 'referral',
  priority: 'high',
  amountMinor: 25000000,
  createdAt: '2026-12-10T09:00:00Z',
  nextFollowUpAt: '2026-12-20T09:00:00Z',
);

const Lead secondLead = Lead(
  id: 'lead-2',
  name: 'منى فؤاد',
  status: 'new',
  phone: '01100000000',
  createdAt: '2026-12-12T09:00:00Z',
);

const Stage openStage = Stage(
  id: 'stage-1',
  name: 'تواصل أولي',
  position: 1,
  probability: 20,
  color: 'blue',
  isWon: false,
  isLost: false,
);

const Stage wonStage = Stage(
  id: 'stage-2',
  name: 'تم التعاقد',
  position: 2,
  probability: 100,
  color: 'emerald',
  isWon: true,
  isLost: false,
);

const Deal testDeal = Deal(
  id: 'deal-1',
  title: 'توريد أجهزة',
  stageId: 'stage-1',
  amountMinor: 48000000,
  priority: 'high',
  expectedCloseDate: '2026-12-28',
  createdAt: '2026-12-05T09:00:00Z',
);

const Activity openTask = Activity(
  id: 'activity-1',
  kind: 'call',
  subject: 'متابعة عرض السعر',
  dueAt: '2026-12-18T09:00:00Z',
  priority: 'high',
  leadId: 'lead-1',
  leadName: 'أحمد سامي',
  createdAt: '2026-12-17T09:00:00Z',
);

const Contact testContact = Contact(
  id: 'contact-1',
  name: 'سارة منير',
  jobTitle: 'مدير مالي',
  phone: '01200000000',
  email: 'sara@nile.test',
  companyId: 'company-1',
);

const Company testCompany = Company(
  id: 'company-1',
  name: 'شركة النيل للتوريدات',
  industry: 'trading',
  city: 'cairo',
  phone: '0222222222',
);

const Quotation testQuotation = Quotation(
  id: 'quotation-1',
  number: 'Q-2026-0001',
  buyerName: 'شركة النيل',
  status: 'sent',
  totalMinor: 114000,
  subtotalMinor: 100000,
  vatMinor: 14000,
  discountMinor: 0,
  vatRateBp: 1400,
  issueDate: '2026-12-10',
  validUntil: '2026-12-31',
);

const Invoice testInvoice = Invoice(
  id: 'invoice-1',
  number: 'INV-2026-0001',
  buyerName: 'شركة النيل',
  status: 'sent',
  totalMinor: 228000,
  subtotalMinor: 200000,
  vatMinor: 28000,
  discountMinor: 0,
  vatRateBp: 1400,
  issueDate: '2026-12-01',
  dueDate: '2026-12-15',
);

const Project testProject = Project(
  id: 'project-1',
  name: 'مشروع النخيل',
  developer: 'روافد للتطوير',
  location: 'القاهرة الجديدة',
);

const Unit testUnit = Unit(
  id: 'unit-1',
  code: 'A-101',
  status: 'available',
  priceMinor: 350000000,
  unitType: 'residential',
  projectId: 'project-1',
  areaSqm: 120,
  bedrooms: 3,
);

const UnitHold testHold = UnitHold(
  id: 'hold-1',
  unitId: 'unit-1',
  status: 'active',
  expiresAt: '2026-12-20T12:00:00Z',
  customerName: 'عميل تجريبي',
  customerPhone: '01000000001',
  unitCode: 'A-101',
);

const UnitVisit testVisit = UnitVisit(
  id: 'visit-1',
  status: 'scheduled',
  scheduledAt: '2026-12-18T11:00:00Z',
  title: 'معاينة وحدة',
  leadName: 'أحمد سامي',
  unitCode: 'A-101',
);

const Broker testBroker = Broker(
  id: 'broker-1',
  name: 'سمسار تجريبي',
  isActive: true,
  phone: '01000000002',
  commissionType: 'percent',
  commissionPercent: 2,
);

const TeamMember testMember = TeamMember(
  membershipId: 'membership-1',
  userId: 'user-1',
  role: 'owner',
  status: 'active',
  displayName: 'أسامة',
  email: 'owner@rawafed.test',
);

const ActivityLogEntry testAudit = ActivityLogEntry(
  id: 1,
  tableName: 'leads',
  action: 'update',
  recordId: 'lead-1',
  occurredAt: '2026-12-18T08:00:00Z',
  actorEmail: 'owner@rawafed.test',
  changedFields: ['status'],
);

const DashboardSnapshot testSnapshot = DashboardSnapshot(
  leads: 12,
  deals: 4,
  openTasks: 3,
  openValueMinor: 48000000,
  weightedMinor: 9600000,
  wonValueMinor: 12000000,
  lostValueMinor: 2000000,
  outstandingMinor: 228000,
  units: 6,
  availableUnits: 4,
);

const LeadStatusCounts testLeadCounts = LeadStatusCounts(
  newCount: 5,
  contacted: 3,
  qualified: 2,
  won: 1,
  lost: 1,
  total: 12,
);

const DealTotals testDealTotals = DealTotals(
  dealCount: 4,
  openCount: 2,
  wonCount: 1,
  lostCount: 1,
  stages: [
    StageTotal(stageId: 'stage-1', count: 2, totalMinor: 48000000),
    StageTotal(stageId: 'stage-2', count: 1, totalMinor: 12000000),
  ],
);

const ReportDay testDay = ReportDay(
  day: '2026-12-17',
  leadsCreated: 3,
  dealsCreated: 1,
  openValueMinor: 48000000,
  weightedMinor: 9600000,
  wonValueMinor: 12000000,
  tasksCompleted: 4,
);

/// A deal that belongs to a known member, which is what the forecast's per-person target needs.
const Deal testOwnedDeal = Deal(
  id: 'deal-2',
  title: 'صفقة مسندة',
  stageId: 'stage-1',
  amountMinor: 30000000,
  expectedCloseDate: '2026-12-26',
  ownerId: 'user-1',
  createdAt: '2026-12-06T09:00:00Z',
);
