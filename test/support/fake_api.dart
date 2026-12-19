import 'package:rawafed_crm/data/api.dart';
import 'package:rawafed_crm/data/models.dart';

/// A backend that answers with fixtures, so every screen can be driven in a widget test
/// without a device, a network or a database.
///
/// It keeps the rows it is given and applies the writes to them, which is what lets a test
/// press a button and then read what the screen shows.
class FakeCrmApi implements CrmApi {
  FakeCrmApi({
    this.leads = const [],
    this.dealRows = const [],
    this.stageRows = const [],
    this.activities = const [],
    this.contactRows = const [],
    this.companyRows = const [],
    this.quotations = const [],
    this.invoices = const [],
    this.projectRows = const [],
    this.unitRows = const [],
    this.holds = const [],
    this.visits = const [],
    this.brokerRows = const [],
    this.members = const [],
    this.invites = const [],
    this.audit = const [],
    this.targets = const [],
    this.snapshot = const DashboardSnapshot(),
    this.leadCounts = const LeadStatusCounts(),
    this.dealTotals = const DealTotals(),
    this.tenant,
    this.session,
    this.signInError,
    this.loadError,
  });

  final List<Lead> leads;
  final List<Deal> dealRows;
  final List<Stage> stageRows;
  final List<Activity> activities;
  final List<Contact> contactRows;
  final List<Company> companyRows;
  final List<Quotation> quotations;
  final List<Invoice> invoices;
  final List<Project> projectRows;
  final List<Unit> unitRows;
  final List<UnitHold> holds;
  final List<UnitVisit> visits;
  final List<Broker> brokerRows;
  final List<TeamMember> members;
  final List<TeamInvite> invites;
  final List<ActivityLogEntry> audit;
  final List<SalesTarget> targets;
  final DashboardSnapshot snapshot;
  final LeadStatusCounts leadCounts;
  final DealTotals dealTotals;
  final Tenant? tenant;
  final AppSession? session;
  final Object? signInError;
  final Object? loadError;

  /// Everything the app wrote, in order, so a test can assert what a tap did.
  final List<String> writes = [];
  bool signedOut = false;

  AppSession get _session =>
      session ??
      const AppSession(
        userId: 'user-1',
        email: 'owner@rawafed.test',
        tenantId: 'tenant-1',
        tenantRole: 'owner',
      );

  Paged<V> _page<V>(List<V> rows, int page, int pageSize) {
    final from = (page - 1) * pageSize;
    final slice = rows.skip(from).take(pageSize).toList();
    return Paged<V>(rows: slice, total: rows.length);
  }

  List<Lead> _filterLeads(LeadsQuery q) {
    final term = q.search.trim();
    return leads.where((lead) {
      if (q.status != null && q.status!.isNotEmpty && lead.status != q.status) return false;
      if (term.isEmpty) return true;
      return lead.name.contains(term) ||
          (lead.phone ?? '').contains(term) ||
          (lead.companyName ?? '').contains(term);
    }).toList();
  }

  // ---- session ----

  @override
  Future<AppSession?> currentSession() async => session;

  @override
  Future<AppSession> signIn(String email, String password) async {
    if (signInError != null) throw signInError!;
    writes.add('signIn:$email');
    return _session;
  }

  @override
  Future<void> signOut() async {
    signedOut = true;
  }

  @override
  Future<AppSession> refreshClaims() async => _session;

  // ---- tenant and people ----

  @override
  Future<Tenant?> activeTenant() async => tenant;

  @override
  Future<Tenant> updateTenant(String id, Map<String, dynamic> patch) async {
    writes.add('updateTenant:$id');
    return tenant ?? const Tenant(id: 'tenant-1', name: 'روافد', businessType: 'trading', enabledModules: []);
  }

  @override
  Future<List<TeamMember>> teamMembers() async {
    if (loadError != null) throw loadError!;
    return members;
  }

  @override
  Future<String> inviteMember(String email, String role) async {
    writes.add('inviteMember:$email:$role');
    return 'token';
  }

  @override
  Future<void> removeMember(String membershipId) async {
    writes.add('removeMember:$membershipId');
  }

  @override
  Future<void> setMemberDisplayName(String membershipId, String name) async {
    writes.add('setMemberDisplayName:$membershipId:$name');
  }

  @override
  Future<bool> isPlatformAdmin() async => false;

  @override
  Future<List<TeamInvite>> teamInvites() async => invites;

  @override
  Future<TeamInvite> createInvite({
    required String email,
    required String fullName,
    required String role,
  }) async {
    writes.add('createInvite:$email:$role');
    return TeamInvite(id: 'invite-1', email: email, role: role, token: 'tok-123', fullName: fullName);
  }

  @override
  Future<void> revokeInvite(String id) async {
    writes.add('revokeInvite:$id');
  }

  // ---- counters and dashboard ----

  @override
  Future<NavCounts> navCounts() async => NavCounts(
        leads: leads.length,
        deals: dealRows.length,
        openTasks: activities.length,
        quotations: quotations.length,
        invoices: invoices.length,
      );

  @override
  Future<DashboardSnapshot> dashboardSnapshot(String today) async {
    if (loadError != null) throw loadError!;
    return snapshot;
  }

  @override
  Future<LeadStatusCounts> leadStatusCounts() async => leadCounts;

  @override
  Future<DealTotals> dashboardDealTotals() async => dealTotals;

  @override
  Future<List<ReportDay>> reportDaily(String fromIso, String toIso) async => const [
        ReportDay(day: '2026-12-01', leadsCreated: 3, openValueMinor: 100000, wonValueMinor: 50000),
      ];

  @override
  Future<int> overdueActivitiesCount(String nowIso) async => 1;

  // ---- leads ----

  @override
  Future<Paged<Lead>> leadsPage(LeadsQuery query) async {
    if (loadError != null) throw loadError!;
    return _page(_filterLeads(query), query.page, query.pageSize);
  }

  @override
  Future<LeadsTotals> leadsTotals() async => LeadsTotals(
        total: leads.length,
        newCount: leads.where((lead) => lead.status == 'new').length,
        qualifiedCount: leads.where((lead) => lead.status == 'qualified').length,
        potentialMinor: leads.fold(0, (sum, lead) => sum + (lead.amountMinor ?? 0)),
      );

  @override
  Future<List<Lead>> recentLeads({int limit = 200}) async => leads.take(limit).toList();

  @override
  Future<Lead?> lead(String id) async => leads.where((lead) => lead.id == id).isEmpty
      ? null
      : leads.firstWhere((lead) => lead.id == id);

  @override
  Future<Lead> createLead(Map<String, dynamic> input) async {
    writes.add('createLead:${input['name']}');
    return Lead(id: 'lead-new', name: '${input['name']}', status: '${input['status'] ?? 'new'}');
  }

  @override
  Future<Lead> updateLead(String id, Map<String, dynamic> patch) async {
    writes.add('updateLead:$id:${patch.keys.join(',')}');
    return Lead(id: id, name: '${patch['name'] ?? 'lead'}', status: '${patch['status'] ?? 'new'}');
  }

  @override
  Future<void> deleteLead(String id) async {
    writes.add('deleteLead:$id');
  }

  @override
  Future<String> convertLead({
    required String leadId,
    required bool createCompany,
    required bool createDeal,
    String? dealTitle,
    int? dealAmountMinor,
  }) async {
    writes.add('convertLead:$leadId:$createCompany:$createDeal');
    return 'contact-1';
  }

  // ---- pipeline and dealRows ----

  @override
  Future<List<Stage>> stages() async => stageRows;

  @override
  Future<List<Deal>> deals({int limit = 200}) async => dealRows.take(limit).toList();

  @override
  Future<List<Deal>> allDeals() async => dealRows;

  @override
  Future<Paged<Deal>> dealsPage(DealsQuery query) async => _page(dealRows, query.page, query.pageSize);

  @override
  Future<Deal?> deal(String id) async =>
      dealRows.where((deal) => deal.id == id).isEmpty ? null : dealRows.firstWhere((deal) => deal.id == id);

  @override
  Future<Deal> createDeal(Map<String, dynamic> input) async {
    writes.add('createDeal:${input['title']}');
    return Deal(
      id: 'deal-new',
      title: '${input['title']}',
      stageId: '${input['stage_id']}',
      amountMinor: (input['amount_minor'] as int?) ?? 0,
    );
  }

  @override
  Future<Deal> updateDeal(String id, Map<String, dynamic> patch) async {
    writes.add('updateDeal:$id:${patch.keys.join(',')}');
    return Deal(
      id: id,
      title: 'deal',
      stageId: '${patch['stage_id'] ?? 'stage-1'}',
      amountMinor: 0,
    );
  }

  @override
  Future<void> deleteDeal(String id) async {
    writes.add('deleteDeal:$id');
  }

  // ---- activities ----

  @override
  Future<Paged<Activity>> activitiesPage(ActivitiesQuery query) async {
    if (loadError != null) throw loadError!;
    return _page(activities, query.page, query.pageSize);
  }

  @override
  Future<ActivityTabCounts> activityCounts({bool dueOnly = false}) async => ActivityTabCounts(
        all: activities.length,
        pending: activities.length,
        today: activities.length,
        overdue: activities.where((a) => a.dueAt != null).length,
        upcoming: 0,
        completed: 0,
      );

  @override
  Future<Activity> createActivity(Map<String, dynamic> input) async {
    writes.add('createActivity:${input['subject']}');
    return Activity(id: 'activity-new', kind: 'task', subject: '${input['subject']}');
  }

  @override
  Future<Activity> updateActivity(String id, Map<String, dynamic> patch) async {
    writes.add('updateActivity:$id:${patch.keys.join(',')}');
    return Activity(id: id, kind: 'task', subject: 'activity', completedAt: '2026-12-18T09:00:00Z');
  }

  @override
  Future<void> deleteActivity(String id) async {
    writes.add('deleteActivity:$id');
  }

  // ---- contactRows and companyRows ----

  @override
  Future<Paged<Contact>> contactsPage(ContactsQuery query) async =>
      _page(contactRows, query.page, query.pageSize);

  @override
  Future<List<Contact>> contacts({int limit = 200}) async => contactRows.take(limit).toList();

  @override
  Future<Contact?> contact(String id) async => contactRows.where((c) => c.id == id).isEmpty
      ? null
      : contactRows.firstWhere((c) => c.id == id);

  @override
  Future<Contact> createContact(Map<String, dynamic> input) async {
    writes.add('createContact:${input['name']}');
    return Contact(id: 'contact-new', name: '${input['name']}');
  }

  @override
  Future<Contact> updateContact(String id, Map<String, dynamic> patch) async {
    writes.add('updateContact:$id');
    return Contact(id: id, name: '${patch['name'] ?? 'contact'}');
  }

  @override
  Future<void> deleteContact(String id) async {
    writes.add('deleteContact:$id');
  }

  @override
  Future<Paged<Company>> companiesPage(CompaniesQuery query) async =>
      _page(companyRows, query.page, query.pageSize);

  @override
  Future<List<Company>> companies({int limit = 500}) async => companyRows.take(limit).toList();

  @override
  Future<Company?> company(String id) async => companyRows.where((c) => c.id == id).isEmpty
      ? null
      : companyRows.firstWhere((c) => c.id == id);

  @override
  Future<Company> createCompany(Map<String, dynamic> input) async {
    writes.add('createCompany:${input['name']}');
    return Company(id: 'company-new', name: '${input['name']}');
  }

  @override
  Future<Company> updateCompany(String id, Map<String, dynamic> patch) async {
    writes.add('updateCompany:$id');
    return Company(id: id, name: '${patch['name'] ?? 'company'}');
  }

  @override
  Future<void> deleteCompany(String id) async {
    writes.add('deleteCompany:$id');
  }

  @override
  Future<List<CompanyDealTotal>> companyDealTotals(List<String> companyIds) async => [
        for (final id in companyIds) CompanyDealTotal(companyId: id, dealsCount: 2, totalMinor: 500000),
      ];

  // ---- quotations ----

  @override
  Future<Paged<Quotation>> quotationsPage(QuotationsQuery query) async =>
      _page(quotations, query.page, query.pageSize);

  @override
  Future<QuotationTotals> quotationTotals(String today) async => QuotationTotals(
        total: quotations.length,
        acceptedMinor: quotations
            .where((q) => q.status == 'accepted')
            .fold(0, (sum, q) => sum + q.totalMinor),
        pendingMinor: quotations.where((q) => q.status == 'sent').fold(0, (sum, q) => sum + q.totalMinor),
      );

  @override
  Future<Quotation?> quotation(String id) async => quotations.where((q) => q.id == id).isEmpty
      ? null
      : quotations.firstWhere((q) => q.id == id);

  @override
  Future<List<QuotationLine>> quotationLines(String id) async => const [
        QuotationLine(
          id: 'line-1',
          description: 'تصميم',
          quantityMilli: 1000,
          unitPriceMinor: 100000,
          lineTotalMinor: 100000,
        ),
      ];

  @override
  Future<Quotation> createQuotation(QuotationInput input) async {
    writes.add('createQuotation:${input.buyerName}');
    return Quotation(
      id: 'quotation-new',
      number: 'Q-1',
      buyerName: input.buyerName,
      status: 'draft',
      totalMinor: 100000,
      subtotalMinor: 100000,
      vatMinor: 0,
      discountMinor: 0,
      vatRateBp: input.vatRateBp,
    );
  }

  @override
  Future<Quotation> updateQuotation(String id, QuotationInput input) async {
    writes.add('updateQuotation:$id');
    return Quotation(
      id: id,
      number: 'Q-1',
      buyerName: input.buyerName,
      status: 'draft',
      totalMinor: 100000,
      subtotalMinor: 100000,
      vatMinor: 0,
      discountMinor: 0,
      vatRateBp: input.vatRateBp,
    );
  }

  @override
  Future<Quotation> updateQuotationStatus(String id, String status) async {
    writes.add('updateQuotationStatus:$id:$status');
    return Quotation(
      id: id,
      number: 'Q-1',
      buyerName: 'buyer',
      status: status,
      totalMinor: 0,
      subtotalMinor: 0,
      vatMinor: 0,
      discountMinor: 0,
      vatRateBp: 1400,
    );
  }

  @override
  Future<String> convertQuotationToInvoice(String id) async {
    writes.add('convertQuotationToInvoice:$id');
    return 'invoice-1';
  }

  @override
  Future<void> deleteQuotation(String id) async {
    writes.add('deleteQuotation:$id');
  }

  // ---- invoices and collections ----

  @override
  Future<Paged<Invoice>> invoicesPage(InvoicesQuery query) async =>
      _page(invoices, query.page, query.pageSize);

  @override
  Future<InvoiceTabCounts> invoiceCounts() async => InvoiceTabCounts(
        all: invoices.length,
        draft: invoices.where((i) => i.status == 'draft').length,
        paid: invoices.where((i) => i.status == 'paid').length,
      );

  @override
  Future<Invoice?> invoice(String id) async =>
      invoices.where((i) => i.id == id).isEmpty ? null : invoices.firstWhere((i) => i.id == id);

  @override
  Future<List<InvoiceLine>> invoiceLines(String id) async => const [
        InvoiceLine(
          id: 'line-1',
          description: 'خدمة',
          quantityMilli: 1000,
          unitPriceMinor: 200000,
          lineTotalMinor: 200000,
        ),
      ];

  @override
  Future<List<InvoicePayment>> invoicePayments(String id) async => const [];

  @override
  Future<Invoice> createInvoice(InvoiceInput input) async {
    writes.add('createInvoice:${input.buyerName}');
    return Invoice(
      id: 'invoice-new',
      number: 'INV-1',
      buyerName: input.buyerName,
      status: 'draft',
      totalMinor: 200000,
      subtotalMinor: 200000,
      vatMinor: 0,
      discountMinor: 0,
      vatRateBp: input.vatRateBp,
    );
  }

  @override
  Future<Invoice> updateInvoice(String id, InvoiceInput input) async {
    writes.add('updateInvoice:$id');
    return Invoice(
      id: id,
      number: 'INV-1',
      buyerName: input.buyerName,
      status: 'draft',
      totalMinor: 0,
      subtotalMinor: 0,
      vatMinor: 0,
      discountMinor: 0,
      vatRateBp: input.vatRateBp,
    );
  }

  @override
  Future<Invoice> updateInvoiceStatus(String id, String status) async {
    writes.add('updateInvoiceStatus:$id:$status');
    return Invoice(
      id: id,
      number: 'INV-1',
      buyerName: 'buyer',
      status: status,
      totalMinor: 0,
      subtotalMinor: 0,
      vatMinor: 0,
      discountMinor: 0,
      vatRateBp: 1400,
    );
  }

  @override
  Future<Invoice> voidInvoice(String id, String reason) async {
    writes.add('voidInvoice:$id:$reason');
    return Invoice(
      id: id,
      number: 'INV-1',
      buyerName: 'buyer',
      status: 'void',
      totalMinor: 0,
      subtotalMinor: 0,
      vatMinor: 0,
      discountMinor: 0,
      vatRateBp: 1400,
      voidReason: reason,
      voidedAt: '2026-12-18T09:00:00Z',
    );
  }

  @override
  Future<InvoicePayment> recordPayment({
    required String invoiceId,
    required int amountMinor,
    required String paidOn,
    required String method,
    String? reference,
    String? note,
  }) async {
    writes.add('recordPayment:$invoiceId:$amountMinor:$method');
    return InvoicePayment(id: 'payment-1', amountMinor: amountMinor, paidOn: paidOn, method: method);
  }

  @override
  Future<CollectionsTotals> collectionsTotals(String today) async => CollectionsTotals(
        outstandingMinor: 500000,
        overdueMinor: 200000,
        owedCount: invoices.length,
        collectedMinor: 150000,
        customerCount: 3,
        buckets: const [
          AgingBucketTotal(bucket: 'not_due', count: 1, amountMinor: 300000),
          AgingBucketTotal(bucket: 'late_1_30', count: 1, amountMinor: 200000),
        ],
      );

  @override
  Future<Paged<CustomerDebt>> collectionsCustomers(CollectionsQuery query) async => _page(
        const [
          CustomerDebt(
            customerKey: '201000000000',
            name: 'شركة النيل',
            outstandingMinor: 300000,
            overdueMinor: 200000,
            invoiceCount: 2,
            maxDaysLate: 12,
            chaseInvoiceId: 'invoice-1',
            totalCount: 1,
          ),
        ],
        query.page,
        query.pageSize,
      );

  @override
  Future<Paged<Invoice>> owedInvoicesPage(OwedQuery query) async =>
      _page(invoices, query.page, query.pageSize);

  @override
  Future<Activity> logPaymentReminder({
    required Invoice invoice,
    required String message,
    required String channel,
  }) async {
    writes.add('logPaymentReminder:${invoice.id}:$channel');
    return Activity(id: 'activity-1', kind: 'whatsapp', subject: 'تذكير');
  }

  // ---- reports and forecast ----

  @override
  Future<ReportRows> reportRows() async => ReportRows(
        leads: [
          for (final lead in leads)
            ReportLeadRow(
              id: lead.id,
              status: lead.status,
              source: lead.source,
              createdAt: lead.createdAt ?? DateTime.now().toUtc().toIso8601String(),
              amountMinor: lead.amountMinor,
            ),
        ],
        deals: [
          for (final deal in dealRows)
            ReportDealRow(
              id: deal.id,
              stageId: deal.stageId,
              amountMinor: deal.amountMinor,
              leadId: deal.leadId,
              createdAt: deal.createdAt ?? DateTime.now().toUtc().toIso8601String(),
            ),
        ],
      );

  @override
  Future<List<SalesTarget>> salesTargets(String fromKey, String toKey) async => targets;

  @override
  Future<SalesTarget> saveTarget(Map<String, dynamic> input) async {
    writes.add('saveTarget:${input['user_id']}');
    return SalesTarget(
      id: 'target-1',
      userId: '${input['user_id']}',
      periodStart: '${input['period_start']}',
      targetMinor: (input['target_minor'] as int?) ?? 0,
    );
  }

  @override
  Future<void> deleteTarget(String id) async {
    writes.add('deleteTarget:$id');
  }

  // ---- real estate ----

  @override
  Future<Paged<Project>> projectsPage(ProjectsQuery query) async =>
      _page(projectRows, query.page, query.pageSize);

  @override
  Future<List<Project>> projects({int limit = 500}) async => projectRows.take(limit).toList();

  @override
  Future<Project?> project(String id) async =>
      projectRows.where((p) => p.id == id).isEmpty ? null : projectRows.firstWhere((p) => p.id == id);

  @override
  Future<Project> createProject(Map<String, dynamic> input) async {
    writes.add('createProject:${input['name']}');
    return Project(id: 'project-new', name: '${input['name']}');
  }

  @override
  Future<Project> updateProject(String id, Map<String, dynamic> patch) async {
    writes.add('updateProject:$id');
    return Project(id: id, name: '${patch['name'] ?? 'project'}');
  }

  @override
  Future<void> deleteProject(String id) async {
    writes.add('deleteProject:$id');
  }

  @override
  Future<List<ProjectUnitStats>> projectUnitStats(List<String> projectIds) async => [
        for (final id in projectIds)
          ProjectUnitStats(projectId: id, total: unitRows.length, available: 1, reserved: 1, sold: 0),
      ];

  @override
  Future<Paged<Unit>> unitsPage(UnitsQuery query) async => _page(
        query.status == null || query.status!.isEmpty
            ? unitRows
            : unitRows.where((unit) => unit.status == query.status).toList(),
        query.page,
        query.pageSize,
      );

  @override
  Future<List<Unit>> units({int limit = 500}) async => unitRows.take(limit).toList();

  @override
  Future<Unit?> unit(String id) async =>
      unitRows.where((u) => u.id == id).isEmpty ? null : unitRows.firstWhere((u) => u.id == id);

  @override
  Future<Unit> createUnit(Map<String, dynamic> input) async {
    writes.add('createUnit:${input['code']}');
    return Unit(
      id: 'unit-new',
      code: '${input['code']}',
      status: '${input['status'] ?? 'available'}',
      priceMinor: (input['price_minor'] as int?) ?? 0,
      unitType: '${input['unit_type'] ?? 'residential'}',
    );
  }

  @override
  Future<Unit> updateUnit(String id, Map<String, dynamic> patch) async {
    writes.add('updateUnit:$id');
    return Unit(
      id: id,
      code: '${patch['code'] ?? 'unit'}',
      status: '${patch['status'] ?? 'available'}',
      priceMinor: 0,
      unitType: 'residential',
    );
  }

  @override
  Future<void> deleteUnit(String id) async {
    writes.add('deleteUnit:$id');
  }

  @override
  Future<UnitCounts> unitCounts(UnitsQuery query) async => UnitCounts(
        total: unitRows.length,
        available: unitRows.where((u) => u.status == 'available').length,
        reserved: unitRows.where((u) => u.status == 'reserved').length,
        contracted: unitRows.where((u) => u.status == 'contracted').length,
        sold: unitRows.where((u) => u.status == 'sold').length,
      );

  @override
  Future<Paged<UnitHold>> holdsPage(HoldsQuery query) async => _page(holds, query.page, query.pageSize);

  @override
  Future<Map<String, int>> holdCounts() async => {'active': holds.length, 'finished': 0};

  @override
  Future<UnitHold> createHold({
    required String unitId,
    required int hours,
    String? leadId,
    String? customerName,
    String? customerPhone,
    String? note,
  }) async {
    writes.add('createHold:$unitId:$hours');
    return UnitHold(
      id: 'hold-1',
      unitId: unitId,
      status: 'active',
      expiresAt: DateTime.now().add(Duration(hours: hours)).toIso8601String(),
      customerName: customerName,
    );
  }

  @override
  Future<UnitHold> releaseHold(String id) async {
    writes.add('releaseHold:$id');
    return UnitHold(
      id: id,
      unitId: 'unit-1',
      status: 'released',
      expiresAt: DateTime.now().toIso8601String(),
    );
  }

  @override
  Future<Paged<UnitVisit>> visitsPage(VisitsQuery query) async =>
      _page(visits, query.page, query.pageSize);

  @override
  Future<Map<String, int>> visitCounts() async => {'today': visits.length, 'upcoming': 0, 'past': 0};

  @override
  Future<UnitVisit> createVisit(Map<String, dynamic> input) async {
    writes.add('createVisit:${input['lead_id']}');
    return UnitVisit(
      id: 'visit-1',
      status: 'scheduled',
      scheduledAt: '${input['scheduled_at']}',
      title: input['title'] as String?,
    );
  }

  @override
  Future<UnitVisit> updateVisit(String id, Map<String, dynamic> patch) async {
    writes.add('updateVisit:$id:${patch['status']}');
    return UnitVisit(
      id: id,
      status: '${patch['status'] ?? 'scheduled'}',
      scheduledAt: '2026-12-18T11:00:00',
    );
  }

  @override
  Future<void> deleteVisit(String id) async {
    writes.add('deleteVisit:$id');
  }

  @override
  Future<Paged<Broker>> brokersPage(BrokersQuery query) async =>
      _page(brokerRows, query.page, query.pageSize);

  @override
  Future<List<Broker>> brokers({int limit = 300}) async => brokerRows.take(limit).toList();

  @override
  Future<Broker> createBroker(Map<String, dynamic> input) async {
    writes.add('createBroker:${input['name']}');
    return Broker(id: 'broker-1', name: '${input['name']}', isActive: true);
  }

  @override
  Future<Broker> updateBroker(String id, Map<String, dynamic> patch) async {
    writes.add('updateBroker:$id');
    return Broker(id: id, name: '${patch['name'] ?? 'broker'}', isActive: true);
  }

  @override
  Future<void> deleteBroker(String id) async {
    writes.add('deleteBroker:$id');
  }

  // ---- audit ----

  @override
  Future<Paged<ActivityLogEntry>> activityLogPage(ActivityLogQuery query) async =>
      _page(audit, query.page, query.pageSize);

  @override
  Future<List<String>> activityLogActors() async => const ['owner@rawafed.test'];
}
