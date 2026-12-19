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
import '../../ui/fields.dart';
import '../../ui/scope.dart';
import '../../ui/sheets.dart';
import '../../ui/states.dart';
import '../activities/activity_form_sheet.dart';
import '../shell.dart';
import 'lead_form_screen.dart';

/// One lead, with the row of things a person actually does with it: call, message, write,
/// log what happened, or turn it into a customer.
class LeadDetailScreen extends StatefulWidget {
  const LeadDetailScreen({super.key, required this.leadId});

  final String leadId;

  @override
  State<LeadDetailScreen> createState() => _LeadDetailScreenState();
}

class _LeadDetailScreenState extends State<LeadDetailScreen> with ScopeLoader<LeadDetailScreen> {
  late Future<({Lead? lead, List<Activity> timeline})> _future;

  @override
  void onScopeReady() {
    _future = _load();
  }

  Future<({Lead? lead, List<Activity> timeline})> _load() async {
    final api = AppScope.of(context).api;
    final results = await Future.wait([
      api.lead(widget.leadId),
      api.activitiesPage(ActivitiesQuery(
        leadId: widget.leadId,
        tab: 'all',
        sort: 'created_at',
        dir: 'desc',
        pageSize: 30,
      )),
    ]);
    return (
      lead: results[0] as Lead?,
      timeline: (results[1] as Paged<Activity>).rows,
    );
  }

  void _reload() => setState(() { _future = _load(); });

  Future<void> _delete(Lead lead) async {
    final confirmed = await confirmAction(
      context,
      title: ArLeads.deleteConfirmTitle,
      message: ArLeads.deleteConfirmMessage,
      confirmLabel: ArCommon.delete,
    );
    if (!confirmed || !mounted) return;
    final api = AppScope.of(context).api;
    final ok = await runWrite(context, () => api.deleteLead(lead.id), success: ArCommon.toastDeleted);
    if (!mounted) return;
    if (ok) Navigator.of(context).pop();
  }

  Future<void> _convert(Lead lead) async {
    final done = await showAppSheet<bool>(
      context,
      title: ArLeads.convertTitle,
      subtitle: lead.name,
      builder: (_) => _ConvertSheet(lead: lead),
    );
    if (done == true) _reload();
  }

  Future<void> _logActivity(Lead lead) async {
    final added = await openActivityForm(context, leadId: lead.id);
    if (added) _reload();
  }

  Future<void> _complete(String id) async {
    final api = AppScope.of(context).api;
    final ok = await runWrite(
      context,
      () => api.updateActivity(id, {'completed_at': DateTime.now().toUtc().toIso8601String()}),
      success: ArCommon.toastTaskCompleted,
    );
    if (ok) _reload();
  }

  @override
  Widget build(BuildContext context) {
    final scope = AppScope.of(context);
    return FutureBuilder<({Lead? lead, List<Activity> timeline})>(
      future: _future,
      builder: (context, snapshot) {
        final lead = snapshot.data?.lead;
        return Scaffold(
          appBar: PhoneAppBar(
            title: lead?.name ?? ArLeads.title,
            subtitle: lead?.companyName ?? ArLeads.subtitle,
            onBack: () => Navigator.of(context).pop(),
            actions: [
              if (lead != null && scope.canWrite) ...[
                BarAction(
                  icon: Icons.edit_outlined,
                  tooltip: ArCommon.edit,
                  onPressed: () async {
                    final saved = await openLeadForm(context, lead: lead);
                    if (saved == true) _reload();
                  },
                ),
                BarAction(
                  icon: Icons.delete_outline_rounded,
                  tooltip: ArCommon.delete,
                  onPressed: () => _delete(lead),
                ),
              ],
            ],
          ),
          body: Builder(
            builder: (context) {
              if (snapshot.connectionState == ConnectionState.waiting) {
                return const LoadingState();
              }
              if (snapshot.hasError) {
                return ErrorStateView(
                  message: mapErrorToArabic(snapshot.error),
                  onRetry: _reload,
                );
              }
              if (lead == null) {
                return const EmptyState(message: ArCommon.noResults);
              }
              return RefreshIndicator(
                onRefresh: () async {
                  _reload();
                  await _future;
                },
                child: ListView(
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
                  children: [
                    _header(lead),
                    const SizedBox(height: 12),
                    if (scope.canWrite)
                      ActionRow(
                        actions: [
                          ActionItem(
                            label: ArLeads.callAction,
                            icon: Icons.call_outlined,
                            onTap: () async {
                              final ok = await openExternal(telUrl(lead.phone));
                              if (!ok && context.mounted) {
                                showMissingContact(context, ArLeads.noPhoneHint);
                              }
                            },
                          ),
                          ActionItem(
                            label: ArCommon.whatsapp,
                            icon: Icons.chat_outlined,
                            color: Palette.accent,
                            onTap: () async {
                              final ok = await openExternal(
                                whatsappUrl(lead.whatsapp ?? lead.phone),
                              );
                              if (!ok && context.mounted) {
                                showMissingContact(context, ArLeads.noWhatsAppHint);
                              }
                            },
                          ),
                          ActionItem(
                            label: ArCommon.email,
                            icon: Icons.mail_outline_rounded,
                            onTap: () async {
                              final address = lead.email;
                              final ok = await openExternal(
                                address == null ? null : 'mailto:$address',
                              );
                              if (!ok && context.mounted) {
                                showMissingContact(context, ArLeads.noEmailHint);
                              }
                            },
                          ),
                          ActionItem(
                            label: ArLeads.logActivityButton,
                            icon: Icons.add_task_rounded,
                            color: Palette.amber,
                            onTap: () => _logActivity(lead),
                          ),
                          if (lead.convertedContactId == null)
                            ActionItem(
                              label: ArLeads.convertAction,
                              icon: Icons.swap_horiz_rounded,
                              color: Palette.violet,
                              onTap: () => _convert(lead),
                            ),
                        ],
                      ),
                    const SizedBox(height: 14),
                    AppCard(
                      child: Column(
                        children: [
                          InfoRow(label: ArLeads.phoneLabel, value: lead.phone ?? '—', ltr: true),
                          InfoRow(
                            label: ArLeads.whatsappLabel,
                            value: lead.whatsapp ?? '—',
                            ltr: true,
                          ),
                          InfoRow(label: ArLeads.emailLabel, value: lead.email ?? '—', ltr: true),
                          InfoRow(label: ArLeads.companyNameLabel, value: lead.companyName ?? '—'),
                          InfoRow(label: ArLeads.jobTitleLabel, value: lead.jobTitle ?? '—'),
                          InfoRow(label: ArLeads.cityLabel, value: lead.city ?? '—'),
                          InfoRow(label: ArLeads.sourceLabel, value: lead.source ?? '—'),
                          InfoRow(
                            label: ArLeads.expectedAmountLabel,
                            value: lead.amountMinor == null ? '—' : formatMoney(lead.amountMinor),
                          ),
                          InfoRow(
                            label: ArLeads.nextFollowUpLabel,
                            value: formatDate(lead.nextFollowUpAt),
                            valueColor:
                                isOverdue(lead.nextFollowUpAt) ? Palette.rose : null,
                          ),
                          InfoRow(label: ArLeads.addedOn, value: formatDate(lead.createdAt)),
                        ],
                      ),
                    ),
                    if (lead.notes != null && lead.notes!.trim().isNotEmpty) ...[
                      const SizedBox(height: 14),
                      AppCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(ArLeads.notesLabel, style: Txt.smallStrong),
                            const SizedBox(height: 6),
                            Text(lead.notes!, style: Txt.body),
                          ],
                        ),
                      ),
                    ],
                    const SizedBox(height: 16),
                    SectionTitle(
                      title: ArLeads.timelineTitle,
                      subtitle: ArLeads.logSubtitle,
                      actionLabel: scope.canWrite ? ArLeads.logActivityButton : null,
                      onAction: scope.canWrite ? () => _logActivity(lead) : null,
                    ),
                    AppCard(
                      child: ActivityTimeline(
                        activities: snapshot.data!.timeline,
                        onComplete: scope.canWrite ? _complete : null,
                      ),
                    ),
                  ],
                ),
              );
            },
          ),
        );
      },
    );
  }

  Widget _header(Lead lead) {
    return AppCard(
      child: Row(
        children: [
          InitialAvatar(name: lead.name, size: 46),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(lead.name, style: Txt.h2),
                const SizedBox(height: 3),
                Row(
                  children: [
                    leadStatusBadge(lead.status),
                    const SizedBox(width: 6),
                    priorityBadge(lead.priority),
                    if (lead.convertedContactId != null) ...[
                      const SizedBox(width: 6),
                      Pill(label: ArLeads.convertedBadge, color: Palette.accent),
                    ],
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Turning a lead into a customer, with the two things that can come with it: a company file
/// and a first deal. The database does the writing; this sheet only asks what to include.
class _ConvertSheet extends StatefulWidget {
  const _ConvertSheet({required this.lead});

  final Lead lead;

  @override
  State<_ConvertSheet> createState() => _ConvertSheetState();
}

class _ConvertSheetState extends State<_ConvertSheet> {
  bool _createCompany = true;
  bool _createDeal = false;
  final _title = TextEditingController();
  final _amount = TextEditingController();
  bool _busy = false;

  @override
  void dispose() {
    _title.dispose();
    _amount.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_busy) return;
    setState(() { _busy = true; });
    final api = AppScope.of(context).api;
    final ok = await runWrite(
      context,
      () => api.convertLead(
        leadId: widget.lead.id,
        createCompany: _createCompany,
        createDeal: _createDeal,
        dealTitle: _createDeal && _title.text.trim().isNotEmpty
            ? _title.text.trim()
            : (_createDeal ? widget.lead.name : null),
        dealAmountMinor: _createDeal ? parseMoney(_amount.text) : null,
      ),
      success: ArCommon.toastLeadConverted,
    );
    if (!mounted) return;
    if (!ok) {
      setState(() { _busy = false; });
      return;
    }
    Navigator.of(context).pop(true);
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        AppSwitchRow(
          label: ArLeads.convertCreateCompany,
          value: _createCompany,
          onChanged: (value) => setState(() { _createCompany = value; }),
        ),
        AppSwitchRow(
          label: ArLeads.convertCreateDeal,
          value: _createDeal,
          onChanged: (value) => setState(() { _createDeal = value; }),
        ),
        if (_createDeal) ...[
          const SizedBox(height: 6),
          AppTextField(label: ArLeads.convertDealTitleLabel, controller: _title),
          AppTextField(
            label: ArLeads.convertDealAmountLabel,
            controller: _amount,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            ltr: true,
          ),
        ],
        SheetActions(
          onSubmit: _submit,
          busy: _busy,
          submitLabel: ArLeads.convertConfirmButton,
          onCancel: () => Navigator.of(context).pop(false),
        ),
      ],
    );
  }
}
