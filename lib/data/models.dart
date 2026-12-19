/// The rows the app reads, as plain classes.
///
/// Field names match the database's columns one for one, so a query result goes straight in
/// and nothing is renamed on the way: what the web app reads is what this app reads.
library;

dynamic _pick(Map<String, dynamic> m, String key) => m[key];

String? str(Map<String, dynamic> m, String key) {
  final v = _pick(m, key);
  if (v == null) return null;
  return v.toString();
}

String strOr(Map<String, dynamic> m, String key, String fallback) => str(m, key) ?? fallback;

int intOf(Map<String, dynamic> m, String key, [int fallback = 0]) {
  final v = _pick(m, key);
  if (v is num) return v.toInt();
  if (v is String) return int.tryParse(v) ?? fallback;
  return fallback;
}

int? intOrNull(Map<String, dynamic> m, String key) {
  final v = _pick(m, key);
  if (v is num) return v.toInt();
  if (v is String) return int.tryParse(v);
  return null;
}

double? numOrNull(Map<String, dynamic> m, String key) {
  final v = _pick(m, key);
  if (v is num) return v.toDouble();
  if (v is String) return double.tryParse(v);
  return null;
}

bool boolOf(Map<String, dynamic> m, String key, [bool fallback = false]) {
  final v = _pick(m, key);
  if (v is bool) return v;
  if (v is String) return v == 'true';
  return fallback;
}

Map<String, dynamic>? mapOf(Map<String, dynamic> m, String key) {
  final v = _pick(m, key);
  return v is Map ? Map<String, dynamic>.from(v) : null;
}

List<Map<String, dynamic>> listOf(Map<String, dynamic> m, String key) {
  final v = _pick(m, key);
  if (v is List) {
    return v.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
  }
  return const [];
}

/// One page of rows plus the total the server counted for the same filters.
class Paged<V> {
  const Paged({required this.rows, required this.total});

  final List<V> rows;
  final int total;

  static Paged<V> from<V>(Map<String, dynamic> body, V Function(Map<String, dynamic>) parse) {
    final rows = (body['rows'] as List? ?? const [])
        .whereType<Map>()
        .map((e) => parse(Map<String, dynamic>.from(e)))
        .toList();
    return Paged<V>(rows: rows, total: intOf(body, 'total'));
  }
}

/// Who is signed in and what they may do. The role travels in the token's `app_metadata`.
class AppSession {
  const AppSession({
    required this.userId,
    required this.email,
    this.tenantId,
    this.tenantRole,
    this.accessToken,
  });

  final String userId;
  final String email;
  final String? tenantId;
  final String? tenantRole;
  final String? accessToken;

  bool get canWrite =>
      tenantRole == 'owner' || tenantRole == 'admin' || tenantRole == 'sales' || tenantRole == 'support';
  bool get canManage => tenantRole == 'owner' || tenantRole == 'admin';
  bool get isViewer => tenantRole == 'viewer';

  AppSession copyWith({String? tenantId, String? tenantRole}) => AppSession(
        userId: userId,
        email: email,
        tenantId: tenantId ?? this.tenantId,
        tenantRole: tenantRole ?? this.tenantRole,
        accessToken: accessToken,
      );
}

class Tenant {
  const Tenant({
    required this.id,
    required this.name,
    required this.businessType,
    required this.enabledModules,
    this.phone,
    this.address,
    this.city,
    this.taxNumber,
    this.commercialRegister,
    this.logoPath,
    this.vatRateBp = 1400,
    this.slug,
    this.status,
  });

  final String id;
  final String name;
  final String businessType;
  final List<String> enabledModules;
  final String? phone;
  final String? address;
  final String? city;
  final String? taxNumber;
  final String? commercialRegister;
  final String? logoPath;
  final int vatRateBp;
  final String? slug;
  final String? status;

  bool get isRealEstate => businessType == 'real_estate';

  factory Tenant.fromMap(Map<String, dynamic> m) => Tenant(
        id: strOr(m, 'id', ''),
        name: strOr(m, 'name', ''),
        businessType: strOr(m, 'business_type', 'other'),
        enabledModules: (m['enabled_modules'] as List? ?? const []).map((e) => e.toString()).toList(),
        phone: str(m, 'phone'),
        address: str(m, 'address'),
        city: str(m, 'city'),
        taxNumber: str(m, 'tax_number'),
        commercialRegister: str(m, 'commercial_register'),
        logoPath: str(m, 'logo_path'),
        vatRateBp: intOf(m, 'vat_rate_bp', 1400),
        slug: str(m, 'slug'),
        status: str(m, 'status'),
      );
}

class TeamMember {
  const TeamMember({
    required this.membershipId,
    required this.userId,
    required this.role,
    required this.status,
    this.displayName,
    this.email,
  });

  final String membershipId;
  final String userId;
  final String role;
  final String status;
  final String? displayName;
  final String? email;

  String get name {
    final display = displayName?.trim();
    if (display != null && display.isNotEmpty) return display;
    final mail = email ?? '';
    final at = mail.indexOf('@');
    return at > 0 ? mail.substring(0, at) : (mail.isEmpty ? '—' : mail);
  }

  factory TeamMember.fromMap(Map<String, dynamic> m) => TeamMember(
        membershipId: strOr(m, 'membership_id', strOr(m, 'id', '')),
        userId: strOr(m, 'user_id', ''),
        role: strOr(m, 'role', 'viewer'),
        status: strOr(m, 'status', 'active'),
        displayName: str(m, 'display_name'),
        email: str(m, 'email'),
      );
}

/// An invitation the owner sends himself: the token is the whole secret.
class TeamInvite {
  const TeamInvite({
    required this.id,
    required this.email,
    required this.role,
    required this.token,
    this.fullName,
    this.status = 'pending',
    this.createdAt,
  });

  final String id;
  final String email;
  final String role;
  final String token;
  final String? fullName;
  final String status;
  final String? createdAt;

  String get name => (fullName ?? '').trim().isEmpty ? email : fullName!.trim();

  factory TeamInvite.fromMap(Map<String, dynamic> m) => TeamInvite(
        id: strOr(m, 'id', ''),
        email: strOr(m, 'email', ''),
        role: strOr(m, 'role', 'sales'),
        token: strOr(m, 'token', ''),
        fullName: str(m, 'full_name'),
        status: strOr(m, 'status', 'pending'),
        createdAt: str(m, 'created_at'),
      );
}

class DashboardSnapshot {
  const DashboardSnapshot({
    this.leads = 0,
    this.deals = 0,
    this.contacts = 0,
    this.companies = 0,
    this.units = 0,
    this.availableUnits = 0,
    this.visitsUpcoming = 0,
    this.openTasks = 0,
    this.openValueMinor = 0,
    this.weightedMinor = 0,
    this.wonValueMinor = 0,
    this.lostValueMinor = 0,
    this.outstandingMinor = 0,
  });

  final int leads;
  final int deals;
  final int contacts;
  final int companies;
  final int units;
  final int availableUnits;
  final int visitsUpcoming;
  final int openTasks;
  final int openValueMinor;
  final int weightedMinor;
  final int wonValueMinor;
  final int lostValueMinor;
  final int outstandingMinor;

  factory DashboardSnapshot.fromMap(Map<String, dynamic> m) => DashboardSnapshot(
        leads: intOf(m, 'leads'),
        deals: intOf(m, 'deals'),
        contacts: intOf(m, 'contacts'),
        companies: intOf(m, 'companies'),
        units: intOf(m, 'units'),
        availableUnits: intOf(m, 'availableUnits'),
        visitsUpcoming: intOf(m, 'visitsUpcoming'),
        openTasks: intOf(m, 'openTasks'),
        openValueMinor: intOf(m, 'openValueMinor'),
        weightedMinor: intOf(m, 'weightedMinor'),
        wonValueMinor: intOf(m, 'wonValueMinor'),
        lostValueMinor: intOf(m, 'lostValueMinor'),
        outstandingMinor: intOf(m, 'outstandingMinor'),
      );
}

class LeadStatusCounts {
  const LeadStatusCounts({
    this.newCount = 0,
    this.contacted = 0,
    this.qualified = 0,
    this.won = 0,
    this.lost = 0,
    this.total = 0,
  });

  final int newCount;
  final int contacted;
  final int qualified;
  final int won;
  final int lost;
  final int total;

  factory LeadStatusCounts.fromMap(Map<String, dynamic> m) => LeadStatusCounts(
        newCount: intOf(m, 'new'),
        contacted: intOf(m, 'contacted'),
        qualified: intOf(m, 'qualified'),
        won: intOf(m, 'won'),
        lost: intOf(m, 'lost'),
        total: intOf(m, 'total'),
      );
}

class StageTotal {
  const StageTotal({required this.stageId, required this.count, required this.totalMinor});

  final String stageId;
  final int count;
  final int totalMinor;

  factory StageTotal.fromMap(Map<String, dynamic> m) => StageTotal(
        stageId: strOr(m, 'stageId', ''),
        count: intOf(m, 'count'),
        totalMinor: intOf(m, 'totalMinor'),
      );
}

class DealTotals {
  const DealTotals({
    this.dealCount = 0,
    this.openCount = 0,
    this.wonCount = 0,
    this.lostCount = 0,
    this.stages = const [],
  });

  final int dealCount;
  final int openCount;
  final int wonCount;
  final int lostCount;
  final List<StageTotal> stages;

  factory DealTotals.fromMap(Map<String, dynamic> m) => DealTotals(
        dealCount: intOf(m, 'dealCount'),
        openCount: intOf(m, 'openCount'),
        wonCount: intOf(m, 'wonCount'),
        lostCount: intOf(m, 'lostCount'),
        stages: listOf(m, 'stages').map(StageTotal.fromMap).toList(),
      );
}

class ReportDay {
  const ReportDay({
    required this.day,
    this.leadsCreated = 0,
    this.dealsCreated = 0,
    this.openValueMinor = 0,
    this.weightedMinor = 0,
    this.wonValueMinor = 0,
    this.tasksCompleted = 0,
  });

  final String day;
  final int leadsCreated;
  final int dealsCreated;
  final int openValueMinor;
  final int weightedMinor;
  final int wonValueMinor;
  final int tasksCompleted;

  factory ReportDay.fromMap(Map<String, dynamic> m) => ReportDay(
        day: strOr(m, 'day', ''),
        leadsCreated: intOf(m, 'leadsCreated', intOf(m, 'leads_created')),
        dealsCreated: intOf(m, 'dealsCreated', intOf(m, 'deals_created')),
        openValueMinor: intOf(m, 'openValueMinor', intOf(m, 'open_value_minor')),
        weightedMinor: intOf(m, 'weightedMinor', intOf(m, 'weighted_minor')),
        wonValueMinor: intOf(m, 'wonValueMinor', intOf(m, 'won_value_minor')),
        tasksCompleted: intOf(m, 'tasksCompleted', intOf(m, 'tasks_completed')),
      );
}

class Lead {
  const Lead({
    required this.id,
    required this.name,
    required this.status,
    this.phone,
    this.whatsapp,
    this.email,
    this.companyName,
    this.jobTitle,
    this.city,
    this.source,
    this.priority = 'medium',
    this.amountMinor,
    this.currency = 'EGP',
    this.notes,
    this.lostReason,
    this.nextFollowUpAt,
    this.ownerId,
    this.createdAt,
    this.convertedContactId,
  });

  final String id;
  final String name;
  final String status;
  final String? phone;
  final String? whatsapp;
  final String? email;
  final String? companyName;
  final String? jobTitle;
  final String? city;
  final String? source;
  final String priority;
  final int? amountMinor;
  final String currency;
  final String? notes;
  final String? lostReason;
  final String? nextFollowUpAt;
  final String? ownerId;
  final String? createdAt;
  final String? convertedContactId;

  factory Lead.fromMap(Map<String, dynamic> m) => Lead(
        id: strOr(m, 'id', ''),
        name: strOr(m, 'name', ''),
        status: strOr(m, 'status', 'new'),
        phone: str(m, 'phone'),
        whatsapp: str(m, 'whatsapp'),
        email: str(m, 'email'),
        companyName: str(m, 'company_name'),
        jobTitle: str(m, 'job_title'),
        city: str(m, 'city'),
        source: str(m, 'source'),
        priority: strOr(m, 'priority', 'medium'),
        amountMinor: intOrNull(m, 'amount_minor'),
        currency: strOr(m, 'currency', 'EGP'),
        notes: str(m, 'notes'),
        lostReason: str(m, 'lost_reason'),
        nextFollowUpAt: str(m, 'next_follow_up_at'),
        ownerId: str(m, 'owner_id'),
        createdAt: str(m, 'created_at'),
        convertedContactId: str(m, 'converted_contact_id'),
      );
}

class Stage {
  const Stage({
    required this.id,
    required this.name,
    required this.position,
    required this.probability,
    required this.color,
    required this.isWon,
    required this.isLost,
  });

  final String id;
  final String name;
  final int position;
  final int probability;
  final String color;
  final bool isWon;
  final bool isLost;

  factory Stage.fromMap(Map<String, dynamic> m) => Stage(
        id: strOr(m, 'id', ''),
        name: strOr(m, 'name', ''),
        position: intOf(m, 'position'),
        probability: intOf(m, 'probability'),
        color: strOr(m, 'color', 'slate'),
        isWon: boolOf(m, 'is_won'),
        isLost: boolOf(m, 'is_lost'),
      );
}

class Deal {
  const Deal({
    required this.id,
    required this.title,
    required this.stageId,
    required this.amountMinor,
    this.currency = 'EGP',
    this.expectedCloseDate,
    this.priority = 'medium',
    this.companyId,
    this.contactId,
    this.leadId,
    this.unitId,
    this.ownerId,
    this.notes,
    this.lostReason,
    this.createdAt,
    this.brokerId,
  });

  final String id;
  final String title;
  final String stageId;
  final int amountMinor;
  final String currency;
  final String? expectedCloseDate;
  final String priority;
  final String? companyId;
  final String? contactId;
  final String? leadId;
  final String? unitId;
  final String? ownerId;
  final String? notes;
  final String? lostReason;
  final String? createdAt;
  final String? brokerId;

  factory Deal.fromMap(Map<String, dynamic> m) => Deal(
        id: strOr(m, 'id', ''),
        title: strOr(m, 'title', ''),
        stageId: strOr(m, 'stage_id', ''),
        amountMinor: intOf(m, 'amount_minor'),
        currency: strOr(m, 'currency', 'EGP'),
        expectedCloseDate: str(m, 'expected_close_date'),
        priority: strOr(m, 'priority', 'medium'),
        companyId: str(m, 'company_id'),
        contactId: str(m, 'contact_id'),
        leadId: str(m, 'lead_id'),
        unitId: str(m, 'unit_id'),
        ownerId: str(m, 'owner_id'),
        notes: str(m, 'notes'),
        lostReason: str(m, 'lost_reason'),
        createdAt: str(m, 'created_at'),
        brokerId: str(m, 'broker_id'),
      );
}

class Activity {
  const Activity({
    required this.id,
    required this.kind,
    required this.subject,
    this.description,
    this.dueAt,
    this.completedAt,
    this.priority = 'medium',
    this.leadId,
    this.dealId,
    this.contactId,
    this.companyId,
    this.assignedTo,
    this.createdAt,
    this.leadName,
    this.dealTitle,
    this.contactName,
    this.companyName,
  });

  final String id;
  final String kind;
  final String subject;
  final String? description;
  final String? dueAt;
  final String? completedAt;
  final String priority;
  final String? leadId;
  final String? dealId;
  final String? contactId;
  final String? companyId;
  final String? assignedTo;
  final String? createdAt;
  final String? leadName;
  final String? dealTitle;
  final String? contactName;
  final String? companyName;

  bool get isDone => completedAt != null && completedAt!.isNotEmpty;

  /// The record this task hangs off, named, so a list row says what it is about.
  String? get recordLabel => leadName ?? dealTitle ?? contactName ?? companyName;

  factory Activity.fromMap(Map<String, dynamic> m) {
    final lead = mapOf(m, 'lead');
    final deal = mapOf(m, 'deal');
    final contact = mapOf(m, 'contact');
    final company = mapOf(m, 'company');
    return Activity(
      id: strOr(m, 'id', ''),
      kind: strOr(m, 'kind', 'task'),
      subject: strOr(m, 'subject', ''),
      description: str(m, 'description'),
      dueAt: str(m, 'due_at'),
      completedAt: str(m, 'completed_at'),
      priority: strOr(m, 'priority', 'medium'),
      leadId: str(m, 'lead_id'),
      dealId: str(m, 'deal_id'),
      contactId: str(m, 'contact_id'),
      companyId: str(m, 'company_id'),
      assignedTo: str(m, 'assigned_to'),
      createdAt: str(m, 'created_at'),
      leadName: lead == null ? null : str(lead, 'name'),
      dealTitle: deal == null ? null : str(deal, 'title'),
      contactName: contact == null ? null : str(contact, 'name'),
      companyName: company == null ? null : str(company, 'name'),
    );
  }
}

class Contact {
  const Contact({
    required this.id,
    required this.name,
    this.companyId,
    this.jobTitle,
    this.phone,
    this.whatsapp,
    this.email,
    this.city,
    this.source,
    this.notes,
    this.ownerId,
    this.createdAt,
  });

  final String id;
  final String name;
  final String? companyId;
  final String? jobTitle;
  final String? phone;
  final String? whatsapp;
  final String? email;
  final String? city;
  final String? source;
  final String? notes;
  final String? ownerId;
  final String? createdAt;

  factory Contact.fromMap(Map<String, dynamic> m) => Contact(
        id: strOr(m, 'id', ''),
        name: strOr(m, 'name', ''),
        companyId: str(m, 'company_id'),
        jobTitle: str(m, 'job_title'),
        phone: str(m, 'phone'),
        whatsapp: str(m, 'whatsapp'),
        email: str(m, 'email'),
        city: str(m, 'city'),
        source: str(m, 'source'),
        notes: str(m, 'notes'),
        ownerId: str(m, 'owner_id'),
        createdAt: str(m, 'created_at'),
      );
}

class Company {
  const Company({
    required this.id,
    required this.name,
    this.industry,
    this.city,
    this.phone,
    this.website,
    this.taxNumber,
    this.commercialRegister,
    this.address,
    this.notes,
    this.employeesCount,
    this.annualRevenueMinor,
    this.ownerId,
    this.createdAt,
  });

  final String id;
  final String name;
  final String? industry;
  final String? city;
  final String? phone;
  final String? website;
  final String? taxNumber;
  final String? commercialRegister;
  final String? address;
  final String? notes;
  final int? employeesCount;
  final int? annualRevenueMinor;
  final String? ownerId;
  final String? createdAt;

  factory Company.fromMap(Map<String, dynamic> m) => Company(
        id: strOr(m, 'id', ''),
        name: strOr(m, 'name', ''),
        industry: str(m, 'industry'),
        city: str(m, 'city'),
        phone: str(m, 'phone'),
        website: str(m, 'website'),
        taxNumber: str(m, 'tax_number'),
        commercialRegister: str(m, 'commercial_register'),
        address: str(m, 'address'),
        notes: str(m, 'notes'),
        employeesCount: intOrNull(m, 'employees_count'),
        annualRevenueMinor: intOrNull(m, 'annual_revenue_minor'),
        ownerId: str(m, 'owner_id'),
        createdAt: str(m, 'created_at'),
      );
}

class QuotationLine {
  const QuotationLine({
    required this.id,
    required this.description,
    required this.quantityMilli,
    required this.unitPriceMinor,
    required this.lineTotalMinor,
    this.itemCode,
  });

  final String id;
  final String description;
  final int quantityMilli;
  final int unitPriceMinor;
  final int lineTotalMinor;
  final String? itemCode;

  double get quantity => quantityMilli / 1000;

  factory QuotationLine.fromMap(Map<String, dynamic> m) => QuotationLine(
        id: strOr(m, 'id', ''),
        description: strOr(m, 'description', ''),
        quantityMilli: intOf(m, 'quantity_milli'),
        unitPriceMinor: intOf(m, 'unit_price_minor'),
        lineTotalMinor: intOf(m, 'line_total_minor'),
        itemCode: str(m, 'item_code'),
      );
}

class Quotation {
  const Quotation({
    required this.id,
    required this.number,
    required this.buyerName,
    required this.status,
    required this.totalMinor,
    required this.subtotalMinor,
    required this.vatMinor,
    required this.discountMinor,
    required this.vatRateBp,
    this.issueDate,
    this.validUntil,
    this.notes,
    this.sellerName,
    this.companyId,
    this.contactId,
    this.dealId,
    this.invoiceId,
  });

  final String id;
  final String number;
  final String buyerName;
  final String status;
  final int totalMinor;
  final int subtotalMinor;
  final int vatMinor;
  final int discountMinor;
  final int vatRateBp;
  final String? issueDate;
  final String? validUntil;
  final String? notes;
  final String? sellerName;
  final String? companyId;
  final String? contactId;
  final String? dealId;
  final String? invoiceId;

  bool get isExpired {
    if (status != 'sent' || validUntil == null) return false;
    return validUntil!.compareTo(todayInCairoKey()) < 0;
  }

  factory Quotation.fromMap(Map<String, dynamic> m) => Quotation(
        id: strOr(m, 'id', ''),
        number: strOr(m, 'number', ''),
        buyerName: strOr(m, 'buyer_name', ''),
        status: strOr(m, 'status', 'draft'),
        totalMinor: intOf(m, 'total_minor'),
        subtotalMinor: intOf(m, 'subtotal_minor'),
        vatMinor: intOf(m, 'vat_minor'),
        discountMinor: intOf(m, 'discount_minor'),
        vatRateBp: intOf(m, 'vat_rate_bp'),
        issueDate: str(m, 'issue_date'),
        validUntil: str(m, 'valid_until'),
        notes: str(m, 'notes'),
        sellerName: str(m, 'seller_name'),
        companyId: str(m, 'company_id'),
        contactId: str(m, 'contact_id'),
        dealId: str(m, 'deal_id'),
        invoiceId: str(m, 'invoice_id'),
      );
}

String todayInCairoKey() {
  final now = DateTime.now().toUtc();
  final m = now.month.toString().padLeft(2, '0');
  final d = now.day.toString().padLeft(2, '0');
  return '${now.year}-$m-$d';
}

class InvoiceLine {
  const InvoiceLine({
    required this.id,
    required this.description,
    required this.quantityMilli,
    required this.unitPriceMinor,
    required this.lineTotalMinor,
    this.itemCode,
  });

  final String id;
  final String description;
  final int quantityMilli;
  final int unitPriceMinor;
  final int lineTotalMinor;
  final String? itemCode;

  double get quantity => quantityMilli / 1000;

  factory InvoiceLine.fromMap(Map<String, dynamic> m) => InvoiceLine(
        id: strOr(m, 'id', ''),
        description: strOr(m, 'description', ''),
        quantityMilli: intOf(m, 'quantity_milli'),
        unitPriceMinor: intOf(m, 'unit_price_minor'),
        lineTotalMinor: intOf(m, 'line_total_minor'),
        itemCode: str(m, 'item_code'),
      );
}

class InvoicePayment {
  const InvoicePayment({
    required this.id,
    required this.amountMinor,
    required this.paidOn,
    required this.method,
    this.reference,
    this.note,
  });

  final String id;
  final int amountMinor;
  final String paidOn;
  final String method;
  final String? reference;
  final String? note;

  factory InvoicePayment.fromMap(Map<String, dynamic> m) => InvoicePayment(
        id: strOr(m, 'id', ''),
        amountMinor: intOf(m, 'amount_minor'),
        paidOn: strOr(m, 'paid_on', ''),
        method: strOr(m, 'method', 'cash'),
        reference: str(m, 'reference'),
        note: str(m, 'note'),
      );
}

class Invoice {
  const Invoice({
    required this.id,
    required this.number,
    required this.buyerName,
    required this.status,
    required this.totalMinor,
    required this.subtotalMinor,
    required this.vatMinor,
    required this.discountMinor,
    required this.vatRateBp,
    this.issueDate,
    this.dueDate,
    this.notes,
    this.sellerName,
    this.companyId,
    this.contactId,
    this.dealId,
    this.quotationId,
    this.voidReason,
    this.voidedAt,
    this.payments = const [],
  });

  final String id;
  final String number;
  final String buyerName;
  final String status;
  final int totalMinor;
  final int subtotalMinor;
  final int vatMinor;
  final int discountMinor;
  final int vatRateBp;
  final String? issueDate;
  final String? dueDate;
  final String? notes;
  final String? sellerName;
  final String? companyId;
  final String? contactId;
  final String? dealId;
  final String? quotationId;
  final String? voidReason;
  final String? voidedAt;
  final List<InvoicePayment> payments;

  int get paidMinor => payments.fold(0, (sum, p) => sum + p.amountMinor);
  int get balanceMinor => totalMinor - paidMinor;

  bool get isOverdue {
    if (status != 'sent' && status != 'partially_paid') return false;
    if (dueDate == null) return false;
    return dueDate!.compareTo(todayInCairoKey()) < 0;
  }

  /// The word the screen shows. "Paid" and "partially paid" are the database's own words;
  /// "overdue" is the only one the calendar adds.
  String get displayStatus {
    if (status == 'void' || status == 'paid' || status == 'partially_paid' || status == 'draft') {
      return status;
    }
    return isOverdue ? 'overdue' : 'sent';
  }

  bool get isEditable => status == 'draft';
  bool get canSend => status == 'draft';
  bool get canRecordPayment => status == 'sent' || status == 'partially_paid';
  bool get canVoid => status != 'void';

  factory Invoice.fromMap(Map<String, dynamic> m) {
    final rawPayments = m['payments'];
    return Invoice(
      id: strOr(m, 'id', ''),
      number: strOr(m, 'number', ''),
      buyerName: strOr(m, 'buyer_name', ''),
      status: strOr(m, 'status', 'draft'),
      totalMinor: intOf(m, 'total_minor'),
      subtotalMinor: intOf(m, 'subtotal_minor'),
      vatMinor: intOf(m, 'vat_minor'),
      discountMinor: intOf(m, 'discount_minor'),
      vatRateBp: intOf(m, 'vat_rate_bp'),
      issueDate: str(m, 'issue_date'),
      dueDate: str(m, 'due_date'),
      notes: str(m, 'notes'),
      sellerName: str(m, 'seller_name'),
      companyId: str(m, 'company_id'),
      contactId: str(m, 'contact_id'),
      dealId: str(m, 'deal_id'),
      quotationId: str(m, 'quotation_id'),
      voidReason: str(m, 'void_reason'),
      voidedAt: str(m, 'voided_at'),
      payments: rawPayments is List
          ? rawPayments.whereType<Map>().map((e) => InvoicePayment.fromMap(Map<String, dynamic>.from(e))).toList()
          : const [],
    );
  }
}

class AgingBucketTotal {
  const AgingBucketTotal({required this.bucket, required this.count, required this.amountMinor});

  final String bucket;
  final int count;
  final int amountMinor;

  factory AgingBucketTotal.fromMap(Map<String, dynamic> m) => AgingBucketTotal(
        bucket: strOr(m, 'bucket', ''),
        count: intOf(m, 'count'),
        amountMinor: intOf(m, 'amountMinor'),
      );
}

class CollectionsTotals {
  const CollectionsTotals({
    this.outstandingMinor = 0,
    this.overdueMinor = 0,
    this.owedCount = 0,
    this.collectedMinor = 0,
    this.paidCount = 0,
    this.draftCount = 0,
    this.customerCount = 0,
    this.buckets = const [],
  });

  final int outstandingMinor;
  final int overdueMinor;
  final int owedCount;
  final int collectedMinor;
  final int paidCount;
  final int draftCount;
  final int customerCount;
  final List<AgingBucketTotal> buckets;

  factory CollectionsTotals.fromMap(Map<String, dynamic> m) => CollectionsTotals(
        outstandingMinor: intOf(m, 'outstandingMinor'),
        overdueMinor: intOf(m, 'overdueMinor'),
        owedCount: intOf(m, 'owedCount'),
        collectedMinor: intOf(m, 'collectedMinor'),
        paidCount: intOf(m, 'paidCount'),
        draftCount: intOf(m, 'draftCount'),
        customerCount: intOf(m, 'customerCount'),
        buckets: listOf(m, 'buckets').map(AgingBucketTotal.fromMap).toList(),
      );
}

class CustomerDebt {
  const CustomerDebt({
    required this.customerKey,
    required this.name,
    required this.outstandingMinor,
    required this.overdueMinor,
    required this.invoiceCount,
    required this.maxDaysLate,
    this.contactId,
    this.companyId,
    this.oldestDueDate,
    this.chaseInvoiceId,
    this.totalCount = 0,
  });

  final String customerKey;
  final String name;
  final int outstandingMinor;
  final int overdueMinor;
  final int invoiceCount;
  final int maxDaysLate;
  final String? contactId;
  final String? companyId;
  final String? oldestDueDate;
  final String? chaseInvoiceId;
  final int totalCount;

  factory CustomerDebt.fromMap(Map<String, dynamic> m) => CustomerDebt(
        customerKey: strOr(m, 'customer_key', ''),
        name: strOr(m, 'name', ''),
        outstandingMinor: intOf(m, 'outstanding_minor'),
        overdueMinor: intOf(m, 'overdue_minor'),
        invoiceCount: intOf(m, 'invoice_count'),
        maxDaysLate: intOf(m, 'max_days_late'),
        contactId: str(m, 'contact_id'),
        companyId: str(m, 'company_id'),
        oldestDueDate: str(m, 'oldest_due_date'),
        chaseInvoiceId: str(m, 'chase_invoice_id'),
        totalCount: intOf(m, 'total_count'),
      );
}

class Project {
  const Project({
    required this.id,
    required this.name,
    this.developer,
    this.location,
    this.description,
    this.startDate,
    this.coverPath,
  });

  final String id;
  final String name;
  final String? developer;
  final String? location;
  final String? description;
  final String? startDate;
  final String? coverPath;

  factory Project.fromMap(Map<String, dynamic> m) => Project(
        id: strOr(m, 'id', ''),
        name: strOr(m, 'name', ''),
        developer: str(m, 'developer'),
        location: str(m, 'location'),
        description: str(m, 'description'),
        startDate: str(m, 'start_date'),
        coverPath: str(m, 'cover_path'),
      );
}

class ProjectUnitStats {
  const ProjectUnitStats({
    required this.projectId,
    this.total = 0,
    this.available = 0,
    this.reserved = 0,
    this.contracted = 0,
    this.sold = 0,
    this.minPriceMinor,
    this.maxPriceMinor,
  });

  final String projectId;
  final int total;
  final int available;
  final int reserved;
  final int contracted;
  final int sold;
  final int? minPriceMinor;
  final int? maxPriceMinor;

  factory ProjectUnitStats.fromMap(Map<String, dynamic> m) => ProjectUnitStats(
        projectId: strOr(m, 'project_id', ''),
        total: intOf(m, 'total_count'),
        available: intOf(m, 'available_count'),
        reserved: intOf(m, 'reserved_count'),
        contracted: intOf(m, 'contracted_count'),
        sold: intOf(m, 'sold_count'),
        minPriceMinor: intOrNull(m, 'min_price_minor'),
        maxPriceMinor: intOrNull(m, 'max_price_minor'),
      );
}

class Unit {
  const Unit({
    required this.id,
    required this.code,
    required this.status,
    required this.priceMinor,
    required this.unitType,
    this.projectId,
    this.building,
    this.floor,
    this.areaSqm,
    this.bedrooms,
    this.bathrooms,
    this.notes,
    this.dealId,
    this.statusChangedAt,
  });

  final String id;
  final String code;
  final String status;
  final int priceMinor;
  final String unitType;
  final String? statusChangedAt;
  final String? projectId;
  final String? building;
  final String? floor;
  final double? areaSqm;
  final int? bedrooms;
  final int? bathrooms;
  final String? notes;
  final String? dealId;

  factory Unit.fromMap(Map<String, dynamic> m) => Unit(
        id: strOr(m, 'id', ''),
        code: strOr(m, 'code', ''),
        status: strOr(m, 'status', 'available'),
        priceMinor: intOf(m, 'price_minor'),
        unitType: strOr(m, 'unit_type', 'apartment'),
        projectId: str(m, 'project_id'),
        building: str(m, 'building'),
        floor: str(m, 'floor'),
        areaSqm: numOrNull(m, 'area_sqm'),
        bedrooms: intOrNull(m, 'bedrooms'),
        bathrooms: intOrNull(m, 'bathrooms'),
        notes: str(m, 'notes'),
        dealId: str(m, 'deal_id'),
        statusChangedAt: str(m, 'status_changed_at'),
      );
}

class UnitHold {
  const UnitHold({
    required this.id,
    required this.unitId,
    required this.status,
    required this.expiresAt,
    this.customerName,
    this.customerPhone,
    this.note,
    this.releasedAt,
    this.unitCode,
  });

  final String id;
  final String unitId;
  final String status;
  final String expiresAt;
  final String? customerName;
  final String? customerPhone;
  final String? note;
  final String? releasedAt;
  final String? unitCode;

  bool get isActive => status == 'active' && DateTime.tryParse(expiresAt)?.isAfter(DateTime.now()) == true;

  factory UnitHold.fromMap(Map<String, dynamic> m) {
    final unit = mapOf(m, 'unit');
    return UnitHold(
      id: strOr(m, 'id', ''),
      unitId: strOr(m, 'unit_id', ''),
      status: strOr(m, 'status', 'active'),
      expiresAt: strOr(m, 'expires_at', ''),
      customerName: str(m, 'customer_name'),
      customerPhone: str(m, 'customer_phone'),
      note: str(m, 'note'),
      releasedAt: str(m, 'released_at'),
      unitCode: unit == null ? null : str(unit, 'code'),
    );
  }
}

class UnitVisit {
  const UnitVisit({
    required this.id,
    required this.status,
    required this.scheduledAt,
    this.title,
    this.outcome,
    this.notes,
    this.unitId,
    this.leadId,
    this.leadName,
    this.unitCode,
  });

  final String id;
  final String status;
  final String scheduledAt;
  final String? title;
  final String? outcome;
  final String? notes;
  final String? unitId;
  final String? leadId;
  final String? leadName;
  final String? unitCode;

  factory UnitVisit.fromMap(Map<String, dynamic> m) {
    final lead = mapOf(m, 'lead');
    final unit = mapOf(m, 'unit');
    return UnitVisit(
      id: strOr(m, 'id', ''),
      status: strOr(m, 'status', 'scheduled'),
      scheduledAt: strOr(m, 'effective_scheduled_at', strOr(m, 'scheduled_at', '')),
      title: str(m, 'title'),
      outcome: str(m, 'outcome'),
      notes: str(m, 'notes'),
      unitId: str(m, 'unit_id'),
      leadId: str(m, 'lead_id'),
      leadName: lead == null ? null : str(lead, 'name'),
      unitCode: unit == null ? null : str(unit, 'code'),
    );
  }
}

class Broker {
  const Broker({
    required this.id,
    required this.name,
    required this.isActive,
    this.companyName,
    this.phone,
    this.email,
    this.commissionType,
    this.commissionPercent,
    this.commissionAmountMinor,
    this.notes,
  });

  final String id;
  final String name;
  final bool isActive;
  final String? companyName;
  final String? phone;
  final String? email;
  final String? commissionType;
  final double? commissionPercent;
  final int? commissionAmountMinor;
  final String? notes;

  factory Broker.fromMap(Map<String, dynamic> m) => Broker(
        id: strOr(m, 'id', ''),
        name: strOr(m, 'name', ''),
        isActive: boolOf(m, 'is_active', true),
        companyName: str(m, 'company_name'),
        phone: str(m, 'phone'),
        email: str(m, 'email'),
        commissionType: str(m, 'commission_type'),
        commissionPercent: numOrNull(m, 'commission_percent'),
        commissionAmountMinor: intOrNull(m, 'commission_amount_minor'),
        notes: str(m, 'notes'),
      );
}

class ActivityLogEntry {
  const ActivityLogEntry({
    required this.id,
    required this.tableName,
    required this.action,
    required this.recordId,
    required this.occurredAt,
    this.actorEmail,
    this.actorRole,
    this.changedFields = const [],
  });

  final int id;
  final String tableName;
  final String action;
  final String recordId;
  final String occurredAt;
  final String? actorEmail;
  final String? actorRole;
  final List<String> changedFields;

  factory ActivityLogEntry.fromMap(Map<String, dynamic> m) => ActivityLogEntry(
        id: intOf(m, 'id'),
        tableName: strOr(m, 'table_name', ''),
        action: strOr(m, 'action', ''),
        recordId: strOr(m, 'record_id', ''),
        occurredAt: strOr(m, 'occurred_at', ''),
        actorEmail: str(m, 'actor_email'),
        actorRole: str(m, 'actor_role'),
        changedFields:
            (m['changed_fields'] as List? ?? const []).map((e) => e.toString()).toList(),
      );
}

class SalesTarget {
  const SalesTarget({
    required this.id,
    required this.userId,
    required this.periodStart,
    required this.targetMinor,
    this.note,
  });

  final String id;
  final String userId;
  final String periodStart;
  final int targetMinor;
  final String? note;

  factory SalesTarget.fromMap(Map<String, dynamic> m) => SalesTarget(
        id: strOr(m, 'id', ''),
        userId: strOr(m, 'user_id', ''),
        periodStart: strOr(m, 'period_start', ''),
        targetMinor: intOf(m, 'target_minor'),
        note: str(m, 'note'),
      );
}
