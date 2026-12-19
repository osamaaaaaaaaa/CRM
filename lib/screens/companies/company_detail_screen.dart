import 'package:flutter/material.dart';

import '../../core/errors.dart';
import '../../core/format.dart';
import '../../core/links.dart';
import '../../core/strings.dart';
import '../../core/theme.dart';
import '../../data/api.dart';
import '../../data/models.dart';
import '../../ui/badges.dart';
import '../../ui/cards.dart';
import '../../ui/scope.dart';
import '../../ui/sheets.dart';
import '../../ui/states.dart';
import '../activities/activity_form_sheet.dart';
import '../contacts/contact_detail_screen.dart';
import '../deals/deal_detail_screen.dart';
import '../shell.dart';
import 'company_form_screen.dart';

/// One company: its profile, its people, the deals open against it, and what happened on it.
class CompanyDetailScreen extends StatefulWidget {
  const CompanyDetailScreen({super.key, required this.companyId});

  final String companyId;

  @override
  State<CompanyDetailScreen> createState() => _CompanyDetailScreenState();
}

class _CompanyDetailScreenState extends State<CompanyDetailScreen>
    with ScopeLoader<CompanyDetailScreen> {
  late Future<
      ({
        Company? company,
        List<Contact> contacts,
        List<Deal> deals,
        List<Stage> stages,
        List<Activity> timeline,
        List<CompanyDealTotal> totals,
      })> _future;

  @override
  void onScopeReady() {
    _future = _load();
  }

  Future<
      ({
        Company? company,
        List<Contact> contacts,
        List<Deal> deals,
        List<Stage> stages,
        List<Activity> timeline,
        List<CompanyDealTotal> totals,
      })> _load() async {
    final api = AppScope.read(context).api;
    final company = await api.company(widget.companyId);
    final results = await Future.wait([
      api.contactsPage(ContactsQuery(companyId: widget.companyId, pageSize: 50)),
      api.dealsPage(DealsQuery(companyId: widget.companyId, pageSize: 50)),
      api.stages(),
      api.activitiesPage(ActivitiesQuery(
        companyId: widget.companyId,
        tab: 'all',
        sort: 'created_at',
        dir: 'desc',
        pageSize: 30,
      )),
      api.companyDealTotals([widget.companyId]),
    ]);
    return (
      company: company,
      contacts: (results[0] as Paged<Contact>).rows,
      deals: (results[1] as Paged<Deal>).rows,
      stages: results[2] as List<Stage>,
      timeline: (results[3] as Paged<Activity>).rows,
      totals: results[4] as List<CompanyDealTotal>,
    );
  }

  void _reload() => setState(() { _future = _load(); });

  Future<void> _delete(Company company) async {
    final confirmed = await confirmAction(
      context,
      title: ArCompanies.deleteConfirmTitle,
      message: ArCompanies.deleteConfirmMessage,
      confirmLabel: ArCommon.delete,
    );
    if (!confirmed || !mounted) return;
    final api = AppScope.read(context).api;
    final ok = await runWrite(
      context,
      () => api.deleteCompany(company.id),
      success: ArCommon.toastDeleted,
    );
    if (!mounted) return;
    if (ok) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final scope = AppScope.of(context);
    return FutureBuilder<
        ({
          Company? company,
          List<Contact> contacts,
          List<Deal> deals,
          List<Stage> stages,
          List<Activity> timeline,
          List<CompanyDealTotal> totals,
        })>(
      future: _future,
      builder: (context, snapshot) {
        final data = snapshot.data;
        final company = data?.company;
        return Scaffold(
          appBar: PhoneAppBar(
            title: company?.name ?? ArCompanies.title,
            subtitle: company?.industry ?? ArCompanies.subtitle,
            onBack: () => Navigator.of(context).pop(),
            actions: [
              if (company != null && scope.canWrite) ...[
                BarAction(
                  icon: Icons.edit_outlined,
                  tooltip: ArCommon.edit,
                  onPressed: () async {
                    final saved = await openCompanyForm(context, company: company);
                    if (saved == true) _reload();
                  },
                ),
                BarAction(
                  icon: Icons.delete_outline_rounded,
                  tooltip: ArCommon.delete,
                  onPressed: () => _delete(company),
                ),
              ],
            ],
          ),
          body: Builder(
            builder: (context) {
              if (snapshot.connectionState == ConnectionState.waiting) return const LoadingState();
              if (snapshot.hasError) {
                return ErrorStateView(message: mapErrorToArabic(snapshot.error), onRetry: _reload);
              }
              if (company == null) return const EmptyState(message: ArCommon.noResults);
              final totals = data!.totals.isEmpty
                  ? null
                  : data.totals.firstWhere((row) => row.companyId == company.id);
              final stageById = {for (final stage in data.stages) stage.id: stage};
              return ListView(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
                children: [
                  AppCard(
                    child: Row(
                      children: [
                        InitialAvatar(name: company.name, size: 46),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(company.name, style: Txt.h2),
                              if (totals != null)
                                Text(
                                  '${totals.dealsCount} ${ArCompanies.dealsTabTitle} · ${formatMoney(totals.totalMinor)}',
                                  style: Txt.small,
                                ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  ActionRow(
                    actions: [
                      ActionItem(
                        label: ArLeads.callAction,
                        icon: Icons.call_outlined,
                        onTap: () async {
                          final ok = await openExternal(telUrl(company.phone));
                          if (!ok && context.mounted) {
                            showMissingContact(context, ArLeads.noPhoneHint);
                          }
                        },
                      ),
                      if (scope.canWrite)
                        ActionItem(
                          label: ArLeads.logActivityButton,
                          icon: Icons.add_task_rounded,
                          color: Palette.amber,
                          onTap: () async {
                            final added = await openActivityForm(context, companyId: company.id);
                            if (added) _reload();
                          },
                        ),
                    ],
                  ),
                  const SizedBox(height: 14),
                  AppCard(
                    child: Column(
                      children: [
                        InfoRow(label: ArCompanies.industryLabel, value: company.industry ?? '—'),
                        InfoRow(label: ArCompanies.cityLabel, value: company.city ?? '—'),
                        InfoRow(label: ArCompanies.phoneLabel, value: company.phone ?? '—', ltr: true),
                        InfoRow(label: ArCompanies.websiteLabel, value: company.website ?? '—', ltr: true),
                        InfoRow(label: ArCompanies.taxNumberLabel, value: company.taxNumber ?? '—', ltr: true),
                        InfoRow(
                          label: ArCompanies.commercialRegisterLabel,
                          value: company.commercialRegister ?? '—',
                          ltr: true,
                        ),
                        InfoRow(label: ArCompanies.addressLabel, value: company.address ?? '—'),
                      ],
                    ),
                  ),
                  if (company.notes != null && company.notes!.trim().isNotEmpty) ...[
                    const SizedBox(height: 14),
                    AppCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(ArCompanies.notesLabel, style: Txt.smallStrong),
                          const SizedBox(height: 6),
                          Text(company.notes!, style: Txt.body),
                        ],
                      ),
                    ),
                  ],
                  const SizedBox(height: 16),
                  SectionTitle(title: ArCompanies.contactsTabTitle),
                  AppCard(
                    padding: const EdgeInsets.fromLTRB(12, 4, 12, 4),
                    child: data.contacts.isEmpty
                        ? const InlineEmpty(message: ArContacts.empty)
                        : Column(
                            children: [
                              for (final contact in data.contacts)
                                RecordRow(
                                  title: contact.name,
                                  subtitle: contact.jobTitle ?? contact.phone,
                                  onTap: () => Navigator.of(context).push(
                                    MaterialPageRoute<void>(
                                      builder: (_) => ContactDetailScreen(contactId: contact.id),
                                    ),
                                  ),
                                ),
                            ],
                          ),
                  ),
                  const SizedBox(height: 16),
                  SectionTitle(title: ArCompanies.dealsTabTitle),
                  AppCard(
                    padding: const EdgeInsets.fromLTRB(12, 4, 12, 4),
                    child: data.deals.isEmpty
                        ? const InlineEmpty(message: ArDeals.empty)
                        : Column(
                            children: [
                              for (final deal in data.deals)
                                RecordRow(
                                  title: deal.title,
                                  subtitle: stageById[deal.stageId]?.name ?? '—',
                                  trailing: Text(
                                    formatMoney(deal.amountMinor),
                                    style: Txt.smallStrong.copyWith(color: Palette.brand),
                                  ),
                                  onTap: () => Navigator.of(context).push(
                                    MaterialPageRoute<void>(
                                      builder: (_) => DealDetailScreen(dealId: deal.id),
                                    ),
                                  ),
                                ),
                            ],
                          ),
                  ),
                  const SizedBox(height: 16),
                  SectionTitle(title: ArContacts.linkedActivitiesTitle),
                  AppCard(child: ActivityTimeline(activities: data.timeline)),
                ],
              );
            },
          ),
        );
      },
    );
  }
}
