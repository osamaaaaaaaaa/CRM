import 'dart:convert';

import 'package:supabase_flutter/supabase_flutter.dart';

import 'api.dart';
import 'models.dart';

/// The client the app ships with.
///
/// Every call here mirrors one the web app makes: the same table, the same columns, the same
/// function and the same arguments. Nothing is computed here that the database already
/// computes, so the numbers on the phone are the numbers on the web.
class SupabaseCrmApi implements CrmApi {
  SupabaseCrmApi({SupabaseClient? client}) : _client = client ?? Supabase.instance.client;

  final SupabaseClient _client;

  PostgrestQueryBuilder _db(String table) => _client.from(table);

  // ---- helpers ----

  static String _sanitize(String term) => term
      .replaceAll(RegExp(r'[,()*%"\\]'), ' ')
      .replaceAll(RegExp(r'\s+'), ' ')
      .trim();

  static String _orSearch(List<String> columns, String term) {
    final pattern = '%${_sanitize(term)}%';
    return columns.map((c) => '$c.ilike.$pattern').join(',');
  }

  static int _from(int page, int pageSize) => (page < 1 ? 1 : page) * pageSize - pageSize;

  /// One page of rows with the total the server counted for the same filters. The count is
  /// asked for on the same query, so the number and the rows can never describe two different
  /// sets.
  Future<Paged<V>> _page<V>(
    PostgrestFilterBuilder<PostgrestList> query, {
    required String order,
    required bool ascending,
    required int page,
    required int pageSize,
    required V Function(Map<String, dynamic>) parse,
    String? secondOrder,
  }) async {
    final from = _from(page, pageSize);
    final res = await query
        .order(order, ascending: ascending, nullsFirst: false)
        .order(secondOrder ?? 'id', ascending: secondOrder == null)
        .range(from, from + pageSize - 1)
        .count(CountOption.exact);
    final rows = res.data.whereType<Map>().map((e) => parse(Map<String, dynamic>.from(e))).toList();
    return Paged<V>(rows: rows, total: res.count);
  }

  /// A head count: no rows travel, and the filters still apply.
  Future<int> _count(PostgrestFilterBuilder<int> query) async => await query;

  static AppSession? _sessionOf(Session? session) {
    if (session == null) return null;
    final claims = _claims(session.accessToken);
    final appMeta = (claims['app_metadata'] as Map?)?.cast<String, dynamic>() ??
        session.user.appMetadata;
    return AppSession(
      userId: session.user.id,
      email: session.user.email ?? '',
      tenantId: appMeta['tenant_id'] as String?,
      tenantRole: appMeta['tenant_role'] as String?,
      accessToken: session.accessToken,
    );
  }

  static Map<String, dynamic> _claims(String token) {
    try {
      final part = token.split('.')[1];
      final decoded = utf8.decode(base64Url.decode(base64Url.normalize(part)));
      return (jsonDecode(decoded) as Map).cast<String, dynamic>();
    } catch (_) {
      return const {};
    }
  }

  static Map<String, dynamic> _map(Object? data) => (data as Map).cast<String, dynamic>();

  // ---- session ----

  @override
  Future<AppSession?> currentSession() async {
    final session = _client.auth.currentSession;
    if (session == null) return null;
    // A token that is about to expire is refreshed once at start, the same way the web does it.
    try {
      final refreshed = await _client.auth.refreshSession();
      return _sessionOf(refreshed.session ?? session);
    } catch (_) {
      return _sessionOf(session);
    }
  }

  @override
  Future<AppSession> signIn(String email, String password) async {
    final res = await _client.auth.signInWithPassword(email: email.trim(), password: password);
    final session = _sessionOf(res.session);
    if (session == null) throw const AuthException('sign_in_failed');
    return session;
  }

  @override
  Future<void> signOut() => _client.auth.signOut();

  @override
  Future<AppSession> refreshClaims() async {
    final refreshed = await _client.auth.refreshSession();
    final session = _sessionOf(refreshed.session);
    if (session == null) throw const AuthException('no_session');
    return session;
  }

  // ---- tenant and people ----

  @override
  Future<Tenant?> activeTenant() async {
    final row = await _db('tenants').select('*').limit(1).maybeSingle();
    return row == null ? null : Tenant.fromMap(row);
  }

  @override
  Future<Tenant> updateTenant(String id, Map<String, dynamic> patch) async {
    final row = await _db('tenants').update(patch).eq('id', id).select('*').single();
    return Tenant.fromMap(row);
  }

  @override
  Future<List<TeamMember>> teamMembers() async {
    final rows = await _client.rpc('list_team_members');
    return (rows as List? ?? const [])
        .whereType<Map>()
        .map((e) => TeamMember.fromMap(Map<String, dynamic>.from(e)))
        .toList();
  }

  @override
  Future<String> inviteMember(String email, String role) async {
    final data = await _client.rpc('invite_member', params: {'p_email': email, 'p_role': role});
    return data?.toString() ?? '';
  }

  @override
  Future<void> removeMember(String membershipId) async {
    await _db('memberships').delete().eq('id', membershipId);
  }

  @override
  Future<void> setMemberDisplayName(String membershipId, String name) async {
    await _client.rpc('set_member_display_name', params: {
      'p_membership_id': membershipId,
      'p_display_name': name,
    });
  }

  @override
  Future<bool> isPlatformAdmin() async {
    try {
      final data = await _client.rpc('is_platform_admin');
      return data == true;
    } catch (_) {
      return false;
    }
  }

  @override
  Future<List<TeamInvite>> teamInvites() async {
    final rows = await _db('team_invites')
        .select('id, email, full_name, role, token, status, created_at')
        .eq('status', 'pending')
        .order('created_at', ascending: false);
    return rows
        .whereType<Map>()
        .map((e) => TeamInvite.fromMap(Map<String, dynamic>.from(e)))
        .toList();
  }

  @override
  Future<TeamInvite> createInvite({
    required String email,
    required String fullName,
    required String role,
  }) async {
    final row = await _db('team_invites').insert({
      'email': email.trim().toLowerCase(),
      'full_name': fullName.trim().isEmpty ? null : fullName.trim(),
      'role': role,
    }).select('id, email, full_name, role, token, status, created_at').single();
    return TeamInvite.fromMap(row);
  }

  @override
  Future<void> revokeInvite(String id) async {
    await _db('team_invites').update({'status': 'revoked'}).eq('id', id);
  }

  // ---- counters and dashboard ----

  @override
  Future<NavCounts> navCounts() async {
    final tomorrow = DateTime.now().toUtc().add(const Duration(days: 1)).toIso8601String();
    final values = await Future.wait([
      _count(_db('leads').count()),
      _count(_db('deals').count()),
      _count(_db('activities').count().isFilter('completed_at', null)),
      _count(_db('activities')
          .count()
          .isFilter('completed_at', null)
          .not('due_at', 'is', null)
          .lt('due_at', tomorrow)),
      _count(_db('quotations').count()),
      _count(_db('invoices').count()),
      _count(_db('invoices').count().eq('status', 'sent')),
    ]);
    return NavCounts(
      leads: values[0],
      deals: values[1],
      openTasks: values[2],
      dueReminders: values[3],
      quotations: values[4],
      invoices: values[5],
      collections: values[6],
    );
  }

  @override
  Future<DashboardSnapshot> dashboardSnapshot(String today) async {
    final data = await _client.rpc('dashboard_snapshot', params: {'p_today': today});
    return DashboardSnapshot.fromMap(_map(data));
  }

  @override
  Future<LeadStatusCounts> leadStatusCounts() async {
    final data = await _client.rpc('lead_status_counts');
    return LeadStatusCounts.fromMap(_map(data));
  }

  @override
  Future<DealTotals> dashboardDealTotals() async {
    final data = await _client.rpc('dashboard_deal_totals');
    return DealTotals.fromMap(_map(data));
  }

  @override
  Future<List<ReportDay>> reportDaily(String fromIso, String toIso) async {
    final data = await _client.rpc('report_daily', params: {'p_from': fromIso, 'p_to': toIso});
    return (data as List? ?? const [])
        .whereType<Map>()
        .map((e) => ReportDay.fromMap(Map<String, dynamic>.from(e)))
        .toList();
  }

  @override
  Future<int> overdueActivitiesCount(String nowIso) async {
    return _count(_db('activities').count().isFilter('completed_at', null).lt('due_at', nowIso));
  }

  // ---- leads ----

  @override
  Future<Paged<Lead>> leadsPage(LeadsQuery query) async {
    var q = _db('leads').select('*');
    if (query.status != null && query.status!.isNotEmpty) q = q.eq('status', query.status!);
    if (query.priority != null && query.priority!.isNotEmpty) q = q.eq('priority', query.priority!);
    final term = query.search.trim();
    if (term.isNotEmpty) q = q.or(_orSearch(['name', 'company_name', 'phone', 'email'], term));
    return _page(
      q,
      order: query.sort,
      ascending: query.dir == 'asc',
      page: query.page,
      pageSize: query.pageSize,
      parse: Lead.fromMap,
    );
  }

  @override
  Future<LeadsTotals> leadsTotals() async {
    final map = _map(await _client.rpc('leads_totals'));
    return LeadsTotals(
      total: intOf(map, 'total'),
      newCount: intOf(map, 'newCount'),
      qualifiedCount: intOf(map, 'qualifiedCount'),
      potentialMinor: intOf(map, 'potentialMinor'),
    );
  }

  @override
  Future<List<Lead>> recentLeads({int limit = 200}) async {
    final rows = await _db('leads').select('*').order('created_at', ascending: false).limit(limit);
    return rows.whereType<Map>().map((e) => Lead.fromMap(Map<String, dynamic>.from(e))).toList();
  }

  @override
  Future<Lead?> lead(String id) async {
    final row = await _db('leads').select('*').eq('id', id).maybeSingle();
    return row == null ? null : Lead.fromMap(row);
  }

  @override
  Future<Lead> createLead(Map<String, dynamic> input) async {
    return Lead.fromMap(await _db('leads').insert(input).select('*').single());
  }

  @override
  Future<Lead> updateLead(String id, Map<String, dynamic> patch) async {
    return Lead.fromMap(await _db('leads').update(patch).eq('id', id).select('*').single());
  }

  @override
  Future<void> deleteLead(String id) async {
    await _db('leads').delete().eq('id', id);
  }

  @override
  Future<String> convertLead({
    required String leadId,
    required bool createCompany,
    required bool createDeal,
    String? dealTitle,
    int? dealAmountMinor,
  }) async {
    final data = await _client.rpc('convert_lead_to_contact', params: {
      'p_lead_id': leadId,
      'p_create_company': createCompany,
      'p_create_deal': createDeal,
      'p_deal_title': dealTitle,
      'p_deal_amount_minor': dealAmountMinor,
    });
    return data.toString();
  }

  // ---- pipeline and deals ----

  @override
  Future<List<Stage>> stages() async {
    final rows = await _client.rpc('ensure_default_pipeline_stages');
    final list = (rows as List? ?? const [])
        .whereType<Map>()
        .map((e) => Stage.fromMap(Map<String, dynamic>.from(e)))
        .toList()
      ..sort((a, b) => a.position.compareTo(b.position));
    return list;
  }

  @override
  Future<List<Deal>> deals({int limit = 200}) async {
    final rows = await _db('deals').select('*').order('created_at', ascending: false).limit(limit);
    return rows.whereType<Map>().map((e) => Deal.fromMap(Map<String, dynamic>.from(e))).toList();
  }

  @override
  Future<List<Deal>> allDeals() async {
    final rows = await _pageAll('deals', '*');
    return rows.map(Deal.fromMap).toList();
  }

  @override
  Future<Paged<Deal>> dealsPage(DealsQuery query) async {
    var q = _db('deals').select('*');
    if (query.stageId != null && query.stageId!.isNotEmpty) q = q.eq('stage_id', query.stageId!);
    if (query.priority != null && query.priority!.isNotEmpty) q = q.eq('priority', query.priority!);
    if (query.companyId != null && query.companyId!.isNotEmpty) {
      q = q.eq('company_id', query.companyId!);
    }
    final term = query.search.trim();
    if (term.isNotEmpty) q = q.or(_orSearch(['title', 'notes'], term));
    return _page(
      q,
      order: query.sort,
      ascending: query.dir == 'asc',
      page: query.page,
      pageSize: query.pageSize,
      parse: Deal.fromMap,
    );
  }

  @override
  Future<Deal?> deal(String id) async {
    final row = await _db('deals').select('*').eq('id', id).maybeSingle();
    return row == null ? null : Deal.fromMap(row);
  }

  @override
  Future<Deal> createDeal(Map<String, dynamic> input) async {
    return Deal.fromMap(await _db('deals').insert(input).select('*').single());
  }

  @override
  Future<Deal> updateDeal(String id, Map<String, dynamic> patch) async {
    return Deal.fromMap(await _db('deals').update(patch).eq('id', id).select('*').single());
  }

  @override
  Future<void> deleteDeal(String id) async {
    await _db('deals').delete().eq('id', id);
  }

  // ---- activities ----

  static String? _windowStart(String tab) {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    if (tab == 'today') return today.toUtc().toIso8601String();
    if (tab == 'upcoming') return today.add(const Duration(days: 1)).toUtc().toIso8601String();
    return null;
  }

  static String? _windowEnd(String tab) {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    if (tab == 'today') return today.add(const Duration(days: 1)).toUtc().toIso8601String();
    if (tab == 'overdue') return today.toUtc().toIso8601String();
    return null;
  }

  static const String _activitySelect =
      '*, lead:leads!lead_id(id,name), deal:deals!deal_id(id,title), '
      'contact:contacts!contact_id(id,name), company:companies!company_id(id,name)';

  @override
  Future<Paged<Activity>> activitiesPage(ActivitiesQuery query) async {
    var q = _db('activities').select(_activitySelect);
    if (['pending', 'today', 'overdue', 'upcoming'].contains(query.tab)) {
      q = q.isFilter('completed_at', null);
    }
    if (query.tab == 'completed') q = q.not('completed_at', 'is', null);
    final start = _windowStart(query.tab);
    final end = _windowEnd(query.tab);
    if (start != null) q = q.gte('due_at', start);
    if (end != null) q = q.lt('due_at', end);
    if (query.kind != null && query.kind!.isNotEmpty) q = q.eq('kind', query.kind!);
    if (query.leadId != null) q = q.eq('lead_id', query.leadId!);
    if (query.contactId != null) q = q.eq('contact_id', query.contactId!);
    if (query.companyId != null) q = q.eq('company_id', query.companyId!);
    if (query.dealId != null) q = q.eq('deal_id', query.dealId!);
    if (query.dueOnly) q = q.not('due_at', 'is', null);
    final term = query.search.trim();
    if (term.isNotEmpty) q = q.or(_orSearch(['subject', 'description'], term));
    return _page(
      q,
      order: query.sort,
      ascending: query.dir == 'asc',
      page: query.page,
      pageSize: query.pageSize,
      parse: Activity.fromMap,
    );
  }

  Future<int> _activityCount(String tab, {required bool dueOnly}) {
    var q = _db('activities').count();
    if (['pending', 'today', 'overdue', 'upcoming'].contains(tab)) {
      q = q.isFilter('completed_at', null);
    }
    if (tab == 'completed') q = q.not('completed_at', 'is', null);
    final start = _windowStart(tab);
    final end = _windowEnd(tab);
    if (start != null) q = q.gte('due_at', start);
    if (end != null) q = q.lt('due_at', end);
    if (dueOnly) q = q.not('due_at', 'is', null);
    return _count(q);
  }

  @override
  Future<ActivityTabCounts> activityCounts({bool dueOnly = false}) async {
    final values = await Future.wait([
      _activityCount('all', dueOnly: dueOnly),
      _activityCount('pending', dueOnly: dueOnly),
      _activityCount('today', dueOnly: dueOnly),
      _activityCount('overdue', dueOnly: dueOnly),
      _activityCount('upcoming', dueOnly: dueOnly),
      _activityCount('completed', dueOnly: dueOnly),
    ]);
    return ActivityTabCounts(
      all: values[0],
      pending: values[1],
      today: values[2],
      overdue: values[3],
      upcoming: values[4],
      completed: values[5],
    );
  }

  @override
  Future<Activity> createActivity(Map<String, dynamic> input) async {
    return Activity.fromMap(await _db('activities').insert(input).select('*').single());
  }

  @override
  Future<Activity> updateActivity(String id, Map<String, dynamic> patch) async {
    return Activity.fromMap(await _db('activities').update(patch).eq('id', id).select('*').single());
  }

  @override
  Future<void> deleteActivity(String id) async {
    await _db('activities').delete().eq('id', id);
  }

  // ---- contacts and companies ----

  @override
  Future<Paged<Contact>> contactsPage(ContactsQuery query) async {
    var q = _db('contacts').select('*');
    if (query.companyId != null && query.companyId!.isNotEmpty) {
      q = q.eq('company_id', query.companyId!);
    }
    final term = query.search.trim();
    if (term.isNotEmpty) q = q.or(_orSearch(['name', 'job_title', 'phone', 'email'], term));
    return _page(
      q,
      order: query.sort,
      ascending: query.dir == 'asc',
      page: query.page,
      pageSize: query.pageSize,
      parse: Contact.fromMap,
    );
  }

  @override
  Future<List<Contact>> contacts({int limit = 200}) async {
    final rows =
        await _db('contacts').select('*').order('created_at', ascending: false).limit(limit);
    return rows.whereType<Map>().map((e) => Contact.fromMap(Map<String, dynamic>.from(e))).toList();
  }

  @override
  Future<Contact?> contact(String id) async {
    final row = await _db('contacts').select('*').eq('id', id).maybeSingle();
    return row == null ? null : Contact.fromMap(row);
  }

  @override
  Future<Contact> createContact(Map<String, dynamic> input) async {
    return Contact.fromMap(await _db('contacts').insert(input).select('*').single());
  }

  @override
  Future<Contact> updateContact(String id, Map<String, dynamic> patch) async {
    return Contact.fromMap(await _db('contacts').update(patch).eq('id', id).select('*').single());
  }

  @override
  Future<void> deleteContact(String id) async {
    await _db('contacts').delete().eq('id', id);
  }

  @override
  Future<Paged<Company>> companiesPage(CompaniesQuery query) async {
    var q = _db('companies').select('*');
    if (query.industry != null && query.industry!.isNotEmpty) q = q.eq('industry', query.industry!);
    final term = query.search.trim();
    if (term.isNotEmpty) q = q.or(_orSearch(['name', 'city', 'phone', 'tax_number'], term));
    return _page(
      q,
      order: query.sort,
      ascending: query.dir == 'asc',
      page: query.page,
      pageSize: query.pageSize,
      parse: Company.fromMap,
    );
  }

  @override
  Future<List<Company>> companies({int limit = 500}) async {
    final rows =
        await _db('companies').select('*').order('created_at', ascending: false).limit(limit);
    return rows.whereType<Map>().map((e) => Company.fromMap(Map<String, dynamic>.from(e))).toList();
  }

  @override
  Future<Company?> company(String id) async {
    final row = await _db('companies').select('*').eq('id', id).maybeSingle();
    return row == null ? null : Company.fromMap(row);
  }

  @override
  Future<Company> createCompany(Map<String, dynamic> input) async {
    return Company.fromMap(await _db('companies').insert(input).select('*').single());
  }

  @override
  Future<Company> updateCompany(String id, Map<String, dynamic> patch) async {
    return Company.fromMap(await _db('companies').update(patch).eq('id', id).select('*').single());
  }

  @override
  Future<void> deleteCompany(String id) async {
    await _db('companies').delete().eq('id', id);
  }

  @override
  Future<List<CompanyDealTotal>> companyDealTotals(List<String> companyIds) async {
    if (companyIds.isEmpty) return const [];
    final data = await _client.rpc('company_deal_totals', params: {'p_company_ids': companyIds});
    return (data as List? ?? const []).whereType<Map>().map((e) {
      final map = Map<String, dynamic>.from(e);
      return CompanyDealTotal(
        companyId: strOr(map, 'company_id', ''),
        dealsCount: intOf(map, 'deals_count'),
        totalMinor: intOf(map, 'total_minor'),
      );
    }).toList();
  }

  // ---- quotations ----

  @override
  Future<Paged<Quotation>> quotationsPage(QuotationsQuery query) async {
    var q = _db('quotations').select('*');
    final today = todayInCairoKey();
    switch (query.tab) {
      case 'draft':
        q = q.eq('status', 'draft');
      case 'accepted':
        q = q.eq('status', 'accepted');
      case 'rejected':
        q = q.eq('status', 'rejected');
      case 'sent':
        q = q.eq('status', 'sent').or('valid_until.is.null,valid_until.gte.$today');
      case 'expired':
        q = q.eq('status', 'sent').lt('valid_until', today);
    }
    final term = query.search.trim();
    if (term.isNotEmpty) q = q.or(_orSearch(['number', 'buyer_name'], term));
    return _page(
      q,
      order: query.sort,
      ascending: query.dir == 'asc',
      page: query.page,
      pageSize: query.pageSize,
      parse: Quotation.fromMap,
    );
  }

  @override
  Future<QuotationTotals> quotationTotals(String today) async {
    final map = _map(await _client.rpc('quotation_totals', params: {'p_today': today}));
    return QuotationTotals(
      total: intOf(map, 'total'),
      draftCount: intOf(map, 'draftCount'),
      sentCount: intOf(map, 'sentCount'),
      acceptedCount: intOf(map, 'acceptedCount'),
      rejectedCount: intOf(map, 'rejectedCount'),
      expiredCount: intOf(map, 'expiredCount'),
      acceptedMinor: intOf(map, 'acceptedMinor'),
      pendingMinor: intOf(map, 'pendingMinor'),
    );
  }

  @override
  Future<Quotation?> quotation(String id) async {
    final row = await _db('quotations').select('*').eq('id', id).maybeSingle();
    return row == null ? null : Quotation.fromMap(row);
  }

  @override
  Future<List<QuotationLine>> quotationLines(String id) async {
    final rows = await _db('quotation_lines')
        .select('*')
        .eq('quotation_id', id)
        .order('position', ascending: true)
        .order('created_at', ascending: true);
    return rows
        .whereType<Map>()
        .map((e) => QuotationLine.fromMap(Map<String, dynamic>.from(e)))
        .toList();
  }

  Map<String, dynamic> _quotationHeader(QuotationInput input) => {
        'buyer_name': input.buyerName.trim(),
        'buyer_tax_number': _clean(input.buyerTaxNumber),
        'buyer_address': _clean(input.buyerAddress),
        'seller_name': input.sellerName.trim(),
        'seller_tax_number': _clean(input.sellerTaxNumber),
        'seller_address': _clean(input.sellerAddress),
        'company_id': input.companyId,
        'contact_id': input.contactId,
        'deal_id': input.dealId,
        'issue_date': input.issueDate,
        'valid_until': input.validUntil,
        'vat_rate_bp': input.vatRateBp,
        'notes': _clean(input.notes),
      };

  static String? _clean(String? value) {
    final trimmed = value?.trim();
    return trimmed == null || trimmed.isEmpty ? null : trimmed;
  }

  List<Map<String, dynamic>> _quotationLineRows(String quotationId, QuotationInput input) {
    var index = 0;
    return input.lines.map((line) {
      index += 1;
      return {
        'quotation_id': quotationId,
        'description': line.description.trim(),
        'item_code': _clean(line.itemCode),
        'quantity_milli': line.quantityMilli,
        'unit_price_minor': line.unitPriceMinor,
        'position': index * 10,
      };
    }).toList();
  }

  @override
  Future<Quotation> createQuotation(QuotationInput input) async {
    final created = await _db('quotations')
        .insert({..._quotationHeader(input), 'discount_minor': 0})
        .select('*')
        .single();
    final id = created['id'] as String;
    final rows = _quotationLineRows(id, input);
    if (rows.isNotEmpty) {
      try {
        await _db('quotation_lines').insert(rows);
      } catch (error) {
        // Never leave a numbered quotation behind with no lines.
        await _db('quotations').delete().eq('id', id);
        rethrow;
      }
    }
    if (input.discountMinor > 0) {
      await _db('quotations').update({'discount_minor': input.discountMinor}).eq('id', id);
    }
    final saved = await quotation(id);
    if (saved == null) throw StateError('quotation_not_found');
    return saved;
  }

  @override
  Future<Quotation> updateQuotation(String id, QuotationInput input) async {
    await _db('quotations').update({..._quotationHeader(input), 'discount_minor': 0}).eq('id', id);
    await _db('quotation_lines').delete().eq('quotation_id', id);
    final rows = _quotationLineRows(id, input);
    if (rows.isNotEmpty) await _db('quotation_lines').insert(rows);
    if (input.discountMinor > 0) {
      await _db('quotations').update({'discount_minor': input.discountMinor}).eq('id', id);
    }
    final saved = await quotation(id);
    if (saved == null) throw StateError('quotation_not_found');
    return saved;
  }

  @override
  Future<Quotation> updateQuotationStatus(String id, String status) async {
    final stamp = DateTime.now().toUtc().toIso8601String();
    final row = await _db('quotations').update({
      'status': status,
      'accepted_at': status == 'accepted' ? stamp : null,
      'rejected_at': status == 'rejected' ? stamp : null,
    }).eq('id', id).select('*').single();
    return Quotation.fromMap(row);
  }

  @override
  Future<String> convertQuotationToInvoice(String id) async {
    final data = await _client.rpc('convert_quotation_to_invoice', params: {'p_quotation_id': id});
    return data.toString();
  }

  @override
  Future<void> deleteQuotation(String id) async {
    await _db('quotations').delete().eq('id', id);
  }

  // ---- invoices ----

  @override
  Future<Paged<Invoice>> invoicesPage(InvoicesQuery query) async {
    // The receipts come with the row: an invoice's balance is the sum of its own payments.
    var q = _db('invoices').select('*, payments:invoice_payments(amount_minor)');
    final today = todayInCairoKey();
    switch (query.tab) {
      case 'draft':
        q = q.eq('status', 'draft');
      case 'sent':
        q = q.eq('status', 'sent').gte('due_date', today);
      case 'partially_paid':
        q = q.eq('status', 'partially_paid');
      case 'paid':
        q = q.eq('status', 'paid');
      case 'void':
        q = q.eq('status', 'void');
      case 'overdue':
        q = q.eq('status', 'sent').lt('due_date', today);
    }
    if (query.companyId != null && query.companyId!.isNotEmpty) {
      q = q.eq('company_id', query.companyId!);
    }
    final term = query.search.trim();
    if (term.isNotEmpty) q = q.or(_orSearch(['number', 'buyer_name'], term));
    return _page(
      q,
      order: query.sort,
      ascending: query.dir == 'asc',
      page: query.page,
      pageSize: query.pageSize,
      parse: Invoice.fromMap,
    );
  }

  @override
  Future<InvoiceTabCounts> invoiceCounts() async {
    final today = todayInCairoKey();
    final values = await Future.wait([
      _count(_db('invoices').count()),
      _count(_db('invoices').count().eq('status', 'draft')),
      _count(_db('invoices').count().eq('status', 'sent').gte('due_date', today)),
      _count(_db('invoices').count().eq('status', 'partially_paid')),
      _count(_db('invoices').count().eq('status', 'paid')),
      _count(_db('invoices').count().eq('status', 'sent').lt('due_date', today)),
      _count(_db('invoices').count().eq('status', 'void')),
    ]);
    return InvoiceTabCounts(
      all: values[0],
      draft: values[1],
      sent: values[2],
      partiallyPaid: values[3],
      paid: values[4],
      overdue: values[5],
      voided: values[6],
    );
  }

  @override
  Future<Invoice?> invoice(String id) async {
    final row = await _db('invoices').select('*').eq('id', id).maybeSingle();
    return row == null ? null : Invoice.fromMap(row);
  }

  @override
  Future<List<InvoiceLine>> invoiceLines(String id) async {
    final rows = await _db('invoice_lines')
        .select('*')
        .eq('invoice_id', id)
        .order('position', ascending: true)
        .order('created_at', ascending: true);
    return rows
        .whereType<Map>()
        .map((e) => InvoiceLine.fromMap(Map<String, dynamic>.from(e)))
        .toList();
  }

  @override
  Future<List<InvoicePayment>> invoicePayments(String id) async {
    final rows = await _db('invoice_payments')
        .select('*')
        .eq('invoice_id', id)
        .order('paid_on', ascending: false);
    return rows
        .whereType<Map>()
        .map((e) => InvoicePayment.fromMap(Map<String, dynamic>.from(e)))
        .toList();
  }

  Map<String, dynamic> _invoiceHeader(InvoiceInput input) => {
        'buyer_name': input.buyerName.trim(),
        'buyer_tax_number': _clean(input.buyerTaxNumber),
        'buyer_address': _clean(input.buyerAddress),
        'seller_name': input.sellerName.trim(),
        'seller_tax_number': _clean(input.sellerTaxNumber),
        'seller_address': _clean(input.sellerAddress),
        'company_id': input.companyId,
        'contact_id': input.contactId,
        'deal_id': input.dealId,
        'quotation_id': input.quotationId,
        'issue_date': input.issueDate,
        'due_date': input.dueDate,
        'vat_rate_bp': input.vatRateBp,
        'notes': _clean(input.notes),
      };

  List<Map<String, dynamic>> _invoiceLineRows(String invoiceId, InvoiceInput input) {
    var index = 0;
    return input.lines.map((line) {
      index += 1;
      return {
        'invoice_id': invoiceId,
        'description': line.description.trim(),
        'item_code': _clean(line.itemCode),
        'stock_item_id': line.stockItemId,
        'quantity_milli': line.quantityMilli,
        'unit_price_minor': line.unitPriceMinor,
        'position': index * 10,
      };
    }).toList();
  }

  @override
  Future<Invoice> createInvoice(InvoiceInput input) async {
    final created = await _db('invoices')
        .insert({..._invoiceHeader(input), 'discount_minor': 0})
        .select('*')
        .single();
    final id = created['id'] as String;
    final rows = _invoiceLineRows(id, input);
    if (rows.isNotEmpty) {
      try {
        await _db('invoice_lines').insert(rows);
      } catch (error) {
        // A number that has been issued is never deleted: the header is voided instead.
        await _client.rpc('void_invoice', params: {
          'p_invoice_id': id,
          'p_reason': 'لم تكتمل بنود الفاتورة',
        });
        rethrow;
      }
    }
    if (input.discountMinor > 0) {
      await _db('invoices').update({'discount_minor': input.discountMinor}).eq('id', id);
    }
    final saved = await invoice(id);
    if (saved == null) throw StateError('invoice_not_found');
    return saved;
  }

  @override
  Future<Invoice> updateInvoice(String id, InvoiceInput input) async {
    await _db('invoices').update({..._invoiceHeader(input), 'discount_minor': 0}).eq('id', id);
    await _db('invoice_lines').delete().eq('invoice_id', id);
    final rows = _invoiceLineRows(id, input);
    if (rows.isNotEmpty) await _db('invoice_lines').insert(rows);
    if (input.discountMinor > 0) {
      await _db('invoices').update({'discount_minor': input.discountMinor}).eq('id', id);
    }
    final saved = await invoice(id);
    if (saved == null) throw StateError('invoice_not_found');
    return saved;
  }

  @override
  Future<Invoice> updateInvoiceStatus(String id, String status) async {
    final row = await _db('invoices').update({'status': status}).eq('id', id).select('*').single();
    return Invoice.fromMap(row);
  }

  @override
  Future<Invoice> voidInvoice(String id, String reason) async {
    final data = await _client.rpc('void_invoice', params: {'p_invoice_id': id, 'p_reason': reason});
    return Invoice.fromMap(_map(data));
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
    final row = await _db('invoice_payments').insert({
      'invoice_id': invoiceId,
      'amount_minor': amountMinor,
      'paid_on': paidOn,
      'method': method,
      'reference': _clean(reference),
      'note': _clean(note),
    }).select('*').single();
    return InvoicePayment.fromMap(row);
  }

  @override
  Future<CollectionsTotals> collectionsTotals(String today) async {
    final data = await _client.rpc('collections_totals', params: {'p_today': today});
    return CollectionsTotals.fromMap(_map(data));
  }

  @override
  Future<Paged<CustomerDebt>> collectionsCustomers(CollectionsQuery query) async {
    final data = await _client.rpc('collections_customers', params: {
      'p_today': query.today,
      'p_limit': query.pageSize,
      'p_offset': _from(query.page, query.pageSize),
      'p_search': _clean(query.search),
      'p_sort': query.sort,
      'p_dir': query.dir,
    });
    final rows = (data as List? ?? const [])
        .whereType<Map>()
        .map((e) => CustomerDebt.fromMap(Map<String, dynamic>.from(e)))
        .toList();
    return Paged<CustomerDebt>(rows: rows, total: rows.isEmpty ? 0 : rows.first.totalCount);
  }

  @override
  Future<Paged<Invoice>> owedInvoicesPage(OwedQuery query) async {
    var q = _db('invoices').select('*').eq('status', 'sent');
    final term = query.search.trim();
    if (term.isNotEmpty) q = q.or(_orSearch(['buyer_name', 'number'], term));
    return _page(
      q,
      order: query.sort,
      ascending: query.dir == 'asc',
      page: query.page,
      pageSize: query.pageSize,
      parse: Invoice.fromMap,
    );
  }

  @override
  Future<Activity> logPaymentReminder({
    required Invoice invoice,
    required String message,
    required String channel,
  }) async {
    final row = await _db('activities').insert({
      'kind': channel == 'whatsapp' ? 'whatsapp' : 'note',
      'subject': 'تذكير سداد — ${invoice.number}',
      'description': message,
      'completed_at': DateTime.now().toUtc().toIso8601String(),
      'contact_id': invoice.contactId,
      'company_id': invoice.companyId,
      'deal_id': invoice.dealId,
    }).select('*').single();
    return Activity.fromMap(row);
  }

  // ---- reports and forecast ----

  Future<List<Map<String, dynamic>>> _pageAll(String table, String columns) async {
    const pageSize = 1000;
    final rows = <Map<String, dynamic>>[];
    for (var from = 0; ; from += pageSize) {
      final batch = await _db(table)
          .select(columns)
          .order('created_at', ascending: true)
          .order('id', ascending: true)
          .range(from, from + pageSize - 1);
      rows.addAll(batch.whereType<Map>().map((e) => Map<String, dynamic>.from(e)));
      if (batch.length < pageSize) return rows;
    }
  }

  @override
  Future<ReportRows> reportRows() async {
    final results = await Future.wait([
      _pageAll('leads', 'id, status, source, created_at, amount_minor, converted_contact_id'),
      _pageAll('deals', 'id, stage_id, lead_id, amount_minor, created_at'),
    ]);
    return ReportRows(
      leads: results[0].map(ReportLeadRow.fromMap).toList(),
      deals: results[1].map(ReportDealRow.fromMap).toList(),
    );
  }

  @override
  Future<List<SalesTarget>> salesTargets(String fromKey, String toKey) async {
    final rows = await _db('sales_targets')
        .select('*')
        .gte('period_start', fromKey)
        .lte('period_start', toKey)
        .order('period_start', ascending: true);
    return rows
        .whereType<Map>()
        .map((e) => SalesTarget.fromMap(Map<String, dynamic>.from(e)))
        .toList();
  }

  @override
  Future<SalesTarget> saveTarget(Map<String, dynamic> input) async {
    final row = await _db('sales_targets')
        .upsert(input, onConflict: 'tenant_id,user_id,period_start')
        .select('*')
        .single();
    return SalesTarget.fromMap(row);
  }

  @override
  Future<void> deleteTarget(String id) async {
    await _db('sales_targets').delete().eq('id', id);
  }

  // ---- real estate ----

  @override
  Future<Paged<Project>> projectsPage(ProjectsQuery query) async {
    var q = _db('projects').select('*');
    final term = query.search.trim();
    if (term.isNotEmpty) q = q.or(_orSearch(['name', 'developer', 'location'], term));
    return _page(
      q,
      order: query.sort,
      ascending: query.dir == 'asc',
      page: query.page,
      pageSize: query.pageSize,
      parse: Project.fromMap,
    );
  }

  @override
  Future<List<Project>> projects({int limit = 500}) async {
    final rows =
        await _db('projects').select('*').order('created_at', ascending: false).limit(limit);
    return rows.whereType<Map>().map((e) => Project.fromMap(Map<String, dynamic>.from(e))).toList();
  }

  @override
  Future<Project?> project(String id) async {
    final row = await _db('projects').select('*').eq('id', id).maybeSingle();
    return row == null ? null : Project.fromMap(row);
  }

  @override
  Future<Project> createProject(Map<String, dynamic> input) async {
    return Project.fromMap(await _db('projects').insert(input).select('*').single());
  }

  @override
  Future<Project> updateProject(String id, Map<String, dynamic> patch) async {
    return Project.fromMap(await _db('projects').update(patch).eq('id', id).select('*').single());
  }

  @override
  Future<void> deleteProject(String id) async {
    await _db('projects').delete().eq('id', id);
  }

  @override
  Future<List<ProjectUnitStats>> projectUnitStats(List<String> projectIds) async {
    if (projectIds.isEmpty) return const [];
    final data = await _client.rpc('project_unit_stats', params: {'p_project_ids': projectIds});
    return (data as List? ?? const [])
        .whereType<Map>()
        .map((e) => ProjectUnitStats.fromMap(Map<String, dynamic>.from(e)))
        .toList();
  }

  @override
  Future<Paged<Unit>> unitsPage(UnitsQuery query) async {
    var q = _db('units').select('*');
    if (query.projectId != null && query.projectId!.isNotEmpty) {
      q = q.eq('project_id', query.projectId!);
    }
    if (query.status != null && query.status!.isNotEmpty) q = q.eq('status', query.status!);
    if (query.unitType != null && query.unitType!.isNotEmpty) q = q.eq('unit_type', query.unitType!);
    if (query.minArea != null) q = q.gte('area_sqm', query.minArea!);
    if (query.maxArea != null) q = q.lte('area_sqm', query.maxArea!);
    if (query.minPriceMinor != null) q = q.gte('price_minor', query.minPriceMinor!);
    if (query.maxPriceMinor != null) q = q.lte('price_minor', query.maxPriceMinor!);
    final term = query.search.trim();
    if (term.isNotEmpty) q = q.or(_orSearch(['code', 'floor', 'building'], term));
    return _page(
      q,
      order: query.sort,
      ascending: query.dir == 'asc',
      page: query.page,
      pageSize: query.pageSize,
      parse: Unit.fromMap,
    );
  }

  @override
  Future<List<Unit>> units({int limit = 500}) async {
    final rows = await _db('units').select('*').order('code', ascending: true).limit(limit);
    return rows.whereType<Map>().map((e) => Unit.fromMap(Map<String, dynamic>.from(e))).toList();
  }

  @override
  Future<Unit?> unit(String id) async {
    final row = await _db('units').select('*').eq('id', id).maybeSingle();
    return row == null ? null : Unit.fromMap(row);
  }

  @override
  Future<Unit> createUnit(Map<String, dynamic> input) async {
    return Unit.fromMap(await _db('units').insert(input).select('*').single());
  }

  @override
  Future<Unit> updateUnit(String id, Map<String, dynamic> patch) async {
    return Unit.fromMap(await _db('units').update(patch).eq('id', id).select('*').single());
  }

  @override
  Future<void> deleteUnit(String id) async {
    await _db('units').delete().eq('id', id);
  }

  @override
  Future<UnitCounts> unitCounts(UnitsQuery query) async {
    PostgrestFilterBuilder<int> build(String? status) {
      var q = _db('units').count();
      if (query.projectId != null && query.projectId!.isNotEmpty) {
        q = q.eq('project_id', query.projectId!);
      }
      if (query.unitType != null && query.unitType!.isNotEmpty) {
        q = q.eq('unit_type', query.unitType!);
      }
      if (status != null) q = q.eq('status', status);
      final term = query.search.trim();
      if (term.isNotEmpty) q = q.or(_orSearch(['code', 'floor', 'building'], term));
      return q;
    }

    final values = await Future.wait([
      _count(build(null)),
      _count(build('available')),
      _count(build('reserved')),
      _count(build('contracted')),
      _count(build('sold')),
    ]);
    return UnitCounts(
      total: values[0],
      available: values[1],
      reserved: values[2],
      contracted: values[3],
      sold: values[4],
    );
  }

  @override
  Future<Paged<UnitHold>> holdsPage(HoldsQuery query) async {
    final now = DateTime.now().toUtc().toIso8601String();
    var q = _db('unit_holds').select('*, unit:units!unit_id(id,code,unit_type)');
    if (query.scope == 'active') {
      q = q.eq('status', 'active').gt('expires_at', now);
    } else {
      q = q.or('status.neq.active,expires_at.lte.$now');
    }
    final term = query.search.trim();
    if (term.isNotEmpty) q = q.or(_orSearch(['customer_name', 'customer_phone'], term));
    return _page(
      q,
      order: query.sort,
      ascending: query.dir == 'asc',
      page: query.page,
      pageSize: query.pageSize,
      parse: UnitHold.fromMap,
    );
  }

  @override
  Future<Map<String, int>> holdCounts() async {
    final now = DateTime.now().toUtc().toIso8601String();
    final values = await Future.wait([
      _count(_db('unit_holds').count().eq('status', 'active').gt('expires_at', now)),
      _count(_db('unit_holds').count().or('status.neq.active,expires_at.lte.$now')),
    ]);
    return {'active': values[0], 'finished': values[1]};
  }

  @override
  Future<UnitHold> createHold({
    required String unitId,
    required int hours,
    String? leadId,
    String? customerName,
    String? customerPhone,
    String? note,
  }) async {
    final data = await _client.rpc('create_unit_hold', params: {
      'p_unit_id': unitId,
      'p_hours': hours,
      'p_lead_id': leadId,
      'p_customer_name': _clean(customerName),
      'p_customer_phone': _clean(customerPhone),
      'p_note': _clean(note),
    });
    return UnitHold.fromMap(_map(data));
  }

  @override
  Future<UnitHold> releaseHold(String id) async {
    final data = await _client.rpc('release_unit_hold', params: {'p_hold_id': id});
    return UnitHold.fromMap(_map(data));
  }

  @override
  Future<Paged<UnitVisit>> visitsPage(VisitsQuery query) async {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    String? gte;
    String? lt;
    if (query.tab == 'today') {
      gte = today.toUtc().toIso8601String();
      lt = today.add(const Duration(days: 1)).toUtc().toIso8601String();
    } else if (query.tab == 'upcoming') {
      gte = today.add(const Duration(days: 1)).toUtc().toIso8601String();
    } else {
      lt = today.toUtc().toIso8601String();
    }
    var q = _db('unit_visits').select('*, lead:leads(id,name), unit:units(id,code,project_id)');
    if (gte != null) q = q.gte('scheduled_at', gte);
    if (lt != null) q = q.lt('scheduled_at', lt);
    final term = query.search.trim();
    if (term.isNotEmpty) q = q.or(_orSearch(['title', 'notes'], term));
    return _page(
      q,
      order: query.sort,
      ascending: query.dir == 'asc',
      page: query.page,
      pageSize: query.pageSize,
      parse: UnitVisit.fromMap,
    );
  }

  @override
  Future<Map<String, int>> visitCounts() async {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final tomorrow = today.add(const Duration(days: 1));
    final values = await Future.wait([
      _count(_db('unit_visits')
          .count()
          .gte('scheduled_at', today.toUtc().toIso8601String())
          .lt('scheduled_at', tomorrow.toUtc().toIso8601String())),
      _count(_db('unit_visits').count().gte('scheduled_at', tomorrow.toUtc().toIso8601String())),
      _count(_db('unit_visits').count().lt('scheduled_at', today.toUtc().toIso8601String())),
    ]);
    return {'today': values[0], 'upcoming': values[1], 'past': values[2]};
  }

  @override
  Future<UnitVisit> createVisit(Map<String, dynamic> input) async {
    return UnitVisit.fromMap(await _db('unit_visits').insert(input).select('*').single());
  }

  @override
  Future<UnitVisit> updateVisit(String id, Map<String, dynamic> patch) async {
    return UnitVisit.fromMap(await _db('unit_visits').update(patch).eq('id', id).select('*').single());
  }

  @override
  Future<void> deleteVisit(String id) async {
    await _db('unit_visits').delete().eq('id', id);
  }

  @override
  Future<Paged<Broker>> brokersPage(BrokersQuery query) async {
    var q = _db('brokers').select('*');
    if (query.activeOnly) q = q.eq('is_active', true);
    final term = query.search.trim();
    if (term.isNotEmpty) q = q.or(_orSearch(['name', 'company_name', 'phone', 'email'], term));
    return _page(
      q,
      order: query.sort,
      ascending: query.dir == 'asc',
      page: query.page,
      pageSize: query.pageSize,
      parse: Broker.fromMap,
    );
  }

  @override
  Future<List<Broker>> brokers({int limit = 300}) async {
    final rows = await _db('brokers').select('*').order('name', ascending: true).limit(limit);
    return rows.whereType<Map>().map((e) => Broker.fromMap(Map<String, dynamic>.from(e))).toList();
  }

  @override
  Future<Broker> createBroker(Map<String, dynamic> input) async {
    return Broker.fromMap(await _db('brokers').insert(input).select('*').single());
  }

  @override
  Future<Broker> updateBroker(String id, Map<String, dynamic> patch) async {
    return Broker.fromMap(await _db('brokers').update(patch).eq('id', id).select('*').single());
  }

  @override
  Future<void> deleteBroker(String id) async {
    await _db('brokers').delete().eq('id', id);
  }

  // ---- audit ----

  @override
  Future<Paged<ActivityLogEntry>> activityLogPage(ActivityLogQuery query) async {
    var q = _db('activity_log').select('*');
    if (query.tableName != null && query.tableName!.isNotEmpty) {
      q = q.eq('table_name', query.tableName!);
    }
    if (query.actorId != null && query.actorId!.isNotEmpty) q = q.eq('actor_id', query.actorId!);
    return _page(
      q,
      order: 'occurred_at',
      ascending: false,
      page: query.page,
      pageSize: query.pageSize,
      parse: ActivityLogEntry.fromMap,
    );
  }

  @override
  Future<List<String>> activityLogActors() async {
    try {
      final data = await _client.rpc('activity_log_actors');
      return (data as List? ?? const [])
          .map((e) => e is Map ? (e['actor_email'] ?? '').toString() : e.toString())
          .where((e) => e.isNotEmpty)
          .toList();
    } catch (_) {
      return const [];
    }
  }
}
