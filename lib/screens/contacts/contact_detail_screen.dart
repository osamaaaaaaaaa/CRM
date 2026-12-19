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
import '../shell.dart';
import 'contact_form_screen.dart';

/// One contact: how to reach them, where they work, and everything logged against them.
class ContactDetailScreen extends StatefulWidget {
  const ContactDetailScreen({super.key, required this.contactId});

  final String contactId;

  @override
  State<ContactDetailScreen> createState() => _ContactDetailScreenState();
}

class _ContactDetailScreenState extends State<ContactDetailScreen>
    with ScopeLoader<ContactDetailScreen> {
  late Future<({Contact? contact, List<Activity> timeline})> _future;

  @override
  void onScopeReady() {
    _future = _load();
  }

  Future<({Contact? contact, List<Activity> timeline})> _load() async {
    final api = AppScope.read(context).api;
    final results = await Future.wait([
      api.contact(widget.contactId),
      api.activitiesPage(ActivitiesQuery(
        contactId: widget.contactId,
        tab: 'all',
        sort: 'created_at',
        dir: 'desc',
        pageSize: 30,
      )),
    ]);
    return (
      contact: results[0] as Contact?,
      timeline: (results[1] as Paged<Activity>).rows,
    );
  }

  void _reload() => setState(() { _future = _load(); });

  Future<void> _delete(Contact contact) async {
    final confirmed = await confirmAction(
      context,
      title: ArContacts.deleteConfirmTitle,
      message: ArContacts.deleteConfirmMessage,
      confirmLabel: ArCommon.delete,
    );
    if (!confirmed || !mounted) return;
    final api = AppScope.read(context).api;
    final ok = await runWrite(
      context,
      () => api.deleteContact(contact.id),
      success: ArCommon.toastDeleted,
    );
    if (!mounted) return;
    if (ok) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final scope = AppScope.of(context);
    return FutureBuilder<({Contact? contact, List<Activity> timeline})>(
      future: _future,
      builder: (context, snapshot) {
        final contact = snapshot.data?.contact;
        return Scaffold(
          appBar: PhoneAppBar(
            title: contact?.name ?? ArContacts.title,
            subtitle: contact?.jobTitle ?? ArContacts.subtitle,
            onBack: () => Navigator.of(context).pop(),
            actions: [
              if (contact != null && scope.canWrite) ...[
                BarAction(
                  icon: Icons.edit_outlined,
                  tooltip: ArCommon.edit,
                  onPressed: () async {
                    final saved = await openContactForm(context, contact: contact);
                    if (saved == true) _reload();
                  },
                ),
                BarAction(
                  icon: Icons.delete_outline_rounded,
                  tooltip: ArCommon.delete,
                  onPressed: () => _delete(contact),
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
              if (contact == null) return const EmptyState(message: ArCommon.noResults);
              return ListView(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
                children: [
                  AppCard(
                    child: Row(
                      children: [
                        InitialAvatar(name: contact.name, size: 46, color: Palette.violet),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(contact.name, style: Txt.h2),
                              if (contact.jobTitle != null)
                                Text(contact.jobTitle!, style: Txt.small),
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
                          final ok = await openExternal(telUrl(contact.phone));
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
                            whatsappUrl(contact.whatsapp ?? contact.phone),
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
                          final address = contact.email;
                          final ok = await openExternal(
                            address == null ? null : 'mailto:$address',
                          );
                          if (!ok && context.mounted) {
                            showMissingContact(context, ArLeads.noEmailHint);
                          }
                        },
                      ),
                      if (scope.canWrite)
                        ActionItem(
                          label: ArLeads.logActivityButton,
                          icon: Icons.add_task_rounded,
                          color: Palette.amber,
                          onTap: () async {
                            final added = await openActivityForm(context, contactId: contact.id);
                            if (added) _reload();
                          },
                        ),
                    ],
                  ),
                  const SizedBox(height: 14),
                  AppCard(
                    child: Column(
                      children: [
                        InfoRow(label: ArContacts.phoneLabel, value: contact.phone ?? '—', ltr: true),
                        InfoRow(
                          label: ArContacts.whatsappLabel,
                          value: contact.whatsapp ?? '—',
                          ltr: true,
                        ),
                        InfoRow(label: ArContacts.emailLabel, value: contact.email ?? '—', ltr: true),
                        InfoRow(label: ArContacts.cityLabel, value: contact.city ?? '—'),
                        InfoRow(label: ArCommon.createdAt, value: formatDate(contact.createdAt)),
                      ],
                    ),
                  ),
                  if (contact.notes != null && contact.notes!.trim().isNotEmpty) ...[
                    const SizedBox(height: 14),
                    AppCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(ArContacts.notesLabel, style: Txt.smallStrong),
                          const SizedBox(height: 6),
                          Text(contact.notes!, style: Txt.body),
                        ],
                      ),
                    ),
                  ],
                  const SizedBox(height: 16),
                  SectionTitle(title: ArContacts.linkedActivitiesTitle),
                  AppCard(child: ActivityTimeline(activities: snapshot.data!.timeline)),
                ],
              );
            },
          ),
        );
      },
    );
  }
}
