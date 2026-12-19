import 'models.dart';

/// Everything the screens can ask the backend for, in one place.
///
/// The screen never touches a client: it asks this interface. The real implementation talks to
/// the same tables and functions the web app uses; the tests hand it a fake with the same
/// answers, which is what lets every screen be tested without a device or a network.
abstract class CrmApi {
  // ---- session ----
  Future<AppSession?> currentSession();
  Future<AppSession> signIn(String email, String password);
  Future<void> signOut();
  Future<AppSession> refreshClaims();

  // ---- tenant and people ----
  Future<Tenant?> activeTenant();
  Future<Tenant> updateTenant(String id, Map<String, dynamic> patch);
  Future<List<TeamMember>> teamMembers();
  Future<String> inviteMember(String email, String role);
  Future<void> removeMember(String membershipId);
  Future<void> setMemberDisplayName(String membershipId, String name);
  Future<bool> isPlatformAdmin();
  Future<List<TeamInvite>> teamInvites();
  Future<TeamInvite> createInvite({
    required String email,
    required String fullName,
    required String role,
  });
  Future<void> revokeInvite(String id);

  // ---- shell counters and dashboard ----
  Future<NavCounts> navCounts();
  Future<DashboardSnapshot> dashboardSnapshot(String today);
  Future<LeadStatusCounts> leadStatusCounts();
  Future<DealTotals> dashboardDealTotals();
  Future<List<ReportDay>> reportDaily(String fromIso, String toIso);
  Future<int> overdueActivitiesCount(String nowIso);

  // ---- leads ----
  Future<Paged<Lead>> leadsPage(LeadsQuery query);
  Future<LeadsTotals> leadsTotals();
  Future<List<Lead>> recentLeads({int limit});
  Future<Lead?> lead(String id);
  Future<Lead> createLead(Map<String, dynamic> input);
  Future<Lead> updateLead(String id, Map<String, dynamic> patch);
  Future<void> deleteLead(String id);
  Future<String> convertLead({
    required String leadId,
    required bool createCompany,
    required bool createDeal,
    String? dealTitle,
    int? dealAmountMinor,
  });

  // ---- pipeline and deals ----
  Future<List<Stage>> stages();
  Future<List<Deal>> deals({int limit});

  /// Every deal, paged through: the forecast and the reports must not be computed from a
  /// capped slice of the pipeline.
  Future<List<Deal>> allDeals();
  Future<Paged<Deal>> dealsPage(DealsQuery query);
  Future<Deal?> deal(String id);
  Future<Deal> createDeal(Map<String, dynamic> input);
  Future<Deal> updateDeal(String id, Map<String, dynamic> patch);
  Future<void> deleteDeal(String id);

  // ---- activities ----
  Future<Paged<Activity>> activitiesPage(ActivitiesQuery query);
  Future<ActivityTabCounts> activityCounts({bool dueOnly = false});
  Future<Activity> createActivity(Map<String, dynamic> input);
  Future<Activity> updateActivity(String id, Map<String, dynamic> patch);
  Future<void> deleteActivity(String id);

  // ---- contacts and companies ----
  Future<Paged<Contact>> contactsPage(ContactsQuery query);
  Future<List<Contact>> contacts({int limit});
  Future<Contact?> contact(String id);
  Future<Contact> createContact(Map<String, dynamic> input);
  Future<Contact> updateContact(String id, Map<String, dynamic> patch);
  Future<void> deleteContact(String id);
  Future<Paged<Company>> companiesPage(CompaniesQuery query);
  Future<List<Company>> companies({int limit});
  Future<Company?> company(String id);
  Future<Company> createCompany(Map<String, dynamic> input);
  Future<Company> updateCompany(String id, Map<String, dynamic> patch);
  Future<void> deleteCompany(String id);
  Future<List<CompanyDealTotal>> companyDealTotals(List<String> companyIds);

  // ---- quotations ----
  Future<Paged<Quotation>> quotationsPage(QuotationsQuery query);
  Future<QuotationTotals> quotationTotals(String today);
  Future<Quotation?> quotation(String id);
  Future<List<QuotationLine>> quotationLines(String id);
  Future<Quotation> createQuotation(QuotationInput input);
  Future<Quotation> updateQuotation(String id, QuotationInput input);
  Future<Quotation> updateQuotationStatus(String id, String status);
  Future<String> convertQuotationToInvoice(String id);
  Future<void> deleteQuotation(String id);

  // ---- invoices and collections ----
  Future<Paged<Invoice>> invoicesPage(InvoicesQuery query);
  Future<InvoiceTabCounts> invoiceCounts();
  Future<Invoice?> invoice(String id);
  Future<List<InvoiceLine>> invoiceLines(String id);
  Future<List<InvoicePayment>> invoicePayments(String id);
  Future<Invoice> createInvoice(InvoiceInput input);
  Future<Invoice> updateInvoice(String id, InvoiceInput input);
  Future<Invoice> updateInvoiceStatus(String id, String status);
  Future<Invoice> voidInvoice(String id, String reason);
  Future<InvoicePayment> recordPayment({
    required String invoiceId,
    required int amountMinor,
    required String paidOn,
    required String method,
    String? reference,
    String? note,
  });
  Future<CollectionsTotals> collectionsTotals(String today);
  Future<Paged<CustomerDebt>> collectionsCustomers(CollectionsQuery query);
  Future<Paged<Invoice>> owedInvoicesPage(OwedQuery query);
  Future<Activity> logPaymentReminder({
    required Invoice invoice,
    required String message,
    required String channel,
  });

  // ---- reports and forecast ----
  Future<ReportRows> reportRows();
  Future<List<SalesTarget>> salesTargets(String fromKey, String toKey);
  Future<SalesTarget> saveTarget(Map<String, dynamic> input);
  Future<void> deleteTarget(String id);

  // ---- real estate ----
  Future<Paged<Project>> projectsPage(ProjectsQuery query);
  Future<List<Project>> projects({int limit});
  Future<Project?> project(String id);
  Future<Project> createProject(Map<String, dynamic> input);
  Future<Project> updateProject(String id, Map<String, dynamic> patch);
  Future<void> deleteProject(String id);
  Future<List<ProjectUnitStats>> projectUnitStats(List<String> projectIds);
  Future<Paged<Unit>> unitsPage(UnitsQuery query);
  Future<List<Unit>> units({int limit});
  Future<Unit?> unit(String id);
  Future<Unit> createUnit(Map<String, dynamic> input);
  Future<Unit> updateUnit(String id, Map<String, dynamic> patch);
  Future<void> deleteUnit(String id);
  Future<UnitCounts> unitCounts(UnitsQuery query);
  Future<Paged<UnitHold>> holdsPage(HoldsQuery query);
  Future<Map<String, int>> holdCounts();
  Future<UnitHold> createHold({
    required String unitId,
    required int hours,
    String? leadId,
    String? customerName,
    String? customerPhone,
    String? note,
  });
  Future<UnitHold> releaseHold(String id);
  Future<Paged<UnitVisit>> visitsPage(VisitsQuery query);
  Future<Map<String, int>> visitCounts();
  Future<UnitVisit> createVisit(Map<String, dynamic> input);
  Future<UnitVisit> updateVisit(String id, Map<String, dynamic> patch);
  Future<void> deleteVisit(String id);
  Future<Paged<Broker>> brokersPage(BrokersQuery query);
  Future<List<Broker>> brokers({int limit});
  Future<Broker> createBroker(Map<String, dynamic> input);
  Future<Broker> updateBroker(String id, Map<String, dynamic> patch);
  Future<void> deleteBroker(String id);

  // ---- audit ----
  Future<Paged<ActivityLogEntry>> activityLogPage(ActivityLogQuery query);
  Future<List<String>> activityLogActors();
}

// ---------------------------------------------------------------------------------------------
// Query shapes
// ---------------------------------------------------------------------------------------------

const List<int> pageSizes = [20, 50, 100];
const int defaultPageSize = 20;

class LeadsQuery {
  const LeadsQuery({
    this.page = 1,
    this.pageSize = defaultPageSize,
    this.sort = 'created_at',
    this.dir = 'desc',
    this.search = '',
    this.status,
    this.priority,
  });

  final int page;
  final int pageSize;
  final String sort;
  final String dir;
  final String search;
  final String? status;
  final String? priority;
}

class DealsQuery {
  const DealsQuery({
    this.page = 1,
    this.pageSize = defaultPageSize,
    this.sort = 'created_at',
    this.dir = 'desc',
    this.search = '',
    this.stageId,
    this.priority,
    this.companyId,
  });

  final int page;
  final int pageSize;
  final String sort;
  final String dir;
  final String search;
  final String? stageId;
  final String? priority;
  final String? companyId;
}

class ActivitiesQuery {
  const ActivitiesQuery({
    this.page = 1,
    this.pageSize = defaultPageSize,
    this.sort = 'due_at',
    this.dir = 'asc',
    this.search = '',
    this.kind,
    this.tab = 'pending',
    this.dueOnly = false,
    this.leadId,
    this.contactId,
    this.companyId,
    this.dealId,
  });

  final int page;
  final int pageSize;
  final String sort;
  final String dir;
  final String search;
  final String? kind;
  final String tab;
  final bool dueOnly;
  final String? leadId;
  final String? contactId;
  final String? companyId;
  final String? dealId;
}

class ContactsQuery {
  const ContactsQuery({
    this.page = 1,
    this.pageSize = defaultPageSize,
    this.sort = 'name',
    this.dir = 'asc',
    this.search = '',
    this.companyId,
  });

  final int page;
  final int pageSize;
  final String sort;
  final String dir;
  final String search;
  final String? companyId;
}

class CompaniesQuery {
  const CompaniesQuery({
    this.page = 1,
    this.pageSize = defaultPageSize,
    this.sort = 'name',
    this.dir = 'asc',
    this.search = '',
    this.industry,
  });

  final int page;
  final int pageSize;
  final String sort;
  final String dir;
  final String search;
  final String? industry;
}

class QuotationsQuery {
  const QuotationsQuery({
    this.page = 1,
    this.pageSize = defaultPageSize,
    this.sort = 'issue_date',
    this.dir = 'desc',
    this.search = '',
    this.tab = 'all',
  });

  final int page;
  final int pageSize;
  final String sort;
  final String dir;
  final String search;
  final String tab;
}

class InvoicesQuery {
  const InvoicesQuery({
    this.page = 1,
    this.pageSize = defaultPageSize,
    this.sort = 'issue_date',
    this.dir = 'desc',
    this.search = '',
    this.tab = 'all',
    this.companyId,
  });

  final int page;
  final int pageSize;
  final String sort;
  final String dir;
  final String search;
  final String tab;
  final String? companyId;
}

class CollectionsQuery {
  const CollectionsQuery({
    this.today = '',
    this.page = 1,
    this.pageSize = defaultPageSize,
    this.search = '',
    this.sort = 'overdue',
    this.dir = 'desc',
  });

  final String today;
  final int page;
  final int pageSize;
  final String search;
  final String sort;
  final String dir;
}

class OwedQuery {
  const OwedQuery({
    this.page = 1,
    this.pageSize = defaultPageSize,
    this.sort = 'due_date',
    this.dir = 'asc',
    this.search = '',
  });

  final int page;
  final int pageSize;
  final String sort;
  final String dir;
  final String search;
}

class ProjectsQuery {
  const ProjectsQuery({
    this.page = 1,
    this.pageSize = defaultPageSize,
    this.sort = 'created_at',
    this.dir = 'desc',
    this.search = '',
  });

  final int page;
  final int pageSize;
  final String sort;
  final String dir;
  final String search;
}

class UnitsQuery {
  const UnitsQuery({
    this.page = 1,
    this.pageSize = defaultPageSize,
    this.sort = 'code',
    this.dir = 'asc',
    this.search = '',
    this.projectId,
    this.status,
    this.unitType,
    this.minArea,
    this.maxArea,
    this.minPriceMinor,
    this.maxPriceMinor,
  });

  final int page;
  final int pageSize;
  final String sort;
  final String dir;
  final String search;
  final String? projectId;
  final String? status;
  final String? unitType;
  final double? minArea;
  final double? maxArea;
  final int? minPriceMinor;
  final int? maxPriceMinor;

  UnitsQuery copyWith({int? page, String? status, String? projectId, String? search}) => UnitsQuery(
        page: page ?? this.page,
        pageSize: pageSize,
        sort: sort,
        dir: dir,
        search: search ?? this.search,
        projectId: projectId ?? this.projectId,
        status: status ?? this.status,
        unitType: unitType,
        minArea: minArea,
        maxArea: maxArea,
        minPriceMinor: minPriceMinor,
        maxPriceMinor: maxPriceMinor,
      );
}

class HoldsQuery {
  const HoldsQuery({
    this.page = 1,
    this.pageSize = defaultPageSize,
    this.sort = 'expires_at',
    this.dir = 'asc',
    this.search = '',
    this.scope = 'active',
  });

  final int page;
  final int pageSize;
  final String sort;
  final String dir;
  final String search;
  final String scope;
}

class VisitsQuery {
  const VisitsQuery({
    this.tab = 'today',
    this.page = 1,
    this.pageSize = defaultPageSize,
    this.sort = 'scheduled_at',
    this.dir = 'asc',
    this.search = '',
  });

  final String tab;
  final int page;
  final int pageSize;
  final String sort;
  final String dir;
  final String search;
}

class BrokersQuery {
  const BrokersQuery({
    this.page = 1,
    this.pageSize = defaultPageSize,
    this.sort = 'name',
    this.dir = 'asc',
    this.search = '',
    this.activeOnly = false,
  });

  final int page;
  final int pageSize;
  final String sort;
  final String dir;
  final String search;
  final bool activeOnly;
}

class ActivityLogQuery {
  const ActivityLogQuery({
    this.page = 1,
    this.pageSize = defaultPageSize,
    this.tableName,
    this.actorId,
  });

  final int page;
  final int pageSize;
  final String? tableName;
  final String? actorId;
}

// ---------------------------------------------------------------------------------------------
// Small result shapes
// ---------------------------------------------------------------------------------------------

class NavCounts {
  const NavCounts({
    this.leads = 0,
    this.deals = 0,
    this.openTasks = 0,
    this.dueReminders = 0,
    this.quotations = 0,
    this.invoices = 0,
    this.collections = 0,
  });

  final int leads;
  final int deals;
  final int openTasks;
  final int dueReminders;
  final int quotations;
  final int invoices;
  final int collections;
}

class LeadsTotals {
  const LeadsTotals({
    this.total = 0,
    this.newCount = 0,
    this.qualifiedCount = 0,
    this.potentialMinor = 0,
  });

  final int total;
  final int newCount;
  final int qualifiedCount;
  final int potentialMinor;
}

class QuotationTotals {
  const QuotationTotals({
    this.total = 0,
    this.draftCount = 0,
    this.sentCount = 0,
    this.acceptedCount = 0,
    this.rejectedCount = 0,
    this.expiredCount = 0,
    this.acceptedMinor = 0,
    this.pendingMinor = 0,
  });

  final int total;
  final int draftCount;
  final int sentCount;
  final int acceptedCount;
  final int rejectedCount;
  final int expiredCount;
  final int acceptedMinor;
  final int pendingMinor;
}

class ActivityTabCounts {
  const ActivityTabCounts({
    this.all = 0,
    this.pending = 0,
    this.today = 0,
    this.overdue = 0,
    this.upcoming = 0,
    this.completed = 0,
  });

  final int all;
  final int pending;
  final int today;
  final int overdue;
  final int upcoming;
  final int completed;
}

class InvoiceTabCounts {
  const InvoiceTabCounts({
    this.all = 0,
    this.draft = 0,
    this.sent = 0,
    this.partiallyPaid = 0,
    this.paid = 0,
    this.overdue = 0,
    this.voided = 0,
  });

  final int all;
  final int draft;
  final int sent;
  final int partiallyPaid;
  final int paid;
  final int overdue;
  final int voided;
}

class CompanyDealTotal {
  const CompanyDealTotal({required this.companyId, required this.dealsCount, required this.totalMinor});

  final String companyId;
  final int dealsCount;
  final int totalMinor;
}

class UnitCounts {
  const UnitCounts({
    this.total = 0,
    this.available = 0,
    this.reserved = 0,
    this.contracted = 0,
    this.sold = 0,
  });

  final int total;
  final int available;
  final int reserved;
  final int contracted;
  final int sold;
}

class ReportRows {
  const ReportRows({this.leads = const [], this.deals = const []});

  final List<ReportLeadRow> leads;
  final List<ReportDealRow> deals;
}

class ReportLeadRow {
  const ReportLeadRow({
    required this.id,
    required this.status,
    this.source,
    this.createdAt,
    this.amountMinor,
    this.convertedContactId,
  });

  final String id;
  final String status;
  final String? source;
  final String? createdAt;
  final int? amountMinor;
  final String? convertedContactId;

  factory ReportLeadRow.fromMap(Map<String, dynamic> m) => ReportLeadRow(
        id: strOr(m, 'id', ''),
        status: strOr(m, 'status', 'new'),
        source: str(m, 'source'),
        createdAt: str(m, 'created_at'),
        amountMinor: intOrNull(m, 'amount_minor'),
        convertedContactId: str(m, 'converted_contact_id'),
      );
}

class ReportDealRow {
  const ReportDealRow({
    required this.id,
    required this.stageId,
    required this.amountMinor,
    this.leadId,
    this.createdAt,
  });

  final String id;
  final String stageId;
  final int amountMinor;
  final String? leadId;
  final String? createdAt;

  factory ReportDealRow.fromMap(Map<String, dynamic> m) => ReportDealRow(
        id: strOr(m, 'id', ''),
        stageId: strOr(m, 'stage_id', ''),
        amountMinor: intOf(m, 'amount_minor'),
        leadId: str(m, 'lead_id'),
        createdAt: str(m, 'created_at'),
      );
}

// ---------------------------------------------------------------------------------------------
// Inputs the editors send
// ---------------------------------------------------------------------------------------------

class DocumentLineInput {
  DocumentLineInput({
    required this.description,
    required this.quantityMilli,
    required this.unitPriceMinor,
    this.itemCode,
    this.stockItemId,
  });

  final String description;
  final int quantityMilli;
  final int unitPriceMinor;
  final String? itemCode;
  final String? stockItemId;

  int get lineTotalMinor => ((quantityMilli / 1000) * unitPriceMinor).round();
}

class QuotationInput {
  QuotationInput({
    required this.buyerName,
    required this.sellerName,
    required this.issueDate,
    required this.vatRateBp,
    required this.lines,
    this.discountMinor = 0,
    this.buyerTaxNumber,
    this.buyerAddress,
    this.sellerTaxNumber,
    this.sellerAddress,
    this.companyId,
    this.contactId,
    this.dealId,
    this.validUntil,
    this.notes,
  });

  final String buyerName;
  final String sellerName;
  final String issueDate;
  final int vatRateBp;
  final List<DocumentLineInput> lines;
  final int discountMinor;
  final String? buyerTaxNumber;
  final String? buyerAddress;
  final String? sellerTaxNumber;
  final String? sellerAddress;
  final String? companyId;
  final String? contactId;
  final String? dealId;
  final String? validUntil;
  final String? notes;
}

class InvoiceInput {
  InvoiceInput({
    required this.buyerName,
    required this.sellerName,
    required this.issueDate,
    required this.vatRateBp,
    required this.lines,
    this.discountMinor = 0,
    this.buyerTaxNumber,
    this.buyerAddress,
    this.sellerTaxNumber,
    this.sellerAddress,
    this.companyId,
    this.contactId,
    this.dealId,
    this.quotationId,
    this.dueDate,
    this.notes,
  });

  final String buyerName;
  final String sellerName;
  final String issueDate;
  final int vatRateBp;
  final List<DocumentLineInput> lines;
  final int discountMinor;
  final String? buyerTaxNumber;
  final String? buyerAddress;
  final String? sellerTaxNumber;
  final String? sellerAddress;
  final String? companyId;
  final String? contactId;
  final String? dealId;
  final String? quotationId;
  final String? dueDate;
  final String? notes;
}
